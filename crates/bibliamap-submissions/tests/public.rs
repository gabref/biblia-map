mod common;

use bibliamap_submissions::clock::Clock;
use bibliamap_submissions::model::{Actor, State};
use bibliamap_submissions::store;
use common::{TestApp, valid_form};
use serde_json::json;

#[tokio::test]
async fn contributors_ignores_bad_and_unknown_ids() {
   let app = TestApp::new();
   let res = app.get("/api/contributors?ids=c_zzzzzzzzzz,DROP,c_").await;
   assert_eq!(res.status, 200);
   assert_eq!(res.json(), json!({}));
   assert_eq!(app.get("/api/contributors").await.json(), json!({}));
}

#[tokio::test]
async fn contributors_reads_only_the_first_100_ids() {
   let app = TestApp::new();
   assert_eq!(app.submit(valid_form()).await.status, 202);
   let now = app.clock.now();
   let cid: String = app.state.db.with(|c| {
      for to in [State::InReview, State::Accepted, State::Published] {
         store::move_state(c, 1, to, Actor::Owner, now).unwrap();
      }
      c.query_row("SELECT contributor_id FROM submission", [], |r| r.get(0))
         .unwrap()
   });
   let mut ids: Vec<String> = (0..100).map(|n| format!("c_{n:010}")).collect();
   ids.push(cid.clone());
   let res = app
      .get(&format!("/api/contributors?ids={}", ids.join(",")))
      .await;
   assert_eq!(res.json(), json!({}));
   ids.rotate_right(1);
   let res = app
      .get(&format!("/api/contributors?ids={}", ids.join(",")))
      .await;
   assert_eq!(res.json(), json!({ cid: "Anna" }));
}

#[tokio::test]
async fn privacy_contact_comes_from_the_environment() {
   let app = TestApp::new();
   let res = app.get("/api/privacy-contact").await;
   assert_eq!(res.status, 200);
   assert_eq!(
      res.json(),
      json!({"controller": "Test Controller", "contact": "privacy@example.test"})
   );
   assert_eq!(res.headers["cache-control"], "public, max-age=3600");
}
