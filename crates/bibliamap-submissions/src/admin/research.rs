//! Server-side research ticks. Checklist data is joined in the browser, never in the store.

use axum::Json;
use axum::extract::{FromRequestParts, State};
use axum::http::{HeaderValue, StatusCode, header, request::Parts};
use axum::response::{IntoResponse, Response};
use rusqlite::{Connection, OptionalExtension, params};
use serde::{Deserialize, Serialize};

use super::{AdminSession, check_post, html};
use crate::{http::AppState, trust::log_admin_event};

const RESEARCH_HTML: &str = include_str!("research.html");
const RESEARCH_JS: &str = include_str!("research.js");

fn valid_id(id: &str) -> bool {
   let slug = id.strip_prefix("article:").unwrap_or(id).as_bytes();
   let alnum = |b: u8| b.is_ascii_lowercase() || b.is_ascii_digit();
   matches!(slug, [first, rest @ ..] if alnum(*first)
      && rest.len() <= 110 && rest.iter().all(|&b| alnum(b) || b == b'-'))
}

pub(super) struct Csrf;

impl FromRequestParts<AppState> for Csrf {
   type Rejection = Response;

   async fn from_request_parts(parts: &mut Parts, state: &AppState) -> Result<Self, Response> {
      let session = AdminSession::from_request_parts(parts, state).await?;
      let mut headers = parts.headers.get_all("x-csrf").iter();
      let token = match (headers.next(), headers.next()) {
         (Some(header), None) => header.to_str().ok(),
         _ => None,
      };
      check_post(&parts.headers, &state.cfg, token, Some(&session))
         .map_err(|_| html::forbidden())?;
      Ok(Self)
   }
}

fn stored_by(conn: &Connection) -> rusqlite::Result<String> {
   Ok(conn
      .query_row(
         "SELECT value FROM research_setting WHERE key = 'by'",
         [],
         |row| row.get(0),
      )
      .optional()?
      .unwrap_or_default())
}

fn db_error(err: rusqlite::Error) -> Response {
   tracing::error!("admin: research checklist database error: {err}");
   html::server_error()
}

pub(super) async fn page(State(state): State<AppState>, session: AdminSession) -> Response {
   let by = match state.db.call(|conn| stored_by(conn)).await {
      Ok(by) => by,
      Err(err) => return db_error(err),
   };
   let body = format!(
      "{}\n<main id=\"research\" data-csrf=\"{}\" data-by=\"{}\" class=\"page page--list\">\n{RESEARCH_HTML}\n</main>",
      html::admin_bar(&session.csrf, &session.email, html::Section::Research),
      html::escape(&session.csrf),
      html::escape(&by),
   );
   let mut res = html::page_with_head(
      "Research checklist",
      "<script src=\"/api/admin/research.js\" defer></script>\n",
      &body,
   );
   res.headers_mut().insert(
      header::CONTENT_SECURITY_POLICY,
      HeaderValue::from_str(&format!(
         "{}; script-src 'self'; connect-src 'self'",
         html::CSP
      ))
      .expect("static research CSP"),
   );
   res.headers_mut()
      .insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
   res
}

pub(super) async fn script() -> Response {
   (
      [(header::CONTENT_TYPE, "text/javascript; charset=utf-8")],
      RESEARCH_JS,
   )
      .into_response()
}

#[derive(Serialize)]
struct Marks {
   ids: Vec<String>,
   by: String,
}

pub(super) async fn marks(State(state): State<AppState>) -> Response {
   let result = state
      .db
      .call(|conn| -> rusqlite::Result<_> {
         let ids = conn
            .prepare("SELECT id FROM research_mark ORDER BY id")?
            .query_map([], |row| row.get(0))?
            .collect::<Result<_, _>>()?;
         Ok(Marks {
            ids,
            by: stored_by(conn)?,
         })
      })
      .await;
   match result {
      Ok(marks) => ([(header::CACHE_CONTROL, "no-store")], Json(marks)).into_response(),
      Err(err) => db_error(err),
   }
}

#[derive(Deserialize)]
pub(super) struct Mark {
   id: String,
   on: bool,
}

pub(super) async fn mark(
   State(state): State<AppState>,
   _: Csrf,
   Json(mark): Json<Mark>,
) -> Response {
   if !valid_id(&mark.id) {
      return StatusCode::BAD_REQUEST.into_response();
   }
   let now = state.clock.now();
   finish(
      state
         .db
         .call(move |conn| {
            let tx = conn.transaction()?;
            let (changed, action) = if mark.on {
               (tx.execute(
            "INSERT INTO research_mark (id, marked_at) VALUES (?1, ?2) ON CONFLICT(id) DO NOTHING",
            params![mark.id, now],
         )?, "research_mark_on")
            } else {
               (
                  tx.execute("DELETE FROM research_mark WHERE id = ?1", [&mark.id])?,
                  "research_mark_off",
               )
            };
            if changed != 0 {
               log_admin_event(&tx, action, Some(&mark.id), now)?;
            }
            tx.commit()
         })
         .await,
   )
}

#[derive(Deserialize)]
pub(super) struct Forget {
   ids: Vec<String>,
}

pub(super) async fn forget(
   State(state): State<AppState>,
   _: Csrf,
   Json(body): Json<Forget>,
) -> Response {
   if !body.ids.iter().all(|id| valid_id(id)) {
      return StatusCode::BAD_REQUEST.into_response();
   }
   let now = state.clock.now();
   finish(
      state
         .db
         .call(move |conn| {
            let tx = conn.transaction()?;
            {
               let mut delete = tx.prepare("DELETE FROM research_mark WHERE id = ?1")?;
               for id in body.ids {
                  if delete.execute([&id])? != 0 {
                     log_admin_event(&tx, "research_mark_forget", Some(&id), now)?;
                  }
               }
            }
            tx.commit()
         })
         .await,
   )
}

#[derive(Deserialize)]
pub(super) struct By {
   by: String,
}

pub(super) async fn by(State(state): State<AppState>, _: Csrf, Json(body): Json<By>) -> Response {
   let by = body.by.trim();
   // Match the browser's Cc and Bidi_Control checks before trimming.
   if !(1..=80).contains(&by.chars().count())
      || body.by.chars().any(|c| {
         c.is_control()
            || matches!(c, '\u{061c}' | '\u{200e}'..='\u{200f}' | '\u{202a}'..='\u{202e}' | '\u{2066}'..='\u{2069}')
      })
   {
      return StatusCode::BAD_REQUEST.into_response();
   }
   let by = by.to_owned();
   let now = state.clock.now();
   finish(
      state
         .db
         .call(move |conn| {
            let tx = conn.transaction()?;
            let changed = tx.execute(
               "INSERT INTO research_setting (key, value) VALUES ('by', ?1)
          ON CONFLICT(key) DO UPDATE SET value = excluded.value WHERE value != excluded.value",
               [by],
            )?;
            if changed != 0 {
               log_admin_event(&tx, "research_by", None, now)?;
            }
            tx.commit()
         })
         .await,
   )
}

fn finish(result: rusqlite::Result<()>) -> Response {
   match result {
      Ok(()) => StatusCode::NO_CONTENT.into_response(),
      Err(err) => db_error(err),
   }
}
