//! Router, shared state and the middleware every response passes through.

use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, Instant};

use axum::Json;
use axum::Router;
use axum::extract::{MatchedPath, Request, State};
use axum::http::{HeaderValue, Method, StatusCode, header};
use axum::middleware::{self, Next};
use axum::response::{IntoResponse, Response};
use axum::routing::{any, get, post};
use tokio::sync::{Mutex, Notify};
use tower_http::limit::RequestBodyLimitLayer;
use tower_http::timeout::TimeoutLayer;

use crate::admin;
use crate::api::{public, receipt, submit};
use crate::challenge::UsedChallenges;
use crate::clock::Clock;
use crate::config::Config;
use crate::db::Db;
use crate::mail::Mailer;
use crate::ratelimit::RateLimiter;
use crate::validate::FieldError;

#[derive(Clone)]
pub struct AppState {
   pub cfg: Arc<Config>,
   pub db: Db,
   pub clock: Arc<dyn Clock>,
   pub mailer: Arc<dyn Mailer>,
   limits: Arc<RateLimiter>,
   challenges: Arc<UsedChallenges>,
   outbox_wake: Arc<Notify>,
   outbox_idle: Arc<AtomicU64>,
   login_lock: Arc<Mutex<()>>,
}

impl AppState {
   pub fn new(cfg: Config, db: Db, clock: Arc<dyn Clock>, mailer: Arc<dyn Mailer>) -> AppState {
      AppState {
         cfg: Arc::new(cfg),
         db,
         clock,
         mailer,
         limits: Arc::default(),
         challenges: Arc::default(),
         outbox_wake: Arc::default(),
         outbox_idle: Arc::default(),
         login_lock: Arc::default(),
      }
   }

   /// Tells the outbox worker there is mail to deliver now; call after committing an enqueue.
   pub fn wake_outbox(&self) {
      self.outbox_wake.notify_one();
   }

   /// How many times the outbox worker has finished a pass and gone to wait; tests use it to know
   /// the worker is idle.
   pub fn outbox_idle_count(&self) -> u64 {
      self.outbox_idle.load(Ordering::SeqCst)
   }

   pub(crate) fn outbox_idled(&self) {
      self.outbox_idle.fetch_add(1, Ordering::SeqCst);
   }

   pub(crate) async fn outbox_woken(&self) {
      self.outbox_wake.notified().await;
   }

   pub fn limits(&self) -> &RateLimiter {
      &self.limits
   }

   pub fn challenges(&self) -> &UsedChallenges {
      &self.challenges
   }

   /// Held while one login attempt is checked and counted.
   pub(crate) fn login_lock(&self) -> &Mutex<()> {
      &self.login_lock
   }
}

const BODY_LIMIT: usize = 32 * 1024;
const REQUEST_TIMEOUT: Duration = Duration::from_secs(10);

pub fn app(state: AppState) -> Router {
   Router::new()
      .route("/api/health", get(health))
      .route("/api/submissions/challenge", get(submit::challenge))
      .route("/api/submissions", post(submit::submit))
      .route("/api/receipt/{token}", get(receipt::view))
      .route("/api/receipt/{token}/answer", post(receipt::answer))
      .route("/api/receipt/{token}/credit", post(receipt::credit))
      .route("/api/receipt/{token}/email", post(receipt::email))
      .route("/api/receipt/{token}/withdraw", post(receipt::withdraw))
      .route("/api/contributors", get(public::contributors))
      .route("/api/privacy-contact", get(public::privacy_contact))
      .route("/api/admin", any(admin::to_slash))
      .nest("/api/admin/", admin::router(state.clone()))
      .with_state(state)
      .layer(RequestBodyLimitLayer::new(BODY_LIMIT))
      .layer(TimeoutLayer::with_status_code(
         StatusCode::REQUEST_TIMEOUT,
         REQUEST_TIMEOUT,
      ))
      .layer(middleware::from_fn(security_headers))
      .layer(middleware::from_fn(request_log))
}

/// What a handler can fail with; every variant answers as `{"errors":[{"field","code"}]}`.
#[derive(Debug)]
pub enum ApiError {
   Fields(Vec<FieldError>),
   /// Seconds until the caller may try again.
   RateLimited(u64),
   NotFound,
   /// The body overran the limit while it was being read (no `Content-Length` to refuse it up front).
   TooLarge,
   Internal,
}

impl ApiError {
   /// One error without a field.
   pub fn code(code: &'static str) -> ApiError {
      ApiError::Fields(vec![FieldError {
         field: String::new(),
         code,
         max: None,
      }])
   }

   /// One error on a named field.
   pub fn field(field: &str, code: &'static str) -> ApiError {
      ApiError::Fields(vec![FieldError {
         field: field.to_owned(),
         code,
         max: None,
      }])
   }
}

impl From<rusqlite::Error> for ApiError {
   fn from(err: rusqlite::Error) -> ApiError {
      tracing::error!("database error: {err}");
      ApiError::Internal
   }
}

impl From<crate::store::StoreError> for ApiError {
   fn from(err: crate::store::StoreError) -> ApiError {
      match err {
         crate::store::StoreError::NotFound => ApiError::NotFound,
         other => {
            tracing::error!("store error: {other}");
            ApiError::Internal
         }
      }
   }
}

impl IntoResponse for ApiError {
   fn into_response(self) -> Response {
      let (status, errors) = match self {
         ApiError::Fields(errors) => (StatusCode::UNPROCESSABLE_ENTITY, errors),
         ApiError::RateLimited(secs) => {
            let mut res = (
               StatusCode::TOO_MANY_REQUESTS,
               Json(serde_json::json!({"errors": [{"field": "", "code": "rate_limited"}]})),
            )
               .into_response();
            res.headers_mut()
               .insert(header::RETRY_AFTER, HeaderValue::from(secs));
            return res;
         }
         ApiError::NotFound => (StatusCode::NOT_FOUND, vec![coded("not_found")]),
         ApiError::TooLarge => (StatusCode::PAYLOAD_TOO_LARGE, vec![coded("too_long")]),
         ApiError::Internal => (StatusCode::INTERNAL_SERVER_ERROR, vec![coded("server")]),
      };
      (status, Json(serde_json::json!({ "errors": errors }))).into_response()
   }
}

fn coded(code: &'static str) -> FieldError {
   FieldError {
      field: String::new(),
      code,
      max: None,
   }
}

async fn health(State(state): State<AppState>) -> (StatusCode, &'static str) {
   let probe: Result<i64, rusqlite::Error> = state
      .db
      .call(|conn| conn.query_row("SELECT 1", [], |r| r.get(0)))
      .await;
   match probe {
      Ok(_) => (StatusCode::OK, "ok"),
      Err(_) => (StatusCode::SERVICE_UNAVAILABLE, "database unavailable"),
   }
}

pub async fn security_headers(req: Request, next: Next) -> Response {
   let path = req.uri().path();
   let admin = path == "/api/admin" || path.starts_with("/api/admin/");
   let sensitive = req.method() == Method::POST
      || admin
      || path == "/api/receipt"
      || path.starts_with("/api/receipt/")
      || path == "/api/submissions/challenge";
   let mut res = next.run(req).await;
   let headers = res.headers_mut();
   headers.insert(
      header::X_CONTENT_TYPE_OPTIONS,
      HeaderValue::from_static("nosniff"),
   );
   headers.insert("x-robots-tag", HeaderValue::from_static("noindex"));
   if sensitive {
      headers.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
      // Admin pages hold HTML forms: under `no-referrer` browsers send `Origin: null` on their
      // POSTs, which the Origin check refuses. `same-origin` still sends no Referer elsewhere.
      let policy = if admin { "same-origin" } else { "no-referrer" };
      headers.insert(header::REFERRER_POLICY, HeaderValue::from_static(policy));
   }
   res
}

/// One line per request: method, route template, status, latency. Never the URI, query or headers.
pub async fn request_log(req: Request, next: Next) -> Response {
   let start = Instant::now();
   let method = req.method().clone();
   let route = req
      .extensions()
      .get::<MatchedPath>()
      .map_or_else(|| "unmatched".to_string(), |m| m.as_str().to_string());
   let res = next.run(req).await;
   tracing::info!(
      "{} {} {} {}ms",
      method,
      route,
      res.status().as_u16(),
      start.elapsed().as_millis()
   );
   res
}

#[cfg(test)]
mod tests {
   use super::*;
   use axum::body::Body;
   use axum::routing::get;
   use std::io;
   use std::sync::Mutex;
   use tower::ServiceExt;

   #[derive(Clone, Default)]
   struct Buf(Arc<Mutex<Vec<u8>>>);

   impl io::Write for Buf {
      fn write(&mut self, data: &[u8]) -> io::Result<usize> {
         self.0.lock().unwrap().extend_from_slice(data);
         Ok(data.len())
      }
      fn flush(&mut self) -> io::Result<()> {
         Ok(())
      }
   }

   #[tokio::test(flavor = "current_thread")]
   async fn request_log_uses_the_route_template() {
      let buf = Buf::default();
      let writer = buf.clone();
      let subscriber = tracing_subscriber::fmt()
         .with_writer(move || writer.clone())
         .with_ansi(false)
         .finish();
      let _guard = tracing::subscriber::set_default(subscriber);

      let router = Router::new()
         .route("/api/receipt/{token}", get(|| async { "ok" }))
         .route("/api/receipt/{token}/answer", get(|| async { "ok" }))
         .route("/api/admin/reset/{token}", get(|| async { "ok" }))
         .layer(middleware::from_fn(request_log));
      for (uri, status, expected) in [
         (
            "/api/receipt/SECRET-RECEIPT?x=1",
            200,
            "/api/receipt/{token}",
         ),
         (
            "/api/receipt/SECRET-RECEIPT/answer",
            200,
            "/api/receipt/{token}/answer",
         ),
         (
            "/api/admin/reset/SECRET-RESET",
            200,
            "/api/admin/reset/{token}",
         ),
         ("/api/admin/reset/SECRET-RESET/extra", 404, "unmatched"),
      ] {
         let req = Request::builder()
            .uri(uri)
            .header(header::REFERER, "https://example.test/SECRET-REFERER")
            .body(Body::empty())
            .unwrap();
         let res = router.clone().oneshot(req).await.unwrap();
         assert_eq!(res.status(), status);
         let log = String::from_utf8(buf.0.lock().unwrap().clone()).unwrap();
         assert!(log.contains(&format!("GET {expected} {status} ")), "{log}");
         assert!(!log.contains("SECRET-") && !log.contains("x=1"), "{log}");
      }
   }
}
