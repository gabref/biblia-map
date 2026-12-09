//! The public submit endpoints: a proof-of-work challenge and the submission itself.

use std::net::SocketAddr;

use axum::Extension;
use axum::Json;
use axum::body::Bytes;
use axum::extract::rejection::BytesRejection;
use axum::extract::{ConnectInfo, State};
use axum::http::{HeaderMap, StatusCode};
use chrono::DateTime;
use rusqlite::{Connection, OptionalExtension, TransactionBehavior, params};
use serde::{Deserialize, Serialize};

use crate::challenge::{self, Challenge, PowCheck, PowSolution};
use crate::crypto::hmac_hex;
use crate::http::{ApiError, AppState};
use crate::mail::outbox::{self, Recipient};
use crate::mail::templates;
use crate::model::State as Phase;
use crate::ratelimit::{CHALLENGE, SUBMIT_DAY, SUBMIT_HOUR, client_key};
use crate::spam;
use crate::store::{self, NewSubmission, StoreError};
use crate::validate::{
   CleanSubmission, LICENCE_VERSION, NOTICE_VERSION, SubmissionForm, validate_form,
};

/// Answers faster than this after the challenge was issued are not typed by a person (seconds).
const MIN_FILL_SECS: i64 = 5;
/// How long a copied body keeps counting as a duplicate (seconds).
const DUPLICATE_WINDOW: i64 = 30 * 86_400;
const DAY: i64 = 86_400;

#[derive(Debug, Deserialize)]
pub struct SubmitRequest {
   #[serde(flatten)]
   pub form: SubmissionForm,
   /// The honeypot: real visitors never see this field.
   pub website: Option<String>,
   pub pow: PowSolution,
}

#[derive(Debug, Serialize)]
pub struct Accepted {
   pub reference: String,
   pub token: String,
}

fn peer_of(peer: &Option<Extension<ConnectInfo<SocketAddr>>>) -> Option<std::net::IpAddr> {
   peer.as_ref().map(|Extension(ConnectInfo(addr))| addr.ip())
}

pub async fn challenge(
   State(state): State<AppState>,
   headers: HeaderMap,
   peer: Option<Extension<ConnectInfo<SocketAddr>>>,
) -> Result<Json<Challenge>, ApiError> {
   let now = state.clock.now();
   let key = client_key(&headers, peer_of(&peer));
   state
      .limits()
      .hit(&CHALLENGE, &key, now)
      .map_err(ApiError::RateLimited)?;
   Ok(Json(challenge::issue(
      state.cfg.challenge_secret.expose().as_bytes(),
      state.cfg.pow_max_number,
      now,
   )))
}

pub async fn submit(
   State(state): State<AppState>,
   headers: HeaderMap,
   peer: Option<Extension<ConnectInfo<SocketAddr>>>,
   body: Result<Bytes, BytesRejection>,
) -> Result<(StatusCode, Json<Accepted>), ApiError> {
   let now = state.clock.now();
   let client = client_key(&headers, peer_of(&peer));
   let rules = [SUBMIT_HOUR, SUBMIT_DAY];
   for rule in &rules {
      state
         .limits()
         .peek(rule, &client, now)
         .map_err(ApiError::RateLimited)?;
   }

   let bytes = body.map_err(|rejection| {
      if rejection.status() == StatusCode::PAYLOAD_TOO_LARGE {
         ApiError::TooLarge
      } else {
         ApiError::code("invalid")
      }
   })?;
   let request: SubmitRequest =
      serde_json::from_slice(&bytes).map_err(|_| ApiError::code("invalid"))?;
   let SubmitRequest { form, website, pow } = request;

   let clean = validate_form(form).map_err(ApiError::Fields)?;

   let issued_at =
      match challenge::verify(state.cfg.challenge_secret.expose().as_bytes(), &pow, now) {
         PowCheck::Ok { issued_at } => issued_at,
         PowCheck::Invalid => return Err(ApiError::field("pow", "pow")),
         PowCheck::Expired => return Err(ApiError::field("pow", "reload")),
      };
   if !state.challenges().first_use(&pow.challenge, now) {
      return Err(ApiError::field("pow", "reload"));
   }

   let mut reasons = Vec::new();
   if website.is_some_and(|w| !w.is_empty()) {
      reasons.push("honeypot".to_owned());
   }
   if now - issued_at < MIN_FILL_SECS {
      reasons.push("too fast".to_owned());
   }

   let site_host = state
      .cfg
      .public_base_url
      .split_once("://")
      .map_or(state.cfg.public_base_url.as_str(), |(_, rest)| rest)
      .split(['/', ':'])
      .next()
      .unwrap_or_default()
      .to_owned();
   state
      .limits()
      .hit_all(&rules, &client, now)
      .map_err(ApiError::RateLimited)?;
   let cfg = state.cfg.clone();
   let created = state
      .db
      .call(move |conn| record(conn, &cfg, &site_host, &client, clean, reasons, now))
      .await?;
   if created.1 != Phase::Spam {
      state.wake_outbox();
   }
   Ok((
      StatusCode::ACCEPTED,
      Json(Accepted {
         reference: created.0.reference,
         token: created.0.token,
      }),
   ))
}

/// Scores, stores and (unless it is spam) queues the owner's notice, all on one connection.
fn record(
   conn: &mut Connection,
   cfg: &crate::config::Config,
   site_host: &str,
   client: &str,
   clean: CleanSubmission,
   mut reasons: Vec<String>,
   now: i64,
) -> Result<(store::Created, Phase), StoreError> {
   let ip_hash = hmac_hex(&ip_key(conn, now)?, client.as_bytes());
   let body_hash = spam::body_hash(&clean);
   let duplicate: bool = conn.query_row(
      "SELECT EXISTS(SELECT 1 FROM submission WHERE body_hash = ?1 AND state != 'withdrawn' AND created_at >= ?2)",
      params![body_hash, now - DUPLICATE_WINDOW],
      |r| r.get(0),
   )?;
   let verdict = spam::score(&clean, site_host, duplicate);
   let flagged = !reasons.is_empty() || verdict.spam;
   reasons.extend(verdict.reasons);
   let state = if flagged {
      Phase::Spam
   } else {
      Phase::Received
   };
   let new = NewSubmission {
      kind: clean.kind,
      title: clean.title.clone(),
      existing_entry: clean.existing_entry,
      claim: clean.claim,
      sources: clean.sources,
      body: clean.reasoning,
      credit_name: clean.credit_name,
      email: clean.email,
      lang: clean.lang,
      ip_hash: Some(ip_hash),
      body_hash: Some(body_hash),
      spam_score: verdict.score,
      spam_reasons: reasons,
      state,
      notice_version: NOTICE_VERSION.to_owned(),
      licence_version: LICENCE_VERSION.to_owned(),
   };
   let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
   let created = store::insert_submission_in(&tx, &cfg.receipt_key(), &new, now)?;
   if state != Phase::Spam {
      let admin_url = format!(
         "{}/api/admin/submissions/{}",
         cfg.public_base_url, created.id
      );
      let (subject, text) =
         templates::new_submission(&created.reference, new.kind, &clean.title, &admin_url);
      outbox::enqueue(
         &tx,
         &format!("event-{}", created.event_id),
         Some(created.id),
         Recipient::Owner,
         &subject,
         &text,
         now,
      )?;
   }
   tx.commit()?;
   Ok((created, state))
}

/// Today's key for hashing client addresses; made with 32 random bytes on first use.
/// Yesterday's key is never needed again, so old hashes cannot be linked to an address.
fn ip_key(conn: &Connection, now: i64) -> Result<Vec<u8>, rusqlite::Error> {
   let day = DateTime::from_timestamp(now - now.rem_euclid(DAY), 0)
      .map_or_else(String::new, |t| t.format("%Y-%m-%d").to_string());
   let existing: Option<Vec<u8>> = conn
      .query_row("SELECT key FROM ip_key WHERE day = ?1", [&day], |r| {
         r.get(0)
      })
      .optional()?;
   if let Some(key) = existing {
      return Ok(key);
   }
   let mut key = vec![0u8; 32];
   getrandom::fill(&mut key).expect("the operating system provides random bytes");
   conn.execute(
      "INSERT OR IGNORE INTO ip_key (day, key) VALUES (?1, ?2)",
      params![day, key],
   )?;
   conn.query_row("SELECT key FROM ip_key WHERE day = ?1", [&day], |r| {
      r.get(0)
   })
}
