//! Admin sessions, the checks every POST passes, and the gate that keeps every admin path but the
//! open ones behind a session.

use axum::extract::{FromRequestParts, OriginalUri, Request, State};
use axum::http::request::Parts;
use axum::http::{HeaderMap, Method, StatusCode, Uri, header};
use axum::middleware::Next;
use axum::response::Response;
use rusqlite::{Connection, OptionalExtension, params};

use super::html::{self, escape, forbidden, see_other, server_error};
use crate::config::Config;
use crate::crypto::{ct_eq, hmac_hex, random_token};
use crate::http::AppState;

pub const COOKIE: &str = "__Host-bm_admin";
/// Seconds a session lives without a request.
pub(crate) const IDLE: i64 = 43_200;
/// Seconds a session lives at most.
pub(crate) const ABSOLUTE: i64 = 604_800;
pub(crate) const HOME: &str = "/api/admin/";
pub(crate) const LOGIN: &str = "/api/admin/login";
/// The `Set-Cookie` value that removes the session cookie.
pub(crate) const CLEARED_COOKIE: &str =
   "__Host-bm_admin=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0";

/// A live admin session. `csrf` is the token its forms carry.
#[derive(Debug, Clone)]
pub struct AdminSession {
   pub id_hash: String,
   pub csrf: String,
}

/// The session id from the `__Host-bm_admin` cookie, if it has the shape of one.
fn session_id(headers: &HeaderMap) -> Option<&str> {
   headers
      .get_all(header::COOKIE)
      .iter()
      .filter_map(|v| v.to_str().ok())
      .flat_map(|v| v.split(';'))
      .filter_map(|pair| pair.trim().split_once('='))
      .find(|(name, _)| *name == COOKIE)
      .map(|(_, value)| value.trim())
      .filter(|v| {
         v.len() == 43
            && v
               .bytes()
               .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
      })
}

fn session_hash(cfg: &Config, id: &str) -> String {
   hmac_hex(cfg.session_secret.expose().as_bytes(), id.as_bytes())
}

fn csrf_for(cfg: &Config, id: &str) -> String {
   hmac_hex(
      cfg.session_secret.expose().as_bytes(),
      format!("csrf:{id}").as_bytes(),
   )
}

/// Whether the session is alive; refreshes `last_seen_at` if so and deletes it if it has expired.
fn touch_session(conn: &Connection, id_hash: &str, now: i64) -> rusqlite::Result<bool> {
   let row: Option<(i64, i64)> = conn
      .query_row(
         "SELECT created_at, last_seen_at FROM session WHERE id_hash = ?1",
         [id_hash],
         |r| Ok((r.get(0)?, r.get(1)?)),
      )
      .optional()?;
   match row {
      None => Ok(false),
      Some((created, seen)) if now - seen > IDLE || now - created > ABSOLUTE => {
         conn.execute("DELETE FROM session WHERE id_hash = ?1", [id_hash])?;
         Ok(false)
      }
      Some(_) => {
         conn.execute(
            "UPDATE session SET last_seen_at = max(last_seen_at, ?2) WHERE id_hash = ?1",
            params![id_hash, now],
         )?;
         Ok(true)
      }
   }
}

/// Inserts a session in one transaction that re-checks the account still has `verified_hash`.
pub(crate) fn insert_session(
   conn: &mut Connection,
   id_hash: &str,
   now: i64,
   verified_hash: &str,
) -> rusqlite::Result<bool> {
   let tx = conn.transaction()?;
   let current: Option<String> = tx
      .query_row("SELECT password_hash FROM admin WHERE id = 1", [], |r| {
         r.get(0)
      })
      .optional()?;
   if current.as_deref() != Some(verified_hash) {
      return Ok(false);
   }
   tx.execute(
      "DELETE FROM session WHERE last_seen_at < ?1 OR created_at < ?2",
      params![now - IDLE, now - ABSOLUTE],
   )?;
   tx.execute(
      "INSERT INTO session (id_hash, created_at, last_seen_at) VALUES (?1, ?2, ?2)",
      params![id_hash, now],
   )?;
   tx.commit()?;
   Ok(true)
}

impl AdminSession {
   /// The live session the request's cookie names, refreshed; `None` without one.
   pub async fn load(
      state: &AppState,
      headers: &HeaderMap,
   ) -> Result<Option<AdminSession>, rusqlite::Error> {
      let Some(id) = session_id(headers) else {
         return Ok(None);
      };
      let id_hash = session_hash(&state.cfg, id);
      let csrf = csrf_for(&state.cfg, id);
      let now = state.clock.now();
      let key = id_hash.clone();
      let alive = state
         .db
         .call(move |conn| touch_session(conn, &key, now))
         .await?;
      Ok(alive.then_some(AdminSession { id_hash, csrf }))
   }

   /// Starts a session (32 random bytes) and returns its `Set-Cookie` value. Expired rows go first.
   /// The row is only written while the account still has `verified_hash`, the hash the password was
   /// checked against; if a reset or a replaced account got there first, nothing is written and the
   /// answer is `None`.
   pub(crate) async fn start(
      state: &AppState,
      now: i64,
      verified_hash: String,
   ) -> Result<Option<String>, rusqlite::Error> {
      let id = random_token();
      let id_hash = session_hash(&state.cfg, &id);
      let started = state
         .db
         .call(move |conn| insert_session(conn, &id_hash, now, &verified_hash))
         .await?;
      Ok(started.then(|| {
         format!("{COOKIE}={id}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age={ABSOLUTE}")
      }))
   }

   /// Deletes this session.
   pub(crate) async fn end(self, state: &AppState) -> Result<(), rusqlite::Error> {
      let id_hash = self.id_hash;
      state
         .db
         .call(move |conn| conn.execute("DELETE FROM session WHERE id_hash = ?1", [id_hash]))
         .await
         .map(|_| ())
   }
}

impl FromRequestParts<AppState> for AdminSession {
   type Rejection = Response;

   async fn from_request_parts(parts: &mut Parts, state: &AppState) -> Result<Self, Response> {
      if let Some(session) = parts.extensions.get::<AdminSession>() {
         return Ok(session.clone());
      }
      match AdminSession::load(state, &parts.headers).await {
         Ok(Some(session)) => Ok(session),
         Ok(None) => {
            let uri = original_uri(parts.extensions.get::<OriginalUri>(), &parts.uri);
            Err(refuse(&parts.method, &uri, &parts.headers))
         }
         Err(err) => {
            tracing::error!("admin: session lookup failed: {err}");
            Err(server_error())
         }
      }
   }
}

/// `scheme://host[:port]` of a URL.
fn origin_of(url: &str) -> &str {
   let start = url.find("://").map_or(0, |i| i + 3);
   match url[start..].find('/') {
      Some(i) => &url[..start + i],
      None => url,
   }
}

/// Every admin POST: exactly one `Origin`, equal to the origin of `PUBLIC_BASE_URL`; with a session,
/// the form's CSRF token must match it.
pub fn check_post(
   headers: &HeaderMap,
   cfg: &Config,
   form_csrf: Option<&str>,
   session: Option<&AdminSession>,
) -> Result<(), StatusCode> {
   let mut origins = headers.get_all(header::ORIGIN).iter();
   let (Some(origin), None) = (origins.next(), origins.next()) else {
      return Err(StatusCode::FORBIDDEN);
   };
   let origin = origin.to_str().map_err(|_| StatusCode::FORBIDDEN)?;
   if !origin.eq_ignore_ascii_case(origin_of(&cfg.public_base_url)) {
      return Err(StatusCode::FORBIDDEN);
   }
   if let Some(session) = session {
      let given = form_csrf.ok_or(StatusCode::FORBIDDEN)?;
      if !ct_eq(session.csrf.as_bytes(), given.as_bytes()) {
         return Err(StatusCode::FORBIDDEN);
      }
   }
   Ok(())
}

fn original_uri(original: Option<&OriginalUri>, uri: &Uri) -> Uri {
   original.map_or_else(|| uri.clone(), |o| o.0.clone())
}

/// Paths under `/api/admin/` that need no session.
fn is_open(path: &str) -> bool {
   matches!(
      path,
      "/api/admin/login" | "/api/admin/forgot" | "/api/admin/admin.css"
   ) || path
      .strip_prefix("/api/admin/reset/")
      .is_some_and(|token| !token.is_empty() && !token.contains('/'))
}

/// Middleware over the whole admin nest, its fallback included: every request other than GET or
/// HEAD needs the right `Origin` (handlers still check the CSRF token), and everything but the open
/// paths needs a live session, which is handed on to the handler.
pub async fn gate(State(state): State<AppState>, mut req: Request, next: Next) -> Response {
   let navigation = matches!(*req.method(), Method::GET | Method::HEAD);
   if !navigation && check_post(req.headers(), &state.cfg, None, None).is_err() {
      return forbidden();
   }
   let uri = original_uri(req.extensions().get::<OriginalUri>(), req.uri());
   if is_open(uri.path()) {
      return next.run(req).await;
   }
   match AdminSession::load(&state, req.headers()).await {
      Ok(Some(session)) => {
         req.extensions_mut().insert(session);
         next.run(req).await
      }
      Ok(None) => refuse(req.method(), &uri, req.headers()),
      Err(err) => {
         tracing::error!("admin: session lookup failed: {err}");
         server_error()
      }
   }
}

/// No session: a POST is refused; a page load goes to the login form, after one same-site hop when
/// it came from another site (the `SameSite=Strict` cookie is not sent on that first request).
fn refuse(method: &Method, uri: &Uri, headers: &HeaderMap) -> Response {
   if method != Method::GET && method != Method::HEAD {
      return forbidden();
   }
   let path = uri.path();
   if !path.starts_with(HOME) {
      return see_other(LOGIN);
   }
   let query = uri.query().unwrap_or("");
   let hopped = query.split('&').any(|p| p == "hop=1");
   let rest: Vec<&str> = query
      .split('&')
      .filter(|p| !p.is_empty() && *p != "hop=1")
      .collect();
   let target = if rest.is_empty() {
      path.to_owned()
   } else {
      format!("{path}?{}", rest.join("&"))
   };
   let cross_site = headers
      .get("sec-fetch-site")
      .and_then(|v| v.to_str().ok())
      .is_some_and(|v| v.eq_ignore_ascii_case("cross-site"));
   if cross_site && !hopped {
      let sep = if rest.is_empty() { '?' } else { '&' };
      return hop_page(&format!("{target}{sep}hop=1"));
   }
   see_other(&format!("{LOGIN}?next={}", pct_encode(&target)))
}

fn hop_page(url: &str) -> Response {
   let url = escape(url);
   html::page_with_head(
      "Opening",
      &format!("<meta http-equiv=\"refresh\" content=\"0;url={url}\">\n"),
      &format!(
         "<main class=\"narrow\">\n<h1>Opening the admin page</h1>\n<p><a href=\"{url}\">Continue</a></p>\n</main>"
      ),
   )
}

fn pct_encode(s: &str) -> String {
   s.bytes()
      .map(|b| match b {
         b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
            (b as char).to_string()
         }
         _ => format!("%{b:02X}"),
      })
      .collect()
}

#[cfg(test)]
mod tests {
   use super::*;

   #[test]
   fn no_session_starts_for_a_password_that_was_replaced_meanwhile() {
      let db = crate::db::Db::open_in_memory().unwrap();
      db.with(|conn| {
         conn
            .execute(
               "INSERT INTO admin (id, email, password_hash) VALUES (1, 'a@b.test', 'hash-new')",
               [],
            )
            .unwrap();
         // Verified against the old hash; a reset committed 'hash-new' before the insert step.
         assert!(!insert_session(conn, "s1", 100, "hash-old").unwrap());
         assert!(insert_session(conn, "s2", 100, "hash-new").unwrap());
         let ids: Vec<String> = conn
            .prepare("SELECT id_hash FROM session")
            .unwrap()
            .query_map([], |r| r.get(0))
            .unwrap()
            .collect::<Result<_, _>>()
            .unwrap();
         assert_eq!(ids, ["s2"]);
      });
   }

   #[test]
   fn the_origin_is_scheme_host_and_port() {
      assert_eq!(origin_of("https://a.example"), "https://a.example");
      assert_eq!(
         origin_of("https://a.example:8443/x/y"),
         "https://a.example:8443"
      );
   }

   #[test]
   fn only_login_forgot_reset_and_css_are_open() {
      for open in [
         "/api/admin/login",
         "/api/admin/forgot",
         "/api/admin/admin.css",
         "/api/admin/reset/abc",
      ] {
         assert!(is_open(open), "{open}");
      }
      for closed in [
         "/api/admin/",
         "/api/admin/logout",
         "/api/admin/login/x",
         "/api/admin/reset/",
         "/api/admin/reset/a/b",
         "/api/admin/submissions/1",
      ] {
         assert!(!is_open(closed), "{closed}");
      }
   }

   #[test]
   fn the_session_cookie_is_found_among_others() {
      let mut h = HeaderMap::new();
      let id = "a".repeat(43);
      h.insert(
         header::COOKIE,
         format!("x=1; {COOKIE}={id}; y=2").parse().unwrap(),
      );
      assert_eq!(session_id(&h), Some(id.as_str()));
      h.insert(header::COOKIE, format!("{COOKIE}=short").parse().unwrap());
      assert_eq!(session_id(&h), None);
   }
}
