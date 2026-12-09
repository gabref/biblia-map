//! The page of one submission: where it is, what to do next, its content in reading order, and the
//! actions panel. Markup and class names follow `docs/design/admin/`. Every value a person typed
//! goes through `html::escape`.

use super::html::{csrf_field, escape};
use super::labels::{
   actor_label, basis_label, contributor_sees, event_html, kind_label, lang_label,
   spam_signals_html, stamp, stamp_tag, state_label,
};
use super::pages::{Detail, flash_html, ingest_notes};
use crate::model::{Actor, State as Stage, can_move};
use crate::spam::host_of;
use crate::store::{Credit, Submission};
use crate::trust::{self, Trust};

const REASON_MAX: usize = 600;
const QUESTION_MAX: usize = 10_000;

/// The whole `<main>` of the page (the bar is added by the caller).
pub(super) fn render(d: &Detail, csrf: &str, flash: Option<&str>) -> String {
   let s = &d.sub;
   let mut out = String::from("<main id=\"main\" class=\"page\">\n");
   out.push_str("<p class=\"crumb\"><a href=\"/api/admin/\">← Submissions</a></p>\n");
   out.push_str(&flash_html(flash));
   out.push_str(&head(s));
   if let (Some(at), true) = (s.reminded_at, is_open(s.state)) {
      out.push_str(&format!(
         "<p class=\"banner banner--warn\" role=\"alert\">You were reminded on {}. It is rejected automatically 3 months after that unless you act on it.</p>\n",
         escape(&super::labels::day(at))
      ));
   }
   out.push_str(&next_box(s));
   out.push_str("<div class=\"detail\">\n<div class=\"detail-main\">\n");
   out.push_str(&spam_card(s));
   out.push_str(&claim_card(s, &d.trust));
   out.push_str(&sources_card(s, &d.trust));
   out.push_str(&reasoning_card(s));
   out.push_str(&links_card(s, &d.trust));
   out.push_str(&talk_card(d));
   out.push_str(&contributor_card(s, d.credit.as_ref()));
   out.push_str(&notes_block(d));
   out.push_str(&history_fold(d));
   out.push_str(&record_fold(s));
   out.push_str("</div>\n");
   out.push_str(&actions(s, d.credit.as_ref(), csrf));
   out.push_str("</div>\n</main>");
   out
}

fn is_open(s: Stage) -> bool {
   matches!(
      s,
      Stage::Received | Stage::InReview | Stage::NeedsInfo | Stage::Accepted
   )
}

fn head(s: &Submission) -> String {
   let title = match s.title.as_deref() {
      Some(t) if !t.is_empty() => escape(t),
      _ => "Content erased".to_owned(),
   };
   format!(
      "<header class=\"sub-head\">\n\
       <p class=\"sub-head-top\"><span class=\"ref\">{}</span> <span class=\"chip chip--{}\">{}</span></p>\n\
       <h1>{title}</h1>\n\
       <p class=\"sub-head-facts\">{} · written in {} · received {}</p>\n\
       </header>\n",
      escape(&s.reference),
      s.state.as_str(),
      state_label(s.state),
      kind_label(s.kind),
      lang_label(s.lang),
      stamp_tag(s.created_at)
   )
}

/// "What to do next": the text, the contributor's label and a jump to the actions.
fn next_box(s: &Submission) -> String {
   let auto = match s.reject_reason.as_deref() {
      Some("no answer") if s.state == Stage::Rejected => {
         " It was closed automatically: no answer in 60 days."
      }
      Some("expired") if s.state == Stage::Rejected => {
         " It was closed automatically: untouched for 15 months."
      }
      _ => "",
   };
   let text = match s.state {
      Stage::Received => "<p class=\"next-text\">Read the claim, the sources and the reasoning. When you begin to work on it, press <b>Start review</b>. You can accept, ask a question or reject only after that.</p>\n".to_owned(),
      Stage::InReview => "<p class=\"next-text\">Check the claim against its sources, then choose one: <b>Accept</b> it, <b>Ask a question</b> if something is missing, or <b>Reject</b> it.</p>\n".to_owned(),
      Stage::NeedsInfo => "<p class=\"next-text\">Nothing to do for now: you are waiting for the contributor’s answer. When they answer, it comes back to <b>In review</b> and you get an email. With no answer for 60 days it is rejected automatically.</p>\n".to_owned(),
      Stage::Accepted => "<p class=\"next-text\">Add it to the timeline, then tell the contributor:</p>\n<ol class=\"next-steps\">\n<li>Copy the ingest notes below.</li>\n<li>Run the timeline-ingest workflow with them and deploy the site.</li>\n<li>Come back, type the entry ids and press <b>Mark published</b>.</li>\n</ol>\n".to_owned(),
      Stage::Published => "<p class=\"next-text\">Finished. The entries are on the timeline. Nothing to do.</p>\n".to_owned(),
      Stage::Rejected => format!("<p class=\"next-text\">Closed. Nothing to do. A rejected submission cannot be reopened.{auto}</p>\n"),
      Stage::Withdrawn => "<p class=\"next-text\">Closed. The text and the personal data are erased; only the reference and the dates remain. Nothing to do.</p>\n".to_owned(),
      Stage::Spam => "<p class=\"next-text\">The spam check stopped this one. If it is real research, press <b>Not spam</b> and it goes to In review. If it is spam, do nothing: after 7 days the text, the credit and the contributor’s link are deleted automatically, and Not spam can no longer bring them back.</p>\n".to_owned(),
   };
   let extra = match s.state {
      Stage::Published => " With links to the entries.",
      Stage::Rejected
         if s
            .reject_reason
            .as_deref()
            .is_some_and(|r| !r.is_empty() && !matches!(r, "no answer" | "expired")) =>
      {
         " With your reason, for 30 days."
      }
      Stage::Spam => " They are never told it was marked as spam.",
      _ => "",
   };
   let sees = if s.state == Stage::Withdrawn {
      "The contributor sees nothing: their receipt link no longer works.".to_owned()
   } else {
      format!(
         "The contributor sees: <b>“{}”</b>.{extra}",
         contributor_sees(s.state)
      )
   };
   format!(
      "<section class=\"next next--{}\" aria-labelledby=\"next-h\">\n\
       <h2 class=\"next-label\" id=\"next-h\">What to do next</h2>\n{text}\
       <p class=\"next-sees\">{sees}</p>\n\
       <p class=\"next-jump\"><a href=\"#actions\">Go to the actions ↓</a></p>\n</section>\n",
      s.state.as_str()
   )
}

fn spam_card(s: &Submission) -> String {
   // Outside sites are not spam signals: the Links card reports them, with the current list.
   let reasons: Vec<String> = s
      .spam_reasons
      .iter()
      .filter(|r| !r.starts_with("unknown host "))
      .cloned()
      .collect();
   if reasons.is_empty() {
      return String::new();
   }
   let title = if s.state == Stage::Spam {
      "Why the spam check stopped it"
   } else {
      "Spam check notes"
   };
   format!(
      "<section class=\"card\" aria-labelledby=\"spam-h\">\n<h2 id=\"spam-h\">{title}</h2>\n<ul class=\"signals\">\n{}</ul>\n\
       <p class=\"card-note\">Spam score {}. Links to sites outside the trusted list never count: see Links.</p>\n</section>\n",
      spam_signals_html(&reasons),
      s.spam_score
   )
}

fn claim_card(s: &Submission, trust: &Trust) -> String {
   let claim = match s.claim.as_deref() {
      Some(c) if !c.is_empty() => format!("<p class=\"claim text\">{}</p>\n", escape(c)),
      _ => "<p class=\"muted\">Content erased</p>\n".to_owned(),
   };
   let existing = match s.existing_entry.as_deref() {
      Some(url) if !url.is_empty() => match trust.clickable(url) {
         Some(_) => format!(
            "<a href=\"{0}\" rel=\"noreferrer noopener\">{0}</a>",
            escape(url)
         ),
         None => outside_link(url, "link-entry", trust),
      },
      _ => "<span class=\"muted\">None: this would be a new entry</span>".to_owned(),
   };
   format!(
      "<section class=\"card\" aria-labelledby=\"claim-h\">\n<h2 id=\"claim-h\">Claim</h2>\n{claim}\
       <dl class=\"facts\">\n<dt>Existing entry</dt>\n<dd>{existing}</dd>\n</dl>\n</section>\n"
   )
}

/// A link to a site outside the trusted list (or one that could mislead): never a link. Its host
/// with an "Unknown site" chip, the address in a read-only field to copy, and two links that send
/// it to a checking service only when pressed. `id` names the field. A link to a trusted site
/// lands here only when it could mislead; it is marked "Not linked" instead of "Unknown site".
pub(super) fn outside_link(url: &str, id: &str, trust: &Trust) -> String {
   let known = trust.trusts_link(url);
   let (host_class, chip) = if known {
      ("host", "Not linked")
   } else {
      ("host host--unknown", "Unknown site")
   };
   let host = host_of(url).map_or_else(String::new, |h| {
      format!("<span class=\"{host_class}\">{}</span> ", escape(&h))
   });
   let http = if url.starts_with("http://") {
      " <span class=\"chip chip--warn\">Not https</span>"
   } else {
      ""
   };
   format!(
      "<div class=\"outside\">\n<p class=\"outside-head\">{host}<span class=\"chip chip--warn\">{chip}</span>{http}</p>\n\
       <label class=\"visually-hidden\" for=\"{id}\">Address of the link</label>\n\
       <input type=\"text\" id=\"{id}\" class=\"copyline\" readonly value=\"{url}\" autocomplete=\"off\" spellcheck=\"false\">\n\
       <p class=\"check-links\"><a href=\"{}\" target=\"_blank\" rel=\"noopener noreferrer\">{}</a> <a href=\"{}\" target=\"_blank\" rel=\"noopener noreferrer\">{}</a></p>\n</div>",
      escape(&trust::google_check(url)),
      trust::GOOGLE_LABEL,
      escape(&trust::virustotal_check(url)),
      trust::VIRUSTOTAL_LABEL,
      url = escape(url),
   )
}

fn sources_card(s: &Submission, trust: &Trust) -> String {
   let mut out = format!(
      "<section class=\"card\" aria-labelledby=\"sources-h\">\n<h2 id=\"sources-h\">Sources <span class=\"count\">{}</span></h2>\n",
      s.sources.len()
   );
   if s.sources.is_empty() {
      out.push_str("<p class=\"muted\">None</p>\n</section>\n");
      return out;
   }
   out.push_str("<ol class=\"sources\">\n");
   for (i, src) in s.sources.iter().enumerate() {
      let link = src.link.as_deref().filter(|l| !l.is_empty());
      let link_html = match link {
         None => "<p class=\"source-link muted\">No link given</p>".to_owned(),
         Some(l) => match trust.clickable(l) {
            Some(_) => {
               let host = host_of(l).map_or_else(String::new, |h| {
                  format!("<span class=\"host\">{}</span> ", escape(&h))
               });
               format!(
                  "<p class=\"source-link\"><a href=\"{0}\" rel=\"noreferrer noopener\">{host}<span class=\"url\">{0}</span></a></p>",
                  escape(l)
               )
            }
            None => outside_link(l, &format!("link-s{}", i + 1), trust),
         },
      };
      out.push_str(&format!(
         "<li class=\"source\">\n<p><span class=\"chip chip--plain\">{}</span></p>\n<p class=\"source-cite\">{}</p>\n{link_html}\n</li>\n",
         basis_label(src.basis),
         escape(&src.citation)
      ));
   }
   out.push_str("</ol>\n</section>\n");
   out
}

/// The help line under the links: what "not clickable" means and when a link leaves the admin.
pub(super) const LINKS_HELP: &str = "Links outside the trusted list are not clickable. Copy them, or check them first with one of the buttons; the link is sent to that service only when you press it.";

/// How many links go outside the trusted list, a warning past 5 sites, the outside links written
/// in the text (the others sit with their source or the claim), and the help line.
fn links_card(s: &Submission, trust: &Trust) -> String {
   let all = trust::submission_links(s);
   if all.is_empty() {
      return String::new();
   }
   let outside = trust.outside(all.iter().map(String::as_str));
   let chip = if outside.many() {
      " <span class=\"chip chip--warn\">More than 5 outside sites</span>"
   } else {
      ""
   };
   let mut seen = std::collections::BTreeSet::new();
   let in_text: Vec<String> = trust::text_links(s)
      .into_iter()
      .filter(|l| !trust.trusts_link(l))
      .filter(|l| seen.insert(l.clone()))
      .collect();
   let mut list = String::new();
   if !in_text.is_empty() {
      list.push_str("<h3 class=\"label\">Written in the text</h3>\n<ul class=\"outside-list\">\n");
      for (i, l) in in_text.iter().enumerate() {
         list.push_str(&format!(
            "<li>{}</li>\n",
            outside_link(l, &format!("link-t{}", i + 1), trust)
         ));
      }
      list.push_str("</ul>\n");
   }
   format!(
      "<section class=\"card\" aria-labelledby=\"links-h\">\n<h2 id=\"links-h\">Links</h2>\n\
       <p class=\"links-sum\">{}{chip}</p>\n{list}\
       <p class=\"card-note\">{LINKS_HELP} <a href=\"/api/admin/trusted-sites\">Trusted sites</a></p>\n</section>\n",
      escape(&outside.sentence(trust))
   )
}

fn reasoning_card(s: &Submission) -> String {
   let body = match s.body.as_deref() {
      Some(b) if !b.is_empty() => format!(
         "<p class=\"reasoning text\">{}</p>\n<p class=\"card-note\">Shown as typed. Markdown is not rendered.</p>\n",
         escape(b)
      ),
      _ => "<p class=\"muted\">None given</p>\n".to_owned(),
   };
   format!(
      "<section class=\"card\" aria-labelledby=\"reasoning-h\">\n<h2 id=\"reasoning-h\">Reasoning</h2>\n{body}</section>\n"
   )
}

fn talk_card(d: &Detail) -> String {
   if d.questions.is_empty() {
      return String::new();
   }
   let mut out = format!(
      "<section class=\"card\" aria-labelledby=\"talk-h\">\n<h2 id=\"talk-h\">Questions and answers <span class=\"count\">{}</span></h2>\n<ol class=\"talk\">\n",
      d.questions.len()
   );
   for q in &d.questions {
      let who = match q.author {
         Actor::Owner => "You asked".to_owned(),
         Actor::Contributor => "Contributor answered".to_owned(),
         Actor::System => actor_label(q.author.as_str()),
      };
      out.push_str(&format!(
         "<li class=\"msg msg--{}\">\n<p class=\"msg-who\"><b>{who}</b> {}</p>\n<p class=\"text\">{}</p>\n</li>\n",
         q.author.as_str(),
         stamp_tag(q.at),
         escape(&q.text)
      ));
   }
   out.push_str("</ol>\n");
   if d.sub.state == Stage::NeedsInfo {
      out.push_str("<p class=\"talk-wait\">No answer yet to your last question. <a href=\"#ask\">Ask another question</a></p>\n");
   }
   out.push_str("</section>\n");
   out
}

fn contributor_card(s: &Submission, credit: Option<&Credit>) -> String {
   let email = match s.email.as_deref() {
      Some(e) => format!(
         "{}<small>Used only for “question waiting” and “published” emails. Deleted 90 days after the decision.</small>",
         escape(e)
      ),
      None if s.state == Stage::Withdrawn => "<span class=\"muted\">None</span>".to_owned(),
      None => "<span class=\"muted\">None given</span><small>They follow the submission only through their receipt link.</small>".to_owned(),
   };
   let credit_html = match credit {
      None => "<dd class=\"muted\">No credit</dd>".to_owned(),
      Some(c) => {
         let ids = format!(
            "Credit id <span class=\"mono\">{}</span> · <a href=\"/api/admin/credits\">Credits page</a>",
            escape(&c.id)
         );
         if c.credited {
            let mut line = match c.name.as_deref().filter(|n| !n.is_empty()) {
               Some(n) => format!("Wants to be named as <b>{}</b>", escape(n)),
               None => "Wants to be named (no name yet)".to_owned(),
            };
            if let Some(p) = c.proposed_name.as_deref() {
               line.push_str(&format!(" · proposes the new name <b>{}</b>", escape(p)));
            }
            let has_name = c.name.as_deref().is_some_and(|n| !n.is_empty());
            let when = if s.state == Stage::Published && has_name {
               "The name is shown on the entries."
            } else if s.state == Stage::Published {
               "No name is shown yet."
            } else {
               "The name is shown only after you publish."
            };
            format!("<dd>{line}\n<small>{when} {ids}</small></dd>")
         } else {
            format!("<dd>Does not want to be named<small>No name is shown. {ids}</small></dd>")
         }
      }
   };
   format!(
      "<section class=\"card\" aria-labelledby=\"who-h\">\n<h2 id=\"who-h\">Contributor</h2>\n<dl class=\"facts\">\n\
       <dt>Email</dt>\n<dd>{email}</dd>\n<dt>Credit</dt>\n{credit_html}\n\
       <dt>Language</dt>\n<dd>{}<small>Emails and their receipt page are in {}.</small></dd>\n</dl>\n</section>\n",
      lang_label(s.lang),
      lang_label(s.lang)
   )
}

/// Open as a card in `accepted` (copying is step 1), folded in every other state.
fn notes_block(d: &Detail) -> String {
   let s = &d.sub;
   if s.content_purged_at.is_some() {
      return String::new();
   }
   let notes = escape(&ingest_notes(s, d.credit.as_ref()));
   if s.state == Stage::Accepted {
      format!(
         "<section class=\"card\" aria-labelledby=\"notes-h\">\n<h2 id=\"notes-h\">Ingest notes</h2>\n<div class=\"field\">\n\
          <label for=\"notes\">Copy all of this into the timeline-ingest workflow</label>\n\
          <textarea id=\"notes\" class=\"copybox copybox--notes\" readonly rows=\"14\" aria-describedby=\"notes-hint\">{notes}</textarea>\n\
          <p class=\"hint\" id=\"notes-hint\">Press and hold inside the box (or click and press Ctrl+A), choose Select all, then Copy. It carries the credit id, never the name.</p>\n</div>\n</section>\n"
      )
   } else {
      format!(
         "<details class=\"fold\">\n<summary>Ingest notes<small>The text to paste into the timeline-ingest workflow, after you accept</small></summary>\n<div class=\"fold-body\">\n\
          <label class=\"visually-hidden\" for=\"notes\">Ingest notes</label>\n\
          <textarea id=\"notes\" class=\"copybox copybox--notes\" readonly rows=\"14\">{notes}</textarea>\n</div>\n</details>\n"
      )
   }
}

fn history_fold(d: &Detail) -> String {
   let mut out = String::from(
      "<details class=\"fold\" open>\n<summary>History</summary>\n<div class=\"fold-body\">\n<ol class=\"history\">\n",
   );
   for e in &d.events {
      out.push_str(&format!(
         "<li>{} <span>{}</span></li>\n",
         stamp_tag(e.at),
         event_html(&e.actor, &e.action, e.from.as_deref(), e.to.as_deref())
      ));
   }
   out.push_str("</ol>\n</div>\n</details>\n");
   out
}

fn record_fold(s: &Submission) -> String {
   let row = |label: &str, value: Option<String>| {
      let value = match value {
         Some(v) if !v.is_empty() => v,
         _ => "<span class=\"muted\">none</span>".to_owned(),
      };
      format!("<dt>{label}</dt>\n<dd>{value}</dd>\n")
   };
   let mono = |v: Option<&str>| v.map(|v| format!("<span class=\"mono\">{}</span>", escape(v)));
   let mut rows = String::new();
   rows.push_str(&row("Updated", Some(stamp(s.updated_at))));
   rows.push_str(&row("Decided", s.decided_at.map(stamp)));
   rows.push_str(&row("Reminder sent", s.reminded_at.map(stamp)));
   rows.push_str(&row("Content erased", s.content_purged_at.map(stamp)));
   rows.push_str(&row("Spam score", Some(s.spam_score.to_string())));
   rows.push_str(&row(
      "Privacy notice version",
      Some(escape(&s.notice_version)),
   ));
   rows.push_str(&row("Licence version", Some(escape(&s.licence_version))));
   rows.push_str(&row("Contributor id", mono(s.contributor_id.as_deref())));
   rows.push_str(&row(
      "Published entries",
      s.published_entries.as_deref().map(escape),
   ));
   rows.push_str(&row(
      "Reject reason",
      s.reject_reason.as_deref().map(escape),
   ));
   format!(
      "<details class=\"fold\">\n<summary>Record<small>Dates, versions and ids</small></summary>\n<div class=\"fold-body\">\n<dl class=\"facts\">\n{rows}</dl>\n</div>\n</details>\n"
   )
}

// ---------------------------------------------------------------------------------------------
// The actions panel

/// A form with a CSRF field and one button posting `name=value`.
fn button_form(
   csrf: &str,
   action: &str,
   class: &str,
   label: &str,
   name: &str,
   value: &str,
) -> String {
   format!(
      "<form method=\"post\" action=\"{}\">{}<button type=\"submit\" class=\"{class}\" name=\"{name}\" value=\"{}\">{}</button></form>",
      escape(action),
      csrf_field(csrf),
      escape(value),
      escape(label)
   )
}

/// A folded action: its name, one line about it, and the form and note inside.
fn more(id: Option<&str>, open: bool, title: &str, small: &str, body: &str) -> String {
   let id = id.map(|i| format!(" id=\"{i}\"")).unwrap_or_default();
   let open = if open { " open" } else { "" };
   format!(
      "<details class=\"more\"{id}{open}>\n<summary>{title}<small>{small}</small></summary>\n<div class=\"more-body\">\n{body}\n</div>\n</details>\n"
   )
}

fn actions(s: &Submission, credit: Option<&Credit>, csrf: &str) -> String {
   let base = format!("/api/admin/submissions/{}", s.id);
   let move_url = format!("{base}/move");
   let can = |to: Stage| can_move(s.state, to, Actor::Owner);
   let lang = lang_label(s.lang);
   let seen_label = |to: Stage| contributor_sees(to);

   // The main step.
   let (main_title, main_html) = match s.state {
      Stage::Received if can(Stage::InReview) => (
         "Next step",
         format!(
            "{}\n<p class=\"act-note\">Moves it to <b>In review</b>. The contributor sees <b>“{}”</b>. No email is sent.</p>",
            button_form(
               csrf,
               &move_url,
               "btn btn--primary btn--block",
               "Start review",
               "to",
               "in_review"
            ),
            seen_label(Stage::InReview)
         ),
      ),
      Stage::InReview if can(Stage::Accepted) => (
         "Decide",
         format!(
            "{}\n<p class=\"act-note\">Moves it to <b>Accepted</b>: you will add it to the timeline. The contributor sees <b>“{}”</b>. No email is sent.</p>",
            button_form(
               csrf,
               &move_url,
               "btn btn--primary btn--block",
               "Accept",
               "to",
               "accepted"
            ),
            seen_label(Stage::Accepted)
         ),
      ),
      Stage::Accepted if can(Stage::Published) => {
         let name = credit
            .filter(|c| c.credited)
            .and_then(|c| c.name.clone())
            .filter(|n| !n.is_empty());
         let mail = if s.email.is_some() {
            " and gets an email"
         } else {
            ""
         };
         let shown = name
            .map(|n| format!(" The name <b>{}</b> is shown on the entries.", escape(&n)))
            .unwrap_or_default();
         (
            "Next step",
            format!(
               "<form method=\"post\" action=\"{}/publish\">{}\n<div class=\"field\">\n<label for=\"entries\">Entry ids on the timeline</label>\n\
                <input type=\"text\" id=\"entries\" name=\"entries\" required autocapitalize=\"none\" autocomplete=\"off\" spellcheck=\"false\" aria-describedby=\"entries-hint\">\n\
                <p class=\"hint\" id=\"entries-hint\">The ids this research became, separated by commas or spaces. Example: <span class=\"mono\">jehoahaz, fall-of-jerusalem</span></p>\n</div>\n\
                <button type=\"submit\" class=\"btn btn--primary btn--block\">Mark published</button>\n</form>\n\
                <p class=\"act-note\">Do this after the site is deployed. The contributor sees <b>“Published”</b> with links to these entries{mail}.{shown}</p>",
               escape(&base),
               csrf_field(csrf)
            ),
         )
      }
      Stage::Spam if can(Stage::InReview) => (
         "If it is real research",
         format!(
            "{}\n<p class=\"act-note\">Moves it to <b>In review</b>. The contributor sees <b>“{}”</b>. No email is sent.</p>",
            button_form(
               csrf,
               &move_url,
               "btn btn--primary btn--block",
               "Not spam",
               "to",
               "in_review"
            ),
            seen_label(Stage::InReview)
         ),
      ),
      Stage::NeedsInfo => (
         "Next step",
         "<p class=\"act-none\">Waiting for the contributor. There is no main step now.</p>"
            .to_owned(),
      ),
      _ => (
         "Next step",
         "<p class=\"act-none\">This submission is closed. There is no step to take.</p>"
            .to_owned(),
      ),
   };

   // The other actions, in the design's order.
   let mut others = String::new();
   if matches!(s.state, Stage::InReview | Stage::NeedsInfo) {
      let again = s.state == Stage::NeedsInfo;
      let (title, small, button) = if again {
         (
            "Ask another question",
            "Add to what you asked",
            "Send another question",
         )
      } else {
         (
            "Ask a question",
            "Something is missing or unclear",
            "Send question",
         )
      };
      let first = if again {
         "The 60 days to answer start again. The contributor sees your question on their receipt page"
      } else {
         "Moves it to <b>Waiting for answer</b>. The contributor sees your question on their receipt page"
      };
      let mail = if s.email.is_some() {
         " and gets a short email that says a question is waiting (the email does not contain your text)."
      } else {
         ". They left no email, so they see it only when they open their link."
      };
      let body = format!(
         "<form method=\"post\" action=\"{}/question\">{}\n<div class=\"field\">\n<label for=\"q-text\">Your question</label>\n\
          <textarea id=\"q-text\" name=\"text\" rows=\"5\" maxlength=\"{QUESTION_MAX}\" required aria-describedby=\"q-hint\"></textarea>\n\
          <p class=\"hint\" id=\"q-hint\">Write in {lang}, the contributor’s language.</p>\n</div>\n\
          <button type=\"submit\" class=\"btn btn--block\">{button}</button>\n</form>\n<p class=\"act-note\">{first}{mail}</p>",
         escape(&base),
         csrf_field(csrf)
      );
      others.push_str(&more(Some("ask"), again, title, small, &body));
   }
   if s.state == Stage::NeedsInfo && can(Stage::InReview) {
      others.push_str(&more(
         None,
         false,
         "Stop waiting",
         "Take it back to In review",
         &format!(
            "{}\n<p class=\"act-note\">Use it when you can decide without the answer. The contributor sees <b>“{}”</b>; your question stays on their page, but they can no longer answer it. No email is sent.</p>",
            button_form(csrf, &move_url, "btn btn--block", "Back to In review", "to", "in_review"),
            seen_label(Stage::InReview)
         ),
      ));
   }
   if can(Stage::Rejected) {
      let body = format!(
         "<form method=\"post\" action=\"{}\">{}\n<div class=\"field\">\n<label for=\"reason\">Reason (optional)</label>\n\
          <input type=\"text\" id=\"reason\" name=\"reason\" maxlength=\"{REASON_MAX}\" aria-describedby=\"reason-hint\">\n\
          <p class=\"hint\" id=\"reason-hint\">The contributor reads this text on their receipt page. Write in {lang}.</p>\n</div>\n\
          <label class=\"check\"><input type=\"checkbox\" name=\"understood\" value=\"1\" required> <span>I understand that a rejection cannot be undone.</span></label>\n\
          <button type=\"submit\" class=\"btn btn--block btn--needs-check\" name=\"to\" value=\"rejected\">Reject submission</button>\n</form>\n\
          <p class=\"act-note\">Closes it for good. The contributor sees <b>“{}”</b>, with your reason if you type one, for 30 days. No email is sent.</p>",
         escape(&move_url),
         csrf_field(csrf),
         seen_label(Stage::Rejected)
      );
      others.push_str(&more(None, false, "Reject", "Not usable. Final", &body));
   }
   if can(Stage::Spam) {
      others.push_str(&more(
         None,
         false,
         "Mark as spam",
         "Hide it without telling the sender",
         &format!(
            "{}\n<p class=\"act-note\">Moves it to <b>Spam</b>. The contributor is not told: their page goes back to <b>“{}”</b>. You can undo this with Not spam for 7 days; after that the text, the credit and their link are deleted automatically. No email is sent.</p>",
            button_form(csrf, &move_url, "btn btn--block", "Mark as spam", "to", "spam"),
            seen_label(Stage::Spam)
         ),
      ));
   }
   if s.state == Stage::Accepted && can(Stage::InReview) {
      others.push_str(&more(
         None,
         false,
         "Back to In review",
         "You found a problem",
         &format!(
            "{}\n<p class=\"act-note\">The contributor sees <b>“{}”</b> again. No email is sent.</p>",
            button_form(csrf, &move_url, "btn btn--block", "Back to In review", "to", "in_review"),
            seen_label(Stage::InReview)
         ),
      ));
   }
   if s.receipt_hash.is_some() {
      let body = format!(
         "<form method=\"post\" action=\"{}/receipt-link\">{}\n\
          <label class=\"check\"><input type=\"checkbox\" name=\"understood\" value=\"1\" required> <span>I understand that the old link stops working at once.</span></label>\n\
          <button type=\"submit\" class=\"btn btn--block btn--needs-check\" name=\"confirm\" value=\"1\">Make a new link</button>\n</form>\n\
          <p class=\"act-note\">The next page shows the new link once. No email is sent now; you pass it on yourself, through the privacy contact. Later emails to the contributor (a question, the publication) carry the new link.</p>",
         escape(&base),
         csrf_field(csrf)
      );
      others.push_str(&more(
         None,
         false,
         "New receipt link",
         "For a contributor who lost their link",
         &body,
      ));
   }
   let others = if others.is_empty() {
      String::new()
   } else {
      format!(
         "<section class=\"act\" aria-labelledby=\"act-other-h\">\n<h3 class=\"act-title\" id=\"act-other-h\">Other actions</h3>\n{others}</section>\n"
      )
   };

   format!(
      "<aside class=\"actions\" id=\"actions\" aria-labelledby=\"actions-h\">\n<h2 id=\"actions-h\">Actions</h2>\n\
       <section class=\"act\" aria-labelledby=\"act-main-h\">\n<h3 class=\"act-title\" id=\"act-main-h\">{main_title}</h3>\n{main_html}\n</section>\n{others}\
       <section class=\"danger-zone\" aria-labelledby=\"danger-h\">\n<h3 class=\"act-title\" id=\"danger-h\">Danger zone</h3>\n\
       <a class=\"btn btn--danger btn--block\" href=\"{}/erase\">Delete personal data…</a>\n\
       <p class=\"act-note\">Erases the text, the email and the credit name for good. You are asked to confirm on the next page.</p>\n</section>\n</aside>\n",
      escape(&base)
   )
}
