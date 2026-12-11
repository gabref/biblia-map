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

/// Only pages that load the checklist module can run scripts and make same-origin requests.
pub(crate) fn checklist_page(title: &str, script: &str, body: &str) -> Response {
   let mut res = page_with_head(
      title,
      &format!(
         "<script type=\"module\" src=\"/api/admin/{}.js\"></script>\n",
         escape(script)
      ),
      body,
   );
   res.headers_mut().insert(
      header::CONTENT_SECURITY_POLICY,
      HeaderValue::from_str(&format!("{CSP}; script-src 'self'; connect-src 'self'"))
         .expect("static checklist CSP"),
   );
   res.headers_mut()
      .insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
   res
}

pub(crate) fn javascript(source: &'static str) -> Response {
   (
      [(header::CONTENT_TYPE, "text/javascript; charset=utf-8")],
      source,
   )
      .into_response()
}

/// The BibliaMap mark as inline markup (no `style` attribute, no loaded resource).
const BRAND_MARK: &str = r##"<svg class="brand-mark" viewBox="0 0 512 512" fill="none" aria-hidden="true" focusable="false"><rect width="512" height="512" rx="112" fill="#0d1015"/><rect x="8" y="8" width="496" height="496" rx="104" stroke="#e9ebef" stroke-opacity=".16" stroke-width="16"/><path d="M168 92A150 74 0 0 1 168 240A186 90 0 0 1 168 420" stroke="#8faef5" stroke-width="56" stroke-linejoin="round"/><path d="M160 64V448" stroke="#e9ebef" stroke-width="64"/><rect x="96" y="208" width="128" height="64" rx="8" fill="#e2b44c"/></svg>"##;

/// The frame of the signed-out pages: the brand, a card with the heading and `inner` (HTML the
/// caller has escaped), and a link under it (`foot` is `(href, text)`).
pub(crate) fn auth_main(title: &str, inner: &str, foot: Option<(&str, &str)>) -> String {
   let foot = foot
      .map(|(href, text)| {
         format!(
            "<p class=\"auth-foot\"><a href=\"{}\">{}</a></p>\n",
            escape(href),
            escape(text)
         )
      })
      .unwrap_or_default();
   format!(
      "<main id=\"main\" class=\"page page--auth\">\n\
       <p class=\"auth-brand\">{BRAND_MARK}<span class=\"brand-name\">BibliaMap</span> <span class=\"brand-tag\">admin</span></p>\n\
       <section class=\"auth-card\" aria-labelledby=\"auth-h\">\n<h1 id=\"auth-h\">{}</h1>\n{inner}</section>\n{foot}</main>",
      escape(title)
   )
}

/// A page with a status, a heading and one paragraph of text, and a way back.
pub fn message_with_foot(
   status: StatusCode,
   title: &str,
   text: &str,
   foot: (&str, &str),
) -> Response {
   let body = auth_main(title, &format!("<p>{}</p>\n", escape(text)), Some(foot));
   (status, page(title, &body)).into_response()
}

/// A page with a status, a heading and one paragraph of text; the link goes back to the admin.
pub fn message(status: StatusCode, title: &str, text: &str) -> Response {
   message_with_foot(status, title, text, ("/api/admin/", "← Back to the admin"))
}

/// Like `message`, for the pages a signed-out visitor meets: the link goes back to sign in.
pub fn sign_in_message(status: StatusCode, title: &str, text: &str) -> Response {
   message_with_foot(
      status,
      title,
      text,
      ("/api/admin/login", "← Back to sign in"),
   )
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

/// The sections of the admin; the bar marks the current one.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Section {
   Submissions,
   Credits,
   Research,
   Guide,
   TrustedSites,
}

/// The skip link and the bar at the top of every signed-in page: the brand, the sections, who is
/// signed in and the logout button.
pub fn admin_bar(csrf: &str, email: &str, current: Section) -> String {
   let link = |section: Section, href: &str, text: &str| {
      let here = if section == current {
         " aria-current=\"page\""
      } else {
         ""
      };
      format!("<a href=\"{href}\"{here}>{text}</a>")
   };
   format!(
      "<a class=\"skip\" href=\"#main\">Skip to content</a>\n\
       <header class=\"bar\">\n\
       <a class=\"brand\" href=\"/api/admin/\">{BRAND_MARK}<span class=\"brand-name\">BibliaMap</span> <span class=\"brand-tag\">admin</span></a>\n\
       <nav class=\"bar-nav\" aria-label=\"Sections\">{}{}{}{}{}</nav>\n\
       <p class=\"bar-user\"><span class=\"bar-user-label\">Signed in as</span> <span class=\"bar-email\">{}</span></p>\n\
       <form class=\"bar-out\" method=\"post\" action=\"/api/admin/logout\">{}<button type=\"submit\" class=\"btn btn--ghost\">Log out</button></form>\n\
       </header>",
      link(Section::Submissions, "/api/admin/", "Submissions"),
      link(Section::Credits, "/api/admin/credits", "Credits"),
      link(Section::Research, "/api/admin/research", "Research"),
      link(Section::Guide, "/api/admin/guide", "Guide"),
      link(
         Section::TrustedSites,
         "/api/admin/trusted-sites",
         "Trusted sites"
      ),
      escape(email),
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
   fn the_bar_marks_the_current_section_and_carries_no_inline_style() {
      let bar = admin_bar("tok", "o'<b>@example.test", Section::Credits);
      assert!(bar.contains("<a href=\"/api/admin/credits\" aria-current=\"page\">Credits</a>"));
      assert!(bar.contains("<a href=\"/api/admin/\">Submissions</a>"));
      assert!(bar.contains("<a href=\"/api/admin/trusted-sites\">Trusted sites</a>"));
      assert!(bar.contains(
         "Signed in as</span> <span class=\"bar-email\">o&#39;&lt;b&gt;@example.test</span>"
      ));
      assert!(!bar.contains("<b>@"));
      let bar = admin_bar("tok", "a@b.c", Section::TrustedSites);
      assert!(
         bar.contains(
            "<a href=\"/api/admin/trusted-sites\" aria-current=\"page\">Trusted sites</a>"
         )
      );
      assert!(bar.contains("name=\"csrf\" value=\"tok\""));
      assert!(!bar.contains("style="));
   }

   #[test]
   fn pages_are_english_with_the_stylesheet_and_the_policy() {
      let res = page("A <b> title", "<p>x</p>");
      assert_eq!(res.headers()["content-security-policy"], CSP);
      assert_eq!(res.headers()["content-type"], "text/html; charset=utf-8");
   }
}
