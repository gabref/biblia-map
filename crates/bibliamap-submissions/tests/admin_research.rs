mod common;

use axum::{body::Body, http::Request};
use common::{TestApp, TestResponse};
use serde_json::{Value, json};

const PAGE: &str = "/api/admin/research";
const MARKS: &str = "/api/admin/research/marks";

async fn post(
   app: &TestApp,
   uri: &str,
   cookie: Option<&str>,
   csrf: Option<&str>,
   body: Value,
) -> TestResponse {
   let mut req = Request::post(uri)
      .header("content-type", "application/json")
      .header("origin", &app.state.cfg.public_base_url);
   if let Some(cookie) = cookie {
      req = req.header("cookie", cookie);
   }
   if let Some(csrf) = csrf {
      req = req.header("x-csrf", csrf);
   }
   app.send_raw(req.body(Body::from(body.to_string())).unwrap())
      .await
}

async fn get(app: &TestApp, uri: &str, cookie: &str) -> TestResponse {
   app.get_with(uri, &[("cookie", cookie)]).await
}

#[tokio::test]
async fn ticks_and_name_round_trip_across_sessions_and_audit_only_changes() {
   let app = TestApp::new();
   let (cookie, csrf) = app.login().await;
   assert_eq!(
      get(&app, MARKS, &cookie).await.json(),
      json!({"ids":[],"by":""})
   );
   for (uri, body) in [
      (MARKS, json!({"id":"adam","on":true})),
      (MARKS, json!({"id":"adam","on":true})),
      (MARKS, json!({"id":"article:note","on":true})),
      (MARKS, json!({"id":"z9","on":true})),
      (MARKS, json!({"id":"adam","on":false})),
      (
         "/api/admin/research/forget",
         json!({"ids":["z9","z9","absent"]}),
      ),
      ("/api/admin/research/by", json!({"by":"  Gábriel F.  "})),
   ] {
      assert_eq!(
         post(&app, uri, Some(&cookie), Some(&csrf), body)
            .await
            .status,
         204,
         "{uri}"
      );
   }
   let (other, _) = app.login().await;
   assert_eq!(
      get(&app, MARKS, &other).await.json(),
      json!({"ids":["article:note"],"by":"Gábriel F."})
   );
   assert!(
      get(&app, PAGE, &other)
         .await
         .text()
         .contains("data-by=\"Gábriel F.\"")
   );
   let actions = app.state.db.with(|conn| {
      conn
         .prepare("SELECT action FROM admin_event ORDER BY id")
         .unwrap()
         .query_map([], |row| row.get::<_, String>(0))
         .unwrap()
         .collect::<Result<Vec<_>, _>>()
         .unwrap()
   });
   assert_eq!(
      actions,
      [
         "research_mark_on",
         "research_mark_on",
         "research_mark_on",
         "research_mark_off",
         "research_mark_forget",
         "research_by"
      ]
   );
}

#[tokio::test]
async fn rejects_bad_ids_names_and_csrf_without_mutating() {
   let app = TestApp::new();
   let (cookie, csrf) = app.login().await;
   for id in ["Adam", "../x", "-adam", "article:", &"a".repeat(121)] {
      assert_eq!(
         post(
            &app,
            MARKS,
            Some(&cookie),
            Some(&csrf),
            json!({"id":id,"on":true})
         )
         .await
         .status,
         400,
         "{id}"
      );
   }
   for body in [
      json!({"by":"  "}),
      json!({"by":"é".repeat(81)}),
      json!({"by":"Row\nName"}),
      json!({"by":"\tOwner"}),
      json!({"by":"A\0B"}),
      json!({"by":"A\u{0085}B"}),
      json!({"by":"A\u{061c}B"}),
      json!({"by":"A\u{202e}B"}),
      json!({"by":"A\u{2067}B"}),
   ] {
      assert_eq!(
         post(
            &app,
            "/api/admin/research/by",
            Some(&cookie),
            Some(&csrf),
            body
         )
         .await
         .status,
         400
      );
   }
   for token in [None, Some("wrong")] {
      for (uri, body) in [
         (MARKS, json!({"id":"adam","on":true})),
         ("/api/admin/research/forget", json!({"ids":["adam"]})),
         ("/api/admin/research/by", json!({"by":"Owner"})),
      ] {
         assert_eq!(
            post(&app, uri, Some(&cookie), token, body).await.status,
            403,
            "{uri}"
         );
      }
   }
   assert_eq!(
      post(
         &app,
         MARKS,
         None,
         Some(&csrf),
         json!({"id":"adam","on":true})
      )
      .await
      .status,
      403
   );
   assert_eq!(
      get(&app, MARKS, &cookie).await.json(),
      json!({"ids":[],"by":""})
   );
   app.clock.advance(43_201);
   assert_eq!(
      post(
         &app,
         MARKS,
         Some(&cookie),
         Some(&csrf),
         json!({"id":"adam","on":true})
      )
      .await
      .status,
      403
   );
   let (other, _) = app.login().await;
   assert_eq!(
      get(&app, MARKS, &other).await.json(),
      json!({"ids":[],"by":""})
   );
}

#[tokio::test]
async fn only_checklist_pages_enable_script_and_connections() {
   let app = TestApp::new();
   for path in [
      PAGE,
      MARKS,
      "/api/admin/research.js",
      "/api/admin/guide",
      "/api/admin/guide.js",
      "/api/admin/checklist.js",
   ] {
      let response = app.get(path).await;
      assert_eq!(response.status, 303, "{path}");
      assert!(
         response.headers["location"]
            .to_str()
            .unwrap()
            .starts_with("/api/admin/login?")
      );
   }
   let (cookie, csrf) = app.login().await;
   let base = get(&app, "/api/admin/", &cookie).await;
   let csp = base.headers["content-security-policy"].to_str().unwrap();
   assert_eq!(csp, bibliamap_submissions::admin::html::CSP);
   let page = get(&app, PAGE, &cookie).await;
   assert_eq!(page.status, 200);
   assert_eq!(
      page.headers["content-security-policy"],
      format!("{csp}; script-src 'self'; connect-src 'self'")
   );
   let html = page.text();
   assert!(html.contains(&format!("id=\"research\" data-csrf=\"{csrf}\"")));
   assert!(html.contains("<script type=\"module\" src=\"/api/admin/research.js\"></script>"));
   assert!(html.contains("href=\"/api/admin/research\" aria-current=\"page\">Research"));
   assert!(!html.contains("<script>") && !html.contains("style="));
   let guide = get(&app, "/api/admin/guide", &cookie).await;
   assert_eq!(guide.status, 200);
   assert_eq!(
      guide.headers["content-security-policy"],
      page.headers["content-security-policy"]
   );
   assert_eq!(guide.headers["cache-control"], "no-store");
   let guide = guide.text();
   for part in [
      "<script type=\"module\" src=\"/api/admin/guide.js\"></script>",
      "href=\"/api/admin/research\">Research</a><a href=\"/api/admin/guide\" aria-current=\"page\">Guide",
      "<article id=\"guide\" lang=\"it\"",
      "<h1 id=\"guide-title\">Guida alla cronologia",
      "<strong>Bozza scritta da un agente IA: da verificare.</strong>",
      "<code class=\"guide-entry\">fall-of-babylon</code>",
      "<code class=\"guide-entry\">battle-of-carchemish</code>",
      "<ol start=\"15\">",
      "<strong>Persone dalle genealogie (stimatore).</strong>",
   ] {
      assert!(guide.contains(part), "missing {part}");
   }
   assert_eq!(guide.matches("class=\"guide-entries\"").count(), 17);
   for section in ['A', 'B', 'C', 'D'] {
      assert!(guide.contains(&format!(
         "href=\"#guide-section-{section}\">Sezione {section}</a>"
      )));
      assert!(guide.contains(&format!(
         "<h2 id=\"guide-section-{section}\" tabindex=\"-1\">"
      )));
   }
   for path in [
      "/api/admin/credits",
      "/api/admin/research.js",
      "/api/admin/guide.js",
      "/api/admin/checklist.js",
      MARKS,
   ] {
      let response = get(&app, path, &cookie).await;
      assert_eq!(response.status, 200);
      assert_eq!(response.headers["content-security-policy"], csp);
      if path.ends_with(".js") {
         assert_eq!(
            response.headers["content-type"],
            "text/javascript; charset=utf-8"
         );
      }
   }
}
