#![allow(dead_code)]

use std::sync::Arc;

use axum::Router;
use axum::body::Body;
use axum::http::{HeaderMap, Request, header};
use bibliamap_submissions::clock::FakeClock;
use bibliamap_submissions::config::Config;
use bibliamap_submissions::db::Db;
use bibliamap_submissions::http::{AppState, app};
use bibliamap_submissions::mail::FakeMailer;
use http_body_util::BodyExt;
use serde_json::Value;
use tower::ServiceExt;

/// 2026-12-05T12:00:00Z
pub const T0: i64 = 1_796_472_000;

pub struct TestApp {
   pub router: Router,
   pub state: AppState,
   pub mailer: Arc<FakeMailer>,
   pub clock: Arc<FakeClock>,
}

pub struct TestResponse {
   pub status: u16,
   pub headers: HeaderMap,
   pub body: Vec<u8>,
}

impl TestResponse {
   pub fn json(&self) -> Value {
      serde_json::from_slice(&self.body).expect("response body is JSON")
   }

   pub fn text(&self) -> String {
      String::from_utf8(self.body.clone()).expect("response body is UTF-8")
   }
}

impl TestApp {
   pub fn new() -> TestApp {
      TestApp::with_config(Config::for_tests())
   }

   pub fn with_config(cfg: Config) -> TestApp {
      let mailer = Arc::new(FakeMailer::default());
      let clock = Arc::new(FakeClock::new(T0));
      let db = Db::open_in_memory().expect("in-memory db");
      let state = AppState::new(cfg, db, clock.clone(), mailer.clone());
      TestApp {
         router: app(state.clone()),
         state,
         mailer,
         clock,
      }
   }

   async fn send(&self, req: Request<Body>) -> TestResponse {
      let res = self
         .router
         .clone()
         .oneshot(req)
         .await
         .expect("router is infallible");
      let status = res.status().as_u16();
      let headers = res.headers().clone();
      let body = res
         .into_body()
         .collect()
         .await
         .expect("body")
         .to_bytes()
         .to_vec();
      TestResponse {
         status,
         headers,
         body,
      }
   }

   pub async fn get(&self, uri: &str) -> TestResponse {
      self.get_with(uri, &[]).await
   }

   pub async fn get_with(&self, uri: &str, headers: &[(&str, &str)]) -> TestResponse {
      let mut b = Request::builder().uri(uri);
      for (k, v) in headers {
         b = b.header(*k, *v);
      }
      self.send(b.body(Body::empty()).unwrap()).await
   }

   pub async fn post_json(&self, uri: &str, body: &Value) -> TestResponse {
      self.post_json_from(uri, body, "203.0.113.1").await
   }

   /// `ip` is sent as `X-Forwarded-For`, as the reverse proxy would.
   pub async fn post_json_from(&self, uri: &str, body: &Value, ip: &str) -> TestResponse {
      let payload = body.to_string();
      let req = Request::builder()
         .method("POST")
         .uri(uri)
         .header(header::CONTENT_TYPE, "application/json")
         .header(header::CONTENT_LENGTH, payload.len())
         .header("x-forwarded-for", ip)
         .body(Body::from(payload))
         .unwrap();
      self.send(req).await
   }

   pub async fn post_form(
      &self,
      uri: &str,
      fields: &[(&str, &str)],
      cookie: Option<&str>,
   ) -> TestResponse {
      let encoded = fields
         .iter()
         .map(|(k, v)| format!("{}={}", pct(k), pct(v)))
         .collect::<Vec<_>>()
         .join("&");
      let mut b = Request::builder()
         .method("POST")
         .uri(uri)
         .header(header::CONTENT_TYPE, "application/x-www-form-urlencoded")
         .header(header::ORIGIN, self.state.cfg.public_base_url.as_str());
      if let Some(c) = cookie {
         b = b.header(header::COOKIE, c);
      }
      self.send(b.body(Body::from(encoded)).unwrap()).await
   }
}

impl Default for TestApp {
   fn default() -> Self {
      TestApp::new()
   }
}

fn pct(s: &str) -> String {
   s.bytes()
      .map(|b| match b {
         b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
            (b as char).to_string()
         }
         _ => format!("%{b:02X}"),
      })
      .collect()
}
