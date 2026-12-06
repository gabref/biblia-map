//! Hourly upkeep: retention of personal data, stale-item moves, reminders, expired sessions and
//! outbox rows, and the daily database backup.

use std::path::{Path, PathBuf};
use std::time::Duration;

use chrono::{DateTime, Days, NaiveDate};
use rusqlite::{Connection, TransactionBehavior, params};

use crate::admin::session::{ABSOLUTE, IDLE};
use crate::config::Config;
use crate::http::AppState;
use crate::mail::outbox::{self, Recipient};
use crate::mail::templates;
use crate::model::{Actor, State};
use crate::store::{self, StoreError};

const DAY: i64 = 86_400;
const INTERVAL: Duration = Duration::from_secs(3_600);
const BACKUP_DAYS: u64 = 7;

/// What one maintenance run did.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Maintenance {
   pub content_purged: u32,
   pub emails_cleared: u32,
   pub ip_hashes_cleared: u32,
   pub no_answer: u32,
   pub reminded: u32,
   pub expired: u32,
   pub sessions_deleted: u32,
}

fn count(n: usize) -> u32 {
   u32::try_from(n).unwrap_or(u32::MAX)
}

fn ids(conn: &Connection, sql: &str, params: impl rusqlite::Params) -> rusqlite::Result<Vec<i64>> {
   conn
      .prepare(sql)?
      .query_map(params, |r| r.get(0))?
      .collect()
}

/// Applies every retention rule in one transaction. The caller wakes the outbox if `reminded > 0`.
pub fn run_maintenance(
   conn: &mut Connection,
   cfg: &Config,
   now: i64,
) -> Result<Maintenance, StoreError> {
   let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
   let mut out = Maintenance {
      ip_hashes_cleared: 0,
      ..Maintenance::default()
   };

   // 1. IP hashes last 7 days; so do the day keys that make them.
   out.ip_hashes_cleared = count(tx.execute(
      "UPDATE submission SET ip_hash = NULL WHERE ip_hash IS NOT NULL AND created_at < ?1",
      [now - 7 * DAY],
   )?);
   tx.execute(
      "DELETE FROM ip_key WHERE CAST(strftime('%s', day) AS INTEGER) < ?1",
      [now - 7 * DAY],
   )?;

   // 2. Content goes by state; the tombstone stays.
   for (state, days, drop_credit) in [
      ("spam", 7, true),
      ("rejected", 30, true),
      ("published", 365, false),
   ] {
      let due = ids(
         &tx,
         "SELECT id FROM submission WHERE state = ?1 AND content_purged_at IS NULL AND decided_at < ?2",
         params![state, now - days * DAY],
      )?;
      for id in &due {
         store::purge_content_in(&tx, *id, now)?;
         if drop_credit {
            drop_credit_and_receipt(&tx, *id)?;
         } else {
            keep_only_a_displayed_credit(&tx, *id)?;
         }
      }
      out.content_purged += count(due.len());
   }

   // 3. A purged published row keeps its receipt only while its name is credited.
   for id in ids(
      &tx,
      "SELECT s.id FROM submission s LEFT JOIN credit c ON c.submission_id = s.id
       WHERE s.state = 'published' AND s.content_purged_at IS NOT NULL
         AND (c.id IS NULL OR c.credited = 0) AND (s.receipt_hash IS NOT NULL OR c.id IS NOT NULL)",
      [],
   )? {
      drop_credit_and_receipt(&tx, id)?;
   }

   // 4. Addresses go 90 days after a decision.
   out.emails_cleared = count(tx.execute(
      "UPDATE submission SET email = NULL WHERE email IS NOT NULL AND decided_at < ?1
         AND state IN ('published', 'rejected', 'spam', 'withdrawn')",
      [now - 90 * DAY],
   )?);

   // 5. A question nobody answered closes after 60 days.
   for id in ids(
      &tx,
      "SELECT id FROM submission WHERE state = 'needs_info' AND updated_at < ?1",
      [now - 60 * DAY],
   )? {
      close(&tx, id, "no answer", now)?;
      out.no_answer += 1;
   }

   // 6. Untouched for a year: one reminder, then expiry 90 days later.
   let open = "state IN ('received', 'in_review', 'accepted')";
   for id in ids(
      &tx,
      &format!(
         "SELECT id FROM submission WHERE {open} AND updated_at < ?1 AND reminded_at IS NULL"
      ),
      [now - 365 * DAY],
   )? {
      tx.execute(
         "UPDATE submission SET reminded_at = ?2 WHERE id = ?1",
         params![id, now],
      )?;
      store::log_event(&tx, id, Actor::System, "reminder", now)?;
      let reference: String = tx.query_row(
         "SELECT reference FROM submission WHERE id = ?1",
         [id],
         |r| r.get(0),
      )?;
      let url = format!("{}/api/admin/submissions/{id}", cfg.public_base_url);
      let (subject, text) = templates::reminder(&reference, &url);
      outbox::enqueue(
         &tx,
         &format!("reminder-{id}-{now}"),
         Some(id),
         Recipient::Owner,
         &subject,
         &text,
         now,
      )?;
      out.reminded += 1;
   }
   for id in ids(
      &tx,
      &format!("SELECT id FROM submission WHERE {open} AND reminded_at < ?1"),
      [now - 90 * DAY],
   )? {
      close(&tx, id, "expired", now)?;
      out.expired += 1;
   }

   // 7. Sessions, reset tokens, delivered and dead mail.
   out.sessions_deleted = count(tx.execute(
      "DELETE FROM session WHERE last_seen_at < ?1 OR created_at < ?2",
      params![now - IDLE, now - ABSOLUTE],
   )?);
   tx.execute(
      "DELETE FROM reset_token WHERE expires_at <= ?1 OR used_at IS NOT NULL",
      [now],
   )?;
   tx.execute(
      "DELETE FROM email_outbox WHERE sent_at < ?1 OR failed_at < ?2",
      params![now - 2 * DAY, now - 30 * DAY],
   )?;

   tx.commit()?;
   Ok(out)
}

/// A purged published row keeps its credit and receipt only for a name that is approved and
/// credited. A proposed name nobody approved goes, and with nothing credited left, the rest goes.
fn keep_only_a_displayed_credit(conn: &Connection, id: i64) -> rusqlite::Result<()> {
   conn.execute(
      "UPDATE credit SET proposed_name = NULL WHERE submission_id = ?1",
      [id],
   )?;
   let shown: bool = conn.query_row(
      "SELECT EXISTS (SELECT 1 FROM credit WHERE submission_id = ?1 AND credited = 1 AND name IS NOT NULL)",
      [id],
      |r| r.get(0),
   )?;
   if !shown {
      drop_credit_and_receipt(conn, id)?;
   }
   Ok(())
}

fn drop_credit_and_receipt(conn: &Connection, id: i64) -> rusqlite::Result<()> {
   conn.execute("DELETE FROM credit WHERE submission_id = ?1", [id])?;
   conn.execute(
      "UPDATE submission SET receipt_hash = NULL, contributor_id = NULL WHERE id = ?1",
      [id],
   )?;
   Ok(())
}

/// The system's move to `rejected`, with its reason.
fn close(conn: &Connection, id: i64, reason: &str, now: i64) -> Result<(), StoreError> {
   store::move_state_in(conn, id, State::Rejected, Actor::System, now)?;
   conn.execute(
      "UPDATE submission SET reject_reason = ?2 WHERE id = ?1",
      params![id, reason],
   )?;
   Ok(())
}

fn create_private_dir(dir: &Path) -> std::io::Result<()> {
   #[cfg(unix)]
   {
      use std::os::unix::fs::DirBuilderExt;
      std::fs::DirBuilder::new()
         .recursive(true)
         .mode(0o700)
         .create(dir)
   }
   #[cfg(not(unix))]
   {
      std::fs::create_dir_all(dir)
   }
}

fn create_private_file(path: &Path) -> std::io::Result<()> {
   let mut opts = std::fs::OpenOptions::new();
   opts.write(true).create_new(true);
   #[cfg(unix)]
   {
      use std::os::unix::fs::OpenOptionsExt;
      opts.mode(0o600);
   }
   opts.open(path).map(drop)
}

fn date_of(now: i64) -> NaiveDate {
   DateTime::from_timestamp(now, 0)
      .unwrap_or_default()
      .date_naive()
}

/// Deletes a file; a failure is logged with the file's name only.
fn delete_logged(path: &Path) {
   if let Err(err) = std::fs::remove_file(path) {
      let name = path.file_name().map(|n| n.to_string_lossy().into_owned());
      tracing::error!(
         "backup: could not delete {}: {}",
         name.as_deref().unwrap_or("a file"),
         err.kind()
      );
   }
}

/// Deletes half-written copies and copies older than 7 days. It runs on its own, before a new copy
/// is attempted, so a full disk or a failing `VACUUM INTO` never keeps expired personal data.
fn prune_backups(dir: &Path, today: NaiveDate) -> std::io::Result<()> {
   let cutoff = today - Days::new(BACKUP_DAYS);
   for entry in std::fs::read_dir(dir)?.flatten() {
      let name = entry.file_name().to_string_lossy().into_owned();
      // A crash can leave a half-written copy, which holds personal data.
      let stale = name.starts_with("submissions-") && name.ends_with(".sqlite3.partial");
      let old = name
         .strip_prefix("submissions-")
         .and_then(|r| r.strip_suffix(".sqlite3"))
         .and_then(|d| d.parse::<NaiveDate>().ok())
         .is_some_and(|d| d < cutoff);
      if stale || old {
         delete_logged(&entry.path());
      }
   }
   Ok(())
}

/// Deletes copies older than 7 days (always, first), then writes today's copy (`VACUUM INTO`) if it
/// is missing. Returns the new file's path.
pub fn backup_if_due(conn: &Connection, dir: &Path, now: i64) -> rusqlite::Result<Option<PathBuf>> {
   let io = |e: std::io::Error| rusqlite::Error::ToSqlConversionFailure(Box::new(e));
   create_private_dir(dir).map_err(io)?;
   let today = date_of(now);
   prune_backups(dir, today).map_err(io)?;
   let target = dir.join(format!("submissions-{today}.sqlite3"));
   if target.exists() {
      return Ok(None);
   }
   let partial = dir.join(format!("submissions-{today}.sqlite3.partial"));
   // SQLite accepts an existing empty file for VACUUM INTO; created 0600 so it never is wider.
   create_private_file(&partial).map_err(io)?;
   conn.execute("VACUUM INTO ?1", [partial.to_string_lossy().as_ref()])?;
   std::fs::rename(&partial, &target).map_err(io)?;
   Ok(Some(target))
}

/// Folds the write-ahead log into the database and truncates it, so cleared values do not linger in
/// WAL frames.
pub fn checkpoint_truncate(conn: &Connection) -> rusqlite::Result<()> {
   conn.query_row("PRAGMA wal_checkpoint(TRUNCATE)", [], |_| Ok(()))
}

/// Runs maintenance and the backup now and then every hour, then prunes the rate limiter.
pub fn spawn(state: AppState) {
   tokio::spawn(async move {
      let mut tick = tokio::time::interval(INTERVAL);
      tick.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
      loop {
         tick.tick().await;
         run_once(&state).await;
      }
   });
}

async fn run_once(state: &AppState) {
   let now = state.clock.now();
   let cfg = state.cfg.clone();
   match state
      .db
      .call(move |conn| run_maintenance(conn, &cfg, now))
      .await
   {
      Ok(m) => {
         if m != Maintenance::default() {
            if let Err(err) = state.db.call(|conn| checkpoint_truncate(conn)).await {
               tracing::error!("checkpoint failed: {err}");
            }
         }
         if m.reminded > 0 {
            state.wake_outbox();
         }
         tracing::info!(
            content_purged = m.content_purged,
            emails_cleared = m.emails_cleared,
            ip_hashes_cleared = m.ip_hashes_cleared,
            no_answer = m.no_answer,
            reminded = m.reminded,
            expired = m.expired,
            sessions_deleted = m.sessions_deleted,
            "maintenance done"
         );
      }
      Err(err) => tracing::error!("maintenance failed: {err}"),
   }
   if state.cfg.database_path != Path::new(":memory:") {
      let dir = state
         .cfg
         .database_path
         .parent()
         .unwrap_or_else(|| Path::new("."))
         .join("backups");
      match state
         .db
         .call(move |conn| backup_if_due(conn, &dir, now))
         .await
      {
         Ok(Some(_)) => tracing::info!("backup written"),
         Ok(None) => {}
         Err(err) => tracing::error!("backup failed: {err}"),
      }
   }
   state.limits().prune(now);
}
