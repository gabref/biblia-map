mod common;

use axum::body::Body;
use axum::http::{Request, header};
use bibliamap_submissions::clock::Clock;
use bibliamap_submissions::crypto::sha256_hex;
use bibliamap_submissions::mail::outbox::deliver_due;
use common::{TestApp, solve, valid_form};
use rusqlite::types::ValueRef;
use serde_json::{Value, json};
use tower::ServiceExt;

fn column_of(app: &TestApp, column: &str, reference: &str) -> String {
   app.state.db.with(|c| {
      c.query_row(
         &format!("SELECT {column} FROM submission WHERE reference = ?1"),
         [reference],
         |r| r.get(0),
      )
      .unwrap()
   })
}

fn reference_of(res: &common::TestResponse) -> String {
   res.json()["reference"].as_str().unwrap().to_owned()
}

#[tokio::test]
async fn a_valid_submission_is_stored_and_the_owner_notified() {
   let app = TestApp::new();
   let res = app.submit(valid_form()).await;
   assert_eq!(res.status, 202);
   assert_eq!(res.json()["reference"], "RS-2026-0001");
   assert_eq!(res.json()["token"].as_str().unwrap().len(), 43);
   deliver_due(&app.state).await;
   let sent = app.mailer.sent();
   assert_eq!(sent.len(), 1);
   assert_eq!(sent[0].to, "owner@example.test");
   assert_eq!(sent[0].subject, "New research: Abraham (RS-2026-0001)");
}

#[tokio::test]
async fn the_owner_notice_has_the_whole_submission_and_the_private_link() {
   let app = TestApp::new();
   let mut form = valid_form();
   form["existingEntry"] = json!("https://bibliamap.example.test/timeline?entry=abraham");
   form["sources"] = json!([
      {"basis": "scripture", "citation": "Genesis 11:26", "link": null},
      {"basis": "publication", "citation": "Insight, vol. 1", "link": "https://www.example.org/insight"}
   ]);
   let res = app.submit(form.clone()).await;
   assert_eq!(res.status, 202, "{}", res.text());
   let token = res.json()["token"].as_str().unwrap().to_owned();
   deliver_due(&app.state).await;
   let mail = &app.mailer.sent()[0];
   let html = mail.html.as_deref().expect("an HTML part");
   let link = format!("https://bibliamap.example.test/research/status/{token}");
   for part in [mail.text.as_str(), html] {
      for needle in [
         "RS-2026-0001",
         "Person",
         "Abraham",
         "timeline?entry=abraham",
         form["claim"].as_str().unwrap(),
         "Genesis 11:26",
         "Insight, vol. 1",
         "www.example.org",
         "Counting back from the exodus.",
         "Anna",
         "anna@example.test",
         "English",
         "Not flagged",
         "Contributor’s private link",
         &link,
      ] {
         assert!(part.contains(needle), "{needle} missing in\n{part}");
      }
   }
   assert!(!mail.text.contains("unavailable") && !html.contains("unavailable"));
   assert!(!mail.text.contains('\u{1}') && !html.contains('\u{1}'));
   // the outbox row holds a placeholder, never the link
   let leaked: i64 = app.state.db.with(|c| {
      c.query_row(
         "SELECT count(*) FROM email_outbox WHERE text LIKE ?1 OR html LIKE ?1",
         [format!("%{token}%")],
         |r| r.get(0),
      )
      .unwrap()
   });
   assert_eq!(leaked, 0);
}

#[tokio::test]
async fn the_honeypot_answers_like_success_and_emails_nobody() {
   let app = TestApp::new();
   let mut form = valid_form();
   form["website"] = json!("x");
   let res = app.submit(form).await;
   assert_eq!(res.status, 202);
   let reference = reference_of(&res);
   assert_eq!(column_of(&app, "state", &reference), "spam");
   assert!(column_of(&app, "spam_reasons", &reference).contains("honeypot"));
   assert_eq!(app.count("email_outbox"), 0);
}

#[tokio::test]
async fn filling_under_5_seconds_is_spam() {
   let app = TestApp::new();
   let challenge = app.challenge_from("203.0.113.9").await;
   app.clock.advance(4);
   let res = app
      .submit_with_from(&solve(&challenge), valid_form(), "203.0.113.9")
      .await;
   assert_eq!(res.status, 202);
   let reference = reference_of(&res);
   assert_eq!(column_of(&app, "state", &reference), "spam");
   assert!(column_of(&app, "spam_reasons", &reference).contains("too fast"));
   assert_eq!(app.count("email_outbox"), 0);
}

#[tokio::test]
async fn an_old_challenge_asks_for_a_reload() {
   let app = TestApp::new();
   let challenge = app.challenge_from("203.0.113.9").await;
   app.clock.advance(7_201);
   let res = app
      .submit_with_from(&solve(&challenge), valid_form(), "203.0.113.9")
      .await;
   assert_eq!(res.status, 422);
   assert_eq!(
      res.json()["errors"][0],
      json!({"field": "pow", "code": "reload"})
   );
   assert_eq!(app.count("submission"), 0);
}

#[tokio::test]
async fn a_challenge_is_used_once() {
   let app = TestApp::new();
   let challenge = app.challenge_from("203.0.113.9").await;
   app.clock.advance(10);
   let solution = solve(&challenge);
   let first = app.submit_with(&solution, valid_form()).await;
   let second = app.submit_with(&solution, valid_form()).await;
   assert_eq!(first.status, 202);
   assert_eq!(second.status, 422);
   assert_eq!(second.json()["errors"][0]["code"], "reload");
   assert_eq!(app.count("submission"), 1);
}

#[tokio::test]
async fn a_wrong_solution_is_a_pow_error() {
   let app = TestApp::new();
   let challenge = app.challenge_from("203.0.113.9").await;
   app.clock.advance(10);
   let mut solution = solve(&challenge);
   solution["number"] = json!(solution["number"].as_u64().unwrap() + 1);
   let res = app.submit_with(&solution, valid_form()).await;
   assert_eq!(res.status, 422);
   assert_eq!(
      res.json()["errors"][0],
      json!({"field": "pow", "code": "pow"})
   );
}

#[tokio::test]
async fn field_errors_and_bad_pow_do_not_spend_the_submit_quota() {
   let app = TestApp::new();
   let ip = "203.0.113.7";
   let challenge = app.challenge_from(ip).await;
   app.clock.advance(10);
   let solution = solve(&challenge);
   let mut bad_form = valid_form();
   bad_form["title"] = json!("See HTTPS://example.test");
   let mut bad_pow = solution.clone();
   bad_pow["number"] = json!(solution["number"].as_u64().unwrap() + 1);
   for _ in 0..4 {
      for (form, pow, code) in [
         (bad_form.clone(), &solution, "no_links"),
         (valid_form(), &bad_pow, "pow"),
      ] {
         let res = app.submit_with_from(pow, form, ip).await;
         assert_eq!(res.status, 422);
         assert_eq!(res.json()["errors"][0]["code"], code);
      }
   }
   assert_eq!(
      app.submit_with_from(&solution, valid_form(), ip)
         .await
         .status,
      202
   );
   for _ in 0..2 {
      assert_eq!(app.submit_from(valid_form(), ip).await.status, 202);
   }
   assert_eq!(
      app.submit_with_from(&bad_pow, bad_form, ip).await.status,
      429
   );
   assert_eq!(app.count("submission"), 3);
}

#[tokio::test]
async fn the_fourth_submission_in_an_hour_waits() {
   let app = TestApp::new();
   let ip = "203.0.113.7";
   let first_at = app.clock.now() + 10; // the first hit lands after the 10 s fill time
   for _ in 0..3 {
      assert_eq!(app.submit_from(valid_form(), ip).await.status, 202);
   }
   let challenge = app.challenge_from(ip).await;
   app.clock.advance(10);
   let res = app
      .submit_with_from(&solve(&challenge), valid_form(), ip)
      .await;
   assert_eq!(res.status, 429);
   let elapsed = app.clock.now() - first_at;
   assert_eq!(
      res.headers.get("retry-after").unwrap().to_str().unwrap(),
      (3600 - elapsed).to_string()
   );
   assert_eq!(
      res.json()["errors"][0],
      json!({"field": "", "code": "rate_limited"})
   );
   assert_eq!(
      app.submit_from(valid_form(), "203.0.113.8").await.status,
      202
   );
}

#[tokio::test]
async fn fixture_rows_stay_normal() {
   let app = TestApp::new();
   for _ in 0..4 {
      let res = app.submit(valid_form()).await;
      assert_eq!(res.status, 202);
      assert_eq!(column_of(&app, "state", &reference_of(&res)), "received");
   }
}

#[tokio::test]
async fn field_errors_come_back_together() {
   let app = TestApp::new();
   let mut form = valid_form();
   form["title"] = json!("a".repeat(121));
   form["privacy"] = json!(false);
   let res = app.submit(form).await;
   assert_eq!(res.status, 422);
   let errors = res.json()["errors"].clone();
   let errors = errors.as_array().unwrap();
   assert!(errors.contains(&json!({"field": "title", "code": "too_long", "max": 120})));
   assert!(errors.contains(&json!({"field": "privacy", "code": "must_accept"})));
   assert_eq!(app.count("submission"), 0);
}

#[tokio::test]
async fn a_body_that_does_not_parse_is_invalid() {
   let app = TestApp::new();
   let res = app.post_json("/api/submissions", &json!({"kind": 3})).await;
   assert_eq!(res.status, 422);
   assert_eq!(
      res.json()["errors"][0],
      json!({"field": "", "code": "invalid"})
   );
}

#[tokio::test]
async fn a_duplicate_body_is_spam() {
   let app = TestApp::new();
   let form = valid_form();
   assert_eq!(app.submit(form.clone()).await.status, 202);
   let res = app.submit(form).await;
   assert_eq!(res.status, 202);
   let reference = reference_of(&res);
   assert_eq!(column_of(&app, "state", &reference), "spam");
   assert!(column_of(&app, "spam_reasons", &reference).contains("duplicate body"));
}

#[tokio::test]
async fn a_full_form_in_hebrew_fits_the_body_limit() {
   let app = TestApp::new();
   let heb = |n: usize| "א".repeat(n);
   let link = format!("https://wol.jw.org/{}", "a".repeat(500 - 19));
   let sources: Vec<Value> = (0..8)
      .map(|_| json!({"basis": "publication", "citation": heb(200), "link": link}))
      .collect();
   let domain = format!(
      "{}.{}.{}.com",
      "a".repeat(60),
      "b".repeat(60),
      "c".repeat(63)
   );
   let email = format!("{}@{}", "x".repeat(64), &domain[..254 - 65]);
   assert_eq!(email.len(), 254);
   let mut body = valid_form();
   body["title"] = json!(heb(120));
   body["claim"] = json!(heb(600));
   body["existingEntry"] = json!(format!("https://wol.jw.org/{}", "e".repeat(300 - 19)));
   body["sources"] = json!(sources);
   body["reasoning"] = json!(heb(10_000));
   body["name"] = json!(heb(80));
   body["email"] = json!(email);
   assert!(serde_json::to_vec(&body).unwrap().len() < 32 * 1024);
   let res = app.submit(body).await;
   assert_eq!(res.status, 202, "{}", res.text());
}

#[tokio::test]
async fn bodies_over_32_kib_are_refused() {
   let app = TestApp::new();
   let mut bytes = br#"{"x":""#.to_vec();
   bytes.resize(32 * 1024 + 1, b'a');
   let res = app.post_raw("/api/submissions", bytes.clone()).await;
   assert_eq!(res.status, 413);
   let req = Request::builder()
      .method("POST")
      .uri("/api/submissions")
      .header(header::CONTENT_TYPE, "application/json")
      .header(header::CONTENT_LENGTH, bytes.len())
      .body(Body::from(bytes))
      .unwrap();
   let res = app.router.clone().oneshot(req).await.unwrap();
   assert_eq!(res.status().as_u16(), 413);
}

#[tokio::test]
async fn ip_is_stored_only_as_a_daily_keyed_hash() {
   let app = TestApp::new();
   let res = app.submit_from(valid_form(), "203.0.113.7").await;
   assert_eq!(res.status, 202);
   let reference = reference_of(&res);
   let hash = column_of(&app, "ip_hash", &reference);
   assert_eq!(hash.len(), 64);
   assert!(hash.bytes().all(|b| b.is_ascii_hexdigit()));
   assert_ne!(hash, sha256_hex(b"203.0.113.7"));
   let cells: Vec<String> = app.state.db.with(|c| {
      let mut stmt = c.prepare("SELECT * FROM submission").unwrap();
      let n = stmt.column_count();
      stmt
         .query_map([], |row| {
            Ok((0..n)
               .map(|i| match row.get_ref(i).unwrap() {
                  ValueRef::Text(t) => String::from_utf8_lossy(t).into_owned(),
                  other => format!("{other:?}"),
               })
               .collect::<Vec<_>>())
         })
         .unwrap()
         .flat_map(|r| r.unwrap())
         .collect()
   });
   assert!(!cells.is_empty());
   assert!(cells.iter().all(|cell| !cell.contains("203.0.113.7")));
}

#[tokio::test]
async fn the_challenge_is_rate_limited() {
   let app = TestApp::new();
   for _ in 0..30 {
      app.challenge_from("203.0.113.5").await;
   }
   let res = app
      .get_with(
         "/api/submissions/challenge",
         &[("x-forwarded-for", "203.0.113.5")],
      )
      .await;
   assert_eq!(res.status, 429);
}

#[tokio::test]
async fn the_owner_notice_links_to_the_admin_api() {
   let app = TestApp::new();
   let res = app.submit(valid_form()).await;
   assert_eq!(res.status, 202);
   let id: i64 = app.state.db.with(|c| {
      c.query_row("SELECT id FROM submission", [], |r| r.get(0))
         .unwrap()
   });
   deliver_due(&app.state).await;
   let sent = app.mailer.sent();
   assert!(
      sent[0].text.contains(&format!(
         "https://bibliamap.example.test/api/admin/submissions/{id}"
      )),
      "{}",
      sent[0].text
   );
}

#[tokio::test]
async fn a_failed_enqueue_leaves_no_submission() {
   let app = TestApp::new();
   app.state.db.with(|c| {
      c.execute_batch(
         "CREATE TRIGGER no_outbox BEFORE INSERT ON email_outbox BEGIN SELECT RAISE(ABORT, 'full'); END;",
      )
      .unwrap()
   });
   let res = app.submit(valid_form()).await;
   assert_eq!(res.status, 500);
   assert_eq!(res.json()["errors"][0]["code"], "server");
   assert_eq!(app.count("submission"), 0);
   assert_eq!(app.count("event"), 0);
   assert_eq!(app.count("credit"), 0);
}

#[tokio::test]
async fn exactly_5_seconds_is_not_too_fast() {
   let app = TestApp::new();
   let challenge = app.challenge_from("203.0.113.9").await;
   app.clock.advance(5);
   let res = app
      .submit_with_from(&solve(&challenge), valid_form(), "203.0.113.9")
      .await;
   assert_eq!(res.status, 202);
   assert_eq!(column_of(&app, "state", &reference_of(&res)), "received");
}

#[tokio::test]
async fn a_challenge_exactly_7200_seconds_old_is_accepted() {
   let app = TestApp::new();
   let challenge = app.challenge_from("203.0.113.9").await;
   app.clock.advance(7_200);
   let res = app
      .submit_with_from(&solve(&challenge), valid_form(), "203.0.113.9")
      .await;
   assert_eq!(res.status, 202);
}

#[test]
fn frontend_versions_match_the_service() {
   let path = concat!(
      env!("CARGO_MANIFEST_DIR"),
      "/../../frontend/src/submissions/versions.ts"
   );
   let text = std::fs::read_to_string(path).unwrap();
   use bibliamap_submissions::validate::{LICENCE_VERSION, NOTICE_VERSION};
   assert!(
      text.contains(&format!("NOTICE_VERSION = '{NOTICE_VERSION}';")),
      "{text}"
   );
   assert!(
      text.contains(&format!("LICENCE_VERSION = '{LICENCE_VERSION}';")),
      "{text}"
   );
}

#[tokio::test]
async fn the_challenge_is_never_cached() {
   let app = TestApp::new();
   let res = app.get("/api/submissions/challenge").await;
   assert_eq!(res.status, 200);
   assert_eq!(
      res.headers
         .get("cache-control")
         .and_then(|v| v.to_str().ok()),
      Some("no-store")
   );
}

#[tokio::test]
async fn the_owner_notice_uses_the_trusted_list_of_the_moment_it_is_sent() {
   let app = TestApp::new();
   let mut form = valid_form();
   form["sources"] = json!([
      {"basis": "historical", "citation": "Chronicle", "link": "https://www.livius.org/abc"}
   ]);
   let res = app.submit(form).await;
   assert_eq!(res.status, 202, "{}", res.text());
   // queued: a stand-in only
   let queued: String = app.state.db.with(|c| {
      c.query_row("SELECT text FROM email_outbox", [], |r| r.get(0))
         .unwrap()
   });
   assert!(!queued.contains("livius"));
   // the owner trusts the site before the mail goes out
   app.state.db.with(|c| {
      let trust =
         bibliamap_submissions::trust::Trust::load(c, &app.state.cfg.public_base_url).unwrap();
      bibliamap_submissions::trust::add_site(c, &trust, "livius.org", 1).unwrap();
   });
   deliver_due(&app.state).await;
   let mail = &app.mailer.sent()[0];
   let html = mail.html.as_deref().unwrap();
   assert!(html.contains("href=\"https://www.livius.org/abc\""));
   assert!(
      mail
         .text
         .contains("No links to sites outside the trusted list")
   );
   // the row now keeps the rendered notice, with the placeholder only
   let (text, kept): (String, String) = app.state.db.with(|c| {
      c.query_row("SELECT text, html FROM email_outbox", [], |r| {
         Ok((r.get(0)?, r.get(1)?))
      })
      .unwrap()
   });
   assert!(text.contains("livius") && kept.contains("livius"));
   assert!(!text.contains("/research/status/") && !kept.contains("/research/status/"));
}

#[tokio::test]
async fn an_outside_link_in_the_owner_notice_is_text_with_two_checks() {
   let app = TestApp::new();
   let mut form = valid_form();
   form["sources"] = json!([
      {"basis": "historical", "citation": "Chronicle", "link": "https://www.livius.org/a?b=1&c=2"}
   ]);
   assert_eq!(app.submit(form).await.status, 202);
   deliver_due(&app.state).await;
   let mail = &app.mailer.sent()[0];
   let html = mail.html.as_deref().unwrap();
   assert!(!html.contains("href=\"https://www.livius.org"));
   assert!(html.contains("href=\"https://transparencyreport.google.com/safe-browsing/search?url=https%3A%2F%2Fwww.livius.org%2Fa%3Fb%3D1%26c%3D2\""));
   assert!(html.contains("href=\"https://www.virustotal.com/gui/search/https%3A%2F%2Fwww.livius.org%2Fa%3Fb%3D1%26c%3D2\""));
   assert!(
      mail
         .text
         .contains("1 link to 1 site outside the trusted list (jw.org, Wikipedia)")
   );
   assert!(mail.text.contains("[Unknown site, not linked]"));
}

#[tokio::test]
async fn many_outside_links_are_not_spam() {
   let app = TestApp::new();
   let mut form = valid_form();
   let sources: Vec<_> = (0..8)
      .map(|i| json!({"basis": "historical", "citation": format!("c{i}"), "link": format!("https://site{i}.example/x")}))
      .collect();
   form["sources"] = json!(sources);
   let res = app.submit(form).await;
   assert_eq!(res.status, 202, "{}", res.text());
   let reference = reference_of(&res);
   assert_eq!(column_of(&app, "state", &reference), "received");
   deliver_due(&app.state).await;
   let mail = &app.mailer.sent()[0];
   assert!(
      mail
         .text
         .contains("8 links to 8 sites outside the trusted list")
   );
   assert!(
      mail
         .html
         .as_deref()
         .unwrap()
         .contains(">More than 5 outside sites</span>")
   );
}

fn outbox_row(
   app: &TestApp,
) -> (
   String,
   Option<String>,
   Option<i64>,
   Option<i64>,
   Option<String>,
) {
   app.state.db.with(|c| {
      c.query_row(
         "SELECT text, html, sent_at, failed_at, last_error FROM email_outbox",
         [],
         |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)),
      )
      .unwrap()
   })
}

#[tokio::test]
async fn the_marker_guard_checks_the_rendered_notice_not_the_stand_in() {
   let app = TestApp::new();
   let res = app.submit(valid_form()).await;
   assert_eq!(res.status, 202);
   let token = res.json()["token"].as_str().unwrap().to_owned();
   // queued: the stand-in, itself a U+0001 marker
   let (queued, ..) = outbox_row(&app);
   assert_eq!(queued, bibliamap_submissions::mail::notices::OWNER_NOTICE);
   let d = deliver_due(&app.state).await;
   assert_eq!(d.sent, 1);
   // sent after the render and the link: no marker, and the row is not failed
   let mail = &app.mailer.sent()[0];
   let html = mail.html.as_deref().unwrap();
   assert!(
      !mail.subject.contains('\u{1}') && !mail.text.contains('\u{1}') && !html.contains('\u{1}')
   );
   assert!(mail.text.contains(&format!("/research/status/{token}")));
   let (_, _, sent_at, failed_at, last_error) = outbox_row(&app);
   assert!(sent_at.is_some());
   assert_eq!((failed_at, last_error), (None, None));
}

#[tokio::test]
async fn a_retried_owner_notice_sends_the_first_rendering() {
   let app = TestApp::new();
   let mut form = valid_form();
   form["sources"] = json!([
      {"basis": "historical", "citation": "Chronicle", "link": "https://www.livius.org/abc"}
   ]);
   let res = app.submit(form).await;
   assert_eq!(res.status, 202);
   let token = res.json()["token"].as_str().unwrap().to_owned();
   app.mailer
      .fail_next(bibliamap_submissions::mail::MailError::Retry(
         "HTTP 503".into(),
      ));
   let d = deliver_due(&app.state).await;
   assert_eq!((d.sent, d.retried), (0, 1));
   assert!(app.mailer.sent().is_empty());
   // the first pass rendered the notice into the row, with the placeholder only
   let (first_text, first_html, sent_at, failed_at, _) = outbox_row(&app);
   assert_eq!((sent_at, failed_at), (None, None));
   assert!(first_text.contains("livius") && !first_text.contains("/research/status/"));
   assert!(first_text.contains(bibliamap_submissions::mail::outbox::RECEIPT_LINK));

   // The owner trusts the site before the retry: the retry still sends the first rendering, under
   // the same idempotency key, and the link is filled in again.
   app.state.db.with(|c| {
      let trust =
         bibliamap_submissions::trust::Trust::load(c, &app.state.cfg.public_base_url).unwrap();
      bibliamap_submissions::trust::add_site(c, &trust, "livius.org", 1).unwrap();
   });
   app.clock.advance(60);
   let d = deliver_due(&app.state).await;
   assert_eq!(d.sent, 1);
   let sent = app.mailer.sent();
   assert_eq!(sent.len(), 1);
   let mail = &sent[0];
   let html = mail.html.as_deref().unwrap();
   assert!(
      !html.contains("href=\"https://www.livius.org"),
      "rendered again"
   );
   assert!(mail.text.contains("[Unknown site, not linked]"));
   let link = format!("https://bibliamap.example.test/research/status/{token}");
   // the same body as the stored rendering, with the link variant kept and filled in
   let with_link = |stored: &str| {
      let on = bibliamap_submissions::mail::outbox::LINK_ON;
      let off = bibliamap_submissions::mail::outbox::LINK_OFF;
      let end = bibliamap_submissions::mail::outbox::LINK_END;
      let (head, rest) = stored.split_once(on).unwrap();
      let (kept, rest) = rest.split_once(off).unwrap();
      let (_, tail) = rest.split_once(end).unwrap();
      format!("{head}{kept}{tail}")
         .replace(bibliamap_submissions::mail::outbox::RECEIPT_LINK, &link)
   };
   assert_eq!(mail.text, with_link(&first_text));
   assert!(!mail.text.contains("unavailable"));
   assert!(!mail.text.contains('\u{1}') && !html.contains('\u{1}'));
   let (text, kept, sent_at, ..) = outbox_row(&app);
   assert!(sent_at.is_some());
   assert_eq!((text, kept), (first_text, first_html));
}
