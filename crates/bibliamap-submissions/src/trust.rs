//! Which sites are trusted, and what that means for a link someone typed.
//!
//! Trusted = the built-in list (`spam::KNOWN_HOSTS`), the site itself, and the owner's own sites
//! (`trusted_site`), each with its subdomains. A link to a trusted site may be clickable (when
//! `validate::safe_link_authority` also allows it); any other link is shown as text to copy, with
//! links to two checking services. Nothing here affects the spam score.

use std::collections::BTreeSet;

use rusqlite::{Connection, OptionalExtension, params};

use crate::spam::{KNOWN_HOSTS, host_of, is_or_under, is_plain_host, known_host};
use crate::store::Submission;
use crate::validate::{links, safe_link_authority};

/// Shown when no own site is added: the built-in list in words.
pub const BUILT_IN_WORDS: &str = "jw.org, Wikipedia";
/// More outside sites than this get a warning chip.
pub const MANY_OUTSIDE_SITES: usize = 5;
const HOST_MAX: usize = 253;

/// The trusted list at one moment.
#[derive(Debug, Clone, Default)]
pub struct Trust {
   site_host: String,
   own: Vec<String>,
}

impl Trust {
   pub fn new(public_base_url: &str, own: Vec<String>) -> Trust {
      Trust {
         site_host: host_of(public_base_url).unwrap_or_default(),
         own,
      }
   }

   /// The built-in list and the owner's sites from the database.
   pub fn load(conn: &Connection, public_base_url: &str) -> rusqlite::Result<Trust> {
      let own = own_sites(conn)?.into_iter().map(|(host, _)| host).collect();
      Ok(Trust::new(public_base_url, own))
   }

   /// The site itself, for the built-in list on the Trusted sites page.
   pub fn site_host(&self) -> &str {
      &self.site_host
   }

   pub fn has_own_sites(&self) -> bool {
      !self.own.is_empty()
   }

   /// Whether `host` (lowercase, as `spam::host_of` gives it) is trusted.
   pub fn trusts_host(&self, host: &str) -> bool {
      known_host(host, &self.site_host)
         || (is_plain_host(host) && self.own.iter().any(|own| is_or_under(host, own)))
   }

   /// Whether the link goes to a trusted site.
   pub fn trusts_link(&self, link: &str) -> bool {
      host_of(link).is_some_and(|h| self.trusts_host(&h))
   }

   /// The `host[:port]` to show in bold when the link may be clickable: a trusted site and a
   /// link that cannot mislead (`safe_link_authority`). `None`: show it as text to copy.
   pub fn clickable<'a>(&self, link: &'a str) -> Option<&'a str> {
      let authority = safe_link_authority(link)?;
      let host = authority.split(':').next().unwrap_or_default();
      let host = host.trim_end_matches('.').to_ascii_lowercase();
      self.trusts_host(&host).then_some(authority)
   }

   /// How many distinct links in `all` go outside the trusted list, and to how many sites.
   pub fn outside<'a>(&self, all: impl IntoIterator<Item = &'a str>) -> Outside {
      let mut urls = BTreeSet::new();
      let mut sites = BTreeSet::new();
      for link in all {
         let host = host_of(link);
         if host.as_deref().is_some_and(|h| self.trusts_host(h)) {
            continue;
         }
         urls.insert(link.to_owned());
         sites.insert(host.unwrap_or_else(|| link.to_owned()));
      }
      Outside {
         links: urls.len(),
         sites: sites.len(),
      }
   }

   /// The trusted list in words, for "outside the trusted list (…)".
   pub fn words(&self) -> &'static str {
      if self.own.is_empty() {
         BUILT_IN_WORDS
      } else {
         "jw.org, Wikipedia and your trusted sites"
      }
   }
}

/// Links to sites outside the trusted list.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct Outside {
   pub links: usize,
   pub sites: usize,
}

impl Outside {
   pub fn many(&self) -> bool {
      self.sites > MANY_OUTSIDE_SITES
   }

   /// "3 links to 2 sites outside the trusted list (jw.org, Wikipedia)".
   pub fn sentence(&self, trust: &Trust) -> String {
      if self.links == 0 {
         return format!(
            "No links to sites outside the trusted list ({})",
            trust.words()
         );
      }
      let links = plural(self.links, "link", "links");
      let sites = plural(self.sites, "site", "sites");
      format!(
         "{links} to {sites} outside the trusted list ({})",
         trust.words()
      )
   }
}

fn plural(n: usize, one: &str, many: &str) -> String {
   format!("{n} {}", if n == 1 { one } else { many })
}

/// Every link in a submission: the existing entry, the source links, and the addresses written in
/// the claim, the citations and the reasoning. In that order, repeats kept.
pub fn submission_links(sub: &Submission) -> Vec<String> {
   let mut out = Vec::new();
   if let Some(e) = sub.existing_entry.as_deref().filter(|e| !e.is_empty()) {
      out.push(e.to_owned());
   }
   for s in &sub.sources {
      if let Some(l) = s.link.as_deref().filter(|l| !l.is_empty()) {
         out.push(l.to_owned());
      }
   }
   out.extend(text_links(sub));
   out
}

/// The addresses written in the claim, the citations and the reasoning.
pub fn text_links(sub: &Submission) -> Vec<String> {
   let mut out = Vec::new();
   if let Some(c) = &sub.claim {
      out.extend(links(c));
   }
   for s in &sub.sources {
      out.extend(links(&s.citation));
   }
   if let Some(b) = &sub.body {
      out.extend(links(b));
   }
   out
}

/// Percent-encodes `s` as one URL component: everything but `A-Z a-z 0-9 - _ . ~`.
pub fn encode_component(s: &str) -> String {
   let mut out = String::with_capacity(s.len() * 3);
   for b in s.bytes() {
      if b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.' | b'~') {
         out.push(b as char);
      } else {
         out.push_str(&format!("%{b:02X}"));
      }
   }
   out
}

/// Google Safe Browsing's site status page for `url`.
pub fn google_check(url: &str) -> String {
   format!(
      "https://transparencyreport.google.com/safe-browsing/search?url={}",
      encode_component(url)
   )
}

/// VirusTotal's search page for `url`.
pub fn virustotal_check(url: &str) -> String {
   format!(
      "https://www.virustotal.com/gui/search/{}",
      encode_component(url)
   )
}

pub const GOOGLE_LABEL: &str = "Check with Google Safe Browsing";
pub const VIRUSTOTAL_LABEL: &str = "Check with VirusTotal";

/// The host the owner typed, normalised: trimmed and lowercased, without a scheme, path, query,
/// fragment or port. `www.` is kept. Refused (`bad_host`) unless it is ASCII `[a-z0-9.-]`, has a
/// dot, no empty label, no label starting or ending with a hyphen, and at most 253 characters. An
/// IP literal is `ip_host`. Only the spelling is checked: `normalize_host` also checks what the
/// host would trust.
pub fn host_syntax(raw: &str) -> Result<String, &'static str> {
   let mut s = raw.trim().to_ascii_lowercase();
   for scheme in ["https://", "http://"] {
      if let Some(rest) = s.strip_prefix(scheme) {
         s = rest.to_owned();
         break;
      }
   }
   let end = s.find(['/', '?', '#']).unwrap_or(s.len());
   s.truncate(end);
   if s.starts_with('[') {
      return Err("ip_host"); // an IPv6 literal
   }
   if let Some((host, port)) = s.split_once(':') {
      if port.is_empty() || !port.bytes().all(|b| b.is_ascii_digit()) {
         return Err("bad_host");
      }
      s = host.to_owned();
   }
   let ok = !s.is_empty()
      && s.len() <= HOST_MAX
      && s.contains('.')
      && s
         .bytes()
         .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'.' || b == b'-')
      && s
         .split('.')
         .all(|l| !l.is_empty() && !l.starts_with('-') && !l.ends_with('-'));
   if ok { Ok(s) } else { Err("bad_host") }
}

/// Second-level labels under a country code that are registries, not sites: `co.uk`, `com.br`,
/// `gov.it` and the like.
const SHARED_SECOND_LEVEL: &[&str] = &[
   "ac", "co", "com", "edu", "gob", "go", "gov", "gv", "ltd", "mil", "ne", "net", "nom", "or",
   "org", "plc", "sch",
];

/// Domains where anyone can get a subdomain or a page of their own: trusting one would trust all
/// of their users.
const SHARED_PLATFORMS: &[&str] = &[
   "altervista.org",
   "amazonaws.com",
   "appspot.com",
   "azurestaticapps.net",
   "azurewebsites.net",
   "blogspot.com",
   "blogspot.it",
   "cloudapp.net",
   "cloudfront.net",
   "core.windows.net",
   "duckdns.org",
   "firebaseapp.com",
   "fly.dev",
   "github.io",
   "githubusercontent.com",
   "gitlab.io",
   "glitch.me",
   "googleapis.com",
   "googleusercontent.com",
   "herokuapp.com",
   "jimdofree.com",
   "jimdosite.com",
   "medium.com",
   "myshopify.com",
   "neocities.org",
   "netlify.app",
   "ngrok-free.app",
   "ngrok.io",
   "onrender.com",
   "pages.dev",
   "r2.dev",
   "s3.amazonaws.com",
   "squarespace.com",
   "substack.com",
   "tumblr.com",
   "vercel.app",
   "web.app",
   "webflow.io",
   "weebly.com",
   "wixsite.com",
   "wordpress.com",
   "workers.dev",
];

/// Whether trusting `host` would trust a whole namespace of unrelated sites: a country registry
/// such as `co.uk`, or a hosting platform such as `github.io` (or a parent of one, such as
/// `amazonaws.com`). A site under one of them, such as `someone.github.io`, is fine.
fn is_shared_namespace(host: &str) -> bool {
   let shared_country = match host.split_once('.') {
      Some((label, cc)) => {
         cc.len() == 2
            && cc.bytes().all(|b| b.is_ascii_lowercase())
            && SHARED_SECOND_LEVEL.contains(&label)
      }
      None => false,
   };
   shared_country || SHARED_PLATFORMS.iter().any(|p| is_or_under(p, host))
}

/// `host_syntax`, then refuses a host that would trust a shared namespace (`shared_host`) or that
/// is a numeric address (`ip_host`): every label, or the last one, all digits.
pub fn normalize_host(raw: &str) -> Result<String, &'static str> {
   let host = host_syntax(raw)?;
   let numeric = |l: &str| l.bytes().all(|b| b.is_ascii_digit());
   if host.rsplit('.').next().is_some_and(numeric) {
      return Err("ip_host");
   }
   if is_shared_namespace(&host) {
      return Err("shared_host");
   }
   Ok(host)
}

/// The owner's sites with the time each was added, oldest first.
pub fn own_sites(conn: &Connection) -> rusqlite::Result<Vec<(String, i64)>> {
   let mut st = conn.prepare("SELECT host, added_at FROM trusted_site ORDER BY added_at, host")?;
   let rows = st.query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?;
   rows.collect()
}

/// What adding a site did.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Added {
   Added,
   /// Built in, already on the owner's list, or under a site that is: nothing was stored.
   AlreadyTrusted,
}

/// Adds `host` (already normalised) to the owner's list, with an audit event, in one transaction.
pub fn add_site(
   conn: &mut Connection,
   trust: &Trust,
   host: &str,
   now: i64,
) -> rusqlite::Result<Added> {
   if trust.trusts_host(host) {
      return Ok(Added::AlreadyTrusted);
   }
   let tx = conn.transaction()?;
   let n = tx.execute(
      "INSERT OR IGNORE INTO trusted_site (host, added_at) VALUES (?1, ?2)",
      params![host, now],
   )?;
   if n == 0 {
      return Ok(Added::AlreadyTrusted);
   }
   log_admin_event(&tx, "trusted_site_add", Some(host), now)?;
   tx.commit()?;
   Ok(Added::Added)
}

/// Removes `host` from the owner's list, with an audit event. `false` when it was not there (a
/// built-in site cannot be removed).
pub fn remove_site(conn: &mut Connection, host: &str, now: i64) -> rusqlite::Result<bool> {
   let tx = conn.transaction()?;
   let gone: Option<String> = tx
      .query_row(
         "DELETE FROM trusted_site WHERE host = ?1 RETURNING host",
         [host],
         |r| r.get(0),
      )
      .optional()?;
   let Some(gone) = gone else {
      return Ok(false);
   };
   log_admin_event(&tx, "trusted_site_remove", Some(&gone), now)?;
   tx.commit()?;
   Ok(true)
}

/// Records an admin action that belongs to no submission.
pub fn log_admin_event(
   conn: &Connection,
   action: &str,
   detail: Option<&str>,
   now: i64,
) -> rusqlite::Result<()> {
   conn.execute(
      "INSERT INTO admin_event (at, action, detail) VALUES (?1, ?2, ?3)",
      params![now, action, detail],
   )?;
   Ok(())
}

/// The built-in sites, for the Trusted sites page.
pub fn built_in() -> &'static [&'static str] {
   KNOWN_HOSTS
}

#[cfg(test)]
mod tests {
   use super::*;

   const BASE: &str = "https://bibliamap.example.test";

   fn trust(own: &[&str]) -> Trust {
      Trust::new(BASE, own.iter().map(|s| (*s).to_owned()).collect())
   }

   #[test]
   fn the_owner_list_adds_sites_and_their_subdomains() {
      let t = trust(&["biblearchaeology.org"]);
      for host in [
         "jw.org",
         "wol.jw.org",
         "it.wikipedia.org",
         "bibliamap.example.test",
         "biblearchaeology.org",
         "www.biblearchaeology.org",
      ] {
         assert!(t.trusts_host(host), "{host}");
      }
      for host in [
         "evilbiblearchaeology.org",
         "biblearchaeology.org.evil.io",
         "example.org",
         r"a\biblearchaeology.org",
      ] {
         assert!(!t.trusts_host(host), "{host}");
      }
      assert!(!trust(&[]).trusts_host("biblearchaeology.org"));
   }

   #[test]
   fn only_safe_links_to_trusted_sites_are_clickable() {
      let t = trust(&["biblearchaeology.org"]);
      assert_eq!(t.clickable("https://wol.jw.org/it/x"), Some("wol.jw.org"));
      assert_eq!(
         t.clickable("https://www.biblearchaeology.org:8443/a"),
         Some("www.biblearchaeology.org:8443")
      );
      assert_eq!(t.clickable("https://Wol.JW.org/x"), Some("Wol.JW.org"));
      for link in [
         "https://sefaria.org/x",
         "http://wol.jw.org/x",
         r"https://evil.example\wol.jw.org/x",
         "https://wol.jw.org@evil.example/x",
         "https://wol.jw.org%2eevil.example/x",
      ] {
         assert_eq!(t.clickable(link), None, "{link}");
      }
   }

   #[test]
   fn outside_links_are_counted_by_link_and_by_site() {
      let t = trust(&[]);
      let all = [
         "https://wol.jw.org/x",
         "https://a.example/1",
         "https://a.example/2",
         "https://a.example/1",
         "http://b.example/",
      ];
      let o = t.outside(all);
      assert_eq!(o, Outside { links: 3, sites: 2 });
      assert_eq!(
         o.sentence(&t),
         "3 links to 2 sites outside the trusted list (jw.org, Wikipedia)"
      );
      assert_eq!(
         t.outside(["https://a.example/1"]).sentence(&t),
         "1 link to 1 site outside the trusted list (jw.org, Wikipedia)"
      );
      assert_eq!(
         t.outside(["https://wol.jw.org/"])
            .sentence(&trust(&["x.org"])),
         "No links to sites outside the trusted list (jw.org, Wikipedia and your trusted sites)"
      );
      // the owner's list moves a site inside
      assert_eq!(
         trust(&["a.example"]).outside(all),
         Outside { links: 1, sites: 1 }
      );
   }

   #[test]
   fn more_than_five_outside_sites_is_many() {
      let five: Vec<String> = (0..5).map(|i| format!("https://s{i}.example/")).collect();
      let six: Vec<String> = (0..6).map(|i| format!("https://s{i}.example/")).collect();
      let t = trust(&[]);
      assert!(!t.outside(five.iter().map(String::as_str)).many());
      assert!(t.outside(six.iter().map(String::as_str)).many());
   }

   #[test]
   fn check_links_encode_the_whole_address_as_one_component() {
      let url = "https://a.example/p?q=1&r=2#frag/x y";
      assert_eq!(
         google_check(url),
         "https://transparencyreport.google.com/safe-browsing/search?url=https%3A%2F%2Fa.example%2Fp%3Fq%3D1%26r%3D2%23frag%2Fx%20y"
      );
      assert_eq!(
         virustotal_check(url),
         "https://www.virustotal.com/gui/search/https%3A%2F%2Fa.example%2Fp%3Fq%3D1%26r%3D2%23frag%2Fx%20y"
      );
      assert_eq!(encode_component("à~-_."), "%C3%A0~-_.");
   }

   #[test]
   fn hosts_are_normalised_or_refused() {
      for (raw, host) in [
         ("biblearchaeology.org", "biblearchaeology.org"),
         ("  BibleArchaeology.ORG ", "biblearchaeology.org"),
         ("https://www.example.org/path?x#y", "www.example.org"),
         ("http://example.org:8080", "example.org"),
         ("a-b.example.org/", "a-b.example.org"),
      ] {
         assert_eq!(normalize_host(raw).as_deref(), Ok(host), "{raw}");
      }
      let long = format!("{}.org", "a".repeat(250));
      for raw in [
         "",
         "localhost",
         "exämple.org",
         "a_b.org",
         ".example.org",
         "example.org.",
         "-a.example.org",
         "a-.example.org",
         "a..org",
         "user@example.org",
         "example.org:x",
         r"evil.example\wol.jw.org",
         "ftp://example.org",
         long.as_str(),
      ] {
         assert_eq!(normalize_host(raw), Err("bad_host"), "{raw}");
      }
   }

   #[test]
   fn shared_namespaces_and_numeric_hosts_are_refused() {
      for raw in [
         "co.uk",
         "https://CO.uk/x",
         "org.uk",
         "ac.uk",
         "gov.uk",
         "com.br",
         "com.au",
         "net.au",
         "org.au",
         "co.jp",
         "co.nz",
         "co.za",
         "com.mx",
         "com.ar",
         "com.tr",
         "co.in",
         "gov.it",
         "edu.au",
         "github.io",
         "GitHub.IO",
         "gitlab.io",
         "blogspot.com",
         "wordpress.com",
         "pages.dev",
         "netlify.app",
         "vercel.app",
         "herokuapp.com",
         "web.app",
         "firebaseapp.com",
         "appspot.com",
         "azurewebsites.net",
         "cloudfront.net",
         "s3.amazonaws.com",
         "amazonaws.com",
         "wixsite.com",
         "weebly.com",
         "medium.com",
         "substack.com",
         "tumblr.com",
         "neocities.org",
         "altervista.org",
      ] {
         assert_eq!(normalize_host(raw), Err("shared_host"), "{raw}");
      }
      for raw in [
         "1.2.3.4",
         "0.1",
         "http://192.168.0.1:8080/x",
         "example.123",
         "[::1]",
         "[2001:db8::1]:443",
      ] {
         assert_eq!(normalize_host(raw), Err("ip_host"), "{raw}");
      }
      // One site under a shared namespace is fine, and so is a name with digits.
      for (raw, host) in [
         ("someone.github.io", "someone.github.io"),
         (
            "https://someone.blogspot.com/2024/x.html",
            "someone.blogspot.com",
         ),
         ("bbc.co.uk", "bbc.co.uk"),
         ("www.museum.gov.it", "www.museum.gov.it"),
         ("example.medium.com", "example.medium.com"),
         ("nic.it", "nic.it"),
         ("123.example.org", "123.example.org"),
         ("4ever.org", "4ever.org"),
      ] {
         assert_eq!(normalize_host(raw).as_deref(), Ok(host), "{raw}");
      }
      // A host stored before can still be removed by its spelling.
      assert_eq!(host_syntax("github.io").as_deref(), Ok("github.io"));
      assert_eq!(host_syntax("exämple.org"), Err("bad_host"));
   }

   #[test]
   fn adding_and_removing_sites_is_audited() {
      let db = crate::db::Db::open_in_memory().unwrap();
      db.with(|conn| {
         let t = Trust::load(conn, BASE).unwrap();
         assert_eq!(add_site(conn, &t, "example.org", 5).unwrap(), Added::Added);
         assert_eq!(
            add_site(conn, &t, "example.org", 6).unwrap(),
            Added::AlreadyTrusted
         );
         assert_eq!(
            add_site(conn, &t, "wol.jw.org", 6).unwrap(),
            Added::AlreadyTrusted
         );
         let t = Trust::load(conn, BASE).unwrap();
         assert!(t.trusts_host("www.example.org"));
         assert_eq!(
            add_site(conn, &t, "www.example.org", 7).unwrap(),
            Added::AlreadyTrusted
         );
         assert_eq!(own_sites(conn).unwrap(), [("example.org".to_owned(), 5)]);
         assert!(!remove_site(conn, "jw.org", 8).unwrap());
         assert!(remove_site(conn, "example.org", 8).unwrap());
         assert!(own_sites(conn).unwrap().is_empty());
         let events: Vec<(i64, String, String)> = conn
            .prepare("SELECT at, action, detail FROM admin_event ORDER BY id")
            .unwrap()
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
            .unwrap()
            .collect::<Result<_, _>>()
            .unwrap();
         assert_eq!(
            events,
            [
               (5, "trusted_site_add".to_owned(), "example.org".to_owned()),
               (
                  8,
                  "trusted_site_remove".to_owned(),
                  "example.org".to_owned()
               ),
            ]
         );
      });
   }
}
