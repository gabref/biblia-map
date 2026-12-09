//! Tokens, hashes and credit ids.

use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use hmac::{Hmac, KeyInit, Mac};
use sha2::{Digest, Sha256};

fn fill_random(buf: &mut [u8]) {
   getrandom::fill(buf).expect("the operating system provides random bytes");
}

/// 32 random bytes as base64url without padding: 43 characters.
pub fn random_token() -> String {
   let mut bytes = [0u8; 32];
   fill_random(&mut bytes);
   URL_SAFE_NO_PAD.encode(bytes)
}

fn hex(bytes: &[u8]) -> String {
   bytes.iter().map(|b| format!("{b:02x}")).collect()
}

pub fn sha256_hex(bytes: &[u8]) -> String {
   hex(&Sha256::digest(bytes))
}

fn hmac_bytes(key: &[u8], msg: &[u8]) -> [u8; 32] {
   let mut mac = <Hmac<Sha256> as KeyInit>::new_from_slice(key).expect("HMAC takes any key length");
   mac.update(msg);
   mac.finalize().into_bytes().into()
}

pub fn hmac_hex(key: &[u8], msg: &[u8]) -> String {
   hex(&hmac_bytes(key, msg))
}

/// Derives receipt tokens, so a link can be rebuilt for mail while only its hash is stored.
/// The key comes from `CHALLENGE_SECRET`: rotating that secret invalidates every receipt link.
#[derive(Clone)]
pub struct ReceiptKey([u8; 32]);

impl ReceiptKey {
   pub fn from_secret(secret: &[u8]) -> ReceiptKey {
      ReceiptKey(hmac_bytes(secret, b"receipt-key-v1"))
   }

   /// base64url-no-pad(HMAC-SHA256(key, "bibliamap-receipt-v1\0" ‖ id ‖ "\0" ‖ generation ‖ "\0" ‖
   /// nonce)), both numbers in decimal: 43 characters, the format of `random_token`. The per-row
   /// random `nonce` keeps a restored or new database, which hands out the same ids again, from
   /// matching an old link to a new row.
   pub fn token(&self, submission_id: i64, generation: i64, nonce: &[u8]) -> String {
      let mut msg = format!("bibliamap-receipt-v1\0{submission_id}\0{generation}\0").into_bytes();
      msg.extend_from_slice(nonce);
      URL_SAFE_NO_PAD.encode(hmac_bytes(&self.0, &msg))
   }
}

impl std::fmt::Debug for ReceiptKey {
   fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
      f.write_str("ReceiptKey([redacted])")
   }
}

/// 16 random bytes, stored with each submission and mixed into its receipt token.
pub fn receipt_nonce() -> Vec<u8> {
   let mut bytes = vec![0u8; 16];
   fill_random(&mut bytes);
   bytes
}

const ID_ALPHABET: &[u8; 36] = b"abcdefghijklmnopqrstuvwxyz0123456789";

/// `c_` and 10 characters of `[a-z0-9]`, drawn by rejection sampling so no character is likelier.
pub fn new_credit_id() -> String {
   let mut id = String::from("c_");
   let mut buf = [0u8; 16];
   while id.len() < 12 {
      fill_random(&mut buf);
      for &b in buf.iter().filter(|&&b| b < 252) {
         if id.len() < 12 {
            id.push(ID_ALPHABET[usize::from(b % 36)] as char);
         }
      }
   }
   id
}

pub fn is_credit_id(s: &str) -> bool {
   s.len() == 12
      && s.starts_with("c_")
      && s
         .bytes()
         .skip(2)
         .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit())
}

/// Constant-time equality for secrets and hashes.
pub fn ct_eq(a: &[u8], b: &[u8]) -> bool {
   if a.len() != b.len() {
      return false;
   }
   a.iter().zip(b).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}

#[cfg(test)]
mod tests {
   use super::*;
   use std::collections::HashSet;

   #[test]
   fn tokens_and_credit_ids_have_their_formats() {
      let t = random_token();
      assert_eq!(t.len(), 43);
      assert!(
         t.bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
      );
      let ids: HashSet<_> = (0..1000).map(|_| new_credit_id()).collect();
      assert_eq!(ids.len(), 1000);
      assert!(ids.iter().all(|id| is_credit_id(id)));
      assert!(!is_credit_id("c_ABCDEFGHIJ") && !is_credit_id("c_abc"));
      assert!(!is_credit_id("x_abcdefghij") && !is_credit_id("c_abcdefghij1"));
   }

   #[test]
   fn hashes_match_known_vectors() {
      assert_eq!(
         sha256_hex(b"abc"),
         "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
      );
      // RFC 4231 test case 2
      assert_eq!(
         hmac_hex(b"Jefe", b"what do ya want for nothing?"),
         "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843"
      );
   }

   #[test]
   fn receipt_tokens_are_derived_from_the_secret_id_generation_and_nonce() {
      let key = ReceiptKey::from_secret(b"a-challenge-secret-of-32-characters!");
      let nonce = [7u8; 16];
      let token = key.token(7, 0, &nonce);
      assert_eq!(token.len(), 43);
      assert!(
         token
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
      );
      // stable: a second key from the same secret (a restart) gives the same token
      let again = ReceiptKey::from_secret(b"a-challenge-secret-of-32-characters!");
      assert_eq!(again.token(7, 0, &nonce), token);
      assert_ne!(key.token(7, 1, &nonce), token);
      assert_ne!(key.token(8, 0, &nonce), token);
      // a new row with the same id and generation (a restored or new database) gets another token
      assert_ne!(key.token(7, 0, &[8u8; 16]), token);
      let other = ReceiptKey::from_secret(b"another-challenge-secret-32-chars!!!");
      assert_ne!(other.token(7, 0, &nonce), token);
      // the published construction, so a later rewrite cannot change every link by accident
      let inner = {
         let mut mac =
            <Hmac<Sha256> as KeyInit>::new_from_slice(b"a-challenge-secret-of-32-characters!")
               .unwrap();
         mac.update(b"receipt-key-v1");
         mac.finalize().into_bytes()
      };
      let mut mac = <Hmac<Sha256> as KeyInit>::new_from_slice(&inner).unwrap();
      mac.update(b"bibliamap-receipt-v1\x007\x000\x00");
      mac.update(&nonce);
      assert_eq!(token, URL_SAFE_NO_PAD.encode(mac.finalize().into_bytes()));
   }

   #[test]
   fn receipt_nonces_are_16_random_bytes() {
      assert_ne!(receipt_nonce(), receipt_nonce());
      assert_eq!(receipt_nonce().len(), 16);
   }

   #[test]
   fn the_receipt_key_never_prints() {
      let key = ReceiptKey::from_secret(b"a-challenge-secret-of-32-characters!");
      assert_eq!(format!("{key:?}"), "ReceiptKey([redacted])");
   }

   #[test]
   fn ct_eq_compares_bytes_and_lengths() {
      assert!(ct_eq(b"abc", b"abc"));
      assert!(!ct_eq(b"abc", b"abd"));
      assert!(!ct_eq(b"abc", b"ab"));
   }
}
