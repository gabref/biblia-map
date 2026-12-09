//! The review pages: the queue, one submission with its stage buttons, questions, publishing, the
//! owner's receipt-link reissue, and the credits page. Every value goes through `html::escape`.

use axum::Form;
use axum::extract::{Path, Query, State};
use axum::http::{HeaderMap, StatusCode};
use axum::response::Response;
use chrono::DateTime;
use rusqlite::{Connection, OptionalExtension, TransactionBehavior, params, params_from_iter};
use serde::Deserialize;

use super::html::{self, csrf_field, escape, forbidden, see_other, server_error};
use super::session::{AdminSession, check_post};
use crate::http::AppState;
use crate::mail::{Recipient, outbox, templates};
use crate::model::{Actor, State as Stage, can_move};
use crate::store::{self, Credit, StoreError, Submission};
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
      "done" => "Done.",
      "not_allowed" => "That is not allowed.",
      "bad_text" => "The text is empty, too long or has control characters.",
      "bad_reason" => "The reason is too long or has control characters.",
      "bad_entries" => {
         "Entry ids: 1 to 50, each lowercase letters and digits with single hyphens, separated by commas or spaces."
      }
      "bad_name" => "That name cannot be shown as a credit.",
      "changed" => "The proposed name changed while you were looking. Review it again.",
      _ => return None,
   })
}

fn flash_html(code: Option<&str>) -> String {
   code
      .and_then(flash_text)
      .map(|t| format!("<p class=\"notice\" role=\"alert\">{}</p>\n", escape(t)))
      .unwrap_or_default()
}

fn time(ts: i64) -> String {
   DateTime::from_timestamp(ts, 0)
      .map(|t| t.format("%Y-%m-%d %H:%M UTC").to_string())
      .unwrap_or_default()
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

fn nav(csrf: &str) -> String {
   format!(
      "{}\n<nav class=\"tabs\"><a href=\"/api/admin/\">Submissions</a> <a href=\"/api/admin/credits\">Credits</a></nav>",
      html::admin_bar(csrf)
   )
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
   let mut links = String::from("<p class=\"filters\">");
   links.push_str("<a href=\"/api/admin/\">Open</a>");
   for s in ALL_STATES {
      let n = counts
         .iter()
         .find(|(name, _)| name == s.as_str())
         .map_or(0, |(_, n)| *n);
      links.push_str(&format!(
         " <a href=\"/api/admin/?state={0}\">{0} ({n})</a>",
         s.as_str()
      ));
   }
   links.push_str("</p>\n");
   let mut table = String::from(
      "<table>\n<thead><tr><th>Reference</th><th>Received</th><th>Kind</th><th>Title</th><th>State</th><th></th></tr></thead>\n<tbody>\n",
   );
   for row in &rows {
      let title = row.title.as_deref().map_or_else(
         || "<span class=\"muted\">content erased</span>".to_owned(),
         escape,
      );
      let failed = if row.mail_failed { "mail failed" } else { "" };
      table.push_str(&format!(
         "<tr><td><a href=\"/api/admin/submissions/{}\">{}</a></td><td>{}</td><td>{}</td><td>{}</td><td>{}</td><td>{}</td></tr>\n",
         row.id,
         escape(&row.reference),
         escape(&date(row.created_at)),
         escape(&row.kind),
         title,
         escape(&row.state),
         failed
      ));
   }
   if rows.is_empty() {
      table.push_str("<tr><td colspan=\"6\" class=\"muted\">Nothing here.</td></tr>\n");
   }
   table.push_str("</tbody>\n</table>");
   let body = format!(
      "{}\n<main>\n<h1>Submissions</h1>\n{}{links}{table}\n</main>",
      nav(&session.csrf),
      flash_html(query.flash.as_deref())
   );
   html::page("Submissions", &body)
}

// ---------------------------------------------------------------------------------------------
// One submission

#[derive(Deserialize, Default)]
#[serde(default)]
pub struct FlashQuery {
   flash: Option<String>,
}

struct Event {
   at: i64,
   actor: String,
   action: String,
   from: Option<String>,
   to: Option<String>,
}

struct Detail {
   sub: Submission,
   credit: Option<Credit>,
   questions: Vec<store::Question>,
   events: Vec<Event>,
}

fn load_detail(conn: &Connection, id: i64) -> Result<Option<Detail>, StoreError> {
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
   }))
}

fn field(label: &str, value: &str) -> String {
   format!(
      "<dt>{}</dt><dd>{}</dd>\n",
      escape(label),
      if value.is_empty() {
         "<span class=\"muted\">none</span>".to_owned()
      } else {
         escape(value)
      }
   )
}

fn opt(value: Option<&str>) -> String {
   value.unwrap_or_default().to_owned()
}

/// A form with one button that posts `name=value`.
fn button_form(
   csrf: &str,
   action: &str,
   label: &str,
   name: &str,
   value: &str,
   danger: bool,
) -> String {
   let class = if danger { " class=\"danger\"" } else { "" };
   format!(
      "<form method=\"post\" action=\"{}\">{}<button type=\"submit\"{class} name=\"{}\" value=\"{}\">{}</button></form>\n",
      escape(action),
      csrf_field(csrf),
      escape(name),
      escape(value),
      escape(label)
   )
}

/// `GET /api/admin/submissions/{id}`
pub async fn detail(
   State(state): State<AppState>,
   session: AdminSession,
   Path(id): Path<i64>,
   Query(query): Query<FlashQuery>,
) -> Response {
   match state.db.call(move |conn| load_detail(conn, id)).await {
      Ok(Some(d)) => {
         let body = render_detail(&d, &session.csrf, query.flash.as_deref());
         html::page(&d.sub.reference, &body)
      }
      Ok(None) => not_found(),
      Err(err) => db_failed(err),
   }
}

fn render_detail(d: &Detail, csrf: &str, flash: Option<&str>) -> String {
   let s = &d.sub;
   let base = format!("/api/admin/submissions/{}", s.id);
   let mut out = format!(
      "{}\n<main>\n<h1>{}</h1>\n{}",
      nav(csrf),
      escape(&s.reference),
      flash_html(flash)
   );

   out.push_str("<dl>\n");
   out.push_str(&field("State", s.state.as_str()));
   out.push_str(&field("Kind", s.kind.as_str()));
   out.push_str(&field("Language", s.lang.as_str()));
   out.push_str(&field("Received", &time(s.created_at)));
   out.push_str(&field("Updated", &time(s.updated_at)));
   out.push_str(&field(
      "Decided",
      &s.decided_at.map(time).unwrap_or_default(),
   ));
   out.push_str(&field(
      "Reminded",
      &s.reminded_at.map(time).unwrap_or_default(),
   ));
   out.push_str(&field(
      "Content erased",
      &s.content_purged_at.map(time).unwrap_or_default(),
   ));
   out.push_str(&field("Title", &opt(s.title.as_deref())));
   out.push_str(&field("Existing entry", &opt(s.existing_entry.as_deref())));
   out.push_str(&field("Claim", &opt(s.claim.as_deref())));
   out.push_str(&field("Email", &opt(s.email.as_deref())));
   out.push_str(&field("Spam score", &s.spam_score.to_string()));
   out.push_str(&field("Spam reasons", &s.spam_reasons.join(", ")));
   out.push_str(&field("Notice version", &s.notice_version));
   out.push_str(&field("Licence version", &s.licence_version));
   out.push_str(&field("Contributor id", &opt(s.contributor_id.as_deref())));
   out.push_str(&field(
      "Published entries",
      &opt(s.published_entries.as_deref()),
   ));
   out.push_str(&field("Reject reason", &opt(s.reject_reason.as_deref())));
   out.push_str("</dl>\n");

   out.push_str("<h2>Sources</h2>\n");
   if s.sources.is_empty() {
      out.push_str("<p class=\"muted\">none</p>\n");
   } else {
      out.push_str(
         "<table>\n<thead><tr><th>Basis</th><th>Citation</th><th>Link</th></tr></thead>\n<tbody>\n",
      );
      for src in &s.sources {
         let link = match src.link.as_deref() {
            Some(l) if l.starts_with("https://") => format!(
               "<a href=\"{0}\" rel=\"noreferrer noopener\">{0}</a>",
               escape(l)
            ),
            Some(l) => escape(l),
            None => String::new(),
         };
         out.push_str(&format!(
            "<tr><td>{}</td><td>{}</td><td>{link}</td></tr>\n",
            src.basis.as_str(),
            escape(&src.citation)
         ));
      }
      out.push_str("</tbody>\n</table>\n");
   }

   out.push_str("<h2>Reasoning</h2>\n");
   match s.body.as_deref() {
      Some(b) if !b.is_empty() => out.push_str(&format!("<pre>{}</pre>\n", escape(b))),
      _ => out.push_str("<p class=\"muted\">none</p>\n"),
   }

   out.push_str("<h2>Credit</h2>\n");
   match &d.credit {
      Some(c) => out.push_str(&format!(
         "<p>Id {} · name {} · proposed name {} · credited: {} · <a href=\"/api/admin/credits\">Credits page</a></p>\n",
         escape(&c.id),
         escape(c.name.as_deref().unwrap_or("none")),
         escape(c.proposed_name.as_deref().unwrap_or("none")),
         if c.credited { "yes" } else { "no" }
      )),
      None => out.push_str("<p class=\"muted\">No credit row.</p>\n"),
   }

   out.push_str("<h2>Questions</h2>\n");
   if d.questions.is_empty() {
      out.push_str("<p class=\"muted\">none</p>\n");
   }
   for q in &d.questions {
      out.push_str(&format!(
         "<p class=\"muted\">{} · {}</p>\n<pre>{}</pre>\n",
         escape(q.author.as_str()),
         escape(&time(q.at)),
         escape(&q.text)
      ));
   }

   out.push_str("<h2>History</h2>\n<ul>\n");
   for e in &d.events {
      let change = match (&e.from, &e.to) {
         (Some(f), Some(t)) => format!(" {} → {}", escape(f), escape(t)),
         (None, Some(t)) => format!(" → {}", escape(t)),
         _ => String::new(),
      };
      out.push_str(&format!(
         "<li>{} · {} · {}{change}</li>\n",
         escape(&time(e.at)),
         escape(&e.actor),
         escape(&e.action)
      ));
   }
   out.push_str("</ul>\n");

   out.push_str("<h2>Actions</h2>\n");
   for to in ALL_STATES {
      if matches!(to, Stage::NeedsInfo | Stage::Published) || !can_move(s.state, to, Actor::Owner) {
         continue;
      }
      let label = if s.state == Stage::Spam && to == Stage::InReview {
         "Not spam".to_owned()
      } else {
         format!("Move to {}", to.as_str().replace('_', " "))
      };
      let action = format!("{base}/move");
      if to == Stage::Rejected {
         out.push_str(&format!(
            "<form method=\"post\" action=\"{}\">{}<label>Reason <input type=\"text\" name=\"reason\" maxlength=\"{REASON_MAX}\"></label> <small>The contributor sees this text on their receipt.</small> <button type=\"submit\" name=\"to\" value=\"rejected\">{}</button></form>\n",
            escape(&action),
            csrf_field(csrf),
            escape(&label)
         ));
      } else {
         out.push_str(&button_form(
            csrf,
            &action,
            &label,
            "to",
            to.as_str(),
            to == Stage::Spam,
         ));
      }
   }
   if matches!(s.state, Stage::InReview | Stage::NeedsInfo) {
      out.push_str(&format!(
         "<form method=\"post\" action=\"{}/question\">{}<label>Ask a question<br><textarea name=\"text\" rows=\"4\" cols=\"60\" maxlength=\"{QUESTION_MAX}\" required></textarea></label><br><button type=\"submit\">Ask a question</button></form>\n",
         escape(&base),
         csrf_field(csrf)
      ));
   }
   if s.state == Stage::Accepted {
      out.push_str(&format!(
         "<form method=\"post\" action=\"{}/publish\">{}<label>Entry ids<br><input type=\"text\" name=\"entries\" size=\"60\" required></label><br><button type=\"submit\">Mark published</button></form>\n",
         escape(&base),
         csrf_field(csrf)
      ));
   }
   if s.receipt_hash.is_some() {
      out.push_str(&button_form(
         csrf,
         &format!("{base}/receipt-link"),
         "New receipt link",
         "confirm",
         "1",
         false,
      ));
   }
   out.push_str(&button_form(
      csrf,
      &format!("{base}/erase"),
      "Delete personal data",
      "confirm",
      "1",
      true,
   ));

   if s.content_purged_at.is_none() {
      out.push_str(&format!(
         "<h2>Ingest notes</h2>\n<textarea readonly rows=\"16\" cols=\"80\">{}</textarea>\n",
         escape(&ingest_notes(s, d.credit.as_ref()))
      ));
   }
   out.push_str("</main>");
   out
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
            let (subject, body) = templates::question_for_you(&sub.reference, sub.lang);
            outbox::enqueue(
               &tx,
               &format!("event-{event}"),
               Some(id),
               Recipient::Contributor,
               &subject,
               &body,
               now,
            )?;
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
            let (subject, body) = templates::published(&sub.reference, sub.lang);
            outbox::enqueue(
               &tx,
               &format!("event-{event}"),
               Some(id),
               Recipient::Contributor,
               &subject,
               &body,
               now,
            )?;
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
            "{}\n<main class=\"narrow\">\n<h1>New receipt link</h1>\n<p>The old link no longer works. This one is shown only now: pass it on through the privacy contact.</p>\n<p><input type=\"text\" readonly size=\"70\" value=\"{}\"></p>\n<p><a href=\"/api/admin/submissions/{id}\">Back to the submission</a></p>\n</main>",
            nav(&session.csrf),
            escape(&url)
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
             FROM credit c JOIN submission s ON s.id = c.submission_id ORDER BY c.rowid",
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
   let mut table = String::from(
      "<table>\n<thead><tr><th>Id</th><th>Name</th><th>Proposed name</th><th>Credited</th><th>Submission</th><th>State</th><th>Actions</th></tr></thead>\n<tbody>\n",
   );
   for (c, reference, st) in &rows {
      let base = format!("/api/admin/credits/{}", c.id);
      let mut actions = String::new();
      let seen = format!(
         "<input type=\"hidden\" name=\"seen\" value=\"{}\">",
         escape(c.proposed_name.as_deref().unwrap_or_default())
      );
      if c.proposed_name.is_some() {
         for (verb, label) in [("approve", "Approve"), ("refuse", "Refuse")] {
            actions.push_str(&format!(
               "<form method=\"post\" action=\"{}/{verb}\">{}{seen}<button type=\"submit\" name=\"confirm\" value=\"1\">{label}</button></form>\n",
               escape(&base),
               csrf_field(csrf)
            ));
         }
      }
      actions.push_str(&format!(
         "<form method=\"post\" action=\"{}/edit\">{}{seen}<input type=\"text\" name=\"name\" maxlength=\"80\" aria-label=\"Name\" value=\"{}\"> <button type=\"submit\">Save name</button></form>\n",
         escape(&base),
         csrf_field(csrf),
         escape(c.name.as_deref().unwrap_or_default())
      ));
      actions.push_str(&button_form(
         csrf,
         &format!("{base}/clear"),
         "Clear",
         "confirm",
         "1",
         true,
      ));
      table.push_str(&format!(
         "<tr><td>{}</td><td>{}</td><td>{}</td><td>{}</td><td><a href=\"/api/admin/submissions/{}\">{}</a></td><td>{}</td><td>{actions}</td></tr>\n",
         escape(&c.id),
         escape(c.name.as_deref().unwrap_or_default()),
         escape(c.proposed_name.as_deref().unwrap_or_default()),
         if c.credited { "yes" } else { "no" },
         c.submission_id,
         escape(reference),
         escape(st)
      ));
   }
   if rows.is_empty() {
      table.push_str("<tr><td colspan=\"7\" class=\"muted\">No credits.</td></tr>\n");
   }
   table.push_str("</tbody>\n</table>");
   let body = format!(
      "{}\n<main>\n<h1>Credits</h1>\n{}<p class=\"muted\">A name saved on a row that is not credited stays hidden from contributors; only the contributor's own consent credits it.</p>\n{table}\n</main>",
      nav(csrf),
      flash_html(query.flash.as_deref())
   );
   html::page("Credits", &body)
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
   change_credit(state, cid, CreditChange::Clear, None).await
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
