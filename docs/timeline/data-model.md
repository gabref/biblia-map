# Timeline data model

Status: schema, validator and seed shipped; the frontend compile step and the page are not built
yet. Data lives in [`data/timeline/`](../../data/timeline), the schema and validator in
[`crates/bibliamap-timeline`](../../crates/bibliamap-timeline). The page itself is described in
[`design-brief.md`](design-brief.md).

The data is typed by hand, a little at a time, over months of personal study. Every choice below
follows from that: small files, comments allowed, short spellings for common cases, a full object
form for the rare cases, and a validator that points at the line you got wrong.

## Contents

1. [Files and format](#1-files-and-format)
2. [Conventions shared by every file](#2-conventions-shared-by-every-file)
3. [Dates](#3-dates)
4. [Regions](#regions)
5. [People](#people)
6. [Events](#events)
7. [Writings](#writings)
8. [Validation](#8-validation)
9. [Workflow: adding data](#9-workflow-adding-data)
10. [Compiling for the frontend (next step)](#10-compiling-for-the-frontend-next-step)
11. [Open questions](#11-open-questions)

---

## 1. Files and format

```text
data/timeline/
  regions/regions.yaml                 17 regions (9 top-level groups + children)
  people/01-patriarchs.yaml            one file per era, ~10-20 people each
  people/02-exodus-and-judges.yaml
  people/…                             06-first-century.yaml
  events/01-genesis-to-judges.yaml     one file per era
  events/…                             04-first-century.yaml
  writings/01-genesis.yaml             one file per Bible book, NN-slug.yaml
  writings/…                           66-revelation.yaml
```

The **directory decides the schema** (`regions/`, `people/`, `events/`, `writings/`); file names
inside `regions/`, `people/` and `events/` are free, sub-folders are allowed (e.g. a future
`events/world/`). Writing files must be named `NN-<slug>.yaml` after the book (the validator warns
otherwise). Ids are global, so moving an entry between files never breaks a link.

**Why YAML.** Compared with the alternatives already in reach of the repo:

| | YAML | JSON | TOML |
| --- | --- | --- | --- |
| Comments (`# Ps 90: superscription`) | yes | no | yes |
| Hand typing (no quotes, no trailing-comma errors) | best | worst | good |
| Lists of nested records (people with periods) | natural | verbose | awkward (`[[people.periods]]`) |
| Line-level git diffs | good | good | good |
| Already in the toolchain | no (1 small crate) | yes | no |

YAML costs one dependency: [`serde-saphyr`](https://crates.io/crates/serde-saphyr) (pure Rust,
YAML 1.2, no `!tag` code execution, panic-free parser, reports line/column), pinned in the
workspace with only its `deserialize` feature. YAML 1.2 means `no`, `on`, `yes` stay strings.

**YAML gotchas worth knowing** (the validator catches all of them, with a line number):

- Inside `{ … }` or `[ … ]` a comma ends the value. Quote text that contains a comma:
  `title: { en: "Cornelius, first Gentile convert", it: "…" }`.
- A value that starts with `[`, `{`, `*`, `&`, `!`, `|`, `>`, `'`, `"`, `%` or `@` needs quotes.
- `Jer 25:1` and `1657-1512 BCE` need no quotes.
- Typos in field names are errors (`refrsTo` → "unknown field `refrsTo`, expected one of …").

## 2. Conventions shared by every file

### Ids

Stable, kebab-case, unique across the whole dataset (a region, a person and an event cannot share
an id): `abraham`, `fall-of-jerusalem`, `apostle-john`, `james-brother-of-jesus`. Ids are never
shown to readers; rename the `name`, never the id. Disambiguate homonyms with a suffix
(`zechariah` the prophet; a later `zechariah-son-of-jehoiada`).

### Bilingual text

`name`, `title`, `label` and `writersLabel` take `{ en: …, it: … }`. A plain string is accepted and
read as English, but the validator warns until the Italian is added. Use the NWT (EN) and TNM (IT)
spellings: `{ en: Jehoiakim, it: Ioiachim }`.

### Assertion metadata: `confidence`, `sources`, `notes`

Every record (region, person, period, event, writing, override, refersTo item, writer, place, and
any date written in object form) may carry:

| Field | Type | Meaning |
| --- | --- | --- |
| `confidence` | `high` \| `medium` \| `low` \| `unverified` | How sure the claim is (below). |
| `sources` | string or list of strings | Free-text citations: `nwtsty Table of the Books of the Bible`, `it-1 p. 460`, `Jer 25:1`. |
| `notes` | string | Your own words: reasoning, alternatives, to-dos. Not shown as prose to readers. |

| Level | Use it when |
| --- | --- |
| `high` | Stated in Scripture or a JW reference work, and you checked it there. |
| `medium` | Derived from stated data (counting regnal years, "died at 110") or the usual JW reading. |
| `low` | An estimate, one of several views, or a placeholder window. |
| `unverified` | Typed from memory, not yet checked. |

**Fallback rule.** A value without `confidence`/`sources` takes them from the record that contains
it (a date inside an event → the event), then from the file's `defaults:` block, then
`unverified` / none. Overrides in a writing file are their own assertions: they do **not** inherit
the book-level `confidence`/`sources`, only the file's `defaults:`.

```yaml
defaults:            # top of any file
  confidence: medium
  sources: Insight “Chronology”      # one string, or a list of strings
```

**Copyright.** Store facts (dates, names, places, short labels such as "4th year of Jehoiakim"),
never prose from jw.org publications. `notes` are for your own words.

### Bible references (`refs`, and anywhere a verse is cited in a check)

One string or a list. Each item is one of:

| Form | Example | Parsed to (inclusive verse ids) |
| --- | --- | --- |
| verse | `Jer 25:1` | `24025001` |
| verse range | `Jer 25:1-14`, `Gen 11:26-25:10` | `24025001–24025014`, `1011026–1025010` |
| whole chapter(s) | `Ps 90`, `Josh 1-24` | `19090000`, `6001000–6024000` (verse `000` = whole chapter) |
| single-chapter book | `Jude 3`, `Obad 1-4` | verse numbers |
| raw id / id range | `24025001`, `24025001-24025014` | as written (BBCCCVVV) |

Book names: English full names or the English/Italian abbreviations of
`bibliamap_core::aliases` (`Gen`, `1 Sam`, `Ps`, `Ger.`). A reference must stay inside one book;
list two references for Moses' life (`[Ex 2, Deut 34]`). Chapters are checked against
`bibliamap_core::BOOKS`; verse numbers only for being >= 1 (verse counts are not in core).

## 3. Dates

### Representation: explicit era in files, astronomical years in output

In the YAML every year carries its era: `607 BCE`, `29 CE`. There are **no signed numbers and no
year 0** in source files:

- It is how JW publications write dates (B.C.E./C.E., TNM: a.E.V./E.V.), so values can be copied
  from a table without conversion and read back at a glance.
- Sign mistakes are impossible, and the classic off-by-one (607 BCE ≠ -607 astronomically) never
  reaches a human. `0 BCE` / `0 CE` are rejected: 1 BCE is followed by 1 CE.
- A bare number (`607`) is an error, so an era is never guessed.

The parser converts to **astronomical years** (1 BCE = 0, 2 BCE = -1, 607 BCE = -606, 1 CE = 1),
the form the frontend gets. Durations are then a subtraction: 607 → 537 BCE is
`-536 - (-606) = 70`; 2 BCE → 29 CE is `29 - (-1) = 30`.

Accepted era spellings (case and dots ignored): `BCE`, `B.C.E.`, `BC`, `a.E.V.`, `a.C.` /
`CE`, `C.E.`, `AD`, `E.V.`, `d.C.`.

### Chronology

All dates follow the chronology used in NWT/JW publications (*Insight on the Scriptures*,
"Chronology"; the nwtsty "Table of the Books of the Bible"), e.g. creation of Adam 4026 BCE,
Flood 2370 BCE, Abraham into Canaan 1943 BCE, Exodus 1513 BCE, kingdom divided 997 BCE, fall of
Samaria 740 BCE, fall of Jerusalem **607 BCE**, return 537 BCE, Jesus born 2 BCE, baptized
**29 CE**, died 33 CE. Where secular chronology differs (587/586 BCE for Jerusalem, Persian
regnal years), the JW date is the one stored. Alternative datings are an [open question](#11-open-questions).

### Kinds of date values

A `When` field accepts one moment (**instant**) or a period (**span**).

| Write | Meaning | Parsed (astronomical lo … hi) |
| --- | --- | --- |
| `1513 BCE` | that year | -1512 … -1512 |
| `c. 1450 BCE` (`ca.`, `circa`, `~`) | about that year | -1449 … -1449, qualifier `circa` |
| `before 1000 BCE` (`b.`, `prima del`) | no earliest bound | open … -999 |
| `after 443 BCE` (`a.`, `dopo il`) | no latest bound | -442 … open |
| `between 60 and 65 CE` | one moment, somewhere in the window | 60 … 65, qualifier `between` |
| `1657-1512 BCE` (`-`, `–`, `—`, ` to `) | a period from … to | span from -1656 to -1511 |
| `c. 1450 BCE - c. 1120 BCE` | period with fuzzy ends | each end keeps its own qualifier |
| `2 BCE - 33 CE` | period across the eras | |
| `{ to: 1657 BCE }` | period with unknown start | open start |
| `{ from: 607 BCE }` | period with unknown end | open end |

In a span or `between`, the first year may omit its era and borrows the second's: `647-580 BCE`.
Qualifiers apply only where written: `c. 1450-1120 BCE` is circa 1450 to exactly 1120.

**Instant vs. window vs. span.** "Mark was written c. 60-65" is one moment we cannot pin down →
`between 60 and 65 CE`. "Jesus' ministry 29-33 CE" lasted the whole time → `29-33 CE`. Rendering
differs (a fuzzy tick vs. a bar), so pick the one that is true.

### Object form

Use it to add a label, a precision or assertion metadata to a date. Exactly one of `year`,
`between`, or `from`/`to`:

```yaml
written:
  year: 625 BCE                      # may include a qualifier: "c. 625 BCE"
  qualifier: circa                   # exact | circa | before | after (optional)
  precision: year                    # year | decade | century — how wide to draw the fuzz
  label: { en: 4th year of Jehoiakim, it: 4° anno di Ioiachim }
  confidence: medium
  sources: [Jer 25:1]

written: { between: [1107 BCE, 1037 BCE], label: { en: During David’s lifetime, it: … } }

refersTo:
  - when: { from: c. 1180 BCE, to: before 1078 BCE, label: { en: …, it: … } }
```

### Checks

Errors: missing era, year 0, year > 9999, unknown qualifier/era, a span whose known start is
after its known end (`after 600 BCE - 650 BCE`), a window `between 65 and 60 CE`, born after died,
a period where a single year is required (`born`, `died`), a span nested in `from`/`to`.
Warnings: a person's period starting before birth or ending after death.

---

## Regions

`regions/regions.yaml`. Lanes group by top-level region; child regions refine filters and labels.

| Field | Req. | Type | Notes |
| --- | --- | --- | --- |
| `id` | yes | id | `judah`, `asia-minor` |
| `name` | yes | text | `{ en: Judah (Judea), it: Giuda (Giudea) }` |
| `parent` | | region id | `judah` → `canaan`. Cycles are errors. |
| `lat`, `lon` | | number | Rough centroid for a future map; both or neither. |
| `aliases` | | list | Search helpers: `[Babylon, Ur, Chaldea]`. |
| `confidence`, `sources`, `notes` | | | |

Seed groups: `egypt`, `sinai`, `midian`, `canaan` (› `judah`, `samaria`, `galilee`),
`transjordan`, `aram`, `mesopotamia` (› `babylonia`, `assyria`), `persia`,
`greco-roman-world` (› `asia-minor`, `greece`, `italy`).

## People

`people/*.yaml`, top-level key `people:`.

| Field | Req. | Type | Notes |
| --- | --- | --- | --- |
| `id` | yes | id | |
| `name` | yes | text | |
| `aliases` | | list | Other names in either language: `[Abram, Abramo]`. |
| `born`, `died` | | instant | Each independently uncertain: `born: c. 1560 BCE`, `died: before 1078 BCE`. |
| `region` | | region id(s) | Group for the people lane. Default: region of the longest period. |
| `periods` | | list | Where (and as what) the person was, see below. |
| `parents`, `spouses` | | person ids | Kept minimal; children are derived. |
| `refs` | | refs | Main passages. |
| `tags` | | list | Free: `patriarch`, `king-of-judah`, `prophet`, `apostle`, `writer`… |
| `confidence`, `sources`, `notes` | | | |

**Periods** — people move (Abraham: Ur → Haran → Canaan → Egypt) and hold offices:

| Field | Req. | Notes |
| --- | --- | --- |
| `region` | yes | one or more region ids |
| `when` | yes | span, instant or window |
| `role` | | `lived` (default) \| `reigned` \| `judged` \| `prophesied` \| `served` \| `ministered` \| `exiled` \| `travelled` |
| `label` | | `{ en: King of Judah at Hebron, it: … }` |
| `confidence`, `sources`, `notes` | | |

```yaml
- id: abraham
  name: { en: Abraham, it: Abraamo }
  aliases: [Abram, Abramo]
  born: 2018 BCE
  died: 1843 BCE
  spouses: [sarah]
  region: canaan
  periods:
    - region: babylonia
      when: { from: 2018 BCE, to: before 1943 BCE }
      label: { en: Ur of the Chaldeans, it: Ur dei caldei }
    - region: canaan
      when: 1943-1843 BCE
  refs: [Gen 11:26-25:10]
```

A person with no `born`, `died`, `periods` *and* no writings gets a warning ("cannot be placed").
Writers with no other data (Joel, Agur) are placed through their writings.

## Events

`events/*.yaml`, top-level key `events:`. An event is anything a chapter can point at, from one
day (Pentecost 33) to an era (the seventy years).

| Field | Req. | Type | Notes |
| --- | --- | --- | --- |
| `id` | yes | id | |
| `title` | yes | text | Short factual title, not prose. |
| `when` | yes | when | Instant or span. |
| `region` | | region id(s) | Warned when missing. |
| `people` | | person ids | |
| `refs` | | refs | |
| `tags` | | list | `anchor` marks the fixed points of the chronology (1513, 607, 537, 29…). |
| `scope` | | `bible` (default) \| `world` | Reserved for world history (empires, secular events). |
| `confidence`, `sources`, `notes` | | | |

```yaml
- id: fall-of-jerusalem
  title: { en: Babylon destroys Jerusalem and the temple, it: Babilonia distrugge Gerusalemme e il tempio }
  when: 607 BCE
  region: judah
  people: [zedekiah, nebuchadnezzar, jeremiah]
  refs: [2 Ki 25:1-21, Jer 39:1-10, Jer 52:1-30]
  tags: [anchor]
```

## Writings

`writings/NN-slug.yaml`, one per book. The top level holds the **book defaults**; `overrides`
refine chapters or chapter ranges.

| Field | Book | Override | Type | Notes |
| --- | --- | --- | --- | --- |
| `book` | req. | | 1-66 | |
| `chapters` | | req. | selector | `90`, `1-41`, `[3, 51, 120-134]` |
| `writers` | ✓ | ✓ | list | Person ids, or `{ person: asaph, confidence: medium }`. `[]` = unnamed writer. |
| `writersLabel` | ✓ | ✓ | text | Display text when ids are not enough: "David and others", "The sons of Korah". |
| `place` | ✓ | ✓ | place | Region id, or `{ region: [judah, egypt], name: { en: Judah; Egypt, it: … }, confidence: low }`. |
| `written` | ✓ | ✓ | when | See semantics below. |
| `refersTo` | ✓ | ✓ | list | What period(s) the text is about. See below. |
| `confidence`, `sources`, `notes` | ✓ | ✓ | | |
| `defaults` | ✓ | | | File-wide fallback for overrides. |

### Semantics

- **Book-level `written`** is the year the writing was **completed** — that is how the nwtsty
  table gives it (Genesis 1513 BCE, Psalms c. 460 BCE).
- **Override `written`** is when that chapter's content **originated**: the year a prophecy was
  delivered (Jer 25 → 625 BCE, "4th year of Jehoiakim") or a psalm composed (Ps 90 → in the
  wilderness), even if the scroll was compiled later.
- **`refersTo`** — the chapter's subject period(s), each item one of:
  - an event id: `- fall-of-jerusalem`, or `- { event: fall-of-jerusalem, label: …, confidence: … }`;
  - a date with an optional region: `- { when: 647-580 BCE, region: judah, label: … }`.

  Three states, deliberately distinct:
  - **absent** — not researched yet (renders as "unknown", e.g. hollow);
  - **`refersTo: []`** — refers to no past event: *the writing itself is the event* (David's
    prayer in Ps 86), anchored at `written` and `place`;
  - **a list** — the curves to draw. Later dates than `written` are fine: prophecy points forward
    (Jer 25 → the seventy years).

  At book level, `refersTo` is the table's "time covered" column.

### Resolving a chapter (cascade)

For chapter *c* of a book: start from the book defaults, then apply **every** override whose
`chapters` contains *c*, **in file order**, field by field (a field set later wins; a field not
set leaves the earlier value). Write general ranges first and exceptions after:

```yaml
overrides:
  - chapters: [3-9, 11-32, 34-41, 51-65]      # superscription "of David"
    writers: [david]
    written: { between: [1107 BCE, 1037 BCE], label: { en: During David’s lifetime, it: … }, confidence: low }
    confidence: high
  - chapters: 3                                # refines only what it sets
    written: { between: [1070 BCE, 1037 BCE], label: { en: While fleeing from Absalom, it: … } }
    refersTo: []
```

Chapter 3 ends with `writers: [david]` (from the first override), its own `written` and
`refersTo: []`. Chapter 10 (no superscription) keeps the book defaults.

---

## 8. Validation

```sh
cargo timeline-check                  # = cargo run -q -p bibliamap-timeline -- check data/timeline
cargo timeline-check -- --strict      # warnings fail too
cargo test -p bibliamap-timeline      # unit tests + "committed seed is valid" (no errors, no warnings)
```

CI already runs `cargo test --workspace`, which includes the seed test, so a broken edit fails the
build. Messages carry `file:line`:

```text
error: events/03-exile-and-return.yaml:16: unknown region `babylon`
error: people/04-divided-kingdom.yaml:137: bad Bible reference: Jeremiah has chapters 1-52, not 53
error: writings/24-jeremiah.yaml:11: unknown field `writen`, expected one of defaults, book, …
```

| Errors | Warnings |
| --- | --- |
| YAML syntax; unknown or missing fields; wrong types | Text without Italian (or English) |
| Id not kebab-case; duplicate id (across all kinds) | Event without region |
| Unknown region / person / event; parent-region cycle | Person that cannot be placed in time |
| Book outside 1-66; book described twice; chapter out of range | Period before birth / after death |
| Bad Bible reference (book, chapter, reversed range, cross-book) | Writing file misnamed; book without `written` |
| Date errors (§3); `refersTo` with both or neither of `event`/`when` | Override that changes nothing; books with no file |

The schema is the set of Rust types in
[`crates/bibliamap-timeline/src/raw.rs`](../../crates/bibliamap-timeline/src/raw.rs) (strict:
`deny_unknown_fields`); semantic checks live in `validate.rs`, date grammar in `date.rs`, reference
grammar in `bible_ref.rs`.

## 9. Workflow: adding data

1. **Pick the file.** A person → the era file in `people/`; an event → `events/`; a chapter fact →
   the book's `writings/NN-slug.yaml`, as a new item under `overrides:` (exceptions go *below*
   the ranges they refine).
2. **Write what you know, mark what you don't.** Unknown start? `{ to: … }`. Only bounds?
   `between …`. Guessing? `confidence: low` and a `notes:` line. Typed from memory?
   `unverified`. Missing data is better than invented data: leave `refersTo` absent until studied.
3. **Cite.** Add `sources:` as you go (`it-2 p. 1234`, `Jer 36:1`). When you verify an entry,
   raise its confidence.
4. **Check.** `cargo timeline-check`, fix what it reports, commit. One topic per commit keeps the
   history readable ("timeline: date Ezekiel 1-24 from the regnal years").
5. **New region/person/event first, links second.** A dangling id is an error, so add the target
   before the link (or in the same commit).

Good next steps for the seed: the remaining dated chapters of Ezekiel, Daniel, Haggai and
Zechariah; kings of Judah and Israel (regnal spans); Acts chapter ranges by missionary tour;
Psalms superscriptions that name an occasion (Ps 34, 52, 54, 56, 57, 59, 60, 63, 142).

## 10. Compiling for the frontend (next step)

Not implemented yet; the parsing and normalization it needs are (`convert_when`, `parse_ref`).
Plan: a `bibliamap-timeline compile` subcommand writing to
`frontend/public/generated/timeline/`, run by `scripts/generate_all_datasets.sh` (the timeline is
dataset-independent and needs no `.jwpub`, so CI can always build it).

- `timeline.json` (~tens of KB gzipped):
  - `regions`: `[{ id, name: {en,it}, parent, lat, lon }]`, in file order (lane order).
  - `people`: `[{ id, name, aliases, born, died, region, periods: [{ region, when, role, label }], parents, spouses, refs, tags, confidence }]`.
  - `events`: `[{ id, title, when, region, people, refs, tags, scope, confidence }]`.
  - Every date normalized to `{ lo, hi, q, p }` (astronomical ints, `null` when open; `q` qualifier
    code; `p` precision), spans as `{ from, to }`. Refs as `[start, end]` verse-id pairs.
- `chapters.json`: the cascade **resolved** for all 1,189 chapters, column-oriented like
  `CompactEdges` (`book[]`, `chapter[]`, `writtenLo[]`, `writtenHi[]`, `writers[][]`, `place[]`,
  `refersTo[][]`, `confidence[]`), with region/person/event ids replaced by indexes into
  `timeline.json`. The frontend never re-implements the cascade or date parsing.
- Derived extras the compiler can add for free: each person's writings (to place writers on the
  people lane), the "points forward" flag on `refersTo` (referred date > written date), and per
  region/era counts for the overview.

## 11. Open questions

1. **Below chapter level.** Some splits are by verse (John 1:1-18 prologue, Ps 72:20, 1 Chr 9:44).
   Add an optional `verses:` selector to overrides, or keep chapter granularity and use `notes`?
2. **Undated chapters of compilations.** Psalms without a superscription inherit "c. 460 BCE"
   (completion of the collection). Draw them at completion, or as "somewhere in 1513-460 BCE"?
   A book-level `composed: { between: … }` could separate the two ideas.
3. **Default confidence.** Omitted = `unverified` everywhere (the seed sets `defaults:` per file).
   Keep, or default to `medium`?
4. **Secular dating.** For the future world-history lane, store alternative dates
   (`chronology: secular`) next to the JW date, or keep world events strictly on their own lane?
5. **People grouping.** One home region per person (Daniel: Babylon), or show people in every
   region they lived in?
6. **Genealogy depth.** Parents/spouses only, or a full lineage (Adam → Jesus) for a genealogy view?
7. **Editor support.** Generate a JSON Schema from the Rust types for YAML autocompletion in
   VS Code (`yaml-language-server`)? The string shorthands make a hand-written schema drift-prone.
8. **Seed verification.** People and events were typed from general knowledge of JW chronology
   (`confidence: medium`/`low`, no page citations). Only the book-level writing data and the
   psalm superscriptions were read from the nwtsty `.jwpub`. The owner should check the rest
   against *Insight* and raise confidence entry by entry.
9. **Italian spellings.** Names follow TNM as remembered; worth a pass against the Italian
   publications (Ioiachim/Ioiachin, Asaf, Eman, Etan).
