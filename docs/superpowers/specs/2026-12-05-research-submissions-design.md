# Research submissions: design

Date: 2026-12-05. Status: draft for the owner's approval; nothing built.
Background study (frameworks, Resend, spam, GDPR, licence, deploy):
[2026-12-05-research-submissions-study.md](2026-12-05-research-submissions-study.md). This
document records what was decided and what the builder needs; where it says "as in the study
§N", the study's text is part of this design.

## 1. Intent

Anyone can send research for the BibliaMap timeline (a dated fact, a family link, a place, a
prophecy) with its sources. The owner reads every submission on an admin page on the site,
decides, and turns accepted research into timeline data with the existing ingest workflow. A
contributor who wants it is credited by name on the site.

Why: the owner cannot research every one of thousands of Bible people alone; friends and
visitors can help, but only research with a basis (verse, publication citation (link optional, owner decision 2026-12-09), historical
source) is usable, and personal data must stay minimal and out of the public git repository.

## 2. Goals, non-goals, anti-goals

Goals

- A form in the site's languages (EN/IT today; PT when the site gets PT) with fixed fields that mirror `docs/timeline/research-rules.md`, plus a
  Markdown reasoning field and written instructions.
- An admin area on the site where the owner reads, moves through stages, asks questions and
  publishes.
- Owner notified by email (Resend) with almost no personal data.
- Every contributor follows their submission through a private link; email is optional.
- Credited names shown on the site, resolved live from the database: no name in git.
- Spam kept out without third-party CAPTCHAs; moderation of everything before publication.

Non-goals

- Contributor accounts or logins. Public listing of submissions. Comments or discussion threads
  beyond the owner's questions.
- The service writing to `data/timeline/` or opening pull requests: the owner imports by hand
  through the ingest workflow.
- Rendering submitted Markdown as HTML anywhere.

Anti-goals (a failure even if it works)

- A form that can be used to send email to strangers.
- Personal data (names, emails, IPs) in git, in application logs or in notification emails.
- A third-party script or tracker on the form.
- Anything published without the owner's decision.

## 3. Constraints

- Rust service, framework **axum** (study §1), workspace pins, edition 2024, toolchain 1.100.0;
  CI as today (fmt, clippy `-D warnings`, `cargo test --workspace`).
- **Resend** on the already verified domain `gabudev.cloud` (the sibling project's contact form
  uses it). API key in an env var set by the owner on the VPS; a separate key with sending
  permission only, restricted to that domain, is recommended. The key is never in git or CI.
- SQLite on a Docker volume (study §3); same origin via Traefik `PathPrefix(/api)` (study §8).
- The git repository is **public**: only opaque contributor ids may be committed.
- GDPR (owner in Italy): explicit consent, retention, rights, notice, as in the study §6; items
  marked **[legal check]** there stay open for a human before launch.
- Timeline research rules: accepted content enters the data with `review = "pending"`.

## 4. Approaches considered (owner's picks)

Notification email

| Option | Trade-off | Picked |
| --- | --- | --- |
| A. Full submission text in the email | owner reads in the inbox; sender's data at Resend (US) and in the mailbox | no |
| **B. Notice only: title, kind, admin link** | owner opens the admin page to read; almost no personal data leaves the server | **yes** (owner) |
| C. SMTP from the owner's mailbox | no Resend; more setup, same data in the mailbox | no |

Following a submission

| Option | Trade-off | Picked |
| --- | --- | --- |
| **A. Private receipt link for all, optional email** | works without email; email adds the publication notice and questions; one more datum, deleted 90 days after the decision | **yes** (owner) |
| B. Optional email only | no way to follow without email | no |

Admin access: login with password + "forgot password" through Resend (owner's request), instead
of the study's basic-auth + signed links. Contributor names: opaque id in the data, name served
live by the service (owner's request), instead of a `contributors` file in git.

## 5. Design

### 5.1 Pieces

- `crates/bibliamap-submissions` (binary, axum): public API, admin pages (server-rendered HTML),
  background tasks (email retry, purge).
- Frontend (React, existing app): the submit page, the receipt page, the privacy notice page,
  and the credit display on timeline entries.
- Data model: a new optional field `contributedBy` on timeline entries (§5.7).

### 5.2 Stages

What the owner moves and the contributor sees (labels EN / IT):

| State | Contributor sees | Who moves it |
| --- | --- | --- |
| `received` | Sent / Inviato | automatic on submit |
| `in_review` | In review / In revisione | owner opens it and starts |
| `needs_info` | Question for you / Domanda per te | owner asks a question (§5.5) |
| `accepted` | Accepted, being added / Accettata, in inserimento | owner |
| `published` | Published / Pubblicata (with links to the entries) | owner, after the ingest |
| `rejected` | Not used / Non utilizzata (optional reason) | owner |
| `withdrawn` | Withdrawn / Ritirata | contributor (§5.4) |
| `spam` | Sent / Inviato (never told) | automatic checks or owner |

Allowed moves: received → in_review; in_review ↔ needs_info; in_review → accepted | rejected |
spam; needs_info → in_review (on the contributor's answer) | rejected; accepted → published |
in_review; any state except spam → withdrawn. Every move is an `event` row (who, when, from,
to). "Decision" for retention = the move to `published`, `rejected`, `spam` or `withdrawn`.

### 5.3 The form

Fields and instructions as in the study §5.4, with these changes: the email field reads "Only
if you want to be told when it is published or receive questions. Never shown; deleted 90 days
after our decision." Spam layers 1–7 as in the study §4.2 (body size, per-IP and global rate
limits, field limits, honeypot, fill time, proof of work, content checks). Consent, age (16+),
licence checkboxes and the short notice as in the study §6.8–§7, adjusted to this design (no full
text by email; the receipt link).

On success the page shows the reference (`RS-2026-0042`) and the **receipt link** once, with a
copy button and the advice to keep it. If an email was given, it is **not** sent there at this
point: no email goes to an address typed by a stranger until the owner acts (anti-abuse; study
§4.2).

### 5.4 The receipt link

- `https://bibliamap.gabudev.cloud/research/status/<token>`: 32 random bytes, base64url; the
  database stores only its SHA-256. A frontend page calls `GET /api/receipt/<token>`.
- Shows: reference, date, title, current state with its label, the owner's questions and the
  contributor's answers, links to the published entries, credit choice.
- Actions (POST, same token): answer a question (text, same limits as the reasoning field);
  change credit (remove the name at once; add or change it as a **proposed name** that the owner
  approves on the admin page before it is shown); add, change or remove the email; withdraw the
  submission (wipes personal data and text, keeps a tombstone; facts already published stay
  under the licence, without the name).
- A name (initial or proposed) is checked: ≤ 80 characters, letters, spaces, `.'-`, no digits
  runs longer than 4, no URL or `@`. The first name is shown only when the owner publishes the
  submission, so the owner sees it before it is public.
- `Cache-Control: no-store`, `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex`. Rate
  limited per IP like the form. A lost link cannot be recovered except by the owner (the
  reference plus the email, if given, through the privacy contact).

### 5.5 Admin area

- Server-rendered pages under `/api/admin/` (no admin code in the public React bundle): login,
  forgot password, list (filter by state), submission page, contributors page.
- **One admin account.** Created once on the VPS with a CLI subcommand
  (`bibliamap-submissions admin create --email <owner address>`, password read from the
  terminal), stored as argon2id. Login form: email + password; 5 failed attempts per 15 minutes
  per IP and per account → wait.
- **Forgot password:** enter the admin email; if it matches, Resend sends a single-use link valid
  30 minutes (token hashed in the database); the page always answers the same way, whether the
  email matched or not.
- **Session:** random id in a cookie `__Host-bm_admin` (`Secure`, `HttpOnly`, `SameSite=Strict`,
  `Path=/`), 12 hours idle, 7 days absolute; POSTs also check `Origin` and a per-session CSRF
  token. Strictly technical cookie: no banner.
- Submission page: the fields as escaped text (Markdown shown as text, never rendered as HTML),
  the stage buttons, "Ask a question" (text box; stored, shown on the receipt page; if an email
  exists, Resend sends "There is a question about your submission RS-…; open your link"
  without the question text), "Copy as ingest notes" (study §5.2) and "Mark published" with the
  entry ids it became.
- Credits page: every credit (id, display name, submission, state); approve or refuse a
  proposed name; edit or clear a name on request.
- "Delete personal data" on any submission, as in the study §6.7.

### 5.6 Email

All through Resend's HTTPS API with plain `reqwest` behind a `Mailer` trait (study §2.1), text
only, idempotency key = event id. Sender e.g. `BibliaMap <bibliamap@gabudev.cloud>` (env).

| Email | To | Content |
| --- | --- | --- |
| New submission | owner (`MAIL_TO`, env) | reference, kind, title (≤ 120 chars), link to the admin page. No name, email, IP or body. |
| Contributor answered | owner | reference, link |
| Password reset | admin email | single-use link |
| Question for you | contributor's email, if given | reference, "open your link"; no text |
| Published | contributor's email, if given | reference, "your research is on the timeline", open the private receipt link you kept (no link in the email because only the token hash is stored) |

Failed sends are retried by a background task (rows `email_pending`); the global daily cap of
the study §4.2 applies to all mail.

**Superseded in part by the owner decision of 2026-12-09.** Mail is now HTML plus a plain-text
part. The owner's new-submission notice carries the whole submission (title, claim, sources,
reasoning, credit name, contributor email, spam check), the contributor's private link and the
admin link; "Contributor answered" carries the answer. Contributor mail ("Question for you" with
the question, "Published") carries the private receipt link. The link is derived from
`CHALLENGE_SECRET`, the id, a generation and a per-row nonce, so only its hash is stored and the
outbox rebuilds it at send time; when it cannot (the secret changed), the mail goes out without
it. Details: `.superpowers/sdd/2026-12-05-research-submissions/emails-brief.md`.

### 5.7 Contributors and credit

- **One credit per submission** (my call; see §8): on submit with credit = yes, the service
  creates a credit (`id`, display name, `credited = true`, submission). Id format `c_` + 10
  characters of `[a-z0-9]` (random). The same person sending twice has two credits with the same
  name; no merging, so each receipt link controls only its own credit, and withdrawing one
  submission removes only that credit.
- When the owner imports accepted research, the TOML entries get
  `contributedBy = ["c_…"]` (one or more ids). Only the id is committed.
- Crate change (`bibliamap-timeline`): accept `contributedBy` on people, events, places,
  prophecies and the other entry kinds that take `sources`; validate the id format; pass it to
  the compiled output. No name anywhere in the data.
- Public endpoint `GET /api/contributors?ids=c_a,c_b` → `{"c_a": "Name"}` for ids that are
  credited, approved by publication, not withdrawn; unknown or uncredited ids are simply
  absent. Cached 10 minutes (`Cache-Control: public, max-age=600`), rate limited.
- Frontend: an entry with `contributedBy` asks the endpoint (batched per page) and shows
  "Research by …" / "Ricerca di …"; if the call fails or returns nothing, nothing is shown.
- Withdrawing credit (receipt page or owner) takes effect within the cache time, with no commit.

### 5.8 Storage and retention

Tables (SQLite, migrations by `user_version`): `submission` (as in the study §3, plus
`receipt_hash`, `contributor_id`), `question` (submission, at, from owner|contributor, text),
`event`, `credit` (id, submission, name, proposed_name, credited), `admin` (email, password hash),
`session`, `reset_token`, `email_outbox`, `ip_key` (daily HMAC keys).

Retention as in the study §6.6, with: email address deleted 90 days after the decision;
receipt tokens of withdrawn submissions deleted with them; a credited name kept while it is
credited, and with it the receipt hash and the credit row (no content), so the contributor
keeps control of the name after the content purge; sessions and reset tokens deleted on expiry.

Open items cannot stay forever (my call; values adjustable): `needs_info` with no answer for
60 days → `rejected` ("no answer"); any item in `received`, `in_review` or `accepted` untouched
for 12 months → the owner gets one reminder email, and after 3 more months → `rejected`
("expired"). Both are automatic moves logged as events; the privacy notice states them. Purge task hourly; nightly backup
kept 7 days (study §3).

### 5.9 Deploy and config

As in the study §8 (second container, Traefik `PathPrefix(/api)`, `/research/*` served by the
frontend, Dockerfile, health check, workflow), with env vars: `RESEND_API_KEY` (secret),
`MAIL_FROM`, `MAIL_TO`, `ADMIN_EMAIL`, `CHALLENGE_SECRET` (secret), `SESSION_SECRET` (secret),
`DATABASE_PATH`, `PUBLIC_BASE_URL`, `GLOBAL_DAILY_LIMIT`, `RUST_LOG`, `CONTROLLER_NAME`,
`PRIVACY_CONTACT`. `MAIL_TO`, `ADMIN_EMAIL`, `CONTROLLER_NAME` and `PRIVACY_CONTACT` live only
in the VPS `.env`, never in git. The study's `MAIL_MODE` and
`ADMIN_LINK_SECRET` are dropped.

### 5.10 Privacy notice

The study's notice (§6.8) changes: Resend carries only the notification emails above, and the
contributor's email if given; data is read on the admin page. The full notice page (EN/IT;
Italian is the reference text) lists retention (with the automatic moves of §5.8), rights,
Resend as processor and the US transfer. The controller's name and the privacy contact are not
in the frontend source: the page reads them from `GET /api/privacy-contact` (from the env
vars), so they stay out of git. The builder writes the notice, consent and licence texts from
the study's drafts; they are drafts until the legal check (§9).

## 6. Decided by the owner

- Rust service with a framework of my choice (axum); own server; reuse Resend on gabudev.cloud.
- Admin area to read submissions; Resend for notifications and the admin login's forgotten
  password; almost no personal data in emails, a title or summary at most.
- Contributor ids in the database, names resolved live, never committed.
- Option A for following a submission: receipt link for all + optional email, deleted 90 days
  after the decision.
- Stages: sent, in review, …, published (the in-between and end states above are my proposal).
- Spam filter and moderation; fixed fields plus Markdown instructions; ask whether to credit.

## 7. Left to the builder

Crate layout and module names; HTML of the admin pages (plain, accessible, the site's tokens);
exact error texts (EN/IT/PT); the proof-of-work implementation choice (study §4.3); test
structure (handlers against in-memory SQLite and a fake `Mailer`); the frontend page layouts
within the existing design system.

## 8. Calls made after the builder check

1. Credit is per submission, not per person (no merging): each receipt link controls only its
   own name, withdrawal is exact, and control survives the content purge.
2. Languages: EN and IT, as the site has today; PT comes with the site's PT.
3. A new or changed name is shown only after the owner approves it; removing a name is
   immediate.
4. Automatic moves for stale items (60 days without answer; 12 + 3 months untouched).
5. Controller name and privacy contact from env vars, served by the service.

## 9. Open before launch (not blocking the build)

The study's **[legal check]** list (§6.12); the controller name and privacy contact address to
show (env vars; the mailbox must exist); the Traefik forwarded-headers and access-log
settings on the VPS (study §4.1, §6.5); whether the site is public (nginx still sends `noindex`).
