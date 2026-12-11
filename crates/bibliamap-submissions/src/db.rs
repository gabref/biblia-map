//! SQLite access: one connection behind a mutex, work moved off the async threads.

use std::path::Path;
use std::sync::{Arc, Mutex, MutexGuard};

use rusqlite::Connection;

pub const SCHEMA_VERSION: i32 = 5;

const MIGRATIONS: [&str; SCHEMA_VERSION as usize] = [
   include_str!("migrations/001_init.sql"),
   include_str!("migrations/002_mail.sql"),
   include_str!("migrations/003_receipt_nonce.sql"),
   include_str!("migrations/004_trusted_sites.sql"),
   include_str!("migrations/005_research_marks.sql"),
];

#[derive(Clone)]
pub struct Db {
   conn: Arc<Mutex<Connection>>,
}

fn migrate(conn: &mut Connection) -> rusqlite::Result<()> {
   let current: i32 = conn.query_row("PRAGMA user_version", [], |r| r.get(0))?;
   for (index, sql) in MIGRATIONS.iter().enumerate() {
      let version = i32::try_from(index + 1).unwrap_or(i32::MAX);
      if version <= current {
         continue;
      }
      let tx = conn.transaction()?;
      tx.execute_batch(sql)?;
      tx.execute_batch(&format!("PRAGMA user_version = {version}"))?;
      tx.commit()?;
   }
   Ok(())
}

impl Db {
   pub fn open(path: &Path) -> rusqlite::Result<Db> {
      let mut conn = Connection::open(path)?;
      conn.pragma_update(None, "journal_mode", "WAL")?;
      conn.pragma_update(None, "foreign_keys", true)?;
      // Deleted and cleared values are overwritten in the pages, not left behind for a backup or a
      // disk image to find.
      conn.pragma_update(None, "secure_delete", true)?;
      conn.busy_timeout(std::time::Duration::from_secs(5))?;
      migrate(&mut conn)?;
      Ok(Db {
         conn: Arc::new(Mutex::new(conn)),
      })
   }

   pub fn open_in_memory() -> rusqlite::Result<Db> {
      let mut conn = Connection::open_in_memory()?;
      conn.pragma_update(None, "foreign_keys", true)?;
      conn.pragma_update(None, "secure_delete", true)?;
      migrate(&mut conn)?;
      Ok(Db {
         conn: Arc::new(Mutex::new(conn)),
      })
   }

   fn lock(&self) -> MutexGuard<'_, Connection> {
      self
         .conn
         .lock()
         .unwrap_or_else(|poisoned| poisoned.into_inner())
   }

   /// Runs `f` on a blocking thread. A join failure comes out as a `rusqlite::Error` converted into `E`.
   pub async fn call<T, E, F>(&self, f: F) -> Result<T, E>
   where
      F: FnOnce(&mut Connection) -> Result<T, E> + Send + 'static,
      T: Send + 'static,
      E: From<rusqlite::Error> + Send + 'static,
   {
      let db = self.clone();
      match tokio::task::spawn_blocking(move || f(&mut db.lock())).await {
         Ok(result) => result,
         Err(join) => Err(E::from(rusqlite::Error::ToSqlConversionFailure(Box::new(
            join,
         )))),
      }
   }

   /// Synchronous access, for tests and the CLI.
   pub fn with<T>(&self, f: impl FnOnce(&mut Connection) -> T) -> T {
      f(&mut self.lock())
   }
}
