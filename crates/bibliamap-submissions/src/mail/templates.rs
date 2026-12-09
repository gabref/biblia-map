//! Every email, as a designed HTML part and a plain-text part with the same content.
//!
//! The HTML is table-based with inline styles (many mail clients drop `<style>`), uses the light
//! theme of `frontend/src/styles/tokens.css` and loads nothing remote: no images, web fonts or
//! tracking. Everything a person typed is escaped; links they typed in free text are shown, not
//! linked, and broken up with zero-width spaces so clients do not link them either. Contributor
//! mail carries the private receipt link; queued mail holds `outbox::RECEIPT_LINK` and a variant
//! without the link, and the outbox picks one at send time.

use super::outbox::{LINK_END, LINK_OFF, LINK_ON, RECEIPT_LINK};
use crate::admin::html::escape;
use crate::model::{Basis, Kind, Lang};
use crate::store::SourceRow;
use crate::trust::{self, Trust};

const SUBJECT_TITLE_MAX: usize = 80;

// Light-theme tokens (tokens.css). Red is kept for danger, which mail never shows.
const BG: &str = "#f3f4f1";
const SURFACE: &str = "#ffffff";
const BORDER: &str = "#dcdedb";
const RULE: &str = "#e7e8e4";
const INK: &str = "#151922";
const INK_2: &str = "#454c59";
const INK_3: &str = "#626978";
const ACCENT: &str = "#2b4c9b";
const ACCENT_SOFT: &str = "#e3e9f7";
const ON_ACCENT: &str = "#ffffff";
const GILT: &str = "#a06e0a";
const GILT_WASH: &str = "#fbf6e6";
const GILT_SOFT: &str = "#f6ecce";
const GILT_INK: &str = "#7a5608";
const SUCCESS: &str = "#2a7550";
const SUCCESS_SOFT: &str = "#e0f1e7";

const SANS: &str = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const SERIF: &str = "'Iowan Old Style','Palatino Linotype',Palatino,Georgia,serif";
const MONO: &str = "ui-monospace,'SF Mono',Menlo,Consolas,monospace";
/// Lets a long unbroken word (a URL, a run of letters) wrap instead of widening the mail.
const WRAP: &str = "overflow-wrap:anywhere;word-break:break-word;";

/// A rendered mail: the subject, the plain-text part and the HTML part.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Mail {
   pub subject: String,
   pub text: String,
   pub html: String,
}

/// The contributor's private receipt link, as a mail gets it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ReceiptLink<'a> {
   /// The address itself (samples and tests).
   Url(&'a str),
   /// Queued mail: both variants, the link as `RECEIPT_LINK`; the outbox keeps one at send time.
   Queued,
   /// No link: the mail points to the link the contributor kept.
   Missing,
}

/// Escaped, with zero-width spaces in anything that looks like a URL, so mail clients do not
/// make it a link. Only for the HTML part.
fn defanged(s: &str) -> String {
   let html = escape(s);
   let mut out = String::with_capacity(html.len());
   for (i, word) in html.split(' ').enumerate() {
      if i > 0 {
         out.push(' ');
      }
      let lower = word.to_ascii_lowercase();
      if lower.contains("://") || lower.contains("www.") {
         out.push_str(
            &word
               .replacen("://", ":&#8203;//", 1)
               .replace('.', "&#8203;."),
         );
      } else {
         out.push_str(word);
      }
   }
   out
}

/// Escaped and defanged, with line breaks kept.
fn multiline(s: &str) -> String {
   s.split('\n').map(defanged).collect::<Vec<_>>().join("<br>")
}

/// Escaped and defanged, with every reference (`RS-2026-0007`) kept on one line.
fn prose(s: &str) -> String {
   let html = defanged(s);
   let mut out = String::with_capacity(html.len());
   let mut rest = html.as_str();
   while let Some(i) = rest.find("RS-") {
      let tail = &rest[i + 3..];
      let year = tail.bytes().take_while(u8::is_ascii_digit).count();
      let seq = tail[year..]
         .strip_prefix('-')
         .map_or(0, |t| t.bytes().take_while(u8::is_ascii_digit).count());
      if year == 4 && seq > 0 {
         let end = i + 3 + year + 1 + seq;
         out.push_str(&rest[..i]);
         out.push_str(&format!(
            "<span style=\"white-space:nowrap;\">{}</span>",
            &rest[i..end]
         ));
         rest = &rest[end..];
      } else {
         out.push_str(&rest[..i + 3]);
         rest = &rest[i + 3..];
      }
   }
   out.push_str(rest);
   out
}

/// A small rounded label.
fn pill(text: &str, background: &str, color: &str) -> String {
   format!(
      "<span style=\"display:inline-block;padding:0 8px;border-radius:999px;background-color:{background};color:{color};font-family:{SANS};font-size:12px;line-height:20px;font-weight:600;letter-spacing:0;text-transform:none;white-space:nowrap;\">{}</span>",
      escape(text)
   )
}

/// The body of one mail, built block by block in both formats at once.
struct Doc {
   lang: Lang,
   text: String,
   html: String,
}

const LABEL_STYLE: &str = "margin:0 0 4px;font-size:11px;line-height:16px;font-weight:600;letter-spacing:1px;text-transform:uppercase;";
const VALUE: (u32, u32) = (15, 23);

impl Doc {
   fn new(lang: Lang, eyebrow: &str, heading: &str) -> Doc {
      Doc::with_eyebrow(lang, eyebrow, &escape(eyebrow), heading)
   }

   /// `eyebrow_html` is the eyebrow already escaped, possibly with markup.
   fn with_eyebrow(lang: Lang, eyebrow: &str, eyebrow_html: &str, heading: &str) -> Doc {
      let rule = "=".repeat(heading.chars().count());
      Doc {
         lang,
         text: format!("{eyebrow}\n\n{heading}\n{rule}\n\n"),
         html: format!(
            "<p style=\"margin:0 0 8px;font-family:{SANS};font-size:12px;line-height:20px;font-weight:600;letter-spacing:1.2px;text-transform:uppercase;color:{INK_3};\">{eyebrow_html}</p>\n\
             <h1 style=\"margin:0 0 16px;font-family:{SERIF};font-size:22px;line-height:29px;font-weight:600;letter-spacing:-0.4px;color:{INK};{WRAP}\">{}</h1>\n",
            prose(heading)
         ),
      }
   }

   /// Starts or ends one variant of a queued mail (see `ReceiptLink::Queued`).
   fn mark(&mut self, marker: &str) {
      self.text.push_str(marker);
      self.html.push_str(marker);
   }

   /// `with(link)` for a known link, `without()` for none, or both, marked, for queued mail.
   fn link_variants(
      &mut self,
      link: ReceiptLink,
      with: impl Fn(&mut Doc, &str),
      without: impl Fn(&mut Doc),
   ) {
      match link {
         ReceiptLink::Url(url) => with(self, url),
         ReceiptLink::Missing => without(self),
         ReceiptLink::Queued => {
            self.mark(LINK_ON);
            with(self, RECEIPT_LINK);
            self.mark(LINK_OFF);
            without(self);
            self.mark(LINK_END);
         }
      }
   }

   fn para(&mut self, s: &str) {
      self.para_html(s, &prose(s));
   }

   /// A paragraph whose HTML (`html`, already escaped) carries emphasis.
   fn para_html(&mut self, text: &str, html: &str) {
      self.text.push_str(&format!("{text}\n\n"));
      self.html.push_str(&format!(
         "<p style=\"margin:0 0 16px;font-family:{SANS};font-size:16px;line-height:24px;color:{INK};{WRAP}\">{html}</p>\n"
      ));
   }

   fn small(&mut self, s: &str) {
      self.small_html(s, &prose(s));
   }

   fn small_html(&mut self, text: &str, html: &str) {
      self.text.push_str(&format!("{text}\n\n"));
      self.html.push_str(&format!(
         "<p style=\"margin:0 0 14px;font-family:{SANS};font-size:14px;line-height:21px;color:{INK_2};{WRAP}\">{html}</p>\n"
      ));
   }

   /// Text someone wrote for the reader (a question, an answer), set apart.
   fn quote(&mut self, s: &str) {
      self.text.push_str(&format!("{s}\n\n"));
      self.html.push_str(&format!(
         "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"margin:0 0 20px;\"><tr>\
          <td bgcolor=\"{GILT_WASH}\" style=\"border-left:3px solid {GILT};background-color:{GILT_WASH};padding:14px 16px;font-family:{SERIF};font-size:17px;line-height:26px;color:{INK};{WRAP}\">{}</td>\
          </tr></table>\n",
         multiline(s)
      ));
   }

   /// The button alone, HTML only.
   fn button_html(&mut self, label: &str, url: &str, margin: &str) {
      let url = escape(url);
      self.html.push_str(&format!(
         "<table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"margin:{margin};\"><tr>\
          <td bgcolor=\"{ACCENT}\" style=\"border-radius:6px;background-color:{ACCENT};\">\
          <a href=\"{url}\" target=\"_blank\" style=\"display:inline-block;padding:13px 22px;font-family:{SANS};font-size:16px;line-height:20px;font-weight:600;color:{ON_ACCENT};text-decoration:none;border-radius:6px;background-color:{ACCENT};\">{}</a>\
          </td></tr></table>\n",
         escape(label)
      ));
   }

   /// The main action: the button, and in the text part the label and the address.
   fn button_only(&mut self, label: &str, url: &str) {
      self.text.push_str(&format!("{label}:\n{url}\n\n"));
      self.button_html(label, url, "4px 0 16px");
   }

   /// The address written out, for clients that hide buttons. HTML only: the text part has it.
   fn fallback(&mut self, fallback: &str, url: &str) {
      let url = escape(url);
      self.html.push_str(&format!(
         "<p style=\"margin:0 0 16px;font-family:{SANS};font-size:13px;line-height:20px;color:{INK_3};\">{}<br>\
          <a href=\"{url}\" target=\"_blank\" style=\"font-family:{MONO};font-size:12px;line-height:18px;color:{ACCENT};word-break:break-all;\">{url}</a></p>\n",
         escape(fallback)
      ));
   }

   fn button(&mut self, label: &str, url: &str, fallback: &str) {
      self.button_only(label, url);
      self.fallback(fallback, url);
   }

   /// Short labelled values side by side, wrapping on narrow screens: `(label, text, html)`. An
   /// empty `text` leaves the item out of the text part (a row lower down says it in full).
   fn facts(&mut self, items: &[(&str, &str, &str)]) {
      self.html.push_str("<div style=\"margin:0 0 8px;\">");
      for (label, text, html) in items {
         if !text.is_empty() {
            self.text.push_str(&format!("{label}: {text}\n"));
         }
         self.html.push_str(&format!(
            "<div style=\"display:inline-block;vertical-align:top;margin:0 28px 10px 0;\">\
             <p style=\"{LABEL_STYLE}font-family:{SANS};color:{INK_3};\">{}</p>\
             <p style=\"margin:0;font-family:{SANS};font-size:15px;line-height:22px;color:{INK};white-space:nowrap;\">{html}</p></div>",
            escape(label)
         ));
      }
      self.text.push('\n');
      self.html.push_str("</div>\n");
   }

   /// One labelled value: `text` for the plain part, `html` already escaped. A `block` value
   /// starts on the line under its label in the text part; `size` is font size and line height.
   fn row(&mut self, label: &str, text: &str, html: &str, block: bool, size: (u32, u32)) {
      if block || text.contains('\n') {
         if !self.text.ends_with("\n\n") {
            self.text.push('\n');
         }
         self.text.push_str(&format!("{label}:\n{text}\n\n"));
      } else {
         self.text.push_str(&format!("{label}: {text}\n"));
      }
      self.row_html(label, html, size);
   }

   /// One labelled value in the HTML part only.
   fn row_html(&mut self, label: &str, html: &str, size: (u32, u32)) {
      let (font, line) = size;
      self.html.push_str(&format!(
         "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\"><tr>\
          <td style=\"border-top:1px solid {RULE};padding:10px 0;\">\
          <p style=\"{LABEL_STYLE}font-family:{SANS};color:{INK_3};\">{}</p>\
          <div style=\"font-family:{SANS};font-size:{font}px;line-height:{line}px;color:{INK};{WRAP}\">{html}</div>\
          </td></tr></table>\n",
         escape(label)
      ));
   }

   fn field(&mut self, label: &str, text: &str, html: &str) {
      self.row(label, text, html, false, VALUE);
   }

   /// A heading that groups the rows under it.
   fn group(&mut self, title: &str) {
      if !self.text.ends_with("\n\n") {
         self.text.push('\n');
      }
      self.text.push_str(&format!("{title}\n\n"));
      self.html.push_str(&format!(
         "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\"><tr>\
          <td style=\"border-top:2px solid {BORDER};padding:16px 0 4px;font-family:{SERIF};font-size:17px;line-height:24px;font-weight:600;color:{INK};\">{}</td>\
          </tr></table>\n",
         escape(title)
      ));
   }

   fn finish(mut self, subject: String, preheader: &str, footer: &str) -> Mail {
      let body = self.text.strip_suffix(LINK_END).unwrap_or(&self.text);
      if !body.ends_with("\n\n") {
         self.text.push('\n');
      }
      let text = format!("{}-- \nBibliaMap\n{footer}\n", self.text);
      let lang = self.lang.as_str();
      // The ink parts are borders: forced dark lightens borders but keeps a dark background dark,
      // which would leave only the gilt notch on a dark page.
      let rule = format!(
         "<table role=\"presentation\" width=\"4\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\"><tr>\
          <td width=\"4\" height=\"8\" bgcolor=\"{GILT}\" style=\"width:4px;height:8px;background-color:{GILT};border-top:9px solid {INK};border-bottom:9px solid {INK};font-size:0;line-height:0;\">&nbsp;</td>\
          </tr></table>"
      );
      let html = format!(
         "<!doctype html>\n<html lang=\"{lang}\">\n<head>\n<meta charset=\"utf-8\">\n\
          <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n\
          <meta name=\"x-apple-disable-message-reformatting\">\n\
          <meta name=\"color-scheme\" content=\"light\">\n<meta name=\"supported-color-schemes\" content=\"light\">\n\
          <title>{title}</title>\n</head>\n\
          <body style=\"margin:0;padding:0;background-color:{BG};-webkit-text-size-adjust:100%;\">\n\
          <div style=\"display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;mso-hide:all;\">{preheader}</div>\n\
          <table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" bgcolor=\"{BG}\" style=\"background-color:{BG};\">\
          <tr><td align=\"center\" style=\"padding:24px 12px 32px;\">\n\
          <!--[if mso]><table role=\"presentation\" width=\"600\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\"><tr><td><![endif]-->\n\
          <table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"max-width:600px;\">\n\
          <tr><td style=\"padding:0 4px 14px;\">\
          <table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\"><tr>\
          <td width=\"4\" style=\"width:4px;\">{rule}</td>\
          <td style=\"padding-left:10px;font-family:{SERIF};font-size:20px;line-height:26px;font-weight:600;letter-spacing:-0.36px;color:{INK};\">BibliaMap</td>\
          </tr></table></td></tr>\n\
          <tr><td bgcolor=\"{SURFACE}\" style=\"background-color:{SURFACE};border:1px solid {BORDER};border-radius:10px;padding:28px 24px 12px;text-align:left;\">\n\
          {body}</td></tr>\n\
          <tr><td style=\"padding:16px 4px 0;font-family:{SANS};font-size:13px;line-height:20px;color:{INK_3};text-align:left;\">{footer}</td></tr>\n\
          </table>\n<!--[if mso]></td></tr></table><![endif]-->\n</td></tr></table>\n</body>\n</html>\n",
         title = escape(&subject),
         preheader = defanged(preheader),
         body = self.html,
         footer = escape(footer),
      );
      Mail {
         subject,
         text,
         html,
      }
   }
}

fn muted(s: &str) -> String {
   format!("<span style=\"color:{INK_3};\">{}</span>", escape(s))
}

const OWNER_FOOTER: &str = "Sent to the owner by the BibliaMap research service.";
const ADMIN_FOOTER: &str = "Sent by the BibliaMap research service.";
const OWNER_FALLBACK: &str = "If the button does not work, open this link:";
const OPEN_ADMIN: &str = "Open in admin";

fn kind_label(kind: Kind) -> &'static str {
   match kind {
      Kind::Person => "Person",
      Kind::Event => "Event",
      Kind::Place => "Place",
      Kind::Prophecy => "Prophecy",
      Kind::Writing => "Writing",
      Kind::Other => "Other",
   }
}

fn basis_label(basis: Basis) -> &'static str {
   match basis {
      Basis::Scripture => "Scripture",
      Basis::Publication => "Publication",
      Basis::Historical => "Historical",
   }
}

fn lang_label(lang: Lang) -> &'static str {
   match lang {
      Lang::En => "English",
      Lang::It => "Italian",
   }
}

/// At most `max` characters, the last one an ellipsis when cut.
fn cut(s: &str, max: usize) -> String {
   if s.chars().count() <= max {
      return s.to_owned();
   }
   let mut out: String = s.chars().take(max - 1).collect();
   out.push('…');
   out
}

/// A link someone typed (a source, the existing entry). Clickable, with its host in bold so the
/// reader sees where it goes, only when it goes to a trusted site and cannot mislead
/// (`Trust::clickable`: lowercase `https://`, an ASCII host of `[A-Za-z0-9.-]` with an optional
/// port, no `\`, `@` or `%`). Anything else is defanged text with an "Unknown site" label and two
/// links that check it first. Returns the text part (lines after the link) and the HTML.
fn typed_link(link: &str, trust: &Trust) -> (String, String) {
   if let Some(authority) = trust.clickable(link) {
      let path = &link["https://".len() + authority.len()..];
      return (
         String::new(),
         format!(
            "<a href=\"{}\" target=\"_blank\" rel=\"noopener noreferrer\" style=\"color:{ACCENT};word-break:break-all;\">https://<strong>{}</strong>{}</a>",
            escape(link),
            escape(authority),
            escape(path)
         ),
      );
   }
   let label = if trust.trusts_link(link) {
      "Not linked"
   } else {
      "Unknown site"
   };
   let google = trust::google_check(link);
   let virustotal = trust::virustotal_check(link);
   let check = |url: &str, text: &str| {
      format!(
         "<a href=\"{}\" target=\"_blank\" rel=\"noopener noreferrer\" style=\"color:{ACCENT};font-size:13px;line-height:22px;font-weight:600;\">{text}</a>",
         escape(url)
      )
   };
   (
      format!(
         "[{label}, not linked] {}: {google}\n{}: {virustotal}",
         trust::GOOGLE_LABEL,
         trust::VIRUSTOTAL_LABEL
      ),
      format!(
         "<span style=\"font-family:{MONO};font-size:13px;line-height:20px;color:{INK};word-break:break-all;\">{}</span> {}<br>{} &middot; {}",
         defanged(link),
         pill(label, GILT_SOFT, GILT_INK),
         check(&google, trust::GOOGLE_LABEL),
         check(&virustotal, trust::VIRUSTOTAL_LABEL)
      ),
   )
}

/// `link`, then the lines `typed_link` gives for the text part, indented by `indent`.
fn typed_link_text(link: &str, extra: &str, indent: &str) -> String {
   let mut out = link.to_owned();
   for line in extra.lines() {
      out.push_str(&format!("\n{indent}{line}"));
   }
   out
}

/// An email address as a `mailto:` link when it is plain ASCII without URL syntax, else as text.
fn mail_link(address: &str) -> String {
   let plain = address
      .bytes()
      .all(|b| b.is_ascii_graphic() && !matches!(b, b'?' | b'%' | b'&' | b'/' | b':' | b'#'));
   if !plain {
      return defanged(address);
   }
   format!(
      "<a href=\"mailto:{0}\" style=\"color:{ACCENT};word-break:break-all;\">{0}</a>",
      escape(address)
   )
}

/// Everything the owner needs to judge a new submission without opening the admin.
#[derive(Debug, Clone)]
pub struct OwnerNotice<'a> {
   pub reference: &'a str,
   pub kind: Kind,
   pub lang: Lang,
   pub title: &'a str,
   pub existing_entry: Option<&'a str>,
   pub claim: &'a str,
   pub sources: &'a [SourceRow],
   pub reasoning: Option<&'a str>,
   /// The name to credit, `None` when the contributor asked for no credit.
   pub credit_name: Option<&'a str>,
   pub email: Option<&'a str>,
   pub spam_score: u32,
   pub spam_reasons: &'a [String],
   pub receipt: ReceiptLink<'a>,
   pub admin_url: &'a str,
   /// The trusted list when the mail is sent: decides which links are clickable.
   pub trust: &'a Trust,
}

/// How many links go outside the trusted list, a warning past 5 sites, and the outside links
/// written in the text (the others sit with their source or the existing entry).
fn links_row(doc: &mut Doc, n: &OwnerNotice) {
   let mut all: Vec<String> = Vec::new();
   all.extend(n.existing_entry.map(str::to_owned));
   all.extend(n.sources.iter().filter_map(|s| s.link.clone()));
   let mut in_text = crate::validate::links(n.claim);
   for s in n.sources {
      in_text.extend(crate::validate::links(&s.citation));
   }
   if let Some(r) = n.reasoning {
      in_text.extend(crate::validate::links(r));
   }
   all.extend(in_text.iter().cloned());
   if all.is_empty() {
      return;
   }
   let outside = n.trust.outside(all.iter().map(String::as_str));
   let sentence = outside.sentence(n.trust);
   let mut text = sentence.clone();
   let mut html = escape(&sentence);
   if outside.many() {
      text.push_str(" (more than 5 outside sites)");
      html.push_str(&format!(
         " {}",
         pill("More than 5 outside sites", GILT_SOFT, GILT_INK)
      ));
   }
   let mut seen = std::collections::BTreeSet::new();
   let listed: Vec<&String> = in_text
      .iter()
      .filter(|l| !n.trust.trusts_link(l))
      .filter(|l| seen.insert(l.as_str()))
      .collect();
   if !listed.is_empty() {
      text.push_str("\nWritten in the text:");
      html.push_str(&format!(
         "<div style=\"margin-top:8px;font-size:12px;line-height:16px;font-weight:600;letter-spacing:1px;text-transform:uppercase;color:{INK_3};\">Written in the text</div>"
      ));
      for l in listed {
         let (extra, link_html) = typed_link(l, n.trust);
         text.push_str(&format!("\n- {}", typed_link_text(l, &extra, "  ")));
         html.push_str(&format!(
            "<div style=\"margin-top:6px;font-size:14px;line-height:22px;\">{link_html}</div>"
         ));
      }
   }
   doc.row("Links", &text, &html, true, VALUE);
}

/// What the owner notice shows when the contributor's link cannot be rebuilt.
pub const OWNER_NO_LINK: &str = "Private link unavailable (server key changed)";

/// The owner's notice of a new submission: every field, the contributor's private link and the
/// admin link.
pub fn new_submission(n: &OwnerNotice) -> Mail {
   let reference = n.reference;
   let kind = kind_label(n.kind);
   let language = lang_label(n.lang);
   let not_flagged = pill("Not flagged", SUCCESS_SOFT, SUCCESS);
   let mut doc = Doc::new(Lang::En, &format!("New research · {reference}"), n.title);
   doc.facts(&[
      ("Kind", kind, kind),
      ("Language", language, language),
      ("Spam check", "", &not_flagged),
   ]);
   doc.button_html(OPEN_ADMIN, n.admin_url, "4px 0 20px");

   doc.row("Claim", n.claim, &multiline(n.claim), true, (16, 25));
   match n.existing_entry {
      Some(entry) => {
         let (extra, html) = typed_link(entry, n.trust);
         doc.field("Existing entry", &typed_link_text(entry, &extra, ""), &html);
      }
      None => doc.field("Existing entry", "New entry", &muted("New entry")),
   }

   let mut text = String::new();
   let mut html = String::new();
   for (i, source) in n.sources.iter().enumerate() {
      let basis = basis_label(source.basis);
      text.push_str(&format!("{}. [{basis}] {}", i + 1, source.citation));
      html.push_str(&format!(
         "<div style=\"margin:{};\">{} {}",
         if i == 0 { "0" } else { "14px 0 0" },
         pill(basis, ACCENT_SOFT, ACCENT),
         multiline(&source.citation)
      ));
      if let Some(link) = &source.link {
         let (extra, link_html) = typed_link(link, n.trust);
         text.push_str(&format!("\n   {}", typed_link_text(link, &extra, "   ")));
         html.push_str(&format!(
            "<div style=\"margin-top:4px;font-size:14px;line-height:22px;\">{link_html}</div>"
         ));
      }
      text.push('\n');
      html.push_str("</div>");
   }
   doc.row("Sources", text.trim_end(), &html, true, VALUE);
   match n.reasoning {
      Some(r) => doc.row("Reasoning", r, &multiline(r), true, VALUE),
      None => doc.row_html("Reasoning", &muted("None"), VALUE),
   }
   links_row(&mut doc, n);

   doc.group("Contributor");
   match n.credit_name {
      Some(name) => doc.field(
         "Name for credit",
         &format!("{name} (needs approval)"),
         &format!(
            "{} {}",
            defanged(name),
            pill("Needs approval", GILT_SOFT, GILT_INK)
         ),
      ),
      None => doc.field(
         "Name for credit",
         "No credit requested",
         &muted("No credit requested"),
      ),
   }
   match n.email {
      Some(email) => doc.field("Email", email, &mail_link(email)),
      None => doc.field(
         "Email",
         "Not given: no mail can reach the contributor",
         &muted("Not given: no mail can reach the contributor"),
      ),
   }
   doc.link_variants(
      n.receipt,
      |doc, url| {
         doc.text
            .push_str(&format!("Contributor’s private link (do not share or forward):\n{url}\n"));
         let url = escape(url);
         doc.html.push_str(&format!(
            "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\"><tr>\
             <td style=\"border-top:1px solid {RULE};padding:10px 0;\">\
             <p style=\"{LABEL_STYLE}font-family:{SANS};color:{INK_3};\">Contributor’s private link</p>\
             <table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\"><tr>\
             <td bgcolor=\"{GILT_WASH}\" style=\"background-color:{GILT_WASH};border-left:3px solid {GILT};padding:12px 14px;\">\
             <p style=\"margin:0 0 6px;font-family:{SANS};font-size:14px;line-height:21px;color:{INK};\"><strong>Do not share or forward.</strong> Anyone with this link can change or withdraw the submission.</p>\
             <a href=\"{url}\" target=\"_blank\" style=\"font-family:{MONO};font-size:12px;line-height:18px;color:{ACCENT};word-break:break-all;\">{url}</a>\
             </td></tr></table></td></tr></table>\n"
         ));
      },
      |doc| doc.field("Contributor’s private link", OWNER_NO_LINK, &muted(OWNER_NO_LINK)),
   );
   // Outside sites are not spam signals: the Links row reports them.
   let reasons: Vec<&str> = n
      .spam_reasons
      .iter()
      .map(String::as_str)
      .filter(|r| !r.starts_with("unknown host "))
      .collect();
   let signals = if reasons.is_empty() {
      "no signals".to_owned()
   } else {
      format!("signals: {}", reasons.join("; "))
   };
   doc.field(
      "Spam check",
      &format!("Not flagged, score {}, {signals}", n.spam_score),
      &format!(
         "{not_flagged} score {}, {}",
         n.spam_score,
         defanged(&signals)
      ),
   );

   doc.text.push('\n');
   doc.html.push_str(&format!(
      "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\"><tr><td style=\"border-top:1px solid {RULE};padding:16px 0 0;\">\n"
   ));
   doc.button(OPEN_ADMIN, n.admin_url, OWNER_FALLBACK);
   doc.html.push_str("</td></tr></table>\n");

   let subject = format!(
      "New research: {} ({reference})",
      cut(n.title, SUBJECT_TITLE_MAX)
   );
   let preheader = format!("{kind} · {}", cut(n.claim, 110));
   doc.finish(subject, &preheader, OWNER_FOOTER)
}

/// The owner's notice that the contributor answered, with the answer.
pub fn contributor_answered(reference: &str, answer: &str, admin_url: &str) -> Mail {
   let mut doc = Doc::new(
      Lang::En,
      &format!("Answer · {reference}"),
      "The contributor answered",
   );
   doc.para(&format!(
      "The contributor answered your question on {reference}. The submission is back in review. Their answer:"
   ));
   doc.quote(answer);
   doc.button(OPEN_ADMIN, admin_url, OWNER_FALLBACK);
   doc.finish(
      format!("[BibliaMap] Answer on {reference}"),
      &format!("{reference} is back in review. {}", cut(answer, 90)),
      OWNER_FOOTER,
   )
}

pub fn reminder(reference: &str, admin_url: &str) -> Mail {
   let mut doc = Doc::new(
      Lang::En,
      &format!("Reminder · {reference}"),
      &format!("{reference} is waiting"),
   );
   doc.para(&format!(
      "{reference} has not moved for 12 months. It will be rejected as expired in 3 months unless you act."
   ));
   doc.button(OPEN_ADMIN, admin_url, OWNER_FALLBACK);
   doc.finish(
      format!("[BibliaMap] {reference} untouched for 12 months"),
      &format!("{reference} expires in 3 months unless you act."),
      OWNER_FOOTER,
   )
}

pub fn password_reset(reset_url: &str) -> Mail {
   let mut doc = Doc::new(Lang::En, "Admin · password", "Reset your admin password");
   doc.para_html(
      "Open this link within 30 minutes to choose a new password. It works once.",
      &format!(
         "Open this link <strong style=\"color:{INK};\">within 30 minutes</strong> to choose a new password. It works once."
      ),
   );
   doc.button("Choose a new password", reset_url, OWNER_FALLBACK);
   doc.small("If you did not ask for this, ignore this message.");
   doc.finish(
      "[BibliaMap] Reset your admin password".to_owned(),
      "The link works once, within 30 minutes.",
      ADMIN_FOOTER,
   )
}

/// What every contributor mail in one language shares.
struct Words {
   lang: Lang,
   footer: &'static str,
   fallback: &'static str,
   private_lead: &'static str,
   private: &'static str,
}

const EN: Words = Words {
   lang: Lang::En,
   footer: "You receive this because you gave this address on the BibliaMap research form. We delete your address 90 days after our decision.",
   fallback: "If the button does not work, open this link:",
   private_lead: "Keep this link private.",
   private: "Anyone who has it can read, change or withdraw your submission. Do not forward this email.",
};

const IT: Words = Words {
   lang: Lang::It,
   footer: "Ricevi questo messaggio perché hai indicato questo indirizzo nel modulo di ricerca di BibliaMap. Cancelliamo il tuo indirizzo 90 giorni dopo la nostra decisione.",
   fallback: "Se il pulsante non funziona, apri questo link:",
   private_lead: "Tieni privato questo link.",
   private: "Chi lo ha può leggere, modificare o ritirare la tua ricerca. Non inoltrare questa email.",
};

fn words(lang: Lang) -> &'static Words {
   match lang {
      Lang::En => &EN,
      Lang::It => &IT,
   }
}

/// The receipt link as the main button, then the warning, then the address written out; or,
/// without a link, a pointer to the link the contributor kept.
fn link_or_kept(
   doc: &mut Doc,
   w: &'static Words,
   link: ReceiptLink,
   with: &str,
   button: &str,
   without: &str,
) {
   doc.link_variants(
      link,
      |doc, url| {
         doc.para(with);
         doc.button_only(button, url);
         doc.small_html(
            &format!("{} {}", w.private_lead, w.private),
            &format!(
               "<strong style=\"color:{INK};\">{}</strong> {}",
               escape(w.private_lead),
               escape(w.private)
            ),
         );
         doc.fallback(w.fallback, url);
      },
      |doc| doc.para(without),
   );
}

/// The owner's question, for the contributor, with their receipt link to answer it.
pub fn question_for_you(reference: &str, lang: Lang, question: &str, link: ReceiptLink) -> Mail {
   let w = words(lang);
   let (subject, preheader, eyebrow, heading, intro, with, button, without) = match lang {
      Lang::En => (
         format!("A question about your research {reference}"),
         format!("We have a question about your research {reference}."),
         format!("Question · {reference}"),
         "A question about your research",
         format!("While reviewing your research {reference}, we have a question for you:"),
         "Answer it from your private link. If there is no answer within 60 days, the submission is closed.",
         "Read and answer",
         "Open the private link you kept when you sent your research to read the question and answer it. If there is no answer within 60 days, the submission is closed.",
      ),
      Lang::It => (
         format!("Una domanda sulla tua ricerca {reference}"),
         format!("Abbiamo una domanda sulla tua ricerca {reference}."),
         format!("Domanda · {reference}"),
         "Una domanda sulla tua ricerca",
         format!("Esaminando la tua ricerca {reference} abbiamo una domanda per te:"),
         "Rispondi dal tuo link privato. Se non arriva una risposta entro 60 giorni, la ricerca viene chiusa.",
         "Leggi e rispondi",
         "Apri il link privato che hai conservato quando hai inviato la ricerca per leggere la domanda e rispondere. Se non arriva una risposta entro 60 giorni, la ricerca viene chiusa.",
      ),
   };
   let mut doc = Doc::new(w.lang, &eyebrow, heading);
   doc.para(&intro);
   doc.quote(question);
   link_or_kept(&mut doc, w, link, with, button, without);
   doc.finish(subject, &preheader, w.footer)
}

pub fn published(reference: &str, lang: Lang, link: ReceiptLink) -> Mail {
   let w = words(lang);
   let (subject, preheader, status, heading, intro, with, button, without) = match lang {
      Lang::En => (
         format!("Your research {reference} is on the timeline"),
         format!("Thank you! Your research {reference} is now part of the BibliaMap timeline."),
         "Published",
         "Your research is on the timeline",
         format!("Thank you! Your research {reference} has been added to the BibliaMap timeline."),
         "Your private link shows the entries it became and lets you manage your credit.",
         "See your research",
         "Open the private link you kept to see the entries it became.",
      ),
      Lang::It => (
         format!("La tua ricerca {reference} è nella linea del tempo"),
         format!(
            "Grazie! La tua ricerca {reference} fa ora parte della linea del tempo di BibliaMap."
         ),
         "Pubblicata",
         "La tua ricerca è nella linea del tempo",
         format!(
            "Grazie! La tua ricerca {reference} è stata aggiunta alla linea del tempo di BibliaMap."
         ),
         "Dal tuo link privato vedi le voci in cui è stata inserita e puoi gestire il riconoscimento del tuo nome.",
         "Vedi la tua ricerca",
         "Apri il link privato che hai conservato per vedere le voci in cui è stata inserita.",
      ),
   };
   let eyebrow_html = format!(
      "{} <span style=\"white-space:nowrap;\">{}</span>",
      pill(status, SUCCESS_SOFT, SUCCESS),
      escape(reference)
   );
   let mut doc = Doc::with_eyebrow(
      w.lang,
      &format!("{status} · {reference}"),
      &eyebrow_html,
      heading,
   );
   doc.para(&intro);
   link_or_kept(&mut doc, w, link, with, button, without);
   doc.finish(subject, &preheader, w.footer)
}

#[cfg(test)]
mod tests {
   use super::*;
   use crate::model::Basis;
   use crate::store::SourceRow;

   const LINK: &str = "https://x.example/research/status/TOKEN";

   static TRUST: std::sync::LazyLock<Trust> =
      std::sync::LazyLock::new(|| Trust::new("https://x.example", vec![]));
   const URL: ReceiptLink = ReceiptLink::Url(LINK);

   fn sources() -> Vec<SourceRow> {
      vec![
         SourceRow {
            basis: Basis::Scripture,
            citation: "Jer 25:1 <i>".into(),
            link: None,
         },
         SourceRow {
            basis: Basis::Publication,
            citation: "Insight, vol. 1, p. 460".into(),
            link: Some("https://wol.jw.org/path?a=1&b=2".into()),
         },
         SourceRow {
            basis: Basis::Historical,
            citation: "Chronicle".into(),
            link: Some("https://www.example.org/p?q=1&r=#f".into()),
         },
      ]
   }

   fn notice<'a>(sources: &'a [SourceRow], reasons: &'a [String]) -> OwnerNotice<'a> {
      OwnerNotice {
         reference: "RS-2026-0007",
         kind: Kind::Event,
         lang: Lang::It,
         title: "Jehoiakim <b>& co</b>",
         existing_entry: Some("https://x.example/timeline?entry=jehoiakim-reign"),
         claim: "Reign starts in 628 BCE, see https://evil.example/x",
         sources,
         reasoning: Some("Line one\nLine <two>"),
         credit_name: Some("Anna \"A\" Rossi"),
         email: Some("anna@example.org"),
         spam_score: 2,
         spam_reasons: reasons,
         receipt: URL,
         admin_url: "https://x.example/api/admin/submissions/7",
         trust: &TRUST,
      }
   }

   #[test]
   fn the_owner_notice_carries_every_field_in_both_parts() {
      let sources = sources();
      let reasons = vec!["unknown host example.org".to_owned()];
      let mail = new_submission(&notice(&sources, &reasons));
      assert_eq!(
         mail.subject,
         "New research: Jehoiakim <b>& co</b> (RS-2026-0007)"
      );
      for part in [&mail.text, &mail.html] {
         for needle in [
            "RS-2026-0007",
            "Event",
            "jehoiakim-reign",
            "Reign starts in 628 BCE",
            "Scripture",
            "Publication",
            "Insight, vol. 1, p. 460",
            "anna@example.org",
            "Italian",
            "Not flagged",
            "score 2",
            "Contributor",
            "Name for credit",
            "Contributor’s private link",
            LINK,
            "https://x.example/api/admin/submissions/7",
         ] {
            assert!(part.contains(needle), "{needle} missing in\n{part}");
         }
      }
      assert!(mail.html.contains("Do not share or forward."));
      assert!(mail.html.contains("Needs approval"));
      assert!(mail.html.contains("href=\"mailto:anna@example.org\""));
      assert!(mail.text.contains("(do not share or forward):\n"));
      // outside sites are not spam signals here: the Links row has them
      assert!(!mail.text.contains("unknown host example.org"));
      assert!(mail.text.contains("Not flagged, score 2, no signals"));
      for needle in [
         "Jehoiakim <b>& co</b>",
         "Jer 25:1 <i>",
         "Line one\nLine <two>",
         "Anna \"A\" Rossi (needs approval)",
         "https://wol.jw.org/path?a=1&b=2",
         "https://www.example.org/p?q=1&r=#f\n   [Unknown site, not linked] Check with Google Safe Browsing: https://transparencyreport.google.com/safe-browsing/search?url=https%3A%2F%2Fwww.example.org%2Fp%3Fq%3D1%26r%3D%23f\n   Check with VirusTotal: https://www.virustotal.com/gui/search/https%3A%2F%2Fwww.example.org%2Fp%3Fq%3D1%26r%3D%23f",
         "Sources:\n1. [Scripture]",
         "Reasoning:\nLine one",
         "Claim:\nReign",
      ] {
         assert!(mail.text.contains(needle), "{needle} missing in the text");
      }
      // the claim comes first; the admin button is at the top and again at the end
      let claim = mail.html.find("Reign starts").unwrap();
      assert!(claim < mail.html.find("jehoiakim-reign").unwrap());
      assert_eq!(mail.html.matches(">Open in admin</a>").count(), 2);
      assert!(
         mail.html.rfind(">Open in admin</a>").unwrap() > mail.html.find("Spam check").unwrap()
      );
   }

   #[test]
   fn the_owner_notice_escapes_what_was_typed() {
      let sources = sources();
      let mail = new_submission(&notice(&sources, &[]));
      assert!(mail.html.contains("Jehoiakim &lt;b&gt;&amp; co&lt;/b&gt;"));
      assert!(mail.html.contains("Jer 25:1 &lt;i&gt;"));
      assert!(mail.html.contains("Line one<br>Line &lt;two&gt;"));
      assert!(mail.html.contains("Anna &quot;A&quot; Rossi"));
      assert!(!mail.html.contains("<b>&") && !mail.html.contains("<two>"));
      // links typed in free text are neither linked nor left for clients to link
      assert!(!mail.html.contains("href=\"https://evil.example"));
      assert!(!mail.html.contains("https://evil.example"));
      assert!(mail.html.contains("https:&#8203;//evil&#8203;.example/x"));
      // links to trusted sites are, with the host shown; others are text with two checks
      assert!(
         mail
            .html
            .contains("href=\"https://wol.jw.org/path?a=1&amp;b=2\"")
      );
      assert!(mail.html.contains("wol.jw.org</strong>"));
      assert!(!mail.html.contains("href=\"https://www.example.org"));
      assert!(mail.html.contains("href=\"https://transparencyreport.google.com/safe-browsing/search?url=https%3A%2F%2Fwww.example.org%2Fp%3Fq%3D1%26r%3D%23f\""));
      assert!(mail.html.contains("href=\"https://www.virustotal.com/gui/search/https%3A%2F%2Fwww.example.org%2Fp%3Fq%3D1%26r%3D%23f\""));
      assert!(mail.html.contains(">Unknown site</span>"));
      assert!(
         mail
            .html
            .contains("href=\"https://x.example/timeline?entry=jehoiakim-reign\"")
      );
      assert!(mail.html.contains("no signals"));
   }

   #[test]
   fn typed_links_are_clickable_only_when_the_host_cannot_mislead() {
      for link in [
         r"https://evil.example\wol.jw.org/x",
         "https://wol.jw.org@evil.example/x",
         "https://wol.jw.org%2eevil.example/x",
         "https://w\u{043E}l.jw.org/x",
         "https://wol.jw.org\u{200B}.evil.example/x",
         "https://wol_jw.org/x",
         "http://wol.jw.org/x",
         "javascript:alert(1)",
      ] {
         let html = typed_link(link, &TRUST).1;
         assert!(
            !html.contains(&format!("href=\"{}\"", escape(link))),
            "{link}: {html}"
         );
         assert!(html.contains("Check with VirusTotal</a>"), "{link}");
         assert!(!html.contains("<strong>"), "{link}");
      }
      assert_eq!(
         typed_link("https://wol.jw.org:8443/a?b=1&c#d", &TRUST),
         (
            String::new(),
            format!(
               "<a href=\"https://wol.jw.org:8443/a?b=1&amp;c#d\" target=\"_blank\" rel=\"noopener noreferrer\" style=\"color:{ACCENT};word-break:break-all;\">https://<strong>wol.jw.org:8443</strong>/a?b=1&amp;c#d</a>"
            )
         )
      );
      // an outside site, or a trusted one the owner added
      assert!(
         !typed_link("https://sefaria.org/x", &TRUST)
            .1
            .contains("href=\"https://sefaria")
      );
      let own = Trust::new("https://x.example", vec!["sefaria.org".into()]);
      assert!(
         typed_link("https://www.sefaria.org/x", &own)
            .1
            .contains("href=\"https://www.sefaria.org/x\"")
      );
      let sources = vec![SourceRow {
         basis: Basis::Publication,
         citation: "c".into(),
         link: Some(r"https://evil.example\wol.jw.org/x".into()),
      }];
      let mail = new_submission(&OwnerNotice {
         existing_entry: Some("https://u@x.example/timeline"),
         ..notice(&sources, &[])
      });
      assert!(!mail.html.contains("href=\"https://evil.example"));
      assert!(!mail.html.contains("href=\"https://u@"));
      assert!(mail.text.contains(r"https://evil.example\wol.jw.org/x"));
   }

   #[test]
   fn only_plain_addresses_become_mailto_links() {
      assert!(mail_link("a.b@example.org").contains("href=\"mailto:a.b@example.org\""));
      for odd in [
         "a?cc=x@example.org",
         "a%40@example.org",
         "a@b.example/x",
         "à@example.org",
      ] {
         assert!(!mail_link(odd).contains("href"), "{odd}");
      }
   }

   #[test]
   fn the_owner_notice_says_when_things_are_missing() {
      let sources = sources();
      let mail = new_submission(&OwnerNotice {
         existing_entry: None,
         reasoning: None,
         credit_name: None,
         email: None,
         receipt: ReceiptLink::Missing,
         lang: Lang::En,
         ..notice(&sources, &[])
      });
      for part in [&mail.text, &mail.html] {
         assert!(part.contains("New entry"));
         assert!(part.contains("No credit"));
         assert!(part.contains("Not given"));
         assert!(part.contains("English"));
         assert!(part.contains("Private link unavailable (server key changed)"));
         assert!(!part.contains("/research/status/"));
      }
   }

   #[test]
   fn queued_mail_holds_both_variants_and_no_link() {
      let sources = sources();
      let owner = new_submission(&OwnerNotice {
         receipt: ReceiptLink::Queued,
         ..notice(&sources, &[])
      });
      let question = question_for_you("R", Lang::En, "Q", ReceiptLink::Queued);
      let published = published("R", Lang::It, ReceiptLink::Queued);
      for mail in [owner, question, published] {
         for part in [&mail.text, &mail.html] {
            for marker in [RECEIPT_LINK, LINK_ON, LINK_OFF, LINK_END] {
               assert!(part.contains(marker));
            }
            assert!(!part.contains("/research/status/"));
         }
      }
   }

   #[test]
   fn the_owner_text_part_names_the_spam_check_once_and_skips_an_empty_reasoning() {
      let sources = sources();
      let mail = new_submission(&notice(&sources, &[]));
      assert_eq!(mail.text.matches("Spam check").count(), 1, "{}", mail.text);
      assert!(mail.text.contains("Spam check: Not flagged, score 2"));
      // the HTML keeps the verdict at the top and the full row lower down
      assert_eq!(mail.html.matches(">Spam check<").count(), 2);
      assert!(mail.text.contains("Reasoning:\nLine one"));

      let mail = new_submission(&OwnerNotice {
         reasoning: None,
         ..notice(&sources, &[])
      });
      assert!(!mail.text.contains("Reasoning"), "{}", mail.text);
      assert!(mail.html.contains(">Reasoning<"));
   }

   #[test]
   fn the_title_underline_is_as_long_as_the_title() {
      let sources = sources();
      let title = "a".repeat(100);
      let mail = new_submission(&OwnerNotice {
         title: &title,
         ..notice(&sources, &[])
      });
      assert!(
         mail
            .text
            .contains(&format!("\n{title}\n{}\n\n", "=".repeat(100)))
      );
      let title = "è".repeat(7);
      let mail = new_submission(&OwnerNotice {
         title: &title,
         ..notice(&sources, &[])
      });
      assert!(mail.text.contains(&format!("\n{title}\n=======\n\n")));
   }

   #[test]
   fn the_button_has_no_border_and_the_wordmark_rule_survives_forced_dark() {
      let sources = sources();
      let mail = new_submission(&notice(&sources, &[]));
      let a = &mail.html[mail.html.find(">Open in admin</a>").unwrap() - 400..];
      let a = &a[a.find("<a ").unwrap()..];
      assert!(!a[..a.find('>').unwrap()].contains("border:"), "{a}");
      // The ink parts of the rule are borders, which forced dark lightens, not backgrounds,
      // which it keeps dark on a dark page.
      assert!(!mail.html.contains(&format!("bgcolor=\"{INK}\"")));
      assert!(mail.html.contains(&format!("border-top:9px solid {INK}")));
      assert!(
         mail
            .html
            .contains(&format!("border-bottom:9px solid {INK}"))
      );
   }

   #[test]
   fn the_owner_subject_cuts_the_title_to_80_characters() {
      let sources = sources();
      let title = "è".repeat(200);
      let mail = new_submission(&OwnerNotice {
         title: &title,
         ..notice(&sources, &[])
      });
      assert_eq!(
         mail.subject,
         format!("New research: {}… (RS-2026-0007)", "è".repeat(79))
      );
      // the body has the whole title
      assert!(mail.text.contains(&title));
      let short = new_submission(&OwnerNotice {
         title: &"a".repeat(80),
         ..notice(&sources, &[])
      });
      assert_eq!(
         short.subject,
         format!("New research: {} (RS-2026-0007)", "a".repeat(80))
      );
   }

   #[test]
   fn long_words_wrap_instead_of_widening_the_mail() {
      let sources = sources();
      let mail = new_submission(&notice(&sources, &[]));
      let h1 = &mail.html[mail.html.find("<h1").unwrap()..];
      assert!(h1[..h1.find('>').unwrap()].contains(WRAP));
      let question = question_for_you("R", Lang::En, "Q", URL);
      assert!(question.html.matches(WRAP).count() >= 4);
   }

   #[test]
   fn the_question_mail_carries_the_question_and_the_link() {
      let mail = question_for_you("RS-2026-0001", Lang::En, "Which <edition>?\nPage?", URL);
      assert_eq!(mail.subject, "A question about your research RS-2026-0001");
      assert!(mail.text.contains("Which <edition>?\nPage?"));
      assert!(mail.html.contains("Which &lt;edition&gt;?<br>Page?"));
      assert!(mail.text.contains(LINK));
      assert!(mail.html.contains(&format!("href=\"{LINK}\"")));
      // the warning comes before the address is written out
      let warning = mail.html.find("Keep this link private.").unwrap();
      assert!(warning < mail.html.rfind(LINK).unwrap());
      assert!(warning > mail.html.find(">Read and answer<").unwrap());
      assert!(
         mail
            .text
            .ends_with("We delete your address 90 days after our decision.\n")
      );
      let it = question_for_you("RS-2026-0001", Lang::It, "Quale?", URL);
      assert_eq!(it.subject, "Una domanda sulla tua ricerca RS-2026-0001");
      assert!(it.text.contains("Quale?") && it.html.contains(LINK));
      assert!(!it.text.contains("proposta"));
      assert!(
         it.text
            .contains("Cancelliamo il tuo indirizzo 90 giorni dopo la nostra decisione.")
      );
   }

   #[test]
   fn contributor_mail_without_a_link_points_to_the_link_they_kept() {
      let mail = question_for_you("R", Lang::En, "Q", ReceiptLink::Missing);
      assert!(!mail.text.contains("http") && !mail.html.contains("href"));
      assert!(mail.text.contains("Open the private link you kept"));
      let mail = published("R", Lang::It, ReceiptLink::Missing);
      assert!(!mail.text.contains("http") && !mail.html.contains("href"));
      assert!(mail.text.contains("link privato che hai conservato"));
   }

   #[test]
   fn the_published_mail_carries_the_link() {
      let mail = published("RS-2026-0001", Lang::En, URL);
      assert_eq!(
         mail.subject,
         "Your research RS-2026-0001 is on the timeline"
      );
      assert!(mail.text.contains(LINK) && mail.html.contains(LINK));
      assert!(mail.text.starts_with("Published · RS-2026-0001\n"));
      assert!(
         mail
            .html
            .contains(&format!("background-color:{SUCCESS_SOFT};color:{SUCCESS}"))
      );
      let it = published("RS-2026-0001", Lang::It, URL);
      assert_eq!(
         it.subject,
         "La tua ricerca RS-2026-0001 è nella linea del tempo"
      );
      assert!(it.html.contains("lang=\"it\""));
      assert!(it.html.contains("Vedi la tua ricerca"));
   }

   #[test]
   fn owner_and_admin_mail() {
      let mail = contributor_answered(
         "R",
         "See <i>p. 4</i>\nand https://a.example/x",
         "https://a/1",
      );
      assert_eq!(mail.subject, "[BibliaMap] Answer on R");
      assert!(mail.html.contains("href=\"https://a/1\""));
      assert!(
         mail
            .text
            .contains("See <i>p. 4</i>\nand https://a.example/x")
      );
      assert!(
         mail
            .html
            .contains("See &lt;i&gt;p. 4&lt;/i&gt;<br>and https:&#8203;//a&#8203;.example/x")
      );
      let mail = reminder("R", "https://a/1");
      assert!(mail.text.contains(
         "R has not moved for 12 months. It will be rejected as expired in 3 months unless you act."
      ));
      let mail = password_reset("https://a/reset/T");
      assert_eq!(mail.subject, "[BibliaMap] Reset your admin password");
      assert!(mail.text.contains("https://a/reset/T"));
      assert!(mail.html.contains("href=\"https://a/reset/T\""));
      assert!(mail.html.contains("within 30 minutes</strong>"));
      assert!(
         mail
            .text
            .contains("If you did not ask for this, ignore this message.")
      );
   }

   #[test]
   fn references_stay_on_one_line() {
      assert_eq!(
         prose("See RS-2026-0007, <b> & RS-1-2 or RS-2026-"),
         "See <span style=\"white-space:nowrap;\">RS-2026-0007</span>, &lt;b&gt; &amp; RS-1-2 or RS-2026-"
      );
   }

   #[test]
   fn urls_in_free_text_are_broken_up_for_mail_clients() {
      assert_eq!(
         defanged("see https://evil.example/x and www.a.it, not a.b"),
         "see https:&#8203;//evil&#8203;.example/x and www&#8203;.a&#8203;.it, not a.b"
      );
      assert_eq!(multiline("a\nhttp://b.c"), "a<br>http:&#8203;//b&#8203;.c");
   }

   #[test]
   fn the_layout_loads_nothing_remote() {
      let sources = sources();
      let mails = [
         new_submission(&notice(&sources, &[])),
         question_for_you("R", Lang::It, "Q", URL),
         published("R", Lang::En, URL),
         password_reset(LINK),
      ];
      for mail in mails {
         let html = mail.html.to_lowercase();
         for banned in ["<img", "<link", "<script", "url(", "@import", "src="] {
            assert!(!html.contains(banned), "{banned}");
         }
         assert!(html.starts_with("<!doctype html>"));
         assert!(html.contains("max-width:600px"));
         assert!(html.contains("bibliamap"));
      }
   }

   #[test]
   fn the_owner_notice_counts_outside_links_and_warns_past_five_sites() {
      let few = sources();
      let mail = new_submission(&notice(&few, &[]));
      // the claim's https://evil.example/x and the source's www.example.org
      assert!(mail.text.contains("Links:\n2 links to 2 sites outside the trusted list (jw.org, Wikipedia)\nWritten in the text:\n- https://evil.example/x"));
      assert!(!mail.html.contains("More than 5 outside sites"));
      assert!(!mail.html.contains("href=\"https://evil.example"));
      let many: Vec<SourceRow> = (0..6)
         .map(|i| SourceRow {
            basis: Basis::Historical,
            citation: format!("c{i}"),
            link: Some(format!("https://s{i}.example/")),
         })
         .collect();
      let mail = new_submission(&OwnerNotice {
         claim: "C",
         existing_entry: None,
         reasoning: None,
         ..notice(&many, &[])
      });
      assert!(mail.text.contains("6 links to 6 sites outside the trusted list (jw.org, Wikipedia) (more than 5 outside sites)"));
      assert!(mail.html.contains(">More than 5 outside sites</span>"));
      assert!(!mail.text.contains("Written in the text"));
   }
}
