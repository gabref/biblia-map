//! Queues the mail about a submission: loads what the template needs. The contributor's receipt
//! link is never queued: mail that may carry it is queued as `ReceiptLink::Queued`, and the outbox
//! fills in the link, or keeps the variant without it, at send time.

use rusqlite::Connection;

use super::outbox::{self, Recipient};
use super::templates::{self, Mail, OwnerNotice, ReceiptLink};
use crate::config::Config;
use crate::store::{self, StoreError, Submission};
use crate::trust::Trust;

fn admin_url(cfg: &Config, id: i64) -> String {
   format!("{}/api/admin/submissions/{id}", cfg.public_base_url)
}

/// Stands for the owner's new-submission notice in a queued row. The outbox renders the notice
/// just before sending (`render_new_submission`), so it uses the trusted list of that moment.
pub const OWNER_NOTICE: &str = "\u{1}owner-notice\u{1}";

/// Queues the owner's notice of a new submission. Only a stand-in is stored: the outbox renders the
/// notice at send time, with the trusted list of that moment.
pub fn new_submission(
   conn: &Connection,
   _cfg: &Config,
   id: i64,
   key: &str,
   now: i64,
) -> Result<(), StoreError> {
   let reference: String = conn.query_row(
      "SELECT reference FROM submission WHERE id = ?1",
      [id],
      |r| r.get(0),
   )?;
   outbox::enqueue(
      conn,
      key,
      Some(id),
      Recipient::Owner,
      &format!("New research ({reference})"),
      OWNER_NOTICE,
      now,
   )?;
   Ok(())
}

/// The owner's notice of a new submission, with everything that was sent and the receipt link as
/// `ReceiptLink::Queued`. `None` when the submission is gone.
pub fn render_new_submission(
   conn: &Connection,
   cfg: &Config,
   id: i64,
) -> Result<Option<Mail>, StoreError> {
   let Some(sub) = store::load(conn, id)? else {
      return Ok(None);
   };
   let credit = store::credit_for(conn, id)?;
   let credit_name = credit
      .as_ref()
      .filter(|c| c.credited)
      .and_then(|c| c.name.as_deref());
   let admin_url = admin_url(cfg, id);
   let trust = Trust::load(conn, &cfg.public_base_url)?;
   Ok(Some(templates::new_submission(&OwnerNotice {
      reference: &sub.reference,
      kind: sub.kind,
      lang: sub.lang,
      title: sub.title.as_deref().unwrap_or_default(),
      existing_entry: sub.existing_entry.as_deref(),
      claim: sub.claim.as_deref().unwrap_or_default(),
      sources: &sub.sources,
      reasoning: sub.body.as_deref(),
      credit_name,
      email: sub.email.as_deref(),
      spam_score: sub.spam_score,
      spam_reasons: &sub.spam_reasons,
      receipt: ReceiptLink::Queued,
      admin_url: &admin_url,
      trust: &trust,
   })))
}

/// The owner's question, for the contributor.
pub fn question(
   conn: &Connection,
   sub: &Submission,
   question: &str,
   key: &str,
   now: i64,
) -> Result<(), StoreError> {
   let mail = templates::question_for_you(&sub.reference, sub.lang, question, ReceiptLink::Queued);
   outbox::enqueue_mail(conn, key, Some(sub.id), Recipient::Contributor, &mail, now)?;
   Ok(())
}

/// "Your research is on the timeline", for the contributor.
pub fn published(
   conn: &Connection,
   sub: &Submission,
   key: &str,
   now: i64,
) -> Result<(), StoreError> {
   let mail = templates::published(&sub.reference, sub.lang, ReceiptLink::Queued);
   outbox::enqueue_mail(conn, key, Some(sub.id), Recipient::Contributor, &mail, now)?;
   Ok(())
}

/// The owner's notice that the contributor answered, with the answer.
pub fn contributor_answered(
   conn: &Connection,
   cfg: &Config,
   sub: &Submission,
   answer: &str,
   key: &str,
   now: i64,
) -> Result<(), StoreError> {
   let mail = templates::contributor_answered(&sub.reference, answer, &admin_url(cfg, sub.id));
   outbox::enqueue_mail(conn, key, Some(sub.id), Recipient::Owner, &mail, now)?;
   Ok(())
}

/// The owner's reminder about a submission untouched for a year.
pub fn reminder(
   conn: &Connection,
   cfg: &Config,
   id: i64,
   reference: &str,
   key: &str,
   now: i64,
) -> Result<(), StoreError> {
   let mail = templates::reminder(reference, &admin_url(cfg, id));
   outbox::enqueue_mail(conn, key, Some(id), Recipient::Owner, &mail, now)?;
   Ok(())
}
