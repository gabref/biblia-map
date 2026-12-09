mod common;

use std::sync::{Arc, Mutex};

use axum::Router;
use axum::extract::State;
use axum::http::{HeaderMap, StatusCode};
use axum::routing::post;
use bibliamap_submissions::clock::Clock;
use bibliamap_submissions::config::{Config, Secret};
use bibliamap_submissions::crypto::sha256_hex;
use bibliamap_submissions::mail::outbox::{self, Recipient};
use bibliamap_submissions::mail::templates::{self, Mail, OwnerNotice, ReceiptLink};
use bibliamap_submissions::mail::{Email, MailError, Mailer, ResendMailer};
use bibliamap_submissions::model::{Kind, Lang};
use bibliamap_submissions::trust::Trust;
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

async fn serve_error(status: u16, body: &'static str) -> String {
   let router = Router::new().route(
      "/emails",
      post(move || async move { (StatusCode::from_u16(status).unwrap(), body) }),
   );
   let tcp = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
   let url = format!("http://{}", tcp.local_addr().unwrap());
   tokio::spawn(async move { axum::serve(tcp, router).await.unwrap() });
   url
}

#[tokio::test]
async fn a_409_retries_only_for_concurrent_idempotent_requests() {
   let url = serve_error(
      409,
      r#"{"name":"concurrent_idempotent_requests","message":"x"}"#,
   )
   .await;
   let err = mailer(url).send(&email()).await.unwrap_err();
   assert_eq!(
      err,
      MailError::Retry("HTTP 409 concurrent_idempotent_requests".into())
   );
   let url = serve_error(
      409,
      r#"{"name":"invalid_idempotent_request","message":"reader@example.org"}"#,
   )
   .await;
   let err = mailer(url).send(&email()).await.unwrap_err();
   assert_eq!(
      err,
      MailError::Permanent("HTTP 409 invalid_idempotent_request".into())
   );
   let url = serve_error(409, "not json").await;
   let err = mailer(url).send(&email()).await.unwrap_err();
   assert_eq!(err, MailError::Permanent("HTTP 409".into()));
}

fn email() -> Email {
   Email {
      to: "owner@example.test".into(),
      subject: "S".into(),
      text: "T".into(),
      html: None,
      idempotency_key: "event-7".into(),
   }
}

fn mailer(url: String) -> ResendMailer {
   ResendMailer::new(
      Secret::new("re_test"),
      "BibliaMap <bibliamap@example.test>".into(),
      url,
   )
   .unwrap()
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
async fn resend_gets_the_html_part_next_to_the_text() {
   let (url, seen) = serve(200).await;
   let email = Email {
      html: Some("<p>T</p>".into()),
      ..email()
   };
   mailer(url).send(&email).await.unwrap();
   let seen = seen.lock().unwrap();
   assert_eq!(
      seen[0].2,
      json!({"from": "BibliaMap <bibliamap@example.test>", "to": ["owner@example.test"], "subject": "S", "text": "T", "html": "<p>T</p>"})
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
      &Mail {
         subject: "Reset".into(),
         text: "https://secret/link".into(),
         html: "<a href=\"https://secret/link\">x</a>".into(),
      },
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
   // the real mail carried the link, in both parts; the row keeps neither
   assert_eq!(app.mailer.sent()[0].text, "https://secret/link");
   assert_eq!(
      app.mailer.sent()[0].html.as_deref(),
      Some("<a href=\"https://secret/link\">x</a>")
   );
   assert_eq!(
      rows(
         &app,
         "SELECT count(*) FROM email_outbox WHERE html IS NOT NULL OR text LIKE '%secret%'"
      ),
      0
   );
   // the cap is now reached for send_now too
   let mail = Mail {
      subject: "Reset".into(),
      text: "x".into(),
      html: "x".into(),
   };
   let err = outbox::send_now(&app.state, Recipient::Owner, "reset-def", &mail).await;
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

fn insert_titled_submission(app: &TestApp) {
   app.state.db.with(|c| {
      c.execute(
         "INSERT INTO submission (id, ref_year, ref_seq, reference, created_at, updated_at, state, kind, lang, title, email, notice_version, licence_version) \
          VALUES (1, 2026, 1, 'RS-2026-0001', 0, 0, 'received', 'event', 'it', 'Secret title', 'c@example.org', 'n', 'l')",
         [],
      )
      .unwrap();
   });
}

#[tokio::test]
async fn withdrawing_drops_queued_mail_and_blanks_sent_text() {
   let app = TestApp::with_config(Config {
      global_daily_limit: 1,
      ..Config::for_tests()
   });
   insert_titled_submission(&app);
   let now = app.clock.now();
   app.state.db.with(|c| {
      outbox::enqueue(
         c,
         "sent-1",
         Some(1),
         Recipient::Owner,
         "New: Secret title",
         "Secret title body",
         now,
      )
      .unwrap();
      outbox::enqueue(
         c,
         "held-1",
         Some(1),
         Recipient::Owner,
         "Again: Secret title",
         "Secret title again",
         now,
      )
      .unwrap();
   });
   let d = outbox::deliver_due(&app.state).await;
   assert_eq!((d.sent, d.capped), (1, 1));
   app.state.db.with(|c| {
      bibliamap_submissions::store::withdraw(
         c,
         1,
         bibliamap_submissions::model::Actor::Contributor,
         now,
      )
      .unwrap();
   });
   app.clock.advance(86_400);
   let d = outbox::deliver_due(&app.state).await;
   assert_eq!((d.sent, d.capped), (0, 0));
   assert_eq!(app.mailer.sent().len(), 1);
   assert_eq!(
      rows(
         &app,
         "SELECT count(*) FROM email_outbox WHERE idempotency_key = 'held-1'"
      ),
      0
   );
   assert_eq!(
      rows(
         &app,
         "SELECT count(*) FROM email_outbox WHERE subject LIKE '%Secret%' OR text LIKE '%Secret%'"
      ),
      0
   );
   assert_eq!(
      rows(
         &app,
         "SELECT count(*) FROM email_outbox WHERE idempotency_key = 'sent-1' AND sent_at IS NOT NULL"
      ),
      1
   );
}

#[tokio::test]
async fn erasing_content_scrubs_the_outbox_too() {
   let app = TestApp::new();
   insert_titled_submission(&app);
   let now = app.clock.now();
   app.state.db.with(|c| {
      outbox::enqueue(
         c,
         "queued-1",
         Some(1),
         Recipient::Owner,
         "Secret title",
         "Secret title",
         now,
      )
      .unwrap();
      bibliamap_submissions::store::purge_content(c, 1, now).unwrap();
   });
   assert_eq!(rows(&app, "SELECT count(*) FROM email_outbox"), 0);
}

struct Racing {
   db: bibliamap_submissions::db::Db,
   outcome: Result<(), MailError>,
}

impl Mailer for Racing {
   fn send<'a>(
      &'a self,
      _email: &'a Email,
   ) -> bibliamap_submissions::mail::BoxFuture<'a, Result<(), MailError>> {
      Box::pin(async move {
         self.db.with(|c| {
            c.execute(
               "DELETE FROM email_outbox WHERE idempotency_key = 'event-1'",
               [],
            )
            .unwrap();
            outbox::enqueue(
               c,
               "event-2",
               None,
               Recipient::Owner,
               "S",
               "T",
               9_999_999_999,
            )
            .unwrap(); // not due yet
         });
         self.outcome.clone()
      })
   }
}

#[tokio::test]
async fn a_row_reusing_an_id_is_not_marked_by_an_in_flight_send() {
   for outcome in [Ok(()), Err(MailError::Permanent("HTTP 422".into()))] {
      let db = bibliamap_submissions::db::Db::open_in_memory().unwrap();
      let clock = Arc::new(bibliamap_submissions::clock::FakeClock::new(common::T0));
      let state = bibliamap_submissions::http::AppState::new(
         Config::for_tests(),
         db.clone(),
         clock,
         Arc::new(Racing {
            db: db.clone(),
            outcome,
         }),
      );
      db.with(|c| outbox::enqueue(c, "event-1", None, Recipient::Owner, "S", "T", 0).unwrap());
      outbox::deliver_due(&state).await;
      let (sent, failed): (Option<i64>, Option<i64>) = db.with(|c| {
         c.query_row(
            "SELECT sent_at, failed_at FROM email_outbox WHERE idempotency_key = 'event-2'",
            [],
            |r| Ok((r.get(0)?, r.get(1)?)),
         )
         .unwrap()
      });
      assert_eq!((sent, failed), (None, None));
   }
}

const NONCE: [u8; 16] = [9; 16];

/// Submission 1 with a derived receipt token at `generation` (or a random one), and its token.
fn insert_with_receipt(app: &TestApp, generation: Option<i64>) -> String {
   insert_submission(app, Some("c@example.org"));
   let token = match generation {
      Some(g) => app.state.cfg.receipt_key().token(1, g, &NONCE),
      None => bibliamap_submissions::crypto::random_token(),
   };
   app.state.db.with(|c| {
      c.execute(
         "UPDATE submission SET receipt_hash = ?1, receipt_generation = ?2, receipt_nonce = ?3 WHERE id = 1",
         rusqlite::params![
            sha256_hex(token.as_bytes()),
            generation.unwrap_or(0),
            generation.map(|_| NONCE.to_vec())
         ],
      )
      .unwrap();
   });
   token
}

fn mail_with_link() -> Mail {
   Mail {
      subject: "Your link".into(),
      text: format!("Open {}\n", outbox::RECEIPT_LINK),
      html: format!("<a href=\"{0}\">{0}</a>", outbox::RECEIPT_LINK),
   }
}

#[tokio::test]
async fn the_receipt_link_is_filled_in_at_send_time_and_never_stored() {
   let app = TestApp::with_config(Config {
      public_base_url: "https://x.example/a&b".into(),
      ..Config::for_tests()
   });
   let token = insert_with_receipt(&app, Some(2));
   let now = app.clock.now();
   app.state.db.with(|c| {
      outbox::enqueue_mail(
         c,
         "event-1",
         Some(1),
         Recipient::Contributor,
         &mail_with_link(),
         now,
      )
      .unwrap();
   });
   let stored = "SELECT count(*) FROM email_outbox WHERE text LIKE '%research/status%' OR html LIKE '%research/status%'";
   assert_eq!(rows(&app, stored), 0);
   assert_eq!(outbox::deliver_due(&app.state).await.sent, 1);
   let sent = &app.mailer.sent()[0];
   let url = format!("https://x.example/a&b/research/status/{token}");
   assert_eq!(sent.text, format!("Open {url}\n"));
   let escaped = url.replace('&', "&amp;");
   assert_eq!(
      sent.html.as_deref(),
      Some(format!("<a href=\"{escaped}\">{escaped}</a>").as_str())
   );
   assert!(!sent.subject.contains('\u{1}'));
   // the sent row still holds the placeholder only
   assert_eq!(rows(&app, stored), 0);
   assert_eq!(
      rows(
         &app,
         &format!(
            "SELECT count(*) FROM email_outbox WHERE text LIKE '%{token}%' OR html LIKE '%{token}%'"
         )
      ),
      0
   );
}

#[tokio::test]
async fn a_new_receipt_link_made_after_queueing_is_the_one_sent() {
   let app = TestApp::new();
   insert_with_receipt(&app, Some(0));
   let now = app.clock.now();
   app.state.db.with(|c| {
      outbox::enqueue_mail(
         c,
         "event-1",
         Some(1),
         Recipient::Contributor,
         &mail_with_link(),
         now,
      )
      .unwrap();
      bibliamap_submissions::store::reissue_receipt(c, &app.state.cfg.receipt_key(), 1, now)
         .unwrap()
         .unwrap();
   });
   outbox::deliver_due(&app.state).await;
   let fresh = app.state.cfg.receipt_key().token(1, 1, &NONCE);
   assert!(app.mailer.sent()[0].text.contains(&fresh));
}

/// A contributor mail as the notices queue it: both variants, the link as the placeholder.
fn queued_question() -> Mail {
   templates::question_for_you("RS-2026-0001", Lang::En, "Which page?", ReceiptLink::Queued)
}

fn enqueue_mail(app: &TestApp, mail: &Mail) {
   let now = app.clock.now();
   app.state.db.with(|c| {
      outbox::enqueue_mail(c, "event-1", Some(1), Recipient::Contributor, mail, now).unwrap();
   });
}

#[tokio::test]
async fn a_queued_mail_goes_out_with_the_link_when_it_can_be_rebuilt() {
   let app = TestApp::new();
   let token = insert_with_receipt(&app, Some(0));
   enqueue_mail(&app, &queued_question());
   assert_eq!(outbox::deliver_due(&app.state).await.sent, 1);
   let sent = &app.mailer.sent()[0];
   for part in [&sent.text, sent.html.as_ref().unwrap()] {
      assert!(part.contains(&token));
      assert!(!part.contains("the private link you kept"));
      assert!(!part.contains('\u{1}'));
   }
}

#[tokio::test]
async fn a_mail_whose_link_cannot_be_rebuilt_goes_out_without_it() {
   // the server key changed since the link was made: the hash no longer matches
   let app = TestApp::new();
   insert_with_receipt(&app, None);
   enqueue_mail(&app, &queued_question());
   assert_eq!(outbox::deliver_due(&app.state).await.sent, 1);
   let sent = &app.mailer.sent()[0];
   for part in [&sent.text, sent.html.as_ref().unwrap()] {
      assert!(part.contains("Open the private link you kept"));
      assert!(part.contains("Which page?"));
      assert!(!part.contains("/research/status/"));
      assert!(!part.contains('\u{1}'));
   }
}

#[tokio::test]
async fn the_owner_notice_says_when_the_link_cannot_be_rebuilt() {
   let app = TestApp::new();
   insert_with_receipt(&app, None);
   let sources = [];
   let mail = templates::new_submission(&OwnerNotice {
      reference: "RS-2026-0001",
      kind: Kind::Event,
      lang: Lang::En,
      title: "T",
      existing_entry: None,
      claim: "C",
      sources: &sources,
      reasoning: None,
      credit_name: None,
      email: None,
      spam_score: 0,
      spam_reasons: &[],
      receipt: ReceiptLink::Queued,
      admin_url: "https://x.example/api/admin/submissions/1",
      trust: &Trust::default(),
   });
   let now = app.clock.now();
   app.state.db.with(|c| {
      outbox::enqueue_mail(c, "event-1", Some(1), Recipient::Owner, &mail, now).unwrap();
   });
   assert_eq!(outbox::deliver_due(&app.state).await.sent, 1);
   let sent = &app.mailer.sent()[0];
   for part in [&sent.text, sent.html.as_ref().unwrap()] {
      assert!(part.contains("Private link unavailable (server key changed)"));
      assert!(!part.contains("/research/status/"));
      assert!(!part.contains('\u{1}'));
   }
}

#[tokio::test]
async fn a_mail_with_only_the_placeholder_is_not_sent_without_a_link() {
   let app = TestApp::new();
   insert_with_receipt(&app, None);
   enqueue_mail(&app, &mail_with_link());
   let d = outbox::deliver_due(&app.state).await;
   assert_eq!((d.sent, d.skipped), (0, 1));
   let err: String = app.state.db.with(|c| {
      c.query_row("SELECT last_error FROM email_outbox", [], |r| r.get(0))
         .unwrap()
   });
   assert_eq!(err, "no link");
}

#[tokio::test]
async fn a_retried_mail_rebuilds_the_link_on_the_next_pass() {
   let app = TestApp::new();
   let token = insert_with_receipt(&app, Some(0));
   enqueue_mail(&app, &queued_question());
   app.mailer.fail_next(MailError::Retry("timeout".into()));
   let d = outbox::deliver_due(&app.state).await;
   assert_eq!((d.sent, d.retried), (0, 1));
   // the row still holds the placeholder, not the link
   assert_eq!(
      rows(
         &app,
         &format!(
            "SELECT count(*) FROM email_outbox WHERE text LIKE '%{token}%' OR html LIKE '%{token}%'"
         )
      ),
      0
   );
   app.clock.advance(60);
   assert_eq!(outbox::deliver_due(&app.state).await.sent, 1);
   assert!(app.mailer.sent()[0].text.contains(&token));
}

#[tokio::test]
async fn plain_queued_mail_goes_out_as_text_only() {
   let app = TestApp::new();
   enqueue(&app, "event-1", Recipient::Owner, None);
   outbox::deliver_due(&app.state).await;
   assert_eq!(app.mailer.sent()[0].html, None);
}

#[tokio::test]
async fn erasing_blanks_the_html_part_of_sent_mail() {
   let app = TestApp::new();
   insert_titled_submission(&app);
   let now = app.clock.now();
   app.state.db.with(|c| {
      let mail = Mail {
         subject: "New: Secret title".into(),
         text: "Secret title".into(),
         html: "<h1>Secret title</h1>".into(),
      };
      outbox::enqueue_mail(c, "sent-1", Some(1), Recipient::Owner, &mail, now).unwrap();
   });
   assert_eq!(outbox::deliver_due(&app.state).await.sent, 1);
   app.state.db.with(|c| {
      bibliamap_submissions::store::withdraw(c, 1, bibliamap_submissions::model::Actor::Owner, now)
         .unwrap();
   });
   assert_eq!(
      rows(
         &app,
         "SELECT count(*) FROM email_outbox WHERE html LIKE '%Secret%'"
      ),
      0
   );
}

#[tokio::test]
async fn a_mail_with_a_marker_left_is_never_handed_over() {
   let app = TestApp::new();
   insert_submission(&app, Some("c@example.test"));
   let now = app.state.clock.now();
   let broken = [
      // a link variant that was never closed
      format!("Hello {}with the link", outbox::LINK_ON),
      // a stray end of a variant
      format!("Hello{}", outbox::LINK_END),
      // a stand-in that was not rendered
      format!(
         "Hello {}",
         bibliamap_submissions::mail::notices::OWNER_NOTICE
      ),
      // a marker in the subject
      "Hello".to_owned(),
   ];
   for (i, text) in broken.iter().enumerate() {
      let mail = Mail {
         subject: if i == 3 {
            format!("S{}", outbox::LINK_END)
         } else {
            "S".into()
         },
         text: text.clone(),
         html: "<p>fine</p>".into(),
      };
      app.state.db.with(|c| {
         outbox::enqueue_mail(
            c,
            &format!("k{i}"),
            Some(1),
            Recipient::Contributor,
            &mail,
            now,
         )
         .unwrap()
      });
   }
   let mail = Mail {
      subject: "S".into(),
      text: "fine".into(),
      html: format!("<p>{}</p>", outbox::LINK_OFF),
   };
   app.state
      .db
      .with(|c| outbox::enqueue_mail(c, "html", Some(1), Recipient::Owner, &mail, now).unwrap());
   let d = outbox::deliver_due(&app.state).await;
   assert_eq!(d.sent, 0);
   assert!(app.mailer.sent().is_empty());
   assert_eq!(
      rows(
         &app,
         "SELECT count(*) FROM email_outbox WHERE failed_at IS NOT NULL AND last_error = 'template marker left'"
      ),
      5
   );

   // Text a person typed, even "[reset link]", is not a marker.
   let mail = Mail {
      subject: "S".into(),
      text: "I wrote [reset link] here".into(),
      html: "<p>[reset link]</p>".into(),
   };
   app.state
      .db
      .with(|c| outbox::enqueue_mail(c, "typed", Some(1), Recipient::Owner, &mail, now).unwrap());
   assert_eq!(outbox::deliver_due(&app.state).await.sent, 1);

   // send_now refuses too
   let mail = Mail {
      subject: "Reset".into(),
      text: format!("Open {}", outbox::RECEIPT_LINK),
      html: "<p>x</p>".into(),
   };
   let err = outbox::send_now(&app.state, Recipient::Owner, "reset-x", &mail).await;
   assert!(matches!(err, Err(MailError::Permanent(ref m)) if m == "template marker left"));
   assert_eq!(app.mailer.sent().len(), 1);
}
