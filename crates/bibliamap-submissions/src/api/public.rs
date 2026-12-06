//! Endpoints anyone may read: the approved names of published contributors and who to ask about privacy.

use std::collections::{BTreeMap, BTreeSet};
use std::net::SocketAddr;

use axum::Extension;
use axum::Json;
use axum::extract::{ConnectInfo, Query, State};
use axum::http::{HeaderMap, HeaderValue, header};
use axum::response::{IntoResponse, Response};
use rusqlite::params_from_iter;
use serde::Deserialize;
use serde_json::json;

use crate::crypto::is_credit_id;
use crate::http::{ApiError, AppState};
use crate::ratelimit::{CONTRIBUTORS, client_key};

const MAX_IDS: usize = 100;

#[derive(Deserialize)]
pub struct ContributorsQuery {
   ids: Option<String>,
}

fn cached(max_age: u32, body: impl IntoResponse) -> Response {
   let mut res = body.into_response();
   res.headers_mut().insert(
      header::CACHE_CONTROL,
      HeaderValue::from_str(&format!("public, max-age={max_age}"))
         .unwrap_or_else(|_| HeaderValue::from_static("no-store")),
   );
   res
}

/// Names of credited, owner-approved contributors whose research is published. Ids that are
/// malformed or unknown are left out; only the first 100 are read.
pub async fn contributors(
   State(state): State<AppState>,
   Query(query): Query<ContributorsQuery>,
   headers: HeaderMap,
   peer: Option<Extension<ConnectInfo<SocketAddr>>>,
) -> Result<Response, ApiError> {
   let key = client_key(
      &headers,
      peer.as_ref().map(|Extension(ConnectInfo(addr))| addr.ip()),
   );
   state
      .limits()
      .hit(&CONTRIBUTORS, &key, state.clock.now())
      .map_err(ApiError::RateLimited)?;
   let ids: Vec<String> = query
      .ids
      .as_deref()
      .unwrap_or_default()
      .split(',')
      .take(MAX_IDS)
      .filter(|id| is_credit_id(id))
      .map(str::to_owned)
      .collect::<BTreeSet<_>>()
      .into_iter()
      .collect();
   let names: BTreeMap<String, String> = if ids.is_empty() {
      BTreeMap::new()
   } else {
      state
         .db
         .call(move |conn| -> Result<_, ApiError> {
            let marks = vec!["?"; ids.len()].join(",");
            let mut st = conn.prepare(&format!(
               "SELECT c.id, c.name FROM credit c JOIN submission s ON s.id = c.submission_id
                WHERE c.id IN ({marks}) AND c.credited = 1 AND c.name IS NOT NULL AND s.state = 'published'"
            ))?;
            let rows = st.query_map(params_from_iter(&ids), |r| Ok((r.get(0)?, r.get(1)?)))?;
            Ok(rows.collect::<Result<_, _>>()?)
         })
         .await?
   };
   Ok(cached(600, Json(names)))
}

pub async fn privacy_contact(State(state): State<AppState>) -> Response {
   cached(
      3600,
      Json(json!({
         "controller": state.cfg.controller_name,
         "contact": state.cfg.privacy_contact,
      })),
   )
}
