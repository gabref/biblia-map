//! The submissions store: every statement that creates or changes a submission lives here.

use std::str::FromStr;

use chrono::{DateTime, Datelike};
use rusqlite::{Connection, OptionalExtension, Row, TransactionBehavior, params};
use serde::{Deserialize, Serialize};

use crate::crypto::{ReceiptKey, ct_eq, new_credit_id, receipt_nonce, sha256_hex};
use crate::model::{Actor, Basis, Kind, Lang, State, can_move};

#[derive(Debug, thiserror::Error)]
pub enum StoreError {
   #[error("submission not found")]
   NotFound,
   #[error("a move from {from} to {to} is not allowed")]
   BadMove { from: State, to: State },
   #[error(transparent)]
   Db(#[from] rusqlite::Error),
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SourceRow {
   pub basis: Basis,
   pub citation: String,
   pub link: Option<String>,
}

#[derive(Debug, Clone)]
pub struct NewSubmission {
   pub kind: Kind,
   pub title: String,
   pub existing_entry: Option<String>,
   pub claim: String,
   pub sources: Vec<SourceRow>,
   pub body: Option<String>,
   pub credit_name: Option<String>,
   pub email: Option<String>,
   pub lang: Lang,
   pub ip_hash: Option<String>,
   pub body_hash: Option<String>,
   pub spam_score: u32,
   pub spam_reasons: Vec<String>,
   pub state: State,
   pub notice_version: String,
   pub licence_version: String,
}

#[derive(Debug, Clone)]
pub struct Created {
   pub id: i64,
   pub reference: String,
   /// The receipt token, shown once; only its hash is stored (it can be derived again, see
   /// `receipt_token`).
   pub token: String,
   pub event_id: i64,
}

/// Every column. Personal fields are `None` (and the lists empty) once the content is purged.
#[derive(Debug, Clone)]
pub struct Submission {
   pub id: i64,
   pub ref_year: i32,
   pub ref_seq: u32,
   pub reference: String,
   pub created_at: i64,
   pub updated_at: i64,
   pub decided_at: Option<i64>,
   pub reminded_at: Option<i64>,
   pub content_purged_at: Option<i64>,
   pub state: State,
   pub kind: Kind,
   pub lang: Lang,
   pub title: Option<String>,
   pub existing_entry: Option<String>,
   pub claim: Option<String>,
   pub sources: Vec<SourceRow>,
   pub body: Option<String>,
   pub body_hash: Option<String>,
   pub email: Option<String>,
   pub ip_hash: Option<String>,
   pub spam_score: u32,
   pub spam_reasons: Vec<String>,
   pub notice_version: String,
   pub licence_version: String,
   pub receipt_hash: Option<String>,
   pub receipt_generation: i64,
   /// Mixed into the derived receipt token; `None` for rows from before derived tokens.
   pub receipt_nonce: Option<Vec<u8>>,
   pub contributor_id: Option<String>,
   pub published_entries: Option<String>,
   pub reject_reason: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Question {
   pub id: i64,
   pub submission_id: i64,
   pub at: i64,
   pub author: Actor,
   pub text: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Credit {
   pub id: String,
   pub submission_id: i64,
   pub name: Option<String>,
   pub proposed_name: Option<String>,
   pub credited: bool,
}

/// `RS-<year>-<seq>`, the sequence padded to at least four digits.
pub fn reference(year: i32, seq: u32) -> String {
   format!("RS-{year}-{seq:04}")
}

fn utc_year(now: i64) -> i32 {
   DateTime::from_timestamp(now, 0).map_or(1970, |t| t.year())
}

fn conversion_error<E: std::error::Error + Send + Sync + 'static>(
   col: usize,
   e: E,
) -> rusqlite::Error {
   rusqlite::Error::FromSqlConversionFailure(col, rusqlite::types::Type::Text, Box::new(e))
}

fn parse_col<T: FromStr>(row: &Row, col: &str) -> rusqlite::Result<T>
where
   T::Err: std::error::Error + Send + Sync + 'static,
{
   let idx = row.as_ref().column_index(col)?;
   let text: String = row.get(idx)?;
   text.parse().map_err(|e| conversion_error(idx, e))
}

fn json_col<T: serde::de::DeserializeOwned>(row: &Row, col: &str) -> rusqlite::Result<Vec<T>> {
   let idx = row.as_ref().column_index(col)?;
   let text: Option<String> = row.get(idx)?;
   match text {
      None => Ok(Vec::new()),
      Some(t) => serde_json::from_str(&t).map_err(|e| conversion_error(idx, e)),
   }
}

fn submission_from_row(row: &Row) -> rusqlite::Result<Submission> {
   Ok(Submission {
      id: row.get("id")?,
      ref_year: row.get("ref_year")?,
      ref_seq: row.get("ref_seq")?,
      reference: row.get("reference")?,
      created_at: row.get("created_at")?,
      updated_at: row.get("updated_at")?,
      decided_at: row.get("decided_at")?,
      reminded_at: row.get("reminded_at")?,
      content_purged_at: row.get("content_purged_at")?,
      state: parse_col(row, "state")?,
      kind: parse_col(row, "kind")?,
      lang: parse_col(row, "lang")?,
      title: row.get("title")?,
      existing_entry: row.get("existing_entry")?,
      claim: row.get("claim")?,
      sources: json_col(row, "sources")?,
      body: row.get("body")?,
      body_hash: row.get("body_hash")?,
      email: row.get("email")?,
      ip_hash: row.get("ip_hash")?,
      spam_score: row.get("spam_score")?,
      spam_reasons: json_col(row, "spam_reasons")?,
      notice_version: row.get("notice_version")?,
      licence_version: row.get("licence_version")?,
      receipt_hash: row.get("receipt_hash")?,
      receipt_generation: row.get("receipt_generation")?,
      receipt_nonce: row.get("receipt_nonce")?,
      contributor_id: row.get("contributor_id")?,
      published_entries: row.get("published_entries")?,
      reject_reason: row.get("reject_reason")?,
   })
}

fn log_move(
   conn: &Connection,
   id: i64,
   actor: Actor,
   from: Option<State>,
   to: State,
   now: i64,
) -> Result<i64, StoreError> {
   conn.execute(
      "INSERT INTO event (submission_id, at, actor, action, from_state, to_state) VALUES (?1, ?2, ?3, 'move', ?4, ?5)",
      params![id, now, actor.as_str(), from.map(State::as_str), to.as_str()],
   )?;
   Ok(conn.last_insert_rowid())
}

pub fn log_event(
   conn: &Connection,
   id: i64,
   actor: Actor,
   action: &str,
   now: i64,
) -> Result<i64, StoreError> {
   conn.execute(
      "INSERT INTO event (submission_id, at, actor, action) VALUES (?1, ?2, ?3, ?4)",
      params![id, now, actor.as_str(), action],
   )?;
   Ok(conn.last_insert_rowid())
}

pub fn insert_submission(
   conn: &mut Connection,
   key: &ReceiptKey,
   new: &NewSubmission,
   now: i64,
) -> Result<Created, StoreError> {
   let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
   let created = insert_submission_in(&tx, key, new, now)?;
   tx.commit()?;
   Ok(created)
}

/// Inserts inside the caller's transaction, which should be `Immediate` and which the caller commits.
pub fn insert_submission_in(
   tx: &rusqlite::Transaction,
   key: &ReceiptKey,
   new: &NewSubmission,
   now: i64,
) -> Result<Created, StoreError> {
   let year = utc_year(now);
   let seq: u32 = tx.query_row(
      "SELECT COALESCE(MAX(ref_seq), 0) + 1 FROM submission WHERE ref_year = ?1",
      [year],
      |r| r.get(0),
   )?;
   let reference = reference(year, seq);
   let credit_id = new_credit_id();
   let sources = serde_json::to_string(&new.sources).map_err(|e| conversion_error(0, e))?;
   let reasons = serde_json::to_string(&new.spam_reasons).map_err(|e| conversion_error(0, e))?;
   tx.execute(
      "INSERT INTO submission (ref_year, ref_seq, reference, created_at, updated_at, decided_at, state, kind, lang,
          title, existing_entry, claim, sources, body, body_hash, email, ip_hash, spam_score, spam_reasons,
          notice_version, licence_version, contributor_id)
       VALUES (?1, ?2, ?3, ?4, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21)",
      params![
         year,
         seq,
         reference,
         now,
         new.state.is_decision().then_some(now),
         new.state.as_str(),
         new.kind.as_str(),
         new.lang.as_str(),
         new.title,
         new.existing_entry,
         new.claim,
         sources,
         new.body,
         new.body_hash,
         new.email,
         new.ip_hash,
         new.spam_score,
         reasons,
         new.notice_version,
         new.licence_version,
         credit_id,
      ],
   )?;
   let id = tx.last_insert_rowid();
   // The token needs the id, so the hash is set in a second statement of the same transaction.
   let nonce = receipt_nonce();
   let token = key.token(id, 0, &nonce);
   tx.execute(
      "UPDATE submission SET receipt_hash = ?2, receipt_nonce = ?3 WHERE id = ?1",
      params![id, sha256_hex(token.as_bytes()), nonce],
   )?;
   tx.execute(
      "INSERT INTO credit (id, submission_id, name, proposed_name, credited) VALUES (?1, ?2, ?3, NULL, ?4)",
      params![credit_id, id, new.credit_name, new.credit_name.is_some()],
   )?;
   let event_id = log_move(tx, id, Actor::System, None, new.state, now)?;
   Ok(Created {
      id,
      reference,
      token,
      event_id,
   })
}

pub fn load(conn: &Connection, id: i64) -> Result<Option<Submission>, StoreError> {
   Ok(conn
      .query_row(
         "SELECT * FROM submission WHERE id = ?1",
         [id],
         submission_from_row,
      )
      .optional()?)
}

pub fn find_by_receipt(conn: &Connection, token: &str) -> Result<Option<i64>, StoreError> {
   Ok(conn
      .query_row(
         "SELECT id FROM submission WHERE receipt_hash = ?1",
         [sha256_hex(token.as_bytes())],
         |r| r.get(0),
      )
      .optional()?)
}

fn state_of(conn: &Connection, id: i64) -> Result<State, StoreError> {
   let text: Option<String> = conn
      .query_row("SELECT state FROM submission WHERE id = ?1", [id], |r| {
         r.get(0)
      })
      .optional()?;
   text
      .ok_or(StoreError::NotFound)?
      .parse()
      .map_err(|e| StoreError::Db(conversion_error(0, e)))
}

pub fn move_state(
   conn: &Connection,
   id: i64,
   to: State,
   actor: Actor,
   now: i64,
) -> Result<i64, StoreError> {
   let tx = conn.unchecked_transaction()?;
   let event = move_state_in(&tx, id, to, actor, now)?;
   tx.commit()?;
   Ok(event)
}

/// `move_state` inside the caller's transaction, which the caller commits.
pub fn move_state_in(
   tx: &Connection,
   id: i64,
   to: State,
   actor: Actor,
   now: i64,
) -> Result<i64, StoreError> {
   let from = state_of(tx, id)?;
   if !can_move(from, to, actor) {
      return Err(StoreError::BadMove { from, to });
   }
   tx.execute(
      "UPDATE submission SET state = ?2, updated_at = ?3, reminded_at = NULL,
          decided_at = CASE WHEN ?4 THEN ?3 WHEN ?5 THEN NULL ELSE decided_at END WHERE id = ?1",
      params![id, to.as_str(), now, to.is_decision(), from == State::Spam],
   )?;
   log_move(tx, id, actor, Some(from), to, now)
}

/// Records a question or answer. An owner question always restarts the "no answer" clock; the caller
/// makes the state move that goes with it.
pub fn add_question(
   conn: &Connection,
   id: i64,
   author: Actor,
   text: &str,
   now: i64,
) -> Result<i64, StoreError> {
   let tx = conn.unchecked_transaction()?;
   let question = add_question_in(&tx, id, author, text, now)?;
   tx.commit()?;
   Ok(question)
}

/// `add_question` inside the caller's transaction, which the caller commits.
pub fn add_question_in(
   tx: &Connection,
   id: i64,
   author: Actor,
   text: &str,
   now: i64,
) -> Result<i64, StoreError> {
   state_of(tx, id)?;
   tx.execute(
      "INSERT INTO question (submission_id, at, author, text) VALUES (?1, ?2, ?3, ?4)",
      params![id, now, author.as_str(), text],
   )?;
   let question = tx.last_insert_rowid();
   if author == Actor::Owner {
      tx.execute(
         "UPDATE submission SET updated_at = ?2 WHERE id = ?1",
         params![id, now],
      )?;
   }
   Ok(question)
}

pub fn questions(conn: &Connection, id: i64) -> Result<Vec<Question>, StoreError> {
   let mut st = conn.prepare(
      "SELECT id, submission_id, at, author, text FROM question WHERE submission_id = ?1 ORDER BY at, id",
   )?;
   let rows = st.query_map([id], |r| {
      Ok(Question {
         id: r.get(0)?,
         submission_id: r.get(1)?,
         at: r.get(2)?,
         author: parse_col(r, "author")?,
         text: r.get(4)?,
      })
   })?;
   Ok(rows.collect::<Result<_, _>>()?)
}

pub fn credit_for(conn: &Connection, submission_id: i64) -> Result<Option<Credit>, StoreError> {
   Ok(conn
      .query_row(
         "SELECT id, submission_id, name, proposed_name, credited FROM credit WHERE submission_id = ?1",
         [submission_id],
         |r| {
            Ok(Credit {
               id: r.get(0)?,
               submission_id: r.get(1)?,
               name: r.get(2)?,
               proposed_name: r.get(3)?,
               credited: r.get(4)?,
            })
         },
      )
      .optional()?)
}

/// The receipt token of submission `id`, derived again from `key` and its generation. `None` when
/// there is no receipt hash (withdrawn, erased or aged out) or no nonce, or the derived token does
/// not match the hash: a row from before tokens were derived, or a `CHALLENGE_SECRET` rotated since.
pub fn receipt_token(
   conn: &Connection,
   key: &ReceiptKey,
   id: i64,
) -> rusqlite::Result<Option<String>> {
   type Row = (Option<String>, i64, Option<Vec<u8>>);
   let row: Option<Row> = conn
      .query_row(
         "SELECT receipt_hash, receipt_generation, receipt_nonce FROM submission WHERE id = ?1",
         [id],
         |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
      )
      .optional()?;
   let Some((Some(hash), generation, Some(nonce))) = row else {
      return Ok(None);
   };
   let token = key.token(id, generation, &nonce);
   Ok(ct_eq(sha256_hex(token.as_bytes()).as_bytes(), hash.as_bytes()).then_some(token))
}

/// The owner's "New receipt link" (spec §5.4): the next generation's token replaces the stored
/// hash, so the old link stops working, and a `receipt` event is logged. A row from before derived
/// tokens gets its nonce here. The token is returned once and only its hash is stored. `None` when there is no receipt hash (withdrawn, erased or aged
/// out): a link never comes back.
pub fn reissue_receipt(
   conn: &mut Connection,
   key: &ReceiptKey,
   id: i64,
   now: i64,
) -> Result<Option<String>, StoreError> {
   let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
   let bumped: Option<(i64, Vec<u8>)> = tx
      .query_row(
         "UPDATE submission SET receipt_generation = receipt_generation + 1,
             receipt_nonce = COALESCE(receipt_nonce, ?2)
          WHERE id = ?1 AND receipt_hash IS NOT NULL RETURNING receipt_generation, receipt_nonce",
         params![id, receipt_nonce()],
         |r| Ok((r.get(0)?, r.get(1)?)),
      )
      .optional()?;
   let Some((generation, nonce)) = bumped else {
      state_of(&tx, id)?;
      return Ok(None);
   };
   let token = key.token(id, generation, &nonce);
   tx.execute(
      "UPDATE submission SET receipt_hash = ?2 WHERE id = ?1",
      params![id, sha256_hex(token.as_bytes())],
   )?;
   log_event(&tx, id, Actor::Owner, "receipt", now)?;
   tx.commit()?;
   Ok(Some(token))
}

/// Blanks everything a person typed or that identifies them, the owner's free-text rejection reason
/// included (only the system's fixed reasons stay); keeps the tombstone, the receipt hash and the
/// credit row.
pub fn purge_content(conn: &Connection, id: i64, now: i64) -> Result<(), StoreError> {
   let tx = conn.unchecked_transaction()?;
   purge_in(&tx, id, now)?;
   tx.commit()?;
   Ok(())
}

/// `purge_content` inside the caller's transaction, which the caller commits.
pub fn purge_content_in(conn: &Connection, id: i64, now: i64) -> Result<(), StoreError> {
   purge_in(conn, id, now)
}

fn purge_in(conn: &Connection, id: i64, now: i64) -> Result<(), StoreError> {
   let changed = conn.execute(
      "UPDATE submission SET title = NULL, existing_entry = NULL, claim = NULL, sources = NULL, body = NULL,
          body_hash = NULL, email = NULL, ip_hash = NULL, spam_reasons = NULL, content_purged_at = ?2,
          reject_reason = CASE WHEN reject_reason IN ('no answer', 'expired') THEN reject_reason END
       WHERE id = ?1",
      params![id, now],
   )?;
   if changed == 0 {
      return Err(StoreError::NotFound);
   }
   conn.execute("DELETE FROM question WHERE submission_id = ?1", [id])?;
   // Mail about this submission quotes what was typed: unsent mail goes, sent or failed rows keep
   // only their key, recipient and timestamps (the daily cap and the accounting still need them).
   conn.execute(
      "DELETE FROM email_outbox WHERE submission_id = ?1 AND sent_at IS NULL AND failed_at IS NULL",
      [id],
   )?;
   conn.execute(
      "UPDATE email_outbox SET subject = '', text = '', html = NULL WHERE submission_id = ?1",
      [id],
   )?;
   Ok(())
}

/// The contributor's withdrawal and the owner's "Delete personal data". It skips `can_move`: the
/// owner may erase from any state. Spam stays `spam`, so the spammer is never told.
pub fn withdraw(conn: &Connection, id: i64, actor: Actor, now: i64) -> Result<(), StoreError> {
   let tx = conn.unchecked_transaction()?;
   let from = state_of(&tx, id)?;
   purge_in(&tx, id, now)?;
   tx.execute(
      "UPDATE submission SET receipt_hash = NULL, contributor_id = NULL WHERE id = ?1",
      [id],
   )?;
   tx.execute("DELETE FROM credit WHERE submission_id = ?1", [id])?;
   log_event(&tx, id, actor, "erase", now)?;
   if from != State::Spam {
      tx.execute(
         "UPDATE submission SET state = 'withdrawn', decided_at = ?2, updated_at = ?2 WHERE id = ?1",
         params![id, now],
      )?;
      log_move(&tx, id, actor, Some(from), State::Withdrawn, now)?;
   }
   tx.commit()?;
   Ok(())
}
