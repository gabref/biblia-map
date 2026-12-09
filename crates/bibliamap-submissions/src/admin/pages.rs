//! The review pages: the queue, one submission with its stage buttons, questions, publishing, the
//! owner's receipt-link reissue, and the credits page. Every value goes through `html::escape`.

use axum::Form;
use axum::extract::{Path, Query, State};
use axum::http::{HeaderMap, StatusCode};
use axum::response::Response;
use chrono::DateTime;
use rusqlite::{Connection, OptionalExtension, TransactionBehavior, params, params_from_iter};
use serde::Deserialize;

use super::detail;
use super::html::{self, Section, csrf_field, escape, forbidden, see_other, server_error};
use super::labels::{day_tag, kind_label, state_label, tab_label};
use super::session::{AdminSession, check_post};
use crate::http::AppState;
use crate::mail::notices;
use crate::model::{Actor, State as Stage};
use crate::store::{self, Credit, StoreError, Submission};
use crate::trust::Trust;
use crate::validate::{check_name, clean_text};

/// States shown when no `?state=` is given: the ones that wait for the owner.
const OPEN_STATES: [Stage; 4] = [
   Stage::Received,
   Stage::InReview,
   Stage::NeedsInfo,
   Stage::Accepted,
];
const ALL_STATES: [Stage; 8] = [
   Stage::Received,
   Stage::InReview,
   Stage::NeedsInfo,
   Stage::Accepted,
   Stage::Published,
   Stage::Rejected,
   Stage::Withdrawn,
   Stage::Spam,
];
const REASON_MAX: usize = 600;
const QUESTION_MAX: usize = 10_000;
const ENTRIES_MAX: usize = 50;

/// Fixed texts a redirect can ask the next page to show (`?flash=<code>`); never user input.
fn flash_text(code: &str) -> Option<&'static str> {
   Some(match code {
      "done" => "Done. The change is saved.",
      "not_allowed" => "That is not possible from this state. Nothing was changed.",
      "bad_text" => "Not sent: the question is empty, too long or has control characters.",
      "bad_reason" => {
         "Not rejected: the reason is too long (600 characters at most) or has control characters."
      }
      "bad_entries" => {
         "Not published: type 1 to 50 entry ids, each lowercase letters and digits with single hyphens, separated by commas or spaces."
      }
      "bad_name" => "Not saved: that name cannot be shown as a credit.",
      "changed" => {
         "Nothing was changed: the contributor proposed a different name while you were looking. Check it and try again."
      }
      "confirm" => "Nothing was changed: tick the \"I understand\" box first.",
      _ => return None,
   })
}

/// `done` is the only success: a status banner; every other code is an alert.
pub(super) fn flash_html(code: Option<&str>) -> String {
   let Some((code, text)) = code.and_then(|c| flash_text(c).map(|t| (c, t))) else {
      return String::new();
   };
   let (class, role) = if code == "done" {
      ("banner--ok", "status")
   } else {
      ("banner--error", "alert")
   };
   format!(
      "<p class=\"banner {class}\" role=\"{role}\">{}</p>\n",
      escape(text)
   )
}

fn date(ts: i64) -> String {
   DateTime::from_timestamp(ts, 0)
      .map(|t| t.format("%Y-%m-%d").to_string())
      .unwrap_or_default()
}

fn db_failed(err: StoreError) -> Response {
   tracing::error!("admin: database error: {err}");
   server_error()
}

fn not_found() -> Response {
   html::message(
      StatusCode::NOT_FOUND,
      "Not found",
      "There is nothing at this address.",
   )
}

fn nav(session: &AdminSession, current: Section) -> String {
   html::admin_bar(&session.csrf, &session.email, current)
}

// ---------------------------------------------------------------------------------------------
// The queue

#[derive(Deserialize, Default)]
#[serde(default)]
pub struct ListQuery {
   state: Option<String>,
   flash: Option<String>,
}

struct ListRow {
   id: i64,
   reference: String,
   created_at: i64,
   kind: String,
   title: Option<String>,
   state: String,
   mail_failed: bool,
}

/// `GET /api/admin/?state=<state>`
pub async fn list(
   State(state): State<AppState>,
   session: AdminSession,
   Query(query): Query<ListQuery>,
) -> Response {
   let wanted: Option<Stage> = query.state.as_deref().and_then(|s| s.parse().ok());
   let shown: Vec<Stage> = wanted.map_or_else(|| OPEN_STATES.to_vec(), |s| vec![s]);
   let names: Vec<String> = shown.iter().map(|s| s.as_str().to_owned()).collect();
   let loaded = state
      .db
      .call(move |conn| -> Result<_, StoreError> {
         let marks = vec!["?"; names.len()].join(",");
         let mut st = conn.prepare(&format!(
            "SELECT s.id, s.reference, s.created_at, s.kind, s.title, s.state,
                EXISTS (SELECT 1 FROM email_outbox o WHERE o.submission_id = s.id
                   AND o.failed_at IS NOT NULL AND COALESCE(o.last_error, '') <> 'no address')
             FROM submission s WHERE s.state IN ({marks}) ORDER BY s.created_at DESC, s.id DESC"
         ))?;
         let rows = st
            .query_map(params_from_iter(names.iter()), |r| {
               Ok(ListRow {
                  id: r.get(0)?,
                  reference: r.get(1)?,
                  created_at: r.get(2)?,
                  kind: r.get(3)?,
                  title: r.get(4)?,
                  state: r.get(5)?,
                  mail_failed: r.get(6)?,
               })
            })?
            .collect::<Result<Vec<_>, _>>()?;
         let mut counts = conn.prepare("SELECT state, count(*) FROM submission GROUP BY state")?;
         let counts = counts
            .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?)))?
            .collect::<Result<Vec<_>, _>>()?;
         Ok((rows, counts))
      })
      .await;
   let (rows, counts) = match loaded {
      Ok(v) => v,
      Err(err) => return db_failed(err),
   };
   let count_of = |s: Stage| {
      counts
         .iter()
         .find(|(name, _)| name == s.as_str())
         .map_or(0, |(_, n)| *n)
   };
   let tab = |label: String, href: &str, n: i64, here: bool| {
      let current = if here { " aria-current=\"page\"" } else { "" };
      let zero = if n == 0 { " state-tab-n--zero" } else { "" };
      format!(
         "<li><a class=\"state-tab\" href=\"{href}\"{current}><span class=\"state-tab-n{zero}\">{n}</span> <span class=\"state-tab-l\">{label}</span></a></li>\n"
      )
   };
   let mut tabs = String::from(
      "<nav class=\"states\" aria-label=\"Filter by state\">\n<ul class=\"states-row\">\n",
   );
   tabs.push_str(&tab(
      "All open".to_owned(),
      "/api/admin/",
      OPEN_STATES.iter().map(|s| count_of(*s)).sum(),
      wanted.is_none(),
   ));
   for (i, s) in ALL_STATES.into_iter().enumerate() {
      if i == OPEN_STATES.len() {
         tabs.push_str("</ul>\n<ul class=\"states-row states-row--closed\">\n");
      }
      tabs.push_str(&tab(
         tab_label(s).to_owned(),
         &format!("/api/admin/?state={}", s.as_str()),
         count_of(s),
         wanted == Some(s),
      ));
   }
   tabs.push_str("</ul>\n</nav>\n");
   let (heading, line, empty_title, empty_text) = list_texts(wanted);
   let mut cards = String::new();
   for row in &rows {
      cards.push_str(&list_card(row));
   }
   let cards = if rows.is_empty() {
      let all = if wanted.is_some() {
         "<p><a href=\"/api/admin/\">See all open submissions</a></p>\n"
      } else {
         ""
      };
      format!(
         "<div class=\"empty\">\n<p class=\"empty-title\">{empty_title}</p>\n<p>{empty_text}</p>\n{all}</div>\n"
      )
   } else {
      format!("<ul class=\"subs\">\n{cards}</ul>\n")
   };
   let body = format!(
      "{}\n<main id=\"main\" class=\"page page--list\">\n<header class=\"page-head\">\n<h1>Submissions</h1>\n</header>\n{}{tabs}\
       <div class=\"list-head\">\n<h2>{heading}</h2>\n<p>{line}</p>\n</div>\n{cards}</main>",
      nav(&session, Section::Submissions),
      flash_html(query.flash.as_deref())
   );
   html::page("Submissions", &body)
}

/// Heading, line under it, empty title and empty text of a tab (`None` is "All open").
fn list_texts(tab: Option<Stage>) -> (&'static str, &'static str, &'static str, &'static str) {
   const NEW_MAIL: &str = "New submissions appear here. You also get an email for each one.";
   match tab {
      None => (
         "All open",
         "Everything that is not closed yet, newest first.",
         "Nothing is waiting",
         NEW_MAIL,
      ),
      Some(Stage::Received) => (
         "New",
         "Nobody has looked at these yet.",
         "No new submissions",
         NEW_MAIL,
      ),
      Some(Stage::InReview) => (
         "In review",
         "You are working on these: accept, ask a question or reject.",
         "Nothing in review",
         "Open a new submission and press Start review to bring it here.",
      ),
      Some(Stage::NeedsInfo) => (
         "Waiting for answer",
         "You asked a question. Nothing to do until the contributor answers.",
         "No questions waiting",
         "A submission comes here when you ask its contributor a question.",
      ),
      Some(Stage::Accepted) => (
         "Accepted",
         "Accepted, not on the timeline yet.",
         "Nothing to publish",
         "Accepted submissions wait here until you add them to the timeline.",
      ),
      Some(Stage::Published) => (
         "Published",
         "On the timeline. Finished.",
         "Nothing published yet",
         "Submissions you mark as published are listed here.",
      ),
      Some(Stage::Rejected) => (
         "Rejected",
         "Not used. Closed for good.",
         "Nothing rejected",
         "Rejected submissions are listed here.",
      ),
      Some(Stage::Withdrawn) => (
         "Withdrawn",
         "Withdrawn by the contributor, or personal data deleted by you.",
         "Nothing withdrawn",
         "A submission comes here when its contributor withdraws it, or when you delete its personal data.",
      ),
      Some(Stage::Spam) => (
         "Spam",
         "Stopped by the spam check or marked by you. The sender is never told.",
         "No spam",
         "Submissions that the spam check stops are listed here. The sender is never told.",
      ),
   }
}

/// What the owner does next, for the four open states.
fn next_step(state: Stage) -> Option<&'static str> {
   Some(match state {
      Stage::Received => "<b>Next:</b> read it and start the review",
      Stage::InReview => "<b>Next:</b> accept, ask a question or reject",
      Stage::NeedsInfo => "Waiting for the contributor’s answer",
      Stage::Accepted => "<b>Next:</b> add it to the timeline, then mark it published",
      _ => return None,
   })
}

fn list_card(row: &ListRow) -> String {
   let state: Option<Stage> = row.state.parse().ok();
   let title = match row.title.as_deref() {
      Some(t) if !t.is_empty() => format!(
         "<a class=\"sub-title\" href=\"/api/admin/submissions/{}\">{}</a>",
         row.id,
         escape(t)
      ),
      _ => format!(
         "<a class=\"sub-title sub-title--erased\" href=\"/api/admin/submissions/{}\">Content erased</a>",
         row.id
      ),
   };
   let chip = state.map_or_else(
      || {
         format!(
            "<span class=\"chip chip--plain\">{}</span>",
            escape(&row.state)
         )
      },
      |s| {
         format!(
            "<span class=\"chip chip--{}\">{}</span>",
            s.as_str(),
            state_label(s)
         )
      },
   );
   let failed = if row.mail_failed {
      " <span class=\"chip chip--error\">Mail failed</span>"
   } else {
      ""
   };
   let kind = row
      .kind
      .parse()
      .map_or_else(|_| escape(&row.kind), |k| kind_label(k).to_owned());
   let next = state
      .and_then(next_step)
      .map(|t| format!("\n<p class=\"sub-next\">{t}</p>"))
      .unwrap_or_default();
   format!(
      "<li class=\"sub\">\n{title}\n<p class=\"sub-tags\">{chip}{failed}</p>\n{}\n\
       <p class=\"sub-meta\"><span class=\"ref\">{}</span> · {kind}</p>{next}\n</li>\n",
      day_tag(row.created_at, "sub-date"),
      escape(&row.reference)
   )
}

// ---------------------------------------------------------------------------------------------
// One submission

#[derive(Deserialize, Default)]
#[serde(default)]
pub struct FlashQuery {
   flash: Option<String>,
}

pub(super) struct Event {
   pub at: i64,
   pub actor: String,
   pub action: String,
   pub from: Option<String>,
   pub to: Option<String>,
}

pub(super) struct Detail {
   pub sub: Submission,
   pub credit: Option<Credit>,
   pub questions: Vec<store::Question>,
   pub events: Vec<Event>,
   /// The trusted list now: decides which links are clickable.
   pub trust: Trust,
}

fn load_detail(conn: &Connection, id: i64, base_url: &str) -> Result<Option<Detail>, StoreError> {
   let Some(sub) = store::load(conn, id)? else {
      return Ok(None);
   };
   let credit = store::credit_for(conn, id)?;
   let questions = store::questions(conn, id)?;
   let mut st = conn.prepare(
      "SELECT at, actor, action, from_state, to_state FROM event WHERE submission_id = ?1 ORDER BY at, id",
   )?;
   let events = st
      .query_map([id], |r| {
         Ok(Event {
            at: r.get(0)?,
            actor: r.get(1)?,
            action: r.get(2)?,
            from: r.get(3)?,
            to: r.get(4)?,
         })
      })?
      .collect::<Result<Vec<_>, _>>()?;
   Ok(Some(Detail {
      sub,
      credit,
      questions,
      events,
      trust: Trust::load(conn, base_url)?,
   }))
}

/// `GET /api/admin/submissions/{id}`
pub async fn detail(
   State(state): State<AppState>,
   session: AdminSession,
   Path(id): Path<i64>,
   Query(query): Query<FlashQuery>,
) -> Response {
   let base = state.cfg.public_base_url.clone();
   match state
      .db
      .call(move |conn| load_detail(conn, id, &base))
      .await
   {
      Ok(Some(d)) => {
         let body = format!(
            "{}\n{}",
            nav(&session, Section::Submissions),
            detail::render(&d, &session.csrf, query.flash.as_deref())
         );
         html::page(&d.sub.reference, &body)
      }
      Ok(None) => not_found(),
      Err(err) => db_failed(err),
   }
}

/// The text the owner pastes into the timeline-ingest skill. It carries the credit id, never a name.
pub fn ingest_notes(s: &Submission, credit: Option<&Credit>) -> String {
   let mut out = format!(
      "Research submission {} ({}), received {}\n",
      s.reference,
      s.kind.as_str(),
      date(s.created_at)
   );
   out.push_str(&format!(
      "Title: {}\n",
      s.title.as_deref().unwrap_or_default()
   ));
   match s.existing_entry.as_deref() {
      Some(url) if !url.is_empty() => out.push_str(&format!("Existing entry: {url}\n")),
      _ => out.push_str("Existing entry: none\n"),
   }
   out.push_str(&format!(
      "Claim: {}\n",
      s.claim.as_deref().unwrap_or_default()
   ));
   out.push_str("Sources:\n");
   for src in &s.sources {
      match src.link.as_deref() {
         Some(link) => out.push_str(&format!(
            "- [{}] {} — {link}\n",
            src.basis.as_str(),
            src.citation
         )),
         None => out.push_str(&format!("- [{}] {}\n", src.basis.as_str(), src.citation)),
      }
   }
   if let Some(body) = s.body.as_deref().filter(|b| !b.is_empty()) {
      out.push_str(&format!("Reasoning:\n{body}\n"));
   }
   match credit.filter(|c| c.credited) {
      Some(c) => out.push_str(&format!("Credit: contributedBy = [\"{}\"]\n", c.id)),
      None => out.push_str("Credit: none\n"),
   }
   out.push_str("Add every entry with review = \"pending\".\n");
   out
}

// ---------------------------------------------------------------------------------------------
// Changes to one submission

#[derive(Deserialize, Default)]
#[serde(default)]
pub struct MoveForm {
   csrf: String,
   to: String,
   reason: String,
   understood: String,
}

#[derive(Deserialize, Default)]
#[serde(default)]
pub struct QuestionForm {
   csrf: String,
   text: String,
}

#[derive(Deserialize, Default)]
#[serde(default)]
pub struct PublishForm {
   csrf: String,
   entries: String,
}

#[derive(Deserialize, Default)]
#[serde(default)]
pub struct PlainForm {
   csrf: String,
   understood: String,
}

/// The "I understand" box of a form that cannot be undone, ticked: the browser enforces `required`,
/// this is the server's own check.
fn understood(value: &str) -> bool {
   value == "1"
}

/// What a change did: `None` is success.
type Flash = Option<&'static str>;

fn back(id: i64, flash: Flash) -> Response {
   see_other(&format!(
      "/api/admin/submissions/{id}?flash={}",
      flash.unwrap_or("done")
   ))
}

fn post_ok(state: &AppState, headers: &HeaderMap, session: &AdminSession, csrf: &str) -> bool {
   check_post(headers, &state.cfg, Some(csrf), Some(session)).is_ok()
}

fn tx(conn: &mut Connection) -> rusqlite::Result<rusqlite::Transaction<'_>> {
   conn.transaction_with_behavior(TransactionBehavior::Immediate)
}

/// `POST /api/admin/submissions/{id}/move`. `needs_info` and `published` only come through the
/// question and publish forms (spec §5.2, §5.5).
pub async fn move_to(
   State(state): State<AppState>,
   session: AdminSession,
   Path(id): Path<i64>,
   headers: HeaderMap,
   Form(form): Form<MoveForm>,
) -> Response {
   if !post_ok(&state, &headers, &session, &form.csrf) {
      return forbidden();
   }
   let Ok(to) = form.to.parse::<Stage>() else {
      return back(id, Some("not_allowed"));
   };
   if matches!(to, Stage::NeedsInfo | Stage::Published) {
      return back(id, Some("not_allowed"));
   }
   if to == Stage::Rejected && !understood(&form.understood) {
      return back(id, Some("confirm"));
   }
   let reason = if to == Stage::Rejected {
      match clean_text(&form.reason, REASON_MAX, true) {
         Ok(r) => r,
         Err(_) => return back(id, Some("bad_reason")),
      }
   } else {
      String::new()
   };
   let now = state.clock.now();
   let done = state
      .db
      .call(move |conn| -> Result<Flash, StoreError> {
         let tx = tx(conn)?;
         match store::move_state_in(&tx, id, to, Actor::Owner, now) {
            Ok(_) => {}
            Err(StoreError::BadMove { .. }) => return Ok(Some("not_allowed")),
            Err(e) => return Err(e),
         }
         if to == Stage::Rejected && !reason.is_empty() {
            tx.execute(
               "UPDATE submission SET reject_reason = ?2 WHERE id = ?1",
               params![id, reason],
            )?;
         }
         tx.commit()?;
         Ok(None)
      })
      .await;
   finish(done, id)
}

fn finish(done: Result<Flash, StoreError>, id: i64) -> Response {
   match done {
      Ok(flash) => back(id, flash),
      Err(StoreError::NotFound) => not_found(),
      Err(err) => db_failed(err),
   }
}

/// The contributor's address, if the submission still has one.
fn has_email(conn: &Connection, id: i64) -> rusqlite::Result<bool> {
   Ok(conn
      .query_row("SELECT email FROM submission WHERE id = ?1", [id], |r| {
         r.get::<_, Option<String>>(0)
      })
      .optional()?
      .flatten()
      .is_some())
}

/// `POST /api/admin/submissions/{id}/question`: the question, the move to `needs_info` and the
/// mail are one transaction. A second question while already `needs_info` restarts the clock.
pub async fn question(
   State(state): State<AppState>,
   session: AdminSession,
   Path(id): Path<i64>,
   headers: HeaderMap,
   Form(form): Form<QuestionForm>,
) -> Response {
   if !post_ok(&state, &headers, &session, &form.csrf) {
      return forbidden();
   }
   let text = match clean_text(&form.text, QUESTION_MAX, true) {
      Ok(t) if !t.is_empty() => t,
      _ => return back(id, Some("bad_text")),
   };
   let now = state.clock.now();
   let done = state
      .db
      .call(move |conn| -> Result<Flash, StoreError> {
         let tx = tx(conn)?;
         let Some(sub) = store::load(&tx, id)? else {
            return Err(StoreError::NotFound);
         };
         if !matches!(sub.state, Stage::InReview | Stage::NeedsInfo) {
            return Ok(Some("not_allowed"));
         }
         store::add_question_in(&tx, id, Actor::Owner, &text, now)?;
         let event = if sub.state == Stage::InReview {
            store::move_state_in(&tx, id, Stage::NeedsInfo, Actor::Owner, now)?
         } else {
            store::log_event(&tx, id, Actor::Owner, "question", now)?
         };
         if has_email(&tx, id)? {
            notices::question(&tx, &sub, &text, &format!("event-{event}"), now)?;
         }
         tx.commit()?;
         Ok(None)
      })
      .await;
   if matches!(done, Ok(None)) {
      state.wake_outbox();
   }
   finish(done, id)
}

/// Entry ids: split on commas and whitespace, each `^[a-z0-9]+(-[a-z0-9]+)*$`, 1 to 50, no repeats.
fn parse_entries(raw: &str) -> Option<Vec<String>> {
   let mut out: Vec<String> = Vec::new();
   for id in raw
      .split(|c: char| c == ',' || c.is_whitespace())
      .filter(|s| !s.is_empty())
   {
      let valid = id.split('-').all(|part| {
         !part.is_empty()
            && part
               .bytes()
               .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit())
      });
      if !valid {
         return None;
      }
      if !out.iter().any(|seen| seen == id) {
         out.push(id.to_owned());
      }
   }
   (1..=ENTRIES_MAX).contains(&out.len()).then_some(out)
}

/// `POST /api/admin/submissions/{id}/publish`
pub async fn publish(
   State(state): State<AppState>,
   session: AdminSession,
   Path(id): Path<i64>,
   headers: HeaderMap,
   Form(form): Form<PublishForm>,
) -> Response {
   if !post_ok(&state, &headers, &session, &form.csrf) {
      return forbidden();
   }
   let Some(entries) = parse_entries(&form.entries) else {
      return back(id, Some("bad_entries"));
   };
   let Ok(json) = serde_json::to_string(&entries) else {
      return server_error();
   };
   let now = state.clock.now();
   let done = state
      .db
      .call(move |conn| -> Result<Flash, StoreError> {
         let tx = tx(conn)?;
         let Some(sub) = store::load(&tx, id)? else {
            return Err(StoreError::NotFound);
         };
         let event = match store::move_state_in(&tx, id, Stage::Published, Actor::Owner, now) {
            Ok(event) => event,
            Err(StoreError::BadMove { .. }) => return Ok(Some("not_allowed")),
            Err(e) => return Err(e),
         };
         tx.execute(
            "UPDATE submission SET published_entries = ?2 WHERE id = ?1",
            params![id, json],
         )?;
         if has_email(&tx, id)? {
            notices::published(&tx, &sub, &format!("event-{event}"), now)?;
         }
         tx.commit()?;
         Ok(None)
      })
      .await;
   if matches!(done, Ok(None)) {
      state.wake_outbox();
   }
   finish(done, id)
}

/// `POST /api/admin/submissions/{id}/erase`: "Delete personal data", from any state.
pub async fn erase(
   State(state): State<AppState>,
   session: AdminSession,
   Path(id): Path<i64>,
   headers: HeaderMap,
   Form(form): Form<PlainForm>,
) -> Response {
   if !post_ok(&state, &headers, &session, &form.csrf) {
      return forbidden();
   }
   if !understood(&form.understood) {
      return back(id, Some("confirm"));
   }
   let now = state.clock.now();
   let done = state
      .db
      .call(move |conn| -> Result<Flash, StoreError> {
         store::withdraw(conn, id, Actor::Owner, now)?;
         Ok(None)
      })
      .await;
   finish(done, id)
}

/// `GET /api/admin/submissions/{id}/erase`: what "Delete personal data" does, and the form that does it.
pub async fn erase_page(
   State(state): State<AppState>,
   session: AdminSession,
   Path(id): Path<i64>,
) -> Response {
   let sub = match state.db.call(move |conn| store::load(conn, id)).await {
      Ok(Some(sub)) => sub,
      Ok(None) => return not_found(),
      Err(err) => return db_failed(err),
   };
   let title = match sub.title.as_deref() {
      Some(t) if !t.is_empty() => escape(t),
      _ => "Content erased".to_owned(),
   };
   let outcome = if sub.state == Stage::Spam {
      "The submission stays in <b>Spam</b>. Only its reference, dates and history remain."
   } else {
      "The submission moves to <b>Withdrawn</b>. Only its reference, dates and history remain."
   };
   let back = format!("/api/admin/submissions/{id}");
   let body = format!(
      "{}\n<main id=\"main\" class=\"page page--narrow\">\n\
       <p class=\"crumb\"><a href=\"{back}\">← Back to the submission (nothing is deleted)</a></p>\n\
       <section class=\"confirm\" aria-labelledby=\"confirm-h\">\n<h1 id=\"confirm-h\">Delete personal data?</h1>\n\
       <p class=\"confirm-target\"><span class=\"ref\">{}</span> <b>{title}</b></p>\n\
       <h2>What happens</h2>\n<ul class=\"plain-list\">\n\
       <li>The title, claim, sources, reasoning, questions and answers are erased.</li>\n\
       <li>The email address and the credit name are deleted.</li>\n\
       <li>The contributor’s receipt link stops working. They are not told.</li>\n\
       <li>{outcome}</li>\n\
       <li>Entries already on the timeline stay there, without the name.</li>\n</ul>\n\
       <p class=\"confirm-final\">This cannot be undone.</p>\n\
       <form method=\"post\" action=\"{back}/erase\">{}\n\
       <label class=\"check\"><input type=\"checkbox\" name=\"understood\" value=\"1\" required> <span>I understand that this is permanent.</span></label>\n\
       <div class=\"btn-row\">\n<button type=\"submit\" class=\"btn btn--danger-solid btn--needs-check\" name=\"confirm\" value=\"1\">Delete personal data</button>\n\
       <a class=\"btn\" href=\"{back}\">Cancel</a>\n</div>\n</form>\n</section>\n</main>",
      nav(&session, Section::Submissions),
      escape(&sub.reference),
      csrf_field(&session.csrf)
   );
   html::page("Delete personal data", &body)
}

/// The `<main>` of the page that shows a new receipt link, once.
fn receipt_link_main(id: i64, url: &str) -> String {
   format!(
      "<main id=\"main\" class=\"page page--narrow\">\n\
       <p class=\"crumb\"><a href=\"/api/admin/submissions/{id}\">← Back to the submission</a></p>\n\
       <h1>New receipt link</h1>\n\
       <p class=\"banner banner--ok\" role=\"status\">The new link is ready. The old link no longer works.</p>\n\
       <p class=\"banner banner--warn\" role=\"alert\">This page shows the link only once. Copy it before you leave.</p>\n\
       <section class=\"panel\" aria-labelledby=\"link-h\">\n<div class=\"field\">\n\
       <label for=\"link\" id=\"link-h\">The contributor’s new link</label>\n\
       <textarea id=\"link\" class=\"copybox\" readonly rows=\"4\" aria-describedby=\"link-hint\">{}</textarea>\n\
       <p class=\"hint\" id=\"link-hint\">Press and hold inside the box (or click and press Ctrl+A), choose Select all, then Copy.</p>\n</div>\n\
       <h2>What to do now</h2>\n<ol class=\"steps\">\n<li>Copy the link.</li>\n\
       <li>Send it to the contributor yourself, by answering their message to the privacy contact. No email was sent by this page. If they gave an email address, later emails from you (a question, the publication) carry the new link.</li>\n\
       <li>If you leave without copying it, go back to the submission and make another new link.</li>\n</ol>\n\
       <p><a class=\"btn\" href=\"/api/admin/submissions/{id}\">Back to the submission</a></p>\n</section>\n</main>",
      escape(url)
   )
}

/// `POST /api/admin/submissions/{id}/receipt-link`: answers 200 with the new link, once.
pub async fn receipt_link(
   State(state): State<AppState>,
   session: AdminSession,
   Path(id): Path<i64>,
   headers: HeaderMap,
   Form(form): Form<PlainForm>,
) -> Response {
   if !post_ok(&state, &headers, &session, &form.csrf) {
      return forbidden();
   }
   if !understood(&form.understood) {
      return back(id, Some("confirm"));
   }
   let now = state.clock.now();
   let key = state.cfg.receipt_key();
   let done = state
      .db
      .call(move |conn| store::reissue_receipt(conn, &key, id, now))
      .await;
   match done {
      Ok(Some(token)) => {
         let url = format!("{}/research/status/{token}", state.cfg.public_base_url);
         let body = format!(
            "{}\n{}",
            nav(&session, Section::Submissions),
            receipt_link_main(id, &url)
         );
         html::page("New receipt link", &body)
      }
      Ok(None) => back(id, Some("not_allowed")),
      Err(StoreError::NotFound) => not_found(),
      Err(err) => db_failed(err),
   }
}

// ---------------------------------------------------------------------------------------------
// Credits

/// `GET /api/admin/credits`
pub async fn credits(
   State(state): State<AppState>,
   session: AdminSession,
   Query(query): Query<FlashQuery>,
) -> Response {
   type Row = (Credit, String, String);
   let loaded = state
      .db
      .call(|conn| -> Result<Vec<Row>, StoreError> {
         let mut st = conn.prepare(
            "SELECT c.id, c.submission_id, c.name, c.proposed_name, c.credited, s.reference, s.state
             FROM credit c JOIN submission s ON s.id = c.submission_id
             ORDER BY c.proposed_name IS NULL, c.rowid",
         )?;
         let rows = st
            .query_map([], |r| {
               Ok((
                  Credit {
                     id: r.get(0)?,
                     submission_id: r.get(1)?,
                     name: r.get(2)?,
                     proposed_name: r.get(3)?,
                     credited: r.get(4)?,
                  },
                  r.get(5)?,
                  r.get(6)?,
               ))
            })?
            .collect::<Result<Vec<_>, _>>()?;
         Ok(rows)
      })
      .await;
   let rows = match loaded {
      Ok(r) => r,
      Err(err) => return db_failed(err),
   };
   let csrf = &session.csrf;
   let (proposed, others): (Vec<_>, Vec<_>) =
      rows.iter().partition(|(c, _, _)| c.proposed_name.is_some());
   let group = |title: &str, group: &[&(Credit, String, String)]| {
      if group.is_empty() {
         return String::new();
      }
      let items: String = group
         .iter()
         .map(|(c, reference, st)| credit_item(c, reference, st, csrf))
         .collect();
      format!(
         "<h2 class=\"section-title\">{title} <span class=\"count\">{}</span></h2>\n<ul class=\"credits\">\n{items}</ul>\n",
         group.len()
      )
   };
   let mut lists = group("Names to approve", &proposed);
   lists.push_str(&group(
      if proposed.is_empty() {
         "Credits"
      } else {
         "All other credits"
      },
      &others,
   ));
   if rows.is_empty() {
      lists = "<div class=\"empty\">\n<p class=\"empty-title\">No credits yet</p>\n<p>A credit appears here when a contributor asks to be named.</p>\n</div>\n".to_owned();
   }
   let body = format!(
      "{}\n<main id=\"main\" class=\"page page--list\">\n<header class=\"page-head\">\n<h1>Credits</h1>\n</header>\n\
       <p class=\"lede\">The names shown as “Research by …” on timeline entries. A name appears only when its submission is published and the contributor asked to be named.</p>\n{}{lists}</main>",
      nav(&session, Section::Credits),
      flash_html(query.flash.as_deref())
   );
   html::page("Credits", &body)
}

/// One credit: who, where it stands, and the forms to approve, refuse, correct or remove it.
fn credit_item(c: &Credit, reference: &str, submission_state: &str, csrf: &str) -> String {
   let base = format!("/api/admin/credits/{}", escape(&c.id));
   let name = c.name.as_deref().filter(|n| !n.is_empty());
   let published = submission_state == Stage::Published.as_str();
   let seen = format!(
      "<input type=\"hidden\" name=\"seen\" value=\"{}\">",
      escape(c.proposed_name.as_deref().unwrap_or_default())
   );
   let closed = matches!(
      submission_state.parse::<Stage>(),
      Ok(Stage::Rejected | Stage::Withdrawn)
   );
   let (name_html, status) = match (c.credited, name) {
      (false, _) => (
         name.map_or_else(
            || "<span class=\"credit-name credit-name--none\">No name</span>".to_owned(),
            |n| format!("<span class=\"credit-name\">{}</span>", escape(n)),
         ),
         "<span class=\"chip chip--rejected\">Not credited</span>",
      ),
      (true, n) => (
         n.map_or_else(
            || "<span class=\"credit-name credit-name--none\">No name</span>".to_owned(),
            |n| format!("<span class=\"credit-name\">{}</span>", escape(n)),
         ),
         if closed {
            "<span class=\"chip chip--rejected\">Not shown: submission closed</span>"
         } else if n.is_some() && published {
            "<span class=\"chip chip--published\">Shown on the site</span>"
         } else {
            "<span class=\"chip chip--in_review\">Shown after publishing</span>"
         },
      ),
   };
   let state = submission_state
      .parse::<Stage>()
      .map_or_else(|_| escape(submission_state), |s| state_label(s).to_owned());
   let mut actions = String::new();
   if let Some(proposed) = c.proposed_name.as_deref() {
      let (replaces, stays) = match name {
         Some(n) => (
            format!("replaces “{}”", escape(n)),
            format!("“{}” stays", escape(n)),
         ),
         None => (
            "replaces the empty name".to_owned(),
            "no name is shown".to_owned(),
         ),
      };
      let when = if published {
         "on the site within 10 minutes"
      } else if closed {
         "in the record, but the submission is closed, so no name is ever shown"
      } else {
         "on the site once the submission is published"
      };
      actions.push_str(&format!(
         "<div class=\"proposal\">\n<p><span class=\"eyebrow\">Proposed new name</span><br><span class=\"proposal-name\">{0}</span></p>\n<div class=\"btn-row\">\n\
          <form method=\"post\" action=\"{base}/approve\">{csrf}{seen}<button type=\"submit\" class=\"btn btn--primary btn--block\" name=\"confirm\" value=\"1\">Approve</button></form>\n\
          <form method=\"post\" action=\"{base}/refuse\">{csrf}{seen}<button type=\"submit\" class=\"btn btn--block\" name=\"confirm\" value=\"1\">Refuse</button></form>\n</div>\n\
          <p class=\"act-note\"><b>Approve</b>: “{0}” {replaces} {when}. <b>Refuse</b>: the proposal is dropped and {stays}. The contributor sees the result on their receipt page; no email is sent.</p>\n</div>\n",
         escape(proposed),
         csrf = csrf_field(csrf)
      ));
   }
   let label = if name.is_some() {
      "Correct the name"
   } else {
      "Set a name"
   };
   actions.push_str(&format!(
      "<form class=\"inline-form\" method=\"post\" action=\"{base}/edit\">{}{seen}\n<div class=\"field\">\n\
       <label for=\"name-{id}\">{label}</label>\n\
       <input type=\"text\" id=\"name-{id}\" name=\"name\" maxlength=\"80\" value=\"{}\" autocomplete=\"off\">\n</div>\n\
       <button type=\"submit\" class=\"btn\">Save</button>\n</form>\n",
      csrf_field(csrf),
      escape(c.name.as_deref().unwrap_or_default()),
      id = escape(&c.id)
   ));
   if !c.credited {
      actions.push_str("<p class=\"act-note\">Not credited: a name saved here stays hidden. Only the contributor’s own consent credits it.</p>\n");
   }
   actions.push_str(&format!(
      "<details class=\"more more--danger\">\n<summary>Remove this credit<small>No name, not credited</small></summary>\n<div class=\"more-body\">\n\
       <form method=\"post\" action=\"{base}/clear\">{}\n\
       <label class=\"check\"><input type=\"checkbox\" name=\"understood\" value=\"1\" required> <span>I understand that the name is deleted and cannot be restored.</span></label>\n\
       <button type=\"submit\" class=\"btn btn--danger-solid btn--block btn--needs-check\" name=\"confirm\" value=\"1\">Remove the credit</button>\n</form>\n\
       <p class=\"act-note\">Deletes the name and any proposed name and stops the credit. The name leaves the site within 10 minutes. Only the contributor can ask for credit again, from their receipt page.</p>\n</div>\n</details>\n",
      csrf_field(csrf)
   ));
   let class = if c.proposed_name.is_some() {
      "credit credit--proposed"
   } else {
      "credit"
   };
   format!(
      "<li class=\"{class}\">\n<div class=\"credit-info\">\n<p class=\"credit-head\">{name_html} {status}</p>\n\
       <p class=\"credit-meta\"><a href=\"/api/admin/submissions/{}\">{}</a> · {state} · id <span class=\"mono\">{}</span></p>\n</div>\n\
       <div class=\"credit-actions\">\n{actions}</div>\n</li>\n",
      c.submission_id,
      escape(reference),
      escape(&c.id)
   )
}

#[derive(Deserialize, Default)]
#[serde(default)]
pub struct NameForm {
   csrf: String,
   name: String,
   seen: String,
}

/// A credit form that carries the proposed name the owner was looking at.
#[derive(Deserialize, Default)]
#[serde(default)]
pub struct SeenForm {
   csrf: String,
   seen: String,
}

enum CreditChange {
   Approve,
   Refuse,
   Edit(String),
   Clear,
}

impl CreditChange {
   /// The statement and its parameters, built together.
   fn statement(&self, cid: &str) -> (&'static str, Vec<String>) {
      let cid = cid.to_owned();
      match self {
         CreditChange::Approve => (
            "UPDATE credit SET name = proposed_name, proposed_name = NULL
             WHERE id = ?1 AND proposed_name IS NOT NULL",
            vec![cid],
         ),
         CreditChange::Refuse => (
            "UPDATE credit SET proposed_name = NULL WHERE id = ?1",
            vec![cid],
         ),
         CreditChange::Edit(name) => (
            "UPDATE credit SET name = ?2 WHERE id = ?1",
            vec![cid, name.clone()],
         ),
         CreditChange::Clear => (
            "UPDATE credit SET credited = 0, name = NULL, proposed_name = NULL WHERE id = ?1",
            vec![cid],
         ),
      }
   }
}

fn to_credits(flash: Flash) -> Response {
   see_other(&format!(
      "/api/admin/credits?flash={}",
      flash.unwrap_or("done")
   ))
}

/// `seen` is the proposed name the form showed (empty for none): if the row has another one by now,
/// nothing changes and the owner is asked to look again.
async fn change_credit(
   state: AppState,
   cid: String,
   change: CreditChange,
   seen: Option<String>,
) -> Response {
   let now = state.clock.now();
   let done = state
      .db
      .call(move |conn| -> Result<Flash, StoreError> {
         let tx = tx(conn)?;
         let row: Option<(i64, Option<String>)> = tx
            .query_row(
               "SELECT submission_id, proposed_name FROM credit WHERE id = ?1",
               [&cid],
               |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .optional()?;
         let Some((submission, proposed)) = row else {
            return Err(StoreError::NotFound);
         };
         if let Some(seen) = &seen
            && proposed.as_deref().unwrap_or_default() != seen
         {
            return Ok(Some("changed"));
         }
         let (sql, args) = change.statement(&cid);
         let changed = tx.execute(sql, params_from_iter(args.iter()))?;
         if changed == 0 {
            return Ok(Some("not_allowed"));
         }
         store::log_event(&tx, submission, Actor::Owner, "credit", now)?;
         tx.commit()?;
         Ok(None)
      })
      .await;
   match done {
      Ok(flash) => to_credits(flash),
      Err(StoreError::NotFound) => not_found(),
      Err(err) => db_failed(err),
   }
}

/// `POST /api/admin/credits/{cid}/approve`: the proposed name becomes the name.
pub async fn credit_approve(
   State(state): State<AppState>,
   session: AdminSession,
   Path(cid): Path<String>,
   headers: HeaderMap,
   Form(form): Form<SeenForm>,
) -> Response {
   if !post_ok(&state, &headers, &session, &form.csrf) {
      return forbidden();
   }
   change_credit(state, cid, CreditChange::Approve, Some(form.seen)).await
}

/// `POST /api/admin/credits/{cid}/refuse`: the proposed name is dropped.
pub async fn credit_refuse(
   State(state): State<AppState>,
   session: AdminSession,
   Path(cid): Path<String>,
   headers: HeaderMap,
   Form(form): Form<SeenForm>,
) -> Response {
   if !post_ok(&state, &headers, &session, &form.csrf) {
      return forbidden();
   }
   change_credit(state, cid, CreditChange::Refuse, Some(form.seen)).await
}

/// `POST /api/admin/credits/{cid}/edit`
pub async fn credit_edit(
   State(state): State<AppState>,
   session: AdminSession,
   Path(cid): Path<String>,
   headers: HeaderMap,
   Form(form): Form<NameForm>,
) -> Response {
   if !post_ok(&state, &headers, &session, &form.csrf) {
      return forbidden();
   }
   match check_name(&form.name) {
      Ok(name) => change_credit(state, cid, CreditChange::Edit(name), Some(form.seen)).await,
      Err(_) => to_credits(Some("bad_name")),
   }
}

/// `POST /api/admin/credits/{cid}/clear`: no name, not credited.
pub async fn credit_clear(
   State(state): State<AppState>,
   session: AdminSession,
   Path(cid): Path<String>,
   headers: HeaderMap,
   Form(form): Form<PlainForm>,
) -> Response {
   if !post_ok(&state, &headers, &session, &form.csrf) {
      return forbidden();
   }
   if !understood(&form.understood) {
      return to_credits(Some("confirm"));
   }
   change_credit(state, cid, CreditChange::Clear, None).await
}

// ---------------------------------------------------------------------------------------------
// Trusted sites

const SITES: &str = "/api/admin/trusted-sites";

/// The banner of the Trusted sites page: `(class, role, text)`.
fn site_flash(code: Option<&str>) -> String {
   let (class, role, text) = match code {
      Some("added") => (
         "banner--ok",
         "status",
         "Added. Links to that site and its subdomains are now clickable.",
      ),
      Some("removed") => (
         "banner--ok",
         "status",
         "Removed. Links to that site are shown as text again.",
      ),
      Some("already") => (
         "banner--warn",
         "status",
         "Nothing was added: that site is already trusted (built in, on your list, or under a site that is).",
      ),
      Some("bad_host") => (
         "banner--error",
         "alert",
         "Not added: type only the site’s address, e.g. biblearchaeology.org: letters a–z, digits, dots and hyphens, with at least one dot. For an address with accents, use it as the browser bar shows it (xn--…).",
      ),
      Some("shared_host") => (
         "banner--error",
         "alert",
         "Not added: that address is shared by many unrelated sites (a country domain such as co.uk, or a hosting service such as github.io or blogspot.com), so trusting it would trust all of them. Add the full address of the one site, e.g. name.github.io.",
      ),
      Some("ip_host") => (
         "banner--error",
         "alert",
         "Not added: that is a numeric address, not a site name. Add the site’s name, e.g. biblearchaeology.org.",
      ),
      Some("not_found") => (
         "banner--error",
         "alert",
         "Nothing was removed: that site is not on your list. Built-in sites cannot be removed.",
      ),
      _ => return String::new(),
   };
   format!(
      "<p class=\"banner {class}\" role=\"{role}\">{}</p>\n",
      escape(text)
   )
}

/// `GET /api/admin/trusted-sites`: the built-in list, the owner's sites, and a form to add one.
pub async fn trusted_sites(
   State(state): State<AppState>,
   session: AdminSession,
   Query(query): Query<FlashQuery>,
) -> Response {
   let base = state.cfg.public_base_url.clone();
   let loaded = state
      .db
      .call(move |conn| -> rusqlite::Result<_> {
         Ok((crate::trust::own_sites(conn)?, Trust::load(conn, &base)?))
      })
      .await;
   let (own, trust) = match loaded {
      Ok(v) => v,
      Err(err) => return db_failed(err.into()),
   };
   let csrf = csrf_field(&session.csrf);
   let own_html = if own.is_empty() {
      "<div class=\"empty\">\n<p class=\"empty-title\">No sites of your own</p>\n<p>Only the built-in sites below are trusted.</p>\n</div>\n".to_owned()
   } else {
      let items: String = own
         .iter()
         .map(|(host, at)| {
            let host = escape(host);
            format!(
               "<li class=\"site\">\n<p class=\"site-info\"><span class=\"site-host\">{host}</span> <span class=\"site-meta\">added {}</span></p>\n\
                <form method=\"post\" action=\"{SITES}/remove\">{csrf}<input type=\"hidden\" name=\"host\" value=\"{host}\"><button type=\"submit\" class=\"btn\">Remove<span class=\"visually-hidden\"> {host}</span></button></form>\n</li>\n",
               day_tag(*at, "")
            )
         })
         .collect();
      format!("<ul class=\"sites\">\n{items}</ul>\n")
   };
   let mut built: Vec<(String, &str)> = crate::trust::built_in()
      .iter()
      .map(|h| ((*h).to_owned(), "Built in"))
      .collect();
   if !trust.site_host().is_empty() {
      built.push((trust.site_host().to_owned(), "This site"));
   }
   let built_html: String = built
      .iter()
      .map(|(host, chip)| {
         format!(
            "<li class=\"site\">\n<p class=\"site-info\"><span class=\"site-host\">{}</span> <span class=\"chip chip--plain\">{chip}</span></p>\n</li>\n",
            escape(host)
         )
      })
      .collect();
   let body = format!(
      "{}\n<main id=\"main\" class=\"page page--list\">\n<header class=\"page-head\">\n<h1>Trusted sites</h1>\n</header>\n{}\
       <p class=\"lede\">Links to these sites, and to their subdomains, are clickable in the admin pages and in your emails. Links to any other site are shown as text to copy, with buttons to check them first. The list never changes the spam check.</p>\n\
       <section class=\"card\" aria-labelledby=\"add-h\">\n<h2 id=\"add-h\">Add a site</h2>\n\
       <form method=\"post\" action=\"{SITES}/add\">{csrf}\n<div class=\"field\">\n<label for=\"host\">Site address</label>\n\
       <input type=\"text\" id=\"host\" name=\"host\" maxlength=\"300\" required autocapitalize=\"none\" autocomplete=\"off\" spellcheck=\"false\" inputmode=\"url\" aria-describedby=\"host-hint\">\n\
       <p class=\"hint\" id=\"host-hint\">The address only, e.g. <span class=\"mono\">biblearchaeology.org</span>. Its subdomains count too: <span class=\"mono\">www.biblearchaeology.org</span> is then trusted as well. Trust only sites whose pages the site itself writes, not platforms where anyone can publish a page (Google Sites, GitHub, blogs).</p>\n</div>\n\
       <button type=\"submit\" class=\"btn btn--primary\">Add site</button>\n</form>\n</section>\n\
       <h2 class=\"section-title\">Your sites <span class=\"count\">{}</span></h2>\n{own_html}\
       <h2 class=\"section-title\">Built in <span class=\"count\">{}</span></h2>\n<ul class=\"sites\">\n{built_html}</ul>\n</main>",
      nav(&session, Section::TrustedSites),
      site_flash(query.flash.as_deref()),
      own.len(),
      built.len()
   );
   html::page("Trusted sites", &body)
}

#[derive(Deserialize, Default)]
#[serde(default)]
pub struct SiteForm {
   csrf: String,
   host: String,
}

fn to_sites(code: &str) -> Response {
   see_other(&format!("{SITES}?flash={code}"))
}

/// `POST /api/admin/trusted-sites/add`
pub async fn trusted_site_add(
   State(state): State<AppState>,
   session: AdminSession,
   headers: HeaderMap,
   Form(form): Form<SiteForm>,
) -> Response {
   if !post_ok(&state, &headers, &session, &form.csrf) {
      return forbidden();
   }
   let host = match crate::trust::normalize_host(&form.host) {
      Ok(host) => host,
      Err(code) => return to_sites(code),
   };
   let now = state.clock.now();
   let base = state.cfg.public_base_url.clone();
   let logged = host.clone();
   let done = state
      .db
      .call(move |conn| {
         let trust = Trust::load(conn, &base)?;
         crate::trust::add_site(conn, &trust, &host, now)
      })
      .await;
   match done {
      Ok(crate::trust::Added::Added) => {
         tracing::info!("admin: trusted site added: {logged}");
         to_sites("added")
      }
      Ok(crate::trust::Added::AlreadyTrusted) => to_sites("already"),
      Err(err) => db_failed(err.into()),
   }
}

/// `POST /api/admin/trusted-sites/remove`
pub async fn trusted_site_remove(
   State(state): State<AppState>,
   session: AdminSession,
   headers: HeaderMap,
   Form(form): Form<SiteForm>,
) -> Response {
   if !post_ok(&state, &headers, &session, &form.csrf) {
      return forbidden();
   }
   // The spelling only, so a host stored before a rule was added can still be removed.
   let Ok(host) = crate::trust::host_syntax(&form.host) else {
      return to_sites("not_found");
   };
   let now = state.clock.now();
   let logged = host.clone();
   let done = state
      .db
      .call(move |conn| crate::trust::remove_site(conn, &host, now))
      .await;
   match done {
      Ok(true) => {
         tracing::info!("admin: trusted site removed: {logged}");
         to_sites("removed")
      }
      Ok(false) => to_sites("not_found"),
      Err(err) => db_failed(err.into()),
   }
}

#[cfg(test)]
mod tests {
   use super::*;

   #[test]
   fn entry_ids_are_split_checked_and_capped() {
      assert_eq!(
         parse_entries("jehoiakim, fall-of-jerusalem\nx1"),
         Some(vec![
            "jehoiakim".into(),
            "fall-of-jerusalem".into(),
            "x1".into()
         ])
      );
      for bad in ["", " , ", "Bad", "a--b", "-a", "a-", "a_b"] {
         assert_eq!(parse_entries(bad), None, "{bad:?}");
      }
      let many = (0..51)
         .map(|i| format!("e{i}"))
         .collect::<Vec<_>>()
         .join(",");
      assert_eq!(parse_entries(&many), None);
   }
}
