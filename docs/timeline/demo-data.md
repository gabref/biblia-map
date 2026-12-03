# Timeline demo data — field guide for designers

[`demo-data.json`](demo-data.json) is a **fake** dataset for exploring Timeline designs (for
example in Claude Design, which cannot read this repository: upload or paste the file).

> **DEMO DATA — not real, not for the app.** Names are real so the mock-ups read naturally;
> dates, places, links, confidence levels and sources are approximate or invented. Nothing in it
> may be copied into `data/timeline/`, and the validator rejects any file placed there that is
> not real TOML data. Prophecies and their fulfilments in particular are **placeholders chosen
> to exercise the design** (kinds, chains, modern and future zones), not statements of belief.

It has the **same shape the page will receive** (the compiled form in
[`data-model.md` §7](data-model.md#7-compiled-form-for-the-frontend)), so a mock-up built on
it can later be fed the real data unchanged. What the page is for: [`design-brief.md`](design-brief.md).

## What is in it

| Key | Count | What it is |
| --- | --- | --- |
| `axis` | 4 zones | `start`/`end` of the main axis and the `zones` beyond it (below). |
| `regions` | 15 (7 top-level) | The lanes. `parent` nests Judah, Samaria, Galilee under Canaan, etc. Array order = lane order. |
| `places` | 25 | Cities, mountains, a river, an island: points inside a region, with `lat`/`lon`. |
| `groups` | 10 | Kingdoms and a tribe (`scope: "bible"`), six empires (`scope: "world"`). |
| `people` | 145 | Lifespans and periods across regions: patriarchs, judges, 30 kings of Judah and Israel, prophets, the first-century congregation; 22 are world-history rulers. |
| `events` | 136 | 90 Bible events, 9 `kind: "era"` bands, 37 world-history events from Assyria to Rome. |
| `prophecies` | 50 (105 fulfilments) | 1–4 fulfilments each: 68 on the main axis, 21 in the modern zone, 17 future, 1 in the gap; 30 are chained by `extends`, 6 are types that predate the prophecy, 4 carry an alternative dating. |
| `books` | 26 | Book-level defaults for the books that have chapters below. |
| `chapters` | 673 | **Whole books**: Genesis, Exodus, 2 Kings, Ezra, Psalms (all 150, six kinds of writer, 1,000 years apart), Isaiah, Jeremiah, Ezekiel and Daniel (not in chronological order), Hosea, Joel, Amos, Jonah, Micah, Haggai, Zechariah, Malachi, Matthew, Luke, John, Acts, Romans, 1 Corinthians, Philippians, 2 Timothy, Revelation. |

The file is ~540 KB. The real set will be 1,189 chapters, 200–400 people, 150–300 events:
this is already close to that density.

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

## The axis beyond 100 CE

`axis.zones` lists four stretches, left to right. Only `main` is to scale with the lanes:

| Zone | Years | Draw as |
| --- | --- | --- |
| `main` | 4026 BCE – 100 CE (`-4025 … 100`) | The zoomable axis. |
| `gap` | 100 – 1870 CE | A fixed-width break ("⋯ 1,770 years ⋯"). The one fulfilment dated inside it (`babylon-never-inhabited-desolate`, c. 400 CE) is pinned to the break with its year. |
| `modern` | 1870 – 2050 CE | A short segment with its own, denser scale: 1914, 1919, 1939, 1945 must be tellable apart. |
| `future` | no years | An open area after "today". Items take slots by `order` (1 first; `null` = unordered, last). |

Every fulfilment says where it lands: `zone`, plus `zoneEnd` when a period ends in another zone
(`tree-dream-seven-times`: 607 BCE → 1914 CE, `main` → `modern`, the bar runs through the gap).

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

| `prophecies` | Ids of the prophecies written in this chapter (52 chapters have one, three have two). |

A **refersTo item** targets one of: `{ "event": id }` (look the date up in `events`),
`{ "person": id, "when"?: … }` (the person's life, or the part given), `{ "when": …, "regions",
"places" }` (a plain period), `{ "future": true }` (not yet fulfilled: an arrow off the right
edge). Each has `mode` (`narrates | recalls | foretells | null`), `forward` (`true` when the
target is later than the writing: prophecy), `confidence`, sometimes `label`, and `prophecy` when
a prophecy entry already draws the same curve (draw it once).

**prophecies** — a prophecy is written in one place and fulfilled one or more times:

| Field | Meaning |
| --- | --- |
| `id`, `title`, `importance`, `tags` | `tree-dream`, "The great tree cut down for seven times". |
| `refs`, `chapters` | Verse ranges (`[27004010, 27004017]` = Dan 4:10-17) and the chapter ids they fall in. Curves **start at `chapters[0]`** on the Writing lane. |
| `spoken`, `spokenFrom` | When it was given, and where that date comes from: `prophecy` (dated itself) or the chapter's `chapter | composed | book`. |
| `by`, `regions`, `places` | Who gave it and where. |
| `fulfilments[]` | One curve each. |

| Fulfilment field | Meaning |
| --- | --- |
| `id` | `tree-dream-seven-times` (pinnable, like any id). |
| `kind` | `literal` (plain; or one part of several) · `partial` (first, smaller) · `major` (the larger one) · `type` (a pattern; may come *before* the prophecy) · `antitype` (what the type pictured). |
| `event` / `when` / `future` | Exactly one target. With `event`, `when` is a copy of the event's date. `future: true` has no date, only `order`. |
| `zone`, `zoneEnd` | Where it lands on the extended axis (above). |
| `beforeWriting` | `true` for a type older than the prophecy: the curve runs **backward** (`out-of-egypt-israel`, `sign-of-jonah-jonah`). |
| `extends`, `extendedBy` | The chain: `extends` is the earlier fulfilment this one builds on (partial → major, type → antitype); `extendedBy` is the reverse list. Draw the chain as linked marks. |
| `label`, `people`, `groups`, `regions`, `places`, `refs`, `confidence`, `sources` | Detail-panel material; `label` is the short caption of the mark. |

## Things worth trying against this data

- `jeremiah-*` and `ezekiel-*` in canonical order vs. sorted by `written`: Jeremiah jumps back
  and forth across 40 years; Ezekiel 24–33 goes 609, undated, 606, 607, 606, 609 (with a section
  of chapter 29 dated 591), 607, 607, 606, 606 BCE.
- Psalms, all 150: 77 by David in six different windows, 12 by Asaph, 11 by the sons of Korah
  (no person id, only `writersLabel`), Solomon, Moses (`psalms-90`), Heman, post-exilic ones
  (`psalms-120` … `-134`, `-137`), and 33 placed only by `writtenFrom: "composed"`.
- Three ways a chapter is dated: 257 `chapter`, 108 `composed`, 308 `book`. Genesis (50 chapters
  on one completion year, referring back 2,500 years) vs. Isaiah (a mix) vs. Jeremiah (mostly dated).
- Forward curves: `jeremiah-25` → the seventy years; `isaiah-53` → 33 CE; `daniel-8` → world
  events; `revelation-12` → a date beyond the axis; `revelation-21` → `future`.
- One prophecy, several landings: `tree-dream` (Bible era → 1914 across the gap);
  `image-of-world-powers` (three empires in a row, then future); `sign-of-the-presence`
  (33–70 CE → modern → future, a chain of three); `wolf-and-lamb` (partial → major → antitype).
- Types that predate the prophecy (`beforeWriting`): `out-of-egypt`, `sign-of-jonah`,
  `priest-like-melchizedek`, `elijah-before-the-day`, `two-witnesses`, `new-jerusalem`.
- The modern zone under load: `scarlet-beast` (1919–1939, 1939–1945, 1945–), `two-witnesses`,
  `messenger-of-the-covenant`, `war-in-heaven`: 21 marks between 1914 and 1945.
- The future zone: 17 fulfilments in 7 `order` slots (several share a slot).
- Chapters with two prophecies: `psalms-110`, `joel-2`, `matthew-24`.
- Alternative datings on fulfilments: `valley-of-dry-bones-modern`, `two-witnesses-modern`,
  `kings-of-north-and-south-modern-rivals`, `messenger-of-the-covenant-modern-refining`.
- Density: 50 Genesis chapters cover 2,400 years; the 163 NT chapters sit inside 41–98 CE.
- Uncertainty: `deborah` (no birth or death, a `between` period), `zedekiah` (open-ended
  imprisonment), `period-of-judges` (circa start), `josiah-reform` (window), `tower-of-babel`.
- Kings as succession rows: 19 periods `reigned` `of` `kingdom-of-judah`, 11 `of`
  `kingdom-of-israel`, with the prophets of the same years (`elijah`, `elisha`, `hosea`, `isaiah`).
- World lane: six empires as bands, 22 rulers reigning or governing `of` them, and events with a
  secular alternative date (`fall-of-nineveh`, `battle-of-carchemish`, `siege-of-tyre`,
  `necho-marches-north`).
