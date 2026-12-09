mod common;

use bibliamap_submissions::db::{Db, SCHEMA_VERSION};
use common::TestApp;

#[test]
fn migrations_are_idempotent() {
   let dir = tempfile::tempdir().unwrap();
   let path = dir.path().join("s.db");
   drop(Db::open(&path).unwrap());
   let db = Db::open(&path).unwrap();
   db.with(|conn| {
      let version: i32 = conn.query_row("PRAGMA user_version", [], |r| r.get(0)).unwrap();
      assert_eq!(version, SCHEMA_VERSION);
      let tables: i64 = conn
         .query_row(
            "SELECT count(*) FROM sqlite_master WHERE type = 'table' AND name IN \
             ('submission','question','event','credit','admin','session','reset_token','email_outbox','ip_key')",
            [],
            |r| r.get(0),
         )
         .unwrap();
      assert_eq!(tables, 9);
      let fk: i64 = conn.query_row("PRAGMA foreign_keys", [], |r| r.get(0)).unwrap();
      assert_eq!(fk, 1);
   });
}

#[test]
fn a_version_1_database_gains_receipt_generations_and_html_mail() {
   let dir = tempfile::tempdir().unwrap();
   let path = dir.path().join("s.db");
   {
      let conn = rusqlite::Connection::open(&path).unwrap();
      conn
         .execute_batch(include_str!("../src/migrations/001_init.sql"))
         .unwrap();
      conn
         .execute_batch(
            "PRAGMA user_version = 1;
             INSERT INTO submission (id, ref_year, ref_seq, reference, created_at, updated_at, state, kind, lang,
                notice_version, licence_version, receipt_hash)
             VALUES (1, 2026, 1, 'RS-2026-0001', 0, 0, 'received', 'event', 'en', 'n', 'l', 'old-random-hash');",
         )
         .unwrap();
   }
   let db = Db::open(&path).unwrap();
   db.with(|conn| {
      let generation: i64 = conn
         .query_row(
            "SELECT receipt_generation FROM submission WHERE id = 1",
            [],
            |r| r.get(0),
         )
         .unwrap();
      assert_eq!(generation, 0);
      let nonce: Option<Vec<u8>> = conn
         .query_row(
            "SELECT receipt_nonce FROM submission WHERE id = 1",
            [],
            |r| r.get(0),
         )
         .unwrap();
      assert_eq!(nonce, None);
      let html: Option<String> = conn
         .query_row("SELECT html FROM email_outbox", [], |r| r.get(0))
         .ok();
      assert_eq!(html, None);
      let key = bibliamap_submissions::config::Config::for_tests().receipt_key();
      assert_eq!(
         bibliamap_submissions::store::receipt_token(conn, &key, 1).unwrap(),
         None
      );
   });
}

#[tokio::test]
async fn health_answers_with_security_headers() {
   let app = TestApp::new();
   let res = app.get("/api/health").await;
   assert_eq!(res.status, 200);
   assert_eq!(res.text(), "ok");
   assert_eq!(res.headers["x-content-type-options"], "nosniff");
   assert_eq!(res.headers["x-robots-tag"], "noindex");
   assert!(res.headers.get("cache-control").is_none());
}

#[tokio::test]
async fn posts_are_not_cached_and_send_no_referrer() {
   let app = TestApp::new();
   let res = app.post_json("/api/nowhere", &serde_json::json!({})).await;
   assert_eq!(res.status, 404);
   assert_eq!(res.headers["cache-control"], "no-store");
   assert_eq!(res.headers["referrer-policy"], "no-referrer");
}

#[tokio::test]
async fn oversized_bodies_are_refused() {
   let app = TestApp::new();
   let big = serde_json::json!({ "x": "a".repeat(40 * 1024) });
   let res = app.post_json("/api/nowhere", &big).await;
   assert_eq!(res.status, 413);
}
