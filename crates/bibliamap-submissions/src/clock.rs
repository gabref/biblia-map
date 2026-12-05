//! Time source, injectable so tests control "now".

use std::sync::atomic::{AtomicI64, Ordering};

/// Unix seconds.
pub trait Clock: Send + Sync {
   fn now(&self) -> i64;
}

pub struct SystemClock;

impl Clock for SystemClock {
   fn now(&self) -> i64 {
      std::time::SystemTime::now()
         .duration_since(std::time::UNIX_EPOCH)
         .map_or(0, |d| i64::try_from(d.as_secs()).unwrap_or(i64::MAX))
   }
}

pub struct FakeClock(AtomicI64);

impl FakeClock {
   pub fn new(t: i64) -> FakeClock {
      FakeClock(AtomicI64::new(t))
   }

   pub fn set(&self, t: i64) {
      self.0.store(t, Ordering::SeqCst);
   }

   pub fn advance(&self, secs: i64) {
      self.0.fetch_add(secs, Ordering::SeqCst);
   }
}

impl Clock for FakeClock {
   fn now(&self) -> i64 {
      self.0.load(Ordering::SeqCst)
   }
}
