# Research submissions: study for a small Rust service

Date: 2026-12-05. Status: study, nothing built. Not legal advice: every point marked
**[legal check]** needs a human, ideally a lawyer or privacy professional, before launch.

## 0. What is being built, in one paragraph

A form on the site (`/research/submit` or similar, EN/IT/PT) lets anyone send research for the
timeline: a claim, its basis, and a Markdown body. A small Rust service behind `/api` checks the
request against spam, stores it in SQLite, and emails it to the owner through Resend. The owner
accepts, rejects or marks it as spam with a signed link in the email. An accepted submission is
turned into timeline data with `review = "pending"` (the existing `timeline-ingest` workflow), with
the sender's name credited only if the sender asked for it.

Repo facts this study builds on:

- `deploy/docker-compose.yml`: one container (`bibliamap-frontend`, nginx) on the external
  `vps-reverse` network, Traefik router ``Host(`bibliamap.gabudev.cloud`)``, TLS via `myresolver`.
- `.github/workflows/deploy.yml`: test job (fmt, clippy, `cargo test --workspace`, frontend tests,
  e2e), then `docker build ./frontend` pushed to GHCR, then `scp docker-compose.yml` + `docker
  compose pull && up -d` over SSH.
- Workspace `Cargo.toml`: edition 2024, toolchain 1.100.0, exact pins (`=x.y.z`); already pins
  `rusqlite = "=0.43.0"` (bundled), `reqwest = "=0.13.5"` (rustls), `serde`, `serde_json`,
  `sha2`, `chrono`, `thiserror`, `anyhow`.
- `docs/timeline/research-rules.md`: every fact needs a basis (verse; JW publication with locator
  and the link opened; historical source), confidence levels, and `review = "pending"` for
  anything not checked by the owner. The form's fixed fields mirror these rules.
- `crates/bibliamap-timeline/src/markdown.rs` already parses the Markdown subset used by research
  articles; the service can reuse it later to warn about constructs the articles do not support.
- `frontend/nginx.conf` sends `X-Robots-Tag: noindex, nofollow` and calls the site "Private site
  (owner + friends)". The owner now describes the site as public. The privacy analysis below
  assumes a public site open to EU visitors.

## 1. Framework

All three candidates are far faster than this service will ever need (a few requests a day).
The choice is about maintenance, ecosystem and how little code the service needs.

| | axum | actix-web | Rocket |
| --- | --- | --- | --- |
| Current version (crates.io, checked 2026-12-05) | 0.8.9, 2026-04-14 | 4.21.0, 2026-12-04 | 0.5.4, 2026-11-19 (0.6.0-rc.1, 2026-11-21) |
| Maintainer | tokio-rs (same org as tokio, hyper, tower) | actix org | single lead maintainer plus contributors |
| Middleware | tower / tower-http: body limit, timeout, tracing, compression, all reusable | own middleware system; tower crates not directly usable | own fairings; tower not usable |
| Rate limiting | `tower_governor` 0.8.0 or `governor` 0.10.4 directly | `actix-governor` | hand-written or `governor` |
| Runtime | plain tokio | tokio, one runtime per worker thread | tokio |
| Forms / JSON | extractors (`Json`, `Form`), serde | extractors, serde | strong typed forms with validation |
| Risk | 0.x version: a 0.9 will bring breaking changes (pins make that a planned upgrade) | none special; heavier API for a tiny service | a 0.6 major is in release candidate, so code written now against 0.5 faces a migration soon |

Poem (3.1.12) was also looked at: its last release is 2025-07-28, over a year old, so it is not a
good bet for a new service.

**Recommendation: axum.** Smallest surface for a handful of routes, plain tokio, and the tower
ecosystem gives body limits, timeouts and tracing as one-line layers. Its maintainers also own
tokio and hyper, which lowers the risk of abandonment. actix-web is a sound second choice;
nothing here needs its extra throughput.

Proposed pins (versions current on crates.io on 2026-12-05):

| Crate | Version | Use |
| --- | --- | --- |
| `axum` | `=0.8.9` | routing, extractors |
| `tokio` | `=1.54.1` | runtime (`macros`, `rt-multi-thread`, `net`, `signal`) |
| `tower-http` | `=0.7.1` | `RequestBodyLimitLayer`, `TimeoutLayer`, `TraceLayer`, security headers |
| `governor` | `=0.10.4` | keyed rate limiter (in memory) |
| `axum-client-ip` | `=1.3.1` | `RightmostXForwardedFor` extractor (optional; 10 lines by hand also do) |
| `rusqlite` | `=0.43.0` (already in workspace) | storage |
| `reqwest` | `=0.13.5` (already in workspace; add the async `json` path) | Resend HTTPS call |
| `hmac` + `sha2` | `sha2 =0.11.2` already pinned | signed links, IP hashing, proof of work |
| `lettre` | `=0.11.25` | only if the SMTP alternative is chosen |

`tower_governor` 0.8.0 (2025-08-14) works with axum, but its `SmartIpKeyExtractor` reads
`X-Forwarded-For`, `X-Real-Ip` and `Forwarded` in that order and its docs give no warning about
spoofing; a custom key (rightmost `X-Forwarded-For`, see §4) is safer. With only one limited
route, calling `governor` directly in the handler is simpler than the layer.

Sources: [axum](https://crates.io/api/v1/crates/axum),
[actix-web](https://crates.io/api/v1/crates/actix-web),
[rocket](https://crates.io/api/v1/crates/rocket), [poem](https://crates.io/api/v1/crates/poem),
[tokio](https://crates.io/api/v1/crates/tokio),
[tower-http](https://crates.io/api/v1/crates/tower-http),
[governor](https://crates.io/api/v1/crates/governor),
[tower_governor docs](https://docs.rs/tower_governor/latest/tower_governor/),
[axum-client-ip docs](https://docs.rs/axum-client-ip/latest/axum_client_ip/),
[lettre](https://crates.io/api/v1/crates/lettre).

## 2. Email

### 2.1 Resend

What Resend needs:

- **A verified sending domain.** Resend recommends a subdomain so the root domain's reputation is
  isolated, e.g. `mail.gabudev.cloud` or `send.bibliamap.gabudev.cloud`. The dashboard generates
  the DKIM and SPF records (TXT, plus MX or CNAME on a return-path subdomain, `send.<domain>` by
  default); copy the exact values from the domain's Records tab. Verification usually takes
  minutes, up to 72 hours. Add a DMARC record after verification. A CNAME must not be proxied
  (e.g. Cloudflare orange cloud off).
- **An API key** in an env var (`RESEND_API_KEY` is the SDK's default name). Keys take a
  permission and an optional domain restriction: create one restricted to the sending domain and
  to sending only, if the dashboard offers that level.
- **Limits** (free plan): 3,000 emails a month, 100 a day, 3 domains, 30-day data retention.

Calling it from Rust:

- Official SDK `resend-rs` 0.39.0 (2026-12-01), async, needs tokio. It is pre-1.0 and moved
  0.36 → 0.39 in three weeks, so expect breaking changes.
- The API is one call: `POST https://api.resend.com/emails`, `Authorization: Bearer <key>`, JSON
  `{from, to, subject, text, reply_to}`; response `{"id": …}`. An optional `Idempotency-Key`
  header (kept 24 h) makes retries safe.
- **Recommendation:** plain `reqwest` (already pinned in the workspace) behind a small `Mailer`
  trait, with `text` only (no HTML, so no injection into the owner's mail client), the submission
  id as idempotency key, and `reply_to` set to the sender's address only when they gave one. Never
  put the sender's address in `From` (DMARC would fail). The trait makes the SMTP alternative and
  tests a swap, not a rewrite.

Where Resend keeps data:

- Resend's GDPR page states that customer data, **including message content and delivery logs,
  is stored in the United States**, whatever sending region is chosen; the region (e.g.
  `eu-west-1`, Ireland) only decides where mail is routed from. There is no EU data residency
  setting.
- Retention: email and log data 30 days on Free/Pro/Scale (flexible only on Enterprise); data
  deleted within 90 days of account termination; single sent emails can be removed on request
  through support.
- DPA: incorporated into the Terms of Service, pre-signed and executed at sign-up (a signed copy is
  downloadable from the dashboard). Transfers rely on the **EU-US Data Privacy Framework**
  (Resend states it is certified, including the UK extension) and, independently, on **EU
  Standard Contractual Clauses** incorporated in the DPA (Module Two when the customer is
  controller). Primary processing is in the US. Sub-processors are all US-based (AWS, Cloudflare,
  Datadog, PlanetScale, Supabase, Snowflake, Tinybird, Anthropic and others); 14 days' notice
  before a new one is added.
- DPF status: the EU General Court dismissed the Latombe challenge on 2025-09-03; an appeal to
  the Court of Justice (C-703/25 P) was lodged on 2025-10-31. I found no ruling on it. The
  framework therefore still stands, and the SCCs in Resend's DPA are the fallback if it falls.
  **[legal check]** Confirm Resend's entry on the official DPF list (the list page did not render
  for automated reading) and the appeal status at launch.

Sources: [Resend: send with Rust](https://resend.com/docs/send-with-rust),
[domains](https://resend.com/docs/dashboard/domains/introduction),
[add a domain](https://resend.com/docs/dashboard/domains/add-domain),
[regions](https://resend.com/docs/dashboard/domains/regions),
[API keys](https://resend.com/docs/dashboard/api-keys/introduction),
[send-email API](https://resend.com/docs/api-reference/emails/send-email),
[pricing](https://resend.com/pricing),
[retention note](https://resend.com/docs/dashboard/webhooks/how-to-store-webhooks-data),
[GDPR page](https://resend.com/security/gdpr), [DPA](https://resend.com/legal/dpa),
[sub-processors](https://resend.com/legal/subprocessors),
[resend-rs](https://crates.io/api/v1/crates/resend-rs),
[WilmerHale on the appeal](https://www.wilmerhale.com/en/insights/blogs/wilmerhale-privacy-and-cybersecurity-law/20251201-european-court-of-justice-to-review-challenge-to-eu-us-data-privacy-framework).

### 2.2 Without Resend

| Option | How | For | Against |
| --- | --- | --- | --- |
| **A. SMTP to the owner's own mailbox** | `lettre` 0.11.25, authenticated submission (port 587/465) to the owner's mail provider, from and to the owner's domain | No extra processor if the mailbox provider is already used (and EU-hosted); no US transfer for this flow | SMTP credentials of a real mailbox live on the VPS; deliverability and rate limits depend on the provider; one more secret to rotate |
| **B. No email: store only** | SQLite + admin page; the owner checks the page | No processor at all; simplest GDPR story | The owner must remember to look; no push |
| **C. Store + content-free notice** | SQLite holds the submission; Resend (or SMTP) sends only "New submission #42 (event): <link>" with no name, email or text | Push notification, and almost no personal data reaches Resend or the mailbox | The owner reads the text on the admin page, not in the mail client (different from what was asked) |

**Recommendation:** what the owner asked for (full content by email through Resend) is workable
with the DPA and the transfer safeguards above, provided the email carries the minimum: no IP,
the sender's email only in `reply_to`, and the mailbox copy is deleted on the same schedule as
the database (§6.6). Option C is the privacy-friendlier variant and costs one line of config
(`MAIL_MODE=full|notice`); build both modes and let the owner choose. **[owner]**

## 3. Storage

**Keep every submission in SQLite too; email is a copy, not the record.** Reasons:

- Moderation needs state (received / accepted / rejected / spam) and an audit trail; a mailbox has
  neither.
- If Resend fails or the daily cap is hit, nothing is lost: a retry task resends `email_pending`
  rows.
- Erasure and access requests (§6.7) need one place to look up and delete.
- Spam rows can be kept briefly for tuning, without reaching the inbox.

Design:

- `rusqlite` (already pinned, bundled SQLite), one file at `/data/submissions.sqlite3` on a named
  Docker volume; WAL mode; calls in `spawn_blocking` behind a mutex (traffic is tiny).
- Tables: `submission` (id, created_at, state, kind, title, claim, sources JSON, body, name,
  credit, email, lang, licence_version, notice_version, ip_hash, spam_score, spam_reasons,
  decided_at, email_sent_at) and `event` (submission id, at, action, by) for the audit trail.
- Schema migrations: a `user_version` pragma and numbered SQL files run at start.
- Backup: a nightly `sqlite3 .backup` (or `VACUUM INTO`) on the VPS, kept 7 days. Backups follow
  the same retention: a deleted row disappears from backups after 7 days.
- Retention is enforced by a purge task in the service (every hour), so it does not depend on
  anyone remembering. Periods are in §6.6.

## 4. Spam and abuse

Goal: no third-party CAPTCHA, nothing that loads a script from another company, and a form that
a real person fills without noticing the checks.

### 4.1 The client IP behind Traefik

- The service publishes no port; it is reachable only from Traefik over the `vps-reverse`
  network. So every request comes from Traefik and the socket address is Traefik's, not the
  visitor's.
- Traefik trusts incoming `X-Forwarded-*` headers only from `forwardedHeaders.trustedIPs` on the
  entrypoint (default: none; `insecure` is "only for tests"); from untrusted sources it overwrites
  them, and it appends the client address to `X-Forwarded-For`. So the **rightmost** value of
  `X-Forwarded-For` is the address Traefik saw, and it cannot be forged by the visitor.
- Use `axum-client-ip`'s `RightmostXForwardedFor` (v1 dropped the spoofable "leftmost" logic), or
  take the last comma-separated value by hand. Never the leftmost value, never `X-Real-Ip` from
  the client.
- **[owner]** Check the VPS Traefik static config (not in this repo): if `forwardedHeaders.insecure`
  is on, or a CDN sits in front, the rule changes (with a CDN: trust its IP ranges and take its
  header).
- IPv6: rate-limit by the /64 prefix, since one host usually owns a whole /64.

Sources: [Traefik entrypoints reference](https://doc.traefik.io/traefik/reference/install-configuration/entrypoints/),
[Traefik community: untrusted headers are overridden](https://community.traefik.io/t/use-x-forwarded-in-traefik-v2/5206/5),
[axum-client-ip](https://docs.rs/axum-client-ip/latest/axum_client_ip/).

### 4.2 The layers

| # | Check | Where | Action on failure |
| --- | --- | --- | --- |
| 1 | **Body size**: 32 KiB per request (`RequestBodyLimitLayer`); request timeout 10 s | tower-http | 413 / 408 |
| 2 | **Rate limit** per IP (or /64): submit 3/hour and 10/day; challenge endpoint 30/hour. **Global** cap: 50 submissions a day (Resend free plan is 100 emails/day) | `governor`, in memory | 429 with `Retry-After`; over the global cap rows are stored but email waits for the next day |
| 3 | **Field limits**: title ≤ 120 chars, claim ≤ 600, each citation ≤ 200, 1–8 sources, body ≤ 10,000 chars, name ≤ 80, email ≤ 254 and syntactically valid; enums checked; Unicode NFC, control characters (other than newline/tab) rejected | handler | 422 with the field and a message in the form's language |
| 4 | **Honeypot**: a field such as `website`, visually hidden off-screen (not `display:none`), `tabindex=-1`, `autocomplete=off`, `aria-hidden` | handler | answer 202 like a success, store as `spam`, never email |
| 5 | **Minimum and maximum fill time**: the form fetches a signed challenge at load (`GET /api/submissions/challenge`); the server rejects a submission sooner than 5 s or later than 2 h after it | handler, HMAC-signed timestamp | too fast: `spam`; expired: 422 "reload the form" |
| 6 | **Proof of work** (ALTCHA-style, §4.3): the same challenge carries a SHA-256 puzzle solved in the background in the browser | handler | 422 |
| 7 | **Content checks**: no HTML tags (any `<tag` or `</tag` outside code spans; the body is Markdown only); at most 10 links in the whole submission, `https://` only; link hosts outside a known list (`wol.jw.org`, `www.jw.org`, Wikipedia, museum/academic sites added over time) add to the spam score; duplicate body hash within 30 days | handler | HTML: 422 with a clear message. Others: add to a score; a score over the threshold stores as `spam` (no email) |
| 8 | **Moderation**: the owner sees every non-spam submission before anything is published | §5 | — |

Markdown is never rendered to HTML on the server or in the email (the email is `text/plain`). If
the admin page shows it, it shows it as escaped text in a `<pre>`, or later through the existing
article Markdown parser, which builds a block tree rather than raw HTML. So a malicious body
cannot inject script anywhere.

What the server never does: email the sender automatically. A form that sends mail to an address
typed by a stranger is a tool for spamming third parties. The success page shows a reference
number instead (§6.7).

### 4.3 Proof of work versus third-party CAPTCHAs

| | ALTCHA-style PoW, self-hosted | Cloudflare Turnstile | hCaptcha |
| --- | --- | --- | --- |
| Third party at request time | none | Cloudflare | hCaptcha |
| Data sent | nothing beyond the request | client IP, TLS fingerprint, User-Agent, sitekey and origin | similar device signals |
| Use beyond the service | none | Cloudflare also acts as **controller** to improve its bot detection, on its legitimate interest | provider-side processing |
| Privacy notice and transfers | nothing extra | new processor and controller to name, US transfer, possibly consent for device access **[legal check]** | same |
| Strength | slows bulk bots, does not stop a determined human | strong | strong |

ALTCHA: the widget (npm `altcha` 3.8.0, MIT) runs a silent proof-of-work; the vendor states "no
cookies, no tracking". The open-source server part is free; a paid "Sentinel" product adds more.
Rust: the community crate `altcha-lib-rs` 0.3.3 (2026-04-07, about 2,300 downloads) creates and
verifies HMAC-signed, expiring challenges and says it is compatible with the widget, without
saying which protocol version. **Risk:** a low-use crate against a widget at 3.x. Either pin both
and test together, or write the verification (SHA-256 over salt + number, HMAC over the
challenge, expiry check) in the service: about 60 lines, no dependency.

**Recommendation:** layers 1–5 and 7 from day one; add the PoW (6) in the same release if the
widget/crate pair passes a test, or as soon as spam appears. No Turnstile or hCaptcha: their
privacy cost (a US controller seeing every visitor of the form) is out of proportion for a
low-traffic hobby site.

Sources: [ALTCHA](https://altcha.org/), [altcha npm](https://registry.npmjs.org/altcha/latest),
[altcha-lib-rs](https://crates.io/api/v1/crates/altcha-lib-rs),
[altcha-lib-rs README](https://github.com/jmic/altcha-lib-rs),
[Turnstile privacy addendum](https://www.cloudflare.com/turnstile-privacy-policy/).

## 5. Moderation flow

### 5.1 States

```
received ──(automatic checks)──► spam        (no email; purged after 7 days)
    │
    └──► pending ──(owner)──► accepted ──(owner imports into data/timeline)──► imported
                     │
                     ├──► rejected            (purged after 30 days)
                     └──► spam                (purged after 7 days)
any state ──(sender asks to delete)──► deleted (content wiped at once, tombstone kept)
```

A tombstone is `id, created_at, decided_at, final state`: no name, email, IP or text. It lets the
owner count and audit without keeping personal data.

### 5.2 How the owner acts

Three options were weighed:

1. **Email only** (the owner just reads and replies): no state, no audit, nothing to purge.
   Too little.
2. **Protected admin page only**: full control, but no push.
3. **Email with signed action links**, plus a small admin page.

**Recommendation: 3.**

- Each email ends with links `https://bibliamap.gabudev.cloud/api/admin/submissions/<id>?t=<token>`,
  where `token = HMAC-SHA256(ADMIN_LINK_SECRET, id | expiry)`, expiry 30 days, compared in
  constant time.
- **GET never changes state.** Mail security scanners (Outlook Safe Links, Gmail and others)
  open links in emails automatically; a GET that accepted or rejected would fire on its own. The
  GET shows the submission and three buttons that POST (Accept / Reject / Spam) with the same
  token; responses carry `Cache-Control: no-store`, `Referrer-Policy: no-referrer`,
  `X-Robots-Tag: noindex`.
- An admin list (`/api/admin/`) of pending and accepted items, behind a Traefik `basicAuth`
  middleware on `PathPrefix(/api/admin)` (password hash in the compose labels, or a Traefik
  file provider), so a lost email is not a lost submission. The signed-link route sits under the
  same prefix but is excluded from basic auth by its own router, or the owner simply logs in once
  per browser. **[owner]** choose one.
- On **accept**, the admin page offers "Copy as ingest notes": a plain-text block (claim,
  sources with links, body, credit line) ready to paste into the `timeline-ingest` workflow, which
  writes TOML with `review = "pending"`. The owner marks the row `imported` when done. The
  service never writes to `data/timeline/` itself.
- On **reject**, the owner may reply by email (if the sender gave one) with the reason; nothing
  is sent automatically.

### 5.3 Credit in the data

The data model has `reviewedBy` but no field for the person who proposed an entry. Crediting
needs one, e.g. a `contributors` table (`id`, display name) in one file and
`contributedBy = ["<contributor id>"]` on entries, so that removing a name later (consent
withdrawn) is a one-line change. This is a data-model change for a separate plan. **[owner]**

### 5.4 The form: fixed fields and instructions to the sender

Fixed fields follow `docs/timeline/research-rules.md`, so the owner can check a submission in one
pass.

| Field | Required | Notes / instruction shown |
| --- | --- | --- |
| Kind | yes | person, event, place, prophecy, Bible book or chapter (when written / period), other |
| Title | yes | "Short name of what this is about", e.g. "Jehoiakim: start of reign" |
| Existing entry | no | link to the timeline page it concerns, if any |
| Claim | yes | "The fact in one or two sentences: the date, place or link you propose." |
| Sources (1–8 rows) | yes, ≥ 1 | each row: basis (Scripture / JW publication / historical source), citation (`Jer 25:1`, `it-1 p. 460`, author + work + page), link (https; required for a JW publication, as in the research rules) |
| Reasoning (Markdown) | no | arithmetic, disagreements between sources, notes; ≤ 10,000 chars; plain Markdown, no HTML |
| Name | only if credit = yes | "As you want it to appear" |
| Credit | yes (choice) | "Credit me on the site as <name>" / "Do not credit me" (default: not credited) |
| Email | no | "Only if you want an answer. Not published, deleted after <period>." |
| Age | yes | "I am at least 16" (see §6.9) |
| Licence | yes | checkbox with the wording of §7 |
| Privacy | yes | checkbox with the wording of §6.8 |
| Hidden | — | honeypot, challenge token / PoW payload, UI language |

Instructions above the form (all three languages), in short:

- One claim per submission. Cite where you saw it: the verse, the publication and page with its
  link, or the historical source. A claim without a source cannot be used.
- Write in your own words; quote at most a short phrase, with its source. Do not paste whole
  paragraphs from publications or web pages.
- Do not include personal details about yourself or others beyond the name you want credited.
- What happens next: the owner reads every submission. Accepted facts appear on the timeline
  marked "to verify", possibly edited or merged with other research. There may be no reply.

## 6. Privacy (GDPR, owner in Italy)

**Not legal advice.** This section maps the questions and proposes defaults; items marked
**[legal check]** need a qualified person. The Italian authority is the Garante per la protezione
dei dati personali.

### 6.1 Who is controller, and does GDPR apply at all

- The owner, a private individual running a public website, is the **controller**. The household
  exemption (Art. 2(2)(c)) is very unlikely to cover data published on, or collected through, a
  site open to anyone. **[legal check]**
- Resend is a **processor** (DPA, §2.1). The VPS hosting provider is a processor too (it hosts the
  database): its DPA and data location should be checked. **[owner]**
- No DPO is required for this scale; no EU representative needed (the owner is in the EU).

### 6.2 Data collected

| Data | Required | Purpose | Where it goes |
| --- | --- | --- | --- |
| Submission content (claim, sources, reasoning) | yes | evaluate and, if accepted, publish facts | SQLite, email, later `data/timeline/` (facts only) |
| Name | only for credit | credit on the site | SQLite, email, published if credit = yes |
| Credit choice | yes | decide whether to publish the name | SQLite |
| Email address | no | reply to the sender | SQLite, email `reply_to` |
| IP address | technical | rate limiting and abuse prevention | in memory only (rate limiter); in SQLite only as a keyed hash (§6.5) |
| UI language, timestamps, licence/notice versions | yes | answer in the right language; prove what the sender agreed to | SQLite |

**A sensitive point: religious beliefs (Art. 9).** The site follows the chronology of the
publications of Jehovah's Witnesses. A submission, especially with a name credited on such a site,
may let others infer the sender's religious beliefs. The Court of Justice held in C-184/20 (OT,
1 August 2022) that data which *indirectly* reveal a special category fall under Art. 9(1). If that
applies here, processing needs an Art. 9(2) condition; the practical ones are **explicit consent**
(9(2)(a)) and, for what the sender chooses to publish, data "manifestly made public by the data
subject" (9(2)(e)). **[legal check]** The defaults below are built so that explicit consent covers
it either way.

Sources: [Art. 9 GDPR](https://gdpr-info.eu/art-9-gdpr/),
[Covington on C-184/20](https://www.insideprivacy.com/eu-data-protection/special-category-data-by-inference-cjeu-significantly-expands-the-scope-of-article-9-gdpr/).

### 6.3 Lawful basis

| Processing | Proposed basis | Note |
| --- | --- | --- |
| Receiving, storing and evaluating the submission; emailing it to the owner | **Consent** (Art. 6(1)(a)), explicit (Art. 9(2)(a)) given by the required privacy checkbox | Legitimate interest (6(1)(f)) would be enough for ordinary data, but not for Art. 9 data; explicit consent covers both. Withdrawal = deletion of the personal data (name, email), see §6.7 |
| Publishing the name | **Separate explicit consent** (the credit choice), not pre-selected, withdrawable | Withdrawal removes the name from the site (next deploy) |
| Publishing the facts | Not personal data once separated from the name; use rests on the licence (§7) | |
| IP for rate limiting and spam | **Legitimate interest** (6(1)(f)): security of the service | The CJEU (C-582/14, Breyer, 2016) held that a dynamic IP is personal data for a site operator that can have the visitor identified through legal means, and that a site operator may have a legitimate interest in keeping some visitor data to defend against attacks |

Sources: [CJEU press release 112/16 on Breyer](https://curia.europa.eu/jcms/upload/docs/application/pdf/2016-10/cp160112it.pdf).

### 6.4 Minimisation

- **Email optional.** Asked for only "if you want an answer".
- **Name optional** unless the sender wants credit; no surname requirement, a nickname is fine.
- **No IP in the database in clear**, no IP in the email, no IP in application logs.
- **No analytics, no fingerprinting, no third-party scripts** on the form.
- **No automatic emails to the sender** (also an anti-abuse rule, §4.2).
- **No free-text "about you"** field.

### 6.5 IP addresses and logs

- Rate limiter: IP (or IPv6 /64) as a key in memory, gone on restart and after the window.
- Database: `ip_hash = HMAC-SHA256(daily key, ip)`, where the daily key is random and discarded
  after 7 days. It allows "these five spam rows came from the same place this week" and nothing
  more; after 7 days the hash can no longer be linked to anything. The column is cleared after 7
  days too.
- Application logs: method, path, status, latency, submission id; never the body, the name, the
  email or the IP. Docker `json-file` logs with `max-size` and `max-file` so they rotate within
  days.
- Traefik access logs on the VPS also hold IPs for every request (site and API): check whether
  they are on and how long they are kept. **[owner]** The Garante's own notice, for comparison,
  says its navigation data "non persistono per più di sette giorni" and masks IPs by zeroing the
  last two bytes for statistics.

Source: [Garante, informativa](https://www.garanteprivacy.it/it/informativa-protezione-dati).

### 6.6 Retention (proposal)

| Data | Kept | Then |
| --- | --- | --- |
| Spam (automatic or manual) | 7 days | deleted, tombstone only |
| Rejected | 30 days after the decision | deleted, tombstone only |
| Accepted / imported: content | 12 months after import (questions, audit) | deleted; the facts live on in `data/timeline/` without personal data |
| Email address | until 90 days after the decision | deleted (earlier on request) |
| Name, credit = no | with the content | deleted with it |
| Name, credit = yes | as long as it is credited on the site | removed on withdrawal |
| IP hash | 7 days | cleared |
| Backups | 7 days rolling | deleted data leaves backups within 7 days |
| Resend copy | 30 days (Resend's fixed retention) | deleted by Resend |
| Owner's mailbox copy | same as the database row: rejected/spam 30 days, others 12 months | **manual**, or a folder rule that deletes mail older than N days, if the mail provider has one **[owner]** |
| Git history | facts only; the credited name if it is committed | a name in git history survives removal from the current files: keep names in one `contributors` file and see §9 |

### 6.7 Rights (access, rectification, erasure, withdrawal, objection)

- The success page shows a **reference** (e.g. `RS-2026-0042`) and a privacy contact address
  (e.g. `privacy@gabudev.cloud`, an inbound mailbox the owner reads). **[owner]**
- A request quoting the reference (and coming from the email given, if any) is enough to find the
  row. The owner answers within one month (Art. 12(3)).
- Erasure / withdrawal: wipe name, email, IP hash and text; keep a tombstone; remove a credited
  name from the site in the next deploy. Facts already published may stay (licence, §7) without
  the name.
- An admin action "Delete personal data" does this in one click and logs the event.

### 6.8 Privacy notice and consent wording

The form shows a short notice next to the submit button and links to the full one (a page on the
site, in EN/IT/PT). The full notice must contain the Art. 13 items: controller identity and
contact; purposes and legal bases (and the legitimate interest for IPs); recipients (Resend, the
VPS host); the US transfer and its safeguards (DPF, SCCs, how to get a copy); retention periods;
the rights (access, rectification, erasure, restriction, objection, portability); the right to
withdraw consent; the right to complain to the Garante; whether data are required and what
happens if not given; no automated decision-making (the spam filter only holds a message back;
a human decides everything else; **[legal check]** whether automatic spam marking needs mention).

Short notice, in plain words (draft, English):

> We use what you send to check your research and, if it is right, to add the facts to the
> timeline. Your name is shown only if you ask for it. Your email, if you give it, is used only
> to answer you and is deleted within 90 days of our decision. The form is delivered to us by
> email through Resend, a US provider (EU-US Data Privacy Framework and Standard Contractual
> Clauses). We keep a blurred trace of your IP address for 7 days to stop abuse. You can ask to
> see or delete your data at any time. Full notice: <link>.

Checkboxes (none pre-ticked):

- Required: "I have read the privacy notice and I agree that BibliaMap stores and reads my
  submission, including anything it may reveal about my beliefs, for the purposes described
  there. I can withdraw this at any time."
- Credit (radio, default "Do not credit me"): "Credit me on the site as: [name]". Helper text:
  "Your name will appear next to the facts you contributed, on a site about Bible chronology
  according to the publications of Jehovah's Witnesses. You can ask to remove it at any time."
- Required: the licence checkbox (§7).
- Required: "I am at least 16 years old."

Record of the consent: store `notice_version`, `licence_version`, timestamp and the choices with
each row (Art. 7(1): the controller must be able to show consent was given).

Sources: [Art. 13 GDPR](https://gdpr-info.eu/art-13-gdpr/).

### 6.9 Children

- In Italy, a minor can consent alone to information-society services from **14** (art.
  2-quinquies Codice privacy, implementing Art. 8 GDPR); under 14 a parent must consent, and
  information for minors must be in especially clear language.
- Other EU countries set 13 to 16. A single threshold of **16** covers every member state and
  avoids parental-consent flows. Proposal: "I am at least 16" checkbox. **[legal check]**
  Whether Art. 8 applies to this form at all, and whether a checkbox is reasonable verification
  here (some Italian commentary says a bare checkbox is not enough for services aimed at minors;
  this one is not aimed at them).

Sources: [art. 2-quinquies, Brocardi](https://brocardi.it/codice-della-privacy/parte-i/titolo-i/capo-ii/art2quinquies.html).

### 6.10 Cookies

The form needs none. The challenge token travels in the form body, not in a cookie. If an
admin session cookie is used (basic auth needs none), it is strictly technical. The Garante's
2021 cookie guidelines say technical cookies need no consent, only information, which can be
given on the home page or in the general notice. No banner is needed as long as nothing
non-technical is added. The ALTCHA widget sets no cookies, per the vendor.

Source: [Garante, Linee guida cookie, 10 June 2021](https://www.garanteprivacy.it/home/docweb/-/docweb-display/print/9677876).

### 6.11 Records the owner keeps

- **Record of processing (Art. 30).** Organisations under 250 people are exempt *unless* the
  processing is not occasional, is likely to result in a risk, or includes Art. 9 data. A
  standing submission form is not occasional, and Art. 9 may apply, so assume the exemption does
  **not** apply: keep a one-page record (controller, purposes, categories of people and data,
  recipients, the US transfer, retention, security measures). A Commission proposal (2025) would
  narrow the record duty to high-risk processing; it is not law as far as this study found.
  **[legal check]**
- The Resend DPA (signed copy from the dashboard) and the VPS host's DPA.
- The versions of the privacy notice and licence text, with dates.
- A short log of rights requests and of any breach (Art. 33(5) requires documenting breaches
  even when not notified).
- A DPIA is very probably not required at this scale; note the reasoning in the record. **[legal
  check]**

Sources: [Art. 30 GDPR](https://gdpr-info.eu/art-30-gdpr/),
[EDPB on the record-keeping simplification](https://www.edpb.europa.eu/news/targeted-modifications-of-the-gdpr-edpb-edps-welcome-simplification-of-record-keeping_en),
[EDPB SME guide](https://www.edpb.europa.eu/sme-data-protection-guide/home_en).

### 6.12 What needs a human or legal check (summary)

1. Whether Art. 9 applies (indirect religious data) and whether explicit consent is the right
   condition.
2. Household exemption: confirm it does not apply.
3. DPF listing of Resend and the status of appeal C-703/25 P at launch.
4. Age threshold (14 in Italy vs 16 for all) and how to check it.
5. Whether the record of processing is required, and whether a DPIA is.
6. The final wording of the notice, consent and licence in all three languages (Italian is the
   reference text for an Italian controller).
7. The licence wording versus Italian copyright law (moral rights, §7).

## 7. Licence of submitted content

Facts (a date, a place, a family tie) are not protected by copyright; the sender's wording and
selection may be. The owner needs to be free to edit, merge, translate and publish, and to keep
doing so after the sender changes their mind about credit. The repo is `UNLICENSED`, so a
Creative Commons licence on submissions would be odd (CC BY would also oblige attribution, which
clashes with "do not credit me"). A short non-exclusive grant is simpler.

What the sender agrees to:

1. The text is their own work, or quotes only short passages with their source.
2. A free, non-exclusive, worldwide, permanent licence to use, edit, shorten, translate, combine
   with other material and publish the content, as part of BibliaMap and its data, in any form.
3. No promise to publish, to keep it unchanged, or to answer.
4. Credit exactly as chosen in the form; the choice can be changed later (name added or removed).

Wording proposal (English; IT and PT translated from the Italian reference text):

> I confirm that this submission is my own work, and that anything I quote from others is short
> and cited. I give BibliaMap a free, non-exclusive, worldwide and permanent licence to use,
> edit, translate, combine and publish this submission, in whole or in part, on the site and in
> its data. BibliaMap may publish it, change it or not use it at all. My name is shown only if I
> chose to be credited, and I can change that choice at any time.

**[legal check]** Under Italian copyright law (L. 633/1941) moral rights such as attribution and
integrity cannot be waived entirely; "may edit" and "credit only if chosen" may need softer
phrasing, e.g. "edits that do not distort the meaning".

## 8. Deploy

### 8.1 Shape

- New crate `crates/bibliamap-submissions` (binary) in the workspace, so the existing CI job
  (fmt, clippy `-D warnings`, `cargo test --workspace`) covers it with no change.
- Second container `bibliamap-submissions` in `deploy/docker-compose.yml`, on `vps-reverse`, no
  published ports, a named volume `bibliamap-submissions-data:/data`.
- **Same origin, so no CORS:** Traefik router
  ``Host(`bibliamap.gabudev.cloud`) && PathPrefix(`/api`)`` on the same `websecure` entrypoint
  and cert resolver. Traefik's default priority is the rule length, so the longer `/api` rule
  already beats the frontend's `Host(...)` rule; set `priority` explicitly anyway so a later edit
  cannot flip it. The frontend calls `fetch('/api/submissions', …)`; Vite's dev server proxies
  `/api` to a local instance.
- Labels, in outline:

  ```yaml
  - traefik.enable=true
  - traefik.docker.network=vps-reverse
  - traefik.http.routers.bibliamap-api.rule=Host(`bibliamap.gabudev.cloud`) && PathPrefix(`/api`)
  - traefik.http.routers.bibliamap-api.priority=100
  - traefik.http.routers.bibliamap-api.entrypoints=websecure
  - traefik.http.routers.bibliamap-api.tls.certresolver=myresolver
  - traefik.http.services.bibliamap-api.loadbalancer.server.port=8080
  # admin list behind basic auth (see §5.2)
  ```

- The service sets its own headers on every response: `X-Content-Type-Options: nosniff`,
  `X-Robots-Tag: noindex`, `Cache-Control: no-store`, `Referrer-Policy: no-referrer` on admin
  routes; a strict CSP (`default-src 'none'; form-action 'self'; style-src 'self'`) on the
  server-rendered admin pages.
- Admin POSTs check `Origin` equals the site origin (CSRF guard; the token in the form is a
  second guard).

### 8.2 Image

- Multi-stage Dockerfile at `crates/bibliamap-submissions/Dockerfile`, built with the repo root as
  context (the workspace needs it): `rust:1.100` builder with `cargo build --release -p
  bibliamap-submissions`, runtime `debian:*-slim` or distroless `cc` (rustls and bundled SQLite
  need no system OpenSSL or libsqlite). Non-root user; `/data` owned by that user.
- No BuildKit cache mounts, for the same reason as the frontend Dockerfile (the owner's legacy
  builder rejects `--mount`).
- Health: `GET /api/health` returns 200 when the database opens (no Resend call: an outage at
  Resend must not take the form down; rows wait in `email_pending`). Distroless has no `wget`, so
  the binary takes a `--health` flag that calls its own endpoint, used as the Docker
  `HEALTHCHECK` with the same fast start settings as the frontend.
- Graceful shutdown on SIGTERM (`axum::serve(...).with_graceful_shutdown`).

### 8.3 Configuration

| Env var | Example | Secret |
| --- | --- | --- |
| `RESEND_API_KEY` | `re_…` (sending-only, domain-restricted) | yes |
| `MAIL_FROM` | `BibliaMap <submissions@mail.gabudev.cloud>` | no |
| `MAIL_TO` | the owner's address on `gabudev.cloud` (filtered into a folder) | no |
| `MAIL_MODE` | `full` or `notice` (§2.2) | no |
| `ADMIN_LINK_SECRET` | 32 random bytes, base64 | yes |
| `CHALLENGE_SECRET` | 32 random bytes (PoW / fill-time HMAC) | yes |
| `DATABASE_PATH` | `/data/submissions.sqlite3` | no |
| `PUBLIC_BASE_URL` | `https://bibliamap.gabudev.cloud` | no |
| `GLOBAL_DAILY_LIMIT` | `50` | no |
| `RUST_LOG` | `info` | no |

Secrets live in a `.env` file in the deploy folder on the VPS (`chmod 600`, created once by hand,
never in git), referenced with `env_file:` in compose. The workflow keeps copying only
`docker-compose.yml`, so the secrets never pass through CI. The daily IP-hash keys are generated
by the service and stored in the database, not configured.

### 8.4 Workflow

In `build-and-push`, next to the frontend build:

```
docker build -t ghcr.io/<owner>/bibliamap-submissions:latest -f crates/bibliamap-submissions/Dockerfile .
docker push ghcr.io/<owner>/bibliamap-submissions:latest
```

The deploy job is unchanged: `docker compose pull && up -d --remove-orphans` starts both
containers. Tests for the service (handlers with an in-memory SQLite and a fake `Mailer`) run in
the existing `cargo test --workspace` step.

Frontend: a submit page under `frontend/src/pages/` with strings in the EN/IT/PT dictionaries,
the privacy notice page, and the ALTCHA widget (npm, bundled, no CDN) if the PoW layer is used.

## 9. Open questions for the owner

Only those that change what gets built:

1. **Email content:** full submission in the email (as asked), or a content-free notice with
   the text on the admin page (§2.2 C)? Default proposal: build both, start with `full`.
2. **Sending domain:** which subdomain to verify at Resend (e.g. `mail.gabudev.cloud`), and the
   `MAIL_TO` and privacy-contact addresses. Does the mail provider support auto-deleting old mail
   in a folder (for retention)?
3. **Admin access:** signed links only, or also the basic-auth list page (recommended)? Should
   the signed-link page also require basic auth?
4. **Credit in the data model:** add `contributors` / `contributedBy` (§5.3)? And is the git
   repository public: a credited name committed to a public history cannot be fully removed
   later. If it is, keep names out of git (e.g. served from the database at build time) or
   accept the rewrite cost.
5. **Public or private site:** nginx still says "Private site (owner + friends)" with `noindex`.
   If the site stays private, the privacy work is the same but spam pressure is far lower; PoW
   could wait.
6. **Age threshold:** 16 for everyone (proposed) or 14 (Italian rule)?
7. **Traefik:** the entrypoint's `forwardedHeaders` settings and access-log retention on the VPS,
   and whether any CDN sits in front (changes how the client IP is read, §4.1).
8. **Reply to senders:** will the owner answer by email at all? If never, the email field can be
   dropped entirely, which removes most of the personal data.
