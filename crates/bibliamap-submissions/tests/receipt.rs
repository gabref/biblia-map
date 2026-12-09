mod common;

use bibliamap_submissions::clock::Clock;
use bibliamap_submissions::mail::outbox::deliver_due;
use bibliamap_submissions::model::{Actor, State};
use bibliamap_submissions::store;
use common::{TestApp, valid_form};
use serde_json::{Value, json};

struct Row {
   id: i64,
   token: String,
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
   Row { id, token }
}

fn url(row: &Row, tail: &str) -> String {
   format!("/api/receipt/{}{tail}", row.token)
}

fn ask(app: &TestApp, row: &Row, text: &str) {
   let now = app.clock.now();
   app.state.db.with(|c| {
      store::move_state(c, row.id, State::InReview, Actor::Owner, now).unwrap();
      store::add_question(c, row.id, Actor::Owner, text, now).unwrap();
      store::move_state(c, row.id, State::NeedsInfo, Actor::Owner, now).unwrap();
   });
}

fn contributor_id(app: &TestApp, row: &Row) -> String {
   app.state.db.with(|c| {
      c.query_row(
         "SELECT contributor_id FROM submission WHERE id = ?1",
         [row.id],
         |r| r.get(0),
      )
      .unwrap()
   })
}

fn publish(app: &TestApp, row: &Row) {
   let now = app.clock.now();
   app.state.db.with(|c| {
      for to in [State::InReview, State::Accepted, State::Published] {
         store::move_state(c, row.id, to, Actor::Owner, now).unwrap();
      }
      c.execute(
         "UPDATE submission SET published_entries = '[\"abraham-birth\"]' WHERE id = ?1",
         [row.id],
      )
      .unwrap();
   });
}

#[tokio::test]
async fn the_receipt_shows_spam_as_sent() {
   let app = TestApp::new();
   let mut form = valid_form();
   form["website"] = json!("http://spam.test");
   let row = make(&app, form).await;
   let state: String = app.state.db.with(|c| {
      c.query_row(
         "SELECT state FROM submission WHERE id = ?1",
         [row.id],
         |r| r.get(0),
      )
      .unwrap()
   });
   assert_eq!(state, "spam");
   let res = app.get(&url(&row, "")).await;
   assert_eq!(res.status, 200);
   assert_eq!(res.json()["state"], "received");
}

#[tokio::test]
async fn the_receipt_is_private_and_uncached() {
   let app = TestApp::new();
   let row = make(&app, valid_form()).await;
   let res = app.get(&url(&row, "")).await;
   assert_eq!(res.status, 200);
   assert_eq!(res.headers["cache-control"], "no-store");
   assert_eq!(res.headers["referrer-policy"], "no-referrer");
   assert_eq!(res.headers["x-robots-tag"], "noindex");
   let body = res.json();
   assert_eq!(body["reference"], "RS-2026-0001");
   assert_eq!(body["createdAt"], "2026-12-05");
   assert_eq!(body["title"], "Abraham");
   assert_eq!(body["kind"], "person");
   assert_eq!(body["state"], "received");
   assert_eq!(body["questions"], json!([]));
   assert_eq!(body["publishedEntries"], json!([]));
   assert_eq!(body["hasEmail"], true);
   assert_eq!(body["credit"]["credited"], true);
   assert_eq!(body["credit"]["name"], "Anna");
   assert_eq!(body["credit"]["proposedName"], Value::Null);
   let missing = app
      .get("/api/receipt/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA")
      .await;
   assert_eq!(missing.status, 404);
   assert_eq!(missing.json()["errors"][0]["code"], "not_found");
}

#[tokio::test]
async fn an_answer_moves_back_to_review_and_tells_the_owner() {
   let app = TestApp::new();
   let row = make(&app, valid_form()).await;
   deliver_due(&app.state).await;
   ask(&app, &row, "Which verse?");
   let res = app
      .post_json(&url(&row, "/answer"), &json!({"text": "Jer 52:31"}))
      .await;
   assert_eq!(res.status, 200);
   assert_eq!(res.json()["state"], "in_review");
   assert_eq!(res.json()["questions"][0]["author"], "owner");
   assert_eq!(res.json()["questions"][1]["author"], "contributor");
   assert_eq!(res.json()["questions"][1]["text"], "Jer 52:31");
   assert_eq!(res.json()["questions"][1]["at"], "2026-12-05");
   deliver_due(&app.state).await;
   let sent = app.mailer.sent();
   assert_eq!(sent.len(), 2);
   assert_eq!(sent[1].to, "owner@example.test");
   assert_eq!(sent[1].subject, "[BibliaMap] Answer on RS-2026-0001");
   // the owner gets the answer itself
   assert!(sent[1].text.contains("Jer 52:31"));
   assert!(sent[1].html.as_deref().unwrap().contains("Jer 52:31"));
   let again = app
      .post_json(&url(&row, "/answer"), &json!({"text": "More"}))
      .await;
   assert_eq!(again.status, 422);
   assert_eq!(again.json()["errors"][0]["code"], "not_allowed");
   assert_eq!(again.json()["errors"][0]["field"], "text");
}

#[tokio::test]
async fn an_empty_answer_is_refused_and_changes_nothing() {
   let app = TestApp::new();
   let row = make(&app, valid_form()).await;
   ask(&app, &row, "Which verse?");
   let res = app
      .post_json(&url(&row, "/answer"), &json!({"text": "   "}))
      .await;
   assert_eq!(res.status, 422);
   assert_eq!(app.get(&url(&row, "")).await.json()["state"], "needs_info");
}

#[tokio::test]
async fn a_name_is_public_only_when_published_and_approved() {
   let app = TestApp::new();
   let row = make(&app, valid_form()).await;
   let cid = contributor_id(&app, &row);
   let list = format!("/api/contributors?ids={cid}");
   assert_eq!(app.get(&list).await.json(), json!({}));
   publish(&app, &row);
   let res = app.get(&list).await;
   assert_eq!(res.json(), json!({ cid.clone(): "Anna" }));
   assert_eq!(res.headers["cache-control"], "public, max-age=600");
   assert_eq!(
      app.get(&url(&row, "")).await.json()["publishedEntries"],
      json!(["abraham-birth"])
   );

   let res = app
      .post_json(
         &url(&row, "/credit"),
         &json!({"credited": true, "name": "Anna B."}),
      )
      .await;
   assert_eq!(res.status, 200);
   assert_eq!(res.json()["credit"]["proposedName"], "Anna B.");
   assert_eq!(res.json()["credit"]["name"], "Anna");
   assert_eq!(app.get(&list).await.json(), json!({ cid.clone(): "Anna" }));

   let res = app
      .post_json(&url(&row, "/credit"), &json!({"credited": false}))
      .await;
   assert_eq!(res.status, 200);
   assert_eq!(res.json()["credit"]["credited"], false);
   assert_eq!(res.json()["credit"]["name"], Value::Null);
   assert_eq!(res.json()["credit"]["proposedName"], Value::Null);
   assert_eq!(app.get(&list).await.json(), json!({}));

   let res = app
      .post_json(
         &url(&row, "/credit"),
         &json!({"credited": true, "name": "Anna C."}),
      )
      .await;
   assert_eq!(res.json()["credit"]["credited"], true);
   assert_eq!(res.json()["credit"]["proposedName"], "Anna C.");
   assert_eq!(app.get(&list).await.json(), json!({}));

   app.state.db.with(|c| {
      c.execute(
         "UPDATE credit SET name = proposed_name, proposed_name = NULL WHERE id = ?1",
         [&cid],
      )
      .unwrap();
   });
   assert_eq!(app.get(&list).await.json(), json!({ cid: "Anna C." }));
   // submit move + three owner moves + three credit changes
   assert_eq!(app.count("event"), 1 + 3 + 3);
}

#[tokio::test]
async fn a_bad_name_is_refused() {
   let app = TestApp::new();
   let row = make(&app, valid_form()).await;
   let res = app
      .post_json(
         &url(&row, "/credit"),
         &json!({"credited": true, "name": "<b>x</b>"}),
      )
      .await;
   assert_eq!(res.status, 422);
   assert_eq!(res.json()["errors"][0]["field"], "name");
   let res = app
      .post_json(&url(&row, "/credit"), &json!({"credited": true}))
      .await;
   assert_eq!(res.status, 422);
}

#[tokio::test]
async fn changing_the_email_returns_the_receipt() {
   let app = TestApp::new();
   let row = make(&app, valid_form()).await;
   let res = app
      .post_json(&url(&row, "/email"), &json!({"email": "new@example.test"}))
      .await;
   assert_eq!(res.status, 200);
   assert_eq!(res.json()["hasEmail"], true);
   assert!(res.json()["reference"].is_string());
   let email: String = app.state.db.with(|c| {
      c.query_row(
         "SELECT email FROM submission WHERE id = ?1",
         [row.id],
         |r| r.get(0),
      )
      .unwrap()
   });
   assert_eq!(email, "new@example.test");
   let res = app
      .post_json(&url(&row, "/email"), &json!({"email": null}))
      .await;
   assert_eq!(res.status, 200);
   assert_eq!(res.json()["hasEmail"], false);
   let res = app
      .post_json(&url(&row, "/email"), &json!({"email": "nope"}))
      .await;
   assert_eq!(res.status, 422);
   assert_eq!(res.json()["errors"][0]["field"], "email");
}

#[tokio::test]
async fn a_purged_receipt_still_answers() {
   let app = TestApp::new();
   let row = make(&app, valid_form()).await;
   publish(&app, &row);
   let now = app.clock.now();
   app.state
      .db
      .with(|c| store::purge_content(c, row.id, now).unwrap());
   let res = app.get(&url(&row, "")).await;
   assert_eq!(res.status, 200);
   let body = res.json();
   assert_eq!(body["title"], Value::Null);
   assert_eq!(body["questions"], json!([]));
   assert_eq!(body["state"], "published");
   assert_eq!(body["kind"], "person");
   assert_eq!(body["credit"]["name"], "Anna");
   assert_eq!(body["hasEmail"], false);
   // the purge removed the address; it is not taken again
   let res = app
      .post_json(&url(&row, "/email"), &json!({"email": "new@example.test"}))
      .await;
   assert_eq!(res.status, 422);
   assert_eq!(res.json()["errors"][0]["code"], "not_allowed");
}

#[tokio::test]
async fn no_address_is_taken_after_the_90_days_but_clearing_still_works() {
   let app = TestApp::new();
   let row = make(&app, valid_form()).await;
   publish(&app, &row);
   let decided = app.clock.now();
   app.clock.set(decided + 90 * 86_400 - 1);
   let ok = app
      .post_json(&url(&row, "/email"), &json!({"email": "a@example.test"}))
      .await;
   assert_eq!(ok.status, 200);
   app.clock.set(decided + 90 * 86_400 + 1);
   let res = app
      .post_json(&url(&row, "/email"), &json!({"email": "b@example.test"}))
      .await;
   assert_eq!(res.status, 422);
   assert_eq!(res.json()["errors"][0]["code"], "not_allowed");
   let stored: Option<String> = app.state.db.with(|c| {
      c.query_row(
         "SELECT email FROM submission WHERE id = ?1",
         [row.id],
         |r| r.get(0),
      )
      .unwrap()
   });
   assert_eq!(stored.as_deref(), Some("a@example.test"));
   let res = app
      .post_json(&url(&row, "/email"), &json!({"email": null}))
      .await;
   assert_eq!(res.status, 200);
}

#[tokio::test]
async fn withdraw_ends_the_link_and_the_credit() {
   let app = TestApp::new();
   let row = make(&app, valid_form()).await;
   let cid = contributor_id(&app, &row);
   publish(&app, &row);
   let res = app.post_json(&url(&row, "/withdraw"), &json!({})).await;
   assert_eq!(res.status, 200);
   assert_eq!(res.json(), json!({"withdrawn": true}));
   assert_eq!(app.get(&url(&row, "")).await.status, 404);
   assert_eq!(
      app.post_json(&url(&row, "/withdraw"), &json!({}))
         .await
         .status,
      404
   );
   let res = app.get(&format!("/api/contributors?ids={cid}")).await;
   assert_eq!(res.json(), json!({}));
}

#[tokio::test]
async fn withdrawing_spam_answers_the_same() {
   let app = TestApp::new();
   let mut form = valid_form();
   form["website"] = json!("x");
   let row = make(&app, form).await;
   let res = app.post_json(&url(&row, "/withdraw"), &json!({})).await;
   assert_eq!(res.status, 200);
   assert_eq!(res.json(), json!({"withdrawn": true}));
}

#[tokio::test]
async fn unknown_tokens_answer_alike_on_every_route() {
   let app = TestApp::new();
   let t = "/api/receipt/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
   for (tail, body) in [
      ("/answer", json!({"text": "x"})),
      ("/credit", json!({"credited": false})),
      ("/email", json!({"email": null})),
      ("/withdraw", json!({})),
   ] {
      let res = app.post_json(&format!("{t}{tail}"), &body).await;
      assert_eq!(res.status, 404, "{tail}");
   }
}

#[tokio::test]
async fn the_receipt_is_rate_limited() {
   let app = TestApp::new();
   for _ in 0..30 {
      assert_eq!(app.get("/api/receipt/x").await.status, 404);
   }
   assert_eq!(app.get("/api/receipt/x").await.status, 429);
}

#[tokio::test]
async fn a_missing_credit_row_is_created_with_a_proposed_name() {
   let app = TestApp::new();
   let mut form = valid_form();
   form["credit"] = json!(false);
   form["name"] = Value::Null;
   let row = make(&app, form).await;
   // the form always leaves a row behind; remove it to reach the creation branch
   app.state.db.with(|c| {
      c.execute("UPDATE submission SET contributor_id = NULL", [])
         .unwrap();
      c.execute("DELETE FROM credit", []).unwrap();
   });
   publish(&app, &row);
   let res = app
      .post_json(
         &url(&row, "/credit"),
         &json!({"credited": true, "name": "Berta"}),
      )
      .await;
   assert_eq!(res.status, 200);
   assert_eq!(res.json()["credit"]["proposedName"], "Berta");
   assert_eq!(res.json()["credit"]["credited"], true);
   assert_eq!(res.json()["credit"]["name"], Value::Null);
   let (id, name, proposed, credited): (String, Option<String>, Option<String>, bool) =
      app.state.db.with(|c| {
         c.query_row(
            "SELECT id, name, proposed_name, credited FROM credit WHERE submission_id = ?1",
            [row.id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
         )
         .unwrap()
      });
   assert_eq!(
      (name, proposed.as_deref(), credited),
      (None, Some("Berta"), true)
   );
   assert_eq!(contributor_id(&app, &row), id);
   assert_eq!(
      app.get(&format!("/api/contributors?ids={id}")).await.json(),
      json!({})
   );
}

#[tokio::test]
async fn a_name_added_to_an_uncredited_submission_waits_for_approval() {
   let app = TestApp::new();
   let mut form = valid_form();
   form["credit"] = json!(false);
   form["name"] = Value::Null;
   let row = make(&app, form).await;
   let cid = contributor_id(&app, &row);
   publish(&app, &row);
   let res = app
      .post_json(
         &url(&row, "/credit"),
         &json!({"credited": true, "name": "Berta"}),
      )
      .await;
   assert_eq!(res.json()["credit"]["proposedName"], "Berta");
   assert_eq!(
      app.get(&format!("/api/contributors?ids={cid}"))
         .await
         .json(),
      json!({})
   );
}

#[tokio::test]
async fn gets_and_posts_share_the_receipt_budget() {
   let app = TestApp::new();
   for n in 0..30 {
      let res = if n % 2 == 0 {
         app.get_with("/api/receipt/x", &[("x-forwarded-for", "203.0.113.1")])
            .await
      } else {
         app.post_json("/api/receipt/x/withdraw", &json!({})).await
      };
      assert_eq!(res.status, 404);
   }
   assert_eq!(
      app.post_json("/api/receipt/x/email", &json!({"email": null}))
         .await
         .status,
      429
   );
   let res = app
      .get_with("/api/receipt/x", &[("x-forwarded-for", "203.0.113.1")])
      .await;
   assert_eq!(res.status, 429);
}
