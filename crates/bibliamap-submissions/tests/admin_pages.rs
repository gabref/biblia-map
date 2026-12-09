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
   assert!(
      followed
         .text()
         .contains("That is not possible from this state")
   );

   let res = post(&app, &s, &move_uri, &[("to", "in_review")]).await;
   assert_eq!(res.status, 303);
   assert_eq!(state_of(&app, row.id), "in_review");
   let html = page(&app, &s, &uri).await.text();
   let mut to = buttons(&html, "to");
   to.sort();
   assert_eq!(to, ["accepted", "rejected", "spam"]);
   assert!(html.contains(">Reject submission</button>") && html.contains(">Mark as spam</button>"));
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
      &[("to", "rejected"), ("reason", reason), ("understood", "1")],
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
      "A question about your research RS-2026-0001"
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
   let res = post(&app, &s, &erase, &[("understood", "1")]).await;
   assert_eq!(res.status, 303);
   let list = page(&app, &s, "/api/admin/?state=withdrawn").await.text();
   assert!(list.contains("Content erased") && list.contains("chip--withdrawn"));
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

   let res = post(
      &app,
      &s,
      &format!("{uri}/receipt-link"),
      &[("understood", "1")],
   )
   .await;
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
   let nonce = app.state.db.with(|c| {
      store::load(c, row.id)
         .unwrap()
         .unwrap()
         .receipt_nonce
         .unwrap()
   });
   assert_eq!(
      new_token,
      app.state.cfg.receipt_key().token(row.id, 1, &nonce)
   );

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
   post(&app, &s, &format!("{uri}/erase"), &[("understood", "1")]).await;
   assert!(
      !page(&app, &s, &uri)
         .await
         .text()
         .contains("New receipt link")
   );
   let res = post(
      &app,
      &s,
      &format!("{uri}/receipt-link"),
      &[("understood", "1")],
   )
   .await;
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
   post(&app, &s, &uri("clear"), &[("understood", "1")]).await;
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
   post(&app, &s, &erase, &[("understood", "1")]).await;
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

// ---------------------------------------------------------------------------------------------
// The redesigned pages

#[tokio::test]
async fn irreversible_actions_need_the_i_understand_box_on_the_server_too() {
   let app = TestApp::new();
   let s = app.login().await;
   let row = make(&app, valid_form()).await;
   go(&app, row.id, State::InReview);
   let base = format!("/api/admin/submissions/{}", row.id);
   let cid = app
      .state
      .db
      .with(|c| store::credit_for(c, row.id).unwrap().unwrap().id);
   let hash = receipt_hash(&app, row.id);

   let res = post(&app, &s, &format!("{base}/move"), &[("to", "rejected")]).await;
   assert_eq!(location(&res), format!("{base}?flash=confirm"));
   let res = post(
      &app,
      &s,
      &format!("{base}/receipt-link"),
      &[("confirm", "1")],
   )
   .await;
   assert_eq!(location(&res), format!("{base}?flash=confirm"));
   let res = post(&app, &s, &format!("{base}/erase"), &[("confirm", "1")]).await;
   assert_eq!(location(&res), format!("{base}?flash=confirm"));
   let res = post(
      &app,
      &s,
      &format!("/api/admin/credits/{cid}/clear"),
      &[("confirm", "1"), ("understood", "0")],
   )
   .await;
   assert_eq!(location(&res), "/api/admin/credits?flash=confirm");

   assert_eq!(state_of(&app, row.id), "in_review");
   assert_eq!(receipt_hash(&app, row.id), hash);
   assert_eq!(credit_of(&app, row.id).0, Some("Anna".into()));
   assert_eq!(
      app.count("event WHERE action IN ('receipt', 'erase', 'credit')"),
      0
   );

   let shown = page(&app, &s, &format!("{base}?flash=confirm"))
      .await
      .text();
   assert!(shown.contains("class=\"banner banner--error\" role=\"alert\""));
   assert!(shown.contains("tick the &quot;I understand&quot; box first"));
   let done = page(&app, &s, &format!("{base}?flash=done")).await.text();
   assert!(done.contains("class=\"banner banner--ok\" role=\"status\""));
}

#[tokio::test]
async fn the_erase_page_asks_first_and_posts_to_the_erase_action() {
   let app = TestApp::new();
   let s = app.login().await;
   let row = make(&app, valid_form()).await;
   let uri = format!("/api/admin/submissions/{}/erase", row.id);
   let res = page(&app, &s, &uri).await;
   assert_eq!(res.status, 200);
   assert_eq!(res.headers["content-security-policy"], CSP);
   let html = res.text();
   assert!(html.contains("<h1 id=\"confirm-h\">Delete personal data?</h1>"));
   assert!(html.contains("<b>Abraham</b>"));
   assert!(html.contains(&format!("<form method=\"post\" action=\"{uri}\">")));
   assert!(html.contains("name=\"understood\" value=\"1\" required"));
   assert!(html.contains("The submission moves to <b>Withdrawn</b>"));
   assert_eq!(state_of(&app, row.id), "received");
   assert_eq!(
      page(&app, &s, "/api/admin/submissions/999/erase")
         .await
         .status,
      404
   );
   // signed out: the gate refuses it like any admin page
   assert_ne!(app.get(&uri).await.status, 200);

   let mut spam = valid_form();
   spam["website"] = json!("x");
   let row = make(&app, spam).await;
   let html = page(
      &app,
      &s,
      &format!("/api/admin/submissions/{}/erase", row.id),
   )
   .await
   .text();
   assert!(html.contains("The submission stays in <b>Spam</b>"));
}

#[tokio::test]
async fn detail_pages_follow_the_design_markup() {
   let app = TestApp::new();
   let s = app.login().await;
   let mut form = valid_form();
   form["existingEntry"] = json!("https://bibliamap.example.test/timeline/people/abraham");
   form["sources"] = json!([
      {"basis": "scripture", "citation": "Genesis 11:26", "link": null},
      {"basis": "publication", "citation": "it-1 p. 1", "link": "https://wol.jw.org/en/x"},
      {"basis": "historical", "citation": "Chronicle", "link": "https://www.livius.org/a"},
      {"basis": "historical", "citation": "Odd", "link": "https://odd.example.biz/p"}
   ]);
   let row = make(&app, form).await;
   // the form only takes https; an older row may hold anything
   app.state.db.with(|c| {
      c.execute(
         "UPDATE submission SET sources = replace(sources, 'https://odd.example.biz', 'http://odd.example.biz') WHERE id = ?1",
         [row.id],
      )
      .unwrap()
   });
   let uri = format!("/api/admin/submissions/{}", row.id);
   let html = page(&app, &s, &uri).await.text();

   assert!(html.contains("<a class=\"skip\" href=\"#main\">"));
   assert!(html.contains("<a href=\"/api/admin/\" aria-current=\"page\">Submissions</a>"));
   assert!(html.contains("<main id=\"main\" class=\"page\">"));
   assert!(html.contains("<span class=\"chip chip--received\">New</span>"));
   assert!(html.contains("<h1>Abraham</h1>"));
   assert!(html.contains("Person · written in English · received <time datetime=\"2026-12-05T12:00Z\">5 Dec 2026, 12:00 UTC</time>"));
   assert!(html.contains("<section class=\"next next--received\""));
   assert!(html.contains("The contributor sees: <b>“Sent”</b>."));
   assert!(html.contains("<dd><a href=\"https://bibliamap.example.test/timeline/people/abraham\" rel=\"noreferrer noopener\">"));
   // sources: trusted hosts linked, outside ones never: text to copy and two check links
   assert!(html.contains("<a href=\"https://wol.jw.org/en/x\" rel=\"noreferrer noopener\"><span class=\"host\">wol.jw.org</span>"));
   assert!(html.contains("<span class=\"host host--unknown\">www.livius.org</span> <span class=\"chip chip--warn\">Unknown site</span>"));
   assert!(!html.contains("href=\"https://www.livius.org"));
   assert!(html.contains("<input type=\"text\" id=\"link-s3\" class=\"copyline\" readonly value=\"https://www.livius.org/a\""));
   assert!(html.contains("<a href=\"https://transparencyreport.google.com/safe-browsing/search?url=https%3A%2F%2Fwww.livius.org%2Fa\" target=\"_blank\" rel=\"noopener noreferrer\">Check with Google Safe Browsing</a>"));
   assert!(html.contains("<a href=\"https://www.virustotal.com/gui/search/https%3A%2F%2Fwww.livius.org%2Fa\" target=\"_blank\" rel=\"noopener noreferrer\">Check with VirusTotal</a>"));
   assert!(!html.contains("href=\"http://odd.example.biz"));
   assert!(html.contains("<span class=\"chip chip--warn\">Not https</span>"));
   assert!(html.contains("<p class=\"source-link muted\">No link given</p>"));
   assert!(html.contains("<h2 id=\"sources-h\">Sources <span class=\"count\">4</span></h2>"));
   // the links summary and the help line
   assert!(html.contains(
      "<p class=\"links-sum\">2 links to 2 sites outside the trusted list (jw.org, Wikipedia)</p>"
   ));
   assert!(!html.contains("More than 5 outside sites"));
   assert!(html.contains("Links outside the trusted list are not clickable. Copy them, or check them first with one of the buttons; the link is sent to that service only when you press it."));
   // text is shown with .text, never in <pre>
   assert!(html.contains("<p class=\"reasoning text\">Counting back from the exodus.</p>"));
   assert!(!html.contains("<pre"));
   // the contributor block and the folded blocks
   assert!(html.contains("Wants to be named as <b>Anna</b>"));
   assert!(html.contains("<details class=\"fold\" open>\n<summary>History</summary>"));
   assert!(html.contains("<b>Contributor</b> sent it → New"));
   assert!(html.contains("<summary>Record<small>"));
   assert!(html.contains("<summary>Ingest notes<small>"));
   // actions: one main step, the rest folded, the danger zone links to the confirm page
   assert!(
      html.contains("btn btn--primary btn--block\" name=\"to\" value=\"in_review\">Start review")
   );
   assert!(html.contains("<summary>New receipt link<small>"));
   assert!(html.contains(&format!(
      "<a class=\"btn btn--danger btn--block\" href=\"{uri}/erase\">"
   )));
   assert!(
      !html.contains("style=")
         && !html.contains("<script")
         && !html.contains(&format!("<form method=\"post\" action=\"{uri}/erase\""))
   );

   go(&app, row.id, State::InReview);
   let html = page(&app, &s, &uri).await.text();
   assert!(html.contains("<details class=\"more\" id=\"ask\">"));
   assert!(html.contains("name=\"understood\" value=\"1\" required"));
   assert!(html.contains("<b>Waiting for answer</b>. The contributor sees your question on their receipt page and gets a short email"));
   assert!(html.contains("<b>You</b> moved it: New → In review"));
}

#[tokio::test]
async fn a_conversation_and_a_spam_check_are_told_in_plain_words() {
   let app = TestApp::new();
   let s = app.login().await;
   let row = make(&app, valid_form()).await;
   go(&app, row.id, State::InReview);
   let uri = format!("/api/admin/submissions/{}", row.id);
   post(
      &app,
      &s,
      &format!("{uri}/question"),
      &[("text", "Which <edition>?")],
   )
   .await;
   let html = page(&app, &s, &uri).await.text();
   assert!(html.contains("<li class=\"msg msg--owner\">"));
   assert!(html.contains("<b>You asked</b>"));
   assert!(html.contains("<p class=\"text\">Which &lt;edition&gt;?</p>"));
   assert!(html.contains("<p class=\"talk-wait\">"));
   assert!(html.contains("<details class=\"more\" id=\"ask\" open>"));
   assert!(html.contains("Stop waiting"));
   assert!(html.contains("<b>You</b> moved it: In review → Waiting for answer"));
   assert!(html.contains("<p class=\"act-none\">Waiting for the contributor."));

   let mut spam = valid_form();
   spam["website"] = json!("x");
   let spam = make(&app, spam).await;
   app.state.db.with(|c| {
      c.execute(
         "UPDATE submission SET spam_score = 4, spam_reasons = ?2 WHERE id = ?1",
         rusqlite::params![
            spam.id,
            r#"["honeypot","unknown host spam.example.biz","plain http link"]"#
         ],
      )
      .unwrap()
   });
   let html = page(&app, &s, &format!("/api/admin/submissions/{}", spam.id))
      .await
      .text();
   assert!(html.contains("<h2 id=\"spam-h\">Why the spam check stopped it</h2>"));
   assert!(html.contains("<li><span>honeypot</span></li>"));
   // outside sites are no spam signal: the Links card has them
   assert!(!html.contains("Link to a site that is not on the known list"));
   assert!(html.contains("1 link uses http, not https"));
   assert!(html.contains("<b>Automatic check</b> marked it as Spam when it arrived"));
   assert!(html.contains(">Not spam</button>"));
   assert!(html.contains("They are never told it was marked as spam."));
}

#[tokio::test]
async fn the_list_has_state_tabs_with_counts_cards_and_an_empty_state() {
   let app = TestApp::new();
   let s = app.login().await;
   let a = make(&app, valid_form()).await;
   let b = make(&app, valid_form()).await;
   go(&app, b.id, State::InReview);
   let html = page(&app, &s, "/api/admin/").await.text();
   assert!(html.contains("<a class=\"state-tab\" href=\"/api/admin/\" aria-current=\"page\"><span class=\"state-tab-n\">2</span> <span class=\"state-tab-l\">All open</span></a>"));
   assert!(html.contains("href=\"/api/admin/?state=received\"><span class=\"state-tab-n\">1</span> <span class=\"state-tab-l\">New</span>"));
   assert!(html.contains("<span class=\"state-tab-n state-tab-n--zero\">0</span> <span class=\"state-tab-l\">Waiting</span>"));
   assert!(html.contains("<ul class=\"states-row states-row--closed\">"));
   assert!(html.contains("<h2>All open</h2>"));
   assert!(html.contains(&format!(
      "<a class=\"sub-title\" href=\"/api/admin/submissions/{}\">Abraham</a>",
      a.id
   )));
   assert!(html.contains("<p class=\"sub-next\"><b>Next:</b> read it and start the review</p>"));
   assert!(
      html.contains("<p class=\"sub-next\"><b>Next:</b> accept, ask a question or reject</p>")
   );
   assert!(html.contains("<time class=\"sub-date\" datetime=\"2026-12-05\">5 Dec 2026</time>"));

   let html = page(&app, &s, "/api/admin/?state=needs_info").await.text();
   assert!(html.contains("<h2>Waiting for answer</h2>"));
   assert!(html.contains("<p class=\"empty-title\">No questions waiting</p>"));
   assert!(html.contains("See all open submissions"));
   assert!(
      !page(&app, &s, "/api/admin/?state=nonsense")
         .await
         .text()
         .contains("class=\"empty\"")
   );
}

#[tokio::test]
async fn credits_list_proposed_names_first_with_the_design_forms() {
   let app = TestApp::new();
   let s = app.login().await;
   let first = make(&app, valid_form()).await;
   let second = make(&app, valid_form()).await;
   app.state.db.with(|c| {
      c.execute(
         "UPDATE credit SET proposed_name = 'Anna B.' WHERE submission_id = ?1",
         [second.id],
      )
      .unwrap()
   });
   let html = page(&app, &s, "/api/admin/credits").await.text();
   assert!(html.contains("<a href=\"/api/admin/credits\" aria-current=\"page\">Credits</a>"));
   let proposed = html.find("Names to approve").unwrap();
   let others = html.find("All other credits").unwrap();
   let proposed_ref = html
      .find(&format!("/api/admin/submissions/{}\"", second.id))
      .unwrap();
   let other_ref = html
      .find(&format!("/api/admin/submissions/{}\"", first.id))
      .unwrap();
   assert!(proposed < proposed_ref && proposed_ref < others && others < other_ref);
   assert!(html.contains("<li class=\"credit credit--proposed\">"));
   assert!(html.contains("<span class=\"proposal-name\">Anna B.</span>"));
   assert!(html.contains("<label for=\"name-"));
   assert!(html.contains("<summary>Remove this credit<small>"));
   assert!(html.contains("<span class=\"chip chip--in_review\">Shown after publishing</span>"));
   app.state
      .db
      .with(|c| c.execute("DELETE FROM credit", []).unwrap());
   assert!(
      page(&app, &s, "/api/admin/credits")
         .await
         .text()
         .contains("No credits yet")
   );
}

#[tokio::test]
async fn the_receipt_link_page_uses_a_copy_box_and_warns_it_is_shown_once() {
   let app = TestApp::new();
   let s = app.login().await;
   let row = make(&app, valid_form()).await;
   let res = post(
      &app,
      &s,
      &format!("/api/admin/submissions/{}/receipt-link", row.id),
      &[("understood", "1")],
   )
   .await;
   let html = res.text();
   assert!(html.contains("<textarea id=\"link\" class=\"copybox\" readonly rows=\"4\""));
   assert!(html.contains("This page shows the link only once."));
   assert!(html.contains("<a href=\"/api/admin/\" aria-current=\"page\">Submissions</a>"));
}

#[tokio::test]
async fn hostile_text_in_sources_and_credits_is_escaped_and_hosts_cannot_be_spoofed() {
   let app = TestApp::new();
   let s = app.login().await;
   let row = make(&app, valid_form()).await;
   let sources = json!([
      {"basis": "publication", "citation": "<img src=x onerror=1>", "link": "https://evil.example\\.wol.jw.org/x"},
      {"basis": "historical", "citation": "c", "link": "https://a.example/\"><script>1</script>"}
   ]);
   app.state.db.with(|c| {
      c.execute(
         "UPDATE submission SET sources = ?2 WHERE id = ?1",
         rusqlite::params![row.id, sources.to_string()],
      )
      .unwrap();
      c.execute(
         "UPDATE credit SET name = '<i>Nome</i>', proposed_name = '\"><b>Nuovo</b>' WHERE submission_id = ?1",
         [row.id],
      )
      .unwrap();
   });
   let html = page(&app, &s, &format!("/api/admin/submissions/{}", row.id))
      .await
      .text();
   assert!(html.contains("&lt;img src=x onerror=1&gt;") && !html.contains("<img"));
   assert!(!html.contains("<script>1"));
   // the browser would open evil.example, so that is the host shown, and it is not a known one
   assert!(html.contains("<span class=\"host host--unknown\">evil.example</span>"));
   assert!(!html.contains("<span class=\"host\">"));
   let credits = page(&app, &s, "/api/admin/credits").await.text();
   assert!(credits.contains("&lt;i&gt;Nome&lt;/i&gt;"));
   assert!(credits.contains("&quot;&gt;&lt;b&gt;Nuovo&lt;/b&gt;"));
   assert!(!credits.contains("<i>Nome") && !credits.contains("<b>Nuovo"));
}

#[tokio::test]
async fn spam_texts_tell_the_truth_and_closed_credits_are_not_promised() {
   let app = TestApp::new();
   let s = app.login().await;
   let row = make(&app, valid_form()).await;
   go(&app, row.id, State::InReview);
   let uri = format!("/api/admin/submissions/{}", row.id);
   let html = page(&app, &s, &uri).await.text();
   assert!(html.contains("their page goes back to <b>“Sent”</b>"));
   assert!(html.contains("Not spam for 7 days; after that the text, the credit and their link are deleted automatically"));
   go(&app, row.id, State::Spam);
   let html = page(&app, &s, &uri).await.text();
   assert!(html.contains(
      "after 7 days the text, the credit and the contributor’s link are deleted automatically"
   ));

   let other = make(&app, valid_form()).await;
   go(&app, other.id, State::InReview);
   post(
      &app,
      &s,
      &format!("/api/admin/submissions/{}/move", other.id),
      &[("to", "rejected"), ("understood", "1")],
   )
   .await;
   let html = page(&app, &s, &format!("/api/admin/submissions/{}", other.id))
      .await
      .text();
   assert!(html.contains("The contributor sees: <b>“Not used”</b>.</p>"));
   let credits = page(&app, &s, "/api/admin/credits").await.text();
   assert!(credits.contains("Not shown: submission closed"));
}

#[tokio::test]
async fn many_outside_sites_get_a_warning_and_links_in_the_text_are_listed() {
   let app = TestApp::new();
   let s = app.login().await;
   let mut form = valid_form();
   form["claim"] =
      json!("See https://a.example/1 and https://b.example/2?x=1&y=#z and https://wol.jw.org/w");
   form["reasoning"] =
      json!("Also https://c.example/ https://d.example/ https://e.example/ https://f.example/");
   let row = make(&app, form).await;
   assert_eq!(
      state_of(&app, row.id),
      "received",
      "outside links are not spam"
   );
   let html = page(&app, &s, &format!("/api/admin/submissions/{}", row.id))
      .await
      .text();
   assert!(html.contains("6 links to 6 sites outside the trusted list (jw.org, Wikipedia) <span class=\"chip chip--warn\">More than 5 outside sites</span>"));
   assert!(html.contains("<h3 class=\"label\">Written in the text</h3>"));
   assert!(html.contains("value=\"https://b.example/2?x=1&amp;y=#z\""));
   assert!(html.contains("search?url=https%3A%2F%2Fb.example%2F2%3Fx%3D1%26y%3D%23z\""));
   assert!(!html.contains("href=\"https://a.example"));
   // a trusted link in the text is not listed
   assert!(!html.contains("value=\"https://wol.jw.org/w\""));
   assert!(!html.contains("style=") && !html.contains("<script"));
}

#[tokio::test]
async fn the_owner_list_makes_links_clickable() {
   let app = TestApp::new();
   let s = app.login().await;
   let mut form = valid_form();
   form["sources"] = json!([
      {"basis": "historical", "citation": "Chronicle", "link": "https://www.livius.org/a"}
   ]);
   let row = make(&app, form).await;
   let uri = format!("/api/admin/submissions/{}", row.id);
   assert!(
      !page(&app, &s, &uri)
         .await
         .text()
         .contains("href=\"https://www.livius.org/a\"")
   );
   let res = post(
      &app,
      &s,
      "/api/admin/trusted-sites/add",
      &[("host", "livius.org")],
   )
   .await;
   assert_eq!(res.status, 303);
   let html = page(&app, &s, &uri).await.text();
   assert!(html.contains("<a href=\"https://www.livius.org/a\" rel=\"noreferrer noopener\"><span class=\"host\">www.livius.org</span>"));
   assert!(html.contains(
      "No links to sites outside the trusted list (jw.org, Wikipedia and your trusted sites)"
   ));
}

#[tokio::test]
async fn trusted_sites_are_added_and_removed() {
   let app = TestApp::new();
   let s = app.login().await;
   let html = page(&app, &s, "/api/admin/trusted-sites").await.text();
   assert!(
      html.contains("<a href=\"/api/admin/trusted-sites\" aria-current=\"page\">Trusted sites</a>")
   );
   for host in [
      "jw.org",
      "www.jw.org",
      "wol.jw.org",
      "wikipedia.org",
      "bibliamap.example.test",
   ] {
      assert!(
         html.contains(&format!("<span class=\"site-host\">{host}</span>")),
         "{host}"
      );
   }
   assert!(html.contains("<span class=\"chip chip--plain\">Built in</span>"));
   assert!(!html.contains("style=") && !html.contains("<script"));

   let res = post(
      &app,
      &s,
      "/api/admin/trusted-sites/add",
      &[("host", " https://BibleArchaeology.org/x ")],
   )
   .await;
   assert_eq!(res.status, 303);
   assert_eq!(location(&res), "/api/admin/trusted-sites?flash=added");
   let html = page(&app, &s, "/api/admin/trusted-sites?flash=added")
      .await
      .text();
   assert!(html.contains("<span class=\"site-host\">biblearchaeology.org</span>"));
   assert!(html.contains("banner--ok"));
   assert!(html.contains("<input type=\"hidden\" name=\"host\" value=\"biblearchaeology.org\">"));

   // refused and already trusted
   let res = post(
      &app,
      &s,
      "/api/admin/trusted-sites/add",
      &[("host", "exämple.org")],
   )
   .await;
   assert_eq!(location(&res), "/api/admin/trusted-sites?flash=bad_host");
   let html = page(&app, &s, "/api/admin/trusted-sites?flash=bad_host")
      .await
      .text();
   assert!(html.contains("banner--error"));
   let res = post(
      &app,
      &s,
      "/api/admin/trusted-sites/add",
      &[("host", "www.biblearchaeology.org")],
   )
   .await;
   assert_eq!(location(&res), "/api/admin/trusted-sites?flash=already");

   // a shared namespace or a numeric address: refused with its own reason
   let res = post(
      &app,
      &s,
      "/api/admin/trusted-sites/add",
      &[("host", "github.io")],
   )
   .await;
   assert_eq!(location(&res), "/api/admin/trusted-sites?flash=shared_host");
   let html = page(&app, &s, "/api/admin/trusted-sites?flash=shared_host")
      .await
      .text();
   assert!(html.contains("banner--error"));
   assert!(html.contains("shared by many unrelated sites"));
   assert!(html.contains("name.github.io"));
   let res = post(
      &app,
      &s,
      "/api/admin/trusted-sites/add",
      &[("host", "203.0.113.9")],
   )
   .await;
   assert_eq!(location(&res), "/api/admin/trusted-sites?flash=ip_host");
   let html = page(&app, &s, "/api/admin/trusted-sites?flash=ip_host")
      .await
      .text();
   assert!(html.contains("banner--error"));
   assert!(html.contains("numeric address"));
   let res = post(
      &app,
      &s,
      "/api/admin/trusted-sites/add",
      &[("host", "someone.github.io")],
   )
   .await;
   assert_eq!(location(&res), "/api/admin/trusted-sites?flash=added");

   // remove
   let res = post(
      &app,
      &s,
      "/api/admin/trusted-sites/remove",
      &[("host", "biblearchaeology.org")],
   )
   .await;
   assert_eq!(location(&res), "/api/admin/trusted-sites?flash=removed");
   let res = post(
      &app,
      &s,
      "/api/admin/trusted-sites/remove",
      &[("host", "jw.org")],
   )
   .await;
   assert_eq!(location(&res), "/api/admin/trusted-sites?flash=not_found");
   // a shared namespace stored before the rule can still be removed
   app.state.db.with(|c| {
      c.execute(
         "INSERT INTO trusted_site (host, added_at) VALUES ('github.io', 0)",
         [],
      )
      .unwrap()
   });
   let res = post(
      &app,
      &s,
      "/api/admin/trusted-sites/remove",
      &[("host", "github.io")],
   )
   .await;
   assert_eq!(location(&res), "/api/admin/trusted-sites?flash=removed");
   let events: Vec<String> = app.state.db.with(|c| {
      c.prepare("SELECT action || ' ' || detail FROM admin_event ORDER BY id")
         .unwrap()
         .query_map([], |r| r.get(0))
         .unwrap()
         .collect::<Result<_, _>>()
         .unwrap()
   });
   assert_eq!(
      events,
      [
         "trusted_site_add biblearchaeology.org",
         "trusted_site_add someone.github.io",
         "trusted_site_remove biblearchaeology.org",
         "trusted_site_remove github.io"
      ]
   );
}

#[tokio::test]
async fn trusted_site_changes_need_the_csrf_token_and_the_origin() {
   let app = TestApp::new();
   let s = app.login().await;
   let origin = app.state.cfg.public_base_url.clone();
   for path in [
      "/api/admin/trusted-sites/add",
      "/api/admin/trusted-sites/remove",
   ] {
      let res = app
         .post_form_as(
            path,
            &[("csrf", "wrong"), ("host", "example.org")],
            Some(&s.0),
            Some(&origin),
            "203.0.113.9",
         )
         .await;
      assert_eq!(res.status, 403, "{path} without the CSRF token");
      let res = app
         .post_form_as(
            path,
            &[("csrf", s.1.as_str()), ("host", "example.org")],
            Some(&s.0),
            Some("https://evil.example"),
            "203.0.113.9",
         )
         .await;
      assert_eq!(res.status, 403, "{path} from another origin");
   }
   let n: i64 = app.state.db.with(|c| {
      c.query_row("SELECT count(*) FROM trusted_site", [], |r| r.get(0))
         .unwrap()
   });
   assert_eq!(n, 0);
}

#[tokio::test]
async fn the_bar_shows_who_is_signed_in() {
   let app = TestApp::new();
   let s = app.login().await;
   app.state.db.with(|c| {
      c.execute(
         "UPDATE admin SET email = 'o<b>wner@example.test' WHERE id = 1",
         [],
      )
      .unwrap()
   });
   let html = page(&app, &s, "/api/admin/").await.text();
   assert!(html.contains("<span class=\"bar-user-label\">Signed in as</span> <span class=\"bar-email\">o&lt;b&gt;wner@example.test</span>"));
}
