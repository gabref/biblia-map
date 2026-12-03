# Timeline data model

Status: schema, validator and seed shipped; the frontend compile step and the page are not built
yet. Data lives in [`data/timeline/`](../../data/timeline), the schema and validator in
[`crates/bibliamap-timeline`](../../crates/bibliamap-timeline). The page itself is described in
[`design-brief.md`](design-brief.md). Agents that turn research notes into entries follow
[`.claude/skills/timeline-ingest/SKILL.md`](../../.claude/skills/timeline-ingest/SKILL.md).

The data is typed by hand or by an agent from pasted research, a little at a time, over months of
personal study. Every choice below follows from that: small files, comments allowed, short
spellings for common cases, a full object form for the rare cases, room for "I only know this
much", and a validator that points at the line you got wrong.

## Contents

1. [Files and format](#1-files-and-format)
2. [Conventions shared by every file](#2-conventions-shared-by-every-file)
3. [Dates](#3-dates)
4. [Regions](#regions) · [Places](#places) · [Groups](#groups) · [People](#people) ·
   [Events](#events) · [Writings](#writings)
5. [Validation](#8-validation)
6. [Workflow: adding data](#9-workflow-adding-data)
7. [Compiled form for the frontend](#10-compiled-form-for-the-frontend)
8. [Decisions and open questions](#11-decisions-and-open-questions)

---

## 1. Files and format

```text
data/timeline/
  regions/regions.yaml                 17 regions (9 top-level groups + children): the lanes
  places/places.yaml                   cities, mountains, sites: points inside a region
  groups/groups.yaml                   kingdoms, empires, nations, tribes, sects
  people/01-patriarchs.yaml            one file per era, ~10-20 people each
  people/…                             06-first-century.yaml
  events/00-eras.yaml                  named bands of the axis (kind: era)
  events/01-genesis-to-judges.yaml     one file per era
  events/…                             04-first-century.yaml
  events/world/01-world-powers.yaml    secular history (defaults: scope: world)
  writings/01-genesis.yaml             one file per Bible book, NN-slug.yaml
  writings/…                           66-revelation.yaml
```

The **directory decides the schema** (`regions/`, `places/`, `groups/`, `people/`, `events/`,
`writings/`); file names inside the first five are free and sub-folders are allowed
(`events/world/`, `people/world/`). Writing files must be named `NN-<slug>.yaml` after the book
(the validator warns otherwise). Ids are global, so moving an entry between files never breaks a
link. Split a file when it passes ~40 entries; the split is free.

Anything else under `data/timeline/` is an **error**: an unknown folder (`peoples/`), a `.json`
or `.txt` file. Only Markdown notes and hidden files are ignored. A misnamed folder is therefore
never skipped silently, and demo or scratch data cannot hide next to the real data.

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

Stable, kebab-case, unique across the whole dataset (a region, a place, a group, a person and an
event cannot share an id): `abraham`, `jerusalem`, `kingdom-of-judah`, `fall-of-jerusalem`,
`apostle-john`, `james-brother-of-jesus`. Ids are never shown to readers; rename the `name`,
never the id. Disambiguate homonyms with a suffix (`zechariah` the prophet; a later
`zechariah-son-of-jehoiada`). An id that is also a place name gets a suffix on the rarer one
(`samaria` the region, `samaria-city` the place).

**Renames.** When an id really must change, keep the old one in `formerIds`:

```yaml
- id: zechariah-the-prophet
  formerIds: [zechariah]
```

Former ids stay reserved (nothing else may take them), a reference that still uses one is an
error that names the new id, and the compile step exports them so pinned URLs keep working.

### Bilingual text

`name`, `title`, `label` and `writersLabel` take `{ en: …, it: … }`. A plain string is accepted and
read as English, but the validator warns until the Italian is added. Use the NWT (EN) and TNM (IT)
spellings: `{ en: Jehoiakim, it: Ioiachim }`.

### Assertion metadata: `confidence`, `sources`, `notes`

Every record (region, place, group, person, period, relation, event, writing, override, refersTo
item, writer, writing place, and any date written in object form) may carry:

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

**`high` needs a source.** A record that is `high` (by itself or through `defaults:`) with no
`sources` of its own, of its container or of the file is a warning: `high` means "checked there",
so say where.

**Provenance per field.** There is no separate provenance structure: wherever a single value
needs its own source or confidence, write that value in its object form (a date as
`{ year: …, sources: … }`, a writer as `{ person: …, confidence: … }`, a place as
`{ place: …, confidence: … }`, a refersTo item, a period, a relation). Citations are free text in
a fixed spelling so they stay searchable: publication symbol + locator (`it-1 p. 460`,
`w15 1/1 p. 12`, `si p. 124 par. 3`, `nwtsty App. A7`), or a Bible reference (`Jer 25:1`).

**Copyright.** Store facts (dates, names, places, short labels such as "4th year of Jehoiakim"),
never prose from jw.org publications. `notes` are for your own words.

### Scope and importance (people, events, groups)

| Field | Values | Meaning |
| --- | --- | --- |
| `scope` | `bible` (default) \| `world` | `world` = secular history, drawn on the World lane: empires, their rulers, events the Bible does not narrate. A file can set `defaults: { scope: world }`. |
| `importance` | `major` \| `normal` (default) \| `minor` | Level of detail: `major` stays visible when the whole axis is on screen, `minor` appears only when zoomed in. Use `major` sparingly (anchor events, the best-known people). |

### Where: `region` and `place`

Every "where" is a **region** (a lane: `judah`, `egypt`) and/or a **place** (a point:
`jerusalem`, `tahpanhes`). Periods, events, groups, refersTo items and writings all take both:

```yaml
place: jerusalem          # the city is known: the region (judah) comes from the place
region: judah             # only the land is known
region: [judah, egypt]    # several
```

Give `place` whenever the source names the city or site, and add the place to
[`places/`](#places) first if it is missing. `region` may then be omitted. When both are given
they must agree: a place outside every listed region (and not above or below one in the region
tree) is a warning.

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
regnal years), the JW date is the one stored and drawn; the other dating is kept next to it under
[`alternatives`](#alternative-datings).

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
A span that crosses the eras therefore needs both written out: `2 BCE - 33 CE` (`2-33 CE` would
start in 2 CE).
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
  chronology: jw                     # jw (default) | secular
  alternatives: []                   # other datings, see below
  confidence: medium
  sources: [Jer 25:1]

written: { between: [1107 BCE, 1037 BCE], label: { en: During David’s lifetime, it: … } }

refersTo:
  - when: { from: c. 1180 BCE, to: before 1078 BCE, label: { en: …, it: … } }
```

### Alternative datings

One value is always the **preferred** one: the one drawn, sorted and linked. Other datings of the
same thing go in `alternatives` on the object form, each with its own provenance:

```yaml
when:
  year: 607 BCE
  alternatives:
    - year: 587 BCE
      chronology: secular            # jw (default) | secular
      notes: Most secular historians date the destruction to 587 (or 586) BCE.
```

- An alternative is any date (instant, window or span) in **object form**, and must carry at
  least one of `sources`, `notes`, `chronology` — a bare year would not say where it comes from.
- Alternatives do not nest. They may sit on one end of a span
  (`from: { year: 659 BCE, alternatives: [...] }`).
- `chronology: secular` may also mark a *preferred* value, for world-history entries that JW
  publications do not date (`when: { year: 753 BCE, chronology: secular }`).
- New research that disagrees with a stored date is **added as an alternative**, never written
  over it; swapping preferred and alternative is the owner's decision.

### Within a year

Years are the resolution of the axis. A day or month goes in the date's `label`
(`{ year: 33 CE, label: { en: Nisan 14, it: 14 nisan } }`); entries of the same year keep their
**file order**, so write them in the order they happened.

### Checks

Errors: missing era, year 0, year > 9999, unknown qualifier/era, a span whose known start is
after its known end (`after 600 BCE - 650 BCE`), a window `between 65 and 60 CE`, born after died,
a period where a single year is required (`born`, `died`), a span nested in `from`/`to`, an
alternative without provenance or with alternatives of its own.
Warnings: a year before 4026 BCE or after 2100 CE (a typo: `6070 BCE`), a person's period
starting before birth or ending after death, and the cross-checks listed in
[Validation](#8-validation), which give `c.` years a few years of slack.

---

## Regions

`regions/regions.yaml`. Lanes group by top-level region; child regions refine filters and labels.
Regions are lands, not points: a city goes in [`places/`](#places).

| Field | Req. | Type | Notes |
| --- | --- | --- | --- |
| `id` | yes | id | `judah`, `asia-minor` |
| `formerIds` | | list | See [Ids](#ids). Accepted on every entry that has an `id`. |
| `name` | yes | text | `{ en: Judah (Judea), it: Giuda (Giudea) }` |
| `parent` | | region id | `judah` → `canaan`. Cycles are errors. |
| `lat`, `lon` | | number | Rough centroid for a future map; both or neither. |
| `aliases` | | list | Search helpers: `[Chaldea, Shinar]`. |
| `confidence`, `sources`, `notes` | | | |

Seed groups: `egypt`, `sinai`, `midian`, `canaan` (› `judah`, `samaria`, `galilee`),
`transjordan`, `aram`, `mesopotamia` (› `babylonia`, `assyria`), `persia`,
`greco-roman-world` (› `asia-minor`, `greece`, `italy`).

## Places

`places/*.yaml`, top-level key `places:`. A place is a point finer than a region: a city, a
mountain, a river, a building. It belongs to **exactly one region**, which decides the lane it is
drawn in; its coordinates feed the map.

| Field | Req. | Type | Notes |
| --- | --- | --- | --- |
| `id` | yes | id | `jerusalem`, `mount-sinai`, `samaria-city` |
| `name` | yes | text | |
| `aliases` | | list | `[Salem, Zion, Sion, Jebus]` |
| `kind` | | `city` (default) \| `mountain` \| `water` \| `island` \| `site` \| `area` | `city` = any settlement; `water` = river, sea, spring; `site` = a building or spot (the temple, a cave); `area` = a district smaller than a region (Goshen). |
| `region` | yes | region id | One region, the most specific that fits. |
| `lat`, `lon` | | number | Both or neither. |
| `refs` | | refs | |
| `confidence`, `sources`, `notes` | | | An uncertain identification is `confidence: low` plus a note. |

```yaml
- id: tahpanhes
  name: { en: Tahpanhes, it: Tahpanes }
  region: egypt
  lat: 30.86
  lon: 32.17
```

## Groups

`groups/*.yaml`, top-level key `groups:`. A group is a collective that lasts in time: a nation,
a kingdom, an empire, a tribe, a dynasty, a sect. People hold offices in it
(`periods[].of`), belong to it (`groups:`), events involve it (`groups:`). Empires on the World
lane are groups with `scope: world`; their rulers are people whose reign is `of:` the empire.

| Field | Req. | Type | Notes |
| --- | --- | --- | --- |
| `id` | yes | id | `kingdom-of-judah`, `babylonian-empire`, `tribe-of-levi`, `pharisees` |
| `name` | yes | text | |
| `aliases` | | list | |
| `kind` | | `nation` (default) \| `kingdom` \| `empire` \| `tribe` \| `dynasty` \| `sect` \| `congregation` \| `other` | |
| `parent` | | group id | Tribe → nation, dynasty → empire. Cycles are errors. |
| `when` | | when | When it existed or, for a world power, dominated. Open ends are fine: `{ to: 539 BCE }`. |
| `region`, `place` | | | Territory; `place` is the capital or seat. |
| `refs`, `tags` | | | |
| `scope`, `importance` | | | See [Scope and importance](#scope-and-importance-people-events-groups). |
| `confidence`, `sources`, `notes` | | | |

```yaml
- id: kingdom-of-judah
  name: { en: Kingdom of Judah (two tribes), it: Regno di Giuda (due tribù) }
  kind: kingdom
  when: 997-607 BCE
  region: judah
  place: jerusalem
```

## People

`people/*.yaml`, top-level key `people:`.

| Field | Req. | Type | Notes |
| --- | --- | --- | --- |
| `id` | yes | id | |
| `name` | yes | text | |
| `aliases` | | list | Other names in either language: `[Abram, Abramo]`. |
| `born`, `died` | | instant | Each independently uncertain: `born: c. 1560 BCE`, `died: before 1078 BCE`. |
| `region` | | region id(s) | Home lane when the people lane is collapsed. Default: region of the longest period. |
| `periods` | | list | Where the person was and what offices they held, see below. |
| `parents`, `spouses` | | person ids | Children are derived; a lineage is the chain of `parents`. |
| `relations` | | list | Other ties: `{ person: jeremiah, kind: servant }`. Read "*this person* is the `kind` of `person`". `kind`: `sibling` \| `relative` \| `companion` \| `disciple` \| `successor` \| `servant` \| `opponent`; optional `label` (text) says which relative or companion. |
| `groups` | | group ids | Belonging: tribe, nation, sect. Offices go in `periods[].of`. |
| `refs` | | refs | Main passages. |
| `tags` | | list | Free, kebab-case: `patriarch`, `prophet`, `apostle`, `writer`… |
| `scope`, `importance` | | | `scope: world` for rulers known only from secular history. |
| `confidence`, `sources`, `notes` | | | |

**Periods** — people move (Abraham: Ur → Haran → Canaan → Egypt) and hold offices (Josiah: king
of Judah 659–629). One list covers both; periods may overlap (a reign inside a residence).

| Field | Req. | Notes |
| --- | --- | --- |
| `region`, `place` | one of them | Where. See [Where](#where-region-and-place). |
| `when` | yes | span, instant or window |
| `role` | | `lived` (default) \| `reigned` \| `judged` \| `prophesied` \| `served` \| `ministered` \| `governed` \| `led` \| `exiled` \| `imprisoned` \| `travelled`. `served` = any other office (priest, cupbearer, scribe): say which in `label`. `governed` = ruled under a higher power. `led` = led without a throne (Moses, Joshua). |
| `of` | | group id: whose office it is. `role: reigned, of: kingdom-of-judah` is what makes someone a king of Judah; the list of its kings is every such period, by date. |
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
    - place: ur
      when: { from: 2018 BCE, to: before 1943 BCE }
    - region: canaan
      when: 1943-1843 BCE
  refs: [Gen 11:26-25:10]

- id: josiah
  name: { en: Josiah, it: Giosia }
  parents: [amon]
  periods:
    - place: jerusalem
      when: 659-629 BCE
      role: reigned
      of: kingdom-of-judah
```

A person with no `born`, `died`, `periods` *and* no writings gets a warning ("cannot be placed").
Writers with no other data (Joel, Agur) are placed through their writings. An office held
outside the dates of its group (`of:`) is a warning.

## Events

`events/*.yaml`, top-level key `events:`. An event is anything a chapter can point at, from one
day (Pentecost 33) to an era (the seventy years).

| Field | Req. | Type | Notes |
| --- | --- | --- | --- |
| `id` | yes | id | |
| `title` | yes | text | Short factual title, not prose. |
| `kind` | | `event` (default) \| `era` | `era` = a named band of the axis ("Divided kingdom"); needs a period as `when`. Eras are navigation aids, kept in `events/00-eras.yaml`. |
| `when` | yes | when | Instant or span. |
| `region`, `place` | | | Warned when both are missing; `region: []` says "location not known". |
| `people` | | person ids | |
| `groups` | | group ids | Kingdoms, empires, nations involved. |
| `partOf` | | event id | A larger event or era this is a step of (a plague → the ten plagues). Lets the page fold details away; the child's dates must fall inside the parent's (warning). Cycles are errors. |
| `refs` | | refs | |
| `tags` | | list | `anchor` marks the fixed points of the chronology (1513, 607, 537, 29…). |
| `scope`, `importance` | | | `scope: world` = World lane. |
| `confidence`, `sources`, `notes` | | | |

```yaml
- id: fall-of-jerusalem
  title: { en: Babylon destroys Jerusalem and the temple, it: Babilonia distrugge Gerusalemme e il tempio }
  when:
    year: 607 BCE
    alternatives:
      - { year: 587 BCE, chronology: secular, notes: Usual secular date (587 or 586 BCE). }
  place: jerusalem
  people: [zedekiah, nebuchadnezzar, jeremiah]
  groups: [kingdom-of-judah, babylonian-empire]
  refs: [2 Ki 25:1-21, Jer 39:1-10, Jer 52:1-30]
  tags: [anchor]
```

**World history** lives in `events/world/` (and, when needed, `people/world/`), in files that
start with `defaults: { scope: world }`. A world event is dated on the same chronology as
everything else, so it lines up with the Bible lanes; the secular date goes in `alternatives`.
Entries that JW publications do not date at all take `chronology: secular` on the date itself.

## Writings

`writings/NN-slug.yaml`, one per book. The top level holds the **book defaults**; `overrides`
refine chapters, chapter ranges, or (with `verses`) a section of one chapter.

| Field | Book | Override | Type | Notes |
| --- | --- | --- | --- | --- |
| `book` | req. | | 1-66 | |
| `chapters` | | req. | selector | `90`, `1-41`, `[3, 51, 120-134]` |
| `verses` | | ✓ | `1-18`, `20` | Makes the override a [section](#sections-below-chapter-level) of the one chapter it selects. |
| `writers` | ✓ | ✓ | list | Person ids, or `{ person: asaph, confidence: medium, sources: … }`. `[]` = unnamed writer. |
| `writersLabel` | ✓ | ✓ | text | Display text when ids are not enough: "David and others", "The sons of Korah". |
| `place` | ✓ | ✓ | where | A region or place id (`sinai`, `rome`), or `{ region: [judah, egypt], place: tahpanhes, name: { en: Judah; Egypt, it: … }, confidence: low }`. `name` is only for wording an id cannot give ("Ephesus, or near"). |
| `written` | ✓ | ✓ | when | See semantics below. |
| `composed` | ✓ | | span or window | The period over which the book's parts originated. |
| `refersTo` | ✓ | ✓ | list | What the text is about. See below. |
| `confidence`, `sources`, `notes` | ✓ | ✓ | | |
| `defaults` | ✓ | | | File-wide fallback for overrides. |

### Semantics

- **Book-level `written`** is the year the writing was **completed** — that is how the nwtsty
  table gives it (Genesis 1513 BCE, Psalms c. 460 BCE).
- **Book-level `composed`** is the period over which its parts **originated**, for books that grew
  over time (Psalms `1513 BCE` – `c. 460 BCE`, Proverbs, the prophets). It answers "where do I
  draw a chapter nobody has dated?": *somewhere in this window*, not at the completion year.
- **Override `written`** is when that chapter's content **originated**: the year a prophecy was
  delivered (Jer 25 → 625 BCE, "4th year of Jehoiakim") or a psalm composed (Ps 90 → in the
  wilderness), even if the scroll was compiled later. Its writers must have been alive then (the
  validator checks).
- **`refersTo`** — what the text is about, each item one of:

  | Target | Write | Meaning |
  | --- | --- | --- |
  | event | `- fall-of-jerusalem` or `- { event: fall-of-jerusalem, … }` | Date and place come from the event. |
  | person | `- { person: abraham }` or `- { person: david, when: 1077-1070 BCE }` | The person's life, or the part of it given by `when`. |
  | period | `- { when: 647-580 BCE, region: judah, label: … }` | A plain date or span, with optional `region`/`place`. |
  | future | `- { future: true, label: … }` | Something not yet fulfilled: no date on the axis. |

  Prefer an event or a person when one exists: a link carries the place, the people and every
  other chapter pointing at the same thing. Use a bare `when` for "the time covered". A date
  beyond the axis is still a date (`when: 1914 CE`).

  Every item may add `label`, `confidence`, `sources`, `notes`, and:

  - `refs` — the verses of this book that make the reference, when it is only part of the
    chapter (`refs: Ps 78:12-53`);
  - `mode` — `narrates` (tells the story of it) \| `recalls` (looks back on it) \| `foretells`
    (announces it beforehand). Omitted = unknown; the page can still tell forward from backward
    by comparing dates, but only `mode` tells a prophecy uttered before the event from a record
    written after it when the chapter has no date of its own.

  Three states of the list itself, deliberately distinct:
  - **absent** — not researched yet (renders as "unknown", e.g. hollow);
  - **`refersTo: []`** — refers to no other time: *the writing itself is the event* (David's
    prayer in Ps 86), anchored at `written` and `place`;
  - **a list** — the curves to draw.

  At book level, `refersTo` is the table's "time covered" column.

### Resolving a chapter (cascade)

For chapter *c* of a book: start from the book defaults, then apply **every** chapter override
(no `verses`) whose `chapters` contains *c*, **in file order**, field by field (a field set later
wins; a field not set leaves the earlier value). Write general ranges first and exceptions after:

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

**The chapter's date** is then the first of: an override's `written` (origin `chapter`); a
window over the book's `composed` (origin `composed`: "some time in 1513–460 BCE"); the book's
`written` (origin `book`: "by the time the book was completed"). The compiled data carries the
origin so the page can draw the three differently.

### Sections: below chapter level

An override with `verses` describes **part of one chapter** (John 1:1-18, Ps 72:20, the last
verses of Deuteronomy 34):

```yaml
  - chapters: 1
    verses: 1-18
    refersTo:
      - { when: { to: 4026 BCE }, label: { en: “In the beginning”, it: “In principio” }, mode: recalls }
```

A section does not take part in the cascade: the chapter keeps one resolved value (one mark on
the Writing lane), and the section is attached to it with only the fields it changes, the rest
inherited from the resolved chapter. `chapters` must select exactly one chapter; sections of a
chapter must not overlap. Use a section when writer, date or place differ; when only *what a few
verses refer to* differs, `refs` on a `refersTo` item is lighter.

---

## 8. Validation

```sh
cargo timeline-check                  # = cargo run -q -p bibliamap-timeline -- check data/timeline
cargo timeline-check --strict         # warnings fail too
cargo test -p bibliamap-timeline      # unit tests + "committed seed is valid" (no errors, no warnings)
```

CI already runs `cargo test --workspace`, which includes the seed test, so a broken edit fails the
build — **and so does a warning**: the committed data must be clean. Messages carry `file:line`:

```text
error: events/03-exile-and-return.yaml:16: unknown region `babylon`
error: events/03-exile-and-return.yaml:16: `babylon` is a place, not a region
error: people/04-divided-kingdom.yaml:137: bad Bible reference: Jeremiah has chapters 1-52, not 53
error: people/04-divided-kingdom.yaml:140: person `zechariah` was renamed: use `zechariah-the-prophet`
error: writings/24-jeremiah.yaml:11: unknown field `writen`, expected one of defaults, book, …
error: peoples: does not belong here: timeline data is `.yaml` files under regions/, places/, …
```

| Errors | Warnings |
| --- | --- |
| YAML syntax; unknown or missing fields; wrong types | Text without Italian (or English) |
| A file or folder that does not belong under `data/timeline/` | Event without region or place |
| Id or tag not kebab-case; duplicate id (across all kinds, former ids included) | Person that cannot be placed in time |
| Unknown region / place / group / person / event; an id of the wrong kind; a renamed id | Period before birth / after death |
| Cycle in `parent` (regions, groups) or `partOf` (events) | `confidence: high` without any source |
| Book outside 1-66; book described twice; chapter out of range | Place outside the regions given next to it |
| Bad Bible reference (book, chapter, reversed range, cross-book) | Office (`of:`) outside the group's dates |
| Date errors (§3), alternatives without provenance | Event outside the dates of its `partOf` |
| `refersTo` without a target or with two; `refs` of another book | Year before 4026 BCE or after 2100 CE |
| `era` with a single year; `composed` with a single year | `composed` ending after `written` |
| `verses` on several chapters, malformed, or overlapping another section | A named writer dead (or not yet born) when the chapter originated |
| `defaults.scope` outside people, events, groups | Writing file misnamed; book without `written`; override that changes nothing; books with no file |

The schema is the set of Rust types in
[`crates/bibliamap-timeline/src/raw.rs`](../../crates/bibliamap-timeline/src/raw.rs) (strict:
`deny_unknown_fields`); semantic checks live in `validate.rs`, date grammar in `date.rs`, reference
grammar in `bible_ref.rs`.

Not checked on purpose: people listed in an event being alive at its date (visions,
resurrections and posthumous mentions are legitimate), and overlapping reigns (co-regencies are).

## 9. Workflow: adding data

The usual path is pasting research notes to an agent, which follows
[`timeline-ingest`](../../.claude/skills/timeline-ingest/SKILL.md): it reads this page, finds the
entries the notes touch, writes YAML, records disagreements as alternatives, runs the validator
and reports what it added, changed and could not place. By hand the steps are the same:

1. **Pick the file.** A person → the era file in `people/`; an event → `events/`; a city →
   `places/`; a kingdom or empire → `groups/`; a chapter fact → the book's
   `writings/NN-slug.yaml`, as a new item under `overrides:` (exceptions go *below* the ranges
   they refine).
2. **Write what you know, mark what you don't.** Unknown start? `{ to: … }`. Only bounds?
   `between …`. Guessing? `confidence: low` and a `notes:` line. Typed from memory?
   `unverified`. Missing data is better than invented data: leave `refersTo` absent until studied.
3. **Cite.** Add `sources:` as you go (`it-2 p. 1234`, `Jer 36:1`). When you verify an entry,
   raise its confidence — `high` requires a source.
4. **Never overwrite a date you disagree with.** Add the new one under `alternatives`, with its
   source; decide later which one is preferred.
5. **Check.** `cargo timeline-check --strict`, fix what it reports, commit. One topic per commit
   keeps the history readable ("timeline: date Ezekiel 1-24 from the regnal years").
6. **New region/place/group/person/event first, links second.** A dangling id is an error, so add
   the target before the link (or in the same commit).

Good next steps for the seed: the remaining dated chapters of Ezekiel, Daniel, Haggai and
Zechariah; kings of Judah and Israel (reigns `of:` their kingdom); the world powers and their
rulers (`groups/`, `events/world/`); Acts chapter ranges by missionary tour; Psalms
superscriptions that name an occasion (Ps 34, 52, 54, 56, 57, 59, 60, 63, 142).

## 10. Compiled form for the frontend

Not implemented yet; the parsing and normalization it needs are (`convert_when`, `parse_ref`).
Plan: a `bibliamap-timeline compile` subcommand writing
`frontend/public/generated/timeline/timeline.json`, run by `scripts/generate_all_datasets.sh`
(the timeline is dataset-independent and needs no `.jwpub`, so CI can always build it).

The frontend never re-implements date parsing, the cascade or the fallback rules: everything is
resolved. [`demo-data.json`](demo-data.json) is a fake dataset in exactly this shape
([field guide](demo-data.md)), used for design mock-ups.

```jsonc
{
  "version": 1,
  "axis": { "start": -4025, "end": 100 },          // astronomical years
  "redirects": { "<former id>": "<current id>" }, // from formerIds, for old pinned URLs
  "regions":  [{ "id", "name": { "en", "it" }, "parent", "lat", "lon" }],   // file order = lane order
  "places":   [{ "id", "name", "kind", "region", "lat", "lon" }],
  "groups":   [{ "id", "name", "kind", "scope", "importance", "parent", "when", "regions", "places", "confidence" }],
  "people":   [{ "id", "name", "aliases", "scope", "importance", "born", "died", "region",
                 "periods": [{ "regions", "places", "when", "role", "of", "label", "confidence" }],
                 "parents", "spouses", "children", "relations": [{ "person", "kind" }],
                 "groups", "tags", "refs", "writings", "confidence", "sources" }],
  "events":   [{ "id", "title", "kind", "scope", "importance", "when", "regions", "places",
                 "people", "groups", "partOf", "refs", "tags", "confidence", "sources" }],
  "books":    [{ "book", "slug", "name", "chapters", "written", "composed", "writers", "writersLabel",
                 "regions", "places", "placeName", "refersTo", "confidence", "sources" }],
  "chapters": [{ "id", "book", "chapter", "written", "writtenFrom", "writers", "writersLabel",
                 "regions", "places", "placeName", "refersTo", "sections", "confidence", "sources" }]
}
```

- **Dates.** An instant is `{ lo, hi, q, p }`: astronomical years (`null` = open side), qualifier
  `exact | circa | before | after | between`, precision `year | decade | century`. A span is
  `{ from, to }`, each an instant or `null` (unknown/open). Either may carry `label`
  (`{ en, it }`), `chronology: "secular"` and `alt` (the alternatives, same shape, each with its
  own `chronology`). `-606` is 607 BCE; durations are plain subtraction.
- **Where.** Always resolved to two lists: `regions` (given ones plus the regions of the places)
  and `places`. A person's `region` is the single home lane.
- **Inheritance resolved.** `confidence` is the effective level after the fallback rule; `scope`
  and `importance` are never missing; all 1,189 chapters are present with the cascade applied.
- **`writtenFrom`**: `chapter` (dated itself) | `composed` (window over the book's composition)
  | `book` (completion year of the book).
- **`refersTo`**: `null` = not researched; `[]` = the writing is the event; otherwise items
  `{ event }`, `{ person, when? }`, `{ when, regions, places }` or `{ future: true }`, each with
  `mode` (`narrates | recalls | foretells | null`), `forward` (derived: the target starts after
  the chapter was written; `null` when it cannot be told), `confidence`, and optional `label`,
  `refs`.
- **`sections`**: `[{ "verses": [from, to], …only the fields that differ from the chapter }]`.
- **Derived**: `children` and `writings` (book numbers) on people; `forward` on refersTo; refs as
  `[start, end]` verse-id pairs (BBCCCVVV, verse `000` = whole chapter); `redirects` from
  `formerIds`.
- **Ids**: a chapter is `<book slug>-<chapter>` (`jeremiah-25`, `1-samuel-3`), the form used in
  URLs (`/timeline?pin=jeremiah-25`).

Row objects with string ids are deliberate: ~1,189 chapter rows gzip to a few tens of KB, and the
file stays inspectable. If it ever needs to shrink, switch `chapters` to a column layout behind
the loader, without touching the components.

## 11. Decisions and open questions

Settled in this revision (each was an open question of the first draft):

1. **Below chapter level → `verses` sections and `refs` on refersTo.** The chapter stays the unit
   of the Writing lane (one mark, one resolved value); sections attach the exceptions.
2. **Undated chapters of compilations → book-level `composed`.** They are drawn "somewhere in the
   window", not at the completion year, and the compiled `writtenFrom` says which case applies.
3. **Default confidence stays `unverified`.** Nothing looks checked by omission; files set
   `defaults:`; `high` now requires a source.
4. **Secular dating → `alternatives` + `chronology`, and a World lane.** One chronology (JW) is
   drawn so every lane lines up; the secular date is one click away, never a second axis.
   World history is `scope: world` on events, people and groups.
5. **People grouping → both, from the same data.** `periods` are the truth (a bar per region the
   person lived in, hopping lanes); `region` is only the home lane for the collapsed view and for
   sorting. No schema change.
6. **Genealogy depth → `parents`, `spouses`, plus light `relations`.** A lineage (Adam → Jesus) is
   the chain of `parents`, so a genealogy view needs entries, not a new structure.
7. **Editor support → not now.** A generated JSON Schema cannot express the string shorthands, and
   the validator already reports line numbers; revisit only if hand editing becomes the main path.

Still open, for the owner:

1. **Seed verification.** People, events, groups and world entries were typed from general
   knowledge of JW chronology (`medium`/`low`/`unverified`, no page citations). Only the
   book-level writing data and the psalm superscriptions were read from the nwtsty `.jwpub`.
   Check the rest against *Insight* and raise confidence entry by entry.
2. **Italian spellings.** Names follow TNM as remembered; worth a pass against the Italian
   publications (Ioiachim/Ioiachin, Asaf, Eman, Etan).
3. **Days and months.** Dates stop at the year; "Nisan 14" is a label and order within a year is
   file order. If the page should ever zoom into 33 CE day by day, add a structured
   `{ month: nisan, day: 14 }` to the date object then (the Hebrew year straddles two Julian years,
   so it needs its own ordering rule).
4. **Which prophecies are `future: true`,** and whether dates beyond the axis (1914 CE) should be
   drawn as an off-axis marker or hidden behind a toggle: a presentation choice with doctrinal
   weight, left to the owner.
5. **Era bands.** `events/00-eras.yaml` is an editorial first cut (nine bands bounded by anchor
   dates); rename, merge or split freely — nothing depends on their ids except pinned URLs.
6. **A sources registry.** Citations are free text in a fixed spelling. If filtering by
   publication becomes useful, add `sources/publications.yaml` (symbol → title, language) and have
   the validator check the symbol; not needed until then.
