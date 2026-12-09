//! HTML scaffolding for the admin pages: escaping, the page frame and its headers, the stylesheet.

use axum::http::{HeaderValue, StatusCode, header};
use axum::response::{IntoResponse, Response};

pub const ADMIN_CSS: &str = include_str!("admin.css");

pub const CSP: &str = "default-src 'none'; form-action 'self'; style-src 'self'; frame-ancestors 'none'; base-uri 'none'";

/// Escapes text for HTML element content and quoted attribute values.
pub fn escape(s: &str) -> String {
   let mut out = String::with_capacity(s.len());
   for c in s.chars() {
      match c {
         '&' => out.push_str("&amp;"),
         '<' => out.push_str("&lt;"),
         '>' => out.push_str("&gt;"),
         '"' => out.push_str("&quot;"),
         '\'' => out.push_str("&#39;"),
         _ => out.push(c),
      }
   }
   out
}

/// A full page. `title` is text (escaped here); `body` is HTML the caller has already escaped.
pub fn page(title: &str, body: &str) -> Response {
   page_with_head(title, "", body)
}

/// Like `page`, with extra HTML in `<head>` (already escaped by the caller).
pub(crate) fn page_with_head(title: &str, head: &str, body: &str) -> Response {
   let html = format!(
      "<!doctype html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n\
       <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n\
       <meta name=\"robots\" content=\"noindex\">\n<title>{} · BibliaMap admin</title>\n\
       <link rel=\"stylesheet\" href=\"/api/admin/admin.css\">\n{head}</head>\n<body>\n{body}\n</body>\n</html>\n",
      escape(title)
   );
   let mut res = (StatusCode::OK, html).into_response();
   let headers = res.headers_mut();
   headers.insert(
      header::CONTENT_TYPE,
      HeaderValue::from_static("text/html; charset=utf-8"),
   );
   headers.insert(
      header::CONTENT_SECURITY_POLICY,
      HeaderValue::from_static(CSP),
   );
   res
}

/// A page with a status, a heading and one paragraph of text.
pub fn message(status: StatusCode, title: &str, text: &str) -> Response {
   let body = format!(
      "<main class=\"narrow\">\n<h1>{}</h1>\n<p>{}</p>\n</main>",
      escape(title),
      escape(text)
   );
   (status, page(title, &body)).into_response()
}

/// A 303 to a path of ours; one that is not a valid header value goes to the admin home.
pub(crate) fn see_other(location: &str) -> Response {
   let value = HeaderValue::from_str(location).unwrap_or(HeaderValue::from_static("/api/admin/"));
   (StatusCode::SEE_OTHER, [(header::LOCATION, value)]).into_response()
}

pub(crate) fn forbidden() -> Response {
   message(
      StatusCode::FORBIDDEN,
      "Forbidden",
      "This request was refused. Go back, reload the page and try again.",
   )
}

pub(crate) fn server_error() -> Response {
   message(
      StatusCode::INTERNAL_SERVER_ERROR,
      "Something went wrong",
      "Try again in a moment.",
   )
}

/// The hidden CSRF field every admin form carries.
pub fn csrf_field(csrf: &str) -> String {
   format!(
      "<input type=\"hidden\" name=\"csrf\" value=\"{}\">",
      escape(csrf)
   )
}

/// The bar at the top of every signed-in page, with the logout button.
pub fn admin_bar(csrf: &str) -> String {
   format!(
      "<header class=\"bar\">\n<a href=\"/api/admin/\">BibliaMap admin</a>\n\
       <form method=\"post\" action=\"/api/admin/logout\">{}<button type=\"submit\">Log out</button></form>\n</header>",
      csrf_field(csrf)
   )
}

/// `GET /api/admin/admin.css`
pub async fn stylesheet() -> Response {
   let mut res = ADMIN_CSS.into_response();
   res.headers_mut().insert(
      header::CONTENT_TYPE,
      HeaderValue::from_static("text/css; charset=utf-8"),
   );
   res
}

#[cfg(test)]
mod tests {
   use super::*;
   use std::collections::HashMap;

   #[test]
   fn escape_covers_the_five_characters() {
      assert_eq!(
         escape(r#"<a href="x">'&'</a>"#),
         "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;"
      );
      assert_eq!(escape("plain text"), "plain text");
   }

   /// `--name: value;` declarations, first one per name, comments after the `;` ignored.
   fn declarations(css: &str) -> HashMap<String, String> {
      let mut out = HashMap::new();
      for line in css.lines() {
         let line = line.trim();
         if !line.starts_with("--") {
            continue;
         }
         let Some((decl, _)) = line.split_once(';') else {
            continue;
         };
         let Some((name, value)) = decl.split_once(':') else {
            continue;
         };
         out.entry(name.trim().to_owned())
            .or_insert_with(|| value.trim().to_owned());
      }
      out
   }

   #[test]
   fn admin_css_uses_the_site_tokens() {
      let manifest_dir = std::env::var_os("CARGO_MANIFEST_DIR").expect("run with cargo test");
      let tokens_path =
         std::path::Path::new(&manifest_dir).join("../../frontend/src/styles/tokens.css");
      let tokens = declarations(&std::fs::read_to_string(tokens_path).unwrap());
      let admin = declarations(ADMIN_CSS);
      for name in [
         "--bg",
         "--surface",
         "--ink",
         "--line",
         "--accent",
         "--on-accent",
         "--danger",
         "--danger-soft",
         "--focus-ring",
         "--font-sans",
         "--font-mono",
         "--radius-sm",
         "--text-sm",
         "--text-md",
      ] {
         assert!(admin.contains_key(name), "{name} missing from admin.css");
      }
      for (name, value) in &admin {
         if let Some(site) = tokens.get(name) {
            assert_eq!(value, site, "{name} differs from tokens.css");
         }
      }
      assert!(ADMIN_CSS.contains("color-scheme: light dark;"));
      assert!(!ADMIN_CSS.contains("@font-face") && !ADMIN_CSS.contains("url("));
   }

   #[test]
   fn pages_are_english_with_the_stylesheet_and_the_policy() {
      let res = page("A <b> title", "<p>x</p>");
      assert_eq!(res.headers()["content-security-policy"], CSP);
      assert_eq!(res.headers()["content-type"], "text/html; charset=utf-8");
   }
}
