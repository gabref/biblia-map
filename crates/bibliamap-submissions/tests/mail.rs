mod common;

use std::sync::{Arc, Mutex};

use axum::Router;
use axum::extract::State;
use axum::http::{HeaderMap, StatusCode};
use axum::routing::post;
use bibliamap_submissions::clock::Clock;
use bibliamap_submissions::config::{Config, Secret};
use bibliamap_submissions::mail::outbox::{self, Recipient};
use bibliamap_submissions::mail::{Email, MailError, Mailer, ResendMailer};
use common::TestApp;
use serde_json::{Value, json};

type Seen = Arc<Mutex<Vec<(String, Vec<(String, String)>, Value)>>>;

#[derive(Clone)]
struct Listener {
   seen: Seen,
   status: u16,
}

async fn handle(
   State(l): State<Listener>,
   headers: HeaderMap,
   body: String,
) -> (StatusCode, String) {
   let hs = headers
      .iter()
      .map(|(k, v)| (k.to_string(), v.to_str().unwrap_or_default().to_string()))
      .collect();
   l.seen
      .lock()
      .unwrap()
      .push(("/emails".into(), hs, serde_json::from_str(&body).unwrap()));
   (
      StatusCode::from_u16(l.status).unwrap(),
      r#"{"id":"x"}"#.into(),
   )
}

async fn serve(status: u16) -> (String, Seen) {
   let seen = Seen::default();
   let router = Router::new()
      .route("/emails", post(handle))
      .with_state(Listener {
         seen: seen.clone(),
         status,
      });
   let tcp = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
   let url = format!("http://{}", tcp.local_addr().unwrap());
   tokio::spawn(async move { axum::serve(tcp, router).await.unwrap() });
   (url, seen)
}

fn email() -> Email {
   Email {
      to: "owner@example.test".into(),
      subject: "S".into(),
      text: "T".into(),
      idempotency_key: "event-7".into(),
   }
}

fn mailer(url: String) -> ResendMailer {
   ResendMailer::new(
      Secret::new("re_test"),
      "BibliaMap <bibliamap@example.test>".into(),
      url,
   )
}

#[tokio::test]
async fn resend_gets_bearer_idempotency_key_and_text_only() {
   let (url, seen) = serve(200).await;
   mailer(url).send(&email()).await.unwrap();
   let seen = seen.lock().unwrap();
   let (path, headers, body) = &seen[0];
   let h = |n: &str| {
      headers
         .iter()
         .find(|(k, _)| k == n)
         .map(|(_, v)| v.as_str())
   };
   assert_eq!(path, "/emails");
   assert_eq!(h("authorization"), Some("Bearer re_test"));
   assert_eq!(h("idempotency-key"), Some("event-7"));
   assert_eq!(h("content-type"), Some("application/json"));
   assert_eq!(
      *body,
      json!({"from": "BibliaMap <bibliamap@example.test>", "to": ["owner@example.test"], "subject": "S", "text": "T"})
   );
}

#[tokio::test]
async fn resend_classifies_failures_without_leaking() {
   let (url, _) = serve(503).await;
   let err = mailer(url).send(&email()).await.unwrap_err();
   assert_eq!(err, MailError::Retry("HTTP 503".into()));
   let (url, _) = serve(429).await;
   assert!(matches!(
      mailer(url).send(&email()).await,
      Err(MailError::Retry(_))
   ));
   let (url, _) = serve(422).await;
   let err = mailer(url).send(&email()).await.unwrap_err();
   assert_eq!(err, MailError::Permanent("HTTP 422".into()));
   // nothing listens here
   let err = mailer("http://127.0.0.1:1".into())
      .send(&email())
      .await
      .unwrap_err();
   let MailError::Retry(msg) = err else {
      panic!("network errors retry")
   };
   assert!(!msg.contains("127.0.0.1") && !msg.contains("owner@"));
}

fn enqueue(app: &TestApp, key: &str, recipient: Recipient, submission_id: Option<i64>) {
   let now = app.state.clock.now();
   app.state.db.with(|c| {
      outbox::enqueue(c, key, submission_id, recipient, "S", "T", now).unwrap();
   });
}

fn rows(app: &TestApp, sql: &str) -> i64 {
   app.state
      .db
      .with(|c| c.query_row(sql, [], |r| r.get(0)).unwrap())
}

fn insert_submission(app: &TestApp, email: Option<&str>) {
   app.state.db.with(|c| {
      c.execute(
         "INSERT INTO submission (id, ref_year, ref_seq, reference, created_at, updated_at, state, kind, lang, email, notice_version, licence_version) \
          VALUES (1, 2026, 1, 'RS-2026-0001', 0, 0, 'received', 'event', 'it', ?1, 'n', 'l')",
         [email],
      )
      .unwrap();
   });
}

#[tokio::test]
async fn enqueue_ignores_a_duplicate_key() {
   let app = TestApp::new();
   enqueue(&app, "event-1", Recipient::Owner, None);
   enqueue(&app, "event-1", Recipient::Owner, None);
   assert_eq!(rows(&app, "SELECT count(*) FROM email_outbox"), 1);
}

#[tokio::test]
async fn failed_sends_are_retried_with_backoff() {
   let app = TestApp::new();
   enqueue(&app, "event-1", Recipient::Owner, None);
   app.mailer.fail_next(MailError::Retry("HTTP 503".into()));
   let d = outbox::deliver_due(&app.state).await;
   assert_eq!((d.sent, d.retried), (0, 1));
   assert!(app.mailer.sent().is_empty());
   let d = outbox::deliver_due(&app.state).await;
   assert_eq!((d.sent, d.retried, d.capped), (0, 0, 0));
   app.clock.advance(60);
   let d = outbox::deliver_due(&app.state).await;
   assert_eq!(d.sent, 1);
   let sent = app.mailer.sent();
   assert_eq!(sent[0].to, "owner@example.test");
   assert_eq!(sent[0].idempotency_key, "event-1");
}

#[tokio::test]
async fn backoff_doubles_and_gives_up_after_twelve_attempts() {
   let app = TestApp::new();
   enqueue(&app, "event-1", Recipient::Owner, None);
   let mut waits = vec![];
   for _ in 0..12 {
      app.mailer.fail_next(MailError::Retry("HTTP 500".into()));
      outbox::deliver_due(&app.state).await;
      let next = rows(&app, "SELECT next_attempt_at FROM email_outbox");
      waits.push(next - app.clock.now());
      app.clock.set(next);
   }
   assert_eq!(waits[..3], [60, 120, 240]);
   assert_eq!(waits[10], 21_600);
   assert_eq!(
      rows(&app, "SELECT failed_at IS NOT NULL FROM email_outbox"),
      1
   );
   assert_eq!(outbox::deliver_due(&app.state).await.sent, 0);
}

#[tokio::test]
async fn a_permanent_failure_is_final() {
   let app = TestApp::new();
   enqueue(&app, "event-1", Recipient::Owner, None);
   app.mailer
      .fail_next(MailError::Permanent("HTTP 422".into()));
   let d = outbox::deliver_due(&app.state).await;
   assert_eq!((d.failed, d.sent), (1, 0));
   app.clock.advance(100_000);
   assert_eq!(outbox::deliver_due(&app.state).await.sent, 0);
   assert!(app.mailer.sent().is_empty());
}

#[tokio::test]
async fn the_daily_cap_holds_mail_until_the_next_utc_day() {
   let app = TestApp::with_config(Config {
      global_daily_limit: 2,
      ..Config::for_tests()
   });
   for i in 1..=3 {
      enqueue(&app, &format!("event-{i}"), Recipient::Owner, None);
   }
   let d = outbox::deliver_due(&app.state).await;
   assert_eq!((d.sent, d.capped), (2, 1));
   app.clock.set(1_796_515_200);
   let d = outbox::deliver_due(&app.state).await;
   assert_eq!(d.sent, 1);
}

#[tokio::test]
async fn a_reset_mail_counts_against_the_same_cap() {
   let app = TestApp::with_config(Config {
      global_daily_limit: 2,
      ..Config::for_tests()
   });
   outbox::send_now(
      &app.state,
      Recipient::Owner,
      "reset-abc",
      "Reset",
      "https://secret/link",
   )
   .await
   .unwrap();
   enqueue(&app, "event-1", Recipient::Owner, None);
   enqueue(&app, "event-2", Recipient::Owner, None);
   let d = outbox::deliver_due(&app.state).await;
   assert_eq!((d.sent, d.capped), (1, 1));
   let (subject, text): (String, String) = app.state.db.with(|c| {
      c.query_row(
         "SELECT subject, text FROM email_outbox WHERE idempotency_key = 'reset-abc' AND sent_at IS NOT NULL",
         [],
         |r| Ok((r.get(0)?, r.get(1)?)),
      )
      .unwrap()
   });
   assert_eq!((subject.as_str(), text.as_str()), ("Reset", "[reset link]"));
   // the real mail carried the link
   assert_eq!(app.mailer.sent()[0].text, "https://secret/link");
   // the cap is now reached for send_now too
   let err = outbox::send_now(&app.state, Recipient::Owner, "reset-def", "Reset", "x").await;
   assert!(matches!(err, Err(MailError::Retry(_))));
}

#[tokio::test]
async fn a_removed_contributor_address_skips_the_mail() {
   let app = TestApp::new();
   insert_submission(&app, None);
   enqueue(&app, "event-1", Recipient::Contributor, Some(1));
   let d = outbox::deliver_due(&app.state).await;
   assert_eq!((d.skipped, d.sent), (1, 0));
   assert!(app.mailer.sent().is_empty());
   let err: String = app.state.db.with(|c| {
      c.query_row(
         "SELECT last_error FROM email_outbox WHERE failed_at IS NOT NULL",
         [],
         |r| r.get(0),
      )
      .unwrap()
   });
   assert_eq!(err, "no address");
}

#[tokio::test]
async fn recipients_resolve_at_send_time() {
   let app = TestApp::new();
   app.state.db.with(|c| {
      c.execute(
         "INSERT INTO admin (id, email, password_hash) VALUES (1, 'boss@example.test', 'h')",
         [],
      )
      .unwrap();
   });
   insert_submission(&app, Some("c@example.org"));
   enqueue(&app, "event-1", Recipient::Admin, None);
   enqueue(&app, "event-2", Recipient::Contributor, Some(1));
   assert_eq!(outbox::deliver_due(&app.state).await.sent, 2);
   let to: Vec<String> = app.mailer.sent().into_iter().map(|e| e.to).collect();
   assert_eq!(to, ["boss@example.test", "c@example.org"]);
}
