//! Fixed-window rate limits kept in memory, and the client key they are counted under.

use std::collections::HashMap;
use std::net::{IpAddr, Ipv6Addr};
use std::sync::{Mutex, MutexGuard};

use axum::http::HeaderMap;

#[derive(Debug, Clone, Copy)]
pub struct Rule {
   pub name: &'static str,
   pub limit: u32,
   /// Seconds.
   pub window: i64,
}

pub const SUBMIT_HOUR: Rule = Rule {
   name: "submit-hour",
   limit: 3,
   window: 3600,
};
pub const SUBMIT_DAY: Rule = Rule {
   name: "submit-day",
   limit: 10,
   window: 86400,
};
pub const CHALLENGE: Rule = Rule {
   name: "challenge",
   limit: 30,
   window: 3600,
};
pub const RECEIPT: Rule = Rule {
   name: "receipt",
   limit: 30,
   window: 3600,
};
pub const CONTRIBUTORS: Rule = Rule {
   name: "contributors",
   limit: 120,
   window: 3600,
};
pub const LOGIN_FAILURES: Rule = Rule {
   name: "login-failures",
   limit: 5,
   window: 900,
};
pub const FORGOT: Rule = Rule {
   name: "forgot",
   limit: 3,
   window: 3600,
};

struct Slot {
   started: i64,
   window: i64,
   count: u32,
}

type Slots = HashMap<(&'static str, String), Slot>;

#[derive(Default)]
pub struct RateLimiter {
   slots: Mutex<Slots>,
}

impl RateLimiter {
   fn lock(&self) -> MutexGuard<'_, Slots> {
      self.slots.lock().unwrap_or_else(|e| e.into_inner())
   }

   /// Counts one hit; `Err(seconds until the window ends)` when the key is over the limit.
   pub fn hit(&self, rule: &Rule, key: &str, now: i64) -> Result<(), u64> {
      let mut slots = self.lock();
      let slot = slots.entry((rule.name, key.to_owned())).or_insert(Slot {
         started: now,
         window: rule.window,
         count: 0,
      });
      if now - slot.started >= rule.window {
         *slot = Slot {
            started: now,
            window: rule.window,
            count: 0,
         };
      }
      if slot.count >= rule.limit {
         return Err(remaining(slot, now));
      }
      slot.count += 1;
      Ok(())
   }

   /// Like `hit` but counts nothing: `Err` once the count in the current window is at the limit.
   pub fn peek(&self, rule: &Rule, key: &str, now: i64) -> Result<(), u64> {
      let slots = self.lock();
      match slots.get(&(rule.name, key.to_owned())) {
         Some(slot) if now - slot.started < rule.window && slot.count >= rule.limit => {
            Err(remaining(slot, now))
         }
         _ => Ok(()),
      }
   }

   /// Forgets what `key` has counted under `rule`.
   pub fn clear(&self, rule: &Rule, key: &str) {
      self.lock().remove(&(rule.name, key.to_owned()));
   }

   /// Drops the windows that have ended.
   pub fn prune(&self, now: i64) {
      self.lock().retain(|_, s| now - s.started < s.window);
   }
}

fn remaining(slot: &Slot, now: i64) -> u64 {
   (slot.started + slot.window - now).max(0).cast_unsigned()
}

fn key_of(ip: IpAddr) -> String {
   match ip {
      IpAddr::V4(v4) => v4.to_string(),
      IpAddr::V6(v6) => {
         let s = v6.segments();
         format!("{}/64", Ipv6Addr::new(s[0], s[1], s[2], s[3], 0, 0, 0, 0))
      }
   }
}

/// The caller's address: the rightmost `X-Forwarded-For` entry (the one the trusted proxy
/// appended) if it parses, else the socket peer. IPv6 is reduced to its `/64`.
pub fn client_key(headers: &HeaderMap, peer: Option<IpAddr>) -> String {
   let forwarded = headers
      .get("x-forwarded-for")
      .and_then(|v| v.to_str().ok())
      .and_then(|v| v.rsplit(',').next())
      .and_then(|v| v.trim().parse::<IpAddr>().ok());
   forwarded
      .or(peer)
      .map_or_else(|| "unknown".to_owned(), key_of)
}

#[cfg(test)]
mod tests {
   use super::*;

   fn xff(v: &str) -> HeaderMap {
      let mut h = HeaderMap::new();
      h.insert("x-forwarded-for", v.parse().unwrap());
      h
   }

   #[test]
   fn the_rightmost_forwarded_address_is_the_key() {
      assert_eq!(
         client_key(&xff("1.2.3.4, 203.0.113.7"), None),
         "203.0.113.7"
      );
      assert_eq!(
         client_key(&xff("2001:db8:1:2:3:4:5:6"), None),
         "2001:db8:1:2::/64"
      );
      assert_eq!(
         client_key(&xff("2001:db8:1:2:ffff::1"), None),
         "2001:db8:1:2::/64"
      );
      assert_eq!(
         client_key(&HeaderMap::new(), Some("10.0.0.9".parse().unwrap())),
         "10.0.0.9"
      );
      assert_eq!(client_key(&xff("garbage"), None), "unknown");
   }

   #[test]
   fn windows_count_and_reopen() {
      let rl = RateLimiter::default();
      for _ in 0..3 {
         assert!(rl.hit(&SUBMIT_HOUR, "k", 1000).is_ok());
      }
      assert_eq!(rl.hit(&SUBMIT_HOUR, "k", 1000), Err(3600)); // window opened at 1000
      assert!(rl.hit(&SUBMIT_HOUR, "other", 1000).is_ok());
      assert!(rl.hit(&SUBMIT_HOUR, "k", 4600).is_ok());
   }

   #[test]
   fn peek_never_counts_and_fails_at_the_limit() {
      let rl = RateLimiter::default();
      for _ in 0..10 {
         assert!(rl.peek(&SUBMIT_HOUR, "fresh", 1000).is_ok());
      }
      for _ in 0..3 {
         assert!(rl.hit(&SUBMIT_HOUR, "fresh", 1000).is_ok()); // the 10 peeks counted nothing
      }
      assert!(rl.hit(&SUBMIT_HOUR, "fresh", 1000).is_err());
      for _ in 0..4 {
         rl.hit(&LOGIN_FAILURES, "acct", 1000).ok();
      }
      assert!(rl.peek(&LOGIN_FAILURES, "acct", 1000).is_ok()); // 4 failures: still open
      rl.hit(&LOGIN_FAILURES, "acct", 1000).ok();
      assert!(rl.peek(&LOGIN_FAILURES, "acct", 1000).is_err()); // 5 failures: count >= limit
      assert!(rl.peek(&LOGIN_FAILURES, "acct", 1900).is_ok()); // window over
   }

   #[test]
   fn clear_forgets_one_key_of_one_rule() {
      let rl = RateLimiter::default();
      for _ in 0..5 {
         rl.hit(&LOGIN_FAILURES, "account", 1000).ok();
         rl.hit(&LOGIN_FAILURES, "ip:a", 1000).ok();
         rl.hit(&FORGOT, "account", 1000).ok();
      }
      rl.clear(&LOGIN_FAILURES, "account");
      assert!(rl.peek(&LOGIN_FAILURES, "account", 1000).is_ok());
      assert!(rl.peek(&LOGIN_FAILURES, "ip:a", 1000).is_err());
      assert!(rl.peek(&FORGOT, "account", 1000).is_err());
   }

   #[test]
   fn prune_drops_ended_windows() {
      let rl = RateLimiter::default();
      rl.hit(&SUBMIT_HOUR, "a", 0).ok();
      rl.hit(&SUBMIT_DAY, "a", 0).ok();
      rl.prune(3600);
      assert_eq!(rl.lock().len(), 1);
   }
}
