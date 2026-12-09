//! A cheap score for submissions that look like link spam.

use std::collections::BTreeSet;

use crate::crypto::sha256_hex;
use crate::validate::{CleanSubmission, links};

const THRESHOLD: u32 = 3;
const UNKNOWN_HOST_THRESHOLD: usize = 5;
pub const KNOWN_HOSTS: &[&str] = &["wol.jw.org", "www.jw.org", "jw.org", "wikipedia.org"];
const MAX_LINKS: usize = 10;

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
   if host.is_empty()
      || !host
         .bytes()
         .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'.' || b == b'-')
   {
      return false;
   }
   KNOWN_HOSTS.iter().any(|k| is_or_under(host, k)) || is_or_under(host, site_host)
}

fn is_or_under(host: &str, base: &str) -> bool {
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
   let unknown_hosts = unknown.len();
   for host in unknown {
      reasons.push(format!("unknown host {host}"));
   }
   for _ in all.iter().filter(|l| l.starts_with("http://")) {
      score += 1;
      reasons.push("plain http link".to_owned());
   }
   if all.len() > MAX_LINKS {
      score += 3;
      reasons.push("too many links".to_owned());
   }
   if duplicate_body {
      score += 3;
      reasons.push("duplicate body".to_owned());
   }
   // Links to distinct outside hosts alone need a higher bar. Keep the existing
   // combined threshold when another spam signal is present.
   let total = score + unknown_hosts as u32;
   Verdict {
      score: total,
      reasons,
      spam: unknown_hosts >= UNKNOWN_HOST_THRESHOLD || (score > 0 && total >= THRESHOLD),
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

   #[test]
   fn scores_add_up_to_spam() {
      assert_eq!(
         score(
            &with_links(&["https://wol.jw.org/x", "https://en.wikipedia.org/y"]),
            OWN,
            false
         )
         .score,
         0
      );
      let v = score(
         &with_links(&[
            "https://a.example/1",
            "https://b.example/2",
            "http://c.example/3",
         ]),
         OWN,
         false,
      );
      assert_eq!(v.score, 4);
      assert!(v.spam);
      assert!(score(&plain(), OWN, true).spam);
      assert_eq!(
         score(&with_links(&["https://wol.jw.org/x"; 11]), OWN, false).score,
         3
      );
   }

   #[test]
   fn five_distinct_outside_hosts_flag_spam_on_their_own() {
      let hosts = [
         "https://a.example/one",
         "https://b.example/two",
         "https://c.example/three",
         "https://d.example/four",
         "https://a.example/other",
         "https://jw.org/x",
         "https://wol.jw.org/x",
         "https://en.wikipedia.org/y",
         "https://e.example/five",
      ];
      let four = score(&with_links(&hosts[..8]), OWN, false);
      assert_eq!(four.score, 4);
      assert!(!four.spam);
      let five = score(&with_links(&hosts), OWN, false);
      assert_eq!(five.score, 5);
      assert!(five.spam);
   }

   #[test]
   fn hosts_match_exactly_or_as_subdomains() {
      let tricks = with_links(&[
         "https://evilwikipedia.org/x",
         "https://wikipedia.org.evil.io/",
      ]);
      assert_eq!(score(&tricks, OWN, false).score, 2);
      let own = with_links(&["https://sub.bibliamap.gabudev.cloud:8443/a"]);
      assert_eq!(score(&own, OWN, false).score, 0);
      let odd = with_links(&["https://user@WOL.jw.org./a"]);
      assert_eq!(score(&odd, OWN, false).score, 0);
   }

   #[test]
   fn the_body_hash_covers_claim_and_reasoning() {
      let mut a = plain();
      assert_eq!(body_hash(&a), sha256_hex(b"claim\n"));
      a.reasoning = Some("why".into());
      assert_eq!(body_hash(&a), sha256_hex(b"claim\nwhy"));
   }
}
