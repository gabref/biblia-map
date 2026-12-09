# Admin moderation pages: design

Date: 2026-12-09. Status: design for implementation; nothing in `crates/` was changed.

The private pages under `/api/admin/` where the owner reviews research submissions. This folder
holds the replacement stylesheet, static mockups whose markup is what the Rust code should emit,
and screenshots.

| File | What it is |
| --- | --- |
| `admin.css` | Complete replacement for `crates/bibliamap-submissions/src/admin/admin.css` |
| `list.html`, `list-empty.html` | The queue ("All open" with a success banner; an empty tab) |
| `detail-new.html` | Submission in `received` |
| `detail-in-review.html` | Submission in `in_review`, Reject opened (extra, not in the brief) |
| `detail-needs-info.html` | Submission in `needs_info`, with a conversation and a proposed name |
| `detail-accepted.html` | Submission in `accepted`: ingest notes and Mark published (extra) |
| `detail-spam.html` | Submission in `spam`: spam signals and Not spam |
| `confirm-danger.html` | Confirm page for "Delete personal data" |
| `credits.html` | Credits, with an error banner |
| `signin.html`, `forgot.html`, `reset.html`, `message.html` | Signed-out pages (`message.html` is `html::message`) |
| `receipt-link.html` | Result of "New receipt link" |
| `shots/<page>-<360\|1280>-<light\|dark>.png` | Full-page screenshots, viewport 360×800 and 1280×900 |

## 1. Rationale

The old pages were one long definition list of 19 database fields, a wide table and a row of
identical buttons. The owner could not tell what state a submission was in, what to do, or what
a button would do to the contributor. The redesign answers three questions on every page, in
this order: **where is it, what do I do next, what will the contributor see.**

- **Plain state names.** `received` is shown as "New", `needs_info` as "Waiting for answer".
  Each state has one chip colour; the word is always there, colour only helps.
- **"What to do next" box** at the top of every submission, with the label the contributor sees
  on their receipt page.
- **Content first, in reading order**: claim, sources, reasoning, conversation, contributor.
  Dates, versions and ids go in a closed "Record" block.
- **One actions panel**: one primary step (lapis), other actions folded behind their name with a
  one-line description, and a separated red Danger zone. Under every button: what it does, what
  the contributor sees, whether an email is sent.
- **Site design system** ("The Reference Column"): the same tokens, India paper and ink-slate,
  serif page titles, lapis for anything you can act on, gilt for "marked / waiting", full ink for
  "you are here" (the notch on the current nav item and state tab), the margin rule on the hint,
  the sources and the messages. **Red appears only in the Danger zone, on error banners and on
  the "Mail failed" chip.**
- **Phone first.** One column at 360 px, no horizontal scroll, 44 px tap targets, 16 px inputs.
  From 48rem the nine state tabs sit on one line and list cards become rows; from 62rem the
  submission page has two columns (reading left, actions right).
- **No JavaScript**, one stylesheet, no inline styles, no images. The brand mark is inline SVG
  (markup, not a loaded resource, so `default-src 'none'` allows it; it uses presentation
  attributes, never `style`). Interactivity is links, forms, `<details>` and `:has()`.

## 2. The stylesheet and the token test

`admin.css` keeps today's mechanism: the site tokens are copied verbatim into the first `:root`
block, one declaration per line, so `admin_css_uses_the_site_tokens` in `html.rs` passes as it
is (checked with a script that mirrors the test: all 14 required names present, no value differs
from `tokens.css`, `color-scheme: light dark;` present, no `@font-face`, no `url(`).

- Admin-only properties are named `--adm-*`, `--chip-*` and `--next-rule`; none of these names
  exists in `tokens.css`. If you add one, do not reuse a site name with another value.
- It now also copies `--font-serif`, the ink, gilt, success and select families, spacing and radii.
- Fonts are not loaded (CSP has no `font-src`): the stacks fall back to system fonts.
- Themes follow `prefers-color-scheme` through `light-dark()`; there is no `data-theme`.

## 3. Components

Class names are final. Rust can build state classes with `format!("chip chip--{}", state.as_str())`.

### 3.1 Page frame and top bar (`html::page`, `html::admin_bar`, `pages::nav`)

The separate `<nav class="tabs">` is gone: the two section links live in the bar.
`aria-current="page"` goes on the current section (Submissions for the list, a submission, the
confirm page and the receipt-link page; Credits for credits).

```html
<a class="skip" href="#main">Skip to content</a>
<header class="bar">
<a class="brand" href="/api/admin/"><svg class="brand-mark" viewBox="0 0 512 512" fill="none" aria-hidden="true" focusable="false">…</svg><span class="brand-name">BibliaMap</span> <span class="brand-tag">admin</span></a>
<nav class="bar-nav" aria-label="Sections"><a href="/api/admin/" aria-current="page">Submissions</a><a href="/api/admin/credits">Credits</a></nav>
<form class="bar-out" method="post" action="/api/admin/logout"><input type="hidden" name="csrf" value="…"><button type="submit" class="btn btn--ghost">Log out</button></form>
</header>
<main id="main" class="page">…</main>
```

Copy the `<svg>` from any mockup (it is the simplified mark from `frontend/public/favicon.svg`).
Under 26rem the wordmark is visually hidden and the mark alone is the home link.

`<main>` modifiers: `page` (submission, 72rem), `page page--list` (list and credits, 58rem),
`page page--narrow` (confirm, receipt link, 34rem), `page page--auth` (signed-out pages, 24rem).

### 3.2 Banner (`flash_html`, `auth::notice`)

```html
<p class="banner banner--ok" role="status">Done. The change is saved.</p>
<p class="banner banner--error" role="alert">That is not possible from this state. Nothing was changed.</p>
<p class="banner banner--warn" role="alert">This page shows the link only once. Copy it before you leave.</p>
```

`done` is the only success code: it gets `banner--ok` and `role="status"`; every other code gets
`banner--error` and `role="alert"`. Suggested texts (the codes stay the same):

| Code | Text |
| --- | --- |
| `done` | Done. The change is saved. |
| `not_allowed` | That is not possible from this state. Nothing was changed. |
| `bad_text` | Not sent: the question is empty, too long or has control characters. |
| `bad_reason` | Not rejected: the reason is too long (600 characters at most) or has control characters. |
| `bad_entries` | Not published: type 1 to 50 entry ids, each lowercase letters and digits with single hyphens, separated by commas or spaces. |
| `bad_name` | Not saved: that name cannot be shown as a credit. |
| `changed` | Nothing was changed: the contributor proposed a different name while you were looking. Check it and try again. |
| `confirm` (new, only if you add the server check of §6) | Nothing was changed: tick the "I understand" box first. |

### 3.3 Buttons

```html
<button type="submit" class="btn btn--primary btn--block">Start review</button>   <!-- the one main step -->
<button type="submit" class="btn btn--block">Send question</button>              <!-- neutral -->
<button type="submit" class="btn btn--ghost">Log out</button>
<a class="btn btn--danger btn--block" href="…/erase">Delete personal data…</a>    <!-- opens a danger -->
<button type="submit" class="btn btn--danger-solid btn--needs-check">Delete personal data</button> <!-- does it -->
```

`btn--needs-check` only dims the button while the form's `.check` box is unticked.

### 3.4 Field, hint, copy box, "I understand" box

```html
<div class="field">
<label for="reason">Reason (optional)</label>
<input type="text" id="reason" name="reason" maxlength="600" aria-describedby="reason-hint">
<p class="hint" id="reason-hint">The contributor reads this text on their receipt page. Write in Italian.</p>
</div>

<textarea id="link" class="copybox" readonly rows="4">https://…</textarea>           <!-- a link -->
<textarea id="notes" class="copybox copybox--notes" readonly rows="14">…</textarea>  <!-- ingest notes -->

<label class="check"><input type="checkbox" name="understood" value="1" required> <span>I understand that a rejection cannot be undone.</span></label>
```

### 3.5 Chips

```html
<span class="chip chip--received">New</span>
<span class="chip chip--in_review">In review</span>
<span class="chip chip--needs_info">Waiting for answer</span>
<span class="chip chip--accepted">Accepted</span>
<span class="chip chip--published">Published</span>
<span class="chip chip--rejected">Rejected</span>
<span class="chip chip--withdrawn">Withdrawn</span>
<span class="chip chip--spam">Spam</span>
<span class="chip chip--error">Mail failed</span>
<span class="chip chip--warn">Unknown site</span>
<span class="chip chip--plain">Scripture</span>
```

| State | Chip and heading | Tab label | Contributor sees (spec §5.2) |
| --- | --- | --- | --- |
| `received` | New | New | Sent |
| `in_review` | In review | In review | In review |
| `needs_info` | Waiting for answer | Waiting | Question for you |
| `accepted` | Accepted | Accepted | Accepted, being added |
| `published` | Published | Published | Published |
| `rejected` | Rejected | Rejected | Not used |
| `withdrawn` | Withdrawn | Withdrawn | Withdrawn |
| `spam` | Spam | Spam | Sent |

Kinds: Person, Event, Place, Prophecy, Writing, Other. Basis: Scripture, Publication, Historical
source. Languages: English, Italian.

### 3.6 State tabs (list)

Two rows on phones, one line from 48rem. First row: "All open" (the sum of the four open states,
`/api/admin/`) then the open states in workflow order. Second row: the closed states.
`aria-current="page"` on the shown tab; `state-tab-n--zero` when the count is 0.

```html
<nav class="states" aria-label="Filter by state">
<ul class="states-row">
<li><a class="state-tab" href="/api/admin/" aria-current="page"><span class="state-tab-n">7</span> <span class="state-tab-l">All open</span></a></li>
<li><a class="state-tab" href="/api/admin/?state=received"><span class="state-tab-n">3</span> <span class="state-tab-l">New</span></a></li>
<li><a class="state-tab" href="/api/admin/?state=in_review">…In review</a></li>
<li><a class="state-tab" href="/api/admin/?state=needs_info"><span class="state-tab-n state-tab-n--zero">0</span> <span class="state-tab-l">Waiting</span></a></li>
<li><a class="state-tab" href="/api/admin/?state=accepted">…Accepted</a></li>
</ul>
<ul class="states-row states-row--closed">
<li><a class="state-tab" href="/api/admin/?state=published">…Published</a></li>
<li>…Rejected</li><li>…Withdrawn</li><li>…Spam</li>
</ul>
</nav>
<div class="list-head">
<h2>All open</h2>
<p>Everything that is not closed yet, newest first.</p>
</div>
```

| Tab | Heading | Line under it | Empty title | Empty text |
| --- | --- | --- | --- | --- |
| (none) | All open | Everything that is not closed yet, newest first. | Nothing is waiting | New submissions appear here. You also get an email for each one. |
| `received` | New | Nobody has looked at these yet. | No new submissions | New submissions appear here. You also get an email for each one. |
| `in_review` | In review | You are working on these: accept, ask a question or reject. | Nothing in review | Open a new submission and press Start review to bring it here. |
| `needs_info` | Waiting for answer | You asked a question. Nothing to do until the contributor answers. | No questions waiting | A submission comes here when you ask its contributor a question. |
| `accepted` | Accepted | Accepted, not on the timeline yet. | Nothing to publish | Accepted submissions wait here until you add them to the timeline. |
| `published` | Published | On the timeline. Finished. | Nothing published yet | Submissions you mark as published are listed here. |
| `rejected` | Rejected | Not used. Closed for good. | Nothing rejected | Rejected submissions are listed here. |
| `withdrawn` | Withdrawn | Withdrawn by the contributor, or personal data deleted by you. | Nothing withdrawn | A submission comes here when its contributor withdraws it, or when you delete its personal data. |
| `spam` | Spam | Stopped by the spam check or marked by you. The sender is never told. | No spam | Submissions that the spam check stops are listed here. The sender is never told. |

### 3.7 Submission card and empty state (list)

The title link covers the whole card (`.sub-title::after`). On phones: chips and date on top,
then title, reference, next step. From 48rem: one row, chips and date on the right.
`.sub-next` is printed only for the four open states. Dates as `7 Dec 2026` (`%-d %b %Y`) in `<time>`.

```html
<ul class="subs">
<li class="sub">
<a class="sub-title" href="/api/admin/submissions/40">Sons of Josiah: order of birth from 1 Chronicles 3:15</a>
<p class="sub-tags"><span class="chip chip--in_review">In review</span> <span class="chip chip--error">Mail failed</span></p>
<time class="sub-date" datetime="2026-12-05">5 Dec 2026</time>
<p class="sub-meta"><span class="ref">RS-2026-0040</span> · Person</p>
<p class="sub-next"><b>Next:</b> accept, ask a question or reject</p>
</li>
</ul>
```

Erased content: `<a class="sub-title sub-title--erased" href="…">Content erased</a>`.

| State | `.sub-next` |
| --- | --- |
| `received` | `<b>Next:</b> read it and start the review` |
| `in_review` | `<b>Next:</b> accept, ask a question or reject` |
| `needs_info` | `Waiting for the contributor’s answer` |
| `accepted` | `<b>Next:</b> add it to the timeline, then mark it published` |

```html
<div class="empty">
<p class="empty-title">No questions waiting</p>
<p>A submission comes here when you ask its contributor a question.</p>
<p><a href="/api/admin/">See all open submissions</a></p>   <!-- not on the All open tab -->
</div>
```

### 3.8 Submission page: head and "what to do next"

```html
<p class="crumb"><a href="/api/admin/">← Submissions</a></p>
<!-- banner here -->
<header class="sub-head">
<p class="sub-head-top"><span class="ref">RS-2026-0042</span> <span class="chip chip--received">New</span></p>
<h1>Ioiachim: inizio del regno nel 628 a.E.V.</h1>   <!-- "Content erased" when the title is gone -->
<p class="sub-head-facts">Person · written in Italian · received <time datetime="2026-12-07T14:32Z">7 Dec 2026, 14:32 UTC</time></p>
</header>
<section class="next next--received" aria-labelledby="next-h">
<h2 class="next-label" id="next-h">What to do next</h2>
<p class="next-text">…</p>
<p class="next-sees">The contributor sees: <b>“Sent”</b>.</p>
<p class="next-jump"><a href="#actions">Go to the actions ↓</a></p>   <!-- hidden from 40rem -->
</section>
```

The texts are in §5.

### 3.9 Submission page: content cards

Wrap everything after the hint in `<div class="detail">`: `<div class="detail-main">` with the
cards, then the `<aside class="actions">`. Order of cards: spam signals (only when
`spam_reasons` is not empty), Claim, Sources, Reasoning, Questions and answers (only when there
are any), Contributor, Ingest notes, History, Record.

```html
<section class="card" aria-labelledby="claim-h">
<h2 id="claim-h">Claim</h2>
<p class="claim text">…escaped claim…</p>
<dl class="facts">
<dt>Existing entry</dt>
<dd><a href="https://…" rel="noreferrer noopener">https://…</a></dd>   <!-- link only when it starts with https:// -->
<!-- or --> <dd><span class="muted">None: this would be a new entry</span></dd>
</dl>
</section>

<section class="card" aria-labelledby="sources-h">
<h2 id="sources-h">Sources <span class="count">3</span></h2>
<ol class="sources">
<li class="source">
<p><span class="chip chip--plain">Publication</span></p>
<p class="source-cite">it-1 p. 1265, «Ioiachim»</p>
<p class="source-link"><a href="https://wol.jw.org/…" rel="noreferrer noopener"><span class="host">wol.jw.org</span> <span class="url">https://wol.jw.org/…</span></a></p>
</li>
<li class="source">…
<p class="source-link"><a href="https://www.sefaria.org/…" rel="noreferrer noopener"><span class="host host--unknown">www.sefaria.org</span> <span class="url">https://…</span></a> <span class="chip chip--warn">Unknown site</span></p>
</li>
<li class="source">…   <!-- not https: text, never a link (as today) -->
<p class="source-link"><span class="host host--unknown">bible-charts-free.example.biz</span> <span class="url">http://…</span> <span class="chip chip--warn">Unknown site</span> <span class="chip chip--warn">Not https, not linked</span></p>
</li>
<li class="source">…<p class="source-link muted">No link given</p></li>
</ol>
<!-- only when at least one host is unknown -->
<p class="card-note"><b>Unknown site</b> means: not jw.org, wol.jw.org, wikipedia.org or BibliaMap. Read the address before you open it.</p>
</section>

<section class="card" aria-labelledby="reasoning-h">
<h2 id="reasoning-h">Reasoning</h2>
<p class="reasoning text">…escaped body, line breaks kept by CSS…</p>
<p class="card-note">Shown as typed. Markdown is not rendered.</p>
<!-- or --> <p class="muted">None given</p>
</section>
```

The host comes from `spam::host_of` (make it `pub(crate)`); "known" is the same rule as the
spam check: under one of `spam::KNOWN_HOSTS` or the site host. `<pre>` is no longer used for
user text: `.text` keeps the line breaks (`white-space: pre-wrap`) and wraps long words.

Spam signals (shown in every state when there are reasons, first card):

```html
<section class="card" aria-labelledby="spam-h">
<h2 id="spam-h">Why the spam check stopped it</h2>   <!-- not in spam state: "Spam check notes" -->
<ul class="signals">
<li><span>Link to a site that is not on the known list: <span class="host host--unknown">cheap-essays.example.net</span></span></li>
<li><span>2 links use http, not https</span></li>
</ul>
<p class="card-note">Spam score 5. Known sites are jw.org, wol.jw.org, wikipedia.org and BibliaMap itself.</p>
</section>
```

| `spam_reasons` value | Text |
| --- | --- |
| `unknown host <h>` | Link to a site that is not on the known list: `<h>` |
| `plain http link` (count the repeats) | 1 link uses http, not https / N links use http, not https |
| `too many links` | More than 10 links |
| `duplicate body` | Same text as another submission |
| anything else | the escaped value |

Conversation:

```html
<section class="card" aria-labelledby="talk-h">
<h2 id="talk-h">Questions and answers <span class="count">3</span></h2>
<ol class="talk">
<li class="msg msg--owner">
<p class="msg-who"><b>You asked</b> <time datetime="2026-12-03T08:15Z">3 Dec 2026, 08:15 UTC</time></p>
<p class="text">…</p>
</li>
<li class="msg msg--contributor">
<p class="msg-who"><b>Contributor answered</b> <time datetime="…">…</time></p>
<p class="text">…</p>
</li>
</ol>
<!-- only in needs_info -->
<p class="talk-wait">No answer yet to your last question. <a href="#ask">Ask another question</a></p>
</section>
```

`msg--{author}` is `Actor::as_str()`.

Contributor (replaces the old "Credit" paragraph and the Email and Language rows):

```html
<section class="card" aria-labelledby="who-h">
<h2 id="who-h">Contributor</h2>
<dl class="facts">
<dt>Email</dt>
<dd>maria.rossi@example.org<small>Used only for “question waiting” and “published” emails. Deleted 90 days after the decision.</small></dd>
<!-- or --> <dd><span class="muted">None given</span><small>They follow the submission only through their receipt link.</small></dd>
<dt>Credit</dt>
<dd>Wants to be named as <b>D. Okafor</b> · proposes the new name <b>Daniel Okafor</b>
<small>The name is shown only after you publish. Credit id <span class="mono">c_m4q0z7hr2e</span> · <a href="/api/admin/credits">Credits page</a></small></dd>
<!-- credited = false --> <dd>Does not want to be named<small>No name is shown. Credit id … · Credits page</small></dd>
<!-- no credit row --> <dd class="muted">No credit</dd>
<dt>Language</dt>
<dd>Italian<small>Emails and their receipt page are in Italian.</small></dd>
</dl>
</section>
```

When the state is `published` the small line reads "The name is shown on the entries."

Folded blocks:

```html
<!-- accepted: an open card, because copying is step 1 -->
<section class="card" aria-labelledby="notes-h">
<h2 id="notes-h">Ingest notes</h2>
<div class="field">
<label for="notes">Copy all of this into the timeline-ingest workflow</label>
<textarea id="notes" class="copybox copybox--notes" readonly rows="14" aria-describedby="notes-hint">…</textarea>
<p class="hint" id="notes-hint">Press and hold inside the box (or click and press Ctrl+A), choose Select all, then Copy. It carries the credit id, never the name.</p>
</div>
</section>

<!-- every other state with content: folded -->
<details class="fold">
<summary>Ingest notes<small>The text to paste into the timeline-ingest workflow, after you accept</small></summary>
<div class="fold-body">
<label class="visually-hidden" for="notes">Ingest notes</label>
<textarea id="notes" class="copybox copybox--notes" readonly rows="14">…</textarea>
</div>
</details>

<details class="fold" open>
<summary>History</summary>
<div class="fold-body">
<ol class="history">
<li><time datetime="2026-12-03T08:02Z">3 Dec 2026, 08:02 UTC</time> <span><b>You</b> moved it: New → In review</span></li>
</ol>
</div>
</details>

<details class="fold">
<summary>Record<small>Dates, versions and ids</small></summary>
<div class="fold-body">
<dl class="facts">
<dt>Updated</dt>
<dd>6 Dec 2026, 07:48 UTC</dd>
<dt>Decided</dt>
<dd><span class="muted">none</span></dd>
…
</dl>
</div>
</details>
```

Record rows, in order: Updated, Decided, Reminder sent, Content erased, Spam score, Privacy
notice version, Licence version, Contributor id, Published entries, Reject reason. (State, Kind,
Language, Received, Title, Existing entry, Claim, Email and Spam reasons moved to the head and
the cards.)

History wording: actor `owner` → **You**, `contributor` → **Contributor**, `system` →
**Automatic**.

| Event | Text after the bold actor |
| --- | --- |
| `move`, no `from` | `sent it → {To}` (for `spam`: `marked it as Spam when it arrived`, actor "Automatic check") |
| `move` | `moved it: {From} → {To}` (state labels of §3.5) |
| `question` | `asked another question` |
| `erase` | `deleted the personal data` |
| `receipt` | `made a new receipt link` |
| `credit` | `changed the credit` |
| `email` | `changed the email address` |
| `reminder` | `sent you a reminder email` |
| anything else | the escaped action |

The mockups show slightly richer sentences ("asked a question: In review → Waiting for answer");
the table above is what the `event` rows can give today and is enough.

### 3.10 Actions panel

```html
<aside class="actions" id="actions" aria-labelledby="actions-h">
<h2 id="actions-h">Actions</h2>

<section class="act" aria-labelledby="act-main-h">
<h3 class="act-title" id="act-main-h">Next step</h3>
<form method="post" action="/api/admin/submissions/42/move"><input type="hidden" name="csrf" value="…"><button type="submit" class="btn btn--primary btn--block" name="to" value="in_review">Start review</button></form>
<p class="act-note">Moves it to <b>In review</b>. The contributor sees <b>“In review”</b>. No email is sent.</p>
<!-- when there is no main step -->
<p class="act-none">Waiting for the contributor. There is no main step now.</p>
</section>

<section class="act" aria-labelledby="act-other-h">   <!-- omitted when empty -->
<h3 class="act-title" id="act-other-h">Other actions</h3>
<details class="more" id="ask">
<summary>Ask a question<small>Something is missing or unclear</small></summary>
<div class="more-body">
<form method="post" action="/api/admin/submissions/37/question"><input type="hidden" name="csrf" value="…">
<div class="field">
<label for="q-text">Your question</label>
<textarea id="q-text" name="text" rows="5" maxlength="10000" required aria-describedby="q-hint"></textarea>
<p class="hint" id="q-hint">Write in Italian, the contributor’s language.</p>
</div>
<button type="submit" class="btn btn--block">Send question</button>
</form>
<p class="act-note">…</p>
</div>
</details>
</section>

<section class="danger-zone" aria-labelledby="danger-h">
<h3 class="act-title" id="danger-h">Danger zone</h3>
<a class="btn btn--danger btn--block" href="/api/admin/submissions/42/erase">Delete personal data…</a>
<p class="act-note">Erases the text, the email and the credit name for good. You are asked to confirm on the next page.</p>
</section>
</aside>
```

On phones the panel comes after the content (the hint links to `#actions`). From 62rem it is the
right column; in windows at least 60rem tall it is sticky.

What each state shows. Every form posts to the same URL with the same fields as today.

| State | Main step (`act-title`) | Other actions, in order |
| --- | --- | --- |
| `received` | "Next step": **Start review** (`move`, `to=in_review`) | New receipt link |
| `in_review` | "Decide": **Accept** (`move`, `to=accepted`) | Ask a question · Reject · Mark as spam · New receipt link |
| `needs_info` | "Next step": none: "Waiting for the contributor. There is no main step now." | Ask another question · Stop waiting · Reject · New receipt link |
| `accepted` | "Next step": entry ids field + **Mark published** (`publish`) | Back to In review · New receipt link |
| `published`, `rejected`, `withdrawn` | "Next step": none: "This submission is closed. There is no step to take." | New receipt link |
| `spam` | "If it is real research": **Not spam** (`move`, `to=in_review`) | New receipt link |

"New receipt link" appears only when `receipt_hash` is set (as today). The Danger zone is on
every submission (as today the erase button is); you may hide it once `content_purged_at` is set
and no receipt hash and no credit remain, but that is optional.

Summaries, buttons and notes (the note is the `<p class="act-note">` after the form):

| Action | `<summary>` title / small | Form | Button | Note |
| --- | --- | --- | --- | --- |
| Start review | (main) | `move` `to=in_review` | Start review (primary) | Moves it to **In review**. The contributor sees **“In review”**. No email is sent. |
| Accept | (main) | `move` `to=accepted` | Accept (primary) | Moves it to **Accepted**: you will add it to the timeline. The contributor sees **“Accepted, being added”**. No email is sent. |
| Ask (from `in_review`) | Ask a question / Something is missing or unclear | `question`, `text` | Send question | Moves it to **Waiting for answer**. The contributor sees your question on their receipt page and gets a short email that says a question is waiting (the email does not contain your text). |
| Ask (from `needs_info`) | Ask another question / Add to what you asked | `question`, `text` | Send another question | The 60 days to answer start again. The contributor sees your question on their receipt page and gets a short email… |
| …no email on file | | | | …on their receipt page. They left no email, so they see it only when they open their link. |
| Reject | Reject / Not usable. Final | `move`, `reason`, `.check`, `to=rejected` | Reject submission (`btn--needs-check`) | Closes it for good. The contributor sees **“Not used”** and your reason. No email is sent. |
| Mark as spam | Mark as spam / Hide it without telling the sender | `move` `to=spam` | Mark as spam | Moves it to **Spam**. The contributor is not told: their page keeps saying **“Sent”**. You can undo this with Not spam. |
| Stop waiting | Stop waiting / Take it back to In review | `move` `to=in_review` | Back to In review | Use it when you can decide without the answer. The contributor sees **“In review”**; your question stays on their page. No email is sent. |
| Mark published | (main) | `publish`, `entries` | Mark published (primary) | Do this after the site is deployed. The contributor sees **“Published”** with links to these entries [and gets an email]. [The name **X** is shown on the entries.] |
| Back to In review (from `accepted`) | Back to In review / You found a problem | `move` `to=in_review` | Back to In review | The contributor sees **“In review”** again. No email is sent. |
| Not spam | (main) | `move` `to=in_review` | Not spam (primary) | Moves it to **In review**. The contributor sees **“In review”**. No email is sent. |
| New receipt link | New receipt link / For a contributor who lost their link | `receipt-link`, `.check`, `confirm=1` | Make a new link (`btn--needs-check`) | The next page shows the new link once. You pass it on yourself, through the privacy contact. No email is sent. |

Reject is not in the Danger zone and is not red: it is a normal decision. It is final, so it
sits behind a fold and an "I understand" box. Mark as spam can be undone, so it has no box.

Entry ids field:

```html
<div class="field">
<label for="entries">Entry ids on the timeline</label>
<input type="text" id="entries" name="entries" required autocapitalize="none" autocomplete="off" spellcheck="false" aria-describedby="entries-hint">
<p class="hint" id="entries-hint">The ids this research became, separated by commas or spaces. Example: <span class="mono">jehoahaz, fall-of-jerusalem</span></p>
</div>
```

### 3.11 Credits

Two groups: "Names to approve" (rows with a `proposed_name`, omitted when there are none) and
"All other credits" (suggested query order: `ORDER BY c.proposed_name IS NULL, c.rowid`). Empty
page: the `.empty` block with title "No credits yet" and text "A credit appears here when a
contributor asks to be named."

```html
<p class="lede">The names shown as “Research by …” on timeline entries. A name appears only when its submission is published and the contributor asked to be named.</p>
<h2 class="section-title">Names to approve <span class="count">1</span></h2>
<ul class="credits">
<li class="credit credit--proposed">
<div class="credit-info">
<p class="credit-head"><span class="credit-name">D. Okafor</span> <span class="chip chip--in_review">Shown after publishing</span></p>
<p class="credit-meta"><a href="/api/admin/submissions/39">RS-2026-0039</a> · Waiting for answer · id <span class="mono">c_m4q0z7hr2e</span></p>
</div>
<div class="credit-actions">
<div class="proposal">
<p><span class="eyebrow">Proposed new name</span><br><span class="proposal-name">Daniel Okafor</span></p>
<div class="btn-row">
<form method="post" action="/api/admin/credits/c_m4q0z7hr2e/approve"><input type="hidden" name="csrf" value="…"><input type="hidden" name="seen" value="Daniel Okafor"><button type="submit" class="btn btn--primary btn--block" name="confirm" value="1">Approve</button></form>
<form method="post" action="/api/admin/credits/c_m4q0z7hr2e/refuse">…csrf, seen…<button type="submit" class="btn btn--block" name="confirm" value="1">Refuse</button></form>
</div>
<p class="act-note"><b>Approve</b>: “Daniel Okafor” replaces “D. Okafor” on the site within 10 minutes. <b>Refuse</b>: the proposal is dropped and “D. Okafor” stays. The contributor sees the result on their receipt page; no email is sent.</p>
</div>
<form class="inline-form" method="post" action="/api/admin/credits/c_m4q0z7hr2e/edit">…csrf, seen…
<div class="field">
<label for="name-c_m4q0z7hr2e">Correct the name</label>   <!-- "Set a name" when there is none -->
<input type="text" id="name-c_m4q0z7hr2e" name="name" maxlength="80" value="D. Okafor" autocomplete="off">
</div>
<button type="submit" class="btn">Save</button>
</form>
<!-- only when credited = false -->
<p class="act-note">Not credited: a name saved here stays hidden. Only the contributor’s own consent credits it.</p>
<details class="more more--danger">
<summary>Remove this credit<small>No name, not credited</small></summary>
<div class="more-body">
<form method="post" action="/api/admin/credits/c_m4q0z7hr2e/clear"><input type="hidden" name="csrf" value="…">
<label class="check"><input type="checkbox" name="understood" value="1" required> <span>I understand that the name is deleted and cannot be restored.</span></label>
<button type="submit" class="btn btn--danger-solid btn--block btn--needs-check" name="confirm" value="1">Remove the credit</button>
</form>
<p class="act-note">Deletes the name and any proposed name and stops the credit. The name leaves the site within 10 minutes. Only the contributor can ask for credit again, from their receipt page.</p>
</div>
</details>
</div>
</li>
</ul>
```

No name: `<span class="credit-name credit-name--none">No name</span>`. When the current name is
empty the Approve note says "replaces the empty name" and the Refuse note "no name is shown".

| Condition | Status chip |
| --- | --- |
| `credited` is false | `<span class="chip chip--rejected">Not credited</span>` |
| credited, has a name, submission `published` | `<span class="chip chip--published">Shown on the site</span>` |
| credited otherwise | `<span class="chip chip--in_review">Shown after publishing</span>` |

### 3.12 Signed-out pages

```html
<main id="main" class="page page--auth">
<p class="auth-brand"><svg class="brand-mark" …>…</svg><span class="brand-name">BibliaMap</span> <span class="brand-tag">admin</span></p>
<section class="auth-card" aria-labelledby="auth-h">
<h1 id="auth-h">Sign in</h1>
<p class="banner banner--error" role="alert">Wrong email or password.</p>   <!-- only on an error -->
<form method="post" action="/api/admin/login">
<input type="hidden" name="next" value="/api/admin/">
<div class="field">
<label for="email">Email</label>
<input id="email" name="email" type="email" autocomplete="username" required>
</div>
<div class="field">
<label for="password">Password</label>
<input id="password" name="password" type="password" autocomplete="current-password" required>
</div>
<button type="submit" class="btn btn--primary btn--block">Sign in</button>
</form>
</section>
<p class="auth-foot"><a href="/api/admin/forgot">Forgot the password?</a></p>
</main>
```

`forgot.html`, `reset.html` and `message.html` use the same frame; copy them as they are.
`html::message` (Not found, Forbidden, Something went wrong, Too many attempts, Link not valid,
Check your mail) becomes the `message.html` frame: `auth-brand`, an `auth-card` with the `<h1>`
and one `<p>`, and an `auth-foot` link. It has no session, so it cannot print the bar; use
"← Back to sign in" (`/api/admin/login`) on Check your mail, Too many attempts and Link not
valid, and "← Back to the admin" (`/api/admin/`) on the others.

### 3.13 Links outside the trusted list (added 2026-12-09)

Trusted = `spam::KNOWN_HOSTS`, the site itself and the owner's own sites (§3.14), each with its
subdomains (`trust::Trust`). A link is an `<a>` only when it goes to a trusted site and passes
`validate::safe_link_authority`. Every other link (source, existing entry, or written in the
text) is never a link: its host, an "Unknown site" chip, the address in a read-only field to copy,
and two check links that open in a new tab. No script and no new `form-action`: plain links.

```html
<div class="outside">
<p class="outside-head"><span class="host host--unknown">www.livius.org</span> <span class="chip chip--warn">Unknown site</span></p>
<label class="visually-hidden" for="link-s3">Address of the link</label>
<input type="text" id="link-s3" class="copyline" readonly value="https://www.livius.org/a" autocomplete="off" spellcheck="false">
<p class="check-links"><a href="https://transparencyreport.google.com/safe-browsing/search?url=https%3A%2F%2Fwww.livius.org%2Fa" target="_blank" rel="noopener noreferrer">Check with Google Safe Browsing</a> <a href="https://www.virustotal.com/gui/search/https%3A%2F%2Fwww.livius.org%2Fa" target="_blank" rel="noopener noreferrer">Check with VirusTotal</a></p>
</div>
```

The whole address is percent-encoded as one component (`trust::encode_component`). An `http://`
link adds `<span class="chip chip--warn">Not https</span>`; a trusted host whose link could
mislead shows "Not linked" instead of "Unknown site".

The **Links** card follows Reasoning when the submission has any link: the count, a warning chip
(gilt, not red) past 5 outside sites, the outside links written in the claim, citations and
reasoning, and the help line.

```html
<section class="card" aria-labelledby="links-h">
<h2 id="links-h">Links</h2>
<p class="links-sum">7 links to 7 sites outside the trusted list (jw.org, Wikipedia) <span class="chip chip--warn">More than 5 outside sites</span></p>
<h3 class="label">Written in the text</h3>
<ul class="outside-list"><li><div class="outside">…</div></li></ul>
<p class="card-note">Links outside the trusted list are not clickable. Copy them, or check them first with one of the buttons; the link is sent to that service only when you press it. <a href="/api/admin/trusted-sites">Trusted sites</a></p>
</section>
```

Outside links never count towards the spam score. The `unknown host` reasons are still stored,
but the spam card (and the owner email's spam row) leaves them out: the Links card reports
outside sites, against the list of the moment.

### 3.14 Trusted sites page and the signed-in account (added 2026-12-09)

`GET /api/admin/trusted-sites` (`Section::TrustedSites`, third item of the bar):
`page page--list`, a lede, an "Add a site" card (one field `host`, `POST …/trusted-sites/add`),
"Your sites" (each with a `POST …/trusted-sites/remove` form, `host` hidden; removing is
harmless, so no "I understand" box) or an `.empty` block, then "Built in" with
`chip chip--plain` labels. Banners: `added`, `removed` (ok), `already` (warn), `bad_host`,
`shared_host`, `ip_host`, `not_found` (error). Each change writes an `admin_event` row and an info
log line. `shared_host` refuses a host that would trust a whole namespace of unrelated sites: a
country registry such as `co.uk` or `gov.it`, or a hosting service such as `github.io` (or a parent
of one, such as `amazonaws.com`); one site under it, such as `name.github.io`, can be added.
`ip_host` refuses numeric addresses. Removing checks the spelling only.

```html
<ul class="sites">
<li class="site">
<p class="site-info"><span class="site-host">biblearchaeology.org</span> <span class="site-meta">added <time datetime="2026-12-09">9 Dec 2026</time></span></p>
<form method="post" action="/api/admin/trusted-sites/remove"><input type="hidden" name="csrf" value="…"><input type="hidden" name="host" value="biblearchaeology.org"><button type="submit" class="btn">Remove<span class="visually-hidden"> biblearchaeology.org</span></button></form>
</li>
</ul>
```

The bar names the account between the sections and Log out:
`<p class="bar-user"><span class="bar-user-label">Signed in as</span> <span class="bar-email">owner@example.org</span></p>`.
The address is cut with an ellipsis by CSS when it does not fit. Under 48rem the sections move to
their own row under the brand, the account and Log out.

## 4. Route and page map

| Route | Handler | New markup |
| --- | --- | --- |
| `GET /api/admin/admin.css` | `html::stylesheet` | this `admin.css` |
| every signed-in page | `html::admin_bar` + `pages::nav` | §3.1 (one `<header class="bar">`; `nav()` takes the current section) |
| `GET /api/admin/?state=` | `pages::list` | `list.html`, `list-empty.html`; §3.6, §3.7 |
| `GET /api/admin/submissions/{id}` | `pages::detail` / `render_detail` | `detail-*.html`; §3.8 to §3.10 |
| `POST …/submissions/{id}/move` | `pages::move_to` | unchanged; forms in §3.10 |
| `POST …/submissions/{id}/question` | `pages::question` | unchanged; "Ask" fold |
| `POST …/submissions/{id}/publish` | `pages::publish` | unchanged; main step in `accepted` |
| `GET …/submissions/{id}/erase` | **new** | `confirm-danger.html`; §6 |
| `POST …/submissions/{id}/erase` | `pages::erase` | unchanged; posted from the confirm page |
| `POST …/submissions/{id}/receipt-link` | `pages::receipt_link` | form in the "New receipt link" fold; answer is `receipt-link.html` |
| `GET /api/admin/credits` | `pages::credits` | `credits.html`; §3.11 |
| `POST …/credits/{cid}/approve`, `/refuse`, `/edit`, `/clear` | `pages::credit_*` | unchanged; forms in §3.11 |
| `GET /api/admin/login` (and a failed `POST`) | `auth::login_form` | `signin.html` |
| `POST /api/admin/logout` | `auth::logout` | unchanged; the form in the bar |
| `GET /api/admin/forgot` | `auth::forgot_page` | `forgot.html` |
| `POST /api/admin/forgot` | `auth::forgot_submit` | `message.html` ("Check your mail") |
| `GET /api/admin/reset/{token}` (and a failed `POST`) | `auth::reset_form` | `reset.html` |
| 403, 404, 429, 500, "Link not valid" | `html::message` | `message.html` frame |
| `?flash=` | `flash_html`, `auth::notice` | §3.2 |

Methods, action URLs, field names (`csrf`, `to`, `reason`, `text`, `entries`, `confirm`, `seen`,
`name`, `next`, `email`, `password`, `password2`) and the audit events are the same as today.
The only additions are the `understood` checkbox and the `GET …/erase` page.

## 5. "What to do next" texts

`<section class="next next--{state}">`. The second line is always
`The contributor sees: <b>“{label}”</b>.` plus the extra sentence.

| State | `.next-text` | Extra after "The contributor sees" |
| --- | --- | --- |
| `received` | Read the claim, the sources and the reasoning. When you begin to work on it, press **Start review**. You can accept, ask a question or reject only after that. | |
| `in_review` | Check the claim against its sources, then choose one: **Accept** it, **Ask a question** if something is missing, or **Reject** it. | |
| `needs_info` | Nothing to do for now: you are waiting for the contributor’s answer. When they answer, it comes back to **In review** and you get an email. With no answer for 60 days it is rejected automatically. | |
| `accepted` | Add it to the timeline, then tell the contributor: (`<ol class="next-steps">`) 1. Copy the ingest notes below. 2. Run the timeline-ingest workflow with them and deploy the site. 3. Come back, type the entry ids and press **Mark published**. | |
| `published` | Finished. The entries are on the timeline. Nothing to do. | With links to the entries. |
| `rejected` | Closed. Nothing to do. A rejected submission cannot be reopened. | With your reason, if you gave one. |
| `withdrawn` | Closed. The text and the personal data are erased; only the reference and the dates remain. Nothing to do. | Their receipt link no longer works. |
| `spam` | The spam check stopped this one. If it is real research, press **Not spam** and it goes to In review. If it is spam, do nothing. | They are never told it was marked as spam. |

Optional extras, each a banner between the head and the hint:

- `reminded_at` set and the state is open: `banner--warn`, "You were reminded on {date}. It is
  rejected automatically 3 months after that unless you act on it."
- `rejected` with reason `no answer` or `expired`: add to the hint "It was closed automatically:
  no answer in 60 days." / "…: untouched for 15 months."
- `spam` state whose content was erased by you: the hint stays; Not spam still works.

## 6. Confirm step

Two patterns. Both keep the POST exactly as it is today and add one checkbox.

**A. "I understand" box inside the form** (Reject, New receipt link, Remove this credit). The
form sits in a closed `<details>`, so it takes two taps to reach; the checkbox is `required`, so
the browser refuses to post without it; `btn--needs-check` dims the button until it is ticked.

**B. Confirm page** (Delete personal data; `confirm-danger.html`). The Danger zone holds a
link, not a form: `GET /api/admin/submissions/{id}/erase` (new, needs the session, 404 when the
id is unknown) renders:

```html
<main id="main" class="page page--narrow">
<p class="crumb"><a href="/api/admin/submissions/42">← Back to the submission (nothing is deleted)</a></p>
<section class="confirm" aria-labelledby="confirm-h">
<h1 id="confirm-h">Delete personal data?</h1>
<p class="confirm-target"><span class="ref">RS-2026-0042</span> <b>Ioiachim: inizio del regno nel 628 a.E.V.</b></p>
<h2>What happens</h2>
<ul class="plain-list">
<li>The title, claim, sources, reasoning, questions and answers are erased.</li>
<li>The email address and the credit name are deleted.</li>
<li>The contributor’s receipt link stops working. They are not told.</li>
<li>The submission moves to <b>Withdrawn</b>. Only its reference, dates and history remain.</li>
<li>Entries already on the timeline stay there, without the name.</li>
</ul>
<p class="confirm-final">This cannot be undone.</p>
<form method="post" action="/api/admin/submissions/42/erase"><input type="hidden" name="csrf" value="…">
<label class="check"><input type="checkbox" name="understood" value="1" required> <span>I understand that this is permanent.</span></label>
<div class="btn-row">
<button type="submit" class="btn btn--danger-solid btn--needs-check" name="confirm" value="1">Delete personal data</button>
<a class="btn" href="/api/admin/submissions/42">Cancel</a>
</div>
</form>
</section>
</main>
```

For a submission in `spam` the fourth item reads "The submission stays in **Spam**. Only its
reference, dates and history remain." (`store::withdraw` keeps spam as spam.) When the title is
already erased, print "Content erased" in the target box.

Server side (recommended, small): `required` is enforced by the browser only. Add
`understood: String` to `MoveForm` (checked only when `to == rejected`) and to `PlainForm`
(erase, receipt-link, credit clear), and when it is not `"1"` redirect back with a new flash code
`confirm` ("Nothing was changed: tick the "I understand" box first."). Existing tests that post
these forms then need `understood=1`. If you prefer not to touch the handlers, the design still
works with the browser check alone.

## 7. Receipt-link result page

`receipt-link.html`. The link is in a read-only `<textarea class="copybox">` so the whole URL is
visible on a phone (an `<input>` shows only its start). There is no copy button (no JavaScript):
the hint says how to select and copy. The page says twice that it is shown once, and what to do
if the owner leaves without copying.

## 8. Checklist for implementers

- [ ] Replace `src/admin/admin.css` with `docs/design/admin/admin.css` unchanged;
      `admin_css_uses_the_site_tokens` must pass without edits to the test.
- [ ] `html::page`: body starts with the skip link; `<main id="main">`. CSP unchanged. No `style`
      attributes anywhere, the inline SVG included.
- [ ] `admin_bar` + `nav` become one bar with `aria-current` (§3.1); `nav()` takes the section.
- [ ] `html::message` uses the `page--auth` frame (§3.12).
- [ ] Flash: `done` → `banner--ok` + `role="status"`; other codes → `banner--error` + `role="alert"`; new texts (§3.2).
- [ ] List: state tabs with counts and "All open" total; heading and line per tab; cards; empty
      state per tab (§3.6, §3.7). Unknown `?state=` values keep falling back to All open.
- [ ] Submission page: head, hint (§5), cards in the given order, folded History and Record,
      actions panel per state (§3.10). Keep `can_move` as the source of which moves are offered.
- [ ] Add helpers for labels: state (chip, tab, contributor label), kind, basis, language, actor,
      event sentence, spam reason. Keep them next to the render code, with a test per table.
- [ ] `spam::host_of` → `pub(crate)`; a `known_host(host, site_host)` helper shared with `score`.
- [ ] Links: `<a>` only for `https://`, always `rel="noreferrer noopener"`; anything else is text.
- [ ] Everything a person typed goes through `escape` and is shown in `.text`; no `<pre>`.
- [ ] Dates: `7 Dec 2026` and `7 Dec 2026, 14:32 UTC`, inside `<time datetime="…">`.
- [ ] New `GET /api/admin/submissions/{id}/erase` confirm page; the Danger zone links to it (§6).
- [ ] "I understand" checkbox on Reject, New receipt link, Remove this credit and the confirm
      page; optional server check with flash `confirm` (§6).
- [ ] Credits: two groups, status chip, proposal box, `seen` hidden field in approve, refuse and
      edit exactly as today (§3.11).
- [ ] Signed-out pages as `signin.html`, `forgot.html`, `reset.html` (§3.12).
- [ ] Receipt-link result page as `receipt-link.html` (§7).
- [ ] Unique ids per page: `q-text`, `reason`, `entries`, `notes`, `link`, `name-{credit id}`; the
      `#actions` and `#ask` anchors exist whenever something links to them (`#ask` only in
      `in_review` and `needs_info`).
- [ ] Check at 360 px in light and dark: no horizontal scroll, buttons and summaries at least
      44 px high, inputs at 16 px. Compare with `shots/`.
- [ ] Update the handler tests that match on old markup (`class="notice"`, `<table>`, button
      labels such as "Move to in review", "Clear", "Save name").

## 9. Known limits

- The mockups were rendered with Chromium's system fonts; on the site's own pages the same
  tokens load Instrument Sans and Literata, so letter shapes differ slightly from the public site.
- `light-dark()` and `:has()` need a 2024 or newer browser (already true of today's `admin.css`
  for `light-dark()`); without `:has()` only the button dimming and the card focus ring are lost.
- "Mail failed" is shown on the list only, as today; the submission page does not load it.
