mod common;

use bibliamap_submissions::mail::outbox::deliver_due;
use bibliamap_submissions::model::{Actor, State};
use bibliamap_submissions::store;
use bibliamap_submissions::tasks::{Maintenance, backup_if_due, run_maintenance};
use common::{T0, TestApp, valid_form};
use rusqlite::OptionalExtension;
use serde_json::{Value, json};

const D: i64 = 86_400;

struct Row {
   id: i64,
   token: String,
   /// When the row was created (`submit` moves the clock, so rows differ by seconds).
   at: i64,
}

async fn make(app: &TestApp, form: Value) -> Row {
   let res = app.submit(form).await;
   assert_eq!(res.status, 202);
   let token = res.json()["token"].as_str().unwrap().to_owned();
   let reference = res.json()["reference"].as_str().unwrap().to_owned();
   let id = app.state.db.with(|c| {
      c.query_row(
         "SELECT id FROM submission WHERE reference = ?1",
         [reference],
         |r| r.get(0),
      )
      .unwrap()
   });
   let at = col(app, id, "created_at");
   Row { id, token, at }
}

fn go(app: &TestApp, row: &Row, path: &[State]) {
   go_at(app, row, path, row.at);
}

fn go_at(app: &TestApp, row: &Row, path: &[State], now: i64) {
   app.clock.set(now);
   app.state.db.with(|c| {
      for to in path {
         store::move_state(c, row.id, *to, Actor::Owner, now).unwrap();
      }
   });
}

fn run(app: &TestApp, at: i64) -> Maintenance {
   app.clock.set(at);
   let cfg = app.state.cfg.clone();
   app.state.db.with(|c| run_maintenance(c, &cfg, at).unwrap())
}

fn col<T: rusqlite::types::FromSql>(app: &TestApp, id: i64, col: &str) -> T {
   app.state.db.with(|c| {
      c.query_row(
         &format!("SELECT {col} FROM submission WHERE id = ?1"),
         [id],
         |r| r.get(0),
      )
      .unwrap()
   })
}

async fn spam_row(app: &TestApp) -> Row {
   let mut form = valid_form();
   form["website"] = json!("http://spam.test");
   make(app, form).await
}

fn assert_content_gone(app: &TestApp, id: i64) {
   for c in [
      "title",
      "claim",
      "sources",
      "body",
      "spam_reasons",
      "receipt_hash",
   ] {
      assert_eq!(col::<Option<String>>(app, id, c), None, "{c}");
   }
}

#[tokio::test]
async fn spam_and_rejected_content_goes_after_7_and_30_days() {
   let app = TestApp::new();
   let spam = spam_row(&app).await;
   assert_eq!(col::<String>(&app, spam.id, "state"), "spam");
   let score: i64 = col(&app, spam.id, "spam_score");
   let reference: String = col(&app, spam.id, "reference");
   let rejected = make(&app, valid_form()).await;
   go(&app, &rejected, &[State::InReview, State::Rejected]);

   let m = run(&app, spam.at + 7 * D - 1);
   assert_eq!(m.content_purged, 0);
   assert_eq!(
      col::<Option<String>>(&app, spam.id, "title").as_deref(),
      Some("Abraham")
   );
   let m = run(&app, spam.at + 7 * D + 1);
   assert_eq!(m.content_purged, 1);
   assert_content_gone(&app, spam.id);
   assert_eq!(col::<String>(&app, spam.id, "state"), "spam");
   assert_eq!(col::<String>(&app, spam.id, "reference"), reference);
   assert_eq!(col::<i64>(&app, spam.id, "spam_score"), score);
   assert_eq!(app.count("credit"), 1);
   assert!(col::<Option<String>>(&app, rejected.id, "title").is_some());

   run(&app, rejected.at + 30 * D - 1);
   assert!(col::<Option<String>>(&app, rejected.id, "title").is_some());
   run(&app, rejected.at + 30 * D + 1);
   assert_content_gone(&app, rejected.id);
   assert_eq!(col::<String>(&app, rejected.id, "state"), "rejected");
   assert_eq!(app.count("credit"), 0);
   // running again changes nothing
   assert_eq!(run(&app, rejected.at + 31 * D), Maintenance::default());
}

#[tokio::test]
async fn a_credited_name_outlives_the_content() {
   let app = TestApp::new();
   let row = make(&app, valid_form()).await;
   let cid: String = col(&app, row.id, "contributor_id");
   go(
      &app,
      &row,
      &[State::InReview, State::Accepted, State::Published],
   );
   run(&app, row.at + 365 * D + 1);
   assert_eq!(col::<Option<String>>(&app, row.id, "title"), None);
   let res = app.get(&format!("/api/receipt/{}", row.token)).await;
   assert_eq!(res.status, 200);
   assert_eq!(res.json()["title"], Value::Null);
   assert_eq!(res.json()["state"], "published");
   let res = app.get(&format!("/api/contributors?ids={cid}")).await;
   assert_eq!(res.json(), json!({ cid.clone(): "Anna" }));

   let res = app
      .post_json(
         &format!("/api/receipt/{}/credit", row.token),
         &json!({"credited": false}),
      )
      .await;
   assert_eq!(res.status, 200);
   run(&app, row.at + 365 * D + 2);
   let res = app.get(&format!("/api/receipt/{}", row.token)).await;
   assert_eq!(res.status, 404);
   assert_eq!(app.count("credit"), 0);
}

#[tokio::test]
async fn a_purged_published_row_keeps_only_an_approved_name() {
   let app = TestApp::new();
   // Credited and approved: stays, with its receipt; a pending proposal beside it goes.
   let shown = make(&app, valid_form()).await;
   // Only a proposal, never approved: credit and receipt go.
   let pending = make(&app, valid_form()).await;
   app.state.db.with(|c| {
      c.execute(
         "UPDATE credit SET proposed_name = 'Pending P.' WHERE submission_id = ?1",
         [shown.id],
      )
      .unwrap();
      c.execute(
         "UPDATE credit SET name = NULL, proposed_name = 'Only P.' WHERE submission_id = ?1",
         [pending.id],
      )
      .unwrap();
   });
   for row in [&shown, &pending] {
      go(
         &app,
         row,
         &[State::InReview, State::Accepted, State::Published],
      );
   }
   run(&app, pending.at + 365 * D + 10);
   let credit = |id: i64| {
      app.state.db.with(|c| {
         store::credit_for(c, id)
            .unwrap()
            .map(|k| (k.name, k.proposed_name))
      })
   };
   assert_eq!(credit(shown.id), Some((Some("Anna".into()), None)));
   assert!(col::<Option<String>>(&app, shown.id, "receipt_hash").is_some());
   assert_eq!(credit(pending.id), None);
   assert_eq!(
      col::<Option<String>>(&app, pending.id, "receipt_hash"),
      None
   );
   assert_eq!(
      app.get(&format!("/api/receipt/{}", pending.token))
         .await
         .status,
      404
   );
}

#[tokio::test]
async fn the_email_is_deleted_90_days_after_the_decision() {
   let app = TestApp::new();
   let rejected = make(&app, valid_form()).await;
   let open = make(&app, valid_form()).await;
   go(&app, &open, &[State::InReview]);
   // published rows keep their content for a year, so only rule 4 clears this address
   go(
      &app,
      &rejected,
      &[State::InReview, State::Accepted, State::Published],
   );
   let m = run(&app, rejected.at + 90 * D - 1);
   assert_eq!(m.emails_cleared, 0);
   assert!(col::<Option<String>>(&app, rejected.id, "email").is_some());
   let m = run(&app, rejected.at + 90 * D + 1);
   assert_eq!(m.emails_cleared, 1);
   assert_eq!(col::<Option<String>>(&app, rejected.id, "email"), None);
   assert!(col::<Option<String>>(&app, open.id, "email").is_some());
}

#[tokio::test]
async fn an_unanswered_question_closes_after_60_days() {
   let app = TestApp::new();
   let a = make(&app, valid_form()).await;
   let b = make(&app, valid_form()).await;
   for r in [&a, &b] {
      go(&app, r, &[State::InReview, State::NeedsInfo]);
   }
   // b is asked again at +30 days
   app.state.db.with(|c| {
      store::add_question(c, b.id, Actor::Owner, "Which verse?", b.at + 30 * D).unwrap();
   });
   let m = run(&app, b.at + 60 * D + 1);
   assert_eq!(m.no_answer, 1);
   assert_eq!(col::<String>(&app, a.id, "state"), "rejected");
   assert_eq!(col::<String>(&app, a.id, "reject_reason"), "no answer");
   assert_eq!(col::<String>(&app, b.id, "state"), "needs_info");
   let actor: String = app.state.db.with(|c| {
      c.query_row(
         "SELECT actor FROM event WHERE submission_id = ?1 ORDER BY id DESC LIMIT 1",
         [a.id],
         |r| r.get(0),
      )
      .unwrap()
   });
   assert_eq!(actor, "system");
}

#[tokio::test]
async fn untouched_items_get_one_reminder_then_expire() {
   let app = TestApp::new();
   let a = make(&app, valid_form()).await;
   let b = make(&app, valid_form()).await;
   deliver_due(&app.state).await;
   let before = app.mailer.sent().len();

   let m = run(&app, b.at + 365 * D + 1);
   assert_eq!(m.reminded, 2);
   deliver_due(&app.state).await;
   let sent = app.mailer.sent();
   assert_eq!(sent.len(), before + 2);
   assert_eq!(sent[before].to, "owner@example.test");
   assert!(sent[before].subject.contains("untouched for 12 months"));
   assert!(sent[before].subject.contains("RS-2026-000"));
   assert_eq!(run(&app, b.at + 365 * D + 1).reminded, 0);

   // the owner moves b after the reminder
   go_at(&app, &b, &[State::InReview], b.at + 400 * D);
   let m = run(&app, b.at + 455 * D + 2);
   assert_eq!(m.expired, 1);
   assert_eq!(col::<String>(&app, a.id, "state"), "rejected");
   assert_eq!(col::<String>(&app, a.id, "reject_reason"), "expired");
   assert_eq!(col::<String>(&app, b.id, "state"), "in_review");
}

#[tokio::test]
async fn ip_hashes_last_7_days() {
   let app = TestApp::new();
   let row = make(&app, valid_form()).await;
   assert!(col::<Option<String>>(&app, row.id, "ip_hash").is_some());
   assert_eq!(app.count("ip_key"), 1);
   let m = run(&app, row.at + 7 * D - 1);
   assert_eq!(m.ip_hashes_cleared, 0);
   let m = run(&app, row.at + 7 * D + 1);
   assert_eq!(m.ip_hashes_cleared, 1);
   assert_eq!(col::<Option<String>>(&app, row.id, "ip_hash"), None);
   assert_eq!(app.count("ip_key"), 0);
}

#[tokio::test]
async fn sessions_tokens_and_old_mail_are_swept() {
   let app = TestApp::new();
   app.state.db.with(|c| {
      c.execute_batch(&format!(
         "INSERT INTO session VALUES ('idle', {T0}, {T0});
          INSERT INTO session VALUES ('live', {T0}, {});
          INSERT INTO reset_token VALUES ('old', {}, NULL);
          INSERT INTO reset_token VALUES ('used', {}, {T0});
          INSERT INTO reset_token VALUES ('fresh', {}, NULL);
          INSERT INTO email_outbox (idempotency_key, recipient, subject, text, created_at, next_attempt_at, sent_at)
             VALUES ('a', 'owner', '', '', {T0}, {T0}, {});
          INSERT INTO email_outbox (idempotency_key, recipient, subject, text, created_at, next_attempt_at, sent_at)
             VALUES ('b', 'owner', '', '', {T0}, {T0}, {});
          INSERT INTO email_outbox (idempotency_key, recipient, subject, text, created_at, next_attempt_at, failed_at)
             VALUES ('c', 'owner', '', '', {T0}, {T0}, {});
          INSERT INTO email_outbox (idempotency_key, recipient, subject, text, created_at, next_attempt_at, failed_at)
             VALUES ('d', 'owner', '', '', {T0}, {T0}, {});",
         T0 + 20 * 3600,
         T0 + 100,
         T0 + 5000,
         T0 + 100_000,
         T0 + 24 * 3600 - 2 * D - 10,
         T0 + 24 * 3600 - 2 * D + 10,
         T0 + 24 * 3600 - 30 * D - 10,
         T0 + 24 * 3600 - 30 * D + 10,
      ))
      .unwrap();
   });
   let m = run(&app, T0 + 24 * 3600);
   assert_eq!(m.sessions_deleted, 1);
   let left = |sql: &str| -> Vec<String> {
      app.state.db.with(|c| {
         c.prepare(sql)
            .unwrap()
            .query_map([], |r| r.get(0))
            .unwrap()
            .map(Result::unwrap)
            .collect()
      })
   };
   assert_eq!(left("SELECT id_hash FROM session"), ["live"]);
   assert_eq!(left("SELECT hash FROM reset_token"), ["fresh"]);
   assert_eq!(
      left("SELECT idempotency_key FROM email_outbox ORDER BY 1"),
      ["b", "d"]
   );
}

#[test]
fn backups_are_daily_and_kept_7_days() {
   let dir = tempfile::tempdir().unwrap();
   let backups = dir.path().join("backups");
   std::fs::create_dir_all(&backups).unwrap();
   for d in [
      "2026-11-27",
      "2026-11-28",
      "2026-11-29",
      "2026-11-30",
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
   ] {
      std::fs::write(backups.join(format!("submissions-{d}.sqlite3")), b"x").unwrap();
   }
   std::fs::write(backups.join("notes.txt"), b"x").unwrap();
   let db = bibliamap_submissions::db::Db::open_in_memory().unwrap();
   let now = T0; // 2026-12-05T12:00Z
   let first = db.with(|c| backup_if_due(c, &backups, now).unwrap());
   assert_eq!(first, Some(backups.join("submissions-2026-12-05.sqlite3")));
   assert!(
      db.with(|c| backup_if_due(c, &backups, now + 60).unwrap())
         .is_none()
   );
   assert!(!backups.join("submissions-2026-11-27.sqlite3").exists());
   assert!(!backups.join("submissions-2026-11-28.sqlite3").exists());
   assert!(backups.join("submissions-2026-11-29.sqlite3").exists());
   let copies = std::fs::read_dir(&backups)
      .unwrap()
      .filter(|entry| {
         entry
            .as_ref()
            .unwrap()
            .path()
            .extension()
            .is_some_and(|ext| ext == "sqlite3")
      })
      .count();
   assert_eq!(copies, 7);
   assert!(backups.join("notes.txt").exists());
   let copy = rusqlite::Connection::open(backups.join("submissions-2026-12-05.sqlite3")).unwrap();
   let tables: Option<String> = copy
      .query_row(
         "SELECT name FROM sqlite_master WHERE name = 'submission'",
         [],
         |r| r.get(0),
      )
      .optional()
      .unwrap();
   assert_eq!(tables.as_deref(), Some("submission"));
}

#[test]
fn expired_copies_go_even_when_todays_copy_cannot_be_written() {
   let dir = tempfile::tempdir().unwrap();
   let backups = dir.path().join("backups");
   std::fs::create_dir_all(&backups).unwrap();
   std::fs::write(backups.join("submissions-2026-11-27.sqlite3"), b"x").unwrap();
   std::fs::write(backups.join("submissions-2026-12-04.sqlite3"), b"x").unwrap();
   // A directory where the partial file belongs: the write of today's copy fails.
   std::fs::create_dir_all(backups.join("submissions-2026-12-05.sqlite3.partial")).unwrap();
   let db = bibliamap_submissions::db::Db::open_in_memory().unwrap();
   assert!(db.with(|c| backup_if_due(c, &backups, T0)).is_err());
   assert!(!backups.join("submissions-2026-11-27.sqlite3").exists());
   assert!(backups.join("submissions-2026-12-04.sqlite3").exists());
}

#[tokio::test]
async fn spawn_runs_at_startup_and_a_reminder_wakes_the_outbox() {
   let app = TestApp::new();
   let spam = spam_row(&app).await;
   let open = make(&app, valid_form()).await;
   let at = open.at + 365 * D + 1;
   deliver_due(&app.state).await;
   let before = app.mailer.sent().len();
   app.clock.set(at);
   // Exactly one stale wake is pending (the submissions' own). The worker's first pass uses it up
   // and its second ends in the idle wait: from then on only the maintenance wake can deliver.
   app.state.wake_outbox();
   bibliamap_submissions::mail::outbox::spawn_worker(app.state.clone());
   for _ in 0..400 {
      if app.state.outbox_idle_count() >= 2 {
         break;
      }
      tokio::time::sleep(std::time::Duration::from_millis(5)).await;
   }
   assert!(
      app.state.outbox_idle_count() >= 2,
      "the worker never went idle"
   );
   assert_eq!(app.mailer.sent().len(), before);
   // the clock is a year ahead; no hour passes in this test
   bibliamap_submissions::tasks::spawn(app.state.clone());
   assert_eq!(app.wait_for_mail(before + 1).await, before + 1);
   assert!(
      app.mailer.sent()[before]
         .subject
         .contains("untouched for 12 months")
   );
   assert_content_gone(&app, spam.id);
   assert_eq!(col::<Option<i64>>(&app, open.id, "reminded_at"), Some(at));
}

#[test]
fn backups_replace_stale_partials_and_stay_private() {
   use std::os::unix::fs::PermissionsExt;
   let dir = tempfile::tempdir().unwrap();
   let backups = dir.path().join("backups");
   let db = bibliamap_submissions::db::Db::open_in_memory().unwrap();
   db.with(|c| backup_if_due(c, &backups, T0).unwrap());
   let mode = |p: &std::path::Path| std::fs::metadata(p).unwrap().permissions().mode() & 0o777;
   assert_eq!(mode(&backups), 0o700);
   assert_eq!(mode(&backups.join("submissions-2026-12-05.sqlite3")), 0o600);
   let stale = backups.join("submissions-2026-12-04.sqlite3.partial");
   std::fs::write(&stale, b"half").unwrap();
   db.with(|c| backup_if_due(c, &backups, T0 + 60).unwrap());
   assert!(!stale.exists());
   // a leftover partial for today does not block the copy
   std::fs::remove_file(backups.join("submissions-2026-12-05.sqlite3")).unwrap();
   std::fs::write(
      backups.join("submissions-2026-12-05.sqlite3.partial"),
      b"half",
   )
   .unwrap();
   assert!(
      db.with(|c| backup_if_due(c, &backups, T0).unwrap())
         .is_some()
   );
}

#[tokio::test]
async fn every_maintenance_run_truncates_the_wal_even_when_it_changed_nothing() {
   use std::sync::Arc;
   let dir = tempfile::tempdir().unwrap();
   let mut cfg = bibliamap_submissions::config::Config::for_tests();
   cfg.database_path = dir.path().join("submissions.sqlite3");
   let db = bibliamap_submissions::db::Db::open(&cfg.database_path).unwrap();
   db.with(|c| {
      c.execute("CREATE TABLE scratch (v TEXT)", []).unwrap();
      c.execute("INSERT INTO scratch VALUES ('x')", []).unwrap();
   });
   let wal = dir.path().join("submissions.sqlite3-wal");
   assert!(std::fs::metadata(&wal).unwrap().len() > 0);
   let state = bibliamap_submissions::http::AppState::new(
      cfg,
      db,
      Arc::new(bibliamap_submissions::clock::FakeClock::new(T0)),
      Arc::new(bibliamap_submissions::mail::FakeMailer::default()),
   );
   bibliamap_submissions::tasks::spawn(state);
   for _ in 0..400 {
      if std::fs::metadata(&wal).unwrap().len() == 0 {
         break;
      }
      tokio::time::sleep(std::time::Duration::from_millis(5)).await;
   }
   assert_eq!(std::fs::metadata(&wal).unwrap().len(), 0);
}

#[test]
fn deleted_values_are_overwritten_and_the_wal_is_truncated_after_a_purge() {
   let dir = tempfile::tempdir().unwrap();
   let path = dir.path().join("submissions.sqlite3");
   let db = bibliamap_submissions::db::Db::open(&path).unwrap();
   assert_eq!(
      db.with(|c| c
         .query_row("PRAGMA secure_delete", [], |r| r.get::<_, i64>(0))
         .unwrap()),
      1
   );
   assert_eq!(
      bibliamap_submissions::db::Db::open_in_memory()
         .unwrap()
         .with(|c| c
            .query_row("PRAGMA secure_delete", [], |r| r.get::<_, i64>(0))
            .unwrap()),
      1
   );
   db.with(|c| {
      c.execute("CREATE TABLE scratch (v TEXT)", []).unwrap();
      c.execute(
         "INSERT INTO scratch VALUES ('remnant-address@example.test')",
         [],
      )
      .unwrap();
      c.execute("DELETE FROM scratch", []).unwrap();
   });
   let wal = dir.path().join("submissions.sqlite3-wal");
   assert!(std::fs::metadata(&wal).unwrap().len() > 0);
   db.with(|c| bibliamap_submissions::tasks::checkpoint_truncate(c).unwrap());
   assert_eq!(std::fs::metadata(&wal).unwrap().len(), 0);
   let raw = std::fs::read(&path).unwrap();
   assert!(!raw.windows(6).any(|w| w == b"remnan"));
}
