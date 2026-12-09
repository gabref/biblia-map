//! The outbox: mail is queued in the same transaction as the event that causes it and delivered
//! by a worker with retries and a global daily cap. Addresses are resolved at send time, so a
//! purged contributor address is never mailed.
//!
//! Rows never hold a private link: mail that carries the contributor's receipt link is queued with
//! `RECEIPT_LINK` in its place, next to a variant without the link (between `LINK_ON`, `LINK_OFF`
//! and `LINK_END`). Just before the hand-off to the mailer the link is rebuilt from
//! `CHALLENGE_SECRET`; when it cannot be (the secret changed), the mail goes out without it. A sent
//! row keeps the placeholder.

use std::time::Duration;

use rusqlite::{Connection, OptionalExtension, params};

use super::templates::Mail;
use super::{Email, MailError};
use crate::admin::html::escape;
use crate::config::Config;
use crate::http::AppState;

const DAY: i64 = 86_400;
const MAX_ATTEMPTS: i64 = 12;
const MAX_BACKOFF: i64 = 21_600;
const WORKER_TICK: Duration = Duration::from_secs(60);
/// What a reset mail's row keeps instead of the text, which holds the one-time link.
const RESET_PLACEHOLDER: &str = "[reset link]";
/// Stands for the contributor's receipt link in a queued mail (subject excepted). Validation refuses
/// control characters in anything a person types, so submitted text can never contain it.
pub const RECEIPT_LINK: &str = "\u{1}receipt-link\u{1}";
/// Start the part of a queued mail that carries `RECEIPT_LINK`.
pub const LINK_ON: &str = "\u{1}link-on\u{1}";
/// Ends that part and starts the one sent when the link cannot be rebuilt.
pub const LINK_OFF: &str = "\u{1}link-off\u{1}";
/// Ends the part without the link.
pub const LINK_END: &str = "\u{1}link-end\u{1}";

/// Keeps, of each `LINK_ON` … `LINK_OFF` … `LINK_END` group, the part with the link (`with_link`)
/// or the part without it, and drops the markers.
fn pick_variant(s: &str, with_link: bool) -> String {
   let mut out = String::with_capacity(s.len());
   let mut rest = s;
   while let Some(on) = rest.find(LINK_ON) {
      let after = &rest[on + LINK_ON.len()..];
      let (Some(off), Some(end)) = (after.find(LINK_OFF), after.find(LINK_END)) else {
         break;
      };
      if end < off {
         break;
      }
      out.push_str(&rest[..on]);
      out.push_str(if with_link {
         &after[..off]
      } else {
         &after[off + LINK_OFF.len()..end]
      });
      rest = &after[end + LINK_END.len()..];
   }
   out.push_str(rest);
   out
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Recipient {
   Owner,
   Contributor,
   Admin,
}

impl Recipient {
   fn as_str(self) -> &'static str {
      match self {
         Recipient::Owner => "owner",
         Recipient::Contributor => "contributor",
         Recipient::Admin => "admin",
      }
   }

   fn parse(s: &str) -> Option<Recipient> {
      match s {
         "owner" => Some(Recipient::Owner),
         "contributor" => Some(Recipient::Contributor),
         "admin" => Some(Recipient::Admin),
         _ => None,
      }
   }
}

/// What one `deliver_due` pass did.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Delivery {
   pub sent: u32,
   pub retried: u32,
   pub failed: u32,
   pub skipped: u32,
   /// Due mail left waiting because the daily cap was reached.
   pub capped: u32,
}

/// Queues a plain-text mail; a repeated `key` is ignored. Callers wake the worker with
/// `AppState::wake_outbox`.
pub fn enqueue(
   conn: &Connection,
   key: &str,
   submission_id: Option<i64>,
   recipient: Recipient,
   subject: &str,
   text: &str,
   now: i64,
) -> rusqlite::Result<()> {
   insert(
      conn,
      key,
      submission_id,
      recipient,
      subject,
      text,
      None,
      now,
   )
}

/// Queues a mail with its HTML part, like `enqueue`. Where it should carry the contributor's receipt
/// link, `mail` has `RECEIPT_LINK` instead, and `submission_id` names the submission.
pub fn enqueue_mail(
   conn: &Connection,
   key: &str,
   submission_id: Option<i64>,
   recipient: Recipient,
   mail: &Mail,
   now: i64,
) -> rusqlite::Result<()> {
   insert(
      conn,
      key,
      submission_id,
      recipient,
      &mail.subject,
      &mail.text,
      Some(&mail.html),
      now,
   )
}

#[allow(clippy::too_many_arguments)]
fn insert(
   conn: &Connection,
   key: &str,
   submission_id: Option<i64>,
   recipient: Recipient,
   subject: &str,
   text: &str,
   html: Option<&str>,
   now: i64,
) -> rusqlite::Result<()> {
   conn.execute(
      "INSERT OR IGNORE INTO email_outbox \
       (idempotency_key, submission_id, recipient, subject, text, html, created_at, next_attempt_at) \
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7)",
      params![key, submission_id, recipient.as_str(), subject, text, html, now],
   )?;
   Ok(())
}

/// Rows sent in the current UTC day, queued and immediate mail alike, against the global limit.
fn cap_reached(conn: &Connection, cfg: &Config, now: i64) -> rusqlite::Result<bool> {
   let start = now - now.rem_euclid(DAY);
   let sent: i64 = conn.query_row(
      "SELECT count(*) FROM email_outbox WHERE sent_at >= ?1 AND sent_at < ?2",
      [start, start + DAY],
      |r| r.get(0),
   )?;
   Ok(sent >= i64::from(cfg.global_daily_limit))
}

fn resolve_address(
   conn: &Connection,
   cfg: &Config,
   recipient: Recipient,
   submission_id: Option<i64>,
) -> rusqlite::Result<Option<String>> {
   Ok(match recipient {
      Recipient::Owner => Some(cfg.mail_to.clone()),
      Recipient::Admin => conn
         .query_row("SELECT email FROM admin WHERE id = 1", [], |r| r.get(0))
         .optional()?,
      Recipient::Contributor => match submission_id {
         None => None,
         Some(id) => conn
            .query_row("SELECT email FROM submission WHERE id = ?1", [id], |r| {
               r.get::<_, Option<String>>(0)
            })
            .optional()?
            .flatten(),
      },
   })
}

enum Sent<'a> {
   /// A queued row, by idempotency key.
   Queued(&'a str),
   /// A mail that was never queued (password reset): its sent row is created now, without the text.
   Immediate {
      key: &'a str,
      recipient: Recipient,
      subject: &'a str,
   },
}

fn record_sent(conn: &Connection, sent: Sent<'_>, now: i64) -> rusqlite::Result<()> {
   match sent {
      Sent::Queued(key) => conn.execute(
         "UPDATE email_outbox SET sent_at = ?2, attempts = attempts + 1, last_error = NULL \
          WHERE idempotency_key = ?1 AND sent_at IS NULL AND failed_at IS NULL",
         params![key, now],
      )?,
      Sent::Immediate {
         key,
         recipient,
         subject,
      } => conn.execute(
         "INSERT OR IGNORE INTO email_outbox \
          (idempotency_key, recipient, subject, text, created_at, attempts, next_attempt_at, sent_at) \
          VALUES (?1, ?2, ?3, ?4, ?5, 1, ?5, ?5)",
         params![key, recipient.as_str(), subject, RESET_PLACEHOLDER, now],
      )?,
   };
   Ok(())
}

/// Returns whether the mail was given up on (permanent error or too many attempts).
fn record_failure(
   conn: &Connection,
   key: &str,
   err: &MailError,
   now: i64,
) -> rusqlite::Result<bool> {
   let (MailError::Retry(msg) | MailError::Permanent(msg)) = err;
   let Some(attempts) = conn
      .query_row(
         "SELECT attempts FROM email_outbox WHERE idempotency_key = ?1 AND sent_at IS NULL AND failed_at IS NULL",
         [key],
         |r| r.get::<_, i64>(0),
      )
      .optional()?
   else {
      return Ok(false); // the row is gone or already settled; nothing to mark
   };
   let attempts = attempts + 1;
   let give_up = matches!(err, MailError::Permanent(_)) || attempts >= MAX_ATTEMPTS;
   let wait = (60_i64 << (attempts - 1).clamp(0, 20)).min(MAX_BACKOFF);
   conn.execute(
      "UPDATE email_outbox SET attempts = ?2, next_attempt_at = ?3, last_error = ?4, \
       failed_at = CASE WHEN ?5 THEN ?6 ELSE NULL END \
       WHERE idempotency_key = ?1 AND sent_at IS NULL AND failed_at IS NULL",
      params![key, attempts, now + wait, msg, give_up, now],
   )?;
   Ok(give_up)
}

enum Step {
   Idle,
   Skipped,
   Capped(u32),
   Send(Email),
}

fn next_step(conn: &Connection, cfg: &Config, now: i64) -> rusqlite::Result<Step> {
   let due =
      "FROM email_outbox WHERE sent_at IS NULL AND failed_at IS NULL AND next_attempt_at <= ?1";
   let row = conn
      .query_row(
         &format!(
            "SELECT id, recipient, submission_id, subject, text, idempotency_key {due} ORDER BY id LIMIT 1"
         ),
         [now],
         |r| {
            Ok((
               r.get::<_, i64>(0)?,
               r.get::<_, String>(1)?,
               r.get::<_, Option<i64>>(2)?,
               r.get::<_, String>(3)?,
               r.get::<_, String>(4)?,
               r.get::<_, String>(5)?,
            ))
         },
      )
      .optional()?;
   let Some((id, recipient, submission_id, subject, text, key)) = row else {
      return Ok(Step::Idle);
   };
   let address = Recipient::parse(&recipient)
      .map(|rc| resolve_address(conn, cfg, rc, submission_id))
      .transpose()?
      .flatten();
   let Some(to) = address else {
      conn.execute(
         "UPDATE email_outbox SET failed_at = ?2, last_error = 'no address' WHERE id = ?1",
         params![id, now],
      )?;
      return Ok(Step::Skipped);
   };
   if cap_reached(conn, cfg, now)? {
      let waiting: i64 = conn.query_row(&format!("SELECT count(*) {due}"), [now], |r| r.get(0))?;
      return Ok(Step::Capped(u32::try_from(waiting).unwrap_or(u32::MAX)));
   }
   Ok(Step::Send(Email {
      to,
      subject,
      text,
      html: None,
      idempotency_key: key,
   }))
}

/// Puts the receipt link of `submission_id` in place of `RECEIPT_LINK`, escaped in the HTML part,
/// or, when it cannot be rebuilt (see `store::receipt_token`), keeps the variant without it. `None`
/// only for a mail that has the placeholder but no variant without it.
fn fill_receipt_link(
   conn: &Connection,
   cfg: &Config,
   submission_id: Option<i64>,
   text: String,
   html: Option<String>,
) -> rusqlite::Result<Option<(String, Option<String>)>> {
   let marked = |s: &str| s.contains(RECEIPT_LINK) || s.contains(LINK_ON);
   if !marked(&text) && !html.as_deref().is_some_and(marked) {
      return Ok(Some((text, html)));
   }
   let token = match submission_id {
      None => None,
      Some(id) => crate::store::receipt_token(conn, &cfg.receipt_key(), id)?,
   };
   let text = pick_variant(&text, token.is_some());
   let html = html.map(|h| pick_variant(&h, token.is_some()));
   let Some(token) = token else {
      let left =
         text.contains(RECEIPT_LINK) || html.as_ref().is_some_and(|h| h.contains(RECEIPT_LINK));
      return Ok((!left).then_some((text, html)));
   };
   let url = format!("{}/research/status/{token}", cfg.public_base_url);
   let html = html.map(|h| h.replace(RECEIPT_LINK, &escape(&url)));
   Ok(Some((text.replace(RECEIPT_LINK, &url), html)))
}

/// Just before the hand-off to the mailer: reads the row again, with its submission and recipient,
/// in one short transaction. Mail whose row is gone or blanked, whose submission was erased or
/// purged since `next_step` chose it, or whose recipient has no address now, is not sent. The
/// message sent is the one read here, not the one `next_step` read.
fn confirm(conn: &mut Connection, cfg: &Config, key: &str, now: i64) -> rusqlite::Result<Step> {
   let tx = conn.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)?;
   let row = tx
      .query_row(
         "SELECT id, recipient, submission_id, subject, text, html FROM email_outbox \
          WHERE idempotency_key = ?1 AND sent_at IS NULL AND failed_at IS NULL",
         [key],
         |r| {
            Ok((
               r.get::<_, i64>(0)?,
               r.get::<_, String>(1)?,
               r.get::<_, Option<i64>>(2)?,
               r.get::<_, String>(3)?,
               r.get::<_, String>(4)?,
               r.get::<_, Option<String>>(5)?,
            ))
         },
      )
      .optional()?;
   let Some((id, recipient, submission_id, subject, text, html)) = row else {
      return Ok(Step::Skipped); // gone, or settled by someone else: nothing to mark
   };
   let erased = match submission_id {
      None => false,
      Some(sid) => tx
         .query_row(
            "SELECT content_purged_at IS NOT NULL FROM submission WHERE id = ?1",
            [sid],
            |r| r.get::<_, bool>(0),
         )
         .optional()?
         .unwrap_or(true),
   };
   let address = if erased || subject.is_empty() || text.is_empty() {
      None
   } else {
      Recipient::parse(&recipient)
         .map(|rc| resolve_address(&tx, cfg, rc, submission_id))
         .transpose()?
         .flatten()
   };
   let give_up = |tx: rusqlite::Transaction, reason: &str| -> rusqlite::Result<Step> {
      tx.execute(
         "UPDATE email_outbox SET failed_at = ?2, last_error = ?3 WHERE id = ?1",
         params![id, now, reason],
      )?;
      tx.commit()?;
      Ok(Step::Skipped)
   };
   let Some(to) = address else {
      return give_up(tx, "no address");
   };
   // The owner's new-submission notice is rendered now, with the trusted list of this moment, and
   // kept in the row (with the link placeholder only) like any other mail.
   let (subject, text, html) = if text == super::notices::OWNER_NOTICE {
      let rendered = match submission_id {
         None => None,
         Some(sid) => match super::notices::render_new_submission(&tx, cfg, sid) {
            Ok(mail) => mail,
            Err(crate::store::StoreError::Db(err)) => return Err(err),
            Err(_) => None,
         },
      };
      let Some(mail) = rendered else {
         return give_up(tx, "gone");
      };
      tx.execute(
         "UPDATE email_outbox SET subject = ?2, text = ?3, html = ?4 WHERE id = ?1",
         params![id, mail.subject, mail.text, mail.html],
      )?;
      (mail.subject, mail.text, Some(mail.html))
   } else {
      (subject, text, html)
   };
   let Some((text, html)) = fill_receipt_link(&tx, cfg, submission_id, text, html)? else {
      return give_up(tx, "no link");
   };
   let email = Email {
      to,
      subject,
      text,
      html,
      idempotency_key: key.to_owned(),
   };
   if has_leftover_marker(&email) {
      tracing::error!("outbox: mail {id} still has a template marker; not sent");
      return give_up(tx, MARKER_LEFT);
   }
   tx.commit()?;
   Ok(Step::Send(email))
}

const MARKER_LEFT: &str = "template marker left";

/// Whether a marker or placeholder (`RECEIPT_LINK`, the variant markers, the owner-notice stand-in)
/// is still in the mail. All are built on U+0001, which no typed text can hold, so a hit is a
/// template bug and the mail is never handed to the provider. (`RESET_PLACEHOLDER` is only written
/// to the row after the reset mail went out, and is plain text a contributor could type.)
fn has_leftover_marker(email: &Email) -> bool {
   let left = |s: &str| s.contains('\u{1}');
   left(&email.subject) || left(&email.text) || email.html.as_deref().is_some_and(left)
}

/// One pass over the mail that is due: sends until the queue is empty or the daily cap is hit.
pub async fn deliver_due(state: &AppState) -> Delivery {
   let mut d = Delivery::default();
   loop {
      let now = state.clock.now();
      let cfg = state.cfg.clone();
      let step = state.db.call(move |conn| next_step(conn, &cfg, now)).await;
      let chosen = match step {
         Ok(Step::Idle) => break,
         Ok(Step::Skipped) => {
            d.skipped += 1;
            continue;
         }
         Ok(Step::Capped(waiting)) => {
            d.capped = waiting;
            break;
         }
         Ok(Step::Send(chosen)) => chosen,
         Err(err) => {
            tracing::error!("outbox: database error: {err}");
            break;
         }
      };
      let key = chosen.idempotency_key;
      let cfg = state.cfg.clone();
      let now = state.clock.now();
      let email = match state
         .db
         .call(move |conn| confirm(conn, &cfg, &key, now))
         .await
      {
         Ok(Step::Send(email)) => email,
         Ok(_) => {
            d.skipped += 1;
            continue;
         }
         Err(err) => {
            tracing::error!("outbox: database error: {err}");
            break;
         }
      };
      let result = state.mailer.send(&email).await;
      let now = state.clock.now();
      let recorded = match result {
         Ok(()) => {
            d.sent += 1;
            let key = email.idempotency_key.clone();
            state
               .db
               .call(move |conn| record_sent(conn, Sent::Queued(&key), now))
               .await
         }
         Err(err) => state
            .db
            .call(move |conn| record_failure(conn, &email.idempotency_key, &err, now))
            .await
            .map(|gave_up| {
               if gave_up {
                  d.failed += 1;
               } else {
                  d.retried += 1;
               }
            }),
      };
      if let Err(err) = recorded {
         tracing::error!("outbox: could not record a send result: {err}");
         break;
      }
   }
   d
}

/// Sends at once, outside the queue (password reset). Counts against the same daily cap and leaves a
/// sent row holding the subject and a placeholder, never either part with its link.
pub async fn send_now(
   state: &AppState,
   recipient: Recipient,
   key: &str,
   mail: &Mail,
) -> Result<(), MailError> {
   let cfg = state.cfg.clone();
   let now = state.clock.now();
   let gate = state
      .db
      .call(move |conn| -> rusqlite::Result<Result<String, MailError>> {
         let Some(to) = resolve_address(conn, &cfg, recipient, None)? else {
            return Ok(Err(MailError::Permanent("no address".into())));
         };
         if cap_reached(conn, &cfg, now)? {
            return Ok(Err(MailError::Retry("daily cap reached".into())));
         }
         Ok(Ok(to))
      })
      .await
      .map_err(|_| MailError::Retry("database error".into()))??;
   let email = Email {
      to: gate,
      subject: mail.subject.clone(),
      text: mail.text.clone(),
      html: Some(mail.html.clone()),
      idempotency_key: key.to_owned(),
   };
   if has_leftover_marker(&email) {
      tracing::error!("outbox: a mail sent at once still has a template marker; not sent");
      return Err(MailError::Permanent(MARKER_LEFT.into()));
   }
   state.mailer.send(&email).await?;
   let (key, subject) = (key.to_owned(), mail.subject.clone());
   let now = state.clock.now();
   let recorded = state
      .db
      .call(move |conn| {
         record_sent(
            conn,
            Sent::Immediate {
               key: &key,
               recipient,
               subject: &subject,
            },
            now,
         )
      })
      .await;
   if let Err(err) = recorded {
      // The mail went out; only its record is missing.
      tracing::error!("outbox: could not record a sent mail: {err}");
   }
   Ok(())
}

/// Delivers every 60 seconds, or at once when `AppState::wake_outbox` is called. Needs a running runtime.
pub fn spawn_worker(state: AppState) {
   tokio::spawn(async move {
      loop {
         let d = deliver_due(&state).await;
         if d != Delivery::default() {
            tracing::info!(
               "outbox: sent {} retried {} failed {} skipped {} capped {}",
               d.sent,
               d.retried,
               d.failed,
               d.skipped,
               d.capped
            );
         }
         state.outbox_idled();
         tokio::select! {
            () = tokio::time::sleep(WORKER_TICK) => {},
            () = state.outbox_woken() => {},
         }
      }
   });
}

#[cfg(test)]
mod tests {
   use super::*;

   #[test]
   fn a_variant_is_picked_and_the_markers_dropped() {
      let s = format!(
         "a{LINK_ON}with {RECEIPT_LINK}{LINK_OFF}without{LINK_END}b{LINK_ON}1{LINK_OFF}2{LINK_END}"
      );
      assert_eq!(pick_variant(&s, true), format!("awith {RECEIPT_LINK}b1"));
      assert_eq!(pick_variant(&s, false), "awithoutb2");
      assert_eq!(pick_variant("plain", false), "plain");
   }

   use crate::db::Db;

   fn setup() -> (Db, Config) {
      let db = Db::open_in_memory().unwrap();
      db.with(|c| {
         c.execute(
            "INSERT INTO submission (id, ref_year, ref_seq, reference, created_at, updated_at, state, kind, lang, title, email,
                notice_version, licence_version)
             VALUES (1, 2026, 1, 'RS-2026-0001', 0, 0, 'received', 'person', 'it', 'Abraham', 'a@example.test', 'n', 'l')",
            [],
         )
         .unwrap();
         enqueue(c, "k1", Some(1), Recipient::Contributor, "Subject", "Body about Abraham", 0).unwrap();
      });
      (db, Config::for_tests())
   }

   fn chosen(db: &Db, cfg: &Config) -> String {
      match db.with(|c| next_step(c, cfg, 10).unwrap()) {
         Step::Send(email) => email.idempotency_key,
         _ => panic!("expected a mail to send"),
      }
   }

   fn confirmed(db: &Db, cfg: &Config, key: &str) -> Option<Email> {
      match db.with(|c| confirm(c, cfg, key, 10).unwrap()) {
         Step::Send(email) => Some(email),
         _ => None,
      }
   }

   #[test]
   fn a_mail_chosen_before_an_erasure_is_not_handed_over() {
      let (db, cfg) = setup();
      let key = chosen(&db, &cfg);
      assert!(confirmed(&db, &cfg, &key).is_some());
      db.with(|c| crate::store::withdraw(c, 1, crate::model::Actor::Owner, 5).unwrap());
      assert!(confirmed(&db, &cfg, &key).is_none());
   }

   #[test]
   fn a_mail_chosen_before_a_purge_or_an_address_removal_is_not_handed_over() {
      let (db, cfg) = setup();
      let key = chosen(&db, &cfg);
      db.with(|c| {
         c.execute("UPDATE submission SET email = NULL WHERE id = 1", [])
            .unwrap()
      });
      assert!(confirmed(&db, &cfg, &key).is_none());
      let failed: Option<i64> = db.with(|c| {
         c.query_row(
            "SELECT failed_at FROM email_outbox WHERE idempotency_key = 'k1'",
            [],
            |r| r.get(0),
         )
         .unwrap()
      });
      assert_eq!(failed, Some(10));

      let (db, cfg) = setup();
      let key = chosen(&db, &cfg);
      db.with(|c| {
         c.execute(
            "UPDATE submission SET content_purged_at = 5 WHERE id = 1",
            [],
         )
         .unwrap()
      });
      assert!(confirmed(&db, &cfg, &key).is_none());
   }

   #[test]
   fn a_row_blanked_after_it_was_chosen_is_not_sent() {
      let (db, cfg) = setup();
      let key = chosen(&db, &cfg);
      db.with(|c| {
         c.execute("UPDATE email_outbox SET subject = '', text = ''", [])
            .unwrap()
      });
      assert!(confirmed(&db, &cfg, &key).is_none());
   }
}
