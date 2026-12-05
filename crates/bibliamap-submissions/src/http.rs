//! Router, shared state and the middleware every response passes through.

use std::sync::Arc;
use std::time::{Duration, Instant};

use axum::Router;
use axum::extract::{MatchedPath, Request, State};
use axum::http::{HeaderValue, Method, StatusCode, header};
use axum::middleware::{self, Next};
use axum::response::Response;
use axum::routing::get;
use tokio::sync::Notify;
use tower_http::limit::RequestBodyLimitLayer;
use tower_http::timeout::TimeoutLayer;

use crate::challenge::UsedChallenges;
use crate::clock::Clock;
use crate::config::Config;
use crate::db::Db;
use crate::mail::Mailer;
use crate::ratelimit::RateLimiter;

#[derive(Clone)]
pub struct AppState {
   pub cfg: Arc<Config>,
   pub db: Db,
   pub clock: Arc<dyn Clock>,
   pub mailer: Arc<dyn Mailer>,
   limits: Arc<RateLimiter>,
   challenges: Arc<UsedChallenges>,
   outbox_wake: Arc<Notify>,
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
      }
   }

   /// Tells the outbox worker there is mail to deliver now; call after committing an enqueue.
   pub fn wake_outbox(&self) {
      self.outbox_wake.notify_one();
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
}

const BODY_LIMIT: usize = 32 * 1024;
const REQUEST_TIMEOUT: Duration = Duration::from_secs(10);

pub fn app(state: AppState) -> Router {
   Router::new()
      .route("/api/health", get(health))
      .with_state(state)
      .layer(RequestBodyLimitLayer::new(BODY_LIMIT))
      .layer(TimeoutLayer::with_status_code(
         StatusCode::REQUEST_TIMEOUT,
         REQUEST_TIMEOUT,
      ))
      .layer(middleware::from_fn(security_headers))
      .layer(middleware::from_fn(request_log))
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
   let sensitive = req.method() == Method::POST
      || path == "/api/admin"
      || path.starts_with("/api/admin/")
      || path == "/api/receipt"
      || path.starts_with("/api/receipt/");
   let mut res = next.run(req).await;
   let headers = res.headers_mut();
   headers.insert(
      header::X_CONTENT_TYPE_OPTIONS,
      HeaderValue::from_static("nosniff"),
   );
   headers.insert("x-robots-tag", HeaderValue::from_static("noindex"));
   if sensitive {
      headers.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
      headers.insert(
         header::REFERRER_POLICY,
         HeaderValue::from_static("no-referrer"),
      );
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
         .layer(middleware::from_fn(request_log));
      let req = Request::builder()
         .uri("/api/receipt/SECRET-TOKEN-123?x=1")
         .body(Body::empty())
         .unwrap();
      let res = router.oneshot(req).await.unwrap();
      assert_eq!(res.status(), 200);

      let line = String::from_utf8(buf.0.lock().unwrap().clone()).unwrap();
      assert!(line.contains("GET /api/receipt/{token} 200"), "{line}");
      assert!(
         !line.contains("SECRET-TOKEN-123") && !line.contains("x=1"),
         "{line}"
      );
   }
}
