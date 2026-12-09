//! Queues the mail about a submission: loads what the template needs and decides whether the
//! contributor's receipt link can go in. The link itself is never queued, only
//! `outbox::RECEIPT_LINK`, which the outbox replaces at send time.

use rusqlite::Connection;

use super::outbox::{self, RECEIPT_LINK, Recipient};
use super::templates::{self, OwnerNotice};
use crate::config::Config;
use crate::store::{self, StoreError, Submission};

/// The placeholder when the link of `id` can be rebuilt now, else `None`.
fn receipt_placeholder(
   conn: &Connection,
   cfg: &Config,
   id: i64,
) -> Result<Option<&'static str>, StoreError> {
   Ok(store::receipt_token(conn, &cfg.receipt_key(), id)?.map(|_| RECEIPT_LINK))
}

fn admin_url(cfg: &Config, id: i64) -> String {
   format!("{}/api/admin/submissions/{id}", cfg.public_base_url)
}

/// The owner's notice of a new submission, with everything that was sent.
pub fn new_submission(
   conn: &Connection,
   cfg: &Config,
   id: i64,
   key: &str,
   now: i64,
) -> Result<(), StoreError> {
   let sub = store::load(conn, id)?.ok_or(StoreError::NotFound)?;
   let credit = store::credit_for(conn, id)?;
   let credit_name = credit
      .as_ref()
      .filter(|c| c.credited)
      .and_then(|c| c.name.as_deref());
   let admin_url = admin_url(cfg, id);
   let mail = templates::new_submission(&OwnerNotice {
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
      receipt_url: receipt_placeholder(conn, cfg, id)?,
      admin_url: &admin_url,
   });
   outbox::enqueue_mail(conn, key, Some(id), Recipient::Owner, &mail, now)?;
   Ok(())
}

/// The owner's question, for the contributor.
pub fn question(
   conn: &Connection,
   cfg: &Config,
   sub: &Submission,
   question: &str,
   key: &str,
   now: i64,
) -> Result<(), StoreError> {
   let link = receipt_placeholder(conn, cfg, sub.id)?;
   let mail = templates::question_for_you(&sub.reference, sub.lang, question, link);
   outbox::enqueue_mail(conn, key, Some(sub.id), Recipient::Contributor, &mail, now)?;
   Ok(())
}

/// "Your research is on the timeline", for the contributor.
pub fn published(
   conn: &Connection,
   cfg: &Config,
   sub: &Submission,
   key: &str,
   now: i64,
) -> Result<(), StoreError> {
   let link = receipt_placeholder(conn, cfg, sub.id)?;
   let mail = templates::published(&sub.reference, sub.lang, link);
   outbox::enqueue_mail(conn, key, Some(sub.id), Recipient::Contributor, &mail, now)?;
   Ok(())
}

/// The owner's notice that the contributor answered.
pub fn contributor_answered(
   conn: &Connection,
   cfg: &Config,
   sub: &Submission,
   key: &str,
   now: i64,
) -> Result<(), StoreError> {
   let mail = templates::contributor_answered(&sub.reference, &admin_url(cfg, sub.id));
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
