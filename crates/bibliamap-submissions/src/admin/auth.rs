//! The admin account, login, sessions, the checks every POST passes, password reset, and the gate
//! that keeps every other admin path behind a session.

use std::net::SocketAddr;

use argon2::Argon2;
use argon2::password_hash::{PasswordHash, PasswordHasher, PasswordVerifier, SaltString};
use axum::extract::rejection::QueryRejection;
use axum::extract::{ConnectInfo, FromRequestParts, OriginalUri, Path, Query, Request, State};
use axum::http::request::Parts;
use axum::http::{HeaderMap, HeaderValue, Method, StatusCode, Uri, header};
use axum::middleware::Next;
use axum::response::{IntoResponse, Response};
use axum::{Extension, Form};
use rusqlite::{Connection, OptionalExtension, params};
use serde::Deserialize;

use super::html::{self, escape};
use crate::config::Config;
use crate::crypto::{ct_eq, hmac_hex, random_token, sha256_hex};
use crate::http::AppState;
use crate::mail::{Recipient, outbox, templates};
use crate::ratelimit::{FORGOT, LOGIN_FAILURES, client_key};

pub const COOKIE: &str = "__Host-bm_admin";
pub const MIN_PASSWORD_CHARS: usize = 12;
/// Seconds a session lives without a request.
const IDLE: i64 = 43_200;
/// Seconds a session lives at most.
const ABSOLUTE: i64 = 604_800;
/// Seconds a reset link works.
const RESET_TTL: i64 = 1_800;
const HOME: &str = "/api/admin/";
const LOGIN: &str = "/api/admin/login";
/// The rate-limit key that counts login failures for the one account, from every address.
const ACCOUNT_KEY: &str = "account";
/// What an unknown email is verified against, so it costs the same as the real account: an
/// argon2id hash with the default parameters of a random password nobody knows.
const DUMMY_HASH: &str = "$argon2id$v=19$m=19456,t=2,p=1$No/lze+dVuUtfsXLueMOgw$L32UmQg59tKhtmNI/RZUzuZ25jwW5egPELr4Lrv5dZk";

type Peer = Option<Extension<ConnectInfo<SocketAddr>>>;

#[derive(Debug, thiserror::Error)]
pub enum AdminError {
   #[error("the password must have at least 12 characters")]
   ShortPassword,
   #[error("the email address is not valid")]
   InvalidEmail,
   #[error("the password could not be hashed")]
   Hash,
   #[error("database error: {0}")]
   Db(#[from] rusqlite::Error),
}

fn check_password(password: &str) -> Result<(), AdminError> {
   if password.chars().count() < MIN_PASSWORD_CHARS {
      return Err(AdminError::ShortPassword);
   }
   Ok(())
}

/// argon2id with the crate's default parameters (m = 19 MiB, t = 2, p = 1) and a 16-byte salt.
fn hash_password(password: &str) -> Result<String, AdminError> {
   let mut salt = [0u8; 16];
   getrandom::fill(&mut salt).map_err(|_| AdminError::Hash)?;
   let salt = SaltString::encode_b64(&salt).map_err(|_| AdminError::Hash)?;
   Argon2::default()
      .hash_password(password.as_bytes(), &salt)
      .map(|h| h.to_string())
      .map_err(|_| AdminError::Hash)
}

/// Constant-time in the password (the final comparison is done by `password-hash`).
fn verify_password(password: &str, phc: &str) -> bool {
   PasswordHash::new(phc).is_ok_and(|hash| {
      Argon2::default()
         .verify_password(password.as_bytes(), &hash)
         .is_ok()
   })
}

fn normalize_email(email: &str) -> String {
   email.trim().to_lowercase()
}

fn same_email(a: &str, b: &str) -> bool {
   ct_eq(normalize_email(a).as_bytes(), normalize_email(b).as_bytes())
}

/// Creates the one admin account or replaces it; every session and reset link ends with it.
pub fn create_admin(conn: &Connection, email: &str, password: &str) -> Result<(), AdminError> {
   let email = email.trim();
   if email.is_empty() || !email.contains('@') || email.chars().any(char::is_control) {
      return Err(AdminError::InvalidEmail);
   }
   check_password(password)?;
   let hash = hash_password(password)?;
   let tx = conn.unchecked_transaction()?;
   tx.execute(
      "INSERT INTO admin (id, email, password_hash) VALUES (1, ?1, ?2) \
       ON CONFLICT (id) DO UPDATE SET email = excluded.email, password_hash = excluded.password_hash",
      params![email, hash],
   )?;
   tx.execute("DELETE FROM session", [])?;
   tx.execute("DELETE FROM reset_token", [])?;
   tx.commit()?;
   Ok(())
}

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

/// Middleware over the whole admin nest, its fallback included: everything but the open paths
/// needs a live session, which is handed on to the handler.
pub async fn gate(State(state): State<AppState>, mut req: Request, next: Next) -> Response {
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

/// `next` if it is a plain path inside the admin area, else the admin home. No other host, no
/// backslashes, no empty or dot segments (also percent-encoded), nothing outside visible ASCII.
fn safe_next(next: &str) -> &str {
   let path = next.split(['?', '#']).next().unwrap_or("");
   let dot_segment = |seg: &str| {
      let seg = seg.to_ascii_lowercase().replace("%2e", ".");
      !seg.is_empty() && seg.bytes().all(|b| b == b'.')
   };
   let ok = next.starts_with(HOME)
      && next.bytes().all(|b| b.is_ascii_graphic() && b != b'\\')
      && !next.contains("//")
      && !path.split('/').any(dot_segment);
   if ok { next } else { HOME }
}

fn see_other(location: &str) -> Response {
   let value = HeaderValue::from_str(location).unwrap_or(HeaderValue::from_static(HOME));
   (StatusCode::SEE_OTHER, [(header::LOCATION, value)]).into_response()
}

fn forbidden() -> Response {
   html::message(
      StatusCode::FORBIDDEN,
      "Forbidden",
      "This request was refused. Go back, reload the page and try again.",
   )
}

fn server_error() -> Response {
   html::message(
      StatusCode::INTERNAL_SERVER_ERROR,
      "Something went wrong",
      "Try again in a moment.",
   )
}

fn too_many(secs: u64, text: &str) -> Response {
   let mut res = html::message(StatusCode::TOO_MANY_REQUESTS, "Too many attempts", text);
   res.headers_mut()
      .insert(header::RETRY_AFTER, HeaderValue::from(secs));
   res
}

fn ip_key(headers: &HeaderMap, peer: &Peer) -> String {
   let peer = peer.as_ref().map(|Extension(ConnectInfo(addr))| addr.ip());
   format!("ip:{}", client_key(headers, peer))
}

fn notice(text: Option<&str>) -> String {
   text
      .map(|t| format!("<p class=\"notice\" role=\"alert\">{}</p>\n", escape(t)))
      .unwrap_or_default()
}

#[derive(Deserialize, Default)]
#[serde(default)]
pub struct NextQuery {
   next: String,
}

#[derive(Deserialize, Default)]
#[serde(default)]
pub struct LoginForm {
   email: String,
   password: String,
   next: String,
}

fn login_form(status: StatusCode, next: &str, error: Option<&str>) -> Response {
   let body = format!(
      "<main class=\"narrow\">\n<h1>Sign in</h1>\n{}\
       <form method=\"post\" action=\"/api/admin/login\">\n\
       <input type=\"hidden\" name=\"next\" value=\"{}\">\n\
       <label for=\"email\">Email</label>\n\
       <input id=\"email\" name=\"email\" type=\"email\" autocomplete=\"username\" required>\n\
       <label for=\"password\">Password</label>\n\
       <input id=\"password\" name=\"password\" type=\"password\" autocomplete=\"current-password\" required>\n\
       <button type=\"submit\">Sign in</button>\n</form>\n\
       <p class=\"muted\"><a href=\"/api/admin/forgot\">Forgot the password?</a></p>\n</main>",
      notice(error),
      escape(safe_next(next))
   );
   (status, html::page("Sign in", &body)).into_response()
}

/// `GET /api/admin/login`
pub async fn login_page(query: Result<Query<NextQuery>, QueryRejection>) -> Response {
   let next = query.map(|Query(q)| q.next).unwrap_or_default();
   login_form(StatusCode::OK, &next, None)
}

/// `POST /api/admin/login`
pub async fn login_submit(
   State(state): State<AppState>,
   headers: HeaderMap,
   peer: Peer,
   Form(form): Form<LoginForm>,
) -> Response {
   if check_post(&headers, &state.cfg, None, None).is_err() {
      return forbidden();
   }
   let next = safe_next(&form.next).to_owned();
   let ip = ip_key(&headers, &peer);
   // One check at a time, so parallel guesses cannot all pass `peek` before any failure is counted.
   let _turn = state.login_lock().lock().await;
   let now = state.clock.now();
   let limits = state.limits();
   let wait = [
      limits.peek(&LOGIN_FAILURES, &ip, now),
      limits.peek(&LOGIN_FAILURES, ACCOUNT_KEY, now),
   ]
   .into_iter()
   .filter_map(Result::err)
   .max();
   if let Some(secs) = wait {
      return too_many(secs, "Too many attempts. Wait 15 minutes.");
   }

   let account = state
      .db
      .call(|conn| {
         conn
            .query_row(
               "SELECT email, password_hash FROM admin WHERE id = 1",
               [],
               |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)),
            )
            .optional()
      })
      .await;
   let account = match account {
      Ok(account) => account,
      Err(err) => {
         tracing::error!("admin: account lookup failed: {err}");
         return server_error();
      }
   };
   let (email_ok, phc) = match account {
      Some((email, hash)) if same_email(&email, &form.email) => (true, hash),
      _ => (false, DUMMY_HASH.to_owned()),
   };
   let password = form.password;
   let verified = tokio::task::spawn_blocking(move || verify_password(&password, &phc))
      .await
      .unwrap_or(false);
   if !(email_ok && verified) {
      limits.hit(&LOGIN_FAILURES, &ip, now).ok();
      limits.hit(&LOGIN_FAILURES, ACCOUNT_KEY, now).ok();
      return login_form(StatusCode::OK, &next, Some("Wrong email or password."));
   }

   let id = random_token();
   let id_hash = session_hash(&state.cfg, &id);
   let created = state
      .db
      .call(move |conn| {
         conn.execute(
            "DELETE FROM session WHERE last_seen_at < ?1 OR created_at < ?2",
            params![now - IDLE, now - ABSOLUTE],
         )?;
         conn.execute(
            "INSERT INTO session (id_hash, created_at, last_seen_at) VALUES (?1, ?2, ?2)",
            params![id_hash, now],
         )
      })
      .await;
   if let Err(err) = created {
      tracing::error!("admin: could not create a session: {err}");
      return server_error();
   }
   let mut res = see_other(&next);
   let cookie =
      format!("{COOKIE}={id}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age={ABSOLUTE}");
   match HeaderValue::from_str(&cookie) {
      Ok(value) => {
         res.headers_mut().insert(header::SET_COOKIE, value);
         res
      }
      Err(_) => server_error(),
   }
}

#[derive(Deserialize, Default)]
#[serde(default)]
pub struct CsrfForm {
   csrf: String,
}

/// `POST /api/admin/logout`
pub async fn logout(
   State(state): State<AppState>,
   session: AdminSession,
   headers: HeaderMap,
   Form(form): Form<CsrfForm>,
) -> Response {
   if check_post(&headers, &state.cfg, Some(&form.csrf), Some(&session)).is_err() {
      return forbidden();
   }
   let id_hash = session.id_hash;
   let deleted = state
      .db
      .call(move |conn| conn.execute("DELETE FROM session WHERE id_hash = ?1", [id_hash]))
      .await;
   if let Err(err) = deleted {
      tracing::error!("admin: could not end a session: {err}");
      return server_error();
   }
   let mut res = see_other(LOGIN);
   res.headers_mut().insert(
      header::SET_COOKIE,
      HeaderValue::from_static(
         "__Host-bm_admin=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0",
      ),
   );
   res
}

#[derive(Deserialize, Default)]
#[serde(default)]
pub struct ForgotForm {
   email: String,
}

/// `GET /api/admin/forgot`
pub async fn forgot_page() -> Response {
   let body = "<main class=\"narrow\">\n<h1>Forgot the password</h1>\n\
      <p>Enter the admin address. If it matches, a link to choose a new password arrives by mail; it works once, for 30 minutes.</p>\n\
      <form method=\"post\" action=\"/api/admin/forgot\">\n\
      <label for=\"email\">Email</label>\n\
      <input id=\"email\" name=\"email\" type=\"email\" autocomplete=\"username\" required>\n\
      <button type=\"submit\">Send the link</button>\n</form>\n\
      <p class=\"muted\"><a href=\"/api/admin/login\">Back to sign in</a></p>\n</main>";
   html::page("Forgot the password", body)
}

/// `POST /api/admin/forgot`: the same answer whether or not the address matches.
pub async fn forgot_submit(
   State(state): State<AppState>,
   headers: HeaderMap,
   peer: Peer,
   Form(form): Form<ForgotForm>,
) -> Response {
   if check_post(&headers, &state.cfg, None, None).is_err() {
      return forbidden();
   }
   let now = state.clock.now();
   if let Err(secs) = state.limits().hit(&FORGOT, &ip_key(&headers, &peer), now) {
      return too_many(secs, "Too many requests. Try again later.");
   }
   let admin_email = state
      .db
      .call(|conn| {
         conn
            .query_row("SELECT email FROM admin WHERE id = 1", [], |r| {
               r.get::<_, String>(0)
            })
            .optional()
      })
      .await;
   let matched = match admin_email {
      Ok(Some(email)) => same_email(&email, &form.email),
      Ok(None) => false,
      Err(err) => {
         tracing::error!("admin: account lookup failed: {err}");
         return server_error();
      }
   };
   if matched {
      send_reset_link(&state, now).await;
   }
   html::message(
      StatusCode::OK,
      "Check your mail",
      "If this is the admin address, a link is on its way.",
   )
}

async fn send_reset_link(state: &AppState, now: i64) {
   let token = random_token();
   let hash = sha256_hex(token.as_bytes());
   let key = format!("reset-{hash}");
   let stored = state
      .db
      .call(move |conn| {
         conn.execute("DELETE FROM reset_token WHERE expires_at <= ?1", [now])?;
         conn.execute(
            "INSERT INTO reset_token (hash, expires_at) VALUES (?1, ?2)",
            params![hash, now + RESET_TTL],
         )
      })
      .await;
   if let Err(err) = stored {
      tracing::error!("admin: could not store a reset token: {err}");
      return;
   }
   let url = format!("{}/api/admin/reset/{token}", state.cfg.public_base_url);
   let (subject, text) = templates::password_reset(&url);
   if outbox::send_now(state, Recipient::Admin, &key, &subject, &text)
      .await
      .is_err()
   {
      tracing::warn!("admin: the password reset mail was not sent");
   }
}

fn reset_alive(conn: &Connection, hash: &str, now: i64) -> rusqlite::Result<bool> {
   conn
      .query_row(
         "SELECT 1 FROM reset_token WHERE hash = ?1 AND used_at IS NULL AND expires_at > ?2",
         params![hash, now],
         |_| Ok(()),
      )
      .optional()
      .map(|row| row.is_some())
}

fn link_gone() -> Response {
   html::message(
      StatusCode::NOT_FOUND,
      "Link not valid",
      "This link has expired or was already used. Ask for a new one on the sign-in page.",
   )
}

fn reset_form(token: &str, error: Option<&str>) -> Response {
   let body = format!(
      "<main class=\"narrow\">\n<h1>Choose a new password</h1>\n{}\
       <form method=\"post\" action=\"/api/admin/reset/{}\">\n\
       <label for=\"password\">New password</label>\n\
       <input id=\"password\" name=\"password\" type=\"password\" autocomplete=\"new-password\" minlength=\"12\" required>\n\
       <label for=\"password2\">The same again</label>\n\
       <input id=\"password2\" name=\"password2\" type=\"password\" autocomplete=\"new-password\" minlength=\"12\" required>\n\
       <p class=\"muted\">Use 12 characters or more. Every signed-in session ends.</p>\n\
       <button type=\"submit\">Set the password</button>\n</form>\n</main>",
      notice(error),
      escape(token)
   );
   html::page("Choose a new password", &body)
}

/// `GET /api/admin/reset/{token}`
pub async fn reset_page(State(state): State<AppState>, Path(token): Path<String>) -> Response {
   let hash = sha256_hex(token.as_bytes());
   let now = state.clock.now();
   match state
      .db
      .call(move |conn| reset_alive(conn, &hash, now))
      .await
   {
      Ok(true) => reset_form(&token, None),
      Ok(false) => link_gone(),
      Err(err) => {
         tracing::error!("admin: reset token lookup failed: {err}");
         server_error()
      }
   }
}

#[derive(Deserialize, Default)]
#[serde(default)]
pub struct ResetForm {
   password: String,
   password2: String,
}

/// `POST /api/admin/reset/{token}`: sets the password, uses up every reset link, ends every session.
pub async fn reset_submit(
   State(state): State<AppState>,
   headers: HeaderMap,
   Path(token): Path<String>,
   Form(form): Form<ResetForm>,
) -> Response {
   if check_post(&headers, &state.cfg, None, None).is_err() {
      return forbidden();
   }
   let hash = sha256_hex(token.as_bytes());
   let now = state.clock.now();
   let probe = hash.clone();
   match state
      .db
      .call(move |conn| reset_alive(conn, &probe, now))
      .await
   {
      Ok(true) => {}
      Ok(false) => return link_gone(),
      Err(err) => {
         tracing::error!("admin: reset token lookup failed: {err}");
         return server_error();
      }
   }
   if form.password != form.password2 {
      return reset_form(&token, Some("The passwords do not match."));
   }
   if check_password(&form.password).is_err() {
      return reset_form(
         &token,
         Some("The password must have at least 12 characters."),
      );
   }
   let password = form.password;
   let phc = match tokio::task::spawn_blocking(move || hash_password(&password)).await {
      Ok(Ok(phc)) => phc,
      _ => return server_error(),
   };
   let done = state
      .db
      .call(move |conn| -> rusqlite::Result<bool> {
         let tx = conn.transaction()?;
         let used = tx.execute(
            "UPDATE reset_token SET used_at = ?2 WHERE hash = ?1 AND used_at IS NULL AND expires_at > ?2",
            params![hash, now],
         )?;
         if used != 1 {
            return Ok(false);
         }
         tx.execute(
            "UPDATE reset_token SET used_at = ?1 WHERE used_at IS NULL",
            [now],
         )?;
         tx.execute("UPDATE admin SET password_hash = ?1 WHERE id = 1", [phc])?;
         tx.execute("DELETE FROM session", [])?;
         tx.commit()?;
         Ok(true)
      })
      .await;
   match done {
      Ok(true) => see_other(LOGIN),
      Ok(false) => link_gone(),
      Err(err) => {
         tracing::error!("admin: could not reset the password: {err}");
         server_error()
      }
   }
}

#[cfg(test)]
mod tests {
   use super::*;

   #[test]
   fn the_dummy_hash_costs_what_a_real_one_does() {
      let dummy = PasswordHash::new(DUMMY_HASH).unwrap();
      let real_phc = hash_password("correct horse battery").unwrap();
      let real = PasswordHash::new(&real_phc).unwrap();
      assert_eq!(dummy.algorithm, real.algorithm);
      assert_eq!(dummy.version, real.version);
      assert_eq!(dummy.params, real.params);
      assert_eq!(dummy.hash.map(|h| h.len()), real.hash.map(|h| h.len()));
      assert!(!verify_password("", DUMMY_HASH));
      assert!(verify_password("correct horse battery", &real_phc));
      assert!(!verify_password("correct horse batterY", &real_phc));
   }

   #[test]
   fn next_stays_in_the_admin_area() {
      for bad in [
         "https://evil.example/",
         "//evil.example",
         "/\\evil.example",
         "/api/admin/\\evil",
         "/api/admin//evil.example",
         "/api/admin/../x",
         "/api/admin/%2e%2E/x",
         "/api/admin/.%2e/x",
         "/api/admin/x\r\nSet-Cookie: a=b",
         "/api/admin/é",
         "/api/adminx",
         "",
      ] {
         assert_eq!(safe_next(bad), HOME, "{bad:?}");
      }
      for good in [
         "/api/admin/",
         "/api/admin/submissions/1",
         "/api/admin/?state=accepted",
      ] {
         assert_eq!(safe_next(good), good);
      }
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
