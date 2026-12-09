//! The words and date formats of the admin pages: state, kind, basis, language, actor, history
//! sentences and spam reasons. Every function returns text; the `*_html` ones return HTML in
//! which user-controlled parts are already escaped.

use chrono::DateTime;

use super::html::escape;
use crate::model::{Basis, Kind, Lang, State};

/// The name of a state on chips and headings.
pub fn state_label(s: State) -> &'static str {
   match s {
      State::Received => "New",
      State::InReview => "In review",
      State::NeedsInfo => "Waiting for answer",
      State::Accepted => "Accepted",
      State::Published => "Published",
      State::Rejected => "Rejected",
      State::Withdrawn => "Withdrawn",
      State::Spam => "Spam",
   }
}

/// The short name of a state on the list tabs.
pub fn tab_label(s: State) -> &'static str {
   match s {
      State::NeedsInfo => "Waiting",
      other => state_label(other),
   }
}

/// What the contributor's receipt page says for a state (spec §5.2).
pub fn contributor_sees(s: State) -> &'static str {
   match s {
      State::Received | State::Spam => "Sent",
      State::InReview => "In review",
      State::NeedsInfo => "Question for you",
      State::Accepted => "Accepted, being added",
      State::Published => "Published",
      State::Rejected => "Not used",
      State::Withdrawn => "Withdrawn",
   }
}

pub fn kind_label(k: Kind) -> &'static str {
   match k {
      Kind::Person => "Person",
      Kind::Event => "Event",
      Kind::Place => "Place",
      Kind::Prophecy => "Prophecy",
      Kind::Writing => "Writing",
      Kind::Other => "Other",
   }
}

pub fn basis_label(b: Basis) -> &'static str {
   match b {
      Basis::Scripture => "Scripture",
      Basis::Publication => "Publication",
      Basis::Historical => "Historical source",
   }
}

pub fn lang_label(l: Lang) -> &'static str {
   match l {
      Lang::En => "English",
      Lang::It => "Italian",
   }
}

/// A state name from the database as a label; an unknown value is shown as it is (escaped).
fn stored_state(name: &str) -> String {
   name
      .parse::<State>()
      .map_or_else(|_| escape(name), |s| state_label(s).to_owned())
}

/// Who did it, in the history.
pub fn actor_label(actor: &str) -> String {
   match actor {
      "owner" => "You".to_owned(),
      "contributor" => "Contributor".to_owned(),
      "system" => "Automatic".to_owned(),
      other => escape(other),
   }
}

/// One history line, without the time: `<b>Actor</b> text`.
pub fn event_html(actor: &str, action: &str, from: Option<&str>, to: Option<&str>) -> String {
   let (who, text) = match (action, from, to) {
      ("move", None, Some("spam")) => (
         "Automatic check".to_owned(),
         "marked it as Spam when it arrived".to_owned(),
      ),
      // The first event is logged by the system, but it is the contributor who sent it.
      ("move", None, Some(to)) => (
         "Contributor".to_owned(),
         format!("sent it → {}", stored_state(to)),
      ),
      ("move", Some(from), Some(to)) => (
         actor_label(actor),
         format!("moved it: {} → {}", stored_state(from), stored_state(to)),
      ),
      ("question", ..) => (actor_label(actor), "asked another question".to_owned()),
      ("erase", ..) => (actor_label(actor), "deleted the personal data".to_owned()),
      ("receipt", ..) => (actor_label(actor), "made a new receipt link".to_owned()),
      ("credit", ..) => (actor_label(actor), "changed the credit".to_owned()),
      ("email", ..) => (actor_label(actor), "changed the email address".to_owned()),
      ("reminder", ..) => (actor_label(actor), "sent you a reminder email".to_owned()),
      (other, ..) => (actor_label(actor), escape(other)),
   };
   format!("<b>{who}</b> {text}")
}

/// The signals of the spam check, one `<li>` each: repeated "plain http link" reasons are counted.
pub fn spam_signals_html(reasons: &[String]) -> String {
   let mut out = String::new();
   let mut http = 0;
   for reason in reasons {
      let text = match reason.as_str() {
         "plain http link" => {
            http += 1;
            continue;
         }
         "too many links" => "More than 10 links".to_owned(),
         "duplicate body" => "Same text as another submission".to_owned(),
         other => match other.strip_prefix("unknown host ") {
            Some(host) => format!(
               "Link to a site that is not on the known list: <span class=\"host host--unknown\">{}</span>",
               escape(host)
            ),
            None => escape(other),
         },
      };
      out.push_str(&format!("<li><span>{text}</span></li>\n"));
   }
   match http {
      0 => {}
      1 => out.push_str("<li><span>1 link uses http, not https</span></li>\n"),
      n => out.push_str(&format!(
         "<li><span>{n} links use http, not https</span></li>\n"
      )),
   }
   out
}

/// `7 Dec 2026`
pub fn day(ts: i64) -> String {
   format(ts, "%-d %b %Y")
}

/// `7 Dec 2026, 14:32 UTC`
pub fn stamp(ts: i64) -> String {
   format(ts, "%-d %b %Y, %H:%M UTC")
}

fn format(ts: i64, pattern: &str) -> String {
   DateTime::from_timestamp(ts, 0)
      .map(|t| t.format(pattern).to_string())
      .unwrap_or_default()
}

/// `<time datetime="2026-12-07">7 Dec 2026</time>` with an optional class.
pub fn day_tag(ts: i64, class: &str) -> String {
   let class = if class.is_empty() {
      String::new()
   } else {
      format!(" class=\"{class}\"")
   };
   format!(
      "<time{class} datetime=\"{}\">{}</time>",
      format(ts, "%Y-%m-%d"),
      day(ts)
   )
}

/// `<time datetime="2026-12-07T14:32Z">7 Dec 2026, 14:32 UTC</time>`
pub fn stamp_tag(ts: i64) -> String {
   format!(
      "<time datetime=\"{}\">{}</time>",
      format(ts, "%Y-%m-%dT%H:%MZ"),
      stamp(ts)
   )
}

#[cfg(test)]
mod tests {
   use super::*;

   const STATES: [State; 8] = [
      State::Received,
      State::InReview,
      State::NeedsInfo,
      State::Accepted,
      State::Published,
      State::Rejected,
      State::Withdrawn,
      State::Spam,
   ];

   #[test]
   fn state_names_follow_the_design_table() {
      let table = [
         ("New", "New", "Sent"),
         ("In review", "In review", "In review"),
         ("Waiting for answer", "Waiting", "Question for you"),
         ("Accepted", "Accepted", "Accepted, being added"),
         ("Published", "Published", "Published"),
         ("Rejected", "Rejected", "Not used"),
         ("Withdrawn", "Withdrawn", "Withdrawn"),
         ("Spam", "Spam", "Sent"),
      ];
      for (s, (chip, tab, sees)) in STATES.into_iter().zip(table) {
         assert_eq!(
            (state_label(s), tab_label(s), contributor_sees(s)),
            (chip, tab, sees)
         );
      }
   }

   #[test]
   fn kinds_bases_and_languages_have_names() {
      assert_eq!(kind_label(Kind::Prophecy), "Prophecy");
      assert_eq!(basis_label(Basis::Historical), "Historical source");
      assert_eq!(lang_label(Lang::It), "Italian");
   }

   #[test]
   fn history_lines_use_only_what_the_event_rows_hold() {
      let line = |actor, action, from, to| event_html(actor, action, from, to);
      assert_eq!(
         line("system", "move", None, Some("received")),
         "<b>Contributor</b> sent it → New"
      );
      assert_eq!(
         line("system", "move", None, Some("spam")),
         "<b>Automatic check</b> marked it as Spam when it arrived"
      );
      assert_eq!(
         line("owner", "move", Some("needs_info"), Some("in_review")),
         "<b>You</b> moved it: Waiting for answer → In review"
      );
      assert_eq!(
         line("owner", "question", None, None),
         "<b>You</b> asked another question"
      );
      assert_eq!(
         line("owner", "erase", None, None),
         "<b>You</b> deleted the personal data"
      );
      assert_eq!(
         line("owner", "receipt", None, None),
         "<b>You</b> made a new receipt link"
      );
      assert_eq!(
         line("contributor", "credit", None, None),
         "<b>Contributor</b> changed the credit"
      );
      assert_eq!(
         line("contributor", "email", None, None),
         "<b>Contributor</b> changed the email address"
      );
      assert_eq!(
         line("system", "reminder", None, None),
         "<b>Automatic</b> sent you a reminder email"
      );
      assert_eq!(line("<x>", "<y>", None, None), "<b>&lt;x&gt;</b> &lt;y&gt;");
   }

   #[test]
   fn spam_reasons_become_sentences() {
      let reasons: Vec<String> = [
         "unknown host cheap.example.net",
         "plain http link",
         "plain http link",
         "too many links",
         "duplicate body",
         "honeypot",
         "unknown host <b>",
      ]
      .map(String::from)
      .to_vec();
      let html = spam_signals_html(&reasons);
      assert!(html.contains("<span class=\"host host--unknown\">cheap.example.net</span>"));
      assert!(html.contains("2 links use http, not https"));
      assert!(html.contains("More than 10 links"));
      assert!(html.contains("Same text as another submission"));
      assert!(html.contains("<li><span>honeypot</span></li>"));
      assert!(html.contains("&lt;b&gt;") && !html.contains("<b>"));
      assert!(
         spam_signals_html(&["plain http link".into()]).contains("1 link uses http, not https")
      );
   }

   #[test]
   fn dates_are_short_and_in_utc() {
      let ts = 1_796_472_000 + 2 * 3_600 + 32 * 60; // 2026-12-05 14:32 UTC
      assert_eq!(day(ts), "5 Dec 2026");
      assert_eq!(stamp(ts), "5 Dec 2026, 14:32 UTC");
      assert_eq!(
         stamp_tag(ts),
         "<time datetime=\"2026-12-05T14:32Z\">5 Dec 2026, 14:32 UTC</time>"
      );
      assert_eq!(
         day_tag(ts, "sub-date"),
         "<time class=\"sub-date\" datetime=\"2026-12-05\">5 Dec 2026</time>"
      );
   }
}
