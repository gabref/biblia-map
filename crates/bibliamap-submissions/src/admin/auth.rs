//! The admin account and the login, logout, forgot-password and reset pages.

use std::net::SocketAddr;

use argon2::Argon2;
use argon2::password_hash::{PasswordHash, PasswordHasher, PasswordVerifier, SaltString};
use axum::extract::rejection::QueryRejection;
use axum::extract::{ConnectInfo, Path, Query, State};
use axum::http::{HeaderMap, HeaderValue, StatusCode, header};
use axum::response::{IntoResponse, Response};
use axum::{Extension, Form};
use rusqlite::{Connection, OptionalExtension, params};
use serde::Deserialize;

use super::html::{self, escape, forbidden, see_other, server_error};
use super::session::{AdminSession, CLEARED_COOKIE, HOME, LOGIN, check_post};
use crate::crypto::{ct_eq, random_token, sha256_hex};
use crate::http::AppState;
use crate::mail::{Recipient, outbox, templates};
use crate::ratelimit::{FORGOT, LOGIN_FAILURES, client_key};

pub const MIN_PASSWORD_CHARS: usize = 12;
/// Seconds a reset link works.
const RESET_TTL: i64 = 1_800;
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

fn too_many(secs: u64, text: &str) -> Response {
   let mut res = html::sign_in_message(StatusCode::TOO_MANY_REQUESTS, "Too many attempts", text);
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
      .map(|t| {
         format!(
            "<p class=\"banner banner--error\" role=\"alert\">{}</p>\n",
            escape(t)
         )
      })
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
   let inner = format!(
      "{}<form method=\"post\" action=\"/api/admin/login\">\n\
       <input type=\"hidden\" name=\"next\" value=\"{}\">\n\
       <div class=\"field\">\n<label for=\"email\">Email</label>\n\
       <input id=\"email\" name=\"email\" type=\"email\" autocomplete=\"username\" required>\n</div>\n\
       <div class=\"field\">\n<label for=\"password\">Password</label>\n\
       <input id=\"password\" name=\"password\" type=\"password\" autocomplete=\"current-password\" required>\n</div>\n\
       <button type=\"submit\" class=\"btn btn--primary btn--block\">Sign in</button>\n</form>\n",
      notice(error),
      escape(safe_next(next))
   );
   let body = html::auth_main(
      "Sign in",
      &inner,
      Some(("/api/admin/forgot", "Forgot the password?")),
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
   // Held over peek → verify → hit only.
   let turn = state.login_lock().lock().await;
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
   let checked = phc.clone();
   let verified = tokio::task::spawn_blocking(move || verify_password(&password, &checked))
      .await
      .unwrap_or(false);
   if !(email_ok && verified) {
      limits.hit(&LOGIN_FAILURES, &ip, now).ok();
      limits.hit(&LOGIN_FAILURES, ACCOUNT_KEY, now).ok();
      drop(turn);
      return login_form(StatusCode::OK, &next, Some("Wrong email or password."));
   }
   drop(turn);

   let cookie = match AdminSession::start(&state, now, phc).await {
      Ok(Some(cookie)) => cookie,
      // The password was replaced while this one was being checked: a failed login like any other.
      Ok(None) => {
         limits.hit(&LOGIN_FAILURES, &ip, now).ok();
         limits.hit(&LOGIN_FAILURES, ACCOUNT_KEY, now).ok();
         return login_form(StatusCode::OK, &next, Some("Wrong email or password."));
      }
      Err(err) => {
         tracing::error!("admin: could not create a session: {err}");
         return server_error();
      }
   };
   let mut res = see_other(&next);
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
   if let Err(err) = session.end(&state).await {
      tracing::error!("admin: could not end a session: {err}");
      return server_error();
   }
   let mut res = see_other(LOGIN);
   res.headers_mut()
      .insert(header::SET_COOKIE, HeaderValue::from_static(CLEARED_COOKIE));
   res
}

#[derive(Deserialize, Default)]
#[serde(default)]
pub struct ForgotForm {
   email: String,
}

/// `GET /api/admin/forgot`
pub async fn forgot_page() -> Response {
   let inner = "<p>Enter the admin address. If it matches, a link to choose a new password arrives by email. The link works once, for 30 minutes.</p>\n\
      <form method=\"post\" action=\"/api/admin/forgot\">\n\
      <div class=\"field\">\n<label for=\"email\">Email</label>\n\
      <input id=\"email\" name=\"email\" type=\"email\" autocomplete=\"username\" required>\n</div>\n\
      <button type=\"submit\" class=\"btn btn--primary btn--block\">Send the link</button>\n</form>\n";
   let body = html::auth_main(
      "Forgot the password",
      inner,
      Some(("/api/admin/login", "← Back to sign in")),
   );
   html::page("Forgot the password", &body)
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
   // On a match the link is stored and mailed after the answer, so the response time is the same
   // either way. At most 3 links an hour for the account across all addresses, so many addresses
   // cannot use up the daily mail cap; over that, nothing is sent and the answer stays the same.
   if matched && state.limits().hit(&FORGOT, ACCOUNT_KEY, now).is_ok() {
      let state = state.clone();
      tokio::spawn(async move { send_reset_link(&state, now).await });
   }
   html::sign_in_message(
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
   html::sign_in_message(
      StatusCode::NOT_FOUND,
      "Link not valid",
      "This link has expired or was already used. Ask for a new one on the sign-in page.",
   )
}

fn reset_form(token: &str, error: Option<&str>) -> Response {
   let inner = format!(
      "{}<form method=\"post\" action=\"/api/admin/reset/{}\">\n\
       <div class=\"field\">\n<label for=\"password\">New password</label>\n\
       <input id=\"password\" name=\"password\" type=\"password\" autocomplete=\"new-password\" minlength=\"12\" required aria-describedby=\"password-hint\">\n\
       <p class=\"hint\" id=\"password-hint\">12 characters or more.</p>\n</div>\n\
       <div class=\"field\">\n<label for=\"password2\">The same again</label>\n\
       <input id=\"password2\" name=\"password2\" type=\"password\" autocomplete=\"new-password\" minlength=\"12\" required>\n</div>\n\
       <button type=\"submit\" class=\"btn btn--primary btn--block\">Set the password</button>\n</form>\n\
       <p class=\"hint\">After this, every signed-in session ends and you sign in again with the new password.</p>\n",
      notice(error),
      escape(token)
   );
   let body = html::auth_main("Choose a new password", &inner, None);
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

/// `POST /api/admin/reset/{token}`: sets the password, uses up every reset link, ends every session,
/// and lifts the login lock of the account and of the address that reset it.
pub async fn reset_submit(
   State(state): State<AppState>,
   headers: HeaderMap,
   peer: Peer,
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
      Ok(true) => {
         let limits = state.limits();
         limits.clear(&LOGIN_FAILURES, ACCOUNT_KEY);
         limits.clear(&LOGIN_FAILURES, &ip_key(&headers, &peer));
         see_other(LOGIN)
      }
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
}
