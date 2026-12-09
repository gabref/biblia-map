//! A cheap score for submissions that look like link spam.

use std::collections::BTreeSet;

use crate::crypto::sha256_hex;
use crate::validate::{CleanSubmission, links};

const THRESHOLD: u32 = 3;
pub const KNOWN_HOSTS: &[&str] = &["wol.jw.org", "www.jw.org", "jw.org", "wikipedia.org"];

#[derive(Debug)]
pub struct Verdict {
   pub score: u32,
   pub reasons: Vec<String>,
   pub spam: bool,
}

/// Lowercased host of an `http(s)` link, without credentials or port.
pub(crate) fn host_of(link: &str) -> Option<String> {
   let rest = link
      .strip_prefix("https://")
      .or_else(|| link.strip_prefix("http://"))?;
   let authority = rest.split(['/', '?', '#', '\\']).next()?;
   let host_port = authority.rsplit('@').next()?;
   let host = match host_port.strip_prefix('[') {
      Some(v6) => v6.split(']').next()?,
      None => host_port.split(':').next()?,
   };
   let host = host.trim_end_matches('.').to_ascii_lowercase();
   (!host.is_empty()).then_some(host)
}

/// Whether a host is on the known list or is the site itself (or a subdomain of either).
pub(crate) fn known_host(host: &str, site_host: &str) -> bool {
   // Only plain host names can be known: anything else (backslash, percent, brackets, ...) is not.
   if !is_plain_host(host) {
      return false;
   }
   KNOWN_HOSTS.iter().any(|k| is_or_under(host, k)) || is_or_under(host, site_host)
}

/// Lowercase ASCII letters, digits, dots and hyphens only, and not empty.
pub(crate) fn is_plain_host(host: &str) -> bool {
   !host.is_empty()
      && host
         .bytes()
         .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'.' || b == b'-')
}

/// `host` is `base` or a subdomain of it. Never true for an empty `base`.
pub(crate) fn is_or_under(host: &str, base: &str) -> bool {
   if base.is_empty() {
      return false;
   }
   host == base
      || host
         .strip_suffix(base)
         .is_some_and(|prefix| prefix.ends_with('.'))
}

/// Every link in the claim, reasoning, citations and link fields.
fn all_links(clean: &CleanSubmission) -> Vec<String> {
   let mut found = links(&clean.claim);
   if let Some(r) = &clean.reasoning {
      found.extend(links(r));
   }
   for s in &clean.sources {
      found.extend(links(&s.citation));
      if let Some(l) = &s.link {
         found.extend(links(l));
      }
   }
   found
}

/// The spam score. Links to sites outside the known list never count, whatever their number: they
/// are recorded in the reasons (`unknown host <h>`) for display only.
pub fn score(clean: &CleanSubmission, site_host: &str, duplicate_body: bool) -> Verdict {
   let all = all_links(clean);
   let site_host = site_host.to_ascii_lowercase();
   let mut score = 0;
   let mut reasons = Vec::new();

   let unknown: BTreeSet<String> = all
      .iter()
      .filter_map(|l| host_of(l))
      .filter(|h| !known_host(h, &site_host))
      .collect();
   for host in unknown {
      reasons.push(format!("unknown host {host}"));
   }
   for _ in all.iter().filter(|l| l.starts_with("http://")) {
      score += 1;
      reasons.push("plain http link".to_owned());
   }
   if duplicate_body {
      score += 3;
      reasons.push("duplicate body".to_owned());
   }
   Verdict {
      score,
      reasons,
      spam: score >= THRESHOLD,
   }
}

/// What two submissions share when one copies the other.
pub fn body_hash(clean: &CleanSubmission) -> String {
   let reasoning = clean.reasoning.as_deref().unwrap_or("");
   sha256_hex(format!("{}\n{reasoning}", clean.claim).as_bytes())
}

#[cfg(test)]
mod tests {
   use super::*;
   use crate::model::{Basis, Kind, Lang};
   use crate::store::SourceRow;

   #[test]
   fn known_hosts_include_subdomains_and_the_site() {
      let site = "bibliamap.example.test";
      for host in [
         "jw.org",
         "wol.jw.org",
         "en.wikipedia.org",
         site,
         "www.bibliamap.example.test",
      ] {
         assert!(known_host(host, site), "{host}");
      }
      for host in ["notjw.org", "jw.org.evil.example", "example.test"] {
         assert!(!known_host(host, site), "{host}");
      }
      assert_eq!(
         host_of("https://User@Wol.JW.org:8080/x").as_deref(),
         Some("wol.jw.org")
      );
   }

   #[test]
   fn host_of_stops_at_a_backslash_and_drops_credentials_and_port() {
      for (link, host) in [
         ("https://wol.jw.org/x", Some("wol.jw.org")),
         ("http://WOL.jw.org.", Some("wol.jw.org")),
         (r"https://evil.example\wol.jw.org/x", Some("evil.example")),
         ("https://a@b.example:8080?x", Some("b.example")),
         ("https://[::1]:8080/x", Some("::1")),
         ("https://wol.jw.org#f", Some("wol.jw.org")),
         ("https://", None),
         ("ftp://wol.jw.org", None),
         ("wol.jw.org", None),
      ] {
         assert_eq!(host_of(link).as_deref(), host, "{link}");
      }
   }

   #[test]
   fn only_plain_host_names_can_be_known() {
      let site = "bibliamap.example.test";
      for host in [
         r"evil.example\wol.jw.org",
         "wol.jw.org%2e",
         "w\u{043E}l.jw.org",
         "[wol.jw.org]",
         "wol_jw.org",
         "WOL.jw.org",
         "",
      ] {
         assert!(!known_host(host, site), "{host}");
      }
      assert!(known_host("wol.jw.org", site));
   }

   fn clean(links: &[&str]) -> CleanSubmission {
      CleanSubmission {
         kind: Kind::Other,
         title: "t".into(),
         existing_entry: None,
         claim: "claim".into(),
         sources: links
            .iter()
            .map(|l| SourceRow {
               basis: Basis::Publication,
               citation: "c".into(),
               link: Some((*l).to_owned()),
            })
            .collect(),
         reasoning: None,
         credit_name: None,
         email: None,
         lang: Lang::En,
      }
   }

   fn with_links(l: &[&str]) -> CleanSubmission {
      clean(l)
   }

   fn plain() -> CleanSubmission {
      clean(&[])
   }

   const OWN: &str = "bibliamap.gabudev.cloud";

   fn unknown(v: &Verdict) -> Vec<&str> {
      v.reasons
         .iter()
         .filter_map(|r| r.strip_prefix("unknown host "))
         .collect()
   }

   #[test]
   fn scores_add_up_to_spam() {
      let trusted = score(
         &with_links(&["https://wol.jw.org/x", "https://en.wikipedia.org/y"]),
         OWN,
         false,
      );
      assert_eq!((trusted.score, trusted.spam), (0, false));
      let v = score(
         &with_links(&[
            "http://a.example/1",
            "http://b.example/2",
            "http://c.example/3",
         ]),
         OWN,
         false,
      );
      assert_eq!(v.score, 3);
      assert!(v.spam);
      assert!(score(&plain(), OWN, true).spam);
   }

   #[test]
   fn outside_links_never_make_spam_whatever_their_number() {
      let many: Vec<String> = (0..12)
         .map(|i| format!("https://site{i}.example/page"))
         .collect();
      let many: Vec<&str> = many.iter().map(String::as_str).collect();
      let v = score(&with_links(&many), OWN, false);
      assert_eq!((v.score, v.spam), (0, false));
      // still recorded, for display
      assert_eq!(unknown(&v).len(), 12);
      assert!(!v.reasons.iter().any(|r| r == "too many links"));
      // one http link and many outside hosts: still not spam
      let mut mixed = many.clone();
      mixed.push("http://plain.example/x");
      let v = score(&with_links(&mixed), OWN, false);
      assert_eq!((v.score, v.spam), (1, false));
   }

   #[test]
   fn hosts_match_exactly_or_as_subdomains() {
      let tricks = with_links(&[
         "https://evilwikipedia.org/x",
         "https://wikipedia.org.evil.io/",
      ]);
      assert_eq!(
         unknown(&score(&tricks, OWN, false)),
         ["evilwikipedia.org", "wikipedia.org.evil.io"]
      );
      let own = with_links(&["https://sub.bibliamap.gabudev.cloud:8443/a"]);
      assert!(unknown(&score(&own, OWN, false)).is_empty());
      let odd = with_links(&["https://user@WOL.jw.org./a"]);
      assert!(unknown(&score(&odd, OWN, false)).is_empty());
   }

   #[test]
   fn the_body_hash_covers_claim_and_reasoning() {
      let mut a = plain();
      assert_eq!(body_hash(&a), sha256_hex(b"claim\n"));
      a.reasoning = Some("why".into());
      assert_eq!(body_hash(&a), sha256_hex(b"claim\nwhy"));
   }
}
