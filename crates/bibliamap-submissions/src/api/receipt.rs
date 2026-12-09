//! The contributor's private link: view the receipt, answer a question, change the credit or the
//! address, withdraw. Whoever holds the token is the contributor; an unknown token, a withdrawn
//! one and one whose hash was removed all answer the same 404.

use std::net::SocketAddr;

use axum::Extension;
use axum::Json;
use axum::body::Bytes;
use axum::extract::rejection::BytesRejection;
use axum::extract::{ConnectInfo, Path, State};
use axum::http::{HeaderMap, StatusCode};
use chrono::DateTime;
use rusqlite::{Connection, TransactionBehavior, params};
use serde::Deserialize;
use serde_json::{Value, json};

use crate::crypto::new_credit_id;
use crate::http::{ApiError, AppState};
use crate::mail::outbox::{self, Recipient};
use crate::mail::templates;
use crate::model::{Actor, State as Phase};
use crate::ratelimit::{RECEIPT, client_key};
use crate::store::{self, StoreError};
use crate::validate::{check_answer, check_email, check_name};

type Peer = Option<Extension<ConnectInfo<SocketAddr>>>;

fn limit(state: &AppState, headers: &HeaderMap, peer: &Peer) -> Result<(), ApiError> {
   let key = client_key(
      headers,
      peer.as_ref().map(|Extension(ConnectInfo(addr))| addr.ip()),
   );
   state
      .limits()
      .hit(&RECEIPT, &key, state.clock.now())
      .map_err(ApiError::RateLimited)
}

fn read_body<T: serde::de::DeserializeOwned>(
   body: Result<Bytes, BytesRejection>,
) -> Result<T, ApiError> {
   let bytes = body.map_err(|rejection| {
      if rejection.status() == StatusCode::PAYLOAD_TOO_LARGE {
         ApiError::TooLarge
      } else {
         ApiError::code("invalid")
      }
   })?;
   serde_json::from_slice(&bytes).map_err(|_| ApiError::code("invalid"))
}

fn day(at: i64) -> String {
   DateTime::from_timestamp(at, 0).map_or_else(String::new, |t| t.format("%Y-%m-%d").to_string())
}

fn lookup(conn: &Connection, token: &str) -> Result<i64, StoreError> {
   store::find_by_receipt(conn, token)?.ok_or(StoreError::NotFound)
}

/// The receipt as the contributor sees it; spam shows as received and purged content as null.
fn receipt_json(conn: &Connection, id: i64) -> Result<Value, StoreError> {
   let sub = store::load(conn, id)?.ok_or(StoreError::NotFound)?;
   let questions: Vec<Value> = store::questions(conn, id)?
      .into_iter()
      .map(|q| json!({"at": day(q.at), "author": q.author.as_str(), "text": q.text}))
      .collect();
   let credit = store::credit_for(conn, id)?;
   let entries: Vec<String> = if sub.state == Phase::Published {
      sub.published_entries
         .as_deref()
         .and_then(|text| serde_json::from_str(text).ok())
         .unwrap_or_default()
   } else {
      Vec::new()
   };
   Ok(json!({
      "reference": sub.reference,
      "createdAt": day(sub.created_at),
      "title": sub.title,
      "kind": sub.kind.as_str(),
      "state": sub.state.public().as_str(),
      "rejectReason": if sub.state == Phase::Rejected { sub.reject_reason } else { None },
      "questions": questions,
      "publishedEntries": entries,
      "credit": {
         "credited": credit.as_ref().is_some_and(|c| c.credited),
         "name": credit.as_ref().and_then(|c| c.name.clone()),
         "proposedName": credit.as_ref().and_then(|c| c.proposed_name.clone()),
      },
      "hasEmail": sub.email.is_some(),
   }))
}

pub async fn view(
   State(state): State<AppState>,
   Path(token): Path<String>,
   headers: HeaderMap,
   peer: Peer,
) -> Result<Json<Value>, ApiError> {
   limit(&state, &headers, &peer)?;
   let receipt = state
      .db
      .call(move |conn| -> Result<Value, ApiError> {
         let id = lookup(conn, &token)?;
         Ok(receipt_json(conn, id)?)
      })
      .await?;
   Ok(Json(receipt))
}

#[derive(Deserialize)]
pub struct AnswerBody {
   text: String,
}

pub async fn answer(
   State(state): State<AppState>,
   Path(token): Path<String>,
   headers: HeaderMap,
   peer: Peer,
   body: Result<Bytes, BytesRejection>,
) -> Result<Json<Value>, ApiError> {
   limit(&state, &headers, &peer)?;
   let AnswerBody { text } = read_body(body)?;
   let text = check_answer(&text).map_err(|code| ApiError::field("text", code))?;
   if text.is_empty() {
      return Err(ApiError::field("text", "required"));
   }
   let now = state.clock.now();
   let base = state.cfg.public_base_url.clone();
   let receipt = state
      .db
      .call(move |conn| -> Result<Value, ApiError> {
         let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
         let id = lookup(&tx, &token)?;
         let sub = store::load(&tx, id)?.ok_or(StoreError::NotFound)?;
         if sub.state != Phase::NeedsInfo {
            return Err(ApiError::field("text", "not_allowed"));
         }
         store::add_question_in(&tx, id, Actor::Contributor, &text, now)?;
         let event = store::move_state_in(&tx, id, Phase::InReview, Actor::Contributor, now)?;
         let admin_url = format!("{base}/api/admin/submissions/{id}");
         let (subject, mail) = templates::contributor_answered(&sub.reference, &admin_url);
         outbox::enqueue(
            &tx,
            &format!("event-{event}"),
            Some(id),
            Recipient::Owner,
            &subject,
            &mail,
            now,
         )?;
         let receipt = receipt_json(&tx, id)?;
         tx.commit()?;
         Ok(receipt)
      })
      .await?;
   state.wake_outbox();
   Ok(Json(receipt))
}

#[derive(Deserialize)]
pub struct CreditBody {
   credited: bool,
   name: Option<String>,
}

pub async fn credit(
   State(state): State<AppState>,
   Path(token): Path<String>,
   headers: HeaderMap,
   peer: Peer,
   body: Result<Bytes, BytesRejection>,
) -> Result<Json<Value>, ApiError> {
   limit(&state, &headers, &peer)?;
   let CreditBody { credited, name } = read_body(body)?;
   let name = if credited {
      let raw = name.ok_or_else(|| ApiError::field("name", "name"))?;
      Some(check_name(&raw).map_err(|code| ApiError::field("name", code))?)
   } else {
      None
   };
   let now = state.clock.now();
   let receipt = state
      .db
      .call(move |conn| -> Result<Value, ApiError> {
         let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
         let id = lookup(&tx, &token)?;
         match (name, store::credit_for(&tx, id)?) {
            (None, _) => {
               tx.execute(
                  "UPDATE credit SET name = NULL, proposed_name = NULL, credited = 0 WHERE submission_id = ?1",
                  [id],
               )?;
            }
            (Some(name), Some(_)) => {
               tx.execute(
                  "UPDATE credit SET proposed_name = ?2, credited = 1 WHERE submission_id = ?1",
                  params![id, name],
               )?;
            }
            (Some(name), None) => {
               let credit_id = new_credit_id();
               tx.execute(
                  "INSERT INTO credit (id, submission_id, name, proposed_name, credited) VALUES (?1, ?2, NULL, ?3, 1)",
                  params![credit_id, id, name],
               )?;
               tx.execute(
                  "UPDATE submission SET contributor_id = ?2 WHERE id = ?1",
                  params![id, credit_id],
               )?;
            }
         }
         store::log_event(&tx, id, Actor::Contributor, "credit", now)?;
         let receipt = receipt_json(&tx, id)?;
         tx.commit()?;
         Ok(receipt)
      })
      .await?;
   Ok(Json(receipt))
}

/// Days after a decision that a stored address may stay (and be set).
const EMAIL_DAYS: i64 = 90;

pub async fn email(
   State(state): State<AppState>,
   Path(token): Path<String>,
   headers: HeaderMap,
   peer: Peer,
   body: Result<Bytes, BytesRejection>,
) -> Result<Json<Value>, ApiError> {
   limit(&state, &headers, &peer)?;
   let value: Value = read_body(body)?;
   // The key must be there: `null` clears the address, a missing key is a malformed request.
   let address = match value.get("email") {
      Some(Value::Null) => None,
      Some(Value::String(raw)) => {
         Some(check_email(raw).map_err(|code| ApiError::field("email", code))?)
      }
      _ => return Err(ApiError::code("invalid")),
   };
   let now = state.clock.now();
   let receipt = state
      .db
      .call(move |conn| -> Result<Value, ApiError> {
         let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
         let id = lookup(&tx, &token)?;
         let sub = store::load(&tx, id)?.ok_or(StoreError::NotFound)?;
         // Once the content is purged the address was deleted on purpose; it is not taken again.
         if address.is_some() && sub.content_purged_at.is_some() {
            return Err(ApiError::field("email", "not_allowed"));
         }
         // Nor after the 90 days maintenance clears addresses in: it would come back after the
         // sweep and sit in the next backup.
         let past_deadline = sub.state.is_decision()
            && sub
               .decided_at
               .is_some_and(|at| at < now - EMAIL_DAYS * 86_400);
         if address.is_some() && past_deadline {
            return Err(ApiError::field("email", "not_allowed"));
         }
         tx.execute(
            "UPDATE submission SET email = ?2 WHERE id = ?1",
            params![id, address],
         )?;
         store::log_event(&tx, id, Actor::Contributor, "email", now)?;
         let receipt = receipt_json(&tx, id)?;
         tx.commit()?;
         Ok(receipt)
      })
      .await?;
   Ok(Json(receipt))
}

pub async fn withdraw(
   State(state): State<AppState>,
   Path(token): Path<String>,
   headers: HeaderMap,
   peer: Peer,
) -> Result<Json<Value>, ApiError> {
   limit(&state, &headers, &peer)?;
   let now = state.clock.now();
   state
      .db
      .call(move |conn| -> Result<(), ApiError> {
         let id = lookup(conn, &token)?;
         store::withdraw(conn, id, Actor::Contributor, now)?;
         Ok(())
      })
      .await?;
   Ok(Json(json!({"withdrawn": true})))
}
