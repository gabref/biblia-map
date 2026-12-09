//! Input validation for the submission form (spec §5.4): every field is cleaned and every
//! error is reported at once, so the form can mark all of them in one round trip.

use serde::{Deserialize, Serialize};
use unicode_normalization::UnicodeNormalization;
use unicode_normalization::char::is_combining_mark;

use crate::model::{Basis, Kind, Lang};
use crate::store::SourceRow;

pub const NOTICE_VERSION: &str = "2026-12-09";
pub const LICENCE_VERSION: &str = "2026-12-05";

const TITLE_MAX: usize = 120;
const CLAIM_MAX: usize = 600;
const CITATION_MAX: usize = 200;
const LINK_MAX: usize = 500;
const EXISTING_MAX: usize = 300;
const REASONING_MAX: usize = 10_000;
const ANSWER_MAX: usize = 10_000;
const NAME_MAX: usize = 80;
const EMAIL_MAX: usize = 254;
const SOURCES_MAX: usize = 8;

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SubmissionForm {
   pub kind: String,
   pub title: String,
   pub existing_entry: Option<String>,
   pub claim: String,
   pub sources: Vec<SourceForm>,
   pub reasoning: Option<String>,
   pub credit: bool,
   pub name: Option<String>,
   pub email: Option<String>,
   pub age16: bool,
   pub licence: bool,
   pub privacy: bool,
   pub notice_version: String,
   pub licence_version: String,
   pub lang: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SourceForm {
   pub basis: String,
   pub citation: String,
   pub link: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct FieldError {
   pub field: String,
   pub code: &'static str,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub max: Option<usize>,
}

#[derive(Debug, Clone)]
pub struct CleanSubmission {
   pub kind: Kind,
   pub title: String,
   pub existing_entry: Option<String>,
   pub claim: String,
   pub sources: Vec<SourceRow>,
   pub reasoning: Option<String>,
   pub credit_name: Option<String>,
   pub email: Option<String>,
   pub lang: Lang,
}

/// The format characters (Unicode category Cf, Unicode 15): bidi controls, zero-width spaces and
/// joiners, the word joiner, the byte order mark, soft hyphen, tags and the like. Invisible, so they
/// can make text look like something else. `clean_text` drops the harmless ones and keeps a joiner
/// between two emoji; it refuses the rest.
fn is_format_char(c: char) -> bool {
   matches!(
      c,
      '\u{00AD}'
         | '\u{0600}'..='\u{0605}'
         | '\u{061C}'
         | '\u{06DD}'
         | '\u{070F}'
         | '\u{0890}'..='\u{0891}'
         | '\u{08E2}'
         | '\u{180E}'
         | '\u{200B}'..='\u{200F}'
         | '\u{202A}'..='\u{202E}'
         | '\u{2060}'..='\u{2064}'
         | '\u{2066}'..='\u{206F}'
         | '\u{FEFF}'
         | '\u{FFF9}'..='\u{FFFB}'
         | '\u{110BD}'
         | '\u{110CD}'
         | '\u{13430}'..='\u{1343F}'
         | '\u{1BCA0}'..='\u{1BCA3}'
         | '\u{1D173}'..='\u{1D17A}'
         | '\u{E0001}'
         | '\u{E0020}'..='\u{E007F}'
   )
}

/// Invisible characters that pasted text often carries and that change nothing once removed:
/// soft hyphen, zero-width space, word joiner and byte order mark.
fn is_dropped_format_char(c: char) -> bool {
   matches!(c, '\u{00AD}' | '\u{200B}' | '\u{2060}' | '\u{FEFF}')
}

/// Emoji that a zero-width joiner may glue together (👨‍👩‍👧, 👩🏽‍💻, ❤️‍🔥): pictographs, dingbats and
/// symbols, and the skin-tone modifiers (inside the first range).
fn is_emoji(c: char) -> bool {
   matches!(
      c,
      '\u{1F000}'..='\u{1FAFF}' | '\u{2600}'..='\u{27BF}' | '\u{2300}'..='\u{23FF}' | '\u{2B00}'..='\u{2BFF}'
   )
}

/// A joiner may stay only between two emoji; an emoji's presentation selector (U+FE0F) may sit
/// before it, as in ❤️‍🔥.
fn joins_two_emoji(chars: &[char], at: usize) -> bool {
   let mut before = at;
   while before > 0 && chars[before - 1] == '\u{FE0F}' {
      before -= 1;
   }
   before > 0 && is_emoji(chars[before - 1]) && chars.get(at + 1).is_some_and(|&c| is_emoji(c))
}

/// Drop the harmless invisible characters, NFC, `\r\n` to `\n`, trim; then reject control and
/// other format characters and over-long text. Length counts Unicode scalar values after that.
pub fn clean_text(raw: &str, max: usize, multiline: bool) -> Result<String, &'static str> {
   // Drop the harmless invisible characters before NFC so the letters around them compose.
   let kept: String = raw
      .chars()
      .filter(|&c| !is_dropped_format_char(c))
      .collect();
   let normal: String = kept.nfc().collect();
   let chars: Vec<char> = normal.replace("\r\n", "\n").chars().collect();
   // Check before trimming so Unicode separators at the edges are refused too.
   for (i, &c) in chars.iter().enumerate() {
      let joiner_ok = c == '\u{200D}' && joins_two_emoji(&chars, i);
      if matches!(c, '\u{2028}' | '\u{2029}') || (is_format_char(c) && !joiner_ok) {
         return Err("control_chars");
      }
   }
   let text: String = chars.into_iter().collect();
   let text = text.trim();
   for c in text.chars() {
      let allowed = c == '\t' || (c == '\n' && multiline);
      if c.is_control() && !allowed {
         return Err("control_chars");
      }
   }
   if text.chars().count() > max {
      return Err("too_long");
   }
   Ok(text.to_owned())
}

/// A name shown publicly as credit (spec §5.4): plain letters, no contact data or links.
pub fn check_name(raw: &str) -> Result<String, &'static str> {
   let name = clean_text(raw, NAME_MAX, false)?;
   if name.is_empty() {
      return Err("name");
   }
   let plain = name
      .chars()
      .all(|c| c.is_alphabetic() || is_combining_mark(c) || c.is_numeric() || " .'’-".contains(c));
   if !plain || name.contains('@') {
      return Err("name");
   }
   let mut run = 0;
   for c in name.chars() {
      run = if c.is_numeric() { run + 1 } else { 0 };
      if run > 4 {
         return Err("name");
      }
   }
   let lower = name.to_lowercase();
   if lower.contains("http") || lower.contains("www.") || has_domain_like_dot(&name) {
      return Err("name");
   }
   Ok(name)
}

/// A `.` followed by two or more letters and then a space or the end: `spam.com`.
fn has_domain_like_dot(text: &str) -> bool {
   let chars: Vec<char> = text.chars().collect();
   chars.iter().enumerate().any(|(i, &c)| {
      if c != '.' {
         return false;
      }
      let letters = chars[i + 1..]
         .iter()
         .take_while(|c| c.is_alphabetic())
         .count();
      letters >= 2 && chars.get(i + 1 + letters).is_none_or(|c| *c == ' ')
   })
}

/// Whether an `https://` link has a host: text up to the first `/`, `?` or `#`, with a dot, only
/// `[A-Za-z0-9.-]` and an optional `:port`. A backslash anywhere is refused: browsers read it as a
/// `/`, so the host they open would differ from the one we show.
fn has_real_host(link: &str) -> bool {
   if link.contains('\\') {
      return false;
   }
   let rest = link.strip_prefix("https://").unwrap_or(link);
   let authority = rest.split(['/', '?', '#']).next().unwrap_or_default();
   let host = match authority.split_once(':') {
      Some((host, port)) if !port.is_empty() && port.bytes().all(|b| b.is_ascii_digit()) => host,
      Some(_) => return false,
      None => authority,
   };
   !host.is_empty()
      && host.contains('.')
      && host
         .bytes()
         .all(|b| b.is_ascii_alphanumeric() || b == b'.' || b == b'-')
}

/// The `host[:port]` of a link that is safe to make clickable in mail: lowercase `https://`, a real
/// host (`has_real_host`: ASCII `[A-Za-z0-9.-]`, a dot, an optional numeric port, no `\` anywhere),
/// and no `@`, `%`, whitespace, control or format character anywhere. `None` means: show it as text.
pub fn safe_link_authority(link: &str) -> Option<&str> {
   let rest = link.strip_prefix("https://")?;
   let bad = |c: char| {
      matches!(c, '@' | '%' | '\\' | '"' | '<' | '>')
         || c.is_whitespace()
         || c.is_control()
         || is_format_char(c)
   };
   if link.chars().any(bad) || !has_real_host(link) {
      return None;
   }
   rest.split(['/', '?', '#']).next()
}

/// Whether the host part of a link (with or without `https://`) has characters a browser would
/// show in another form (non-ASCII, as in internationalised names) or that a host cannot have (`_`).
/// Only for text that looks like a host, with a dot.
fn has_foreign_host_chars(link: &str) -> bool {
   let rest = link.strip_prefix("https://").unwrap_or(link);
   let authority = rest.split(['/', '?', '#']).next().unwrap_or_default();
   authority.contains('.') && authority.chars().any(|c| !c.is_ascii() || c == '_')
}

/// Match a dotted hostname with an optional port, not a path or a different URL scheme.
fn starts_with_bare_host(text: &str) -> bool {
   let authority = text.split(['/', '?', '#']).next().unwrap_or_default();
   let host = match authority.split_once(':') {
      Some((host, port)) if !port.is_empty() && port.bytes().all(|b| b.is_ascii_digit()) => host,
      Some(_) => return false,
      None => authority,
   };
   let host = host.strip_suffix('.').unwrap_or(host);
   host.contains('.')
      && host.split('.').all(|label| {
         label
            .as_bytes()
            .first()
            .is_some_and(u8::is_ascii_alphanumeric)
            && label
               .as_bytes()
               .last()
               .is_some_and(u8::is_ascii_alphanumeric)
            && label
               .bytes()
               .all(|b| b.is_ascii_alphanumeric() || b == b'-')
      })
}

pub fn check_email(raw: &str) -> Result<String, &'static str> {
   let email = clean_text(raw, EMAIL_MAX, false)?;
   if email.contains(char::is_whitespace) || email.contains(['<', '>', ',', ';', '"', '(', ')']) {
      return Err("email");
   }
   let mut parts = email.split('@');
   let (Some(local), Some(domain), None) = (parts.next(), parts.next(), parts.next()) else {
      return Err("email");
   };
   let local_len = local.chars().count();
   let ok = (1..=64).contains(&local_len)
      && domain.contains('.')
      && domain
         .split('.')
         .all(|l| !l.is_empty() && !l.starts_with('-') && !l.ends_with('-'));
   if ok { Ok(email) } else { Err("email") }
}

/// Markup that a browser could take for a tag: `<` plus a letter, `/` and a letter, or `!`.
/// Inline code spans and fenced code blocks are ignored.
pub fn has_html(text: &str) -> bool {
   let outside = strip_code(text);
   let chars: Vec<char> = outside.chars().collect();
   chars.iter().enumerate().any(|(i, &c)| {
      if c != '<' {
         return false;
      }
      match (chars.get(i + 1), chars.get(i + 2)) {
         (Some(a), _) if a.is_ascii_alphabetic() || *a == '!' => true,
         (Some('/'), Some(b)) => b.is_ascii_alphabetic(),
         _ => false,
      }
   })
}

/// The text without fenced blocks (a fence never closed does not hide anything) and
/// without inline code spans.
fn strip_code(text: &str) -> String {
   let mut kept = String::new();
   let mut fenced = String::new();
   let mut in_fence = false;
   for line in text.split('\n') {
      if line.trim_start().starts_with("```") {
         fenced.clear();
         in_fence = !in_fence;
         continue;
      }
      let target = if in_fence { &mut fenced } else { &mut kept };
      target.push_str(line);
      target.push('\n');
   }
   if in_fence {
      kept.push_str(&fenced);
   }
   let mut out = String::new();
   let mut rest = kept.as_str();
   while let Some(open) = rest.find('`') {
      out.push_str(&rest[..open]);
      let after = &rest[open + 1..];
      match after.find('`') {
         Some(close) => rest = &after[close + 1..],
         None => {
            out.push('`');
            rest = after;
         }
      }
   }
   out.push_str(rest);
   out
}

/// The `http://` and `https://` addresses in a text, without trailing punctuation.
pub fn links(text: &str) -> Vec<String> {
   let mut found = Vec::new();
   let mut rest = text;
   while let Some(start) = ["https://", "http://"]
      .iter()
      .filter_map(|p| rest.find(p))
      .min()
   {
      let tail = &rest[start..];
      let end = tail.find(char::is_whitespace).unwrap_or(tail.len());
      let url = tail[..end].trim_end_matches(['.', ',', ';', ':', '!', '?', ')', ']', '"', '\'']);
      found.push(url.to_owned());
      rest = &tail[end..];
   }
   found
}

/// The contributor's answer to an owner question.
pub fn check_answer(raw: &str) -> Result<String, &'static str> {
   let answer = clean_text(raw, ANSWER_MAX, true)?;
   if has_html(&answer) {
      return Err("html");
   }
   Ok(answer)
}

struct Collector {
   errors: Vec<FieldError>,
}

impl Collector {
   fn push(&mut self, field: impl Into<String>, code: &'static str, max: Option<usize>) {
      let max = if code == "too_long" { max } else { None };
      self.errors.push(FieldError {
         field: field.into(),
         code,
         max,
      });
   }

   /// A cleaned free-text field; `html` is refused when `no_html`. `None` when it failed.
   fn text(
      &mut self,
      field: &str,
      raw: &str,
      max: usize,
      multiline: bool,
      no_html: bool,
   ) -> Option<String> {
      match clean_text(raw, max, multiline) {
         Ok(text) if no_html && has_html(&text) => {
            self.push(field, "html", None);
            None
         }
         Ok(text) => Some(text),
         Err(code) => {
            self.push(field, code, Some(max));
            None
         }
      }
   }

   fn required(&mut self, field: &str, raw: &str, max: usize, multiline: bool) -> Option<String> {
      let text = self.text(field, raw, max, multiline, true)?;
      if text.is_empty() {
         self.push(field, "required", None);
         return None;
      }
      Some(text)
   }

   /// An optional https link: blank is `None`.
   fn link(&mut self, field: &str, raw: Option<&str>, max: usize) -> Option<String> {
      let mut text = self.text(field, raw?, max, false, false)?;
      if text.is_empty() {
         return None;
      }
      if text.contains('\\') {
         self.push(field, "invalid", None);
         return None;
      }
      const SCHEME: &str = "https://";
      if text
         .get(..SCHEME.len())
         .is_some_and(|s| s.eq_ignore_ascii_case(SCHEME))
      {
         text.replace_range(..SCHEME.len(), SCHEME);
      } else if starts_with_bare_host(&text) {
         text.insert_str(0, SCHEME);
         if text.chars().count() > max {
            self.push(field, "too_long", Some(max));
            return None;
         }
      } else if has_foreign_host_chars(&text) {
         self.push(field, "host_chars", None);
         return None;
      } else {
         self.push(field, "https_only", None);
         return None;
      }
      if has_foreign_host_chars(&text) {
         self.push(field, "host_chars", None);
         return None;
      }
      if text.contains(char::is_whitespace) || !has_real_host(&text) {
         self.push(field, "invalid", None);
         return None;
      }
      Some(text)
   }
}

fn parse_basis(s: &str) -> Option<Basis> {
   match s {
      "scripture" => Some(Basis::Scripture),
      "publication" => Some(Basis::Publication),
      "historical" => Some(Basis::Historical),
      _ => None,
   }
}

pub fn validate_form(form: SubmissionForm) -> Result<CleanSubmission, Vec<FieldError>> {
   let mut c = Collector { errors: Vec::new() };

   let kind = form.kind.parse::<Kind>().ok();
   if kind.is_none() {
      c.push("kind", "invalid", None);
   }
   let lang = form.lang.parse::<Lang>().ok();
   if lang.is_none() {
      c.push("lang", "invalid", None);
   }
   let title = c.required("title", &form.title, TITLE_MAX, false);
   if title.as_ref().is_some_and(|t| {
      let lower = t.to_ascii_lowercase();
      !links(&lower).is_empty() || lower.contains("www.")
   }) {
      c.push("title", "no_links", None);
   }
   let claim = c.required("claim", &form.claim, CLAIM_MAX, true);
   let existing_entry = c.link(
      "existingEntry",
      form.existing_entry.as_deref(),
      EXISTING_MAX,
   );
   let reasoning = form
      .reasoning
      .as_deref()
      .and_then(|r| c.text("reasoning", r, REASONING_MAX, true, true))
      .filter(|r| !r.is_empty());

   let mut sources = Vec::new();
   if form.sources.is_empty() || form.sources.len() > SOURCES_MAX {
      c.push("sources", "sources_count", Some(SOURCES_MAX));
   } else {
      for (i, source) in form.sources.iter().enumerate() {
         let basis = parse_basis(&source.basis);
         if basis.is_none() {
            c.push(format!("sources[{i}].basis"), "invalid", None);
         }
         let citation = c.required(
            &format!("sources[{i}].citation"),
            &source.citation,
            CITATION_MAX,
            false,
         );
         let link = c.link(
            &format!("sources[{i}].link"),
            source.link.as_deref(),
            LINK_MAX,
         );
         if let (Some(basis), Some(citation)) = (basis, citation) {
            sources.push(SourceRow {
               basis,
               citation,
               link,
            });
         }
      }
   }

   let mut credit_name = None;
   if form.credit {
      match form.name.as_deref() {
         None | Some("") => c.push("name", "required", None),
         Some(raw) => match check_name(raw) {
            Ok(name) => credit_name = Some(name),
            Err("name") if raw.trim().is_empty() => c.push("name", "required", None),
            Err(code) => c.push("name", code, Some(NAME_MAX)),
         },
      }
   }
   let mut email = None;
   if let Some(raw) = form.email.as_deref().filter(|e| !e.is_empty()) {
      match check_email(raw) {
         Ok(clean) => email = Some(clean),
         Err(code) => c.push("email", code, Some(EMAIL_MAX)),
      }
   }

   if !form.age16 {
      c.push("age16", "must_accept", None);
   }
   if !form.licence {
      c.push("licence", "must_accept", None);
   }
   if form.notice_version != NOTICE_VERSION || form.licence_version != LICENCE_VERSION {
      c.push("privacy", "notice_changed", None);
   } else if !form.privacy {
      c.push("privacy", "must_accept", None);
   }

   match (c.errors.is_empty(), kind, lang, title, claim) {
      (true, Some(kind), Some(lang), Some(title), Some(claim)) => Ok(CleanSubmission {
         kind,
         title,
         existing_entry,
         claim,
         sources,
         reasoning,
         credit_name,
         email,
         lang,
      }),
      _ => Err(c.errors),
   }
}

#[cfg(test)]
mod tests {
   use super::*;

   fn good_form() -> SubmissionForm {
      SubmissionForm {
         kind: "person".into(),
         title: "Abraham".into(),
         existing_entry: None,
         claim: "He was born in 2018 BCE.".into(),
         sources: vec![SourceForm {
            basis: "scripture".into(),
            citation: "Gen 11:26".into(),
            link: None,
         }],
         reasoning: Some("  ".into()),
         credit: false,
         name: Some("ignored <b>".into()),
         email: None,
         age16: true,
         licence: true,
         privacy: true,
         notice_version: NOTICE_VERSION.into(),
         licence_version: LICENCE_VERSION.into(),
         lang: "it".into(),
      }
   }

   fn bad_form() -> SubmissionForm {
      SubmissionForm {
         title: "t".repeat(121),
         sources: vec![],
         credit: true,
         name: None,
         privacy: false,
         ..good_form()
      }
   }

   fn errors_of(form: SubmissionForm) -> Vec<FieldError> {
      validate_form(form).unwrap_err()
   }

   fn has(errors: &[FieldError], field: &str, code: &str) -> bool {
      errors.iter().any(|e| e.field == field && e.code == code)
   }

   #[test]
   fn a_good_form_is_cleaned() {
      let clean = validate_form(good_form()).unwrap();
      assert_eq!(clean.kind, Kind::Person);
      assert_eq!(clean.reasoning, None);
      assert_eq!(clean.credit_name, None);
      assert_eq!(clean.lang, Lang::It);
      assert_eq!(clean.sources.len(), 1);
      assert_eq!(clean.sources[0].basis, Basis::Scripture);
   }

   #[test]
   fn limits_count_characters_not_bytes() {
      assert!(clean_text(&"א".repeat(120), 120, false).is_ok());
      assert_eq!(clean_text(&"א".repeat(121), 120, false), Err("too_long"));
      assert_eq!(clean_text("e\u{301}", 1, false).unwrap(), "é");
      assert_eq!(clean_text("a\r\nb", 10, true).unwrap(), "a\nb");
      assert_eq!(clean_text("a\nb", 10, false), Err("control_chars"));
      assert_eq!(clean_text("a\u{7}b", 10, true), Err("control_chars"));
   }

   #[test]
   fn invisible_format_characters_are_refused() {
      for c in [
         '\u{0600}',
         '\u{06DD}',
         '\u{180E}',
         '\u{200C}',
         '\u{200D}',
         '\u{200E}',
         '\u{2061}',
         '\u{2064}',
         '\u{206A}',
         '\u{FFF9}',
         '\u{1D173}',
         '\u{E0001}',
         '\u{E0041}',
      ] {
         for multiline in [false, true] {
            assert_eq!(
               clean_text(&format!("a{c}b"), 20, multiline),
               Err("control_chars"),
               "{:04X}",
               c as u32
            );
         }
      }
      assert!(clean_text("perché è così", 20, false).is_ok());
   }

   #[test]
   fn pasted_soft_hyphens_and_zero_width_spaces_are_dropped() {
      for c in ['\u{00AD}', '\u{200B}', '\u{2060}', '\u{FEFF}'] {
         for multiline in [false, true] {
            assert_eq!(
               clean_text(&format!("{c}Gere{c}mia 25{c}"), 20, multiline).as_deref(),
               Ok("Geremia 25"),
               "{:04X}",
               c as u32
            );
         }
      }
      assert_eq!(check_name("An\u{200B}na").as_deref(), Ok("Anna"));
      // The length counts what is kept.
      assert!(clean_text("ab\u{00AD}\u{00AD}\u{00AD}", 2, false).is_ok());
      assert_eq!(clean_text("\u{FEFF}\u{200B}", 5, false).as_deref(), Ok(""));
   }

   #[test]
   fn a_joiner_is_kept_between_two_emoji_only() {
      for emoji in [
         "\u{1F468}\u{200D}\u{1F469}\u{200D}\u{1F467}",
         "\u{1F469}\u{1F3FD}\u{200D}\u{1F4BB}",
         "\u{2764}\u{FE0F}\u{200D}\u{1F525}",
         "\u{1F3F3}\u{FE0F}\u{200D}\u{1F308}",
      ] {
         let text = format!("Grazie {emoji}!");
         assert_eq!(clean_text(&text, 40, true).as_deref(), Ok(text.as_str()));
      }
      for joined in [
         "a\u{200D}b",
         "\u{200D}\u{1F468}",
         "\u{1F468}\u{200D}",
         "\u{1F468}\u{200D}b",
         "a\u{200D}\u{1F468}",
         "\u{1F468}\u{200D}\u{200D}\u{1F469}",
      ] {
         assert_eq!(
            clean_text(joined, 20, false),
            Err("control_chars"),
            "{joined:?}"
         );
      }
   }

   #[test]
   fn bidi_controls_and_unicode_separators_are_refused() {
      for c in [
         '\u{061C}', '\u{200E}', '\u{200F}', '\u{2028}', '\u{2029}', '\u{202A}', '\u{202B}',
         '\u{202C}', '\u{202D}', '\u{202E}', '\u{2066}', '\u{2067}', '\u{2068}', '\u{2069}',
      ] {
         for multiline in [false, true] {
            assert_eq!(
               clean_text(&format!("a{c}b"), 20, multiline),
               Err("control_chars")
            );
            assert_eq!(
               clean_text(&format!("{c}a"), 20, multiline),
               Err("control_chars")
            );
         }
      }
      assert_eq!(check_email("a\u{200E}@example.test"), Err("control_chars"));
      assert!(clean_text("שלום", 20, false).is_ok());
   }

   #[test]
   fn titles_cannot_contain_links() {
      for link in [
         "https://example.test",
         "HTTP://example.test",
         "www.example.test",
      ] {
         let form = SubmissionForm {
            title: format!("Source {link}"),
            ..good_form()
         };
         assert!(has(&errors_of(form), "title", "no_links"));
      }
   }

   #[test]
   fn every_field_error_is_reported_at_once() {
      let errors = errors_of(bad_form());
      assert!(
         errors
            .iter()
            .any(|e| e.field == "title" && e.code == "too_long" && e.max == Some(120))
      );
      assert!(has(&errors, "name", "required"));
      assert!(has(&errors, "privacy", "must_accept"));
      assert!(has(&errors, "sources", "sources_count"));
   }

   #[test]
   fn nine_sources_are_too_many() {
      let form = SubmissionForm {
         sources: (0..9)
            .map(|_| SourceForm {
               basis: "scripture".into(),
               citation: "Gen 1:1".into(),
               link: None,
            })
            .collect(),
         ..good_form()
      };
      assert!(has(&errors_of(form), "sources", "sources_count"));
   }

   #[test]
   fn every_basis_accepts_a_citation_without_a_link() {
      let form = SubmissionForm {
         sources: ["scripture", "publication", "historical"]
            .into_iter()
            .map(|basis| SourceForm {
               basis: basis.into(),
               citation: "Citation".into(),
               link: None,
            })
            .collect(),
         ..good_form()
      };
      let clean = validate_form(form).unwrap();
      assert_eq!(clean.sources.len(), 3);
      assert!(clean.sources.iter().all(|source| source.link.is_none()));
   }

   #[test]
   fn phone_links_are_normalized_in_both_fields() {
      for (input, expected) in [
         ("https://wol.jw.org/it/wol", "https://wol.jw.org/it/wol"),
         (" Https://wol.jw.org/it/WOL ", "https://wol.jw.org/it/WOL"),
         ("wol.jw.org/it/wol", "https://wol.jw.org/it/wol"),
         ("wol.jw.org:443?q=1", "https://wol.jw.org:443?q=1"),
      ] {
         let mut form = good_form();
         form.existing_entry = Some(input.into());
         form.sources[0].link = Some(input.into());
         let clean = validate_form(form).unwrap();
         assert_eq!(clean.existing_entry.as_deref(), Some(expected));
         assert_eq!(clean.sources[0].link.as_deref(), Some(expected));
      }
   }

   #[test]
   fn insecure_schemes_and_non_hosts_are_not_upgraded() {
      for (input, code) in [
         ("http://wol.jw.org/x", "https_only"),
         ("HTTP://wol.jw.org/x", "https_only"),
         ("ftp://wol.jw.org/x", "https_only"),
         ("relative/path", "https_only"),
         ("//wol.jw.org/x", "https_only"),
         ("https://wol.jw.org/a b", "invalid"),
         ("wol.jw.org/a b", "invalid"),
      ] {
         let mut form = good_form();
         form.existing_entry = Some(input.into());
         form.sources[0].link = Some(input.into());
         let errors = errors_of(form);
         assert!(has(&errors, "existingEntry", code), "{input}");
         assert!(has(&errors, "sources[0].link", code), "{input}");
      }
   }

   #[test]
   fn links_that_browsers_would_read_as_another_host_are_invalid() {
      for input in [
         r"https://evil.example\.wol.jw.org/x",
         r"evil.example\.wol.jw.org/x",
         r"https://wol.jw.org/a\b",
         "https://wol.jw.org%2eevil.example/x",
         "https://wol.jw.org:80a/x",
      ] {
         let mut form = good_form();
         form.existing_entry = Some(input.into());
         form.sources[0].link = Some(input.into());
         let errors = errors_of(form);
         assert!(has(&errors, "existingEntry", "invalid"), "{input}");
         assert!(has(&errors, "sources[0].link", "invalid"), "{input}");
      }
      assert!(has_real_host("https://wol.jw.org:8443/x"));
   }

   #[test]
   fn international_and_underscore_hosts_get_their_own_hint() {
      for input in [
         "https://wol_jw.org/x",
         "https://exämple.org/x",
         "https://w\u{043E}l.jw.org/x",
         "exämple.org/x",
         "a_b.example.org",
      ] {
         let mut form = good_form();
         form.existing_entry = Some(input.into());
         form.sources[0].link = Some(input.into());
         let errors = errors_of(form);
         assert!(has(&errors, "existingEntry", "host_chars"), "{input}");
         assert!(has(&errors, "sources[0].link", "host_chars"), "{input}");
      }
      // text that is no host at all keeps the general message
      let mut form = good_form();
      form.sources[0].link = Some("perché".into());
      assert!(has(&errors_of(form), "sources[0].link", "https_only"));
      // the punycode form passes
      let mut form = good_form();
      form.sources[0].link = Some("https://xn--exmple-cua.org/x".into());
      assert!(validate_form(form).is_ok());
   }

   #[test]
   fn only_plain_https_hosts_are_safe_to_link() {
      for (link, authority) in [
         ("https://wol.jw.org/x", "wol.jw.org"),
         ("https://wol.jw.org", "wol.jw.org"),
         ("https://a.example:8443?q=1", "a.example:8443"),
         ("https://Wol.JW.org#f", "Wol.JW.org"),
      ] {
         assert_eq!(safe_link_authority(link), Some(authority), "{link}");
      }
      for link in [
         r"https://evil.example\wol.jw.org/x",
         r"https://wol.jw.org/a\b",
         "https://w\u{043E}l.jw.org/x",
         "https://wol.jw.org%2eevil.example/x",
         "https://u@wol.jw.org/x",
         "https://wol_jw.org/x",
         "https://wol.jw.org:x/",
         "https://wol.jw.org/a b",
         "https://wol.jw.org/\u{200B}",
         "http://wol.jw.org/x",
         "HTTPS://wol.jw.org/x",
         "javascript:alert(1)",
         "https://",
         "https://nodot/x",
      ] {
         assert_eq!(safe_link_authority(link), None, "{link}");
      }
   }

   #[test]
   fn a_normalized_link_must_still_fit_the_field_limit() {
      let input = "wol.jw.org/";
      let mut form = good_form();
      form.existing_entry = Some(format!("{input}{}", "x".repeat(EXISTING_MAX - input.len())));
      form.sources[0].link = Some(format!("{input}{}", "x".repeat(LINK_MAX - input.len())));
      let errors = errors_of(form);
      assert!(has(&errors, "existingEntry", "too_long"));
      assert!(has(&errors, "sources[0].link", "too_long"));
   }

   #[test]
   fn a_link_needs_a_real_host() {
      let with = |link: &str| SubmissionForm {
         sources: vec![SourceForm {
            basis: "publication".into(),
            citation: "it-1 p. 460".into(),
            link: Some(link.to_owned()),
         }],
         ..good_form()
      };
      for bad in [
         "https://",
         "https:///path",
         "https://?q=1",
         "https://#frag",
         "https://user@wol.jw.org/x",
         "https://localhost/x",
         "https://nodot/x",
      ] {
         assert!(
            has(&errors_of(with(bad)), "sources[0].link", "invalid"),
            "{bad}"
         );
      }
      assert!(validate_form(with("https://wol.jw.org?x=1")).is_ok());
      let mut form = good_form();
      form.existing_entry = Some("https://".into());
      assert!(has(&errors_of(form), "existingEntry", "invalid"));
   }

   #[test]
   fn the_name_is_kept_only_with_credit() {
      let form = SubmissionForm {
         credit: true,
         name: Some(" Anna Maria ".into()),
         ..good_form()
      };
      assert_eq!(
         validate_form(form).unwrap().credit_name.as_deref(),
         Some("Anna Maria")
      );
   }

   #[test]
   fn html_in_free_text_is_refused() {
      let form = SubmissionForm {
         claim: "see <script>x</script>".into(),
         ..good_form()
      };
      assert!(has(&errors_of(form), "claim", "html"));
   }

   #[test]
   fn names_follow_the_rule() {
      for ok in [
         "Anna Maria",
         "J.R.R. Tolkien",
         "O'Brien",
         "Jean-Luc",
         "Luca 2024",
         "Zoë",
      ] {
         assert!(check_name(ok).is_ok(), "{ok}");
      }
      for bad in [
         "visit spam.com",
         "a@b",
         "John 12345",
         "http x",
         "www.x",
         "Anna <3",
      ] {
         assert_eq!(check_name(bad), Err("name"), "{bad}");
      }
      assert_eq!(check_name(&"a".repeat(81)), Err("too_long"));
   }

   #[test]
   fn emails_follow_the_rule() {
      assert_eq!(check_email("a+b@b.it").unwrap(), "a+b@b.it");
      for c in ['<', '>', ',', ';', '"', '(', ')', ' ', '\u{00a0}'] {
         assert_eq!(check_email(&format!("a{c}@b.it")), Err("email"));
         assert_eq!(check_email(&format!("a@b{c}.it")), Err("email"));
      }
      assert_eq!(check_email(" me@example.com ").unwrap(), "me@example.com");
      assert_eq!(check_email("me @example.com"), Err("email"));
      for bad in ["a", "a@b", "@b.it", "a@@b.it", "a b@c.it", "a@b .it"] {
         assert_eq!(check_email(bad), Err("email"), "{bad}");
      }
      assert_eq!(
         check_email(&format!("{}@b.it", "a".repeat(65))),
         Err("email")
      );
      for bad in [
         "reader@example..org",
         "a@-b.it",
         "a@b-.it",
         "a@b.-it",
         "a@b.it-",
         "a@.b.it",
      ] {
         assert_eq!(check_email(bad), Err("email"), "{bad}");
      }
      let long = format!("x@{}.it", "a".repeat(252));
      assert_eq!(check_email(&long), Err("too_long"));
   }

   #[test]
   fn html_is_found_outside_code_only() {
      assert!(has_html("a <b>bold</b>"));
      assert!(has_html("</script>"));
      assert!(has_html("<!-- x -->"));
      assert!(!has_html("use `<div>` here"));
      assert!(!has_html("x < 5 and y>3"));
      assert!(!has_html("```\n<div>\n```"));
      assert!(has_html("```\n<div>\n"));
   }

   #[test]
   fn links_are_extracted() {
      assert_eq!(
         links("see https://a.it/x, and http://b.it."),
         vec!["https://a.it/x", "http://b.it"]
      );
   }

   #[test]
   fn answers_are_long_multiline_and_html_free() {
      assert_eq!(check_answer("a\nb").unwrap(), "a\nb");
      assert_eq!(check_answer("<b>"), Err("html"));
      assert_eq!(check_answer(&"a".repeat(10_001)), Err("too_long"));
   }

   #[test]
   fn an_old_notice_version_asks_for_a_reload() {
      let form = SubmissionForm {
         notice_version: "2026-01-01".into(),
         ..good_form()
      };
      assert!(has(&errors_of(form), "privacy", "notice_changed"));
      // the notice before private links went into mail
      let form = SubmissionForm {
         notice_version: "2026-12-05".into(),
         ..good_form()
      };
      assert!(has(&errors_of(form), "privacy", "notice_changed"));
      assert_eq!(NOTICE_VERSION, "2026-12-09");
   }
   #[test]
   fn letters_split_by_a_dropped_invisible_character_still_compose() {
      // "e", zero-width space, combining acute accent: the accent must join the "e".
      assert_eq!(
         clean_text("caff e\u{200B}\u{301}", 50, false).unwrap(),
         "caff \u{e9}"
      );
   }
}
