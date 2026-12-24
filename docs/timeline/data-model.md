# Timeline data model

Status: the schema, validator, seed and compile step have shipped. The Timeline pages are still to be built.
Data lives in [`data/timeline/`](../../data/timeline), the schema and validator in
[`crates/bibliamap-timeline`](../../crates/bibliamap-timeline). The page itself is described in
[`design-brief.md`](design-brief.md). Agents that turn research notes into entries follow
[`.claude/skills/timeline-ingest/SKILL.md`](../../.claude/skills/timeline-ingest/SKILL.md).

The data is typed by hand or by an agent from pasted research, a little at a time, over months of
personal study. Every choice below follows from that: small files, comments allowed, no
indentation to get wrong, short spellings for common cases, a full table form for the rare cases,
room for "I only know this much", and a validator that points at the line you got wrong.

## Contents

1. [Files and format](#1-files-and-format)
2. [Conventions shared by every file](#2-conventions-shared-by-every-file), including [colour](#colour)
3. [Dates](#3-dates)
4. [Regions](#regions) · [Places](#places) · [Groups](#groups) · [Territories](#territories)
   ([shape files](#shape-files)) · [People](#people) ([passages](#passages)) · [Lineages](#lineages) ·
   [Events](#events) · [Journeys](#journeys) · [Prophecies](#prophecies) · [Writings](#writings)
5. [Validation](#5-validation)
6. [Workflow: adding data](#6-workflow-adding-data)
7. [Compiled form for the frontend](#7-compiled-form-for-the-frontend) (incl. the
   [extended axis](#the-extended-axis-modern-era-and-future))
8. [Decisions and open questions](#8-decisions-and-open-questions)

---

## 1. Files and format

```text
data/timeline/
  regions/regions.toml                 45 regions (16 top-level lands + children): the lanes
  places/places.toml                   cities, mountains, sites: points inside a region
  groups/groups.toml                   kingdoms, empires, nations, tribes, sects
  territories/*.toml                   land held by a group during one period
  territories/shapes/*.geojson         polygon outlines linked from territories
  people/01-patriarchs.toml            one file per era, ~10-20 people each
  people/…                             06-first-century.toml
  lineages/lineages.toml               named lines of descent
  events/00-eras.toml                  named bands of the axis (kind = "era")
  events/01-genesis-to-judges.toml     one file per era
  events/…                             04-first-century.toml
  events/world/01-world-powers.toml    secular history ([defaults] scope = "world")
  journeys/*.toml                      journeys and their legs, in travel order
  prophecies/prophecies.toml           prophecies and their fulfilments
  writings/01-genesis.toml             one file per Bible book, NN-slug.toml
  writings/…                           66-revelation.toml
```

The **directory decides the schema**. TOML file names outside `writings/` are free, and
sub-folders are allowed (`events/world/`, `people/world/`). Name writing files
`NN-<slug>.toml` after the book. The filename check compares only the two-digit `NN-` prefix
with `book` and warns on a mismatch. Ids are global, so moving an entry between files never
breaks a link. Split a file when it passes ~40 entries.

GeoJSON files go directly in `territories/shapes/`. An unknown top-level folder (`peoples/`),
a misplaced GeoJSON file, or a leftover `.json`, `.txt` or `.yaml` file is an **error**.
Only Markdown notes and hidden files are ignored.

### Why TOML

The files are [TOML](https://toml.io) (1.0). The first draft used YAML and was dropped: YAML
gives meaning to indentation, and one space too many or too few silently moves a field to another
record. In TOML **indentation means nothing**; structure is spelled out by `[[headers]]`.

| | TOML | YAML | JSON |
| --- | --- | --- | --- |
| Comments (`# Ps 90: superscription`) | yes | yes | no |
| Indentation carries meaning | **no** | yes | no |
| A typo can silently change the structure | rarely (one rule, below) | often | no |
| Strings | always quoted | quoted "when needed" | always quoted |
| Lists of records (people, overrides) | `[[people]]` blocks | natural | verbose |
| Line-level git diffs | good | good | good |

It costs one dependency: the [`toml`](https://crates.io/crates/toml) crate, pinned to an exact
version in the workspace with only its `parse`, `serde` and `std` features. The validator uses
the parser's source positions to report line numbers when available.

### TOML in five minutes

```toml
# A comment.
[defaults]                       # a table: the keys below belong to it
confidence = "medium"

[[people]]                       # double brackets: ONE MORE person in the list `people`
id = "abraham"                   # text is always in "quotes"
born = "2018 BCE"                # dates are text too
lat = 31.78                      # numbers and true/false are not quoted
aliases = ["Abram", "Abramo"]    # a list
name = { en = "Abraham", it = "Abraamo" }    # an inline table: a small record on one line

[[people.periods]]               # one more period OF THE PERSON ABOVE
region = "canaan"
when = "1943-1843 BCE"
```

Four things to remember:

1. **Text is always quoted**: `region = "judah"`, `when = "607 BCE"`, `refs = ["Jer 25:1"]`.
   `when = 607 BCE` is a syntax error and `when = 607` is "no era". Numbers stay bare:
   `book = 24`, `chapters = 25`, `lat = 31.78`, `future = true`.
2. **Plain keys first, sub-tables after.** Once a header such as `[[people.periods]]` or
   `[events.when]` appears, every following `key = value` belongs to *it* until the next header.
   So write `refs`, `tags`, `notes`, `sources` of a person **before** the first
   `[[people.periods]]`. (A `notes` line after it is still valid: it becomes the note of the
   period. Unknown keys are caught: a period has no `refs`.)
3. **An inline table `{ … }` stays on one line.** When one gets long, or needs a list of records
   inside, turn it into a sub-table: `when = { year = "607 BCE" }` is the same as a `[events.when]`
   block with `year = "607 BCE"` under it. Lists `[ … ]` may span several lines. (The parser also
   accepts TOML 1.1's multi-line inline tables; editors and formatters often do not, so the files
   stay with the 1.0 rule.)
4. **A key appears once per entry.** Two `refs` lines in one person are a syntax error (in YAML
   the second silently won).

Typos in field names are errors (`refrsTo` → "unknown field `refrsTo`, expected one of …").

### Canonical layout of each file kind

Every file may start with comments and a `[defaults]` table (see
[assertion metadata](#assertion-metadata-confidence-sources-notes)). Then:

```toml
# regions/*.toml
[[regions]]
id = "judah"
name = { en = "Judah", it = "Giuda" }
parent = "canaan"
```

```toml
# places/*.toml
[[places]]
id = "jerusalem"
name = { en = "Jerusalem", it = "Gerusalemme" }
region = "judah"
```

```toml
# groups/*.toml
[[groups]]
id = "kingdom-of-judah"
name = { en = "Kingdom of Judah", it = "Regno di Giuda" }
kind = "kingdom"
when = "997-607 BCE"
place = "jerusalem"
```

```toml
# people/*.toml
[[people]]
id = "josiah"
name = { en = "Josiah", it = "Giosia" }
refs = ["2 Ki 22:1-23:30"]               # every plain key of the person first…

[[people.periods]]                       # …then one block per period
place = "jerusalem"
when = "659-629 BCE"
role = "reigned"
of = "kingdom-of-judah"
```

```toml
# events/*.toml
[[events]]
id = "fall-of-jerusalem"
title = { en = "Babylon destroys Jerusalem", it = "Babilonia distrugge Gerusalemme" }
when = "607 BCE"                         # short date: a string or an inline table
place = "jerusalem"

# A date that needs alternatives is easier to read as sub-tables:
# [events.when]
# year = "607 BCE"
#
# [[events.when.alternatives]]
# year = "587 BCE"
# chronology = "secular"
```

```toml
# prophecies/*.toml
[[prophecies]]
id = "seventy-years"
title = { en = "Seventy years of desolation", it = "Settant’anni di desolazione" }
refs = ["Jer 25:11-12"]
by = ["jeremiah"]

[[prophecies.fulfilments]]               # one block per fulfilment
id = "seventy-years-desolation"
event = "babylonian-exile"
```

```toml
# writings/NN-slug.toml
book = 24                                # 1. the book's own keys, before any header
writers = ["jeremiah"]
written = "580 BCE"
refersTo = [{ when = "647-580 BCE", region = "judah" }]

[defaults]                               # 2. optional tables: [defaults], [composed]
confidence = "medium"

[[overrides]]                            # 3. one block per override, general ranges first
chapters = 25
written = "625 BCE"
refersTo = ["babylonian-exile"]
```

For the other file layouts, see the examples under [Territories](#territories),
[Lineages](#lineages) and [Journeys](#journeys).

## 2. Conventions shared by every file

### Ids

Ids are stable, kebab-case and unique across every kind of entry, including lineages, journeys
and territories. Examples include `abraham`, `jerusalem`, `kingdom-of-judah`, `fall-of-jerusalem`,
`apostle-john` and `james-brother-of-jesus`. To change the text readers see, keep the id and
edit `name` for regions, places, groups and people, or `title` for events, lineages, journeys
and prophecies. A territory shows its group's name by default and can supply its own optional
`label`. A fulfilment also has an optional `label`. Disambiguate homonyms with a suffix
(`zechariah` the prophet; a later `zechariah-son-of-jehoiada`). An id that is also a place name
gets a suffix on the rarer one (`samaria` the region, `samaria-city` the place).

Chapter ids such as `jeremiah-25` share the namespace of URL pins, so no entry may take one as its current or former id.

**Renames.** When an id really must change, keep the old one in `formerIds`:

```toml
[[people]]
id = "zechariah-the-prophet"
formerIds = ["zechariah"]
```

Former ids stay reserved (nothing else may take them), a reference that still uses one is an
error that names the new id, and the compile step exports them so pinned URLs keep working.

### Text in three languages

English (`en`) is the base for every text field, including `name`, `title`, `label`,
`writersLabel` and `summary`. Missing or blank English is an error. A plain string supplies
the English text. With English present, missing or blank Italian (`it`) gives a warning.
Portuguese (`pt`) is optional and gives a warning if supplied blank. Follow the New World
Translation spelling for names, e.g. `{ en = "Egypt", it = "Egitto", pt = "Egito" }`.

### Assertion metadata: `confidence`, `sources`, `notes`

Entries and their assertions can carry the following fields. This includes periods, relations,
parent tables, ancestors, passages, journey legs and routes, fulfilments, writing overrides,
refersTo items, writer and writing-place tables, and dates written in table form. A place's
`today` table takes only `name` and `state` (see [Places](#places)).

| Field | Type | Meaning |
| --- | --- | --- |
| `confidence` | `"high"` \| `"medium"` \| `"low"` \| `"unverified"` | How sure the claim is (below). |
| `sources` | string, source table, or list mixing both | A citation such as `"Jer 25:1"`, or `{ cite = "it-1 p. 460", url = "https://wol.jw.org/…" }`. Use the address of the page you opened. |
| `notes` | string | Your own words: reasoning, alternatives, to-dos. Not shown as prose to readers. |

| Level | Use it when |
| --- | --- |
| `high` | You opened a permitted source this session and saw it state the fact directly. The source may be Scripture, a publication of Jehovah's Witnesses, or a historical source such as a gazetteer record. Requires `sources`. |
| `medium` | Derived from stated data (counting regnal years, "died at 110") or the usual JW reading. |
| `low` | An estimate, one of several views, or a placeholder window. |
| `unverified` | Typed from memory, not yet checked. |

A source table requires a nonblank `cite`. Its optional `url` must start with `https://` and
contain no whitespace. A citation in string form also has to be nonblank.

**Entry review.** `review` records whether the owner or a designated reviewer has checked an
entry. The values are `"pending"` (default) and `"checked"`. Use `reviewedBy` for the
reviewer's name. These fields belong on regions, places, groups, territories, people, lineages,
events, journeys, prophecies, fulfilments, and both the book and its overrides in a writing file.
Each field falls back to the file's `[defaults]`. A fulfilment consults its prophecy first.
A writing override consults only `[defaults]`. Nested assertions such as a period or date have
no review fields.
The summary counts each entry once, including each fulfilment and writing override.
See [research rules §4](research-rules.md#4-review-who-has-checked-it).

**Contributors.** `contributedBy` is a list of contributor ids (`c_` followed by 10 characters from
a-z and 0-9) on the same records as `review`, and on an article's `meta.toml`. It credits the people
whose submission produced the entry; it never holds a name. It is never empty and is not allowed
in `[defaults]`. The compiled entry takes the first non-empty list in the chain that gives
`sources`.

**Fallback rule.** A value without `confidence`/`sources` takes them from the record that contains
it (a date inside an event → the event; a fulfilment → its prophecy), then from the file's
`[defaults]` table, then `unverified` / none. Overrides in a writing file are their own
assertions: they do **not** inherit the book-level `confidence`/`sources`, only the file's
`[defaults]`.

```toml
[defaults]                            # top of any file (in a writing file: after the book's keys)
confidence = "medium"
sources = "Insight “Chronology”"      # one citation shared by the entries
```

**`high` needs a source.** A record that is `high` (by itself or through `[defaults]`) with no
`sources` of its own, of its container or of the file is a warning: `high` means "checked there",
so say where.

**Provenance per field.** There is no separate provenance structure: wherever a single value
needs its own source or confidence, write that value in its table form (a date as
`{ year = "…", sources = "…" }`, a writer as `{ person = "…", confidence = "…" }`, a place as
`{ place = "…", confidence = "…" }`, a refersTo item, a period, a relation). Citations are free
text in a fixed spelling so they stay searchable: publication symbol + locator (`it-1 p. 460`,
`w15 1/1 p. 12`, `si p. 124 par. 3`, `nwtsty App. A7`), or a Bible reference (`Jer 25:1`).

**Copyright.** Store facts (dates, names, places, short labels such as "4th year of Jehoiakim"),
never prose from jw.org publications. `notes` are for your own words.

### Scope and importance (people, events, groups)

| Field | Values | Meaning |
| --- | --- | --- |
| `scope` | `"bible"` (default) \| `"world"` | `world` = secular history, drawn on the World lane: empires, their rulers, events the Bible does not narrate. A file can set `scope = "world"` under `[defaults]`; in a places file that is the only way to set it, and it means [places of world history](#world-history). |
| `importance` | `"major"` \| `"normal"` (default) \| `"minor"` | Level of detail: `major` stays visible when the whole axis is on screen, `minor` appears only when zoomed in. Use `major` sparingly for anchor events. People reject this field. Their [importance](importance.md) comes from named verses and article length. Prophecies, places, journeys and territories take `importance` too. |

### Colour

Regions, groups and journeys take an optional `color`. Use a palette key from `c1` through
`c12`. Hex values are errors. The palette keeps colours readable in both themes and reserves red
for danger. Without a key, a group takes the colour of its parent group, else of the land it
belongs to (the top-level region of its first `region`), so that a kingdom's bands match its lane.
Regions and journeys without a key get one in a stable order.

A territory takes its group's colour. Events take the colour of the land where they happened,
through the top-level region of their `region`. A world event with `groups` takes the colour of
its first group.

Today the validator only parses and checks a person's roles. The planned compile step will
assign the colour of the first role, or `neutral` for an empty or omitted list, as defined in
the [compiled colour rules](compiled-contract.md#colours).

### Where: `region` and `place`

Every "where" is a **region** (a lane: `judah`, `egypt`) and/or a **place** (a point:
`jerusalem`, `tahpanhes`). Periods, events, groups, prophecies, fulfilments, refersTo items and
writings all take both:

```toml
place = "jerusalem"            # the city is known: the region (judah) comes from the place
region = "judah"               # only the land is known
region = ["judah", "egypt"]    # several
```

Give `place` whenever the source names the city or site, and add the place to
[`places/`](#places) first if it is missing. `region` may then be omitted. When both are given
they must agree: a place outside every listed region (and not above or below one in the region
tree) is a warning.

### Bible references (`refs`, and anywhere a verse is cited in a check)

One string or a list of strings. Each item is one of:

| Form | Example | Parsed to (inclusive verse ids) |
| --- | --- | --- |
| verse | `"Jer 25:1"` | `24025001` |
| verse range | `"Jer 25:1-14"`, `"Gen 11:26-25:10"` | `24025001–24025014`, `1011026–1025010` |
| whole chapter(s) | `"Ps 90"`, `"Josh 1-24"` | `19090000`, `6001000–6024000` (verse `000` = whole chapter) |
| single-chapter book | `"Jude 3"`, `"Obad 1-4"` | verse numbers |
| raw id / id range | `24025001`, `"24025001-24025014"` | as written (BBCCCVVV) |

Book names: English full names or the English/Italian abbreviations of
`bibliamap_core::aliases` (`Gen`, `1 Sam`, `Ps`, `Ger.`). A reference must stay inside one book;
list two references for Moses' life (`["Ex 2", "Deut 34"]`). Chapters are checked against
`bibliamap_core::BOOKS`; verse numbers only for being >= 1 (verse counts are not in core).

## 3. Dates

### Representation: explicit era in files, astronomical years in output

In the files every year is a string that carries its era: `"607 BCE"`, `"29 CE"`. There are **no
signed numbers and no year 0** in source files:

- It is how JW publications write dates (B.C.E./C.E., TNM: a.E.V./E.V.), so values can be copied
  from a table without conversion and read back at a glance.
- Sign mistakes are impossible, and the classic off-by-one (607 BCE ≠ -607 astronomically) never
  reaches a human. `0 BCE` / `0 CE` are rejected: 1 BCE is followed by 1 CE.
- A bare number (`607` or `"607"`) is an error, so an era is never guessed.

The parser converts to **astronomical years** (1 BCE = 0, 2 BCE = -1, 607 BCE = -606, 1 CE = 1),
the form the frontend gets. Durations are then a subtraction: 607 → 537 BCE is
`-536 - (-606) = 70`; 2 BCE → 29 CE is `29 - (-1) = 30`; 607 BCE → 1914 CE is
`1914 - (-606) = 2520`.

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
| `"1513 BCE"` | that year | -1512 … -1512 |
| `"c. 1450 BCE"` (`ca.`, `circa`, `~`) | about that year | -1449 … -1449, qualifier `circa` |
| `"before 1000 BCE"` (`b.`, `prima del`) | no earliest bound | open … -999 |
| `"after 443 BCE"` (`a.`, `dopo il`) | no latest bound | -442 … open |
| `"between 60 and 65 CE"` or `{ between = ["60", "65 CE"] }` | one moment, somewhere in the window | 60 … 65, qualifier `between` |
| `"1657-1512 BCE"` (`-`, `–`, `—`, ` to `) | a period from … to | span from -1656 to -1511 |
| `"c. 1450 BCE - c. 1120 BCE"` | period with fuzzy ends | each end keeps its own qualifier |
| `"2 BCE - 33 CE"`, `"607 BCE - 1914 CE"` | period across the eras | |
| `{ to = "1657 BCE" }` | period with unknown start | open start |
| `{ from = "607 BCE" }` | period with unknown end | open end |

In a span or `between`, the first year may omit its era and borrows the second's: `"647-580 BCE"`.
A span that crosses the eras therefore needs both written out: `"2 BCE - 33 CE"` (`"2-33 CE"`
would start in 2 CE).
Qualifiers apply only where written: `"c. 1450-1120 BCE"` is circa 1450 to exactly 1120.

**Instant vs. window vs. span.** "Mark was written c. 60-65" is one moment we cannot pin down →
`"between 60 and 65 CE"`. "Jesus' ministry 29-33 CE" lasted the whole time → `"29-33 CE"`.
Rendering differs (a fuzzy tick vs. a bar), so pick the one that is true.

### Table form

Use it to add a label, a precision or assertion metadata to a date. Exactly one of `year`,
`between`, or `from`/`to`. Short ones fit an inline table:

```toml
# three separate examples
written = { year = "625 BCE", label = { en = "4th year of Jehoiakim", it = "4° anno di Ioiachim" } }
# …
written = { between = ["1107 BCE", "1037 BCE"], confidence = "low" }
# …
when = { from = "c. 1180 BCE", to = "before 1078 BCE" }
```

Longer ones read better as a sub-table (same thing, one key per line):

```toml
[overrides.written]
year = "625 BCE"                     # may include a qualifier: "c. 625 BCE"
qualifier = "circa"                  # exact | circa | before | after (optional)
precision = "year"                   # year | decade | century — how wide to draw the fuzz
label = { en = "4th year of Jehoiakim", it = "4° anno di Ioiachim" }
chronology = "jw"                    # jw (default) | secular
confidence = "medium"
sources = ["Jer 25:1"]
```

The header names the path to the field: `[events.when]` for the `when` of the event above,
`[people.born]`, `[overrides.written]`, `[composed]` for a book's `composed`,
`[prophecies.spoken]`, `[prophecies.fulfilments.when]`.

### Alternative datings

One value is always the **preferred** one: the one drawn, sorted and linked. Other datings of the
same thing go in `alternatives` on the table form, each with its own provenance:

```toml
[events.when]
year = "607 BCE"

[[events.when.alternatives]]
year = "587 BCE"
chronology = "secular"               # jw (default) | secular
notes = "Most secular historians date the destruction to 587 (or 586) BCE."
```

or, when it fits on a line:
`when = { year = "607 BCE", alternatives = [{ year = "587 BCE", chronology = "secular" }] }`.

- An alternative is any date (instant, window or span) in **table form**, and must carry at
  least one of `sources`, `notes`, `chronology` — a bare year would not say where it comes from.
- Alternatives do not nest. They may sit on one end of a span
  (`from = { year = "659 BCE", alternatives = [{ … }] }`).
- `chronology = "secular"` may also mark a *preferred* value, for world-history entries that JW
  publications do not date (`when = { year = "753 BCE", chronology = "secular" }`).
- New research that disagrees with a stored date is **added as an alternative**, never written
  over it; swapping preferred and alternative is the owner's decision.

### Within a year

Years are the resolution of the axis. A day or month goes in the date's `label`
(`{ year = "33 CE", label = { en = "Nisan 14", it = "14 nisan" } }`); entries of the same year
keep their **file order**, so write them in the order they happened.

### Checks

Errors: missing era, year 0, year > 9999, unknown qualifier/era, a span whose known start is
after its known end (`"after 600 BCE - 650 BCE"`), a window `"between 65 and 60 CE"`, born after
died, a period where a single year is required (`born`, `died`), a span nested in `from`/`to`, an
alternative without provenance or with alternatives of its own.
Warnings: a year before 4026 BCE or after 2100 CE (a typo: `"6070 BCE"`), a person's period
starting before birth or ending after death, and the cross-checks listed in
[Validation](#5-validation), which give `c.` years a few years of slack.

---

## Regions

`regions/regions.toml`, entries `[[regions]]`. Lanes group by top-level region; child regions
refine filters and labels. Regions are lands, not points: a city goes in [`places/`](#places).

| Field | Req. | Type | Notes |
| --- | --- | --- | --- |
| `id` | yes | id | `"judah"`, `"asia-minor"` |
| `formerIds` | | list | See [Ids](#ids). Accepted on every entry that has an `id`. |
| `name` | yes | text | `{ en = "Judah (Judea)", it = "Giuda (Giudea)" }` |
| `short` | | text | A shorter display form of `name` for narrow places, such as the Regions view's lane gutter, its region chips and the contemporaries headings: `{ en = "Judah", it = "Giuda" }`. The full name stays in titles and accessible names. It abbreviates the name, so it needs no source of its own. In every language it must be shorter than the name. |
| `color` | | palette key | Land colour for the map and events. See [Colour](#colour). |
| `parent` | | region id | `judah` → `canaan`. Cycles are errors. |
| `lat`, `lon` | | number | Rough centroid for a future map; both or neither. |
| `aliases` | | list | Search helpers: `["Chaldea", "Shinar"]`. |
| `confidence`, `sources`, `notes` | | | |

Seed groups: `egypt`, `sinai`, `midian`, `canaan` (› `judah`, `samaria`, `galilee`),
`transjordan`, `aram`, `mesopotamia` (› `babylonia`, `assyria`), `persia`,
`greco-roman-world` (› `asia-minor`, `greece`, `italy`).

After the lands of the Bible come those of the rest of the world, for [world history](#world-history):
`arabia`, `asia` (› `china`, `korea`, `japan`, `india`, `southeast-asia`, `central-asia`), `europe`
(› `western-europe`, `central-europe`, `eastern-europe`), `africa`, `americas` (› `north-america`,
`central-america`, `south-america`) and `oceania`. Their `color` is chosen by hand, and so is that of
every land before them: a new land never moves the colour of an old one.

## Places

`places/*.toml`, entries `[[places]]`. A place is a point finer than a region: a city, a
mountain, a river, a building. It belongs to **exactly one region**, which decides the lane it is
drawn in; its coordinates feed the map.

| Field | Req. | Type | Notes |
| --- | --- | --- | --- |
| `id` | yes | id | `"jerusalem"`, `"mount-sinai"`, `"samaria-city"` |
| `name` | yes | text | |
| `aliases` | | list | `["Salem", "Zion", "Sion", "Jebus"]` |
| `kind` | | `"city"` (default) \| `"mountain"` \| `"water"` \| `"island"` \| `"site"` \| `"area"` | `city` = any settlement; `water` = river, sea, spring; `site` = a building or spot (the temple, a cave); `area` = a district smaller than a region (Goshen). |
| `region` | yes | region id | One region, the most specific that fits. |
| `lat`, `lon` | | number | Both or neither. |
| `when` | | when | When the site was inhabited. Open ends are fine. Omit if no limit is known. |
| `ended` | | event id or translated text table | How habitation ended. A string names an event. For wording use `{ en = "Abandoned", it = "Abbandonata" }`. |
| `today` | | table | Give a translated `name`, a `state`, or both. States are `inhabited`, `ruins` and `unknown`. |
| `importance` | | `major` \| `normal` (default) \| `minor` | Map zoom level. Major places show at every zoom, minor ones only close in. An explicit level needs coordinates to draw the place. |
| `refs` | | refs | |
| `confidence`, `sources`, `notes` | | | An uncertain identification is `confidence = "low"` plus a note. |

```toml
[[places]]
id = "tahpanhes"
name = { en = "Tahpanhes", it = "Tahpanes" }
region = "egypt"
lat = 30.86
lon = 32.17
```

```toml
[[places]]
id = "nineveh"
name = { en = "Nineveh", it = "Ninive" }
region = "assyria"
lat = 36.36
lon = 43.15
when = { to = "632 BCE" }
ended = "fall-of-nineveh"
today = { name = { en = "Ruins near Mosul", it = "Rovine presso Mosul" }, state = "ruins" }
importance = "major"
```

For a place that came back (Jerusalem after 537 BCE), keep one `when` and describe the later
settlement in `notes`.

## Groups

`groups/*.toml`, entries `[[groups]]`. A group is a collective that lasts in time: a nation, a
kingdom, an empire, a tribe, a dynasty, a sect. People hold offices in it (a period's `of`),
belong to it (`groups`), events and fulfilments involve it (`groups`). Empires on the World lane
are groups with `scope = "world"`; their rulers are people whose reign is `of` the empire.

| Field | Req. | Type | Notes |
| --- | --- | --- | --- |
| `id` | yes | id | `"kingdom-of-judah"`, `"babylonian-empire"`, `"tribe-of-levi"`, `"pharisees"` |
| `name` | yes | text | |
| `short` | | text | A shorter display form of `name` for narrow views, such as a world power's band on the timeline: `{ en = "Medo-Persia", it = "Medo-Persia" }` for the Medo-Persian Empire. It abbreviates the name, so it needs no source of its own. In every language it must be shorter than the name. |
| `aliases` | | list | |
| `kind` | | `"nation"` (default) \| `"kingdom"` \| `"empire"` \| `"tribe"` \| `"dynasty"` \| `"sect"` \| `"congregation"` \| `"other"` | |
| `color` | | palette key | Used by its territories and world events. Left out, it takes its parent group's, else its land's. See [Colour](#colour). |
| `parent` | | group id | Tribe → nation, dynasty → empire. Cycles are errors. |
| `when` | | when | When it existed or, for a world power, dominated. Open ends are fine: `{ to = "539 BCE" }`. |
| `region`, `place` | | | Territory; `place` is the capital or seat. |
| `refs`, `tags` | | | |
| `scope`, `importance` | | | See [Scope and importance](#scope-and-importance-people-events-groups). |
| `confidence`, `sources`, `notes` | | | |

```toml
[[groups]]
id = "kingdom-of-judah"
name = { en = "Kingdom of Judah (two tribes)", it = "Regno di Giuda (due tribù)" }
kind = "kingdom"
when = "997-607 BCE"
region = "judah"
place = "jerusalem"
```

## Territories

`territories/*.toml`, entries `[[territories]]`. Write one territory per group and span.
For territories of the same group, the overlap check compares years as written, without the
uncertainty margin for `c.` dates. One span may end in the year the next begins. If both
territories cover only that same single year, they overlap and the validator reports an error.
An open end is unbounded.

| Field | Req. | Type | Notes |
| --- | --- | --- | --- |
| `id` | yes | id | Global, like the group's own id. |
| `group` | yes | group id | Whose land it was. The group supplies the name and colour. |
| `when` | yes | when | Give the span during which the group held this land. The checker also accepts an instant or a window. |
| `shape` \| `points` | exactly one | path or list of pairs | Use a shape file for a detailed border. For a rough outline, give at least three WGS 84 `[lon, lat]` points in order. The outline closes automatically. |
| `within` | | territory id(s) | The outer territories this one divides. The map shows a division when its outer territory is opened or zoomed into. One allotment can belong to successive outer territories. |
| `importance` | | `major` \| `normal` \| `minor` | How far out the shape is drawn. |
| `label` | | text | Map label when the group's name alone would be unclear. |
| `confidence`, `sources`, `notes` | | | A low or unverified border is drawn dashed. |

```toml
# territories/israel.toml
[[territories]]
id = "judah-divided-kingdom"
group = "kingdom-of-judah"
when = "997-607 BCE"
shape = "shapes/judah-997.geojson"
confidence = "low"
sources = "…"                              # the maps the shape was traced from

[[territories]]
id = "tribe-of-judah-allotment"
group = "tribe-of-judah"
when = "1467-607 BCE"
within = ["israel-judges", "israel-united-kingdom"]
points = [[34.6, 31.0], [35.5, 31.0], [35.5, 31.8], [34.7, 31.8]]
```

### Shape files

Save each border directly in `data/timeline/territories/shapes/`, with a kebab-case file name.
Write the path from the territory folder, as in `shape = "shapes/judah-997.geojson"`.
The file can hold a bare `Polygon` or `MultiPolygon` geometry, a `Feature` with that geometry,
or a `FeatureCollection` containing exactly one such feature. Each polygon starts with its outer
ring, followed by any holes. A ring needs at least three positions in WGS 84 longitude/latitude
order (longitude −180 to 180, latitude −90 to 90). Repeating the first position is optional.

**Why GeoJSON files.** A detailed border can have hundreds of points. Keeping them in a separate
file leaves the TOML readable and lets an editor trace and inspect the outline in geojson.io or
QGIS. The planned compile step will simplify and round the shapes for the browser.

**Copyright.** Where a border ran is a fact. A close copy of a published drawing is someone
else's work. Trace a rough outline using more than one map and name the sources.

## People

`people/*.toml`, entries `[[people]]`, each followed by its `[[people.periods]]`.

| Field | Req. | Type | Notes |
| --- | --- | --- | --- |
| `id` | yes | id | |
| `name` | yes | text | |
| `short` | | text | The name without a parenthesis that the context already gives, for a king in his kingdom's row on the Regions view: `{ en = "Uzziah", it = "Uzzia" }` for "Uzziah (king of Judah)". The full name stays in titles and everywhere else. It abbreviates the name, so it needs no source of its own. In every language it must be shorter than the name. |
| `aliases` | | list | Other names in either language: `["Abram", "Abramo"]`. |
| `sex` | | `male` \| `female` | Record when the text or an opened source gives it: “son” or “daughter”, a pronoun, or a title that tells (priest, prophetess). When neither does, or the name may stand for a family or a place, leave it out and say so in `notes`. |
| `roles` | | ordered list of roles | Use the vocabulary below. Put the main role first, e.g. `["king", "prophet"]`. A single string is shorthand for a one-item list. |
| `born`, `died` | | instant | Each independently uncertain: `born = "c. 1560 BCE"`, `died = "before 1078 BCE"`. |
| `region` | | region id(s) | Home lane when the people lane is collapsed. Default: region of the longest period. |
| `periods` | | list | Where the person was and what offices they held, see below. |
| `parents` | | person id or table, singly or in a list | A plain id is a blood parent. A table needs `person` and can give `kind` (`blood` by default, or `legal` for adoption, levirate or a legal heir), `label` (short text), `confidence`, `sources`, `notes`. Children are derived. |
| `ancestors` | | list of tables | Descent across skipped generations. Each needs a `person` and can give the same `kind`, `label` and metadata as a parent, plus `refs`. |
| `spouses` | | person ids | |
| `relations` | | list | Other ties: `[{ person = "jeremiah", kind = "servant" }]`. Read "*this person* is the `kind` of `person`". `kind`: `sibling` \| `relative` \| `companion` \| `disciple` \| `successor` \| `servant` \| `opponent`; optional `label` (text) says which relative or companion. |
| `groups` | | group ids | Belonging: tribe, nation, sect. Offices go in a period's `of`. |
| `refs` | | refs | Main passages. |
| `passages` | | list | Verses that mention the person or record their words. See [Passages](#passages). |
| `tags` | | list | Free, kebab-case: `patriarch`, `prophet`, `apostle`, `writer`… |
| `scope` | | | `scope = "world"` for rulers known only from secular history. |
| `confidence`, `sources`, `notes` | | | |

Parent and ancestor labels are currently parsed and validated only. The planned compile step
will include each label on the descent link in both directions for display, as specified in
the [compiled contract](compiled-contract.md#14-schema-additions-implemented).

| Person role | Meaning |
| --- | --- |
| `patriarch` | A founding father of a family or tribe. |
| `judge` | A leader who judged Israel in the time of the judges. |
| `king` | A king of Israel or Judah. |
| `queen` | A queen of Israel or Judah. |
| `prophet` | Someone who spoke on God's behalf. |
| `priest` | Someone who held a priestly office. |
| `apostle` | A commissioned messenger identified in the text as an apostle. |
| `disciple` | A follower or student of a teacher. |
| `ruler` | A ruler outside Israel and Judah, such as a pharaoh, emperor or governor. |

**Descent.** These excerpts show the family fields of two people. Jesus has a blood parent
and a legal parent. Zerubbabel's entry records descent from David across a gap in the recorded
generations.

```toml
[[people]]
id = "jesus"
parents = ["mary", { person = "joseph", kind = "legal" }]
```

```toml
[[people]]
id = "zerubbabel"
ancestors = [{ person = "david", kind = "blood", refs = "Matt 1:6-12" }]
```

**Periods** — people move (Abraham: Ur → Haran → Canaan → Egypt) and hold offices (Josiah: king
of Judah 659–629). One list covers both; periods may overlap (a reign inside a residence).

| Field | Req. | Notes |
| --- | --- | --- |
| `region`, `place` | one of them | Where. See [Where](#where-region-and-place). |
| `when` | yes | span, instant or window |
| `role` | | `lived` (default) \| `reigned` \| `judged` \| `prophesied` \| `served` \| `ministered` \| `governed` \| `led` \| `exiled` \| `imprisoned` \| `travelled`. `served` = any other office (priest, cupbearer, scribe): say which in `label`. `governed` = ruled under a higher power. `led` = led without a throne (Moses, Joshua). |
| `of` | | group id: whose office it is. `role = "reigned"` with `of = "kingdom-of-judah"` is what makes someone a king of Judah; the list of its kings is every such period, by date. |
| `label` | | `{ en = "King of Judah at Hebron", it = "…" }` |
| `confidence`, `sources`, `notes` | | |

```toml
[[people]]
id = "abraham"
name = { en = "Abraham", it = "Abraamo" }
aliases = ["Abram", "Abramo"]
born = "2018 BCE"
died = "1843 BCE"
spouses = ["sarah"]
region = "canaan"
refs = ["Gen 11:26-25:10"]

[[people.periods]]
place = "ur"
when = { from = "2018 BCE", to = "before 1943 BCE" }

[[people.periods]]
region = "canaan"
when = "1943-1843 BCE"

[[people]]
id = "josiah"
name = { en = "Josiah", it = "Giosia" }
sex = "male"
roles = ["king"]
parents = [{ person = "amon", label = { en = "son of Amon", it = "figlio di Amon" } }]

[[people.periods]]
place = "jerusalem"
when = "659-629 BCE"
role = "reigned"
of = "kingdom-of-judah"
```

`role = "travelled"` stays valid. Once the compile step derives periods from [journey legs](#journeys),
a journey will supply those periods without a second entry on the person.

A single short period also fits inline: `periods = [{ region = "judah", when = "647-580 BCE" }]`.

A person with no `born`, `died`, `periods` *and* no writings is listed as **unplaced** ("cannot be placed"):
not an error or a warning (`--strict` passes), because many genealogy people are known only through
family links; `check` prints each as `unplaced: …` and counts them in its summary. The genealogy
estimator (`scripts/timeline/estimate_genealogy.py`, see [estimates.md](estimates.md)) places those it can.
Writers with no other data (Joel, Agur) are placed through their writings. An office held
outside the dates of its group (`of`) is a warning.

### Passages

Use `[[people.passages]]` or `[[events.passages]]` for a few verses about an entry, and for a
person's own words. The excerpt shows how Abraham's main account, a later mention and words he
spoke fit in the same entry.

| Field | Req. | Notes |
| --- | --- | --- |
| `refs` | yes | One Bible reference or a list. Give at least one. |
| `mode` | | `narrates` (default) \| `recalls` \| `foretells` \| `speaks`. Only a person can have `speaks`. |
| `label` | | Short translated text shown next to the reference. |
| `confidence`, `sources`, `notes` | | Apply to this passage. |

```toml
[[people]]
id = "abraham"
refs = ["Gen 11:26-25:10"]

[[people.passages]]
refs = ["Heb 11:8-19", "Jas 2:21-23"]
mode = "recalls"

[[people.passages]]
refs = "Gen 18:23-32"
mode = "speaks"
label = { en = "Pleads for Sodom", it = "Intercede per Sodoma" }
```

## Lineages

`lineages/*.toml`, entries `[[lineages]]`. A lineage names a line of descent that the genealogy
view can highlight. `through` lists people from the ancestor down, only where the way forks.

| Field | Req. | Type | Notes |
| --- | --- | --- | --- |
| `id` | yes | id | Names this line across files. |
| `title` | yes | text | Translated name of the line. |
| `from`, `to` | yes | person ids | The ancestor and the descendant, respectively. |
| `through` | | person id(s) | Each consecutive pair in `from` → `through` → `to` must connect by one or more `parents` or `ancestors` links. |
| `refs` | | refs | Where the line is recorded. |
| `confidence`, `sources`, `notes` | | | |

```toml
# lineages/lineages.toml
[[lineages]]
id = "messiah-matthew"
title = { en = "Line of the Messiah (Matthew)", it = "Linea del Messia (Matteo)" }
from = "abraham"
to = "jesus"
through = ["solomon", "joseph"]        # only where the way forks
refs = ["Matt 1:1-17"]
```

## Events

`events/*.toml`, entries `[[events]]`. An event is anything a chapter can point at, from one day
(Pentecost 33) to an era (the seventy years).

| Field | Req. | Type | Notes |
| --- | --- | --- | --- |
| `id` | yes | id | |
| `title` | yes | text | Short factual title, not prose. |
| `kind` | | `"event"` (default) \| `"era"` | `era` = a named band of the axis ("Divided kingdom"); needs a period as `when`. Eras are navigation aids, kept in `events/00-eras.toml`. |
| `short` | | text | Only on an era or a text (`textKind`). A translated name for narrow views, shorter than the title, e.g. `{ en = "Patriarchs", it = "Patriarchi" }`. |
| `summary` | | text | What it is, in one or two sentences of your own, at most 240 characters in each language. Shown on the entry’s card. |
| `textKind` | | see [History of the texts](#history-of-the-texts) | Its place in the history of the Bible’s text and of the documents around it. Not on an era. |
| `finds` | | event ids | Only with `textKind = "find"`: the texts it brought back. |
| `when` | yes | when | Instant or span. |
| `region`, `place` | | | Warned when both are missing; `region = []` says "location not known". |
| `people` | | person ids | |
| `groups` | | group ids | Kingdoms, empires, nations involved. |
| `partOf` | | event id | A larger event or era this is a step of (a plague → the ten plagues). Lets the page fold details away; the child's dates must fall inside the parent's (warning). Cycles are errors. |
| `refs` | | refs | |
| `passages` | | list | Same [passage fields](#passages) as on people, with `narrates`, `recalls` or `foretells`. |
| `tags` | | list | `anchor` marks the fixed points of the chronology (1513, 607, 537, 29…). |
| `scope`, `importance` | | | `scope = "world"` = World lane. |
| `confidence`, `sources`, `notes` | | | |

```toml
[[events]]
id = "fall-of-jerusalem"
title = { en = "Babylon destroys Jerusalem and the temple", it = "Babilonia distrugge Gerusalemme e il tempio" }
place = "jerusalem"
people = ["zedekiah", "nebuchadnezzar", "jeremiah"]
groups = ["kingdom-of-judah", "babylonian-empire"]
refs = ["2 Ki 25:1-21", "Jer 39:1-10", "Jer 52:1-30"]
tags = ["anchor"]

[events.when]
year = "607 BCE"

[[events.when.alternatives]]
year = "587 BCE"
chronology = "secular"
notes = "Usual secular date (587 or 586 BCE)."
```

### World history

World history lives in `events/world/`, `groups/world-*.toml` and `places/world-*.toml` (and, when
needed, `people/world/`), in files that start with `[defaults]` and `scope = "world"`. A world event
is dated on the same chronology as everything else, so it lines up with the Bible lanes; the secular
date goes in `alternatives`. Entries that JW publications do not date at all take
`chronology = "secular"` on the date itself.

It covers the main events, states and dynasties of the whole world, from about 2200 BCE to our time.
Secular dates before that clash with the Flood (2370 BCE) and stay out. What the views do with it:

- **`importance`** decides where an entry shows. A `major` event is one that everyone knows. A `major`
  group is a world power, with a band on Main and on the map’s bar: the six powers from Egypt to Rome
  and no other. `minor` events appear in windows of 300 years or less.
- **A world event with `refs`** is one the Bible tells of. It comes before the others of its importance
  wherever room is short.
- **After 100 CE** Regions gives the years their full length and shows everything. Main and the spiral
  shorten them, so they leave world history out of the long break and show only `major` events from
  1870 on. The reader can open the break: on Main a period that ends after 100 CE gives those years
  their full length, with their `major` and `normal` events; on the spiral they are picked like an era
  and have their own lists.
- **States and dynasties** of every `kind` are bands in the lane of their land. One that began after
  100 CE and has no end reaches our days.
- **Places** in a world file are drawn on the map only from 50 years before to 50 years after the time
  the entries at that place tell of, unless the place has its own `when`. A place that no event or
  group names gives a warning.

### History of the texts

How the Bible reached us, and what else was written around it: copies, translations, printed texts,
ancient historians, inscriptions, and the day each was found again. These are events with a
`textKind`, in `events/texts/` or beside the world event they already were. Main and Regions show
them; on Main the years from 100 to 1870 CE are closed until the reader opens them, and the spiral
lists them with the years it skips.

| `textKind` | What it is | `when` |
| --- | --- | --- |
| `manuscript` | A copy of the Bible, or of part of it, that still exists | When it was copied |
| `version` | A translation | When it was made or came out |
| `edition` | Work on the text itself: a printed or critical text, chapters and verses, a concordance, an early list of the books | When it was done or came out |
| `writer` | An ancient author writes a work that speaks of the Bible’s lands, people or books | When it was written |
| `inscription` | Another document of the time: a stone, a tablet, a letter, a chronicle | When it was made |
| `find` | A text is found, bought, recognised, deciphered or first published | When that happened |

- The title is the thing’s name (“Codex Sinaiticus”); a find’s title is a short fact. Give `short`
  when the title is longer than the chart has room for, about 24 characters.
- Every one needs a `summary` (a warning without it): the reader who does not know the name learns
  from it what the thing is and where it is kept.
- `importance`: `major` only for the few that everyone has heard of, which come before the other texts
  where room is short; `minor` for what only a closer look needs, shown in windows of 300 years or
  less. In the lanes of Regions even a `major` text comes after what the Bible tells.
- A find names its texts in `finds`, each once. The page draws the line from when a text was written
  to when it was found, and links the two cards both ways. A find cannot come before the text was
  written. Leave `finds` out when no single text of the data came back with it, as with a whole
  store of fragments.
- `scope = "world"`, except for what the Bible itself tells.

```toml
[[events]]
id = "codex-sinaiticus-found"
title = { en = "…", it = "…" }
summary = { en = "…", it = "…" }
textKind = "find"
finds = ["codex-sinaiticus"]
when = { from = "1844 CE", to = "1859 CE" }
region = "sinai"
```

## Journeys

`journeys/*.toml`, entries `[[journeys]]`. Write one leg per stretch between stops, in travel order.

| Field | Req. | Type | Notes |
| --- | --- | --- | --- |
| `id` | yes | id | |
| `title` | yes | text | Translated name of the journey. |
| `people` | yes | person id(s) | At least one traveller. The journey is listed under the first. |
| `when` | yes | when | Date or period of the whole journey. |
| `legs` | yes | list | At least one `[[journeys.legs]]` block. |
| `refs` | | refs | Where the journey is recorded. |
| `color`, `importance` | | palette key, zoom level | See [Colour](#colour). Importance is `major`, `normal` or `minor`. |
| `confidence`, `sources`, `notes` | | | |

**Legs** (`[[journeys.legs]]`)

| Field | Req. | Notes |
| --- | --- | --- |
| `from`, `to` | yes | Two different place ids. Each leg starts where the previous one ended. |
| `by` | yes | `land` \| `sea` \| `river` \| `unknown`. |
| `when`, `days` | | Date of the leg, if known. Give `days` only when a source says so (a whole number, at least 1). |
| `people` | | Person ids when the company changes on the way. |
| `via` | | Place ids the text names as passed without stopping. |
| `route` | | A table with at least one intermediate WGS 84 `[lon, lat]` point in travel order. Leave the endpoints in `from` and `to`. The table takes its own `confidence`, `sources`, `notes`. |
| `refs`, `label` | | Verses for this stretch and an optional translated label. |
| `confidence`, `sources`, `notes` | | Apply to this leg. |

The second leg illustrates how to record a duration and a reconstructed route. The two days
and intermediate coordinates are examples. For real data, supply the source for the duration
and explain what the proposed route rests on.

```toml
# journeys/paul.toml
[[journeys]]
id = "paul-first-journey"
title = { en = "Paul's first missionary journey", it = "Primo viaggio missionario di Paolo" }
people = ["paul", "barnabas"]
when = "c. 47-48 CE"
refs = ["Acts 13:1-14:28"]
color = "c3"

[[journeys.legs]]
from = "antioch-syria"
to = "seleucia"
by = "land"
refs = "Acts 13:4"

[[journeys.legs]]
from = "seleucia"
to = "salamis"
by = "sea"
refs = "Acts 13:4-5"
days = 2
people = ["paul", "barnabas", "john-mark"]
notes = "…"
# the supposed way: free points between `from` and `to`, not an attested fact
route = { points = [[35.6, 35.7], [34.9, 35.5], [34.2, 35.3]], sources = "…" }
```

**A route is a reconstruction.** Stops and named places passed on the way come from the text.
A `route` records the supposed road or sea lane between the stops as free coordinates. The map
will mark that line as supposed. With both `route` and `via`, the line follows the route and the
named places remain marked. Without a route, straight segments connect `from`, any `via` places
in order, and `to`. The future compile step will compute distance from the coordinates along
that path.

## Prophecies

`prophecies/*.toml`, entries `[[prophecies]]`, each followed by its
`[[prophecies.fulfilments]]`. A prophecy is written **once** (its `refs`) and may be fulfilled
**several times**: on a small scale and then a large one, in Bible times and again in modern
times, or not yet. The Timeline draws one curve from the prophecy's chapter to each fulfilment.

| Field | Req. | Type | Notes |
| --- | --- | --- | --- |
| `id` | yes | id | `"seventy-years"`, `"tree-dream"` |
| `title` | yes | text | Short factual title. |
| `refs` | yes | refs | Where the prophecy is written. The **first** reference decides the chapter the curves start from. |
| `spoken` | | when | When it was uttered or seen, if known apart from the chapter (`"625 BCE"`, with a `label` such as "4th year of Jehoiakim"). Left out, the date of the chapter is used. |
| `by` | | person ids | Who uttered or recorded it. |
| `region`, `place` | | | Where it was given. |
| `importance`, `tags` | | | |
| `confidence`, `sources`, `notes` | | | Fulfilments inherit `confidence`/`sources` from the prophecy. |

**Fulfilments** — `[[prophecies.fulfilments]]`:

| Field | Req. | Notes |
| --- | --- | --- |
| `id` | yes | Global id like any other (`"tree-dream-gentile-times"`), so another fulfilment can `extends` it and a URL can pin it. |
| `kind` | | See the vocabulary below. Default `literal`. |
| `event` \| `when` \| `future = true` | exactly one | **When it happened.** `event`: an entry of `events/` (date, place and people come from it). `when`: its own date or period, on or beyond the main axis (`"1914 CE"`, `"607 BCE - 1914 CE"`). `future = true`: not yet fulfilled, no date. |
| `order` | | Whole number, only with `future = true`: the sequence of future fulfilments (1 happens before 2). Unordered ones come last. |
| `extends` | | Id of the **earlier** fulfilment this one repeats on a larger scale: the type of an antitype, the partial fulfilment of a major one. Chains are allowed (a → b → c); loops are errors. |
| `label` | | Text saying what was fulfilled, when the event's title does not (`"Head of gold: Babylon"`). |
| `people`, `groups`, `region`, `place` | | Who and where, beyond what the linked event already says. |
| `refs` | | Verses that record or explain the fulfilment (`"Matt 2:1-6"`). |
| `confidence`, `sources`, `notes` | | |

**Kinds** — five words, each with one meaning:

| `kind` | Meaning | Example |
| --- | --- | --- |
| `literal` (default) | The fulfilment the words plainly point to; or one part of a prophecy with several parts. | Cyrus takes Babylon (Isa 45:1). |
| `partial` | A first, smaller-scale fulfilment that does not exhaust the prophecy. | The tree dream on Nebuchadnezzar. |
| `major` | The larger fulfilment. `extends` names the partial one when there is one. | The seven times, 607 BCE – 1914 CE. |
| `type` | A person, event or arrangement that pictures something greater. The only kind that may be dated **before** the prophecy was given. | |
| `antitype` | The greater reality a type pictured. **Must** have `extends` = the type. | |

```toml
[[prophecies]]
id = "tree-dream"
title = { en = "The great tree cut down for seven times", it = "Il grande albero abbattuto per sette tempi" }
refs = ["Dan 4:10-17", "Dan 4:20-26"]
by = ["daniel"]
place = "babylon"
importance = "major"

[[prophecies.fulfilments]]
id = "tree-dream-nebuchadnezzar"
kind = "partial"
when = { between = ["624 BCE", "582 BCE"] }
people = ["nebuchadnezzar"]
refs = ["Dan 4:28-37"]

[[prophecies.fulfilments]]
id = "tree-dream-gentile-times"
kind = "major"
extends = "tree-dream-nebuchadnezzar"
when = "607 BCE - 1914 CE"
refs = ["Luke 21:24"]

[[prophecies]]
id = "image-of-world-powers"
title = { en = "The image of four metals", it = "La statua di quattro metalli" }
refs = ["Dan 2:31-45"]
spoken = { between = ["606 BCE", "605 BCE"], label = { en = "2nd year of Nebuchadnezzar", it = "2° anno di Nabucodonosor" } }

[[prophecies.fulfilments]]
id = "image-silver-medo-persia"
label = { en = "Breast and arms of silver: Medo-Persia", it = "Petto e braccia d’argento: Media-Persia" }
when = "539-331 BCE"
groups = ["medo-persian-empire"]

[[prophecies.fulfilments]]
id = "image-stone"
label = { en = "The stone crushes the image", it = "La pietra frantuma la statua" }
future = true
```

**Where a fulfilment lands.** By its date: on the main axis (to 100 CE), in the compressed
**modern** segment (1914, 1919…), or in the open **future** zone when `future = true`. See
[the extended axis](#the-extended-axis-modern-era-and-future).

**Checks.** `refs` required; exactly one of `event` / `when` / `future = true`; `order` only with
`future = true`; every id resolves (`event`, `people`, `groups`, places, `extends` → a
fulfilment); `extends` chains have no loop; an antitype names its type; a dated fulfilment cannot
`extends` a future one, nor end before the one it extends begins; and a dated fulfilment cannot
end before the prophecy was given unless it is a `type`. "Given" is `spoken`, or else the date of
the first reference's chapter **when that chapter is dated by an override**: the year a book was
completed proves nothing about when its words were spoken.

**Prophecy or `refersTo`?** A chapter's [`refersTo`](#semantics) with `mode = "foretells"` is the
light form: "this chapter looks ahead to that event". Write a prophecy when there is more than
one fulfilment, a fulfilment in modern times or still future, a type and its antitype, or when
the verses matter more than the chapter. Both may exist for the same passage: the compile step
tags the `refersTo` item with the prophecy's id so the page draws one curve, not two.

## Writings

`writings/NN-slug.toml`, one per book. The keys at the top of the file are the **book
defaults**; `[[overrides]]` refine chapters, chapter ranges, or (with `verses`) a section of one
chapter.

| Field | Book | Override | Type | Notes |
| --- | --- | --- | --- | --- |
| `book` | req. | | 1-66 | |
| `chapters` | | req. | selector | `90`, `"1-41"`, `[3, 51, "120-134"]` (a number, a `"range"`, or a list of both) |
| `verses` | | ✓ | `"1-18"`, `20` | Makes the override a [section](#sections-below-chapter-level) of the one chapter it selects. |
| `writers` | ✓ | ✓ | list | Person ids, or `{ person = "asaph", confidence = "medium", sources = "…" }`. `[]` = unnamed writer. |
| `writersLabel` | ✓ | ✓ | text | Display text when ids are not enough: "David and others", "The sons of Korah". |
| `place` | ✓ | ✓ | where | A region or place id (`"sinai"`, `"rome"`), or `{ region = ["judah", "egypt"], place = "tahpanhes", name = { en = "Judah; Egypt", it = "…" }, confidence = "low" }`. `name` is only for wording an id cannot give ("Ephesus, or near"). |
| `written` | ✓ | ✓ | when | See semantics below. |
| `composed` | ✓ | | span or window | The period over which the book's parts originated. |
| `refersTo` | ✓ | ✓ | list | What the text is about. See below. |
| `confidence`, `sources`, `notes` | ✓ | ✓ | | |
| `review` | ✓ | ✓ | `"pending"` \| `"checked"` | Falls back to the file's `[defaults]`. |
| `reviewedBy` | ✓ | ✓ | text | Name of the reviewer who checked the entry. Falls back to the file's `[defaults]`. |
| `contributedBy` | ✓ | ✓ | list of contributor ids | Ids (`c_` + 10 characters from a-z and 0-9) of the people whose submission produced the entry. Never empty, never in `[defaults]`; no names are stored. |
| `[defaults]` | ✓ | | | File-wide fallback for overrides. |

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
  | event | `"fall-of-jerusalem"` or `{ event = "fall-of-jerusalem", … }` | Date and place come from the event. |
  | person | `{ person = "abraham" }` or `{ person = "david", when = "1077-1070 BCE" }` | The person's life, or the part of it given by `when`. |
  | period | `{ when = "647-580 BCE", region = "judah", label = { … } }` | A plain date or span, with optional `region`/`place`. |
  | future | `{ future = true, label = { … } }` | Something not yet fulfilled: no date on the axis. |

  Prefer an event or a person when one exists: a link carries the place, the people and every
  other chapter pointing at the same thing. Use a bare `when` for "the time covered". A date
  beyond the axis is still a date (`when = "1914 CE"`). A passage with several fulfilments
  belongs in [`prophecies/`](#prophecies).

  Every item may add `label`, `confidence`, `sources`, `notes`, and:

  - `refs` — the verses of this book that make the reference, when it is only part of the
    chapter (`refs = "Ps 78:12-53"`);
  - `mode` — `narrates` (tells the story of it) \| `recalls` (looks back on it) \| `foretells`
    (announces it beforehand). Omitted = unknown; the page can still tell forward from backward
    by comparing dates, but only `mode` tells a prophecy uttered before the event from a record
    written after it when the chapter has no date of its own.

  Three states of the list itself, deliberately distinct:
  - **absent** — not researched yet (renders as "unknown", e.g. hollow);
  - **`refersTo = []`** — refers to no other time: *the writing itself is the event* (David's
    prayer in Ps 86), anchored at `written` and `place`;
  - **a list** — the curves to draw.

  Short lists go on one line (`refersTo = ["babylonian-exile"]`), or one item per line inside
  the brackets. An item too long for a line becomes a `[[overrides.refersTo]]` block (at book
  level: `[[refersTo]]`).

  At book level, `refersTo` is the table's "time covered" column.

**Whole chapter → `refersTo` in the writing. Some verses → `passages` on the person or event.**
Use the writing when the chapter as a whole is about the entry and should draw a curve.
Use a [passage](#passages) for a passing mention or the person's own words. The checker compares
overlapping verses for the same target and mode after the chapter and section overrides apply.
For this comparison an omitted mode counts as `narrates`, a whole chapter covers all its verses,
and `speaks` is skipped.

### Resolving a chapter (cascade)

For chapter *c* of a book: start from the book defaults, then apply **every** chapter override
(no `verses`) whose `chapters` contains *c*, **in file order**, field by field (a field set later
wins; a field not set leaves the earlier value). Write general ranges first and exceptions after:

```toml
[[overrides]]                                   # superscription "of David"
chapters = ["3-9", "11-32", "34-41", "51-65"]
writers = ["david"]
confidence = "high"

[overrides.written]
between = ["1107 BCE", "1037 BCE"]
label = { en = "During David’s lifetime", it = "Durante la vita di Davide" }
confidence = "low"

[[overrides]]                                   # refines only what it sets
chapters = 3
refersTo = []

[overrides.written]
between = ["1070 BCE", "1037 BCE"]
label = { en = "While fleeing from Absalom", it = "Mentre fuggiva da Absalom" }
```

Chapter 3 ends with `writers = ["david"]` (from the first override), its own `written` and
`refersTo = []`. Chapter 10 (no superscription) keeps the book defaults.

**The chapter's date** is then the first of: an override's `written` (origin `chapter`); a
window over the book's `composed` (origin `composed`: "some time in 1513–460 BCE"); the book's
`written` (origin `book`: "by the time the book was completed"). The compiled data carries the
origin so the page can draw the three differently.

### Sections: below chapter level

An override with `verses` describes **part of one chapter** (John 1:1-18, Ps 72:20, the last
verses of Deuteronomy 34):

```toml
[[overrides]]
chapters = 1
verses = "1-18"
refersTo = [{ when = { to = "4026 BCE" }, mode = "recalls", label = { en = "“In the beginning”", it = "“In principio”" } }]
```

A section does not take part in the cascade: the chapter keeps one resolved value (one mark on
the Writing lane), and the section is attached to it with only the fields it changes, the rest
inherited from the resolved chapter. `chapters` must select exactly one chapter; sections of a
chapter must not overlap. Use a section when writer, date or place differ; when only *what a few
verses refer to* differs, `refs` on a `refersTo` item is lighter.

---

## Research articles

Each article lives in `data/research/<id>/`. Give the folder a kebab-case id and put
`meta.toml` and at least one of `it.md`, `en.md`, or `pt.md` inside. An Italian body can
stand alone. The accepted Markdown is defined in [compiled-contract §7](compiled-contract.md#7-research-articles).

| Metadata field | Required | Value |
| --- | --- | --- |
| `id` | Yes | The folder name, unique among articles. |
| `title` | Yes | Display title with nonblank English text. |
| `summary` | Yes | Short description with nonblank English text. |
| `about` | Yes | List of distinct entry or chapter ids. A former id resolves to the current id and raises a warning. An empty list also raises a warning. |
| `updated` | Yes | Quoted Gregorian date in `YYYY-MM-DD` form. |
| `refs` | | Bible references. |
| `sources` | | Citations, optionally with an HTTPS link. |
| `review` | | `pending` (default) or `checked`. |
| `reviewedBy` | | Nonblank reviewer name for a checked article. |
| `contributedBy` | | Contributor ids, as on any entry. |
| `notes` | | Private editorial notes. |

English shorthand is accepted for the title and summary. Italian and Portuguese translations
are optional. The usual review warnings apply to the article's own fields.

## Checklists

Each UTF-8 CSV file in `data/checklists/` is one research list. Its filename supplies the list
name, for example `people.csv` for `people`. Use a kebab-case name and this header in this order.

```csv
id,name_en,name_it,name_pt,kind,first_ref,other_refs,what,needs_check,entry
```

| Column | What to write |
| --- | --- |
| `id` | An English kebab-case id, unique within this list. |
| `name_en` | The required English name. |
| `name_it`, `name_pt` | Optional Italian and Portuguese names. |
| `kind` | An optional free-text category, such as `city`. |
| `first_ref` | One Bible reference, or an empty cell. |
| `other_refs` | Additional Bible references separated by semicolons. Spaces around each reference and empty pieces are ignored. |
| `what` | An optional free-text description. |
| `needs_check` | Write `yes` to flag the item, or leave the cell empty. |
| `entry` | An entry id, a chapter id such as `jeremiah-25`, or `article:<id>` for a research article. Leave it empty to look up the item's own id. |

Use ten comma-separated cells per row. Enclose a cell containing a comma, a line break or a
double quote in double quotes, and write a literal double quote as `""` inside it. Blank
records are skipped. The validator checks filenames, headers, quoting, cell counts, ids,
English names, Bible references, flags and explicit entry links. A former entry id resolves
to the current id and raises a warning when used in the `entry` cell.

The compiler derives status from the full (`all`) dataset. An item without a matching entry
is `todo`. A linked item takes the effective `pending` or `checked` review of its entry,
chapter or article. A checked item includes the reviewer when recorded. The compiler preserves
CSV order and appends generated rows, sorted by ID, for entries and articles not linked from a
CSV. The [Research admin](research-checklist.md) reads `checklists.json`, including row totals
and counts of distinct linked entries per list and across all lists.

## 5. Validation

```sh
cargo --offline timeline-check            # check the source data
cargo --offline timeline-check --strict   # warnings fail too
cargo run -q -p bibliamap-timeline --offline -- compile
cargo test -p bibliamap-timeline --offline
```

`check` reports the data problems that stop `compile`. Run it with `--strict` to catch warnings
such as a missing writing date. CI checks that the committed data validates without errors or
warnings and that every generated timeline file matches a fresh compile. Diagnostics show `file:line`
when a line is available, otherwise just the path. For an entry check, the line identifies the
entry's `id`, a writing's `book`, or an override's `chapters`. The field that needs fixing may
be elsewhere in that record. TOML parse errors use the location from the parser. A malformed
shape is reported against the GeoJSON file itself, even when no territory uses it.

```text
error: events/03-exile-and-return.toml:20: unknown region `babylon`
error: events/03-exile-and-return.toml:20: `babylon` is a place, not a region
error: people/04-divided-kingdom.toml:137: bad Bible reference: Jeremiah has chapters 1-52, not 53
error: people/04-divided-kingdom.toml:140: person `zechariah` was renamed: use `zechariah-the-prophet`
error: writings/24-jeremiah.toml:11: unknown field `writen`, expected one of defaults, book, …
error: prophecies/prophecies.toml:31: fulfilment `x` ends (700 BCE) before the prophecy was given (625 BCE); only `kind = "type"` may come first
error: peoples: does not belong here: timeline data is `.toml` files under regions/, places/, …
```

| Errors | Warnings |
| --- | --- |
| TOML syntax, unknown or missing fields, wrong types or enum values, text with missing or blank English | Text with English but missing or blank Italian |
| `` `reviewedBy` must not be blank `` | `` `checked` needs `reviewedBy`: say who checked it `` |
| `` `contributedBy` must not be empty ``; ``contributor id `X` must be `c_` and 10 characters from a-z and 0-9``; ``contributor id `X` is listed twice`` | |
| ``article id `X` is reserved for the research pages; choose another`` (`submit`, `status`, `privacy`) | |
| `` a source needs `cite` `` | `` `reviewedBy` without `review = "checked"` `` |
| ``source link must be an `https://` address`` | `{field} has no Portuguese text` when `pt` is supplied empty or blank |
| A file or folder that does not belong under `data/timeline/` | Event without region or place |
| Id or tag not kebab-case; duplicate id (across all kinds, former ids included) | (Person that cannot be placed in time: listed as unplaced, not a warning) |
| Research folder with an invalid name, a missing metadata file or body, or unexpected contents | Empty article `about` list |
| Article id differs from folder name or repeats, invalid `updated`, unknown or repeated `about` id, missing English title or summary | Former id in `about` (the warning gives its replacement) |
| An entry id or former id matches a chapter id | |
| Unknown, wrong-kind or renamed id (including descent and lineage people, journey or leg travellers, leg endpoints and `via` places, the event in `ended`, the territory's `group` or its `within` territories) | Period before birth / after death |
| Cycle in `parent` (regions, groups), `partOf` (events) or `extends` (fulfilments) | `confidence = "high"` without any source |
| Book outside 1-66; book described twice; chapter out of range | Place outside the regions given next to it |
| Bad Bible reference (book, chapter, reversed range, cross-book) | Office (`of`) outside the group's dates |
| Date errors (§3), alternatives without provenance | Event outside the dates of its `partOf` |
| `refersTo` without a target or with two; `refs` of another book | Year before 4026 BCE or after 2100 CE |
| `era` with a single year; `composed` with a single year | `composed` ending after `written` |
| `verses` on several chapters, malformed, or overlapping another section | A named writer dead (or not yet born) when the chapter originated |
| `[defaults].scope` in region, lineage, journey, territory, writing or prophecy files. The error reads `` `scope` under `[defaults]` only applies to people, events, groups and places ``. | Writing filename missing the `NN-` prefix for its `book`; book without `written`; override that changes nothing; books with no file |
| Prophecy without `refs`; fulfilment without exactly one of `event` / `when` / `future = true`; `order` without `future`; antitype without `extends`; fulfilment before the prophecy (unless a `type`) or before the one it extends | |
| A person listed as their own parent or ancestor, or a cycle over any mix of `parents` and `ancestors` (reported on each person in the cycle) | An ancestor already reached through a chain of `parents` |
| | `` role `{role}` is listed twice `` |
| Lineage with no way over `parents` and `ancestors` between consecutive people in `from` → `through` → `to` | |
| A `passages` item without refs, or `mode = "speaks"` on an event | Overlapping verses in `passages` and an effective `refersTo` for the same entry and mode (including whole chapters, excluding `speaks`) |
| | A place of a world file that no event or group names |
| `today` with neither `name` nor `state` | Place with explicit `importance` and missing coordinates |
| Unknown `color` on a region, group or journey (anything outside `c1`…`c12`), or `short` on an event other than an era | |
| A region's, group's or person's `short` that is not shorter than its `name` in some language (each compared as the reader sees it, falling back to English) | |
| Journey without a person or without a leg | A leg starts somewhere other than the previous leg's end |
| A leg goes from a place to itself, or `days` is less than 1 | A leg endpoint or `via` place has no coordinates |
| A `route` without at least one intermediate point | A leg starts before or ends after its journey, where those bounds are known |
| Missing member of a coordinate pair, longitude outside −180…180, or latitude outside −90…90 | |
| A territory with neither or both of `shape` and `points`, or fewer than three inline pairs | A territory starts before or ends after its group's dates, where those bounds are known |
| Overlapping [territories](#territories) of one group, including two entries for the same single year | |
| A territory directly or indirectly `within` itself | |
| A `shape` path other than `shapes/<kebab-case-name>.geojson`, or a referenced file missing there | |
| Invalid GeoJSON file: malformed JSON, missing geometry type, or a geometry other than `Polygon` or `MultiPolygon` | |
| A `FeatureCollection` without a features array containing exactly one `Feature` | |
| Coordinates, polygons or rings with the wrong array structure, a `MultiPolygon` with no polygons, or a polygon with no rings | |
| A ring with fewer than three positions, or a position without numeric longitude and latitude in range | |

The Rust types define the schema and reject unknown fields. Semantic checks live in
`validate.rs` and `validate/*.rs`, shape parsing in `geo.rs`, date grammar in `date.rs`
and reference grammar in `bible_ref.rs`. See [`raw.rs`](../../crates/bibliamap-timeline/src/raw.rs).

Not checked on purpose: people listed in an event being alive at its date (visions,
resurrections and posthumous mentions are legitimate), and overlapping reigns (co-regencies are).

## 6. Workflow: adding data

The usual path is pasting research notes to an agent, which follows
[`timeline-ingest`](../../.claude/skills/timeline-ingest/SKILL.md): it reads this page, finds the
entries the notes touch, writes TOML, records disagreements as alternatives, runs the validator
and reports what it added, changed and could not place. By hand the steps are the same:

1. **Pick the file.** A person → the era file in `people/`; an event → `events/`; a city →
   `places/`; a kingdom or empire → `groups/`; a prophecy with its fulfilments → `prophecies/`;
   a named line of descent → `lineages/`; a journey with its legs → `journeys/`; land held by a
   group in one period → `territories/` (detailed outlines in `territories/shapes/`);
   a chapter fact → the book's `writings/NN-slug.toml`, as a new `[[overrides]]` block
   (exceptions go *below* the ranges they refine).
2. **Write what you know, mark what you don't.** Unknown start? `{ to = "…" }`. Only bounds?
   `{ between = ["…", "…"] }`. Guessing? `confidence = "low"` and a `notes` line. Typed from
   memory? `unverified`. Missing data is better than invented data: leave `refersTo` absent
   until studied.
3. **Cite.** Add `sources` as you go (`"it-2 p. 1234"`, `"Jer 36:1"`). When you verify an entry,
   raise its confidence — `high` requires a source.
4. **Never overwrite a date you disagree with.** Add the new one under `alternatives`, with its
   source; decide later which one is preferred.
5. **Check and compile.** Run `cargo --offline timeline-check --strict`, fix what it reports,
   then run `cargo run -q -p bibliamap-timeline --offline -- compile`. Commit the data together
   with `frontend/public/generated/timeline/`. Keep each commit to one topic.
6. **New region/place/group/person/event first, links second.** A dangling id is an error, so add
   the target before the link (or in the same commit).

Good next steps for the seed: the remaining dated chapters of Ezekiel, Daniel, Haggai and
Zechariah; kings of Judah and Israel (reigns `of` their kingdom); the world powers and their
rulers (`groups/`, `events/world/`); Acts chapter ranges by missionary tour; Psalms
superscriptions that name an occasion (Ps 34, 52, 54, 56, 57, 59, 60, 63, 142); the prophecies of
Daniel 7-12 and Matthew 24 with their fulfilments.

## 7. Compiled form for the frontend

The compiled output is specified in [`compiled-contract.md`](compiled-contract.md): files under
`frontend/public/generated/timeline/` with a manifest, every JSON shape, date and id rules, what
is derived, and what each view loads. The TypeScript types are in
[`frontend/src/timeline/contract.ts`](../../frontend/src/timeline/contract.ts). The frontend never
re-implements date parsing, the cascade or the fallback rules. [`demo-data.json`](demo-data.json)
is still in the earlier version-2 shape (one file); the contract lists the differences.

The compiler writes a manifest, two sets of timeline files, and a shared `checklists.json`.
`all/` includes every entry. `checked/` includes reviewed entries and keeps every region, book
and chapter so readers can navigate the same structure. In the [Research admin workflow](research-checklist.md),
the owner downloads saved ticks and applies them with
`cargo run -q -p bibliamap-timeline --offline -- mark-checked <review-marks.json>`, then runs
`check --strict` and `compile`, commits the updates, and deploys. Agents do not apply marks.

### The extended axis: modern era and future

The main-axis limit is a drawing rule. World entries may be dated after 100 CE.
Fulfilments also extend beyond the main axis: some are dated in modern times
(1914 CE, 1919 CE) and some are still future. The axis therefore has four **zones**, left to
right, and only the first is to scale with the rest of the page:

```jsonc
"zones": [
  { "id": "main",   "from": -4025, "to": 100,  "scale": "linear" },   // the Timeline proper
  { "id": "gap",    "from": 100,   "to": 1870, "scale": "break" },    // collapsed: a fixed-width "⋯ 1,770 years ⋯" notch
  { "id": "modern", "from": 1870,  "to": 2050, "scale": "linear" },   // its own, much denser scale (≈ one screen column)
  { "id": "future", "from": null,  "to": null, "scale": "ordinal" }   // no years: slots in `order`
]
```

| Zone | What lands there | How it is drawn |
| --- | --- | --- |
| `main` | Everything up to 100 CE. | Linear, zoomable: the axis described in the design brief. |
| `gap` | The [history of the texts](#history-of-the-texts) and [of the world](#world-history) from 100 to 1870 CE. A fulfilment dated here (rare: 455 CE, 1799 CE) is pinned to the notch with its year written out. | A fixed-width break until the reader opens it, on Main (a period that ends after 100 CE) or in Regions. Then the axis is one linear scale from the first year of the period to 2050. |
| `modern` | Fulfilments dated 1870–2050 CE, and the `major` events of world history. | A short linear segment with its own ticks (decades). Fixed width; years are legible, distances are **not** comparable with the main axis. |
| `future` | `future = true`. | An open-ended area after "today", no ticks. Fulfilments take evenly spaced slots by `order`, unordered ones after them. |

Rules the compile step applies, so that every renderer agrees:

- A fulfilment's `zone` is the zone of its start (of its end when the start is open); `zoneEnd`
  is set only when a period ends in another zone (607 BCE – 1914 CE: `zone: "main"`,
  `zoneEnd: "modern"`; its bar runs through the gap).
- A curve leaves the prophecy's chapter on the Writing lane and lands on the fulfilment's start;
  for a period that crosses zones it lands on the **end** (the year the prophecy points to).
- `today` is not stored: the boundary between `modern` and `future` is drawn at the current year
  by the page.
- The zone bounds are constants of the compile step; data outside them is still valid data (the
  validator only warns after 2100 CE).

## 8. Decisions and open questions

Settled (each was an open question of an earlier draft):

1. **Below chapter level → `verses` sections and `refs` on refersTo.** The chapter stays the unit
   of the Writing lane (one mark, one resolved value); sections attach the exceptions.
2. **Undated chapters of compilations → book-level `composed`.** They are drawn "somewhere in the
   window", not at the completion year, and the compiled `writtenFrom` says which case applies.
3. **Default confidence stays `unverified`.** Nothing looks checked by omission; files set
   `[defaults]`; `high` requires a source.
4. **Secular dating → `alternatives` + `chronology`, and a World lane.** One chronology (JW) is
   drawn so every lane lines up; the secular date is one click away, never a second axis.
   World history is `scope = "world"` on events, people, groups and the places of a world file.
5. **People grouping → both, from the same data.** `periods` are the truth (a bar per region the
   person lived in, hopping lanes); `region` is only the home lane for the collapsed view and for
   sorting. No schema change.
6. **Descent.** Direct parents carry the kind of descent, `ancestors` bridge skipped generations,
   and named lineages select a path through them. `spouses` and `relations` record other ties.
7. **Source format → TOML.** No significant indentation; see [Why TOML](#why-toml).
8. **Prophecies → first-class entries with several fulfilments,** chained by `extends`, and an
   axis that extends into a modern segment and a future zone. Dates beyond the main axis are
   drawn there, not hidden.
9. **Editor support → not now.** A generated JSON Schema cannot express the string shorthands, and
   the validator already reports line numbers; revisit only if hand editing becomes the main path.
   (Any TOML plugin gives syntax highlighting; `taplo` can format, but leave alignment to taste.)
10. **Timeline additions (2026-12-04).** Descent kinds, lineages, passages, journeys and territories
    are decided. See [Timeline data model additions](data-model-additions.md).

Still open, for the owner:

1. **Seed verification.** People, events, groups, world entries and prophecies were typed from
   general knowledge of JW chronology (`medium`/`low`/`unverified`, no page citations). Only the
   book-level writing data and the psalm superscriptions were read from the nwtsty `.jwpub`.
   Check the rest against *Insight* and raise confidence entry by entry.
2. **Italian spellings.** Names follow TNM as remembered; worth a pass against the Italian
   publications (Ioiachim/Ioiachin, Asaf, Eman, Etan).
3. **Days and months.** Dates stop at the year; "Nisan 14" is a label and order within a year is
   file order. If the page should ever zoom into 33 CE day by day, add a structured
   `{ month = "nisan", day = 14 }` to the date table then (the Hebrew year straddles two Julian
   years, so it needs its own ordering rule).
4. **Which fulfilments to record, and their kind.** Which prophecies have a modern or future
   fulfilment, and whether one is a `type`/`antitype` or `partial`/`major` pair, is doctrine, not
   data design: the seed holds five well-known examples as `unverified`/`medium`. The current
   understanding in the publications decides; an older explanation can be kept as a fulfilment
   with `confidence = "low"` and a note, or left out.
5. **Zone bounds.** `modern` = 1870–2050 CE is a first guess that fits 1914 and 1919 with room on
   both sides; change the constants once real entries exist.
6. **Era bands.** `events/00-eras.toml` is an editorial first cut (nine bands bounded by anchor
   dates); rename, merge or split freely — nothing depends on their ids except pinned URLs.
7. **A sources registry.** Citations are free text in a fixed spelling. If filtering by
   publication becomes useful, add `sources/publications.toml` (symbol → title, language) and have
   the validator check the symbol; not needed until then.
