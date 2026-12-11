# Research Checklist in the Admin — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The owner ticks verified entries in an admin page (ticks saved on the server, % per kind and total), exports them for `mark-checked`, and ingest agents list what a new article lets the owner tick; the public `/timeline/review` page goes away.

**Architecture:** The timeline compiler makes `checklists.json` cover every data entry (generated rows and new lists). The submissions server stores ticks in a new SQLite table and serves an admin page plus one same-origin script; the script fetches the public `checklists.json`, joins it with the ticks, draws the summary and the list, and builds the export. Docs and the ingest skill get the agent step.

**Tech Stack:** Rust (axum, rusqlite, serde), plain browser JS (no framework, no bundler) for the admin script, React/TS frontend (removal only), Playwright e2e.

**Spec:** `docs/superpowers/specs/2026-12-11-research-checklist-admin-design.md`

## Global Constraints

- No new crates or npm packages; `cargo --offline`.
- An agent never writes `review = "checked"` or `reviewedBy`; only `mark-checked` on the owner's export does.
- Admin pages stay English, server-rendered, with the existing stylesheet, session and CSRF. Only the research page's response adds `script-src 'self'; connect-src 'self'` to the CSP; no inline script, no inline style.
- Tick id pattern: `^(article:)?[a-z0-9][a-z0-9-]{0,110}$`.
- `review-marks.json` format unchanged: `{ format: "bibliamap-review-marks", version: 1, by, date, checked: [...], unchecked: [] }`.
- Frontend size budgets must still pass (`node scripts/check-size.mjs`).
- `cargo fmt --all -- --check` and `cargo clippy --all-targets -- -D warnings` clean (CI runs both).
- The % counts entries (unique `entry` ids), not rows; `todo` rows are outside the %, shown as "N still to research".

## Review Focus

- Two checklist rows linking the same entry: the % counts it once, and ticking one shows both ticked.
- A tick whose entry became `checked` in the data after a deploy: shown as checked-in-data, left out of the export, forgotten by the server after the page's POST.
- An expired session or a bad CSRF token on a tick request: the request fails with 403 / redirect, the row reverts and shows an error, nothing is stored.
- A phone at 390 px with 2,900 people rows: the page stays usable (filtered list, paged or capped render), no horizontal page scroll.
- The owner types `by` with spaces or accents ("Gabriel F."): stored, pre-filled, written into the export as typed (trimmed), never the admin e-mail.

---

### Task 1: Complete checklist lists in the compiler

**Files:**
- Modify: `crates/bibliamap-timeline/src/compile.rs` (where `checklists.json` is built, ~line 309) and `src/compiled.rs` (`ChecklistList`, `ChecklistItem`)
- Test: `crates/bibliamap-timeline/tests/` (new `checklist_cover.rs`, or extend the existing checklist compile test)
- Regenerate: `frontend/public/generated/timeline/checklists.json`, `manifest.json`

**Interfaces:**
- Produces: every data entry of kinds person, place, event, prophecy, fulfilment, region, territory, journey, group, lineage, and every article, appears as the `entry` of at least one `ChecklistItem`. Entries no CSV row links get a generated item in the list of their kind: `id` = entry id (articles: `article:<id>`), `name` from the entry, `first_ref` from its first ref if any, `what` = None, `needs_check` false, `status` from its `review`. New lists for kinds without a CSV use `list` = the plural kind (`regions`, `territories`, `journeys`, `groups`, `lineages`, `fulfilments`, `articles`); generated items for kinds with a CSV append to that list (`people`, `places`, `events`, `prophecies`). Also add `ChecklistCounts.entries: usize` and `entriesChecked: usize` per list and in total (unique entry ids), keeping `total/todo/pending/checked` as they are.

- [ ] Step 1: Failing tests: (a) compiling the repo data, every entry id in the compiled `all` set appears as some item's `entry`; (b) a fixture with two CSV rows linking one place gives `entries == 1` for it; (c) an article appears in `articles` with `entry_kind` article and id `article:<id>`; (d) output is byte-identical on two runs.
- [ ] Step 2: Run `cargo test -p bibliamap-timeline --offline` — new tests fail.
- [ ] Step 3: Implement; keep CSV row order first, generated rows after, sorted by id.
- [ ] Step 4: Tests pass; `cargo run -q -p bibliamap-timeline --offline -- check --strict` clean; recompile the generated files (same command the repo uses, see `docs/timeline/data-model.md`).
- [ ] Step 5: Update the frontend contract type for the new counts fields only if TS reads them (it is removed in Task 4 otherwise). Commit `feat(timeline): checklists cover every data entry`.

### Task 2: Ticks store and endpoints in the submissions server

**Files:**
- Create: `crates/bibliamap-submissions/src/migrations/005_research_marks.sql`, `src/admin/research.rs`
- Modify: `src/db.rs` (migration list), `src/admin/mod.rs` (routes), `src/admin/html.rs` (nav section `Research`)
- Test: unit tests in `research.rs` and the admin router tests' style

**Interfaces:**
- SQL: `CREATE TABLE research_mark (id TEXT PRIMARY KEY, marked_at INTEGER NOT NULL); CREATE TABLE research_setting (key TEXT PRIMARY KEY, value TEXT NOT NULL);` (`by` stored under key `by`).
- Routes (under the admin session; JSON in/out; mutating routes require header `x-csrf` equal to the session csrf):
  - `GET /research` → HTML page: admin bar, `<main id="research" data-csrf=… data-by=…>` with the static skeleton, `<script src="/api/admin/research.js" defer>`; CSP header for this response = existing CSP + `; script-src 'self'; connect-src 'self'`.
  - `GET /research.js` → the script (`include_str!("research.js")`), `text/javascript`.
  - `GET /research/marks` → `{ "ids": [..], "by": ".." }`.
  - `POST /research/marks` body `{ "id": "..", "on": true|false }` → 204; idempotent; 400 on bad id.
  - `POST /research/forget` body `{ "ids": [..] }` → 204 (drops those ticks).
  - `POST /research/by` body `{ "by": ".." }` → 204; trimmed, 1–80 chars.
- Log each change to `admin_event` like other admin actions.

- [ ] Step 1: Failing tests: add/remove/list round trip; bad id (`"Adam"`, `"../x"`, 121 chars) → 400; missing or wrong `x-csrf` → 403 and nothing stored; no session → same response as other admin routes; `/research` CSP contains `script-src 'self'` and other admin pages' CSP is unchanged.
- [ ] Step 2: `cargo test -p bibliamap-submissions --offline` — fail.
- [ ] Step 3: Implement.
- [ ] Step 4: Pass; fmt and clippy clean. Commit `feat(admin): research ticks store and endpoints`.

### Task 3: Admin research page script

**Files:**
- Create: `crates/bibliamap-submissions/src/admin/research.js`; styles appended to the admin stylesheet served by `html::stylesheet`
- Test: a Playwright spec or a Rust test that serves the page plus a fixture `checklists.json` — builder's choice, as long as it runs in CI's existing jobs

**Interfaces:**
- Consumes: Task 1 `checklists.json` (`/generated/timeline/checklists.json`, same origin in production; in tests a fixture), Task 2 routes.
- Behaviour: summary table (one row per list: name, `entriesChecked+ticked / entries`, bar, % with one decimal; total row; "N still to research" from `todo`); list view for one kind at a time with search, status filter (to verify / ticked / checked in data / to research) and "needs check" filter; row tick toggles via POST, optimistic, reverts with a visible error on failure; ticking any row ticks the entry (all its rows); rows checked in data are shown checked and disabled; on load, POST `/research/forget` with ticks whose entries are `checked` in data; "Download ticks" builds `review-marks.json` from ticks whose entries are still `pending`, with `by` (asked once, saved via `/research/by`) and today's date, file name as `reviewMarksFileName()` in `frontend/src/pages/timeline/review/marks.ts`.
- Render at most 200 rows at a time with "Show more", so 2,900 people stay fast on a phone.

- [ ] Step 1: Failing test with a fixture of 2 lists (one entry linked by two rows, one `todo`, one `checked`): summary shows `1 / 2` style counts and the todo line; ticking updates the summary; export contains only pending ticks; a 403 on tick reverts the row.
- [ ] Step 2: Run — fail.
- [ ] Step 3: Implement (plain JS, no inline handlers, works at 390 px and by keyboard: real `<input type=checkbox>` with labels).
- [ ] Step 4: Pass. Commit `feat(admin): research checklist page`.

### Task 4: Remove the public review page

**Files:**
- Delete: `frontend/src/pages/timeline/review/`, `frontend/src/timeline/ui/` pieces used only by it, review e2e specs
- Modify: `frontend/src/timeline/views.ts` (`review` out of `TimelinePageId` and the path map), `frontend/src/routing/routes.ts` (~line 249: `/timeline/review` resolves to the main timeline), `frontend/src/App.tsx` (~line 439), i18n keys `timeline.review.*` except those used by `ReviewMark`, loader `loadChecklists` if unused, sitemap/prerender lists if they name it

- [ ] Step 1: Failing test: routing unit test — `/timeline/review` resolves to the main timeline view.
- [ ] Step 2: Remove; `npm run typecheck`, `npm test`, `npm run i18n:check`, `npm run build`, `node scripts/check-size.mjs` pass; `grep -rn "timeline/review\|'review'" frontend/src frontend/e2e` shows only `ReviewMark` uses.
- [ ] Step 3: Commit `refactor(timeline): drop the public review page`.

### Task 5: Docs and the ingest skill

**Files:**
- Create: `docs/timeline/research-checklist.md`
- Modify: `docs/timeline/research-rules.md` §4 (link), `.claude/skills/timeline-ingest/SKILL.md` (final report step), `docs/timeline/data-model.md` (where it describes the review page and `mark-checked` flow)

- [ ] Step 1: Write `research-checklist.md`: where lists live (`data/checklists/*.csv`, compiled `checklists.json`, generated rows), statuses, that only the owner ticks in the admin (`/api/admin/research`), the flow admin → Download ticks → `cargo run -q -p bibliamap-timeline --offline -- mark-checked <file>` → `check --strict` → compile → commit → deploy, and the agent step: at the end of an article ingest, list under the heading "You can tick" each entry the article supports as `id — name — reference in the article`, using ids from `checklists.json`; never tick, never write `checked`.
- [ ] Step 2: Add the step to the skill's report section; link from rules §4; fix the data-model text.
- [ ] Step 3: Commit `docs(timeline): research checklist and the ingest tick list`.
