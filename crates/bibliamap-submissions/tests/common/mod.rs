#![allow(dead_code)]

use std::sync::Arc;
use std::sync::atomic::{AtomicU32, Ordering};

use axum::Router;
use axum::body::Body;
use axum::http::{HeaderMap, Request, header};
use bibliamap_submissions::clock::FakeClock;
use bibliamap_submissions::config::Config;
use bibliamap_submissions::crypto::sha256_hex;
use bibliamap_submissions::db::Db;
use bibliamap_submissions::http::{AppState, app};
use bibliamap_submissions::mail::FakeMailer;
use http_body_util::BodyExt;
use serde_json::{Value, json};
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

   /// A POST without `Content-Length`, as a chunked body arrives.
   pub async fn post_raw(&self, uri: &str, bytes: Vec<u8>) -> TestResponse {
      let req = Request::builder()
         .method("POST")
         .uri(uri)
         .header(header::CONTENT_TYPE, "application/json")
         .header("x-forwarded-for", "203.0.113.1")
         .body(Body::from(bytes))
         .unwrap();
      self.send(req).await
   }

   /// A new challenge, requested from `ip`.
   pub async fn challenge_from(&self, ip: &str) -> Value {
      let res = self
         .get_with("/api/submissions/challenge", &[("x-forwarded-for", ip)])
         .await;
      assert_eq!(res.status, 200);
      res.json()
   }

   /// Fetches a challenge, lets 10 s pass, solves it and posts `form` from `ip`.
   pub async fn submit_from(&self, form: Value, ip: &str) -> TestResponse {
      let challenge = self.challenge_from(ip).await;
      self.clock.advance(10);
      self.submit_with_from(&solve(&challenge), form, ip).await
   }

   /// Like `submit_from`, with a fresh client address, so fixture rows never meet the limits.
   pub async fn submit(&self, form: Value) -> TestResponse {
      self.submit_from(form, &fresh_ip()).await
   }

   pub async fn submit_with(&self, solution: &Value, form: Value) -> TestResponse {
      self.submit_with_from(solution, form, &fresh_ip()).await
   }

   pub async fn submit_with_from(
      &self,
      solution: &Value,
      mut form: Value,
      ip: &str,
   ) -> TestResponse {
      form["pow"] = solution.clone();
      self.post_json_from("/api/submissions", &form, ip).await
   }

   pub fn count(&self, table: &str) -> i64 {
      self.state.db.with(|conn| {
         conn
            .query_row(&format!("SELECT count(*) FROM {table}"), [], |r| r.get(0))
            .unwrap()
      })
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

static COUNTER: AtomicU32 = AtomicU32::new(1);

fn fresh_ip() -> String {
   format!(
      "198.51.100.{}",
      1 + COUNTER.fetch_add(1, Ordering::Relaxed) % 250
   )
}

/// A complete, valid form. Each call words the claim differently, so rows never look like duplicates.
pub fn valid_form() -> Value {
   let n = COUNTER.fetch_add(1, Ordering::Relaxed);
   json!({
      "kind": "person",
      "title": "Abraham",
      "existingEntry": null,
      "claim": format!("Abraham was born in 2018 BCE (claim {n})."),
      "sources": [{"basis": "scripture", "citation": "Genesis 11:26", "link": null}],
      "reasoning": "Counting back from the exodus.",
      "credit": true,
      "name": "Anna",
      "email": "anna@example.test",
      "age16": true,
      "licence": true,
      "privacy": true,
      "noticeVersion": "2026-12-05",
      "licenceVersion": "2026-12-05",
      "lang": "en",
      "website": null
   })
}

/// Brute-forces the proof of work of a challenge.
pub fn solve(challenge: &Value) -> Value {
   let salt = challenge["salt"].as_str().unwrap();
   let target = challenge["challenge"].as_str().unwrap();
   let max = challenge["maxNumber"].as_u64().unwrap();
   let number = (0..=max)
      .find(|n| sha256_hex(format!("{salt}{n}").as_bytes()) == target)
      .expect("the number is within the range");
   json!({
      "algorithm": challenge["algorithm"],
      "challenge": challenge["challenge"],
      "number": number,
      "salt": challenge["salt"],
      "signature": challenge["signature"],
   })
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
