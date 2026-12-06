mod common;

use std::io::Write;
use std::process::{Command, Stdio};

use bibliamap_submissions::admin::create_admin;
use bibliamap_submissions::db::Db;
use common::{ADMIN_PASSWORD, TestApp, TestResponse};

const CSP: &str = "default-src 'none'; form-action 'self'; style-src 'self'; frame-ancestors 'none'; base-uri 'none'";

fn admin(app: &TestApp) {
   app.state.db.with(|conn| {
      create_admin(conn, "admin@example.test", "correct horse battery").unwrap();
   });
}

async fn login_from(app: &TestApp, password: &str, next: &str, ip: &str) -> TestResponse {
   app.post_form_from(
      "/api/admin/login",
      &[
         ("email", "admin@example.test"),
         ("password", password),
         ("next", next),
      ],
      ip,
   )
   .await
}

async fn get_as(app: &TestApp, uri: &str, cookie: &str) -> TestResponse {
   app.get_with(uri, &[("cookie", cookie)]).await
}

fn location(res: &TestResponse) -> &str {
   res.headers["location"].to_str().unwrap()
}

#[tokio::test]
async fn login_sets_a_strict_host_cookie() {
   let app = TestApp::new();
   admin(&app);
   let page = app.get("/api/admin/login").await;
   assert_eq!(page.status, 200);
   assert_eq!(page.headers["content-security-policy"], CSP);
   assert!(
      page
         .text()
         .contains(r#"<link rel="stylesheet" href="/api/admin/admin.css">"#)
   );
   assert!(page.text().contains(r#"lang="en""#));

   let res = app
      .post_form_with_origin(
         "/api/admin/login",
         &[
            ("email", "admin@example.test"),
            ("password", "correct horse battery"),
            ("next", "/api/admin/"),
         ],
      )
      .await;
   assert_eq!(res.status, 303);
   assert_eq!(location(&res), "/api/admin/");
   let cookie = res.headers["set-cookie"].to_str().unwrap();
   for part in [
      "__Host-bm_admin=",
      "Path=/",
      "Secure",
      "HttpOnly",
      "SameSite=Strict",
      "Max-Age=604800",
   ] {
      assert!(cookie.contains(part), "{part} missing");
   }
   let pair = cookie.split(';').next().unwrap();
   assert_eq!(pair.len(), "__Host-bm_admin=".len() + 43);
   let home = get_as(&app, "/api/admin/", pair).await;
   assert_eq!(home.status, 200);
   assert!(home.text().contains("Submissions"));
   assert_eq!(home.headers["cache-control"], "no-store");

   // A wrong email with the right password fails like a wrong password.
   let res = app
      .post_form_with_origin(
         "/api/admin/login",
         &[
            ("email", "nobody@example.test"),
            ("password", "correct horse battery"),
            ("next", "/api/admin/"),
         ],
      )
      .await;
   assert_eq!(res.status, 200);
   assert!(res.headers.get("set-cookie").is_none());
   assert!(res.text().contains("Wrong email or password."));
}

#[tokio::test]
async fn five_failures_lock_the_account_for_15_minutes() {
   let app = TestApp::new();
   admin(&app);
   for _ in 0..5 {
      let res = login_from(&app, "wrong password!!", "/api/admin/", "203.0.113.7").await;
      assert_eq!(res.status, 200);
      assert!(res.text().contains("Wrong email or password."));
   }
   let res = login_from(&app, ADMIN_PASSWORD, "/api/admin/", "203.0.113.7").await;
   assert_eq!(res.status, 429);
   assert!(res.text().contains("Too many attempts. Wait 15 minutes."));
   assert!(res.headers.get("set-cookie").is_none());
   let res = login_from(&app, ADMIN_PASSWORD, "/api/admin/", "203.0.113.8").await;
   assert_eq!(res.status, 429);
   app.clock.advance(900);
   let res = login_from(&app, ADMIN_PASSWORD, "/api/admin/", "203.0.113.8").await;
   assert_eq!(res.status, 303);
}

#[tokio::test]
async fn posts_need_origin_and_csrf() {
   let app = TestApp::new();
   let (cookie, csrf) = app.login().await;
   let base = app.state.cfg.public_base_url.clone();
   let ip = "203.0.113.20";
   let csrf_field = [("csrf", csrf.as_str())];

   let res = app
      .post_form_as("/api/admin/logout", &csrf_field, Some(&cookie), None, ip)
      .await;
   assert_eq!(res.status, 403);
   let res = app
      .post_form_as(
         "/api/admin/logout",
         &csrf_field,
         Some(&cookie),
         Some("https://evil.example"),
         ip,
      )
      .await;
   assert_eq!(res.status, 403);
   let res = app
      .post_form_as(
         "/api/admin/logout",
         &[("csrf", "0000")],
         Some(&cookie),
         Some(&base),
         ip,
      )
      .await;
   assert_eq!(res.status, 403);
   let res = app
      .post_form_as("/api/admin/logout", &[], Some(&cookie), Some(&base), ip)
      .await;
   assert_eq!(res.status, 403);
   assert_eq!(get_as(&app, "/api/admin/", &cookie).await.status, 200);

   let res = app
      .post_form_as(
         "/api/admin/logout",
         &csrf_field,
         Some(&cookie),
         Some(&base),
         ip,
      )
      .await;
   assert_eq!(res.status, 303);
   assert_eq!(location(&res), "/api/admin/login");
   assert!(
      res.headers["set-cookie"]
         .to_str()
         .unwrap()
         .contains("Max-Age=0")
   );
   assert_eq!(get_as(&app, "/api/admin/", &cookie).await.status, 303);

   // Login, forgot and reset check the Origin too.
   let res = app
      .post_form_as(
         "/api/admin/login",
         &[
            ("email", "admin@example.test"),
            ("password", ADMIN_PASSWORD),
         ],
         None,
         Some("https://evil.example"),
         ip,
      )
      .await;
   assert_eq!(res.status, 403);
   let res = app
      .post_form_as(
         "/api/admin/forgot",
         &[("email", "admin@example.test")],
         None,
         None,
         ip,
      )
      .await;
   assert_eq!(res.status, 403);
   assert!(app.mailer.sent().is_empty());
}

#[tokio::test]
async fn sessions_end_after_12_idle_hours_or_7_days() {
   let app = TestApp::new();
   let (cookie, _) = app.login().await;
   assert_eq!(get_as(&app, "/api/admin/", &cookie).await.status, 200);
   app.clock.advance(43_201);
   let res = get_as(&app, "/api/admin/", &cookie).await;
   assert_eq!(res.status, 303);
   assert!(location(&res).starts_with("/api/admin/login"));
   // The expired session is gone, not just refused.
   app.clock.advance(-43_201);
   assert_eq!(get_as(&app, "/api/admin/", &cookie).await.status, 303);
   app.clock.advance(43_201);

   let (cookie, _) = app.login().await;
   for _ in 0..15 {
      app.clock.advance(11 * 3600);
      assert_eq!(get_as(&app, "/api/admin/", &cookie).await.status, 200);
   }
   // 15 × 11 h = 594_000 s; 10_801 s more is 7 days + 1 s since login, 3 h since the last request.
   app.clock.advance(10_801);
   let res = get_as(&app, "/api/admin/", &cookie).await;
   assert_eq!(res.status, 303);
   assert!(location(&res).starts_with("/api/admin/login"));
}

fn reset_path(text: &str) -> String {
   let start = text
      .find("https://bibliamap.example.test/api/admin/reset/")
      .expect("the mail holds the link");
   let url: String = text[start..]
      .chars()
      .take_while(|c| !c.is_whitespace())
      .collect();
   url.trim_start_matches("https://bibliamap.example.test")
      .to_owned()
}

#[tokio::test]
async fn forgot_answers_the_same_and_the_link_works_once() {
   let app = TestApp::new();
   let (old_cookie, _) = app.login().await;
   assert_eq!(app.get("/api/admin/forgot").await.status, 200);

   let nobody = app
      .post_form_from(
         "/api/admin/forgot",
         &[("email", "nobody@example.test")],
         "203.0.113.30",
      )
      .await;
   let admin = app
      .post_form_from(
         "/api/admin/forgot",
         &[("email", "admin@example.test")],
         "203.0.113.30",
      )
      .await;
   assert_eq!(nobody.status, 200);
   assert_eq!(nobody.status, admin.status);
   assert_eq!(nobody.body, admin.body);
   assert!(
      admin
         .text()
         .contains("If this is the admin address, a link is on its way.")
   );
   assert_eq!(app.wait_for_mail(1).await, 1);
   let sent = app.mailer.sent();
   assert_eq!(sent.len(), 1);
   assert_eq!(sent[0].to, "admin@example.test");
   let path = reset_path(&sent[0].text);
   assert_eq!(path.len(), "/api/admin/reset/".len() + 43);

   let form = app.get(&path).await;
   assert_eq!(form.status, 200);
   assert!(form.text().contains(r#"name="password2""#));
   let res = app
      .post_form_from(
         &path,
         &[
            ("password", "a new long passphrase"),
            ("password2", "a different passphrase"),
         ],
         "203.0.113.30",
      )
      .await;
   assert_eq!(res.status, 200);
   assert!(res.text().contains("do not match"));
   let res = app
      .post_form_from(
         &path,
         &[("password", "too short"), ("password2", "too short")],
         "203.0.113.30",
      )
      .await;
   assert_eq!(res.status, 200);
   assert!(res.text().contains("at least 12 characters"));
   let res = app
      .post_form_from(
         &path,
         &[
            ("password", "a new long passphrase"),
            ("password2", "a new long passphrase"),
         ],
         "203.0.113.30",
      )
      .await;
   assert_eq!(res.status, 303);
   assert_eq!(location(&res), "/api/admin/login");

   assert_eq!(app.get(&path).await.status, 404);
   let res = app
      .post_form_from(
         &path,
         &[
            ("password", "another long passphrase"),
            ("password2", "another long passphrase"),
         ],
         "203.0.113.30",
      )
      .await;
   assert_eq!(res.status, 404);
   assert_eq!(app.count("session"), 0);
   assert_eq!(get_as(&app, "/api/admin/", &old_cookie).await.status, 303);
   assert_eq!(
      login_from(&app, ADMIN_PASSWORD, "/api/admin/", "203.0.113.31")
         .await
         .status,
      200
   );
   assert_eq!(
      login_from(&app, "a new long passphrase", "/api/admin/", "203.0.113.31")
         .await
         .status,
      303
   );

   // A link older than 30 minutes is refused.
   let res = app
      .post_form_from(
         "/api/admin/forgot",
         &[("email", "admin@example.test")],
         "203.0.113.32",
      )
      .await;
   assert_eq!(res.status, 200);
   assert_eq!(app.wait_for_mail(2).await, 2);
   let sent = app.mailer.sent();
   assert_eq!(sent.len(), 2);
   let late = reset_path(&sent[1].text);
   app.clock.advance(1_801);
   assert_eq!(app.get(&late).await.status, 404);
   let res = app
      .post_form_from(
         &late,
         &[
            ("password", "another long passphrase"),
            ("password2", "another long passphrase"),
         ],
         "203.0.113.32",
      )
      .await;
   assert_eq!(res.status, 404);
}

#[tokio::test]
async fn forgot_is_rate_limited_per_address() {
   let app = TestApp::new();
   admin(&app);
   for _ in 0..3 {
      let res = app
         .post_form_from(
            "/api/admin/forgot",
            &[("email", "nobody@example.test")],
            "203.0.113.40",
         )
         .await;
      assert_eq!(res.status, 200);
   }
   let res = app
      .post_form_from(
         "/api/admin/forgot",
         &[("email", "admin@example.test")],
         "203.0.113.40",
      )
      .await;
   assert_eq!(res.status, 429);
   assert!(app.mailer.sent().is_empty());
}

#[tokio::test]
async fn a_cross_site_open_gets_one_same_site_hop() {
   let app = TestApp::new();
   let res = app
      .get_with(
         "/api/admin/submissions/1",
         &[("sec-fetch-site", "cross-site")],
      )
      .await;
   assert_eq!(res.status, 200);
   assert!(
      res.text()
         .contains(r#"content="0;url=/api/admin/submissions/1?hop=1""#)
   );
   assert!(
      res.text()
         .contains(r#"href="/api/admin/submissions/1?hop=1""#)
   );
   assert_eq!(res.headers["content-security-policy"], CSP);
   let res = app
      .get_with(
         "/api/admin/submissions/1?hop=1",
         &[("sec-fetch-site", "same-origin")],
      )
      .await;
   assert_eq!(res.status, 303);
   assert_eq!(
      res.headers["location"],
      "/api/admin/login?next=%2Fapi%2Fadmin%2Fsubmissions%2F1"
   );
   // A second cross-site open that already hopped goes to the login form, never loops.
   let res = app
      .get_with(
         "/api/admin/submissions/1?hop=1",
         &[("sec-fetch-site", "cross-site")],
      )
      .await;
   assert_eq!(res.status, 303);
   let res = app.get("/api/admin/submissions/1").await;
   assert_eq!(res.status, 303);

   // A POST without a session is refused, even where no route exists yet.
   let res = app
      .post_form_with_origin("/api/admin/submissions/1/move", &[("to", "accepted")])
      .await;
   assert_eq!(res.status, 403);

   // The open pages and the stylesheet stay reachable without a session.
   assert_eq!(app.get("/api/admin/login").await.status, 200);
   assert_eq!(app.get("/api/admin/forgot").await.status, 200);
   let css = app.get("/api/admin/admin.css").await;
   assert_eq!(css.status, 200);
   assert_eq!(css.headers["content-type"], "text/css; charset=utf-8");

   // With a session, the same-site open lands on the page (404 here: Task 10 adds the route).
   let (cookie, _) = app.login().await;
   let res = get_as(&app, "/api/admin/submissions/1", &cookie).await;
   assert_eq!(res.status, 404);
}

#[tokio::test]
async fn next_never_leaves_the_admin_area() {
   let app = TestApp::new();
   admin(&app);
   for next in [
      "https://evil.example/",
      "//evil.example",
      "/\\evil.example",
      "/api/admin/\\\\evil.example",
      "/api/admin//evil.example",
      "/api/admin/../../evil",
      "",
   ] {
      let res = login_from(&app, ADMIN_PASSWORD, next, "203.0.113.50").await;
      assert_eq!(res.status, 303, "{next}");
      assert_eq!(location(&res), "/api/admin/", "{next}");
   }
   let res = login_from(
      &app,
      ADMIN_PASSWORD,
      "/api/admin/submissions/1",
      "203.0.113.50",
   )
   .await;
   assert_eq!(location(&res), "/api/admin/submissions/1");

   let page = app
      .get("/api/admin/login?next=%22%3E%3Cscript%3Ex%3C%2Fscript%3E")
      .await;
   assert_eq!(page.status, 200);
   assert!(!page.text().contains("<script>"));
}

#[test]
fn admin_create_reads_the_password_from_stdin() {
   let dir = tempfile::tempdir().unwrap();
   let db_path = dir.path().join("submissions.db");
   let run = |stdin: &str| {
      let mut child = Command::new(env!("CARGO_BIN_EXE_bibliamap-submissions"))
         .args(["admin", "create", "--email", "admin@example.test"])
         .env_clear()
         .env("DATABASE_PATH", &db_path)
         .stdin(Stdio::piped())
         .stdout(Stdio::piped())
         .stderr(Stdio::piped())
         .spawn()
         .unwrap();
      child
         .stdin
         .take()
         .unwrap()
         .write_all(stdin.as_bytes())
         .unwrap();
      child.wait_with_output().unwrap()
   };

   let out = run("short\n");
   assert_eq!(out.status.code(), Some(1));
   assert!(String::from_utf8_lossy(&out.stderr).contains("at least 12 characters"));

   let out = run("correct horse battery\n");
   assert_eq!(
      out.status.code(),
      Some(0),
      "{}",
      String::from_utf8_lossy(&out.stderr)
   );
   let db = Db::open(&db_path).unwrap();
   let (email, hash): (String, String) = db.with(|c| {
      c.query_row("SELECT email, password_hash FROM admin", [], |r| {
         Ok((r.get(0)?, r.get(1)?))
      })
      .unwrap()
   });
   assert_eq!(email, "admin@example.test");
   assert!(hash.starts_with("$argon2id$v=19$m=19456,t=2,p=1$"));
   assert!(!hash.contains("correct horse battery"));
}

#[tokio::test]
async fn admin_pages_let_forms_send_their_origin() {
   let app = TestApp::new();
   // `no-referrer` makes browsers send `Origin: null` on form POSTs, which `check_post` refuses;
   // `same-origin` sends the real origin to us and still no Referer (with a reset token) elsewhere.
   let page = app.get("/api/admin/login").await;
   assert_eq!(page.headers["referrer-policy"], "same-origin");
   assert_eq!(page.headers["x-content-type-options"], "nosniff");
   let gated = app.get("/api/admin/submissions/1").await;
   assert_eq!(gated.status, 303);
   assert_eq!(gated.headers["referrer-policy"], "same-origin");
   assert_eq!(gated.headers["content-security-policy"], CSP);
   // The public API keeps `no-referrer`.
   let receipt = app.get("/api/receipt/unknown-token").await;
   assert_eq!(receipt.headers["referrer-policy"], "no-referrer");
}

#[tokio::test]
async fn rejections_in_the_admin_area_carry_the_headers() {
   let app = TestApp::new();
   let base = app.state.cfg.public_base_url.clone();
   // A body axum's `Form` refuses before the handler runs.
   let res = app
      .send_raw(
         axum::http::Request::builder()
            .method("POST")
            .uri("/api/admin/login")
            .header("content-type", "application/json")
            .header("origin", base.as_str())
            .body(axum::body::Body::from("{}"))
            .unwrap(),
      )
      .await;
   assert_eq!(res.status, 415);
   assert_eq!(res.headers["content-security-policy"], CSP);
   assert_eq!(res.headers["referrer-policy"], "same-origin");
   assert_eq!(res.headers["x-content-type-options"], "nosniff");
}

#[tokio::test]
async fn the_gate_checks_the_origin_of_every_post() {
   let app = TestApp::new();
   let (cookie, csrf) = app.login().await;
   let base = app.state.cfg.public_base_url.clone();
   let ip = "203.0.113.70";
   let fields = [("csrf", csrf.as_str())];
   // A path with no handler yet: only the gate stands between the request and the fallback.
   let res = app
      .post_form_as("/api/admin/no-such-page", &fields, Some(&cookie), None, ip)
      .await;
   assert_eq!(res.status, 403);
   let res = app
      .post_form_as(
         "/api/admin/no-such-page",
         &fields,
         Some(&cookie),
         Some("https://evil.example"),
         ip,
      )
      .await;
   assert_eq!(res.status, 403);
   let res = app
      .post_form_as(
         "/api/admin/no-such-page",
         &fields,
         Some(&cookie),
         Some(&base),
         ip,
      )
      .await;
   assert_eq!(res.status, 404);
}

#[tokio::test]
async fn the_reset_mail_leaves_after_the_answer() {
   let app = TestApp::new();
   admin(&app);
   let res = app
      .post_form_from(
         "/api/admin/forgot",
         &[("email", "admin@example.test")],
         "203.0.113.80",
      )
      .await;
   assert_eq!(res.status, 200);
   // Nothing of the matching branch ran before the answer, so its timing cannot tell.
   assert_eq!(app.count("reset_token"), 0);
   assert!(app.mailer.sent().is_empty());
   assert_eq!(app.wait_for_mail(1).await, 1);
   assert_eq!(app.count("reset_token"), 1);
}

#[tokio::test]
async fn reset_mail_is_capped_per_account_across_addresses() {
   let app = TestApp::new();
   admin(&app);
   let mut bodies = Vec::new();
   for ip in [
      "203.0.113.90",
      "203.0.113.91",
      "203.0.113.92",
      "203.0.113.93",
   ] {
      let res = app
         .post_form_from("/api/admin/forgot", &[("email", "admin@example.test")], ip)
         .await;
      assert_eq!(res.status, 200);
      bodies.push(res.body);
      // Let each send finish, so the count below is not a race.
      app.wait_for_mail(bodies.len().min(3)).await;
   }
   assert!(bodies.windows(2).all(|w| w[0] == w[1]));
   // Three mails an hour for the account, whatever the address; the fourth answer is the same page.
   assert_eq!(app.wait_for_mail(4).await, 3);
   app.clock.advance(3600);
   let res = app
      .post_form_from(
         "/api/admin/forgot",
         &[("email", "admin@example.test")],
         "203.0.113.94",
      )
      .await;
   assert_eq!(res.status, 200);
   assert_eq!(app.wait_for_mail(4).await, 4);
}

#[tokio::test]
async fn a_reset_lifts_the_login_lock() {
   let app = TestApp::new();
   admin(&app);
   for _ in 0..5 {
      login_from(&app, "wrong password!!", "/api/admin/", "203.0.113.60").await;
   }
   assert_eq!(
      login_from(&app, ADMIN_PASSWORD, "/api/admin/", "203.0.113.61")
         .await
         .status,
      429
   );
   app.post_form_from(
      "/api/admin/forgot",
      &[("email", "admin@example.test")],
      "203.0.113.60",
   )
   .await;
   assert_eq!(app.wait_for_mail(1).await, 1);
   let path = reset_path(&app.mailer.sent()[0].text);
   let res = app
      .post_form_from(
         &path,
         &[
            ("password", "a new long passphrase"),
            ("password2", "a new long passphrase"),
         ],
         "203.0.113.60",
      )
      .await;
   assert_eq!(res.status, 303);
   // Both the account counter and the resetting address's counter are cleared.
   for ip in ["203.0.113.60", "203.0.113.61"] {
      let res = login_from(&app, "a new long passphrase", "/api/admin/", ip).await;
      assert_eq!(res.status, 303, "{ip}");
   }
}

#[tokio::test]
async fn the_bare_admin_path_redirects_to_the_slash() {
   let app = TestApp::new();
   let res = app.get("/api/admin").await;
   assert_eq!(res.status, 308);
   assert_eq!(location(&res), "/api/admin/");
   let res = app.get("/api/admin?state=accepted").await;
   assert_eq!(res.status, 308);
   assert_eq!(location(&res), "/api/admin/?state=accepted");
}

#[tokio::test]
async fn the_origin_check_compares_canonical_origins() {
   let env = |k: &str| -> Option<String> {
      match k {
         "PUBLIC_BASE_URL" => Some("https://Bibliamap.Example.test:443/".into()),
         "RESEND_API_KEY" | "MAIL_FROM" | "MAIL_TO" | "ADMIN_EMAIL" | "CONTROLLER_NAME"
         | "PRIVACY_CONTACT" => Some("x@example.test".into()),
         "CHALLENGE_SECRET" | "SESSION_SECRET" => Some("s".repeat(40)),
         _ => None,
      }
   };
   let cfg = bibliamap_submissions::config::Config::from_lookup(env).unwrap();
   assert_eq!(cfg.public_origin, "https://bibliamap.example.test");
   let app = TestApp::with_config(cfg);
   admin(&app);
   let form = [
      ("email", "admin@example.test"),
      ("password", "correct horse battery"),
   ];
   // What a browser sends: the default port left out.
   for origin in [
      "https://bibliamap.example.test",
      "https://bibliamap.example.test:443",
   ] {
      let res = app
         .post_form_as("/api/admin/login", &form, None, Some(origin), "203.0.113.5")
         .await;
      assert_eq!(res.status, 303, "{origin}");
   }
   for origin in [
      "https://bibliamap.example.test:8443",
      "http://bibliamap.example.test",
      "https://evil.test",
   ] {
      let res = app
         .post_form_as("/api/admin/login", &form, None, Some(origin), "203.0.113.5")
         .await;
      assert_eq!(res.status, 403, "{origin}");
   }
}
