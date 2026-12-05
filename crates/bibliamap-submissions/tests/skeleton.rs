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
