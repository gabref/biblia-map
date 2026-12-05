//! A cheap score for submissions that look like link spam.

use std::collections::BTreeSet;

use crate::crypto::sha256_hex;
use crate::validate::{CleanSubmission, links};

pub const THRESHOLD: u32 = 3;
pub const KNOWN_HOSTS: &[&str] = &["wol.jw.org", "www.jw.org", "jw.org", "wikipedia.org"];
const MAX_LINKS: usize = 10;

#[derive(Debug)]
pub struct Verdict {
   pub score: u32,
   pub reasons: Vec<String>,
   pub spam: bool,
}

/// Lowercased host of an `http(s)` link, without credentials or port.
fn host_of(link: &str) -> Option<String> {
   let rest = link
      .strip_prefix("https://")
      .or_else(|| link.strip_prefix("http://"))?;
   let authority = rest.split(['/', '?', '#']).next()?;
   let host_port = authority.rsplit('@').next()?;
   let host = match host_port.strip_prefix('[') {
      Some(v6) => v6.split(']').next()?,
      None => host_port.split(':').next()?,
   };
   let host = host.trim_end_matches('.').to_ascii_lowercase();
   (!host.is_empty()).then_some(host)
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
      .filter(|h| !KNOWN_HOSTS.iter().any(|k| is_or_under(h, k)) && !is_or_under(h, &site_host))
      .collect();
   for host in unknown {
      score += 1;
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
