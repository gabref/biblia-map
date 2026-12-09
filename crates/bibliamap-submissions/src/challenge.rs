//! ALTCHA-style proof of work: the server signs a hash the browser must brute-force.

use std::collections::HashMap;
use std::sync::Mutex;

use serde::{Deserialize, Serialize};

use crate::crypto::{ct_eq, hmac_hex, sha256_hex};

const ALGORITHM: &str = "SHA-256";
/// How long a challenge stays valid, and how long a spent one is remembered (seconds).
const TTL: i64 = 7200;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Challenge {
   pub algorithm: &'static str,
   pub challenge: String,
   pub max_number: u32,
   pub salt: String,
   pub signature: String,
}

#[derive(Clone, Debug, Deserialize)]
pub struct PowSolution {
   pub algorithm: String,
   pub challenge: String,
   pub number: u64,
   pub salt: String,
   pub signature: String,
}

#[derive(Debug, PartialEq, Eq)]
pub enum PowCheck {
   Ok { issued_at: i64 },
   Invalid,
   Expired,
}

fn random_bytes<const N: usize>() -> [u8; N] {
   let mut buf = [0u8; N];
   getrandom::fill(&mut buf).expect("the operating system provides random bytes");
   buf
}

/// Uniform in `0..=max` by rejection sampling.
fn random_up_to(max: u32) -> u32 {
   let span = u64::from(max) + 1;
   let zone = (1u64 << 32) / span * span;
   loop {
      let n = u64::from(u32::from_le_bytes(random_bytes::<4>()));
      if n < zone {
         return u32::try_from(n % span).expect("below the span");
      }
   }
}

pub fn issue(secret: &[u8], max_number: u32, now: i64) -> Challenge {
   let rand: String = random_bytes::<12>()
      .iter()
      .map(|b| format!("{b:02x}"))
      .collect();
   let salt = format!("{now}.{rand}");
   let number = random_up_to(max_number);
   let challenge = sha256_hex(format!("{salt}{number}").as_bytes());
   let signature = hmac_hex(secret, challenge.as_bytes());
   Challenge {
      algorithm: ALGORITHM,
      challenge,
      max_number,
      salt,
      signature,
   }
}

pub fn verify(secret: &[u8], sol: &PowSolution, now: i64) -> PowCheck {
   if sol.algorithm != ALGORITHM {
      return PowCheck::Invalid;
   }
   let signed = hmac_hex(secret, sol.challenge.as_bytes());
   let hashed = sha256_hex(format!("{}{}", sol.salt, sol.number).as_bytes());
   // Both checks always run, so timing does not say which one failed.
   let sound = ct_eq(signed.as_bytes(), sol.signature.as_bytes())
      & ct_eq(hashed.as_bytes(), sol.challenge.as_bytes());
   let issued_at = sol
      .salt
      .split_once('.')
      .and_then(|(t, _)| t.parse::<i64>().ok());
   match issued_at {
      Some(issued_at) if sound => {
         if now - issued_at > TTL {
            PowCheck::Expired
         } else {
            PowCheck::Ok { issued_at }
         }
      }
      _ => PowCheck::Invalid,
   }
}

/// Challenges already spent, so a solution cannot be replayed.
#[derive(Default)]
pub struct UsedChallenges {
   seen: Mutex<HashMap<String, i64>>,
}

impl UsedChallenges {
   /// True the first time a challenge is seen; remembered for 7,200 s.
   pub fn first_use(&self, challenge: &str, now: i64) -> bool {
      let mut seen = self.seen.lock().unwrap_or_else(|e| e.into_inner());
      seen.retain(|_, at| now - *at <= TTL);
      if seen.contains_key(challenge) {
         return false;
      }
      seen.insert(challenge.to_owned(), now);
      true
   }
}

#[cfg(test)]
mod tests {
   use super::*;

   const SECRET: &[u8] = b"secret-secret-secret-secret-0123";

   fn brute_force(c: &Challenge) -> PowSolution {
      let number = (0..=u64::from(c.max_number))
         .find(|n| sha256_hex(format!("{}{n}", c.salt).as_bytes()) == c.challenge)
         .expect("the secret number is within the range");
      PowSolution {
         algorithm: c.algorithm.to_owned(),
         challenge: c.challenge.clone(),
         number,
         salt: c.salt.clone(),
         signature: c.signature.clone(),
      }
   }

   #[test]
   fn a_solved_challenge_verifies_once_and_expires() {
      let c = issue(SECRET, 50, 1_000);
      let sol = brute_force(&c);
      assert!(matches!(
         verify(SECRET, &sol, 1_010),
         PowCheck::Ok { issued_at: 1_000 }
      ));
      assert!(matches!(
         verify(SECRET, &sol, 1_000 + 7_201),
         PowCheck::Expired
      ));
      assert!(matches!(
         verify(
            SECRET,
            &PowSolution {
               number: sol.number + 1,
               ..sol.clone()
            },
            1_010
         ),
         PowCheck::Invalid
      ));
      assert!(matches!(
         verify(b"another-secret-another-secret-01", &sol, 1_010),
         PowCheck::Invalid
      ));
      let used = UsedChallenges::default();
      assert!(used.first_use(&sol.challenge, 1_010));
      assert!(!used.first_use(&sol.challenge, 1_011));
      assert!(used.first_use(&sol.challenge, 1_011 + 7_201)); // forgotten after the lifetime
   }

   #[test]
   fn the_number_covers_the_whole_range() {
      let seen: std::collections::HashSet<u32> = (0..400).map(|_| random_up_to(3)).collect();
      assert_eq!(seen.len(), 4);
      assert_eq!(random_up_to(0), 0);
      let c = issue(SECRET, 1, 5);
      assert_eq!(c.algorithm, "SHA-256");
      assert!(c.salt.starts_with("5.") && c.salt.len() == 2 + 24);
   }
}
