# Timeline demo data — field guide for designers

[`demo-data.json`](demo-data.json) is a **fake** dataset for exploring Timeline designs (for
example in Claude Design, which cannot read this repository: upload or paste the file).

> **DEMO DATA — not real, not for the app.** Names are real so the mock-ups read naturally;
> dates, places, links, confidence levels and sources are approximate or invented. Nothing in it
> may be copied into `data/timeline/`, and the validator rejects any file placed there that is
> not real YAML data.

It has the **same shape the page will receive** (the compiled form in
[`data-model.md` §10](data-model.md#10-compiled-form-for-the-frontend)), so a mock-up built on
it can later be fed the real data unchanged. What the page is for: [`design-brief.md`](design-brief.md).

## What is in it

| Key | Count | What it is |
| --- | --- | --- |
| `regions` | 11 (6 top-level) | The lanes. `parent` nests Judah, Samaria, Galilee under Canaan, etc. Array order = lane order. |
| `places` | 16 | Cities, a mountain, an island: points inside a region, with `lat`/`lon`. |
| `groups` | 10 | Kingdoms and a tribe (`scope: "bible"`), six empires (`scope: "world"`). |
| `people` | 43 | Lifespans and periods across regions; 4 are world-history rulers. |
| `events` | 48 | 32 Bible events, 9 `kind: "era"` bands, 7 world-history events. |
| `books` | 16 | Book-level defaults for the books that have chapters below. |
| `chapters` | 170 | Genesis, Exodus, Psalms (several writers, 1,000 years apart), Isaiah, Jeremiah and Daniel (not in chronological order), Ezra, Haggai, Gospels, Acts, letters, Revelation. |

The real set will be 1,189 chapters, 200–400 people, 150–300 events: design for that density.

## Reading a date

Years are **astronomical integers**: `1` = 1 CE, `0` = 1 BCE, `-606` = 607 BCE (so BCE year =
`1 - value`). Subtracting two values gives the years between them.

| Shape | Example | Meaning | Draw as |
| --- | --- | --- | --- |
| instant, `q: "exact"` | `{ "lo": -606, "hi": -606, "q": "exact", "p": "year" }` | 607 BCE | crisp tick |
| instant, `q: "circa"` | `{ "lo": 96, "hi": 96, "q": "circa", "p": "year" }` | c. 96 CE; `p` (`year`/`decade`/`century`) says how fuzzy | soft tick |
| instant, `q: "before"` | `{ "lo": null, "hi": -1077, … }` | before 1078 BCE: open on the early side | tick fading left |
| instant, `q: "after"` | `{ "lo": -442, "hi": null, … }` | after 443 BCE: open on the late side | tick fading right |
| instant, `q: "between"` | `{ "lo": -1106, "hi": -1036, "q": "between", … }` | one moment somewhere in the window | bracket / hatch |
| span | `{ "from": <instant or null>, "to": <instant or null> }` | lasted from … to …; `null` = unknown end | bar, fading where `null` |

Any date may also carry `label` (`{ "en": "4th year of Jehoiakim", "it": "…" }`), `chronology:
"secular"`, and `alt`: other datings of the same thing (see `fall-of-jerusalem`: 607 BCE, with the
secular 587 BCE as an alternative). Only the main value is drawn; `alt` belongs in the detail panel.

## Fields

Common to most records: `id` (stable, used in URLs), `name` or `title` as `{ "en", "it" }`,
`confidence` (`high | medium | low | unverified`), `sources` (citation strings), `scope`
(`bible | world`: world = the World-history lane), `importance` (`major | normal | minor`: what
survives when zoomed out), and the pair `regions` (lane ids) + `places` (point ids).

**people** — `born`, `died` (instants or `null`); `region` = the home lane when the lane is
collapsed; `periods[]` = where the person was and what they did: `regions`, `places`, `when`,
`role` (`lived | reigned | judged | prophesied | served | ministered | governed | led | exiled |
imprisoned | travelled`), `of` (the group whose office it is, e.g. a reign `of`
`kingdom-of-judah`), `label`. Periods are what bars are made of; a person appears in every lane
their periods touch (see `abraham`, `jeremiah`, `paul`). Also `parents`, `spouses`, `children`,
`relations[]`, `groups`, `tags`, `aliases`, `writings` (book numbers).

**events** — `kind: "event"` or `"era"` (a named band of the axis, for the background and for
"zoom to era"); `when`; `people`, `groups`; `partOf` (a larger event it belongs to, for folding
detail); `tags` (`anchor` = a fixed point of the chronology).

**groups** — `kind` (`kingdom | empire | tribe | …`), `when` (existence or dominance; world
empires are the bands of the World lane), `regions`, `places` (the capital).

**books** — `book` (1–66), `slug`, `chapters` (count in the real Bible), `written` (completion),
`composed` (the period the book grew over, or `null`), `writers`, `writersLabel`, `placeName`.

**chapters** — the heart of the page:

| Field | Meaning |
| --- | --- |
| `id`, `book`, `chapter` | `jeremiah-25`, 24, 25 |
| `written` | When the chapter's content originated. |
| `writtenFrom` | How sure the placement is: `chapter` = dated itself; `composed` = only known to fall in the book's composition window (a wide `between`); `book` = only the book's completion year is known. Three visual states. |
| `writers`, `writersLabel` | Person ids (may be empty: unnamed writer), and display text when ids are not enough. |
| `regions`, `places`, `placeName` | Where it was written. |
| `refersTo` | `null` = not researched yet (draw as unknown). `[]` = refers to nothing else: the writing itself is the event (a prayer, a letter), anchored at `written`. A list = one curve per item. |
| `sections` | Parts of the chapter that differ: `{ "verses": [1, 18], …changed fields }` (see `john-1`, `psalms-72`). |

A **refersTo item** targets one of: `{ "event": id }` (look the date up in `events`),
`{ "person": id, "when"?: … }` (the person's life, or the part given), `{ "when": …, "regions",
"places" }` (a plain period), `{ "future": true }` (not yet fulfilled: an arrow off the right
edge). Each has `mode` (`narrates | recalls | foretells | null`), `forward` (`true` when the
target is later than the writing: prophecy), `confidence`, sometimes `label`.

## Things worth trying against this data

- `jeremiah-*` in canonical order vs. sorted by `written`: chapters 21, 24, 25, 26, 27 jump back
  and forth across 40 years.
- Psalms: `psalms-90` (Moses, c. 1500 BCE) to `psalms-137` (the exile), with `psalms-91`,
  `-100`, `-119`, `-150` only placed by `writtenFrom: "composed"`.
- Forward curves: `jeremiah-25` → the seventy years; `isaiah-53` → 33 CE; `daniel-8` → world
  events; `revelation-12` → a date beyond the axis; `revelation-21` → `future`.
- Density: 16 Genesis chapters cover 2,400 years; the NT chapters sit inside 41–98 CE.
- Uncertainty: `deborah` (no birth or death, a `between` period), `zedekiah` (open-ended
  imprisonment), `period-of-judges` (circa start), `josiah-reform` (window).
- World lane: six empires as bands, with `nebuchadnezzar`, `cyrus`, `alexander-the-great`,
  `augustus` reigning `of` them, and `fall-of-nineveh` / `battle-of-carchemish` showing a secular
  alternative date.
