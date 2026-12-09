//! Fixed texts for every email. Plain text only; contributor mail never carries a link or any submitted content.

use crate::model::{Kind, Lang};

const TITLE_MAX_CHARS: usize = 120;

type Pair = (String, String);

/// A rendered mail: the subject, the plain-text part and the HTML part.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Mail {
   pub subject: String,
   pub text: String,
   pub html: String,
}

/// Owner notice: reference, kind, a cut title and the admin link, nothing else.
pub fn new_submission(reference: &str, kind: Kind, title: &str, admin_url: &str) -> Pair {
   let title: String = title.chars().take(TITLE_MAX_CHARS).collect();
   let kind = kind.as_str();
   (
      format!("[BibliaMap] New submission {reference} ({kind})"),
      format!("Reference: {reference}\nKind: {kind}\nTitle: {title}\n\n{admin_url}\n"),
   )
}

pub fn contributor_answered(reference: &str, admin_url: &str) -> Pair {
   (
      format!("[BibliaMap] Answer on {reference}"),
      format!("The contributor answered on {reference}.\n\n{admin_url}\n"),
   )
}

pub fn reminder(reference: &str, admin_url: &str) -> Pair {
   (
      format!("[BibliaMap] {reference} untouched for 12 months"),
      format!(
         "{reference} has not moved for 12 months. It will be rejected as expired in 3 months unless you act.\n\n{admin_url}\n"
      ),
   )
}

pub fn password_reset(reset_url: &str) -> Mail {
   let text = format!(
      "Open this link within 30 minutes to choose a new password. It works once.\n\n{reset_url}\n\nIf you did not ask for this, ignore this message.\n"
   );
   Mail {
      subject: "[BibliaMap] Reset your admin password".to_owned(),
      html: format!("<pre>{}</pre>", crate::admin::html::escape(&text)),
      text,
   }
}

const FOOTER_EN: &str = "You receive this because you gave this address on the BibliaMap research form. It is deleted 90 days after our decision.\n";
const FOOTER_IT: &str = "Ricevi questo messaggio perché hai indicato questo indirizzo nel modulo di ricerca di BibliaMap. Viene cancellato 90 giorni dopo la nostra decisione.\n";

/// No link: only the receipt token's hash is stored, so the URL cannot be rebuilt.
pub fn question_for_you(reference: &str, lang: Lang) -> Pair {
   match lang {
      Lang::En => (
         format!("A question about your submission {reference}"),
         format!(
            "There is a question about your submission {reference}; open your link to read it and answer.\n\n{FOOTER_EN}"
         ),
      ),
      Lang::It => (
         format!("Una domanda sulla tua proposta {reference}"),
         format!(
            "C'è una domanda sulla tua proposta {reference}; apri il tuo link per leggerla e rispondere.\n\n{FOOTER_IT}"
         ),
      ),
   }
}

/// No link, for the same reason as `question_for_you`.
pub fn published(reference: &str, lang: Lang) -> Pair {
   match lang {
      Lang::En => (
         format!("Your research {reference} is on the timeline"),
         format!(
            "Your research {reference} is on the timeline. Thank you!\nOpen the private link you kept to see the entries it became.\n\n{FOOTER_EN}"
         ),
      ),
      Lang::It => (
         format!("La tua ricerca {reference} è nella linea del tempo"),
         format!(
            "La tua ricerca {reference} è nella linea del tempo. Grazie!\nApri il link privato che hai conservato per vedere le voci in cui è stata inserita.\n\n{FOOTER_IT}"
         ),
      ),
   }
}

#[cfg(test)]
mod tests {
   use super::*;

   #[test]
   fn contributor_emails_carry_no_content() {
      let (s, t) = question_for_you("RS-2026-0001", Lang::It);
      assert_eq!(s, "Una domanda sulla tua proposta RS-2026-0001");
      assert!(t.contains("RS-2026-0001") && !t.contains("http"));
      let (s, t) = published("RS-2026-0001", Lang::En);
      assert_eq!(s, "Your research RS-2026-0001 is on the timeline");
      assert!(t.ends_with("It is deleted 90 days after our decision.\n") && !t.contains("http"));
      let (s, t) = published("RS-2026-0001", Lang::It);
      assert_eq!(s, "La tua ricerca RS-2026-0001 è nella linea del tempo");
      assert!(t.starts_with("La tua ricerca RS-2026-0001 è nella linea del tempo. Grazie!\n"));
   }

   #[test]
   fn the_owner_notice_has_reference_kind_title_and_link_only() {
      let (s, t) = new_submission(
         "RS-2026-0001",
         Kind::Event,
         "Jehoiakim: start of reign",
         "https://x/api/admin/submissions/1",
      );
      assert_eq!(s, "[BibliaMap] New submission RS-2026-0001 (event)");
      assert_eq!(
         t,
         "Reference: RS-2026-0001\nKind: event\nTitle: Jehoiakim: start of reign\n\nhttps://x/api/admin/submissions/1\n"
      );
   }

   #[test]
   fn an_owner_notice_includes_the_title_in_the_plain_text_body_only() {
      let (subject, body) = new_submission("R", Kind::Place, "Tom & Jerry `<b>title</b>`", "u");
      assert!(!subject.contains("Tom & Jerry"));
      assert!(
         body
            .lines()
            .any(|line| line == "Title: Tom & Jerry `<b>title</b>`")
      );
   }

   #[test]
   fn long_titles_are_cut_to_120_characters() {
      let title = "è".repeat(200);
      let (_, t) = new_submission("R", Kind::Place, &title, "u");
      assert!(t.contains(&format!("Title: {}\n", "è".repeat(120))));
   }

   #[test]
   fn owner_and_admin_notices() {
      assert_eq!(contributor_answered("R", "u").0, "[BibliaMap] Answer on R");
      assert_eq!(
         reminder("R", "u").1,
         "R has not moved for 12 months. It will be rejected as expired in 3 months unless you act.\n\nu\n"
      );
      assert_eq!(
         password_reset("u").subject,
         "[BibliaMap] Reset your admin password"
      );
   }
}
