# Research Submissions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Anyone can send dated research with its sources through a form on the site; the owner reads and decides on a server-rendered admin page, is told by a content-free email, imports accepted research by hand with `contributedBy = ["c_…"]`, and credited names are served live by the service, never committed.

**Architecture:** A new binary crate `crates/bibliamap-submissions` (axum on tokio, SQLite through `rusqlite` behind a mutex and `spawn_blocking`) serves everything under `/api`: the public JSON API (challenge, submit, receipt, contributors, privacy contact, health), the admin pages (plain server-rendered HTML, no admin code in the React bundle), and two background loops (email outbox, hourly maintenance). Every clock read goes through a `Clock` trait and every email through a `Mailer` trait, so tests drive time and mail with fakes against an in-memory database. The timeline crate learns an optional `contributedBy` id list that flows to the compiled output; the React app gets the submit, receipt and privacy pages and a "Research by …" line that asks the service for names.

**Tech Stack:** Rust 2024 (toolchain 1.100.0), axum 0.8.9, tokio 1.54.1, tower-http 0.6.11, rusqlite 0.43.0 (bundled), reqwest 0.13.5 (async client, rustls), argon2 0.5.3, hmac 0.13.0 + sha2 0.11.2, Resend HTTPS API; React 19 + TypeScript + Vite 8, vitest, Playwright; Docker (distroless), Traefik, GitHub Actions.

**Spec:** [`docs/superpowers/specs/2026-12-05-research-submissions-design.md`](../specs/2026-12-05-research-submissions-design.md) (approved, including §8), which incorporates by reference [`2026-12-05-research-submissions-study.md`](../specs/2026-12-05-research-submissions-study.md) §2.1, §3, §4.2–4.3, §5.2, §5.4, §6.6–6.12, §7, §8. Where the design and the study differ, the design wins (no full text by email, no signed admin links, no basic auth, no `MAIL_MODE`, no `contributors` file).

**Not in this plan:** Portuguese (comes with the site's PT); the study's **[legal check]** items (§6.12), which stay open, so every notice, consent and licence text ships as a dated draft; creating the Resend key, the privacy mailbox and the VPS `.env` (owner, listed in Task 16's README section); Traefik `forwardedHeaders` and access-log settings on the VPS; removing nginx's site-wide `noindex`.

## Global Constraints

- Branch `feat/research-submissions` (task worktrees branch from it). One commit per task. Never push.
- Rust: edition 2024, toolchain 1.100.0, `rustfmt.toml` (3-space indent). Every new crate is pinned exactly (`=x.y.z`) in the root `[workspace.dependencies]` and used as `name.workspace = true`.
- Every cargo command run on the host uses `--offline` (no crate needs a download; `rpassword` was dropped by the PM: the admin password is read from stdin). If an `--offline` resolution of a crate listed "cached" below fails, stop and report `BLOCKED`; do not go online. Never run `cargo update`.
- New Rust dependencies (versions checked against `~/.cargo/registry/cache` and `Cargo.lock` on 2026-12-05):

  | Crate | Pin | Status | Why |
  | --- | --- | --- | --- |
  | `axum` | `=0.8.9`, `default-features = false`, features `http1`, `json`, `form`, `query`, `tokio`, `matched-path` | cached (with `axum-core 0.5.6`, `matchit 0.8.4`) | framework (study §1); `matched-path` for template-only request logs |
  | `tokio` | `=1.54.1`, features `macros`, `rt-multi-thread`, `net`, `signal`, `time`, `sync` | in `Cargo.lock` already | runtime, graceful shutdown, timers |
  | `tower` | `=0.5.3`, features `util` | in `Cargo.lock` | `ServiceExt::oneshot` in tests, `ServiceBuilder` |
  | `tower-http` | `=0.6.11`, `default-features = false`, features `limit`, `timeout` | in `Cargo.lock` (reqwest uses it) | 32 KiB body limit, 10 s timeout; 0.6.11 instead of the study's 0.7.1 so one copy is built |
  | `hmac` | `=0.13.0` | in `Cargo.lock` | HMAC-SHA256 over `sha2 0.11.2` (same `digest 0.11`) |
  | `argon2` | `=0.5.3` (default features) | cached (with `password-hash 0.5.0`, `blake2 0.10.6`, `base64ct 1.8.3`, `rand_core 0.6.4`) | admin password hash (argon2id) |
  | `getrandom` | `=0.4.3` | in `Cargo.lock` | tokens, ids, salts (`getrandom::fill`) |
  | `base64` | `=0.23.1` | in `Cargo.lock` | base64url without padding for tokens |
  | `unicode-normalization` | `=0.1.25` | cached | NFC of every text field |
  | `tracing` | `=0.1.44` | in `Cargo.lock` | logs |
  | `tracing-subscriber` | `=0.3.23`, `default-features = false`, features `fmt`, `env-filter`, `std` | cached | `RUST_LOG` |

  Already in the workspace and reused: `rusqlite`, `reqwest`, `serde`, `serde_json`, `sha2`, `chrono`, `clap`, `thiserror`, `anyhow`, `tempfile` (dev). Not used: `governor`, `tower_governor`, `axum-client-ip`, `altcha-lib-rs`, `resend-rs` (not cached or not needed: the limits are plain counts per window, the client IP is the rightmost `X-Forwarded-For` value, the proof of work is 40 lines). No new npm dependency.
- Secrets: the service reads configuration only from process environment variables. No task reads, prints, sources, copies or commits any `.env` or `*.env` file. `Config`'s `Debug` and every error name the variable, never its value. Tests never call `api.resend.com`; they use `FakeMailer` or a local listener.
- Logs carry method, route template (`MatchedPath`, e.g. `/api/receipt/{token}`), status and latency only. Never a body, name, email, IP, token or query string.
- Submitted text is never rendered as HTML: admin pages pass every value through `html::escape`; the React pages render text nodes only (no `dangerouslySetInnerHTML`, no Markdown renderer).
- Time: unix seconds UTC (`i64`) from `Clock::now()`; only `SystemClock` reads the system time. "Day" = UTC calendar day.
- Durations: fill time ≥ 5 s and ≤ 7,200 s; reset link 1,800 s; session idle 43,200 s, absolute 604,800 s; login lock 5 failures per 900 s per IP and per account; contributors cache `public, max-age=600`; spam content 7 d; rejected content 30 d; published content 365 d; email 90 d after the decision; IP hash and daily IP keys 7 d; `needs_info` without answer 60 d → `rejected` ("no answer"); `received`/`in_review`/`accepted` untouched 365 d → one owner reminder, then 90 d → `rejected` ("expired"); backups 7 d; sent-mail rows 2 d; maintenance every 3,600 s; outbox every 60 s and on wake.
- Rate limits (fixed windows, per client key): submit 3 / 3,600 s and 10 / 86,400 s; challenge 30 / 3,600 s; receipt (GET and POST together) 30 / 3,600 s; contributors 120 / 3,600 s; forgot password 3 / 3,600 s. Mail: at most `GLOBAL_DAILY_LIMIT` (default 50) emails sent per UTC day, all kinds together; the rest wait in the outbox.
- Field limits, counted in Unicode scalar values after NFC: title 120 (one line), claim 600, citation 200 (one line), source link 500, existing entry 300, sources 1–8, reasoning 10,000, answer 10,000, name 80, email 254, owner question 10,000, reject reason 600, published entry ids 1–50. Request body 32 KiB, timeout 10 s.
- Formats: reference `RS-<year>-<seq, 4+ digits>` (`RS-2026-0042`), sequence per UTC year; receipt and reset tokens 32 random bytes, base64url without padding (43 chars), stored as lowercase hex SHA-256; session id 32 random bytes, stored as `HMAC-SHA256(SESSION_SECRET, id)`; contributor id `c_` + 10 characters of `[a-z0-9]`.
- States, public labels (EN / IT): `received` Sent / Inviato; `in_review` In review / In revisione; `needs_info` Question for you / Domanda per te; `accepted` Accepted, being added / Accettata, in inserimento; `published` Published / Pubblicata; `rejected` Not used / Non utilizzata; `withdrawn` Withdrawn / Ritirata; `spam` is shown as `received`.
- Env vars: `RESEND_API_KEY` (secret; the value `disabled` selects a mailer that drops mail, for local runs), `MAIL_FROM`, `MAIL_TO`, `ADMIN_EMAIL`, `CHALLENGE_SECRET` (secret, ≥ 32 chars), `SESSION_SECRET` (secret, ≥ 32 chars), `DATABASE_PATH`, `PUBLIC_BASE_URL`, `GLOBAL_DAILY_LIMIT` (optional, default 50), `RUST_LOG` (optional), `CONTROLLER_NAME`, `PRIVACY_CONTACT`, `LISTEN_ADDR` (optional, default `0.0.0.0:8080`; the only addition to the spec's list).
- Frontend: strings in `frontend/src/i18n/en.ts` and `it.ts` (EN/IT), new keys under `submit.*`, `receipt.*`, `privacy.*`, `contrib.*`; the site's components and tokens; red (`--danger`) only for "Withdraw" on the receipt page and "Mark as spam" / "Delete personal data" on the admin page; no third-party script, font or CDN.
- Every Rust task ends with: `cargo fmt --all -- --check`; `cargo clippy --workspace --all-targets --offline -- -D warnings`; `cargo test -p <crate> --offline` — each exits 0. Every frontend task ends with `npm test`, `npm run typecheck`, `npm run i18n:check -- --strict` in `frontend/`, each exiting 0.

## Review Focus

1. **The owner opens the admin link from webmail.** The navigation is cross-site, so the `SameSite=Strict` cookie is not sent and a plain implementation shows the login form to a logged-in owner. Expected: one same-site hop (a tiny page that refreshes to the same URL with `hop=1`), then the page, logged in. Pinned in Task 9 (`a_cross_site_open_gets_one_same_site_hop`).
2. **A full-length form in Hebrew or Greek** (2 bytes per character in UTF-8, every field at its limit). Expected: under the 32 KiB body limit, accepted; and if a body ever exceeds it, the form shows a "too long" message, not a blank failure. Pinned in Task 7 (`a_full_form_in_hebrew_fits_the_body_limit`) and Task 13 (`shows a too long message on 413`).
3. **A double click on Send, or a replayed request.** Expected: one row; the second use of the same challenge gets 422 `reload`; the button is disabled while sending. Pinned in Task 7 (`a_challenge_is_used_once`) and Task 13 (`disables send while sending`).
4. **The receipt token in logs.** `GET /api/receipt/<token>` must log `/api/receipt/{token}`; a token in a log line is a working key to someone's submission. Pinned in Task 2 (`request_log_uses_the_route_template`).
5. **The first deploy before the owner has written the VPS `.env`.** Expected: the frontend still deploys; the service exits with a message naming the missing variable (no values) and Docker retries it. Pinned in Task 2 (`missing_variable_is_named_without_values`) and Task 16 (workflow creates an empty `.env` with `touch`, mode 600, never overwriting).

---

## Order and dependencies

| Task | Area | Needs |
| --- | --- | --- |
| 1 | Timeline crate: `contributedBy`, reserved article ids | — |
| 2 | Service skeleton: config, clock, db, health, headers, logs, `Mailer` trait | — |
| 3 | Domain and store: states, moves, references, tokens, credits | 2 |
| 4 | Input validation | 3 |
| 5 | Anti-spam: rate limits, client key, challenge, score | 4 |
| 6 | Email: Resend, templates, outbox | 3 |
| 7 | Public submit API | 4, 5, 6 |
| 8 | Receipt, contributors, privacy-contact APIs | 7 |
| 9 | Admin account, login, sessions, password reset | 6 |
| 10 | Admin pages | 8, 9 |
| 11 | Maintenance: retention, stale moves, backups | 8 |
| 12 | Frontend foundation: API client, proof of work, routes | 8 |
| 13 | Frontend: submit and privacy pages | 12 |
| 14 | Frontend: receipt page | 12 |
| 15 | Frontend: credit display | 1, 12 |
| 16 | Deploy: Dockerfile, compose, workflow, nginx, README | all |

Run the tasks one at a time, in number order (1 → 2 → … → 16), never in parallel: most tasks share files (`lib.rs`, `main.rs`, root `Cargo.toml`/`Cargo.lock`, `tests/common/mod.rs`; Tasks 13–15 share `i18n/en.ts`, `it.ts`, and 13 and 15 both edit `ResearchPage.tsx`), so parallel worktrees would conflict at merge.

## File map (service)

| File | Responsibility | Task |
| --- | --- | --- |
| `crates/bibliamap-submissions/Cargo.toml` | crate manifest | 2 |
| `src/main.rs` | CLI: `serve` (default), `admin create`, `--health` | 2, 9 |
| `src/lib.rs` | `AppState`, `app()`, module list | 2 |
| `src/config.rs` | `Config`, `Secret`, `ConfigError` | 2 |
| `src/clock.rs` | `Clock`, `SystemClock`, `FakeClock` | 2 |
| `src/db.rs`, `src/migrations/001_init.sql` | open, migrate by `user_version`, `call` | 2 |
| `src/http.rs` | security headers, request log, `ApiError` | 2, 7 |
| `src/mail/{mod,resend,templates,outbox}.rs` | `Mailer`, `FakeMailer`, Resend, texts, queue | 2, 6 |
| `src/model.rs` | `State`, `Actor`, `Kind`, `Basis`, `Lang`, `can_move` | 3 |
| `src/crypto.rs` | random tokens, ids, hashes, HMAC, `ct_eq` | 3 |
| `src/store.rs` | submissions, events, questions, credits, withdraw | 3 |
| `src/validate.rs` | form fields, names, emails, HTML, links | 4 |
| `src/ratelimit.rs`, `src/challenge.rs`, `src/spam.rs` | layers 2, 5, 6, 7 | 5 |
| `src/api/{mod,submit,receipt,public}.rs` | JSON routes | 7, 8 |
| `src/admin/{mod,auth,pages,html}.rs`, `src/admin/admin.css` | admin area | 9, 10 |
| `src/tasks.rs` | maintenance, backups | 11 |
| `tests/common/mod.rs` | `TestApp` | 2 |

---

### Task 1: `contributedBy` in the timeline data; reserved article ids

**Files:**
- Modify: `crates/bibliamap-timeline/src/raw.rs` (the 13 records that carry `reviewed_by`: `Region`, `Place`, `Group`, `Territory`, `Person`, `Lineage`, `Event`, `Journey`, `Prophecy`, `Fulfilment`, `WritingFile`, `Override`, `ArticleMeta`; **not** `Defaults`)
- Modify: `src/validate.rs` (next to each `check_review` call), `src/validate/research.rs`
- Modify: `src/compile/context.rs` (`MetaLayer`, `meta`), `src/compiled.rs` (`EntryMeta`, `Section`, `ArticleMeta`), `src/compile/chapters.rs`, `src/compile/research.rs`
- Modify: `frontend/src/timeline/contract.ts`, `docs/timeline/compiled-contract.md` (§4 "Record metadata", §14), `docs/timeline/data-model.md` (common fields table, error table), `.claude/skills/timeline-ingest/SKILL.md`
- Test: `src/validate.rs` `mod tests`, `tests/compile_core.rs`, `tests/compile_chapters.rs`, `tests/research.rs`

**Interfaces:**
- Produces: raw field `pub contributed_by: Option<Vec<String>>` (TOML key `contributedBy`); `compiled::EntryMeta.contributed_by: Vec<String>` serialised as `contributedBy`, omitted when empty, placed right after `reviewedBy?` (order: `confidence`, `review`, `reviewedBy?`, `contributedBy?`, `sources`, `unverifiedLinks`); the same key on `compiled::ArticleMeta` (after `reviewedBy?`) and on `compiled::Section` (present only when it differs from its chapter's, like `reviewedBy`); TS `contributedBy?: string[]` on `EntryMeta`, `Section` and the article metadata type.
- Rule: the effective value is the first non-empty list in the same chain that gives `sources` (record → container, e.g. override → book). `Defaults` contributes nothing. The value is identical in `all` and `checked`.

- [ ] **Step 1: Write the failing tests**

```rust
// src/validate.rs mod tests
const EVENT: &str = "[[events]]\nid = \"e\"\ntitle = { en = \"X\", it = \"X\" }\nwhen = \"607 BCE\"\nregion = []\n";

#[test]
fn contributed_by_takes_contributor_ids() {
   let toml = format!("{EVENT}contributedBy = [\"c_a1b2c3d4e5\", \"C_bad\", \"c_a1b2c3d4e5\"]\n");
   let (errors, _) = check(&[("events/e.toml", FileKind::Events, toml.as_str())]);
   assert!(has(&errors, "contributor id `C_bad` must be `c_` and 10 characters from a-z and 0-9"), "{errors:?}");
   assert!(has(&errors, "contributor id `c_a1b2c3d4e5` is listed twice"), "{errors:?}");
   assert!(!has(&errors, "contributor id `c_a1b2c3d4e5` must be"));
}

#[test]
fn contributed_by_is_never_empty_and_never_in_defaults() {
   let empty = format!("{EVENT}contributedBy = []\n");
   let (errors, _) = check(&[("events/e.toml", FileKind::Events, empty.as_str())]);
   assert!(has(&errors, "`contributedBy` must not be empty"), "{errors:?}");
   let defaults = format!("[defaults]\ncontributedBy = [\"c_a1b2c3d4e5\"]\n{EVENT}");
   let (errors, _) = check(&[("events/e.toml", FileKind::Events, defaults.as_str())]);
   assert!(has(&errors, "contributedBy"), "{errors:?}"); // unknown field in [defaults]
}

// tests/compile_core.rs (fixture path form as in this file: "timeline/events/…")
#[test]
fn contributed_by_reaches_both_sets_after_reviewed_by() {
   // one event with contributedBy = ["c_a1b2c3d4e5"], review = "checked", reviewedBy = "Owner"; one event without
   // for set in ["all", "checked"]: in `<set>/events.json`
   assert_eq!(credited["contributedBy"], json!(["c_a1b2c3d4e5"]));
   // key order from the raw file text, never from a serde_json::Value (built without `preserve_order`, its keys are sorted)
   assert_eq!(tail_keys(&raw_text, "credited-event-id"), ["confidence", "review", "reviewedBy", "contributedBy", "sources", "unverifiedLinks"]);
   assert!(plain.get("contributedBy").is_none());
}

// tests/compile_chapters.rs (uses the existing helper `chapter(set, id)`)
#[test]
fn chapters_take_contributed_by_from_override_then_book() {
   // writing 24 with book-level contributedBy = ["c_book000001"] and an override chapters = 25 with ["c_over000001"]
   for set in ["all", "checked"] {
      assert_eq!(chapter(set, "jeremiah-25")["contributedBy"], json!(["c_over000001"]));
      assert_eq!(chapter(set, "jeremiah-1")["contributedBy"], json!(["c_book000001"]));
   }
}

// tests/research.rs
#[test]
fn reserved_article_ids_are_refused() {
   // for id in ["submit", "status", "privacy"]: research/<id>/meta.toml with META's fields and id = <id>
   assert!(has(&errors, &format!("article id `{id}` is reserved for the research pages; choose another")));
}
```

`tail_keys(raw: &str, id: &str) -> Vec<String>` (a test helper in `tests/compile_core.rs`) reads the key order of the entry with that id from the raw `events.json` bytes: an ordered serde visitor (`Deserializer::deserialize_map` collecting keys into a `Vec`), or the positions of each `"key":` inside that entry's text. Do not enable `serde_json`'s `preserve_order` (it would change other crates' JSON key order).

The existing `assert_shape` tests and `tests/golden.rs` must keep passing **without** regenerating `tests/golden/expected` (no fixture uses the key, and it is omitted when empty).

- [ ] **Step 2: Run them and see them fail**

Run: `cargo test -p bibliamap-timeline --offline contributed_by reserved_article`
Expected: FAIL (unknown field `contributedBy`; no reserved-id error).

- [ ] **Step 3: Implement**

`fn check_contributors(&mut self, ids: Option<&[String]>, at: At)` in `validate.rs`, called beside every `check_review`; the id rule is `^c_[a-z0-9]{10}$`. Reserved ids are checked where `validate/research.rs` checks the article id. `MetaLayer` gains `contributed_by: &'a [String]` (`&[]` for `Defaults`, so its `From` impl leaves the macro). Docs: one row in each table, one paragraph in contract §14 ("additive optional key; contract version stays 3"). Skill: when ingest notes carry `Credit: contributedBy = ["c_…"]`, add that line to every entry built from the submission; never write a name.

- [ ] **Step 4: Run the checks**

Run: `cargo test -p bibliamap-timeline --offline`; `cargo run -q --offline -p bibliamap-timeline -- check --strict`; `cargo run -q --offline -p bibliamap-timeline -- compile`; `git status --porcelain frontend/public/generated/timeline`
Expected: tests PASS; check ends `0 errors, 0 warnings`; the compile changes no file (empty porcelain output). Then the Global Constraints' fmt and clippy.

- [ ] **Step 5: Commit**

```bash
git add crates/bibliamap-timeline frontend/src/timeline/contract.ts docs/timeline .claude/skills/timeline-ingest/SKILL.md
git commit -m "feat(timeline): contributedBy ids on entries; reserve research page ids"
```

---

### Task 2: Service skeleton

**Files:**
- Modify: root `Cargo.toml` (member `crates/bibliamap-submissions`; pins for `axum`, `tokio`, `tower`, `tower-http`, `tracing`, `tracing-subscriber`)
- Create: `crates/bibliamap-submissions/Cargo.toml`, `src/main.rs`, `src/lib.rs`, `src/config.rs`, `src/clock.rs`, `src/db.rs`, `src/migrations/001_init.sql`, `src/http.rs`, `src/mail/mod.rs`
- Test: `crates/bibliamap-submissions/tests/common/mod.rs`, `tests/skeleton.rs`

**Interfaces:**
- Produces:
  - `pub struct Secret(String)` (private field) with `pub fn new(value: impl Into<String>) -> Secret` (used by Task 6's `ResendMailer` test) and `pub fn expose(&self) -> &str`; `Debug` prints `Secret([redacted])`.
  - `pub struct Config { resend_api_key: Secret, mail_from: String, mail_to: String, admin_email: String, challenge_secret: Secret, session_secret: Secret, database_path: PathBuf, public_base_url: String /* no trailing slash */, global_daily_limit: u32, controller_name: String, privacy_contact: String, listen_addr: SocketAddr, pow_max_number: u32 }` (all `pub`); `Config::from_env() -> Result<Config, ConfigError>`, `Config::from_lookup(get: impl Fn(&str) -> Option<String>) -> Result<Config, ConfigError>`, `Config::for_tests() -> Config`. `pow_max_number` is 100_000 in production, not an env var.
  - `Config::for_tests()` values, fixed here so later tasks need not guess: `pow_max_number = 50`, `mail_to = "owner@example.test"`, `mail_from = "BibliaMap <bibliamap@example.test>"`, `admin_email = "admin@example.test"`, `controller_name = "Test Controller"`, `privacy_contact = "privacy@example.test"`, `public_base_url = "https://bibliamap.example.test"` (the origin the admin `Origin` tests send), `global_daily_limit = 50`, `listen_addr = 127.0.0.1:0`, `database_path = ":memory:"` (unused; tests open `Db::open_in_memory`), secrets fixed test strings of ≥ 32 chars.
  - `#[derive(Debug, thiserror::Error)] pub enum ConfigError { #[error("{0} is not set")] Missing(&'static str), #[error("{0} is invalid: {1}")] Invalid(&'static str, &'static str) }`.
  - `pub trait Clock: Send + Sync { fn now(&self) -> i64; }`, `SystemClock`, `FakeClock::new(t: i64)`, `.set(t)`, `.advance(secs)`.
  - `#[derive(Clone)] pub struct Db`; `Db::open(path: &Path) -> rusqlite::Result<Db>` (WAL, `foreign_keys = ON`, migrate), `Db::open_in_memory() -> rusqlite::Result<Db>`, `async fn call<T, E, F>(&self, f: F) -> Result<T, E> where F: FnOnce(&mut rusqlite::Connection) -> Result<T, E> + Send + 'static, T: Send + 'static, E: From<rusqlite::Error> + Send + 'static` (generic over the error, so store functions returning Task 3's `StoreError` go straight through it; a `spawn_blocking` join failure must also come out as `E`, e.g. via a `rusqlite::Error` built for it), `fn with<T>(&self, f: impl FnOnce(&mut Connection) -> T) -> T` (synchronous, for tests and the CLI). `pub const SCHEMA_VERSION: i32 = 1`.
  - `pub type BoxFuture<'a, T> = Pin<Box<dyn Future<Output = T> + Send + 'a>>`; `pub struct Email { pub to: String, pub subject: String, pub text: String, pub idempotency_key: String }`; `pub enum MailError { Retry(String), Permanent(String) }`; `pub trait Mailer: Send + Sync { fn send<'a>(&'a self, email: &'a Email) -> BoxFuture<'a, Result<(), MailError>>; }`; `FakeMailer::default()`, `.sent() -> Vec<Email>`, `.fail_next(err: MailError)`; `NoopMailer` (drops mail, logs `mail suppressed`).
  - `#[derive(Clone)] pub struct AppState { pub cfg: Arc<Config>, pub db: Db, pub clock: Arc<dyn Clock>, pub mailer: Arc<dyn Mailer>, … }` built only by `AppState::new(cfg: Config, db: Db, clock: Arc<dyn Clock>, mailer: Arc<dyn Mailer>) -> AppState`; later tasks add private fields (limiter, used challenges, outbox wake) inside `new` without changing its signature.
  - `pub async fn security_headers(req: Request, next: Next) -> Response` and `pub async fn request_log(req: Request, next: Next) -> Response` in `http.rs` (used with `axum::middleware::from_fn`).
  - `pub fn app(state: AppState) -> axum::Router` with `GET /api/health`, `RequestBodyLimitLayer` 32 KiB, `TimeoutLayer::with_status_code(StatusCode::REQUEST_TIMEOUT, 10 s)`, `http::security_headers`, `http::request_log`. Health runs `SELECT 1` through `db.call`: 200 `ok`, or 503 when it fails (study §8.2: "returns 200 when the database opens"; Docker's restart logic relies on it).
  - `tests/common`: `TestApp::new() -> TestApp { router, state, mailer: Arc<FakeMailer>, clock: Arc<FakeClock> }` (= `TestApp::with_config(Config::for_tests())`) and `TestApp::with_config(cfg: Config) -> TestApp` (Task 6 needs `global_daily_limit = 2`), with the clock at `1_796_472_000` (2026-12-05T12:00:00Z); `get(uri)`, `get_with(uri, headers)`, `post_json(uri, &Value)`, `post_json_from(uri, &Value, ip)`, `post_form(uri, &[(&str, &str)], cookie: Option<&str>)` → `TestResponse { status, headers, body }` with `.json() -> Value`, `.text() -> String`.

Migration `001_init.sql` (later tasks use these names):

```sql
CREATE TABLE submission (
   id INTEGER PRIMARY KEY, ref_year INTEGER NOT NULL, ref_seq INTEGER NOT NULL, reference TEXT NOT NULL UNIQUE,
   created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, decided_at INTEGER, reminded_at INTEGER, content_purged_at INTEGER,
   state TEXT NOT NULL, kind TEXT NOT NULL, lang TEXT NOT NULL,
   title TEXT, existing_entry TEXT, claim TEXT, sources TEXT, body TEXT, body_hash TEXT,
   email TEXT, ip_hash TEXT, spam_score INTEGER NOT NULL DEFAULT 0, spam_reasons TEXT,
   notice_version TEXT NOT NULL, licence_version TEXT NOT NULL,
   receipt_hash TEXT UNIQUE, contributor_id TEXT, published_entries TEXT, reject_reason TEXT,
   UNIQUE (ref_year, ref_seq));
CREATE TABLE question (id INTEGER PRIMARY KEY, submission_id INTEGER NOT NULL REFERENCES submission(id) ON DELETE CASCADE,
   at INTEGER NOT NULL, author TEXT NOT NULL CHECK (author IN ('owner', 'contributor')), text TEXT NOT NULL);
CREATE TABLE event (id INTEGER PRIMARY KEY, submission_id INTEGER NOT NULL REFERENCES submission(id),
   at INTEGER NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, from_state TEXT, to_state TEXT);
CREATE TABLE credit (id TEXT PRIMARY KEY, submission_id INTEGER NOT NULL UNIQUE REFERENCES submission(id),
   name TEXT, proposed_name TEXT, credited INTEGER NOT NULL);
CREATE TABLE admin (id INTEGER PRIMARY KEY CHECK (id = 1), email TEXT NOT NULL, password_hash TEXT NOT NULL);
CREATE TABLE session (id_hash TEXT PRIMARY KEY, created_at INTEGER NOT NULL, last_seen_at INTEGER NOT NULL);
CREATE TABLE reset_token (hash TEXT PRIMARY KEY, expires_at INTEGER NOT NULL, used_at INTEGER);
CREATE TABLE email_outbox (id INTEGER PRIMARY KEY, idempotency_key TEXT NOT NULL UNIQUE, submission_id INTEGER,
   recipient TEXT NOT NULL CHECK (recipient IN ('owner', 'contributor', 'admin')), subject TEXT NOT NULL, text TEXT NOT NULL,
   created_at INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, next_attempt_at INTEGER NOT NULL,
   sent_at INTEGER, failed_at INTEGER, last_error TEXT);
CREATE TABLE ip_key (day TEXT PRIMARY KEY, key BLOB NOT NULL);
```

`event.action` values: `move`, `question`, `answer`, `credit`, `email`, `erase`, `reminder`, `publish`, `receipt` (owner issued a new receipt link, Task 10). No event column holds personal data.

- [ ] **Step 1: Write the failing tests** (`tests/skeleton.rs`, `config.rs` and `http.rs` unit tests)

```rust
#[test]
fn missing_variable_is_named_without_values() {
   let mut env = full_env(); // every required var, secrets = "s3cr3t-value-that-is-long-enough-xx"
   env.remove("SESSION_SECRET");
   let err = Config::from_lookup(|k| env.get(k).cloned()).unwrap_err();
   assert_eq!(err.to_string(), "SESSION_SECRET is not set");
   env.insert("SESSION_SECRET", "short".into());
   let err = Config::from_lookup(|k| env.get(k).cloned()).unwrap_err().to_string();
   assert!(err.starts_with("SESSION_SECRET is invalid") && !err.contains("short"));
   let ok = Config::from_lookup(|k| full_env().get(k).cloned()).unwrap();
   assert!(!format!("{ok:?}").contains("s3cr3t"));
   assert_eq!(ok.global_daily_limit, 50);
   assert_eq!(ok.listen_addr.to_string(), "0.0.0.0:8080");
}

#[test]
fn public_base_url_loses_its_trailing_slash() // "https://bibliamap.gabudev.cloud/" -> "https://bibliamap.gabudev.cloud"; "ftp://x" -> Invalid("PUBLIC_BASE_URL", _)

#[test]
fn migrations_are_idempotent() {
   // Db::open on a tempdir file twice; PRAGMA user_version == SCHEMA_VERSION; all 9 tables exist
}

#[tokio::test]
async fn health_answers_with_security_headers() {
   let app = TestApp::new();
   let res = app.get("/api/health").await;
   assert_eq!(res.status, 200);
   assert_eq!(res.text(), "ok");
   assert_eq!(res.headers["x-content-type-options"], "nosniff");
   assert_eq!(res.headers["x-robots-tag"], "noindex");
}

// optional, only if a broken `Db` is cheap to build: health_is_503_when_the_database_fails

#[tokio::test]
async fn request_log_uses_the_route_template() {
   // a test router with GET /api/receipt/{token} wrapped in http::request_log; capture with a tracing_subscriber::fmt
   // writer into a shared buffer, installed with `set_default` in a current-thread test
   // request /api/receipt/SECRET-TOKEN-123?x=1
   assert!(line.contains("GET /api/receipt/{token} 200"));
   assert!(!line.contains("SECRET-TOKEN-123") && !line.contains("x=1"));
}
```

- [ ] **Step 2: Run them and see them fail**

Run: `cargo test -p bibliamap-submissions --offline`
Expected: FAIL to compile (crate empty).

- [ ] **Step 3: Implement** the files above. `main.rs` (clap): `fn main()` stays synchronous (no `#[tokio::main]`) and parses the CLI first; only `serve` builds a `tokio::runtime::Runtime` (multi-thread) and `block_on`s the server; `--health` (and Task 9's `admin create`) run with no runtime, because a `reqwest::blocking::Client` created or dropped inside a tokio runtime panics, and the container HEALTHCHECK depends on `--health`. No subcommand or `serve` → load `Config::from_env()`; on error print `config: <error>` to stderr and exit 2; open the db, build `AppState` (`NoopMailer` when `RESEND_API_KEY` is `disabled`; Task 6 adds Resend), serve on `listen_addr` with `with_graceful_shutdown` on SIGTERM/ctrl-c. `--health` reads only `LISTEN_ADDR`, calls `http://127.0.0.1:<port>/api/health` with blocking reqwest (2 s timeout), exits 0 or 1. `security_headers` sets `X-Content-Type-Options: nosniff` and `X-Robots-Tag: noindex` on every response, and `Cache-Control: no-store` + `Referrer-Policy: no-referrer` on paths under `/api/admin` and `/api/receipt` and on every POST. `request_log` emits one `info` event: `<method> <matched path or "unmatched"> <status> <ms>ms`.

- [ ] **Step 4: Run the checks**

Run: `cargo test -p bibliamap-submissions --offline`, then fmt and clippy.
Expected: PASS, exit 0.

- [ ] **Step 5: Commit**

The first `--offline` resolution with the new crates also rewrites 10 unrelated `Cargo.lock` entries whose `.crate` is not cached (`combine` 4.6.9→4.6.8, `js-sys` 0.3.107→0.3.106, `schannel` 0.1.30→0.1.29, `wasm-bindgen` and its 4 sibling crates 0.2.130→older, `web-sys` 0.3.107→older, `webpki-root-certs` 1.0.12→1.0.11; none is built on Linux). Accept this churn: do not run `cargo update` and do not go online. Name it in the commit body.

```bash
git add Cargo.toml Cargo.lock crates/bibliamap-submissions
git commit -m "feat(submissions): service skeleton with config, sqlite, health and safe logs" \
  -m "Cargo.lock: the offline resolution downgrades combine, js-sys, schannel, wasm-bindgen (+4 siblings), web-sys and webpki-root-certs to their cached patch versions; none is built on Linux."
```

---

### Task 3: Domain and store

**Files:**
- Modify: root `Cargo.toml` (pins `hmac`, `getrandom`, `base64`), crate `Cargo.toml`
- Create: `src/model.rs`, `src/crypto.rs`, `src/store.rs`
- Test: unit tests in each, `tests/store.rs`

**Interfaces:**
- Consumes: `Db`, `SCHEMA_VERSION`, tables (Task 2).
- Produces:
  - `model`: `enum State { Received, InReview, NeedsInfo, Accepted, Published, Rejected, Withdrawn, Spam }` with `as_str()` (snake_case as in the spec), `FromStr`, `public(self) -> State` (`Spam` → `Received`), `is_decision(self) -> bool` (`Published | Rejected | Spam | Withdrawn`); `enum Actor { Owner, Contributor, System }`; `enum Kind { Person, Event, Place, Prophecy, Writing, Other }`; `enum Basis { Scripture, Publication, Historical }`; `enum Lang { En, It }`; all serde lowercase/snake_case. `pub fn can_move(from: State, to: State, actor: Actor) -> bool`.
  - `crypto`: `random_token() -> String` (43 chars), `sha256_hex(bytes: &[u8]) -> String`, `hmac_hex(key: &[u8], msg: &[u8]) -> String`, `new_credit_id() -> String`, `is_credit_id(s: &str) -> bool`, `ct_eq(a: &[u8], b: &[u8]) -> bool`.
  - `store`: `pub struct SourceRow { pub basis: Basis, pub citation: String, pub link: Option<String> }` (serde, stored as JSON in `submission.sources`); `pub struct NewSubmission { pub kind: Kind, pub title: String, pub existing_entry: Option<String>, pub claim: String, pub sources: Vec<SourceRow>, pub body: Option<String>, pub credit_name: Option<String>, pub email: Option<String>, pub lang: Lang, pub ip_hash: Option<String>, pub body_hash: Option<String>, pub spam_score: u32, pub spam_reasons: Vec<String>, pub state: State, pub notice_version: String, pub licence_version: String }` (every field `pub`: built in `tests/store.rs` and in Task 7's `api/submit.rs`); `pub struct Created { pub id: i64, pub reference: String, pub token: String, pub event_id: i64 }`; `pub struct Submission { /* every column as a pub field, sources parsed, state parsed */ }`; `pub struct Credit { pub id, pub submission_id, pub name, pub proposed_name, pub credited: bool }`; `#[derive(Debug, thiserror::Error)] pub enum StoreError { NotFound, BadMove { from: State, to: State }, Db(#[from] rusqlite::Error) }` (the `From` impl lets store functions run inside Task 2's generic `Db::call` and use `?` on rusqlite calls).
  - Functions (all take `&Connection` or `&mut Connection` and `now: i64`): `insert_submission(conn, &NewSubmission, now) -> Result<Created, StoreError>` (sets `decided_at = now` when `state.is_decision()`, so a row inserted directly as `spam` is purged after 7 days by Task 11); `load(conn, id) -> Result<Option<Submission>, StoreError>`; `find_by_receipt(conn, token: &str) -> Result<Option<i64>, StoreError>`; `move_state(conn, id, to: State, actor: Actor, now) -> Result<i64 /* event id */, StoreError>` (sets `updated_at`; `decided_at` on a decision state; clears `reminded_at`); `log_event(conn, id, actor, action: &str, now) -> Result<i64, StoreError>`; `add_question(conn, id, author: Actor, text: &str, now) -> Result<i64, StoreError>` (with `Actor::Owner` it always sets `submission.updated_at = now`, even when the row is already `needs_info` and does not move, so a second owner question restarts Task 11's 60-day "no answer" clock); `questions(conn, id) -> Result<Vec<Question>, StoreError>`; `credit_for(conn, submission_id) -> Result<Option<Credit>, StoreError>`; `purge_content(conn, id, now) -> Result<(), StoreError>` (sets `title, existing_entry, claim, sources, body, body_hash, email, ip_hash, spam_reasons` to NULL — `spam_reasons` can hold `unknown host <host>` taken from a personal site — deletes the questions, sets `content_purged_at`; keeps state, `spam_score`, `receipt_hash` and the credit row); `withdraw(conn, id, actor: Actor, now) -> Result<(), StoreError>`; `pub fn reference(year: i32, seq: u32) -> String`.
- `can_move` table (spec §5.2, plus §5.8's automatic moves for `System`): Owner: received→in_review, in_review→needs_info|accepted|rejected|spam, needs_info→in_review|rejected, accepted→published|in_review. Contributor: needs_info→in_review; any state except `spam` and `withdrawn` → withdrawn. System: needs_info→rejected, received|in_review|accepted→rejected. Everything else is false.
- `withdraw` = the contributor's withdrawal and the owner's "Delete personal data" (study §6.7): `purge_content`, then `receipt_hash` NULL, deletes the credit row and the submission's unsent `contributor` outbox rows, logs an `erase` event with the given actor; then, unless the state is `spam` (which stays `spam`: the spammer is never told; the tombstone keeps `spam`), writes `state = withdrawn`, `decided_at = now`, `updated_at = now` itself and logs a `move` event (from the old state, to `withdrawn`) with the given actor. It does **not** go through `can_move`/`move_state`: `can_move` describes the stage buttons and allows `→ withdrawn` only for Contributor, but the owner must be able to erase any submission (spec §5.5, study §6.7), so `withdraw(…, Actor::Owner, …)` succeeds from every state.

- [ ] **Step 1: Write the failing tests**

```rust
#[test]
fn moves_follow_the_spec_table() {
   use State::*;
   assert!(can_move(Received, InReview, Actor::Owner));
   assert!(!can_move(Received, Accepted, Actor::Owner));
   assert!(can_move(NeedsInfo, InReview, Actor::Contributor));
   assert!(can_move(Published, Withdrawn, Actor::Contributor));
   assert!(!can_move(Spam, Withdrawn, Actor::Contributor));
   assert!(!can_move(Accepted, Rejected, Actor::Owner));
   assert!(can_move(Accepted, Rejected, Actor::System));
   assert_eq!(Spam.public(), Received);
}

#[test]
fn references_count_per_year() {
   assert_eq!(reference(2026, 42), "RS-2026-0042");
   assert_eq!(reference(2026, 10000), "RS-2026-10000");
   // insert at 2026-12-05 twice -> RS-2026-0001, RS-2026-0002; at 1_798_761_600 (2027-01-01) -> RS-2027-0001
}

#[test]
fn tokens_and_credit_ids_have_their_formats() {
   let t = random_token();
   assert_eq!(t.len(), 43);
   assert!(t.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_'));
   let ids: HashSet<_> = (0..1000).map(|_| new_credit_id()).collect();
   assert_eq!(ids.len(), 1000);
   assert!(ids.iter().all(|id| is_credit_id(id)));
   assert!(!is_credit_id("c_ABCDEFGHIJ") && !is_credit_id("c_abc"));
}

#[test]
fn insert_stores_only_the_receipt_hash_and_one_credit() {
   // insert with credit_name Some("Anna"): the row's receipt_hash == sha256_hex(created.token); no column equals the token;
   // credit row: is_credit_id(id), name == Some("Anna"), proposed_name None, credited; submission.contributor_id == credit id;
   // find_by_receipt(token) == Some(id); one event (actor "system", action "move", from NULL, to "received"); decided_at NULL
   // a second insert with state Spam: decided_at == Some(now)
}

#[test]
fn an_owner_question_restarts_the_clock() // row in needs_info, updated_at t; add_question(Owner) at t + 100 -> updated_at == t + 100, state still needs_info

#[test]
fn a_bad_move_is_refused_and_logs_nothing() // move received -> published by Owner -> Err(BadMove); event count unchanged

#[test]
fn withdraw_wipes_personal_data_and_keeps_a_tombstone() {
   // after withdraw(Contributor): title, claim, sources, body, email, ip_hash, receipt_hash all NULL; no question rows;
   // no credit row; state "withdrawn"; decided_at == now; reference, created_at, kind kept; find_by_receipt(token) == None
   // spam_reasons NULL, spam_score kept; events "erase" and "move" (to "withdrawn"), both actor "contributor"
}

#[test]
fn the_owner_can_erase_from_any_state() // withdraw(Owner) on a received row and on an accepted row -> Ok, state "withdrawn", events "erase" and "move" with actor "owner" (no BadMove)

#[test]
fn withdrawing_spam_wipes_it_but_keeps_spam() // state stays "spam"; content and receipt_hash NULL; no "move" event
```

- [ ] **Step 2: Run them and see them fail** — `cargo test -p bibliamap-submissions --offline store` → FAIL (missing modules).
- [ ] **Step 3: Implement** the modules. The sequence is `1 + max(ref_seq)` for the row's UTC year inside the insert transaction. Credit ids are drawn by rejection sampling (random byte < 252 → `b % 36`).
- [ ] **Step 4: Run the checks** — tests PASS; fmt, clippy exit 0.
- [ ] **Step 5: Commit** — `git commit -m "feat(submissions): states, moves, references, tokens and the store"` (add `Cargo.toml Cargo.lock crates/bibliamap-submissions`).

---

### Task 4: Input validation

**Files:**
- Modify: root `Cargo.toml` (pin `unicode-normalization`)
- Create: `src/validate.rs`
- Test: `src/validate.rs` `mod tests`

**Interfaces:**
- Consumes: `Kind`, `Basis`, `Lang`, `SourceRow` (Task 3).
- Produces:
  - `#[derive(Deserialize)] #[serde(rename_all = "camelCase")] pub struct SubmissionForm { kind: String, title: String, existing_entry: Option<String>, claim: String, sources: Vec<SourceForm>, reasoning: Option<String>, credit: bool, name: Option<String>, email: Option<String>, age16: bool, licence: bool, privacy: bool, notice_version: String, licence_version: String, lang: String }`; `SourceForm { basis: String, citation: String, link: Option<String> }`.
  - `#[derive(Serialize)] pub struct FieldError { pub field: String, pub code: &'static str, #[serde(skip_serializing_if = "Option::is_none")] pub max: Option<usize> }`.
  - `pub struct CleanSubmission { pub kind: Kind, pub title: String, pub existing_entry: Option<String>, pub claim: String, pub sources: Vec<SourceRow>, pub reasoning: Option<String>, pub credit_name: Option<String>, pub email: Option<String>, pub lang: Lang }`.
  - `pub fn validate_form(form: SubmissionForm) -> Result<CleanSubmission, Vec<FieldError>>` (all errors, not the first).
  - `pub fn clean_text(raw: &str, max: usize, multiline: bool) -> Result<String, &'static str>` — NFC, `\r\n`→`\n`, trim; code `control_chars` for any control character other than `\n`/`\t` (and any `\n` when not multiline); `too_long` over `max` chars.
  - `pub fn check_name(raw: &str) -> Result<String, &'static str>`, `pub fn check_email(raw: &str) -> Result<String, &'static str>`, `pub fn has_html(text: &str) -> bool`, `pub fn links(text: &str) -> Vec<String>`, `pub fn check_answer(raw: &str) -> Result<String, &'static str>` (≤ 10,000, multiline, no HTML).
  - `pub const NOTICE_VERSION: &str = "2026-12-05"; pub const LICENCE_VERSION: &str = "2026-12-05";`
- Field names in errors: `kind`, `title`, `existingEntry`, `claim`, `sources`, `sources[i].basis`, `sources[i].citation`, `sources[i].link`, `reasoning`, `name`, `email`, `age16`, `licence`, `privacy`, `lang`. Codes: `required`, `too_long` (with `max`), `invalid`, `control_chars`, `html`, `https_only`, `link_required`, `sources_count`, `email`, `name`, `must_accept`, `notice_changed`.
- Rules beyond the limits: title and citation one line; `claim`, `title`, citations required and non-blank; `reasoning` optional (blank → `None`); links (`sources[i].link`, `existingEntry`) must start with `https://` and contain no whitespace; `basis = publication` requires a link (`link_required`); `name` required (`required`) only when `credit`, ignored otherwise; `email` optional; `age16`, `licence`, `privacy` must be true (`must_accept`); versions must equal the constants (`notice_changed` on field `privacy`); HTML in title, claim, citation or reasoning → `html`.
- Name rule (spec §5.4): ≤ 80 chars; only letters, combining marks, digits, spaces and `.` `'` `’` `-`; no run of more than 4 digits; no `@`; nothing URL-like (contains `http`, `www.`, or a `.` followed by two or more letters and then a space or the end).
- Email rule: ≤ 254, one `@`, local part 1–64 chars, domain has a `.` and no spaces.
- HTML rule: `<` followed by an ASCII letter, `/` + letter, or `!`, outside inline code spans (backticks) and fenced code blocks.

- [ ] **Step 1: Write the failing tests**

```rust
#[test]
fn limits_count_characters_not_bytes() {
   assert!(clean_text(&"א".repeat(120), 120, false).is_ok());
   assert_eq!(clean_text(&"א".repeat(121), 120, false), Err("too_long"));
   assert_eq!(clean_text("e\u{301}", 1, false).unwrap(), "é"); // NFC first, then count
   assert_eq!(clean_text("a\r\nb", 10, true).unwrap(), "a\nb");
   assert_eq!(clean_text("a\nb", 10, false), Err("control_chars"));
   assert_eq!(clean_text("a\u{7}b", 10, true), Err("control_chars"));
}

#[test]
fn every_field_error_is_reported_at_once() {
   // form: title 121 chars, no sources, credit true without name, privacy false, sources[0] missing when 9 rows given -> pick one form per case
   let errors = validate_form(bad_form()).unwrap_err();
   assert!(errors.iter().any(|e| e.field == "title" && e.code == "too_long" && e.max == Some(120)));
   assert!(errors.iter().any(|e| e.field == "name" && e.code == "required"));
   assert!(errors.iter().any(|e| e.field == "privacy" && e.code == "must_accept"));
   assert!(errors.iter().any(|e| e.field == "sources" && e.code == "sources_count"));
}

#[test]
fn a_publication_needs_an_https_link() // basis "publication" without link -> sources[0].link link_required; "http://wol.jw.org/x" -> https_only

#[test]
fn names_follow_the_rule() {
   for ok in ["Anna Maria", "J.R.R. Tolkien", "O'Brien", "Jean-Luc", "Luca 2024", "Zoë"] { assert!(check_name(ok).is_ok(), "{ok}"); }
   for bad in ["visit spam.com", "a@b", "John 12345", "http x", "www.x", "Anna <3"] { assert_eq!(check_name(bad), Err("name"), "{bad}"); }
   assert_eq!(check_name(&"a".repeat(81)), Err("too_long"));
}

#[test]
fn html_is_found_outside_code_only() {
   assert!(has_html("a <b>bold</b>"));
   assert!(has_html("</script>"));
   assert!(!has_html("use `<div>` here"));
   assert!(!has_html("x < 5 and y>3"));
   assert!(!has_html("```\n<div>\n```"));
}

#[test]
fn an_old_notice_version_asks_for_a_reload() // notice_version "2026-01-01" -> FieldError { field: "privacy", code: "notice_changed" }
```

- [ ] **Step 2: Run them and see them fail** — `cargo test -p bibliamap-submissions --offline validate` → FAIL.
- [ ] **Step 3: Implement** `src/validate.rs`.
- [ ] **Step 4: Run the checks** — PASS; fmt, clippy exit 0.
- [ ] **Step 5: Commit** — `git commit -m "feat(submissions): validate form fields, names, emails and HTML"`.

---

### Task 5: Anti-spam layers

**Files:**
- Create: `src/ratelimit.rs`, `src/challenge.rs`, `src/spam.rs`
- Modify: `src/lib.rs` (`AppState::new` creates `RateLimiter` and `UsedChallenges`; accessors `state.limits()`, `state.challenges()`)
- Test: unit tests in each module

**Interfaces:**
- Consumes: `crypto::{hmac_hex, sha256_hex, ct_eq}`, `validate::{CleanSubmission, links}`.
- Produces:
  - `pub struct Rule { pub name: &'static str, pub limit: u32, pub window: i64 }`; constants `SUBMIT_HOUR (3, 3600)`, `SUBMIT_DAY (10, 86400)`, `CHALLENGE (30, 3600)`, `RECEIPT (30, 3600)`, `CONTRIBUTORS (120, 3600)`, `LOGIN_FAILURES (5, 900)`, `FORGOT (3, 3600)`.
  - `RateLimiter::default()`; `hit(&self, rule: &Rule, key: &str, now: i64) -> Result<(), u64>` (counts; `Err(seconds until the window ends)` when over); `peek(&self, rule, key, now) -> Result<(), u64>` (does not count; `Err` once the key's count in the current window is `>= limit`, so after 5 `LOGIN_FAILURES` hits the 6th login attempt is refused — Task 9 relies on this threshold); `prune(&self, now)`.
  - `pub fn client_key(headers: &HeaderMap, peer: Option<IpAddr>) -> String`: the rightmost `X-Forwarded-For` value if it parses as an IP, else `peer`, else `"unknown"`; IPv4 as is; IPv6 as its `/64` prefix (`"2001:db8:1:2::/64"`). Handlers read `peer` from the `ConnectInfo<SocketAddr>` request extension when present (`main.rs` serves with `into_make_service_with_connect_info`).
  - `#[derive(Serialize)] #[serde(rename_all = "camelCase")] pub struct Challenge { pub algorithm: &'static str /* "SHA-256" */, pub challenge: String, pub max_number: u32, pub salt: String, pub signature: String }`; `#[derive(Clone, Debug, Deserialize)] pub struct PowSolution { pub algorithm: String, pub challenge: String, pub number: u64, pub salt: String, pub signature: String }`.
  - `pub fn issue(secret: &[u8], max_number: u32, now: i64) -> Challenge`: `salt = "<now>.<24 hex random>"`, secret number uniform in `0..=max_number`, `challenge = sha256_hex(salt + decimal(number))`, `signature = hmac_hex(secret, challenge)` (ALTCHA v1 shape, solved in the browser by Task 12).
  - `pub enum PowCheck { Ok { issued_at: i64 }, Invalid, Expired }`; `pub fn verify(secret: &[u8], sol: &PowSolution, now: i64) -> PowCheck` — signature, hash, `issued_at` from the salt; `Expired` when `now - issued_at > 7200`.
  - `UsedChallenges::default()`; `first_use(&self, challenge: &str, now: i64) -> bool` (remembers for 7,200 s, prunes on insert).
  - `pub struct Verdict { pub score: u32, pub reasons: Vec<String>, pub spam: bool }`; `pub const THRESHOLD: u32 = 3`; `pub const KNOWN_HOSTS: &[&str] = &["wol.jw.org", "www.jw.org", "jw.org", "wikipedia.org"]` (a host matches itself or any subdomain); `pub fn score(clean: &CleanSubmission, site_host: &str, duplicate_body: bool) -> Verdict`; `pub fn body_hash(clean: &CleanSubmission) -> String` = `sha256_hex(claim + "\n" + reasoning)`.
- Score: +1 per distinct link host outside `KNOWN_HOSTS` and `site_host` (reason `unknown host <host>`); +1 per `http://` link (`plain http link`); +3 when more than 10 links in all text and source links (`too many links`); +3 when `duplicate_body` (`duplicate body`). `spam = score >= THRESHOLD`.

- [ ] **Step 1: Write the failing tests**

```rust
#[test]
fn the_rightmost_forwarded_address_is_the_key() {
   assert_eq!(client_key(&xff("1.2.3.4, 203.0.113.7"), None), "203.0.113.7");
   assert_eq!(client_key(&xff("2001:db8:1:2:3:4:5:6"), None), "2001:db8:1:2::/64");
   assert_eq!(client_key(&xff("2001:db8:1:2:ffff::1"), None), "2001:db8:1:2::/64");
   assert_eq!(client_key(&HeaderMap::new(), Some("10.0.0.9".parse().unwrap())), "10.0.0.9");
   assert_eq!(client_key(&xff("garbage"), None), "unknown");
}

#[test]
fn windows_count_and_reopen() {
   let rl = RateLimiter::default();
   for _ in 0..3 { assert!(rl.hit(&SUBMIT_HOUR, "k", 1000).is_ok()); }
   assert_eq!(rl.hit(&SUBMIT_HOUR, "k", 1000), Err(3600)); // window opened at 1000
   assert!(rl.hit(&SUBMIT_HOUR, "other", 1000).is_ok());
   assert!(rl.hit(&SUBMIT_HOUR, "k", 4600).is_ok());
}

#[test]
fn peek_never_counts_and_fails_at_the_limit() {
   let rl = RateLimiter::default();
   for _ in 0..10 { assert!(rl.peek(&SUBMIT_HOUR, "fresh", 1000).is_ok()); }
   for _ in 0..3 { assert!(rl.hit(&SUBMIT_HOUR, "fresh", 1000).is_ok()); } // the 10 peeks counted nothing
   assert!(rl.hit(&SUBMIT_HOUR, "fresh", 1000).is_err());
   for _ in 0..4 { rl.hit(&LOGIN_FAILURES, "acct", 1000).ok(); }
   assert!(rl.peek(&LOGIN_FAILURES, "acct", 1000).is_ok()); // 4 failures: still open
   rl.hit(&LOGIN_FAILURES, "acct", 1000).ok();
   assert!(rl.peek(&LOGIN_FAILURES, "acct", 1000).is_err()); // 5 failures: count >= limit
}

#[test]
fn a_solved_challenge_verifies_once_and_expires() {
   let c = issue(b"secret-secret-secret-secret-0123", 50, 1_000);
   let sol = brute_force(&c); // number in 0..=50 with sha256_hex(salt + n) == challenge
   assert!(matches!(verify(SECRET, &sol, 1_010), PowCheck::Ok { issued_at: 1_000 }));
   assert!(matches!(verify(SECRET, &sol, 1_000 + 7_201), PowCheck::Expired));
   assert!(matches!(verify(SECRET, &PowSolution { number: sol.number + 1, ..sol.clone() }, 1_010), PowCheck::Invalid));
   assert!(matches!(verify(b"another-secret-another-secret-01", &sol, 1_010), PowCheck::Invalid));
   let used = UsedChallenges::default();
   assert!(used.first_use(&sol.challenge, 1_010));
   assert!(!used.first_use(&sol.challenge, 1_011));
}

#[test]
fn scores_add_up_to_spam() {
   assert_eq!(score(&with_links(&["https://wol.jw.org/x", "https://en.wikipedia.org/y"]), "bibliamap.gabudev.cloud", false).score, 0);
   let v = score(&with_links(&["https://a.example/1", "https://b.example/2", "http://c.example/3"]), "bibliamap.gabudev.cloud", false);
   assert_eq!(v.score, 4); assert!(v.spam);
   assert!(score(&plain(), "bibliamap.gabudev.cloud", true).spam);
   assert_eq!(score(&with_links(&vec!["https://wol.jw.org/x"; 11]), "bibliamap.gabudev.cloud", false).score, 3);
}
```

- [ ] **Step 2: Run them and see them fail** — `cargo test -p bibliamap-submissions --offline ratelimit challenge spam` → FAIL.
- [ ] **Step 3: Implement** the three modules (in-memory `Mutex<HashMap<…>>` each).
- [ ] **Step 4: Run the checks** — PASS; fmt, clippy exit 0.
- [ ] **Step 5: Commit** — `git commit -m "feat(submissions): rate limits, client key, proof of work and spam score"`.

---

### Task 6: Email: Resend, templates, outbox

**Files:**
- Create: `src/mail/resend.rs`, `src/mail/templates.rs`, `src/mail/outbox.rs`
- Modify: `src/mail/mod.rs`, `src/lib.rs` (outbox wake `Arc<Notify>` in `AppState`), `src/main.rs` (`ResendMailer` unless `disabled`; spawn the worker inside the `serve` runtime — `main` stays synchronous and `--health`/`admin create` build no runtime)
- Test: unit tests in `templates.rs`, `tests/mail.rs`

**Interfaces:**
- Consumes: `Mailer`, `Email`, `MailError`, `AppState`, `Db`, tables, `Secret::new`, `Config::for_tests()` (`mail_to = "owner@example.test"`, `mail_from = "BibliaMap <bibliamap@example.test>"`), `TestApp::with_config` (Task 2); `Lang` (Task 3).
- Produces:
  - `ResendMailer::new(api_key: Secret, from: String, base_url: String) -> ResendMailer` (`base_url` is `https://api.resend.com` in `main.rs`; tests pass a local listener). `POST {base_url}/emails`, headers `Authorization: Bearer <key>`, `Idempotency-Key: <email.idempotency_key>`, `Content-Type: application/json`, body `{"from","to":[to],"subject","text"}`, 10 s timeout. 2xx → Ok; 429, 5xx, network → `Retry`; other 4xx → `Permanent`. Error strings carry the status code only (no address, no body).
  - `templates` (each returns `(subject, text)`; `link` values are built by callers from `PUBLIC_BASE_URL`): `new_submission(reference: &str, kind: Kind, title: &str, admin_url: &str)`; `contributor_answered(reference, admin_url)`; `reminder(reference, admin_url)`; `password_reset(reset_url)`; `question_for_you(reference, lang: Lang)`; `published(reference, lang: Lang)`.
  - `pub enum Recipient { Owner, Contributor, Admin }`; `outbox::enqueue(conn: &Connection, key: &str, submission_id: Option<i64>, recipient: Recipient, subject: &str, text: &str, now: i64) -> rusqlite::Result<()>` (ignores a duplicate `key`); `pub async fn deliver_due(state: &AppState) -> Delivery { sent: u32, retried: u32, failed: u32, skipped: u32, capped: u32 }`; `pub fn spawn_worker(state: AppState)` (every 60 s or on `state.wake_outbox()`); `pub async fn send_now(state: &AppState, recipient: Recipient, key: &str, subject: &str, text: &str) -> Result<(), MailError>` (used by password reset: not queued, counted against the cap, recorded as a sent row with no token in it — the row stores the subject and the text `"[reset link]"`).
  - Keys: `event-<event id>` for anything tied to an event; `reset-<reset_token hash prefix 16>` for resets.
- Delivery rules: the address is resolved at send time (`Owner` → `MAIL_TO`, `Admin` → the `admin` row's email, `Contributor` → `submission.email`; NULL → row marked `failed_at` with `last_error = "no address"`, counted `skipped`); before each send, rows with `sent_at` in the current UTC day ≥ `global_daily_limit` → stop (`capped`); `Retry` → `attempts += 1`, `next_attempt_at = now + min(60 × 2^(attempts−1), 21600)`, `failed_at` after 12 attempts; `Permanent` → `failed_at`.
- One send path for the cap: `send_now` and `deliver_due` share private helpers in `outbox.rs` — `fn cap_reached(conn: &Connection, cfg: &Config, now: i64) -> rusqlite::Result<bool>` (rows with `sent_at` in the current UTC day ≥ `global_daily_limit`, both kinds of mail counted alike) and `fn record_sent(…)` (marks the queued row sent, or inserts the reset's sent row) — so the cap cannot drift between the two paths. No duplicated count, send or record logic.

Exact texts (`{r}` reference, `{k}` kind, `{t}` title, `{u}` link):

| Template | Subject | Text |
| --- | --- | --- |
| new_submission | `[BibliaMap] New submission {r} ({k})` | `Reference: {r}\nKind: {k}\nTitle: {t}\n\n{u}\n` |
| contributor_answered | `[BibliaMap] Answer on {r}` | `The contributor answered on {r}.\n\n{u}\n` |
| reminder | `[BibliaMap] {r} untouched for 12 months` | `{r} has not moved for 12 months. It will be rejected as expired in 3 months unless you act.\n\n{u}\n` |
| password_reset | `[BibliaMap] Reset your admin password` | `Open this link within 30 minutes to choose a new password. It works once.\n\n{u}\n\nIf you did not ask for this, ignore this message.\n` |
| question_for_you EN | `A question about your submission {r}` | `There is a question about your submission {r}; open your link to read it and answer.\n\n{F}` |
| question_for_you IT | `Una domanda sulla tua proposta {r}` | `C'è una domanda sulla tua proposta {r}; apri il tuo link per leggerla e rispondere.\n\n{F}` |
| published EN | `Your research {r} is on the timeline` | `Your research {r} is on the timeline. Thank you!\nOpen the private link you kept to see the entries it became.\n\n{F}` |
| published IT | `La tua ricerca {r} è nella linea del tempo` | `La tua ricerca {r} è nella linea del tempo. Grazie!\nApri il link privato che hai conservato per vedere le voci in cui è stata inserita.\n\n{F}` |

`{F}` EN: `You receive this because you gave this address on the BibliaMap research form. It is deleted 90 days after our decision.\n`; IT: `Ricevi questo messaggio perché hai indicato questo indirizzo nel modulo di ricerca di BibliaMap. Viene cancellato 90 giorni dopo la nostra decisione.\n`. The title in `new_submission` is cut to 120 chars. Contributor emails contain no link (only the token's hash is stored, so the receipt URL cannot be rebuilt). **Spec deviation, accepted by the PM:** spec §5.6 asks for the "Published" email to carry a link to the receipt page, but spec §5.4 stores only the token's SHA-256, so the URL cannot be rebuilt; the "Published" email has no link and says "Open the private link you kept". Do not store tokens (or encrypted tokens) to work around this.

- [ ] **Step 1: Write the failing tests**

```rust
#[test]
fn contributor_emails_carry_no_content() {
   let (s, t) = question_for_you("RS-2026-0001", Lang::It);
   assert_eq!(s, "Una domanda sulla tua proposta RS-2026-0001");
   assert!(t.contains("RS-2026-0001") && !t.contains("http"));
   let (s, _) = published("RS-2026-0001", Lang::En);
   assert_eq!(s, "Your research RS-2026-0001 is on the timeline");
}

#[test]
fn the_owner_notice_has_reference_kind_title_and_link_only() {
   let (s, t) = new_submission("RS-2026-0001", Kind::Event, "Jehoiakim: start of reign", "https://x/api/admin/submissions/1");
   assert_eq!(s, "[BibliaMap] New submission RS-2026-0001 (event)");
   assert_eq!(t, "Reference: RS-2026-0001\nKind: event\nTitle: Jehoiakim: start of reign\n\nhttps://x/api/admin/submissions/1\n");
}

#[tokio::test]
async fn resend_gets_bearer_idempotency_key_and_text_only() {
   // ResendMailer::new(Secret::new("re_test"), "BibliaMap <bibliamap@example.test>".into(), <listener url>)
   // local axum listener on 127.0.0.1:0 records method, path, headers, JSON body; returns 200 {"id":"x"}
   assert_eq!(path, "/emails");
   assert_eq!(headers["authorization"], "Bearer re_test");
   assert_eq!(headers["idempotency-key"], "event-7");
   assert_eq!(body, json!({"from": "BibliaMap <bibliamap@example.test>", "to": ["owner@example.test"], "subject": "S", "text": "T"}));
   // listener answering 503 -> Err(MailError::Retry(_)); 422 -> Err(MailError::Permanent(_))
}

#[tokio::test]
async fn failed_sends_are_retried_with_backoff() {
   // enqueue one owner mail; mailer.fail_next(Retry); deliver_due -> retried 1, nothing sent; deliver_due again at once -> nothing due;
   // clock.advance(60); deliver_due -> sent 1; FakeMailer.sent()[0].to == "owner@example.test", idempotency_key == "event-1"
}

#[tokio::test]
async fn the_daily_cap_holds_mail_until_the_next_utc_day() {
   // TestApp::with_config(Config { global_daily_limit: 2, ..Config::for_tests() }); enqueue 3; deliver_due -> sent 2, capped 1; clock.set(1_796_515_200 /* 2026-12-06T00:00Z */); deliver_due -> sent 1
}

#[tokio::test]
async fn a_reset_mail_counts_against_the_same_cap() // global_daily_limit 2; send_now(Recipient::Owner, …) once -> Ok; enqueue 2; deliver_due -> sent 1, capped 1

#[tokio::test]
async fn a_removed_contributor_address_skips_the_mail() // contributor row with email NULL -> skipped 1, FakeMailer.sent() empty
```

- [ ] **Step 2: Run them and see them fail** — `cargo test -p bibliamap-submissions --offline mail` → FAIL.
- [ ] **Step 3: Implement** the three modules and the `main.rs` wiring.
- [ ] **Step 4: Run the checks** — PASS; fmt, clippy exit 0.
- [ ] **Step 5: Commit** — `git commit -m "feat(submissions): Resend mailer, text templates and retrying outbox"`.

---

### Task 7: Public submit API

**Files:**
- Create: `src/api/mod.rs`, `src/api/submit.rs`
- Modify: `src/http.rs` (`ApiError`), `src/lib.rs` (routes), `tests/common/mod.rs` (helpers `valid_form() -> Value` with credit name "Anna" and email "anna@example.test", `solve(&Value) -> Value`, `submit(form)`, `submit_from(form, ip: &str)`, `submit_with(&solution, form)`, `count(table) -> i64`, `post_raw(uri, bytes: Vec<u8>)` — see the helper rules below)
- Test: `tests/submit.rs`, plus a cross-check in `tests/submit.rs` against `frontend/src/submissions/versions.ts` (written in Task 12; until then the test is `#[ignore = "versions.ts arrives in Task 12"]` and Task 12 removes the attribute)

**Interfaces:**
- Consumes: Tasks 2–6: `Db::call` (generic over the error, so store calls return `StoreError` straight through; `StoreError` → `ApiError::Internal`), `Config::for_tests()` (`pow_max_number = 50`, `mail_to = "owner@example.test"`), `NewSubmission` with `pub` fields, `PowSolution: Clone`.
- Produces:
  - `pub enum ApiError { Fields(Vec<FieldError>), RateLimited(u64), NotFound, Internal }` → 422 `{"errors":[…]}`; 429 with `Retry-After: <secs>` and `{"errors":[{"field":"","code":"rate_limited"}]}`; 404 `{"errors":[{"field":"","code":"not_found"}]}`; 500 `{"errors":[{"field":"","code":"server"}]}` (logs the cause without request data). A JSON body that does not parse → 422 `{"errors":[{"field":"","code":"invalid"}]}`, **except** a `JsonRejection` whose status is 413: when a request has no `Content-Length` (chunked bodies, `Body::from` in tests), `RequestBodyLimitLayer` cannot answer 413 up front and the overrun surfaces as that rejection; it must answer 413 like the layer does (Review Focus 2: the form shows "too long", not a blank failure). Map on the rejection's status, not with a blanket 422.
  - Test helpers (in `tests/common/mod.rs`, used again by Tasks 8, 10 and 11, which need several normal rows per test): `valid_form()` makes the claim unique per call (a process-wide counter in the text), so repeated fixture rows never score `duplicate body` and turn into `spam`; `submit(form)` uses a fresh client IP per call (`X-Forwarded-For` from a counter, e.g. `198.51.100.<n>`), so fixture rows never hit the 3/hour limit; `submit_from(form, ip)` is for tests that pass the IP. `post_raw` does not set `Content-Length`, so the 413-from-the-extractor path is exercised.
  - `GET /api/submissions/challenge` → 200 `Challenge` (rate `CHALLENGE`).
  - `POST /api/submissions` with `SubmitRequest { #[serde(flatten)] form: SubmissionForm, website: Option<String>, pow: PowSolution }` → 202 `{"reference":"RS-2026-0001","token":"<43 chars>"}`.
- Order of checks: rate `SUBMIT_HOUR` then `SUBMIT_DAY` (429); parse (422 `invalid`); `validate_form` (422 fields); `verify` → `Invalid` 422 `{field:"pow",code:"pow"}`, `Expired` 422 `{field:"pow",code:"reload"}`; `first_use` false → 422 `reload`; honeypot `website` non-empty → state `spam` (reason `honeypot`); `now - issued_at < 5` → `spam` (`too fast`); `spam::score` with `duplicate_body` = a non-withdrawn row with the same `body_hash` and `created_at` within 30 days; `ip_hash = hmac_hex(<today's ip_key>, client_key)` (the `ip_key` row for today is created on first use with 32 random bytes); insert; `reasoning` is stored in `body`; for non-spam, enqueue `new_submission` to `Owner` keyed `event-<event id>` and wake the outbox. Spam answers 202 exactly like a success. The contributor's email gets nothing at this point.

- [ ] **Step 1: Write the failing tests** (`TestApp`; `valid_form()` builds a complete body; `solve(&challenge)` brute-forces with `pow_max_number = 50`; the clock is advanced 10 s between challenge and submit unless the test says otherwise)

```rust
#[tokio::test]
async fn a_valid_submission_is_stored_and_the_owner_notified() {
   let res = app.submit(valid_form()).await;
   assert_eq!(res.status, 202);
   assert_eq!(res.json()["reference"], "RS-2026-0001");
   assert_eq!(res.json()["token"].as_str().unwrap().len(), 43);
   deliver_due(&app.state).await;
   let sent = app.mailer.sent();
   assert_eq!(sent.len(), 1);
   assert_eq!(sent[0].to, "owner@example.test");
   assert!(!sent[0].text.contains("anna@example.test") && !sent[0].text.contains("Anna")); // email and name never in the notice
}

#[tokio::test]
async fn the_honeypot_answers_like_success_and_emails_nobody() // website = "x" -> 202 with reference; row state "spam"; outbox empty

#[tokio::test]
async fn filling_under_5_seconds_is_spam() // clock +4 s -> 202, state "spam", spam_reasons contains "too fast"

#[tokio::test]
async fn an_old_challenge_asks_for_a_reload() // clock +7_201 s -> 422 errors[0] == {field:"pow", code:"reload"}

#[tokio::test]
async fn a_challenge_is_used_once() {
   let first = app.submit_with(&solution, valid_form()).await;
   let second = app.submit_with(&solution, valid_form()).await;
   assert_eq!(first.status, 202);
   assert_eq!(second.status, 422);
   assert_eq!(second.json()["errors"][0]["code"], "reload");
   assert_eq!(app.count("submission"), 1);
}

#[tokio::test]
async fn the_fourth_submission_in_an_hour_waits() {
   // submit_from(…, "203.0.113.7") 3 x 202; 4th -> 429, retry-after == 3600 minus the seconds since the first; from 203.0.113.8 -> 202
}

#[tokio::test]
async fn fixture_rows_stay_normal() // submit(valid_form()) 4 times in one TestApp -> 4 x 202, every row state "received" (unique claims, fresh IPs)

#[tokio::test]
async fn field_errors_come_back_together() // title 121 chars + privacy false -> 422 with both errors, max 120

#[tokio::test]
async fn a_full_form_in_hebrew_fits_the_body_limit() {
   // every text field at its limit in Hebrew letters (2 bytes each), 8 sources with 500-char ASCII https links, 254-char email
   assert!(serde_json::to_vec(&body).unwrap().len() < 32 * 1024);
   assert_eq!(app.submit(body).await.status, 202);
}

#[tokio::test]
async fn bodies_over_32_kib_are_refused() // POST /api/submissions with 32 * 1024 + 1 bytes of JSON: via post_raw (no Content-Length) -> 413, never 422; with a Content-Length header -> 413

#[tokio::test]
async fn ip_is_stored_only_as_a_daily_keyed_hash() // submit_from(…, "203.0.113.7"); row.ip_hash is 64 hex chars and != sha256_hex("203.0.113.7"); no column contains "203.0.113.7"

#[test]
#[ignore = "versions.ts arrives in Task 12"]
fn frontend_versions_match_the_service() // reads ../../frontend/src/submissions/versions.ts; both constants appear as '2026-12-05'
```

- [ ] **Step 2: Run them and see them fail** — `cargo test -p bibliamap-submissions --offline --test submit` → FAIL.
- [ ] **Step 3: Implement** `api/submit.rs` and the routes.
- [ ] **Step 4: Run the checks** — PASS; fmt, clippy exit 0.
- [ ] **Step 5: Commit** — `git commit -m "feat(submissions): challenge and submit endpoints with all spam layers"`.

---

### Task 8: Receipt, contributors and privacy-contact APIs

**Files:**
- Create: `src/api/receipt.rs`, `src/api/public.rs`
- Modify: `src/lib.rs` (routes)
- Test: `tests/receipt.rs`, `tests/public.rs`

**Interfaces:**
- Consumes: `store::*`, `validate::{check_name, check_email, check_answer}`, `outbox::enqueue`, templates, `RECEIPT`, `CONTRIBUTORS`; test helpers `valid_form()` (unique claim per call) and `submit`/`submit_from` (fresh client IP per call unless given) from Task 7, so several rows per test stay normal (not `spam`, no 429).
- Produces (all receipt routes rate `RECEIPT`; 404 `not_found`, same body for all, **only when no row has that `receipt_hash`**: an unknown token, a withdrawn or erased one, or one whose hash retention removed. A row whose content was purged (`content_purged_at` set) but whose `receipt_hash` remains still answers 200, with the purged content null (`title: null`, `questions: []`; `reference`, `kind`, `state`, `credit` kept) — spec §5.8: the contributor keeps control of the credited name after the content purge; Task 11's `a_credited_name_outlives_the_content` relies on this):
  - `GET /api/receipt/{token}` → `{"reference","createdAt":"2026-12-05","title":string|null,"kind","state":<public state>,"questions":[{"at":"2026-12-05","author":"owner"|"contributor","text"}],"publishedEntries":[ids],"credit":{"credited":bool,"name":string|null,"proposedName":string|null},"hasEmail":bool}`. `name` is the approved name (shown to its owner even before publication); `publishedEntries` is `[]` unless `published`.
  - `POST /api/receipt/{token}/answer {"text"}` → 200 receipt JSON. Only in `needs_info` (else 422 `{field:"text",code:"not_allowed"}`); adds a contributor question, moves to `in_review` (actor Contributor), enqueues `contributor_answered` to Owner.
  - `POST /api/receipt/{token}/credit {"credited":false}` → name, proposed name cleared and `credited = 0` at once. `{"credited":true,"name":"…"}` → `check_name`; creates the credit row if missing (`name` NULL, `proposed_name` = name, `credited = 1`, new id written to `submission.contributor_id`) or, on an existing row, sets `proposed_name` = name **and `credited = 1`** (so a name removed earlier and added again can be shown). The name stays hidden until the owner approves it, because `/api/contributors` requires `name` not NULL (spec §5.4: "add or change it as a proposed name that the owner approves"). Logs a `credit` event. Returns the receipt JSON.
  - `POST /api/receipt/{token}/email {"email":string|null}` → set (`check_email`) or clear; logs an `email` event; 200 with the receipt JSON (same shape as `answer` and `credit`; Task 12's `changeEmail` expects a `Receipt`).
  - `POST /api/receipt/{token}/withdraw {}` → `store::withdraw(…, Actor::Contributor, …)`; 200 `{"withdrawn":true}` (also for spam).
  - `GET /api/contributors?ids=c_a,c_b` (rate `CONTRIBUTORS`; at most 100 ids; malformed ids ignored) → 200 `{"c_a":"Name"}` for credits with `credited = 1`, `name` not NULL, submission state `published`; `Cache-Control: public, max-age=600`.
  - `GET /api/privacy-contact` → `{"controller": CONTROLLER_NAME, "contact": PRIVACY_CONTACT}`, `Cache-Control: public, max-age=3600`.

- [ ] **Step 1: Write the failing tests**

```rust
#[tokio::test]
async fn the_receipt_shows_spam_as_sent() // spam row -> GET receipt state == "received"

#[tokio::test]
async fn the_receipt_is_private_and_uncached() {
   let res = app.get(&format!("/api/receipt/{token}")).await;
   assert_eq!(res.headers["cache-control"], "no-store");
   assert_eq!(res.headers["referrer-policy"], "no-referrer");
   assert_eq!(res.headers["x-robots-tag"], "noindex");
   assert_eq!(app.get("/api/receipt/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA").await.status, 404);
}

#[tokio::test]
async fn an_answer_moves_back_to_review_and_tells_the_owner() {
   // owner moves to in_review then needs_info with a question (store calls); POST answer {"text":"Jer 52:31"}
   assert_eq!(res.json()["state"], "in_review");
   assert_eq!(res.json()["questions"][1]["author"], "contributor");
   // deliver_due -> one owner mail, subject "[BibliaMap] Answer on RS-2026-0001", text without "Jer 52:31"
   // a second answer now -> 422 code "not_allowed"
}

#[tokio::test]
async fn a_name_is_public_only_when_published_and_approved() {
   // submit with credit name "Anna": contributors?ids=<cid> -> {} while received
   // move to published -> {"<cid>":"Anna"}
   // POST credit {"credited":true,"name":"Anna B."} -> still {"<cid>":"Anna"}, receipt credit.proposedName == "Anna B."
   // POST credit {"credited":false} -> {} at once
   // POST credit {"credited":true,"name":"Anna C."} -> receipt credit.credited == true, proposedName "Anna C."; contributors still {} (name NULL until approved)
   // owner approval (store: name <- proposed) -> {"<cid>":"Anna C."}
   assert_eq!(res.headers["cache-control"], "public, max-age=600");
}

#[tokio::test]
async fn changing_the_email_returns_the_receipt() // POST email {"email":"new@example.test"} -> 200, json()["hasEmail"] == true, json()["reference"] present; {"email":null} -> 200, hasEmail false

#[tokio::test]
async fn a_purged_receipt_still_answers() // published row, store::purge_content -> GET receipt 200, title null, questions [], state "published", credit kept

#[tokio::test]
async fn contributors_ignores_bad_and_unknown_ids() // ids=c_zzzzzzzzzz,DROP,c_ -> 200 {}

#[tokio::test]
async fn withdraw_ends_the_link_and_the_credit() // withdraw -> 200; GET receipt -> 404; contributors -> {}

#[tokio::test]
async fn privacy_contact_comes_from_the_environment() // {"controller":"Test Controller","contact":"privacy@example.test"}
```

- [ ] **Step 2: Run them and see them fail** — `cargo test -p bibliamap-submissions --offline --test receipt --test public` → FAIL.
- [ ] **Step 3: Implement** `api/receipt.rs` and `api/public.rs`.
- [ ] **Step 4: Run the checks** — PASS; fmt, clippy exit 0.
- [ ] **Step 5: Commit** — `git commit -m "feat(submissions): receipt actions, live contributor names, privacy contact"`.

---

### Task 9: Admin account, login, sessions, password reset

**Files:**
- Modify: root `Cargo.toml` (pins `argon2`), `src/main.rs` (`admin create`)
- Create: `src/admin/mod.rs`, `src/admin/auth.rs`, `src/admin/html.rs`, `src/admin/admin.css`
- Modify: `tests/common/mod.rs` (helpers `post_form_with_origin`, `login() -> (cookie, csrf)`, `admin_get(uri)`)
- Test: `tests/admin_auth.rs`, unit tests in `html.rs`

**Interfaces:**
- Consumes: `crypto`, `RateLimiter` (`LOGIN_FAILURES`, `FORGOT`; `peek` is `Err` once a key has `>= limit` hits), `outbox::send_now`, `templates::password_reset`; `Config::for_tests()` (`public_base_url = "https://bibliamap.example.test"`, `admin_email = "admin@example.test"`).
- Produces:
  - `pub fn create_admin(conn: &Connection, email: &str, password: &str) -> Result<(), AdminError>` (argon2id default params; password ≥ 12 chars; replaces the single row); CLI `bibliamap-submissions admin create [--email <addr>]` (email defaults to `ADMIN_EMAIL`; password = one line of stdin, trailing newline stripped; the deploy docs show `read -rs PW && printf '%s\n' "$PW" | bibliamap-submissions admin create` so it is never echoed or put in shell history); needs only `DATABASE_PATH` (and `ADMIN_EMAIL` when `--email` is absent); runs synchronously with no tokio runtime (`main` stays synchronous; only `serve` builds a runtime, Task 2).
  - `pub struct AdminSession { pub id_hash: String, pub csrf: String }` extractor: reads cookie `__Host-bm_admin`, looks up `hmac_hex(SESSION_SECRET, id)`, rejects when `now - last_seen_at > 43_200` or `now - created_at > 604_800`, updates `last_seen_at`; `csrf = hmac_hex(SESSION_SECRET, "csrf:" + id)`. Without a valid session a GET gets the login redirect (or the hop below), a POST gets 403.
  - `pub fn check_post(headers: &HeaderMap, cfg: &Config, form_csrf: Option<&str>, session: Option<&AdminSession>) -> Result<(), StatusCode>`: `Origin` must equal the origin of `PUBLIC_BASE_URL` (missing → 403); with a session, `ct_eq(csrf, form_csrf)`.
  - `html::escape(s: &str) -> String` (`& < > " '`); `html::page(title: &str, body: &str) -> Response` (doctype, `lang="en"`, `<link rel="stylesheet" href="/api/admin/admin.css">`, header `Content-Security-Policy: default-src 'none'; form-action 'self'; style-src 'self'; frame-ancestors 'none'; base-uri 'none'`); `GET /api/admin/admin.css` (`include_str!`).
  - Routes: `GET/POST /api/admin/login` (form `email`, `password`, `next`), `POST /api/admin/logout`, `GET/POST /api/admin/forgot` (form `email`), `GET/POST /api/admin/reset/{token}` (form `password`, `password2`).
- Login: rate `LOGIN_FAILURES` checked with `peek` for both `ip:<client key>` and `account` before verifying (`peek` fails once 5 failures are counted, so the 6th attempt is refused); a failure `hit`s both; locked → 429 page "Too many attempts. Wait 15 minutes."; an unknown email is verified against a fixed dummy hash (same time). Success: new session (32 random bytes), `Set-Cookie: __Host-bm_admin=<id>; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=604800`, 303 to `next` if it starts with `/api/admin/` (else `/api/admin/`).
- Forgot: rate `FORGOT` per IP; always the same page ("If this is the admin address, a link is on its way."); on match, a reset token (30 min) and `send_now(Recipient::Admin, …)` with `{PUBLIC_BASE_URL}/api/admin/reset/<token>`. Reset: token must be unexpired and unused; sets the password, marks it used, deletes every session.
- **Cross-site hop:** a GET under `/api/admin/` (not login, forgot, reset, css) without a session cookie, with `Sec-Fetch-Site: cross-site` and without `hop=1` in the query → 200 page with `<meta http-equiv="refresh" content="0;url=<same path>?hop=1">` and a link to it; with `hop=1` or any other `Sec-Fetch-Site` → 303 to `/api/admin/login?next=<path>`.
- **Where the gate lives:** the session check and the hop run as middleware over the whole `/api/admin` nest **including its fallback** (everything except login, forgot, reset and `admin.css`), not per handler, so a GET to a path that has no route yet (`/api/admin/submissions/1` before Task 10) still gets the hop or the login redirect, and a POST without a session gets 403. This task also adds a minimal `GET /api/admin/` (a page "Submissions" with a logout form) that Task 10 replaces. The tests `a_cross_site_open_gets_one_same_site_hop` and `sessions_end_after_12_idle_hours_or_7_days` must reach green in this task with no Task 10 route (Review Focus 1 is pinned here).
- `admin.css`: plain, accessible, light/dark; custom properties copied verbatim from `frontend/src/styles/tokens.css` (`--bg`, `--surface`, `--ink`, `--line`, `--accent`, `--on-accent`, `--danger`, `--danger-soft`, `--focus-ring`, `--font-sans`, `--font-mono`, `--radius-sm`, `--text-sm`, `--text-md`) with `color-scheme: light dark`; `--danger` only on `.danger` buttons; fonts fall back to system stacks (no font files).

- [ ] **Step 1: Write the failing tests**

```rust
#[test]
fn escape_covers_the_five_characters() {
   assert_eq!(escape(r#"<a href="x">'&'</a>"#), "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
}

#[test]
fn admin_css_uses_the_site_tokens() // every `--name: value;` in admin.css that tokens.css also declares has the identical value

#[tokio::test]
async fn login_sets_a_strict_host_cookie() {
   create_admin(…, "admin@example.test", "correct horse battery")
   let res = app.post_form_with_origin("/api/admin/login", &[("email","admin@example.test"),("password","correct horse battery"),("next","/api/admin/")]).await;
   assert_eq!(res.status, 303);
   let cookie = res.headers["set-cookie"].to_str().unwrap();
   for part in ["__Host-bm_admin=", "Path=/", "Secure", "HttpOnly", "SameSite=Strict", "Max-Age=604800"] { assert!(cookie.contains(part)); }
}

#[tokio::test]
async fn five_failures_lock_the_account_for_15_minutes() {
   // 5 wrong passwords from 203.0.113.7 -> 200 login page each; 6th with the right password -> 429; from 203.0.113.8 right password -> 429 (account lock)
   // clock.advance(900) -> 303
}

#[tokio::test]
async fn posts_need_origin_and_csrf() {
   // logged in: POST /api/admin/logout without Origin -> 403; Origin "https://evil.example" -> 403; right Origin, wrong csrf -> 403; right both -> 303
}

#[tokio::test]
async fn sessions_end_after_12_idle_hours_or_7_days() // logged in: GET /api/admin/ -> 200 (the minimal page); advance 43_201 -> GET /api/admin/ is 303 to login; active every 11 h for 7 days + 1 s -> 303

#[tokio::test]
async fn forgot_answers_the_same_and_the_link_works_once() {
   // POST forgot "nobody@example.test" and "admin@example.test": identical status and body; only the second sends (FakeMailer 1 mail to admin@example.test)
   // link from the mail -> GET 200 form; POST new password -> 303 login; same link again -> 404 page; old password fails, new works
   // clock +1_801 before use -> 404 page
}

#[tokio::test]
async fn a_cross_site_open_gets_one_same_site_hop() {
   let res = app.get_with("/api/admin/submissions/1", &[("sec-fetch-site", "cross-site")]).await;
   assert_eq!(res.status, 200);
   assert!(res.text().contains(r#"content="0;url=/api/admin/submissions/1?hop=1""#));
   let res = app.get_with("/api/admin/submissions/1?hop=1", &[("sec-fetch-site", "same-origin")]).await;
   assert_eq!(res.status, 303);
   assert_eq!(res.headers["location"], "/api/admin/login?next=%2Fapi%2Fadmin%2Fsubmissions%2F1");
}

#[tokio::test]
async fn next_never_leaves_the_admin_area() // next "https://evil.example/" or "//evil.example" -> 303 to "/api/admin/"

#[test]
fn admin_create_reads_the_password_from_stdin() // run the binary: `admin create --email admin@example.test` with DATABASE_PATH in a tempdir, stdin "correct horse battery\n" -> exit 0; admin row exists; "short\n" -> exit 1, stderr mentions "at least 12 characters"
```

- [ ] **Step 2: Run them and see them fail** — `cargo test -p bibliamap-submissions --offline --test admin_auth` → FAIL.
- [ ] **Step 3: Add the dependencies and implement.** Add the `argon2` pin; build with `--offline`. Implement `admin/auth.rs`, `admin/html.rs`, `admin.css`, the CLI.
- [ ] **Step 4: Run the checks** — PASS; fmt, clippy exit 0.
- [ ] **Step 5: Commit** — `git commit -m "feat(submissions): admin account, login, sessions and password reset"`.

---

### Task 10: Admin pages

**Files:**
- Create: `src/admin/pages.rs`
- Modify: `src/admin/mod.rs` (routes; replaces Task 9's minimal `GET /api/admin/`), `src/store.rs` (`reissue_receipt`)
- Test: `tests/admin_pages.rs`

**Interfaces:**
- Consumes: `AdminSession`, `check_post`, `html::{escape, page}`, and the session gate and cross-site hop that Task 9 already runs as middleware over the whole `/api/admin` nest (new routes sit behind it; do not re-implement it) (Task 9); `store::*` (`withdraw` skips `can_move` and works for `Actor::Owner` from any state; `add_question(Owner)` always sets `updated_at = now`), `can_move`, `crypto::{random_token, sha256_hex}` (Task 3); `validate::{check_name, clean_text}`; outbox and templates (Task 6); test helpers `valid_form()`/`submit` (unique claim and fresh IP per call, Task 7) so several rows per test stay normal.
- Produces (every POST checks `check_post` and answers 303 back to the page, except `…/receipt-link`, which answers 200; every page lists only escaped text):
  - `GET /api/admin/?state=<state>` — default shows `received`, `in_review`, `needs_info`, `accepted`; a link per state with its count; rows: reference, created date, kind, title (or "content erased"), state, "mail failed" when an outbox row of it has `failed_at` and `last_error` is not `no address`.
  - `GET /api/admin/submissions/{id}` — every field as escaped text; sources as a table with `https` links (`rel="noreferrer noopener"`, `target` absent); reasoning and questions in `<pre>`; spam score and reasons; the credit (id, name, proposed name) with a link to the credits page; the events list; move buttons for each `to` with `can_move(state, to, Owner)` **except `needs_info` and `published`** (the `spam` button has class `danger`); "Ask a question" (text box, in `in_review` or `needs_info`); "Mark published" (field `entries`, only in `accepted`); "Delete personal data" (class `danger`, any state); "New receipt link" (only while `receipt_hash` is not NULL); the ingest notes in a `<textarea readonly rows="16">`.
  - `POST /api/admin/submissions/{id}/move` (`to`, optional `reason` ≤ 600 stored as `reject_reason` for `rejected`): refuses (flash "not allowed", state unchanged) any `to` that `can_move` forbids **and** `to = needs_info` or `to = published` — spec §5.2 and §5.5 tie `needs_info` to asking a question and `published` to "Mark published with the entry ids", so those moves happen only through `…/question` and `…/publish`. `POST …/question` (`text` ≤ 10,000): `store::add_question(…, Actor::Owner, …)` (which sets `updated_at = now`, so a second question while already `needs_info` restarts the 60-day clock of Task 11), moves `in_review`→`needs_info` (stays if already `needs_info`), enqueues `question_for_you` to Contributor keyed `event-<id>` when an email exists; `POST …/publish` (`entries`: ids split on commas and whitespace, each `^[a-z0-9]+(-[a-z0-9]+)*$`, 1–50) stores `published_entries` JSON, moves to `published`, enqueues `published` to Contributor; `POST …/erase` → `store::withdraw(…, Actor::Owner, …)` (no `can_move` check inside `withdraw`, so it works from every state).
  - `POST /api/admin/submissions/{id}/receipt-link` (spec §5.4: a lost link is recovered only by the owner): `check_post` with Origin and CSRF like every POST; `store::reissue_receipt(conn, id, now) -> Result<Option<String>, StoreError>` (new in `store.rs`) makes a new 32-byte token (`random_token()`), replaces `receipt_hash` with its `sha256_hex` (the old link stops working), logs a `receipt` event (actor Owner), and returns the token; `None` (flash "not allowed", 303) when `receipt_hash` is NULL (withdrawn, erased or removed by retention: a link never comes back once the data is gone). On success the answer is a 200 admin page (not a redirect; `Cache-Control: no-store` from Task 2's headers) that shows `{PUBLIC_BASE_URL}/research/status/<token>` once in a read-only field for the owner to pass on through the privacy contact, with a link back to the submission. The token is never stored, logged or shown again.
  - `GET /api/admin/credits` — every credit: id, name, proposed name, credited, submission reference and state; `POST /api/admin/credits/{cid}/approve` (name ← proposed, proposed ← NULL; `credited` is already 1, set by Task 8 when the name was proposed), `…/refuse` (proposed ← NULL), `…/edit` (`name`, checked with `check_name`), `…/clear` (credited 0, name and proposed NULL). Each logs a `credit` event on its submission.
  - `pub fn ingest_notes(s: &Submission, credit: Option<&Credit>) -> String`, exactly:

```text
Research submission RS-2026-0001 (event), received 2026-12-05
Title: Jehoiakim: start of reign
Existing entry: none
Claim: …
Sources:
- [scripture] Jer 25:1
- [publication] it-1 p. 460 — https://wol.jw.org/…
Reasoning:
…
Credit: contributedBy = ["c_a1b2c3d4e5"]
Add every entry with review = "pending".
```

  (`Existing entry: <url>` when given; `Reasoning:` block omitted when empty; `Credit: none` when there is no credited credit row.)

- [ ] **Step 1: Write the failing tests** (`app.login()` returns the cookie and csrf)

```rust
#[tokio::test]
async fn submitted_markup_is_shown_as_text() {
   // submission whose reasoning is "<script>alert(1)</script>" in a code span and title "Tom & Jerry"
   let html = app.admin_get(&format!("/api/admin/submissions/{id}")).await.text();
   assert!(html.contains("&lt;script&gt;alert(1)&lt;/script&gt;") && !html.contains("<script>"));
   assert!(html.contains("Tom &amp; Jerry"));
   assert_eq!(res.headers["content-security-policy"], "default-src 'none'; form-action 'self'; style-src 'self'; frame-ancestors 'none'; base-uri 'none'");
}

#[tokio::test]
async fn only_allowed_moves_have_buttons_and_succeed() {
   // received: exactly one move button, to in_review; POST move to=published -> 303 and state still received (flash "not allowed")
   // in_review: move buttons exactly accepted, rejected, spam (no needs_info); POST move to=needs_info -> "not allowed", state in_review
   // accepted: move button exactly in_review (no published); POST move to=published -> "not allowed", state accepted
}

#[tokio::test]
async fn a_question_reaches_the_receipt_and_mails_no_text() {
   // in_review, contributor gave email: POST question "Which edition?" -> receipt state "needs_info", questions[0].text "Which edition?"
   // deliver_due -> 1 contributor mail, subject "A question about your submission RS-2026-0001", text without "Which edition?"
   // clock +100; POST question "And the page?" while needs_info -> state still needs_info, updated_at == the new now
}

#[tokio::test]
async fn publishing_records_entries_and_tells_the_contributor() {
   // accepted: POST publish entries="jehoiakim, fall-of-jerusalem" -> receipt publishedEntries ["jehoiakim","fall-of-jerusalem"], state "published"
   // entries="Bad Id" -> error shown, state unchanged
}

#[tokio::test]
async fn ingest_notes_carry_the_credit_id_and_never_the_name() {
   let notes = ingest_notes(&s, Some(&credit));
   assert!(notes.contains(r#"Credit: contributedBy = ["c_a1b2c3d4e5"]"#));
   assert!(!notes.contains("Anna"));
   assert!(notes.ends_with("Add every entry with review = \"pending\".\n"));
}

#[tokio::test]
async fn credits_page_approves_a_proposed_name() // proposed "Anna B." -> approve -> contributors?ids shows "Anna B." (published row)

#[tokio::test]
async fn delete_personal_data_leaves_a_tombstone() // erase on an in_review row -> list shows "content erased", state "withdrawn"; contributors -> {}

#[tokio::test]
async fn a_new_receipt_link_replaces_the_old_one() {
   // submit -> old token; POST /api/admin/submissions/{id}/receipt-link with Origin and csrf -> 200, page contains
   //   "https://bibliamap.example.test/research/status/<43 chars>" exactly once; that new token GET /api/receipt -> 200, old token -> 404
   // one event action "receipt", actor "owner"; no column contains the new token (receipt_hash == sha256_hex(new token))
   // same POST without csrf -> 403, receipt_hash unchanged
   // after erase: no "New receipt link" button; POST receipt-link -> 303 "not allowed", receipt_hash still NULL
}
```

- [ ] **Step 2: Run them and see them fail** — `cargo test -p bibliamap-submissions --offline --test admin_pages` → FAIL.
- [ ] **Step 3: Implement** `admin/pages.rs` and `store::reissue_receipt`.
- [ ] **Step 4: Run the checks** — PASS; fmt, clippy exit 0.
- [ ] **Step 5: Commit** — `git commit -m "feat(submissions): admin list, submission page, stages, questions, credits"`.

---

### Task 11: Maintenance: retention, stale items, backups

**Files:**
- Create: `src/tasks.rs`
- Modify: `src/main.rs` (spawn the hourly loop inside the `serve` runtime; `main` stays synchronous)
- Test: `tests/maintenance.rs`

**Interfaces:**
- Consumes: `store::{move_state, purge_content, log_event, StoreError}` (`StoreError::Db(#[from] rusqlite::Error)`; `purge_content` also clears `spam_reasons` and keeps `spam_score`; `insert_submission` sets `decided_at` on rows inserted as `spam`; an owner question sets `updated_at`), `Db::call` (generic over the error), `outbox::enqueue`, `templates::reminder`, `RateLimiter::prune` (`UsedChallenges` prunes itself on insert; nothing to call here); test helpers `valid_form()`/`submit` (unique claim and fresh IP per call, Task 7) so several normal rows per test never turn into `spam` or 429; Task 8's receipt rule: 404 only when no row has the `receipt_hash`, a content-purged row with its hash still answers 200.
- Produces:
  - `pub fn run_maintenance(conn: &mut Connection, cfg: &Config, now: i64) -> Result<Maintenance, StoreError>`; `pub struct Maintenance { pub content_purged: u32, pub emails_cleared: u32, pub ip_hashes_cleared: u32, pub no_answer: u32, pub reminded: u32, pub expired: u32, pub sessions_deleted: u32 }`.
  - `pub fn backup_if_due(conn: &Connection, dir: &Path, now: i64) -> rusqlite::Result<Option<PathBuf>>`: `VACUUM INTO '<dir>/submissions-YYYY-MM-DD.sqlite3'` when today's file is missing; deletes `submissions-*.sqlite3` files older than 7 days. `dir` = `<DATABASE_PATH parent>/backups`.
  - `pub fn spawn(state: AppState)`: every 3,600 s runs both, then `limits().prune(now)`.
- Rules, in this order, one transaction:
  1. `ip_hash` NULL where `created_at < now − 7 d`; `ip_key` rows older than 7 days deleted.
  2. `purge_content` (no state change): `spam` with `decided_at < now − 7 d`; `rejected` with `decided_at < now − 30 d`; `published` with `decided_at < now − 365 d`. For `spam` and `rejected` also delete the credit row and `receipt_hash`; for `published` keep both while the credit row has `credited = 1`.
  3. A content-purged `published` row whose credit is missing or not credited: delete the credit row and `receipt_hash`.
  4. `email` NULL where the state is a decision and `decided_at < now − 90 d`.
  5. `needs_info` with `updated_at < now − 60 d` → `rejected` (Actor System), `reject_reason = "no answer"`.
  6. `received`/`in_review`/`accepted` with `updated_at < now − 365 d` and `reminded_at` NULL → `reminded_at = now`, a `reminder` event, `templates::reminder` enqueued to Owner; with `reminded_at < now − 90 d` → `rejected` (System), `reject_reason = "expired"`. (`move_state` clears `reminded_at`, so any owner move restarts the clock.)
  7. Sessions past idle or absolute expiry; reset tokens expired or used; outbox rows with `sent_at < now − 2 d` (and `failed_at < now − 30 d`).

- [ ] **Step 1: Write the failing tests** (`D = 86_400`)

```rust
#[tokio::test]
async fn spam_and_rejected_content_goes_after_7_and_30_days() {
   // spam at t (honeypot submit: inserted as spam, decided_at == t); run at t + 7*D - 1 -> title kept; at t + 7*D + 1 -> title, claim, sources, body, spam_reasons NULL, receipt_hash NULL, state "spam", reference and spam_score kept
   // rejected: same at 30*D
}

#[tokio::test]
async fn a_credited_name_outlives_the_content() {
   // published with credit "Anna", decided at t; run at t + 365*D + 1 -> content NULL; receipt GET works (title null, state published); contributors -> {"c_…":"Anna"}
   // POST credit {"credited":false}; run again -> receipt 404; credit row gone
}

#[tokio::test]
async fn the_email_is_deleted_90_days_after_the_decision() // rejected at t with email; t + 90*D + 1 -> email NULL; an in_review row with email untouched

#[tokio::test]
async fn an_unanswered_question_closes_after_60_days() // needs_info since t; t + 60*D + 1 -> state "rejected", reject_reason "no answer", event actor "system"; a row asked again (owner question) at t + 30*D -> still needs_info at t + 60*D + 1

#[tokio::test]
async fn untouched_items_get_one_reminder_then_expire() {
   // received at t; t + 365*D + 1 -> reminded 1, one owner mail "[BibliaMap] RS-2026-0001 untouched for 12 months"; run again same time -> reminded 0
   // t + 455*D + 2 -> state "rejected", reject_reason "expired"
   // a row moved by the owner after the reminder -> not expired at t + 455*D + 2
}

#[tokio::test]
async fn ip_hashes_last_7_days() // t + 7*D + 1 -> ip_hash NULL; ip_key rows for days older than 7 days gone

#[test]
fn backups_are_daily_and_kept_7_days() // tempdir: first call writes submissions-2026-12-05.sqlite3, second call same day -> None; files dated 2026-11-27 and 2026-11-28 present -> the 11-27 one deleted, 11-28 kept (now = 2026-12-05T12:00Z)
```

- [ ] **Step 2: Run them and see them fail** — `cargo test -p bibliamap-submissions --offline --test maintenance` → FAIL.
- [ ] **Step 3: Implement** `src/tasks.rs`.
- [ ] **Step 4: Run the checks** — PASS; fmt, clippy exit 0.
- [ ] **Step 5: Commit** — `git commit -m "feat(submissions): hourly retention, stale moves, reminders and backups"`.

---

### Task 12: Frontend foundation: API client, proof of work, routes

**Files:**
- Create: `frontend/src/submissions/types.ts`, `api.ts`, `pow.ts`, `versions.ts`, `contributors.ts` (+ `api.test.ts`, `pow.test.ts`, `contributors.test.ts`)
- Create (placeholders filled by Tasks 13–14): `frontend/src/pages/submissions/SubmitPage.tsx`, `ReceiptPage.tsx`, `PrivacyPage.tsx` (each renders one `<h1>` from i18n)
- Modify: `frontend/src/routing/routes.ts` (+ `routes.test.ts`), `routing/pageRegistry.tsx` (also `export` the today-private `BasePageProps` type, declared at line 27, for Task 13), `src/App.tsx` (titles, render cases), `src/i18n/en.ts`, `it.ts` (page titles), `frontend/vite.config.ts` (`server.proxy['/api'] = 'http://127.0.0.1:8787'`)
- Modify: `crates/bibliamap-submissions/tests/submit.rs` (remove the `#[ignore]` of `frontend_versions_match_the_service`)

**Interfaces:**
- Produces:
  - `types.ts`: `SubmissionKind = 'person' | 'event' | 'place' | 'prophecy' | 'writing' | 'other'`; `Basis = 'scripture' | 'publication' | 'historical'`; `PublicState = 'received' | 'in_review' | 'needs_info' | 'accepted' | 'published' | 'rejected' | 'withdrawn'`; `Challenge { algorithm: 'SHA-256'; challenge: string; maxNumber: number; salt: string; signature: string }`; `PowSolution = Omit<Challenge, 'maxNumber'> & { number: number }`; `SubmissionBody` (the `SubmitRequest` JSON of Task 7, camelCase); `SubmitResult { reference: string; token: string }`; `FieldError { field: string; code: string; max?: number }`; `Receipt` (Task 8's JSON).
  - `api.ts`: `class ApiError extends Error { status: number; errors: FieldError[]; retryAfter: number | null }` (status 0 for a network failure); `fetchChallenge(): Promise<Challenge>`; `submitResearch(body: SubmissionBody): Promise<SubmitResult>`; `fetchReceipt(token): Promise<Receipt>`; `answerQuestion(token, text): Promise<Receipt>`; `changeCredit(token, change: { credited: false } | { credited: true; name: string }): Promise<Receipt>`; `changeEmail(token, email: string | null): Promise<Receipt>` (the service answers 200 with the receipt JSON, like `answer` and `credit`); `withdrawSubmission(token): Promise<void>`; `fetchPrivacyContact(): Promise<{ controller: string; contact: string }>`. Same-origin `fetch`, `credentials: 'omit'`, `cache: 'no-store'` on receipt calls.
  - `pow.ts`: `solveChallenge(c: Challenge, signal?: AbortSignal): Promise<PowSolution>` — tries `0..=maxNumber` with `crypto.subtle.digest('SHA-256', salt + n)` until the hex equals `challenge`; rejects with `AbortError` on abort and with `Error('pow: no solution')` past `maxNumber`.
  - `versions.ts`: `export const NOTICE_VERSION = '2026-12-05'; export const LICENCE_VERSION = '2026-12-05';`
  - `contributors.ts`: `loadContributorNames(ids: readonly string[]): Promise<Record<string, string>>` — calls made in the same macrotask are merged into one `GET /api/contributors?ids=` (sorted, deduplicated, valid `^c_[a-z0-9]{10}$` only, chunks of 100); results cached in memory for 600 s per id (including absent ids); any failure resolves `{}`. `resetContributorCache()` for tests.
  - Routes: `{ name: 'researchSubmit' }` ↔ `/research/submit`; `{ name: 'researchStatus'; token: string }` ↔ `/research/status/<token>` with `^[A-Za-z0-9_-]{43}$`; `{ name: 'researchPrivacy' }` ↔ `/research/privacy`; parsed before the article id. `researchSubmitHref()`, `researchStatusHref(token)`, `researchPrivacyHref()` and `routeHref` cases. These pages need no dataset prefetch (`dataPrefetchers` → `[]`).
  - `pageRegistry.tsx`: `export type BasePageProps` (or `export type …PageProps = BasePageProps` aliases like `AboutPageProps`), so Task 13's pages can type their props; `npm run typecheck` covers it.

- [ ] **Step 1: Write the failing tests**

```ts
it('parses the research pages before article ids', () => {
   const token = 'A'.repeat(43);
   expect(parse('/research/submit').route).toEqual({ name: 'researchSubmit' });
   expect(parse(`/research/status/${token}`).route).toEqual({ name: 'researchStatus', token });
   expect(parse('/research/status/short').route).toEqual({ name: 'notFound' });
   expect(parse('/research/privacy').route).toEqual({ name: 'researchPrivacy' });
   expect(parse('/research/why-607').route).toEqual({ name: 'research', articleId: 'why-607' });
   expect(routeHref({ name: 'researchStatus', token }, {})).toBe(`/research/status/${token}`);
});

it('solves a challenge the service would issue', async () => {
   const salt = '1796472000.0123456789abcdef01234567';
   const challenge = await sha256Hex(`${salt}37`); // node:crypto in the test
   const solution = await solveChallenge({ algorithm: 'SHA-256', challenge, maxNumber: 50, salt, signature: 'sig' });
   expect(solution).toEqual({ algorithm: 'SHA-256', challenge, number: 37, salt, signature: 'sig' });
});
it('stops when aborted', ...); // rejects with name 'AbortError'

it('turns 422, 429 and network failures into ApiError', async () => {
   // fetch -> 422 {"errors":[{"field":"title","code":"too_long","max":120}]} -> ApiError status 422, errors[0].max 120
   // fetch -> 429 with Retry-After: 120 -> retryAfter 120
   // fetch rejects -> status 0
});

it('merges contributor lookups into one request and caches them', async () => {
   const a = loadContributorNames([ 'c_bbbbbbbbbb', 'c_aaaaaaaaaa' ]);
   const b = loadContributorNames([ 'c_aaaaaaaaaa', 'bad' ]);
   // fetch called once with '/api/contributors?ids=c_aaaaaaaaaa,c_bbbbbbbbbb' -> {"c_aaaaaaaaaa":"Anna"}
   expect(await a).toEqual({ c_aaaaaaaaaa: 'Anna' });
   expect(await b).toEqual({ c_aaaaaaaaaa: 'Anna' });
   await loadContributorNames([ 'c_bbbbbbbbbb' ]); // cached absent id: no second fetch
   expect(fetchMock).toHaveBeenCalledTimes(1);
});
it('resolves {} when the service fails', ...);
```

- [ ] **Step 2: Run them and see them fail** — `npm test -- src/submissions src/routing` (in `frontend/`) → FAIL.
- [ ] **Step 3: Implement** the files and the route wiring.
- [ ] **Step 4: Run the checks** — `npm test`, `npm run typecheck`, `npm run i18n:check -- --strict`; `cargo test -p bibliamap-submissions --offline frontend_versions_match_the_service` → all PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(frontend): submissions API client, proof of work and research routes"`.

---

### Task 13: Frontend: submit and privacy pages

**Files:**
- Modify: `frontend/src/pages/submissions/SubmitPage.tsx`, `PrivacyPage.tsx`; create `submissions.css`, `SubmitPage.test.tsx`, `PrivacyPage.test.tsx`
- Modify: `frontend/src/pages/research/ResearchPage.tsx` (a "Send your research" link on the list view), `src/i18n/en.ts`, `it.ts`
- Create: `frontend/e2e/research-submit.spec.ts`

**Interfaces:**
- Consumes: `fetchChallenge`, `solveChallenge`, `submitResearch`, `fetchPrivacyContact`, `ApiError`, `NOTICE_VERSION`, `LICENCE_VERSION`, route hrefs, and the `BasePageProps` type that Task 12 exports from `routing/pageRegistry.tsx` (Task 12); `Field`, `Select`, `Button` from `components/ui`. The service answers an oversize body with 413 whether or not the request had `Content-Length` (Task 7), so key the "too long" message on `ApiError.status === 413`.
- Produces: `SubmitPage` and `PrivacyPage` (route props `BasePageProps`, imported from `routing/pageRegistry`); i18n keys `submit.*` (labels, hints, instructions, consents, `submit.error.<code>` for every code of Tasks 4, 5, 7 plus `submit.error.status413`, `status429`, `network`, `server`) and `privacy.*`.
- Behaviour: on mount the page fetches a challenge and solves it in the background; Send waits for the solution if needed, then posts once; the button is disabled while solving-and-sending. Fields and instructions as study §5.4 (Kind select, Title, Existing entry, Claim, Sources 1–8 with Add/Remove, Reasoning with "plain Markdown, no HTML" hint and a character counter, Credit radio defaulting to "Do not credit me" with Name shown only for "Credit me", Email, the three required checkboxes unticked). Honeypot `website`: a labelled input in a wrapper positioned off-screen (not `display:none`), `tabIndex={-1}`, `autoComplete="off"`, `aria-hidden="true"`. Errors: each `FieldError` under its field (`sources[i].link` under row i) plus a summary with links to the fields; 413 → `submit.error.status413`; 429 → wait message with minutes from `retryAfter`; a 422 `reload` fetches a fresh challenge. Success replaces the form with the reference, the receipt link `${location.origin}/research/status/<token>` shown once in a read-only field, a Copy button, and "Keep this link: it is the only way to follow or withdraw your submission."
- Copy (EN; IT is the reference language for the legal texts: write the Italian versions from these and the study, and mark both as drafts in a comment until the legal check):
  - Email hint, exactly: "Only if you want to be told when it is published or receive questions. Never shown; deleted 90 days after our decision."
  - Short notice: "We use what you send to check your research and, if it is right, to add the facts to the timeline. Your name is shown only if you ask for it and we approve it. Your email, if you give it, is used only to tell you about a question or the publication, and is deleted 90 days after our decision. We read submissions on our own server; we are told about them by email through Resend, a US provider (EU-US Data Privacy Framework and Standard Contractual Clauses), which also carries any message sent to you. We keep a blurred trace of your IP address for 7 days to stop abuse. You can follow, change or withdraw your submission with your private link, or ask us at any time. Full notice: <link>."
  - Checkboxes: the study §6.8 privacy wording; the study §7 licence wording; "I am at least 16 years old." Credit helper: the study §6.8 helper, plus "A new name is shown after we approve it."
  - Instructions above the form: the four study §5.4 points.
  - Privacy page: the Art. 13 items of study §6.8, adjusted by design §5.10: controller and contact read from `fetchPrivacyContact()` (on failure: "The contact is not available right now; please try again later." and the rest of the page still shows); purposes and bases (study §6.3); recipients (Resend only for notification emails and the contributor's email, the VPS host); the US transfer; every retention period of the Global Constraints including the automatic moves ("a question unanswered for 60 days closes the submission; an item untouched for 12 months is closed 3 months after a reminder"); the rights and the Garante; no automated decisions except holding back suspected spam; the technical admin cookie (only on the admin pages).

- [ ] **Step 1: Write the failing tests** (`fetch` mocked; the challenge mock uses `maxNumber: 5`)

```ts
it('starts with every consent unticked and no credit', () => {
   // getByLabelText(privacy|licence|age) not checked; radio "Do not credit me" checked; no Name field
   // honeypot input has tabindex -1 and an aria-hidden ancestor
   expect(screen.getByText('Only if you want to be told when it is published or receive questions. Never shown; deleted 90 days after our decision.')).toBeInTheDocument();
});
it('asks for a name only when credit is chosen', ...);
it('keeps between 1 and 8 source rows', ...); // Remove disabled at 1; Add disabled at 8
it('needs a link for a JW publication before sending', ...); // client-side check, no fetch
it('sends once and shows the reference and the receipt link', async () => {
   // fill required fields, tick consents, click Send twice quickly
   expect(fetchMock.mock.calls.filter(([url, init]) => url === '/api/submissions' && init?.method === 'POST')).toHaveLength(1);
   expect(await screen.findByText('RS-2026-0001')).toBeInTheDocument();
   expect(screen.getByDisplayValue(`${location.origin}/research/status/${'T'.repeat(43)}`)).toBeInTheDocument();
});
it('disables send while sending', ...);
it('shows field errors next to their fields', ...); // 422 sources[1].link https_only -> message inside row 2
it('shows a too long message on 413', ...);
it('shows how long to wait on 429', ...); // Retry-After 1800 -> "30 minutes"
it('shows the controller and contact from the service', ...); // PrivacyPage
it('still shows the notice when the contact cannot be loaded', ...);
```

e2e (`research-submit.spec.ts`, every `/api/**` request answered by `page.route`): fill and send → reference and link visible; the axe check used by the other specs passes on `/research/submit` and `/research/privacy`; no request leaves the site origin.

- [ ] **Step 2: Run them and see them fail** — `npm test -- src/pages/submissions` → FAIL.
- [ ] **Step 3: Implement** the pages, styles (site tokens; no red) and strings.
- [ ] **Step 4: Run the checks** — `npm test`, `npm run typecheck`, `npm run i18n:check -- --strict`, `npm run build`, `npx playwright test e2e/research-submit.spec.ts` → all PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(frontend): research submit form and privacy notice"`.

---

### Task 14: Frontend: receipt page

**Files:**
- Modify: `frontend/src/pages/submissions/ReceiptPage.tsx`; create `ReceiptPage.test.tsx`
- Modify: `src/i18n/en.ts`, `it.ts` (`receipt.*`, including the 7 state labels of the Global Constraints; this task runs after Task 13, whose `submit.*`/`privacy.*` keys are already there: add yours, do not reorder theirs)

**Interfaces:**
- Consumes: `fetchReceipt`, `answerQuestion`, `changeCredit`, `changeEmail` (returns the updated `Receipt`), `withdrawSubmission`, `ApiError` (Task 12); a receipt whose content was purged comes back 200 with `title: null` (a 404 means the link itself is gone) (Task 8); `useTimeline`/`useResolvedEntry` and `entryHref` for published entry links (existing).
- Produces: `ReceiptPage({ token, params })`. Shows reference, date, title (or "The content has been deleted; your credit choice is kept." when `null`), the state label, questions and answers in order (text nodes, whitespace preserved), the answer box only in `needs_info` (≤ 10,000 chars), published entries as links (`entryHref` of the resolved entry in the `all` set; an id that does not resolve is plain text), the credit block (current name, "waiting for approval: <proposed>" when present, Remove name, Change/Add name with the name rule hints), the email block ("An email address is saved" / "No email address", Add/Change/Remove), and Withdraw (class danger, with a confirm step explaining what is deleted and that published facts stay without the name). After a successful withdraw: "Your submission was withdrawn and your data deleted." A 404 shows "This link does not work. It may have been withdrawn or deleted." with no retry loop.

- [ ] **Step 1: Write the failing tests**

```ts
it('shows the state label in the reader language', ...); // needs_info -> "Question for you"; with locale it -> "Domanda per te"
it('labels every public state', ...); // table of the 7 states, EN and IT, against the Global Constraints labels
it('answers a question', async () => {
   // receipt needs_info -> type "Jer 52:31", send -> POST /api/receipt/<token>/answer {"text":"Jer 52:31"}; then state "In review" and the answer listed
});
it('removes the name at once and shows a new name as waiting', ...);
it('confirms before withdrawing', ...); // first click shows confirm; confirm -> POST withdraw -> withdrawn message
it('links published entries to the timeline', ...); // fixture person id -> href equals entryHref(...); unknown id -> plain text
it('shows a plain message for a dead link', ...); // 404 -> message, fetch called once
```

- [ ] **Step 2: Run them and see them fail** — `npm test -- src/pages/submissions/ReceiptPage` → FAIL.
- [ ] **Step 3: Implement** the page and strings.
- [ ] **Step 4: Run the checks** — `npm test`, `npm run typecheck`, `npm run i18n:check -- --strict` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(frontend): receipt page to follow, answer, credit or withdraw"`.

---

### Task 15: Frontend: credit display

**Files:**
- Create: `frontend/src/timeline/ui/ContributedBy.tsx`, `ContributedBy.test.tsx`
- Modify: `frontend/src/timeline/ui/EntryCard.tsx` (after the `reviewedBy` line), `frontend/src/pages/research/ResearchPage.tsx` (article metadata; Task 13 already added a "Send your research" link there), `src/i18n/en.ts`, `it.ts` (`contrib.researchBy`: EN "Research by {names}", IT "Ricerca di {names}"; this task runs after Tasks 13 and 14: add the key next to theirs, do not reorder)

**Interfaces:**
- Consumes: `loadContributorNames` (Task 12); `contributedBy?: string[]` on entries and articles (Task 1).
- Produces: `ContributedBy({ ids }: { ids?: readonly string[] }): React.ReactElement | null` — nothing while loading, on failure, or when no id resolves; otherwise `<p className="caption">` with the names in the order of `ids`, joined with `Intl.ListFormat(locale, { type: 'conjunction' })`.

- [ ] **Step 1: Write the failing tests**

```ts
it('shows the credited names in order', async () => {
   // ids ['c_bbbbbbbbbb','c_aaaaaaaaaa'], service -> both names
   expect(await screen.findByText('Research by Bea and Anna')).toBeInTheDocument();
});
it('shows nothing when the service fails or knows no id', ...); // container empty after the promise settles
it('renders nothing without ids and makes no request', ...);
it('appears on an entry card', ...); // EntryCard with a fixture entry spread with contributedBy -> "Research by Anna"
```

- [ ] **Step 2: Run them and see them fail** — `npm test -- src/timeline/ui/ContributedBy` → FAIL.
- [ ] **Step 3: Implement** the component and the two call sites.
- [ ] **Step 4: Run the checks** — `npm test`, `npm run typecheck`, `npm run i18n:check -- --strict` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(frontend): show credited contributors on entries and articles"`.

---

### Task 16: Deploy

**Files:**
- Create: `crates/bibliamap-submissions/Dockerfile`, root `.dockerignore`
- Modify: `deploy/docker-compose.yml`, `.github/workflows/deploy.yml`, `frontend/nginx.conf`, `README.md` (section "Research submissions service")

**Interfaces:**
- Consumes: the binary's `serve`, `--health`, `admin create` (Tasks 2, 9). `main` is synchronous: `--health` and `admin create` run with no tokio runtime (blocking reqwest is safe there); `/api/health` answers 200 `ok` only when `SELECT 1` succeeds on the database, else 503, so the HEALTHCHECK also catches a broken volume. `admin create` reads the password as one line of stdin.
- Produces:
  - Dockerfile (context = repo root): builder `rust:1.100-bookworm`, `RUN rustup show` early (after copying `rust-toolchain.toml`, before the sources) so the pinned toolchain install is an explicit, cached step, `cargo build --release --locked -p bibliamap-submissions`, `mkdir /data`; runtime `gcr.io/distroless/cc-debian12:nonroot` (same glibc line as the builder), binary at `/usr/local/bin/bibliamap-submissions`, `COPY --from=build --chown=65532:65532 /data /data`, `USER nonroot`, `EXPOSE 8080`, `HEALTHCHECK --interval=30s --timeout=5s --retries=3 --start-period=10s --start-interval=1s CMD ["/usr/local/bin/bibliamap-submissions", "--health"]`, `ENTRYPOINT ["/usr/local/bin/bibliamap-submissions"]`, `CMD ["serve"]`. No BuildKit cache mounts.
  - `.dockerignore`: `*` then re-include `Cargo.toml`, `Cargo.lock`, `rust-toolchain.toml`, `rustfmt.toml`, `crates/` (every workspace member must be present); exclude `crates/*/tests/golden` and `target`. (The frontend image keeps its own context `./frontend`.)
  - Compose service `bibliamap-submissions`: `image: ghcr.io/gabref/bibliamap-submissions:latest`, `restart: unless-stopped`, `env_file: .env`, `environment` with the non-secret defaults `DATABASE_PATH: /data/submissions.sqlite3`, `PUBLIC_BASE_URL: https://bibliamap.gabudev.cloud`, `GLOBAL_DAILY_LIMIT: "50"`, `RUST_LOG: info`; volume `bibliamap-submissions-data:/data` (declared top-level); network `vps-reverse`; no `ports`; `logging: { driver: json-file, options: { max-size: "10m", max-file: "3" } }`; labels exactly as study §8.1 (`bibliamap-api` router, ``Host(`bibliamap.gabudev.cloud`) && PathPrefix(`/api`)``, `priority=100`, `websecure`, `myresolver`, port 8080), without the basic-auth line. The secrets and `MAIL_FROM`, `MAIL_TO`, `ADMIN_EMAIL`, `CONTROLLER_NAME`, `PRIVACY_CONTACT` are only in the VPS `.env`.
  - Workflow: env `SUBMISSIONS_IMAGE: ghcr.io/gabref/bibliamap-submissions:latest`; in `build-and-push` a step "Build and push submissions service": `docker build -t "$SUBMISSIONS_IMAGE" -f crates/bibliamap-submissions/Dockerfile .` and `docker push`; "Prepare VPS folder" becomes `mkdir -p "$WORK_DIR" && touch "$WORK_DIR/.env" && chmod 600 "$WORK_DIR/.env"` (never writes content). The test job is unchanged (`cargo test --workspace` already covers the crate).
  - nginx: `location ^~ /research/status/ { add_header Cache-Control "no-store" always; add_header Referrer-Policy "no-referrer" always; add_header X-Content-Type-Options "nosniff" always; add_header X-Robots-Tag "noindex, nofollow" always; try_files /index.html =404; }` (a non-final `try_files` argument is served inside this location, so these headers stay).
  - README: what the service is; local run (`RESEND_API_KEY=disabled`, `LISTEN_ADDR=127.0.0.1:8787`, dummy secrets exported in the shell, `npm run dev` proxies `/api`); owner launch checklist: create a Resend key with sending access restricted to `gabudev.cloud`; fill the VPS `.env` (list of names, no values); create the admin account with exactly `read -rs PW && printf '%s\n' "$PW" | docker compose exec -T bibliamap-submissions bibliamap-submissions admin create; unset PW` (distroless has no shell; `-T` turns off the TTY so the piped line reaches the binary and the password is never echoed or kept in history; a bare `docker compose exec … admin create` would echo it or drop the pipe); the privacy mailbox; the open items of design §9.

- [ ] **Step 1: Write the failing check**

Run: `docker compose -f deploy/docker-compose.yml config --quiet` with a scratch empty `.env` next to a copy of the file in the scratchpad (never the real one) → today it passes but has no `bibliamap-submissions` service: `docker compose -f <copy> config --services` prints only `bibliamap-frontend`.

- [ ] **Step 2: Implement** the files above.
- [ ] **Step 3: Verify**

Run, from the repo root:
Do **not** run `docker build` (or `docker run` of a locally built image) in this task: it downloads base images and every crate inside the builder. CI's `build-and-push` job builds and pushes both images; the Dockerfile, the HEALTHCHECK and the nginx headers are proven there and on the first deploy.

- `docker compose -f <scratch copy> config --services` → `bibliamap-frontend` and `bibliamap-submissions`.
- The same behaviour the image relies on, through host cargo (offline): `cargo run -q --offline -p bibliamap-submissions` with no service env vars → exits 2, stderr `config: RESEND_API_KEY is not set` (or the first missing name), no values; with `RESEND_API_KEY=disabled`, dummy values for the other required vars, `DATABASE_PATH` in a scratch tempdir and `LISTEN_ADDR=127.0.0.1:18080`, run in the background → `curl -s 127.0.0.1:18080/api/health` prints `ok` and `LISTEN_ADDR=127.0.0.1:18080 cargo run -q --offline -p bibliamap-submissions -- --health` exits 0; stop the server afterwards.
- `cargo test --workspace --offline`, `cd frontend && npm test && npm run build && npm run e2e` → PASS (the whole branch, as CI runs it).

- [ ] **Step 4: Commit**

```bash
git add crates/bibliamap-submissions/Dockerfile .dockerignore deploy/docker-compose.yml .github/workflows/deploy.yml frontend/nginx.conf README.md
git commit -m "build(submissions): container, compose service, workflow and runbook"
```
