# Research checklist in the admin — design

Status: owner approved the direction on 2026-12-11 (chat). PM calls are marked **[PM call]**.

## Why

Almost everything on the timeline was researched by AI agents and is `review = "pending"`. The owner
wants to verify it, little by little, and to see how far along that work is. When they write a
new research article and an agent moves its facts into the data, the agent should point out which
entries the article now supports, so the owner can tick them.

## Goals

1. An admin page, behind the existing admin sign-in, listing everything to verify: people,
   places, events, prophecies (with fulfilments), prayers, articles, and the other kinds the
   checklists already carry.
2. Ticking an entry saves it on the server at once. The owner sees it in the admin straight away,
   from any device.
3. A summary on the same page: % verified per kind and in total.
4. Ticks reach the data with a command that writes `review = "checked"` into the sources. The
   public site shows them after the next deploy.
5. A documentation file that the article-ingest agent reads, so that at the end of an ingest it
   lists "entries this article covers, you can tick them", each with its reference. The agent never
   ticks and never writes `checked`.

## Non-goals

- No history of when things were checked, no per-week chart (owner: maybe later). Store the tick
  time anyway (one column) so a later chart is possible **[PM call]**, but show nothing with it.
- No editing of the data from the admin. Only ticks.
- No public review page.

## Anti-goals

- An agent marking something checked, directly or through the server.
- Ticks lost between the admin and the data (a tick saved on the server must survive until it is
  in the data).

## What exists today

- `data/checklists/*.csv` (events, people, places, prayers, prophecies; 5,322 rows) compile into
  `frontend/public/generated/timeline/checklists.json` (1.4 MB). Each row has a status: `todo`
  (no data entry yet), `pending` or `checked`, and links to its data entry (`entry`).
- `/timeline/review` (React, `frontend/src/pages/timeline/review/`): public, but no link leads to
  it. Lists, filters, progress bars per list, a tick box per row. Ticks live in the browser's
  localStorage; an "Export" button downloads `review-marks.json`.
- `bibliamap-timeline mark-checked <review-marks.json>` writes those marks back into the sources
  (tested in `crates/bibliamap-timeline/tests/mark_checked.rs`).
- The admin is server-rendered HTML in `crates/bibliamap-submissions/src/admin/` (axum, rusqlite,
  session sign-in, strict CSP), mounted at `/api/admin/`.
- The rule "an agent never writes `checked`" is in `docs/timeline/research-rules.md` §4 and the
  `timeline-ingest` skill.

## Approaches

1. **Admin page in the Rust admin, ticks in its SQLite** — chosen. One sign-in, same look as the
   rest of the admin, ticks safe on the server, no public surface.
2. Keep the React review page, put it behind the admin session and add a server store. Reuses the
   virtual table, but mixes the public app with admin auth and adds admin code to public bundles.
3. Keep ticks in the browser and export by hand (today). Loses ticks across devices; the owner
   asked for ticks that stay.

## Design

### What is listed

- Every entry in the data must be listable, not only the rows of the five CSVs. Today 2,737
  people, 169 events, 151 places and 7 prophecies are linked from checklist rows, while the data
  has 2,842 people, 221 events, 115 places, plus regions, territories, journeys, groups,
  lineages, fulfilments and 4 articles that no CSV covers. The compiler adds, for each data entry
  no checklist row links to, a generated row of its kind (name, first reference if the entry has
  one, status from its `review`), and new lists for the kinds without a CSV (articles included,
  id `article:<id>`) **[PM call, builder check Q2]**. `todo` rows (no `entry`) cannot be ticked.
- Several checklist rows may link to the same entry (places: 151 rows, 115 entries). The %
  counts entries, not rows; ticking one row ticks the entry, so all its rows show ticked.

### Page

- `GET /api/admin/research` in the admin nav, next to submissions and credits.
- Top: the summary. One row per kind: name, `checked / total`, a bar and the %. Then a total row.
  "Checked" counts entries checked in the data **or** ticked on the server; "total" counts entries
  that exist in the data (status `pending` or `checked`). Rows with status `todo` (in a checklist,
  not yet in the data) are not in the %; each kind shows them on a second line as "N still to
  research" **[PM call]**, so the % reads "how much of what is on the site I have verified".
- Below: the list for one kind at a time (tabs or a select), with search by name, filter by
  status (to verify / ticked / checked in data / to research) and the "needs check" flag, columns
  as on the review page (name, first reference, what, status, tick).
- Ticking sends one small request and updates the row and the summary without a page reload.
  Unticking a server tick removes it. Entries already `checked` in the data show as checked and
  locked (unchecking those stays a data edit, out of scope) **[PM call]**.
- Must work on a phone (390 px) and with the keyboard. Italian and English, like the admin.

### Server

- New table, e.g. `research_mark(id TEXT PRIMARY KEY, kind TEXT, marked_at TEXT)` via the
  existing migrations. `id` uses the same ids as `review-marks.json` (`entry` id, or
  `article:<id>`).
- Endpoints under the admin session and its CSRF rules: list marks, add a mark, remove a mark,
  export marks as `review-marks.json` (the exact format `mark-checked` reads).
- The server never reads the timeline data. The admin page's own script (same origin, served by
  the admin under its CSP) fetches the public `/generated/timeline/checklists.json` and joins it
  with the server's ticks. Both images deploy in the same `docker compose up`, so the page and
  the data are always the same release **[PM call, builder check Q1]**.
- The tick endpoint accepts any id that matches the id pattern (`[a-z0-9-]+`, or `article:` +
  that, at most 120 chars) and is idempotent; it cannot check existence. Unknown ids are harmless:
  the export is built from ticks joined with the compiled list (below) **[PM call, Q4]**.
- Entry ids are unique across kinds in the data (the compiler enforces it), so `id` alone is the
  key, as in today's `review-marks.json` **[Q2]**.

### Ticks into the data

- Admin: a "Download ticks" button gives `review-marks.json`, built by the page script from the
  server ticks whose entries are still `pending` in the compiled data **[Q5]**. The file's `by`
  (which `mark-checked` writes as `reviewedBy`) is a name the owner types once; the server stores
  it in a one-row setting and pre-fills it. Never the admin e-mail **[Q3]**.
- Repo: `bibliamap-timeline mark-checked` (exists) applies it; then `timeline-check --strict` and
  compile; commit; deploy. Document the steps in the new doc file.
- After a deploy, ticks whose entries are now `checked` in the data are redundant. The page shows
  them as checked-in-data either way. On load, the page sends one POST listing ticks whose
  entries are already `checked`, and the server forgets them (no state change on GET) **[PM call, Q7]**.
- `reviewedBy` comes from the admin user's display name or a setting; never from an agent.

### Documentation for agents

- New `docs/timeline/research-checklist.md`: where the lists live, what the statuses mean, the
  rule that only the owner ticks, how ticks reach the data, and the end-of-ingest step: list the
  entries the new article supports as `id — name — reference that supports it`, under a heading
  "You can tick", so the owner can find them in the admin.
- Link it from `docs/timeline/research-rules.md` §4 and add that last step to the
  `timeline-ingest` skill (`.claude/skills/timeline-ingest/SKILL.md`).

### Public review page

- Remove `/timeline/review` and its React code; the old URL goes to the timeline **[PM call]**.
  No link leads to it today (only typing the URL). The `review` view id, its route, i18n keys and
  its e2e tests go with it; check sitemap and prerender lists. `ReviewMark` badges on entry cards
  stay.

## Constraints

- No new crates or npm packages; cargo offline.
- Admin CSP, session and CSRF rules unchanged in strength. The admin is script-free today
  (`default-src 'none'`); only the research page's response adds `script-src 'self'` and
  `connect-src 'self'` for its own script file, nothing inline **[PM call]**.
- Frontend size budgets must hold (removing the review page only lowers them).
- `review = "checked"` is written only by `mark-checked` run on the owner's ticks.

## Left to the builder

- Exact table layout on phone, pagination or virtual list for 2,900 people rows.
- How the admin page gets `checklists.json`.
- Labels and wording, in the admin's existing style.
