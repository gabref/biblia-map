mod common;

use bibliamap_submissions::admin::pages::ingest_notes;
use bibliamap_submissions::clock::Clock;
use bibliamap_submissions::crypto::sha256_hex;
use bibliamap_submissions::mail::outbox::deliver_due;
use bibliamap_submissions::model::{Actor, State};
use bibliamap_submissions::{store, tasks};
use common::{TestApp, TestResponse, valid_form};
use serde_json::{Value, json};

const CSP: &str = "default-src 'none'; form-action 'self'; style-src 'self'; frame-ancestors 'none'; base-uri 'none'";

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

fn state_of(app: &TestApp, id: i64) -> String {
   app.state.db.with(|c| {
      c.query_row("SELECT state FROM submission WHERE id = ?1", [id], |r| {
         r.get(0)
      })
      .unwrap()
   })
}

fn receipt_hash(app: &TestApp, id: i64) -> Option<String> {
   app.state.db.with(|c| {
      c.query_row(
         "SELECT receipt_hash FROM submission WHERE id = ?1",
         [id],
         |r| r.get(0),
      )
      .unwrap()
   })
}

fn go(app: &TestApp, id: i64, to: State) {
   let now = app.clock.now();
   app.state
      .db
      .with(|c| store::move_state(c, id, to, Actor::Owner, now).unwrap());
}

async fn post(
   app: &TestApp,
   session: &(String, String),
   uri: &str,
   fields: &[(&str, &str)],
) -> TestResponse {
   let mut all = vec![("csrf", session.1.as_str())];
   all.extend_from_slice(fields);
   let origin = app.state.cfg.public_base_url.clone();
   app.post_form_as(uri, &all, Some(&session.0), Some(&origin), "203.0.113.1")
      .await
}

async fn page(app: &TestApp, session: &(String, String), uri: &str) -> TestResponse {
   app.get_with(uri, &[("cookie", session.0.as_str())]).await
}

/// The values of every `name="<field>" value="X"` in the page.
fn buttons(html: &str, field: &str) -> Vec<String> {
   let needle = format!("name=\"{field}\" value=\"");
   html
      .match_indices(&needle)
      .map(|(i, _)| {
         let rest = &html[i + needle.len()..];
         rest[..rest.find('"').unwrap()].to_owned()
      })
      .collect()
}

#[tokio::test]
async fn submitted_markup_is_shown_as_text() {
   let app = TestApp::new();
   let mut form = valid_form();
   form["title"] = json!("Tom & Jerry `<b>title</b>`");
   form["reasoning"] = json!("`<script>alert(1)</script>`");
   let row = make(&app, form).await;
   let res = app
      .admin_get(&format!("/api/admin/submissions/{}", row.id))
      .await;
   assert_eq!(res.status, 200);
   assert_eq!(res.headers["content-security-policy"], CSP);
   let html = res.text();
   assert!(html.contains("&lt;script&gt;alert(1)&lt;/script&gt;") && !html.contains("<script>"));
   let expected = "Tom &amp; Jerry `&lt;b&gt;title&lt;/b&gt;`";
   assert!(html.contains(expected) && !html.contains("<b>title</b>"));
   assert!(app.admin_get("/api/admin/").await.text().contains(expected));
}

#[tokio::test]
async fn only_allowed_moves_have_buttons_and_succeed() {
   let app = TestApp::new();
   let s = app.login().await;
   let row = make(&app, valid_form()).await;
   let uri = format!("/api/admin/submissions/{}", row.id);
   let move_uri = format!("{uri}/move");

   assert_eq!(
      buttons(&page(&app, &s, &uri).await.text(), "to"),
      ["in_review"]
   );
   let res = post(&app, &s, &move_uri, &[("to", "published")]).await;
   assert_eq!(res.status, 303);
   assert_eq!(state_of(&app, row.id), "received");
   let followed = page(&app, &s, res.headers["location"].to_str().unwrap()).await;
   assert!(followed.text().contains("not allowed"));

   let res = post(&app, &s, &move_uri, &[("to", "in_review")]).await;
   assert_eq!(res.status, 303);
   assert_eq!(state_of(&app, row.id), "in_review");
   let html = page(&app, &s, &uri).await.text();
   let mut to = buttons(&html, "to");
   to.sort();
   assert_eq!(to, ["accepted", "rejected", "spam"]);
   assert!(html.contains("class=\"danger\""));
   post(&app, &s, &move_uri, &[("to", "needs_info")]).await;
   assert_eq!(state_of(&app, row.id), "in_review");

   post(&app, &s, &move_uri, &[("to", "accepted")]).await;
   assert_eq!(state_of(&app, row.id), "accepted");
   assert_eq!(
      buttons(&page(&app, &s, &uri).await.text(), "to"),
      ["in_review"]
   );
   let res = post(&app, &s, &move_uri, &[("to", "published")]).await;
   assert_eq!(res.status, 303);
   assert_eq!(state_of(&app, row.id), "accepted");
}

#[tokio::test]
async fn not_spam_is_protected_audited_and_stops_spam_retention() {
   let app = TestApp::new();
   let mut form = valid_form();
   form["website"] = json!("filled honeypot");
   let row = make(&app, form).await;
   assert_eq!(state_of(&app, row.id), "spam");
   let s = app.login().await;
   let uri = format!("/api/admin/submissions/{}", row.id);
   let action = format!("{uri}/move");
   let html = page(&app, &s, &uri).await.text();
   assert_eq!(buttons(&html, "to"), ["in_review"]);
   assert!(html.contains(">Not spam</button>"));
   let bad_origin = app
      .post_form_as(
         &action,
         &[("to", "in_review"), ("csrf", &s.1)],
         Some(&s.0),
         Some("https://elsewhere.example.test"),
         "203.0.113.1",
      )
      .await;
   assert_eq!(bad_origin.status, 403);
   let bad_csrf = (s.0.clone(), "invalid".to_owned());
   assert_eq!(
      post(&app, &bad_csrf, &action, &[("to", "in_review")])
         .await
         .status,
      403
   );
   assert_eq!(state_of(&app, row.id), "spam");
   assert_eq!(
      post(&app, &s, &action, &[("to", "in_review")]).await.status,
      303
   );
   app.state.db.with(|conn| {
      let sub = store::load(conn, row.id).unwrap().unwrap();
      assert_eq!(sub.state, State::InReview);
      assert_eq!(sub.decided_at, None);
      let events: i64 = conn.query_row(
         "SELECT count(*) FROM event WHERE submission_id = ?1 AND actor = 'owner' AND action = 'move' AND from_state = 'spam' AND to_state = 'in_review'",
         [row.id],
         |r| r.get(0),
      ).unwrap();
      assert_eq!(events, 1);
      tasks::run_maintenance(conn, &app.state.cfg, app.clock.now() + 8 * 86_400).unwrap();
   });
   let res = app.get(&format!("/api/receipt/{}", row.token)).await;
   assert_eq!(res.status, 200);
   assert_eq!(res.json()["state"], "in_review");
   assert_eq!(res.json()["title"], "Abraham");
}

#[tokio::test]
async fn the_receipt_shows_the_owners_reason_until_content_purge() {
   let app = TestApp::new();
   let row = make(&app, valid_form()).await;
   go(&app, row.id, State::InReview);
   let receipt = format!("/api/receipt/{}", row.token);
   assert!(app.get(&receipt).await.json()["rejectReason"].is_null());
   let s = app.login().await;
   let reason = "The source does not support <this claim>.";
   let res = post(
      &app,
      &s,
      &format!("/api/admin/submissions/{}/move", row.id),
      &[("to", "rejected"), ("reason", reason)],
   )
   .await;
   assert_eq!(res.status, 303);
   let body = app.get(&receipt).await.json();
   assert_eq!(body["state"], "rejected");
   assert_eq!(body["rejectReason"], reason);
   app.state.db.with(|conn| {
      tasks::run_maintenance(conn, &app.state.cfg, app.clock.now() + 31 * 86_400).unwrap();
      assert_eq!(
         store::load(conn, row.id).unwrap().unwrap().reject_reason,
         None
      );
   });
}

#[tokio::test]
async fn a_question_reaches_the_receipt_and_the_contributor_mail() {
   let app = TestApp::new();
   let s = app.login().await;
   let row = make(&app, valid_form()).await;
   go(&app, row.id, State::InReview);
   let q = format!("/api/admin/submissions/{}/question", row.id);
   let res = post(&app, &s, &q, &[("text", "Which edition?")]).await;
   assert_eq!(res.status, 303);
   let receipt = app.get(&format!("/api/receipt/{}", row.token)).await.json();
   assert_eq!(receipt["state"], "needs_info");
   assert_eq!(receipt["questions"][0]["text"], "Which edition?");

   deliver_due(&app.state).await;
   let mails: Vec<_> = app
      .mailer
      .sent()
      .into_iter()
      .filter(|m| m.to == "anna@example.test")
      .collect();
   assert_eq!(mails.len(), 1);
   assert_eq!(
      mails[0].subject,
      "A question about your submission RS-2026-0001"
   );
   let link = format!(
      "https://bibliamap.example.test/research/status/{}",
      row.token
   );
   for part in [mails[0].text.as_str(), mails[0].html.as_deref().unwrap()] {
      assert!(part.contains("Which edition?"), "{part}");
      assert!(part.contains(&link), "{part}");
   }

   app.clock.advance(100);
   let now = app.clock.now();
   let res = post(&app, &s, &q, &[("text", "And the page?")]).await;
   assert_eq!(res.status, 303);
   assert_eq!(state_of(&app, row.id), "needs_info");
   let updated: i64 = app.state.db.with(|c| {
      c.query_row(
         "SELECT updated_at FROM submission WHERE id = ?1",
         [row.id],
         |r| r.get(0),
      )
      .unwrap()
   });
   assert_eq!(updated, now);
}

#[tokio::test]
async fn publishing_records_entries_and_tells_the_contributor() {
   let app = TestApp::new();
   let s = app.login().await;
   let row = make(&app, valid_form()).await;
   go(&app, row.id, State::InReview);
   go(&app, row.id, State::Accepted);
   let uri = format!("/api/admin/submissions/{}/publish", row.id);
   let res = post(&app, &s, &uri, &[("entries", "Bad Id")]).await;
   assert_eq!(res.status, 303);
   assert_eq!(state_of(&app, row.id), "accepted");
   let res = post(
      &app,
      &s,
      &uri,
      &[("entries", "jehoiakim, fall-of-jerusalem")],
   )
   .await;
   assert_eq!(res.status, 303);
   let receipt = app.get(&format!("/api/receipt/{}", row.token)).await.json();
   assert_eq!(
      receipt["publishedEntries"],
      json!(["jehoiakim", "fall-of-jerusalem"])
   );
   assert_eq!(receipt["state"], "published");
   deliver_due(&app.state).await;
   let sent = app.mailer.sent();
   let mail = sent
      .iter()
      .find(|m| m.subject == "Your research RS-2026-0001 is on the timeline")
      .expect("the published mail");
   assert!(
      mail
         .text
         .contains(&format!("/research/status/{}", row.token))
   );
}

#[tokio::test]
async fn a_submission_with_an_old_random_link_is_mailed_without_one() {
   let app = TestApp::new();
   let s = app.login().await;
   let row = make(&app, valid_form()).await;
   let old = bibliamap_submissions::crypto::random_token();
   app.state.db.with(|c| {
      c.execute(
         "UPDATE submission SET receipt_hash = ?2 WHERE id = ?1",
         rusqlite::params![row.id, sha256_hex(old.as_bytes())],
      )
      .unwrap();
   });
   go(&app, row.id, State::InReview);
   let q = format!("/api/admin/submissions/{}/question", row.id);
   assert_eq!(
      post(&app, &s, &q, &[("text", "Which edition?")])
         .await
         .status,
      303
   );
   deliver_due(&app.state).await;
   let sent = app.mailer.sent();
   let mail = sent
      .iter()
      .find(|m| m.to == "anna@example.test")
      .expect("the question mail");
   assert!(mail.text.contains("Which edition?"));
   assert!(mail.text.contains("the private link you kept"));
   assert!(!mail.text.contains("/research/status/"));
}

#[tokio::test]
async fn ingest_notes_carry_the_credit_id_and_never_the_name() {
   let app = TestApp::new();
   let row = make(&app, valid_form()).await;
   let (s, credit) = app.state.db.with(|c| {
      (
         store::load(c, row.id).unwrap().unwrap(),
         store::credit_for(c, row.id).unwrap().unwrap(),
      )
   });
   let notes = ingest_notes(&s, Some(&credit));
   assert!(notes.starts_with("Research submission RS-2026-0001 (person), received 2026-12-05\n"));
   assert!(notes.contains("Existing entry: none\n"));
   assert!(notes.contains("- [scripture] Genesis 11:26\n"));
   assert!(notes.contains(&format!("Credit: contributedBy = [\"{}\"]", credit.id)));
   assert!(!notes.contains("Anna"));
   assert!(notes.ends_with("Add every entry with review = \"pending\".\n"));
   assert!(ingest_notes(&s, None).contains("Credit: none\n"));
}

#[tokio::test]
async fn credits_page_approves_a_proposed_name() {
   let app = TestApp::new();
   let s = app.login().await;
   let row = make(&app, valid_form()).await;
   let cid = app.state.db.with(|c| {
      c.execute(
         "UPDATE credit SET proposed_name = 'Anna B.' WHERE submission_id = ?1",
         [row.id],
      )
      .unwrap();
      store::credit_for(c, row.id).unwrap().unwrap().id
   });
   for to in [State::InReview, State::Accepted, State::Published] {
      go(&app, row.id, to);
   }
   let html = page(&app, &s, "/api/admin/credits").await.text();
   assert!(html.contains(&cid) && html.contains("Anna B."));
   let res = post(
      &app,
      &s,
      &format!("/api/admin/credits/{cid}/approve"),
      &[("seen", "Anna B.")],
   )
   .await;
   assert_eq!(res.status, 303);
   let names = app
      .get(&format!("/api/contributors?ids={cid}"))
      .await
      .text();
   assert!(names.contains("Anna B."), "{names}");
   let events: i64 = app.state.db.with(|c| {
      c.query_row(
         "SELECT count(*) FROM event WHERE action = 'credit' AND submission_id = ?1",
         [row.id],
         |r| r.get(0),
      )
      .unwrap()
   });
   assert_eq!(events, 1);
}

#[tokio::test]
async fn delete_personal_data_leaves_a_tombstone() {
   let app = TestApp::new();
   let s = app.login().await;
   let row = make(&app, valid_form()).await;
   go(&app, row.id, State::InReview);
   let cid = app
      .state
      .db
      .with(|c| store::credit_for(c, row.id).unwrap().unwrap().id);
   let erase = format!("/api/admin/submissions/{}/erase", row.id);
   let res = post(&app, &s, &erase, &[]).await;
   assert_eq!(res.status, 303);
   let list = page(&app, &s, "/api/admin/?state=withdrawn").await.text();
   assert!(list.contains("content erased") && list.contains("withdrawn"));
   assert_eq!(state_of(&app, row.id), "withdrawn");
   let names = app.get(&format!("/api/contributors?ids={cid}")).await;
   assert_eq!(names.json(), json!({}));
}

#[tokio::test]
async fn a_new_receipt_link_replaces_the_old_one() {
   let app = TestApp::new();
   let s = app.login().await;
   let row = make(&app, valid_form()).await;
   let uri = format!("/api/admin/submissions/{}", row.id);
   assert!(
      page(&app, &s, &uri)
         .await
         .text()
         .contains("New receipt link")
   );

   let res = post(&app, &s, &format!("{uri}/receipt-link"), &[]).await;
   assert_eq!(res.status, 200);
   assert_eq!(res.headers["cache-control"], "no-store");
   let html = res.text();
   let prefix = "https://bibliamap.example.test/research/status/";
   assert_eq!(html.matches(prefix).count(), 1);
   let at = html.find(prefix).unwrap() + prefix.len();
   let new_token = &html[at..at + 43];
   assert!(
      new_token
         .bytes()
         .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
   );
   assert_eq!(
      app.get(&format!("/api/receipt/{new_token}")).await.status,
      200
   );
   assert_eq!(
      app.get(&format!("/api/receipt/{}", row.token)).await.status,
      404
   );
   let events: i64 = app.state.db.with(|c| {
      c.query_row(
         "SELECT count(*) FROM event WHERE action = 'receipt' AND actor = 'owner' AND submission_id = ?1",
         [row.id],
         |r| r.get(0),
      )
      .unwrap()
   });
   assert_eq!(events, 1);
   let hash = receipt_hash(&app, row.id);
   assert_eq!(hash, Some(sha256_hex(new_token.as_bytes())));
   // derived from the next generation, so mail can carry it again
   assert_eq!(new_token, app.state.cfg.receipt_key().token(row.id, 1));

   // without the CSRF token: refused, hash unchanged
   let origin = app.state.cfg.public_base_url.clone();
   let res = app
      .post_form_as(
         &format!("{uri}/receipt-link"),
         &[],
         Some(&s.0),
         Some(&origin),
         "203.0.113.1",
      )
      .await;
   assert_eq!(res.status, 403);
   assert_eq!(receipt_hash(&app, row.id), hash);

   // after erase: no button, no new link
   post(&app, &s, &format!("{uri}/erase"), &[]).await;
   assert!(
      !page(&app, &s, &uri)
         .await
         .text()
         .contains("New receipt link")
   );
   let res = post(&app, &s, &format!("{uri}/receipt-link"), &[]).await;
   assert_eq!(res.status, 303);
   assert_eq!(receipt_hash(&app, row.id), None);
}

fn location(res: &TestResponse) -> &str {
   res.headers["location"].to_str().unwrap()
}

fn credit_of(app: &TestApp, id: i64) -> (Option<String>, Option<String>, bool) {
   app.state.db.with(|c| {
      let k = store::credit_for(c, id).unwrap().unwrap();
      (k.name, k.proposed_name, k.credited)
   })
}

#[tokio::test]
async fn the_detail_page_shows_no_ip_hash() {
   let app = TestApp::new();
   let row = make(&app, valid_form()).await;
   let hash: String = app.state.db.with(|c| {
      c.query_row(
         "SELECT ip_hash FROM submission WHERE id = ?1",
         [row.id],
         |r| r.get(0),
      )
      .unwrap()
   });
   assert!(!hash.is_empty());
   let html = app
      .admin_get(&format!("/api/admin/submissions/{}", row.id))
      .await
      .text();
   assert!(!html.contains(&hash) && !html.contains("IP hash"));
}

#[tokio::test]
async fn every_admin_post_needs_the_csrf_token() {
   let app = TestApp::new();
   let s = app.login().await;
   let row = make(&app, valid_form()).await;
   let cid = app
      .state
      .db
      .with(|c| store::credit_for(c, row.id).unwrap().unwrap().id);
   let origin = app.state.cfg.public_base_url.clone();
   let base = format!("/api/admin/submissions/{}", row.id);
   let mut routes: Vec<String> = ["move", "question", "publish", "erase", "receipt-link"]
      .iter()
      .map(|r| format!("{base}/{r}"))
      .collect();
   routes.extend(
      ["approve", "refuse", "edit", "clear"]
         .iter()
         .map(|r| format!("/api/admin/credits/{cid}/{r}")),
   );
   let fields = [
      ("to", "in_review"),
      ("text", "x"),
      ("entries", "a"),
      ("name", "Bo"),
   ];
   for uri in routes {
      let res = app
         .post_form_as(&uri, &fields, Some(&s.0), Some(&origin), "203.0.113.1")
         .await;
      assert_eq!(res.status, 403, "{uri}");
   }
   assert_eq!(state_of(&app, row.id), "received");
   assert_eq!(credit_of(&app, row.id).0, Some("Anna".into()));
}

#[tokio::test]
async fn credits_can_be_refused_edited_and_cleared() {
   let app = TestApp::new();
   let s = app.login().await;
   let row = make(&app, valid_form()).await;
   let cid = app
      .state
      .db
      .with(|c| store::credit_for(c, row.id).unwrap().unwrap().id);
   app.state.db.with(|c| {
      c.execute("UPDATE credit SET proposed_name = 'Anna B.'", [])
         .unwrap()
   });
   let uri = |a: &str| format!("/api/admin/credits/{cid}/{a}");
   assert_eq!(
      post(&app, &s, &uri("refuse"), &[("seen", "Anna B.")])
         .await
         .status,
      303
   );
   assert_eq!(credit_of(&app, row.id), (Some("Anna".into()), None, true));
   let res = post(&app, &s, &uri("edit"), &[("name", "spam.com")]).await;
   assert_eq!(res.status, 303);
   assert!(location(&res).contains("bad_name"));
   assert_eq!(credit_of(&app, row.id).0, Some("Anna".into()));
   post(&app, &s, &uri("edit"), &[("name", "Anna Rossi")]).await;
   assert_eq!(
      credit_of(&app, row.id),
      (Some("Anna Rossi".into()), None, true)
   );
   post(&app, &s, &uri("clear"), &[]).await;
   assert_eq!(credit_of(&app, row.id), (None, None, false));
   let events: i64 = app.state.db.with(|c| {
      c.query_row(
         "SELECT count(*) FROM event WHERE action = 'credit' AND submission_id = ?1",
         [row.id],
         |r| r.get(0),
      )
      .unwrap()
   });
   assert_eq!(events, 3);
   let html = page(&app, &s, "/api/admin/credits").await.text();
   assert!(html.contains("stays hidden"));
}

#[tokio::test]
async fn a_credit_change_is_bound_to_the_proposal_the_owner_saw() {
   let app = TestApp::new();
   let s = app.login().await;
   let row = make(&app, valid_form()).await;
   let cid = app
      .state
      .db
      .with(|c| store::credit_for(c, row.id).unwrap().unwrap().id);
   app.state.db.with(|c| {
      c.execute("UPDATE credit SET proposed_name = 'Anna B.'", [])
         .unwrap()
   });
   let html = page(&app, &s, "/api/admin/credits").await.text();
   assert!(html.contains(r#"name="seen" value="Anna B.""#));
   // The contributor changes the proposal while the page is open.
   app.state.db.with(|c| {
      c.execute("UPDATE credit SET proposed_name = 'Other Name'", [])
         .unwrap()
   });
   let uri = |a: &str| format!("/api/admin/credits/{cid}/{a}");
   for (verb, fields) in [
      ("approve", vec![("seen", "Anna B.")]),
      ("refuse", vec![("seen", "Anna B.")]),
      ("edit", vec![("seen", "Anna B."), ("name", "Anna Rossi")]),
   ] {
      let res = post(&app, &s, &uri(verb), &fields).await;
      assert!(location(&res).contains("changed"), "{verb}");
      assert_eq!(
         credit_of(&app, row.id),
         (Some("Anna".into()), Some("Other Name".into()), true),
         "{verb}"
      );
   }
   let res = post(&app, &s, &uri("approve"), &[("seen", "Other Name")]).await;
   assert!(!location(&res).contains("changed"));
   assert_eq!(
      credit_of(&app, row.id),
      (Some("Other Name".into()), None, true)
   );
}

#[tokio::test]
async fn a_question_in_the_wrong_stage_or_after_erase_is_not_allowed() {
   let app = TestApp::new();
   let s = app.login().await;
   let row = make(&app, valid_form()).await;
   let q = format!("/api/admin/submissions/{}/question", row.id);
   let res = post(&app, &s, &q, &[("text", "Why?")]).await;
   assert_eq!(res.status, 303);
   assert!(location(&res).contains("not_allowed"));
   assert_eq!(state_of(&app, row.id), "received");
   let erase = format!("/api/admin/submissions/{}/erase", row.id);
   post(&app, &s, &erase, &[]).await;
   let res = post(&app, &s, &q, &[("text", "Why?")]).await;
   assert!(location(&res).contains("not_allowed"));
   assert_eq!(app.count("question"), 0);
}

#[tokio::test]
async fn a_bad_reason_does_not_block_other_moves() {
   let app = TestApp::new();
   let s = app.login().await;
   let row = make(&app, valid_form()).await;
   let uri = format!("/api/admin/submissions/{}/move", row.id);
   let long = "x".repeat(601);
   post(&app, &s, &uri, &[("to", "in_review"), ("reason", &long)]).await;
   assert_eq!(state_of(&app, row.id), "in_review");
}
