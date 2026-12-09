//! Every email, as a designed HTML part and a plain-text part with the same content.
//!
//! The HTML is table-based with inline styles (many mail clients drop `<style>`), uses the light
//! theme of `frontend/src/styles/tokens.css` and loads nothing remote: no images, web fonts or
//! tracking. Everything a person typed is escaped, and links they typed are shown, not linked.
//! Contributor mail carries the private receipt link; callers queue it as
//! `outbox::RECEIPT_LINK` so the outbox can fill it in at send time.

use crate::admin::html::escape;
use crate::model::{Basis, Kind, Lang};
use crate::store::SourceRow;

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
const SUCCESS: &str = "#2a7550";
const SUCCESS_SOFT: &str = "#e0f1e7";

const SANS: &str = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const SERIF: &str = "'Iowan Old Style','Palatino Linotype',Palatino,Georgia,serif";
const MONO: &str = "ui-monospace,'SF Mono',Menlo,Consolas,monospace";

/// A rendered mail: the subject, the plain-text part and the HTML part.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Mail {
   pub subject: String,
   pub text: String,
   pub html: String,
}

/// Escaped, with line breaks kept.
fn multiline(s: &str) -> String {
   escape(s).replace('\n', "<br>")
}

/// Escaped, with every reference (`RS-2026-0007`) kept on one line.
fn prose(s: &str) -> String {
   let html = escape(s);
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

/// The body of one mail, built block by block in both formats at once.
struct Doc {
   lang: Lang,
   text: String,
   html: String,
}

impl Doc {
   fn new(lang: Lang, eyebrow: &str, heading: &str) -> Doc {
      let rule = "=".repeat(heading.chars().count().min(72));
      Doc {
         lang,
         text: format!("{eyebrow}\n\n{heading}\n{rule}\n\n"),
         html: format!(
            "<p style=\"margin:0 0 8px;font-family:{SANS};font-size:12px;line-height:16px;font-weight:600;letter-spacing:1.2px;text-transform:uppercase;color:{INK_3};\">{}</p>\n\
             <h1 style=\"margin:0 0 16px;font-family:{SERIF};font-size:24px;line-height:31px;font-weight:600;letter-spacing:-0.2px;color:{INK};\">{}</h1>\n",
            escape(eyebrow),
            escape(heading)
         ),
      }
   }

   fn para(&mut self, s: &str) {
      self.text.push_str(&format!("{s}\n\n"));
      self.html.push_str(&format!(
         "<p style=\"margin:0 0 16px;font-family:{SANS};font-size:16px;line-height:24px;color:{INK};\">{}</p>\n",
         prose(s)
      ));
   }

   fn small(&mut self, s: &str) {
      self.text.push_str(&format!("{s}\n\n"));
      self.html.push_str(&format!(
         "<p style=\"margin:0 0 16px;font-family:{SANS};font-size:14px;line-height:21px;color:{INK_2};\">{}</p>\n",
         prose(s)
      ));
   }

   /// Text someone wrote for the reader (the owner's question), set apart.
   fn quote(&mut self, s: &str) {
      self.text.push_str(&format!("{s}\n\n"));
      self.html.push_str(&format!(
         "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"margin:0 0 20px;\"><tr>\
          <td bgcolor=\"{GILT_WASH}\" style=\"border-left:3px solid {GILT};background-color:{GILT_WASH};padding:14px 16px;font-family:{SERIF};font-size:17px;line-height:26px;color:{INK};\">{}</td>\
          </tr></table>\n",
         multiline(s)
      ));
   }

   /// The main action, with the address written out under it for clients that hide buttons.
   fn button(&mut self, label: &str, url: &str, fallback: &str) {
      self.text.push_str(&format!("{label}:\n{url}\n\n"));
      let url = escape(url);
      self.html.push_str(&format!(
         "<table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"margin:4px 0 14px;\"><tr>\
          <td bgcolor=\"{ACCENT}\" style=\"border-radius:6px;background-color:{ACCENT};\">\
          <a href=\"{url}\" target=\"_blank\" style=\"display:inline-block;padding:13px 22px;font-family:{SANS};font-size:16px;line-height:20px;font-weight:600;color:{ON_ACCENT};text-decoration:none;border-radius:6px;\">{}</a>\
          </td></tr></table>\n\
          <p style=\"margin:0 0 20px;font-family:{SANS};font-size:13px;line-height:20px;color:{INK_3};\">{}<br>\
          <a href=\"{url}\" target=\"_blank\" style=\"font-family:{MONO};font-size:12px;line-height:18px;color:{ACCENT};word-break:break-all;\">{url}</a></p>\n",
         escape(label),
         escape(fallback)
      ));
   }

   /// Short labelled values side by side, wrapping on narrow screens.
   fn facts(&mut self, items: &[(&str, &str)]) {
      self.html.push_str("<div style=\"margin:0 0 12px;\">");
      for (label, value) in items {
         self.text.push_str(&format!("{label}: {value}\n"));
         self.html.push_str(&format!(
            "<div style=\"display:inline-block;vertical-align:top;margin:0 28px 10px 0;\">\
             <p style=\"margin:0 0 2px;font-family:{SANS};font-size:12px;line-height:16px;font-weight:600;letter-spacing:1px;text-transform:uppercase;color:{INK_3};\">{}</p>\
             <p style=\"margin:0;font-family:{SANS};font-size:15px;line-height:22px;color:{INK};white-space:nowrap;\">{}</p></div>",
            escape(label),
            escape(value)
         ));
      }
      self.text.push('\n');
      self.html.push_str("</div>\n");
   }

   /// One labelled value of a list: `text` for the plain part, `html` already escaped.
   fn field(&mut self, label: &str, text: &str, html: &str) {
      if text.contains('\n') {
         self.text.push_str(&format!("{label}:\n{text}\n\n"));
      } else {
         self.text.push_str(&format!("{label}: {text}\n"));
      }
      self.html.push_str(&format!(
         "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\"><tr>\
          <td style=\"border-top:1px solid {RULE};padding:12px 0;\">\
          <p style=\"margin:0 0 4px;font-family:{SANS};font-size:12px;line-height:16px;font-weight:600;letter-spacing:1px;text-transform:uppercase;color:{INK_3};\">{}</p>\
          <div style=\"font-family:{SANS};font-size:15px;line-height:23px;color:{INK};\">{html}</div>\
          </td></tr></table>\n",
         escape(label)
      ));
   }

   /// A field whose value is plain typed text.
   fn text_field(&mut self, label: &str, value: &str) {
      self.field(label, value, &multiline(value));
   }

   /// A field with `value`, or with `missing` set in a muted colour.
   fn optional_field(&mut self, label: &str, value: Option<&str>, missing: &str) {
      match value {
         Some(value) => self.text_field(label, value),
         None => self.field(
            label,
            missing,
            &format!("<span style=\"color:{INK_3};\">{}</span>", escape(missing)),
         ),
      }
   }

   fn finish(mut self, subject: String, preheader: &str, footer: &str) -> Mail {
      if !self.text.ends_with("\n\n") {
         self.text.push('\n');
      }
      let text = format!("{}-- \nBibliaMap\n{footer}\n", self.text);
      let lang = self.lang.as_str();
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
          <td width=\"4\" bgcolor=\"{GILT}\" style=\"width:4px;background-color:{GILT};border-radius:2px;font-size:0;line-height:0;\">&nbsp;</td>\
          <td style=\"padding-left:10px;font-family:{SERIF};font-size:20px;line-height:26px;font-weight:600;letter-spacing:-0.3px;color:{INK};\">BibliaMap</td>\
          </tr></table></td></tr>\n\
          <tr><td bgcolor=\"{SURFACE}\" style=\"background-color:{SURFACE};border:1px solid {BORDER};border-radius:10px;padding:28px 24px 12px;text-align:left;\">\n\
          {body}</td></tr>\n\
          <tr><td style=\"padding:16px 4px 0;font-family:{SANS};font-size:13px;line-height:20px;color:{INK_3};text-align:left;\">{footer}</td></tr>\n\
          </table>\n<!--[if mso]></td></tr></table><![endif]-->\n</td></tr></table>\n</body>\n</html>\n",
         title = escape(&subject),
         preheader = escape(preheader),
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

/// A source link, clickable, with its host in bold so the reader sees where it goes. Validation
/// only lets `https://` links through; anything else is shown as text.
fn source_link(link: &str) -> String {
   let Some(rest) = link.strip_prefix("https://") else {
      return escape(link);
   };
   let end = rest.find(['/', '?', '#']).unwrap_or(rest.len());
   let (host, path) = rest.split_at(end);
   format!(
      "<a href=\"{}\" target=\"_blank\" style=\"font-size:13px;color:{ACCENT};word-break:break-all;\">https://<strong>{}</strong>{}</a>",
      escape(link),
      escape(host),
      escape(path)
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
   /// `None` when the link cannot be rebuilt.
   pub receipt_url: Option<&'a str>,
   pub admin_url: &'a str,
}

/// The owner's notice of a new submission: every field, the contributor's private link and the
/// admin link.
pub fn new_submission(n: &OwnerNotice) -> Mail {
   let reference = n.reference;
   let kind = kind_label(n.kind);
   let mut doc = Doc::new(Lang::En, &format!("New research · {reference}"), n.title);
   doc.facts(&[
      ("Reference", reference),
      ("Kind", kind),
      ("Language", lang_label(n.lang)),
   ]);
   doc.button(OPEN_ADMIN, n.admin_url, OWNER_FALLBACK);
   doc.optional_field("Existing entry", n.existing_entry, "New entry");
   doc.text_field("Claim", n.claim);

   let mut text = String::new();
   let mut html = String::new();
   for (i, source) in n.sources.iter().enumerate() {
      let basis = basis_label(source.basis);
      text.push_str(&format!("{}. [{basis}] {}", i + 1, source.citation));
      html.push_str(&format!(
         "<div style=\"margin:{};\"><span style=\"display:inline-block;padding:0 8px;border-radius:999px;background-color:{ACCENT_SOFT};color:{ACCENT};font-size:12px;line-height:20px;font-weight:600;\">{basis}</span> {}",
         if i == 0 { "0" } else { "10px 0 0" },
         multiline(&source.citation)
      ));
      if let Some(link) = &source.link {
         text.push_str(&format!("\n   {link}"));
         html.push_str(&format!(
            "<div style=\"margin-top:2px;font-size:13px;line-height:19px;\">{}</div>",
            source_link(link)
         ));
      }
      text.push('\n');
      html.push_str("</div>");
   }
   doc.field("Sources", text.trim_end(), &html);

   doc.optional_field("Reasoning", n.reasoning, "None");
   let credit = n
      .credit_name
      .map(|name| format!("Requested, as “{name}” (needs your approval)"));
   doc.optional_field("Credit", credit.as_deref(), "No credit requested");
   doc.optional_field(
      "Contributor email",
      n.email,
      "Not given: no mail can reach the contributor",
   );

   let signals = if n.spam_reasons.is_empty() {
      "no signals".to_owned()
   } else {
      format!("signals: {}", n.spam_reasons.join("; "))
   };
   let spam_text = format!("Not flagged, score {}, {signals}", n.spam_score);
   let spam_html = format!(
      "<span style=\"display:inline-block;padding:0 8px;border-radius:999px;background-color:{SUCCESS_SOFT};color:{SUCCESS};font-size:12px;line-height:20px;font-weight:600;\">Not flagged</span> score {}, {}",
      n.spam_score,
      escape(&signals)
   );
   doc.field("Spam check", &spam_text, &spam_html);

   const LINK_LABEL: &str = "Contributor’s private link (do not share)";
   match n.receipt_url {
      Some(url) => doc.field(
         LINK_LABEL,
         url,
         &format!(
            "<a href=\"{0}\" target=\"_blank\" style=\"font-family:{MONO};font-size:12px;line-height:18px;color:{ACCENT};word-break:break-all;\">{0}</a>",
            escape(url)
         ),
      ),
      None => doc.optional_field(
         LINK_LABEL,
         None,
         "Not available: this link was made before links could be rebuilt. Use “New receipt link” in admin if the contributor needs one.",
      ),
   }
   let subject = format!(
      "New research: {} ({reference})",
      cut(n.title, SUBJECT_TITLE_MAX)
   );
   let preheader = format!("{kind} · {}", cut(n.claim, 110));
   doc.finish(subject, &preheader, OWNER_FOOTER)
}

pub fn contributor_answered(reference: &str, admin_url: &str) -> Mail {
   let mut doc = Doc::new(
      Lang::En,
      &format!("Answer · {reference}"),
      "The contributor answered",
   );
   doc.para(&format!(
      "The contributor answered your question on {reference}. The submission is back in review."
   ));
   doc.button(OPEN_ADMIN, admin_url, OWNER_FALLBACK);
   doc.finish(
      format!("[BibliaMap] Answer on {reference}"),
      &format!("{reference} is back in review."),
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
   let mut doc = Doc::new(Lang::En, "Admin", "Reset your admin password");
   doc.para("Open this link within 30 minutes to choose a new password. It works once.");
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
   private: &'static str,
}

const EN: Words = Words {
   lang: Lang::En,
   footer: "You receive this because you gave this address on the BibliaMap research form. It is deleted 90 days after our decision.",
   fallback: "If the button does not work, open this link:",
   private: "This link is private: anyone who has it can read, change or withdraw your submission. Do not forward this email.",
};

const IT: Words = Words {
   lang: Lang::It,
   footer: "Ricevi questo messaggio perché hai indicato questo indirizzo nel modulo di ricerca di BibliaMap. Viene cancellato 90 giorni dopo la nostra decisione.",
   fallback: "Se il pulsante non funziona, apri questo link:",
   private: "Il link è privato: chi lo ha può leggere, modificare o ritirare la tua proposta. Non inoltrare questa email.",
};

fn words(lang: Lang) -> &'static Words {
   match lang {
      Lang::En => &EN,
      Lang::It => &IT,
   }
}

/// The receipt link as the main button, or, without one, a pointer to the link the contributor kept.
fn link_or_kept(
   doc: &mut Doc,
   w: &Words,
   receipt_url: Option<&str>,
   with: &str,
   button: &str,
   without: &str,
) {
   match receipt_url {
      Some(url) => {
         doc.para(with);
         doc.button(button, url, w.fallback);
         doc.small(w.private);
      }
      None => doc.para(without),
   }
}

/// The owner's question, for the contributor, with their receipt link to answer it.
pub fn question_for_you(
   reference: &str,
   lang: Lang,
   question: &str,
   receipt_url: Option<&str>,
) -> Mail {
   let w = words(lang);
   let (subject, preheader, eyebrow, heading, intro, with, button, without) = match lang {
      Lang::En => (
         format!("A question about your submission {reference}"),
         format!("We have a question about your research {reference}."),
         format!("Question · {reference}"),
         "A question about your research",
         format!("While reviewing your submission {reference}, we have a question for you:"),
         "Answer it from your private link. If there is no answer within 60 days, the submission is closed.",
         "Read and answer",
         "Open the private link you kept when you sent your research to read it and answer. If there is no answer within 60 days, the submission is closed.",
      ),
      Lang::It => (
         format!("Una domanda sulla tua proposta {reference}"),
         format!("Abbiamo una domanda sulla tua ricerca {reference}."),
         format!("Domanda · {reference}"),
         "Una domanda sulla tua ricerca",
         format!("Esaminando la tua proposta {reference} abbiamo una domanda per te:"),
         "Rispondi dal tuo link privato. Se non arriva una risposta entro 60 giorni, la proposta viene chiusa.",
         "Leggi e rispondi",
         "Apri il link privato che hai conservato quando hai inviato la ricerca per leggerla e rispondere. Se non arriva una risposta entro 60 giorni, la proposta viene chiusa.",
      ),
   };
   let mut doc = Doc::new(w.lang, &eyebrow, heading);
   doc.para(&intro);
   doc.quote(question);
   link_or_kept(&mut doc, w, receipt_url, with, button, without);
   doc.finish(subject, &preheader, w.footer)
}

pub fn published(reference: &str, lang: Lang, receipt_url: Option<&str>) -> Mail {
   let w = words(lang);
   let (subject, preheader, eyebrow, heading, intro, with, button, without) = match lang {
      Lang::En => (
         format!("Your research {reference} is on the timeline"),
         format!("Thank you! Your research {reference} is now part of the BibliaMap timeline."),
         format!("Published · {reference}"),
         "Your research is on the timeline",
         format!("Thank you! Your research {reference} has been added to the BibliaMap timeline."),
         "Your private link shows the entries it became and lets you manage your credit.",
         "See your submission",
         "Open the private link you kept to see the entries it became.",
      ),
      Lang::It => (
         format!("La tua ricerca {reference} è nella linea del tempo"),
         format!(
            "Grazie! La tua ricerca {reference} fa ora parte della linea del tempo di BibliaMap."
         ),
         format!("Pubblicata · {reference}"),
         "La tua ricerca è nella linea del tempo",
         format!(
            "Grazie! La tua ricerca {reference} è stata aggiunta alla linea del tempo di BibliaMap."
         ),
         "Dal tuo link privato vedi le voci in cui è stata inserita e puoi gestire il riconoscimento del tuo nome.",
         "Vedi la tua proposta",
         "Apri il link privato che hai conservato per vedere le voci in cui è stata inserita.",
      ),
   };
   let mut doc = Doc::new(w.lang, &eyebrow, heading);
   doc.para(&intro);
   link_or_kept(&mut doc, w, receipt_url, with, button, without);
   doc.finish(subject, &preheader, w.footer)
}

#[cfg(test)]
mod tests {
   use super::*;
   use crate::model::Basis;
   use crate::store::SourceRow;

   const LINK: &str = "https://x.example/research/status/TOKEN";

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
            link: Some("https://www.example.org/path?a=1&b=2".into()),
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
         receipt_url: Some(LINK),
         admin_url: "https://x.example/api/admin/submissions/7",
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
            "score 2",
            "unknown host example.org",
            "Contributor’s private link (do not share)",
            LINK,
            "https://x.example/api/admin/submissions/7",
         ] {
            assert!(part.contains(needle), "{needle} missing in\n{part}");
         }
      }
      for needle in [
         "Jehoiakim <b>& co</b>",
         "Jer 25:1 <i>",
         "Line one\nLine <two>",
         "Anna \"A\" Rossi",
         "https://www.example.org/path?a=1&b=2",
      ] {
         assert!(mail.text.contains(needle), "{needle} missing in the text");
      }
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
      // links typed in the text are not made clickable; source links are, with the host shown
      assert!(!mail.html.contains("href=\"https://evil.example"));
      assert!(
         mail
            .html
            .contains("href=\"https://www.example.org/path?a=1&amp;b=2\"")
      );
      assert!(mail.html.contains("www.example.org</strong>"));
      assert!(mail.html.contains("no signals"));
   }

   #[test]
   fn the_owner_notice_says_when_things_are_missing() {
      let sources = sources();
      let mail = new_submission(&OwnerNotice {
         existing_entry: None,
         reasoning: None,
         credit_name: None,
         email: None,
         receipt_url: None,
         lang: Lang::En,
         ..notice(&sources, &[])
      });
      for part in [&mail.text, &mail.html] {
         assert!(part.contains("New entry"));
         assert!(part.contains("No credit"));
         assert!(part.contains("Not given"));
         assert!(part.contains("English"));
         assert!(part.contains("Not available"));
      }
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
   fn the_question_mail_carries_the_question_and_the_link() {
      let mail = question_for_you(
         "RS-2026-0001",
         Lang::En,
         "Which <edition>?\nPage?",
         Some(LINK),
      );
      assert_eq!(
         mail.subject,
         "A question about your submission RS-2026-0001"
      );
      assert!(mail.text.contains("Which <edition>?\nPage?"));
      assert!(mail.html.contains("Which &lt;edition&gt;?<br>Page?"));
      assert!(mail.text.contains(LINK));
      assert!(mail.html.contains(&format!("href=\"{LINK}\"")));
      assert!(
         mail
            .text
            .ends_with("It is deleted 90 days after our decision.\n")
      );
      let it = question_for_you("RS-2026-0001", Lang::It, "Quale?", Some(LINK));
      assert_eq!(it.subject, "Una domanda sulla tua proposta RS-2026-0001");
      assert!(it.text.contains("Quale?") && it.html.contains(LINK));
      assert!(
         it.text
            .contains("Viene cancellato 90 giorni dopo la nostra decisione.")
      );
   }

   #[test]
   fn contributor_mail_without_a_link_points_to_the_link_they_kept() {
      let mail = question_for_you("R", Lang::En, "Q", None);
      assert!(!mail.text.contains("http") && !mail.html.contains("href"));
      assert!(mail.text.contains("the private link you kept"));
      let mail = published("R", Lang::It, None);
      assert!(!mail.text.contains("http") && !mail.html.contains("href"));
      assert!(mail.text.contains("link privato che hai conservato"));
   }

   #[test]
   fn the_published_mail_carries_the_link() {
      let mail = published("RS-2026-0001", Lang::En, Some(LINK));
      assert_eq!(
         mail.subject,
         "Your research RS-2026-0001 is on the timeline"
      );
      assert!(mail.text.contains(LINK) && mail.html.contains(LINK));
      let it = published("RS-2026-0001", Lang::It, Some(LINK));
      assert_eq!(
         it.subject,
         "La tua ricerca RS-2026-0001 è nella linea del tempo"
      );
      assert!(it.html.contains("lang=\"it\""));
   }

   #[test]
   fn owner_and_admin_mail() {
      let mail = contributor_answered("R", "https://a/1");
      assert_eq!(mail.subject, "[BibliaMap] Answer on R");
      assert!(mail.html.contains("href=\"https://a/1\""));
      let mail = reminder("R", "https://a/1");
      assert!(mail.text.contains(
         "R has not moved for 12 months. It will be rejected as expired in 3 months unless you act."
      ));
      let mail = password_reset("https://a/reset/T");
      assert_eq!(mail.subject, "[BibliaMap] Reset your admin password");
      assert!(mail.text.contains("https://a/reset/T"));
      assert!(mail.html.contains("href=\"https://a/reset/T\""));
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
   fn the_layout_loads_nothing_remote() {
      let sources = sources();
      let mails = [
         new_submission(&notice(&sources, &[])),
         question_for_you("R", Lang::It, "Q", Some(LINK)),
         published("R", Lang::En, Some(LINK)),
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
}
