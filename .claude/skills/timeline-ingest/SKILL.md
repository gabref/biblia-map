---
name: timeline-ingest
description: Use when the user pastes Bible-timeline research notes to add to BibliaMap's data — dates of people, kings and reigns, events, when a Bible book or chapter was written or what period it refers to, prophecies and their fulfilments (also modern or future ones), places, empires, secular history, lines of descent, journeys and territories — in Italian or English, often with citations like "it-1 p. 460", "Ger 25:1", "w15 1/1". Turns the notes into validated TOML entries under data/timeline/ without overwriting existing research.
---

# Timeline ingest: research notes → `data/timeline/` TOML

Read the [chronology guide](../../../docs/timeline/chronology-guide.md) for the order of work.

The owner studies for months and pastes findings in free form. Your job is to file each finding
in the right TOML entry, exactly as far as the notes support it, and to report what you did. You
are a careful clerk, not a researcher: **never add a date, place or name the notes do not give**,
never "fix" data from your own memory, and never overwrite what is already there.

**Source of truth for the schema: `docs/timeline/data-model.md`.** Read it before the first edit
of a session (it is short). This skill is the procedure; that page is the reference. If they
disagree, the validator and that page win.

Follow the [research rules](../../../docs/timeline/research-rules.md) for evidence, confidence
and human review. Keep new entries pending. An agent never writes `review = "checked"` or
signs `reviewedBy`. Only the owner ticks entries in the Research admin. Only `mark-checked`,
run on the owner's export, writes `review = "checked"` or `reviewedBy`.
Before adding an entry, inspect the file's `[defaults]`. For a new fulfilment, also inspect
the parent prophecy, whose review fields take precedence over the file defaults. If the new
entry would inherit `checked`, leave it unwritten and report the conflict to the owner.
When the notes carry `Credit: contributedBy = ["c_…"]`, add that line to every entry built from
the submission. Never write a name.

## Procedure

1. **Read the notes twice and split them into assertions.** One assertion = one fact with its
   citation: "Josiah began to reign in 659 BCE (it-2 p. 118)". Keep a list; every assertion must
   end up either in a file or in the "not filed" part of your report.
2. **Look up what exists.** For every person, place, group, territory, lineage, journey, event, prophecy, book or chapter
   mentioned: `grep -rn "<name or id>" data/timeline/` (try the English *and* Italian name, and
   aliases). Most notes extend an existing entry. Creating a duplicate (`josiah-king`, when
   `josiah` exists) is the worst mistake you can make here.
3. **Decide the file** (table below) and the id (rules below).
4. **Write the TOML**: add targets first (place, group, person, event), links second (periods,
   `refersTo`, `people`, fulfilments). Keep the file's order and style; do not reformat or
   reorder entries you are not changing; keep existing comments.
   When adding a person, write `sex` when the text shows it (when it does not, say so in
   `notes`) and `roles` when a role in the
   [People vocabulary](../../../docs/timeline/data-model.md#people) applies. Put the main role
   first. Use only roles from that list.
5. **Handle conflicts** by the rules below — never by replacing.
6. **Validate and compile.** Run `cargo --offline timeline-check --strict` until errors and warnings
   are both zero. Run `cargo run -q -p bibliamap-timeline --offline -- compile` and include
   `frontend/public/generated/timeline/` with the source changes. The owner handles review marks.
   An agent never runs `mark-checked` and never writes `review = "checked"`.
7. **Report** in the format at the end. Commit only if the owner asks.

## Which file

| The note is about | File | Entry |
| --- | --- | --- |
| A person: birth, death, where they lived, a reign or office, family | `data/timeline/people/NN-<era>.toml` (the era the person belongs to; secular rulers: `people/world/`) | a `[[people]]` block, periods as `[[people.periods]]` |
| Something that happened, or a named stretch of time | `data/timeline/events/NN-<era>.toml` | a `[[events]]` block |
| Secular history: an empire's rise or fall, a battle the Bible does not narrate | `data/timeline/events/world/*.toml` (the file's `[defaults]` has `scope = "world"`) | a `[[events]]` block |
| A kingdom, empire, nation, tribe, dynasty, sect — and when it existed | `data/timeline/groups/groups.toml` | a `[[groups]]` block |
| A named line of descent | `data/timeline/lineages/lineages.toml` | a `[[lineages]]` block |
| A journey from stop to stop | `data/timeline/journeys/<person-or-theme>.toml` | a `[[journeys]]` block with ordered `[[journeys.legs]]` |
| The land a group held during one period | `data/timeline/territories/<power>.toml` | a `[[territories]]` block |
| A detailed border | `data/timeline/territories/shapes/<name>.geojson` | a polygon shape linked by the territory's `shape` |
| A city, mountain, river, building | `data/timeline/places/places.toml` | a `[[places]]` block |
| A land used as a lane | `data/timeline/regions/regions.toml` — **ask the owner first**; regions are the page's lanes and rarely change | a `[[regions]]` block |
| A **prophecy** and how/when it was fulfilled — more than once, in modern times, or not yet | `data/timeline/prophecies/*.toml` | a `[[prophecies]]` block, one `[[prophecies.fulfilments]]` per fulfilment |
| When/where a **book** was written, by whom, what time it covers | `data/timeline/writings/NN-<book>.toml` | the keys at the top of the file |
| When/where a **chapter** (or range) originated, its writer, what it refers to | same file | an `[[overrides]]` block with `chapters` |
| The same for **some verses** of one chapter | same file | an override with `chapters = N` and `verses = "A-B"` |

Never write under `docs/timeline/` (`demo-data.json` there is fake data for designers: do not read
facts from it, do not copy it), and never create other files or folders under `data/timeline/`:
keep entries in the TOML folders above and GeoJSON borders directly in `territories/shapes/`.

## TOML: the rules that matter here

The files have **no indentation**; structure comes from headers. Copy the shape of a neighbouring
entry and keep to these rules (the full list is in `data-model.md` §1):

- **All text is in double quotes**, dates and ids included: `when = "607 BCE"`,
  `region = "judah"`, `refs = ["Jer 25:1", "2 Ki 25:8"]`. Only numbers and `true` are bare:
  `book = 24`, `chapters = 25`, `future = true`. A range of chapters is text: `chapters = "8-11"`,
  `chapters = [3, "51-65"]`.
- **A new entry is a new `[[people]]` / `[[events]]` / `[[overrides]]` … block.** Appending a
  block at the end of the file is always safe.
- **Inside an entry: plain keys first, sub-tables last.** After a header such as
  `[[people.periods]]`, `[events.when]` or `[overrides.written]`, every `key = value` belongs to
  that sub-table until the next header. When you add `sources`, `notes`, `refs`, `confidence` or
  `tags` to an **existing** entry, insert the line *above* its first sub-table header — below it,
  the line would silently describe the period or the date instead.
- **A key appears once.** To add a citation, edit the existing `sources = […]` line; a second
  `sources` line is a syntax error.
- **Inline tables `{ … }` stay on one line.** Too long, or it needs a list of records inside
  (`alternatives`)? Use the sub-table form: `[events.when]` then `[[events.when.alternatives]]`.
- Quotes inside text: use typographic ones (`“ ” ’`) as the files do, or escape (`\"`).

## Ids

- kebab-case, ASCII, English, unique across **all** kinds: `josiah`, `jerusalem`,
  `kingdom-of-judah`, `fall-of-samaria`, `seventy-years`.
- People: the NWT English name. Homonyms get a suffix on the newcomer:
  `manasseh-king-of-judah`, `zechariah-son-of-jehoiada`, `james-brother-of-jesus`. The existing id
  keeps its plain form.
- Events: what happened, not when: `temple-rebuilt`, not `event-515`. Eras start with `era-`.
- Prophecies: the image or the theme (`tree-dream`, `seventy-weeks`). Fulfilments: the prophecy's
  id plus what happened (`tree-dream-nebuchadnezzar`, `seventy-weeks-messiah-appears`).
- A place whose name is also a region: suffix the place (`samaria-city`).
- **Never rename an existing id.** If the owner asks for a rename, set the new `id` and add
  `formerIds = ["old-id"]` on the same entry, then update every reference (the validator lists
  them).

## Names and labels

Use `{ en = "…", it = "…" }` for text fields, including `name`, `title`, `label`, `writersLabel`
and `summary`. Missing or blank English is an error. With English present, missing or blank
Italian gives a warning. A plain string supplies the English text. Use NWT spelling in English
and TNM spelling in Italian (`{ en = "Jehoiakim", it = "Ioiachim" }`). Take the spellings from the notes
or from entries already in the data; if you have to supply one yourself, do it and list it under
"to check" in the report. Titles and labels are short facts in your own words ("10th year of
Zedekiah"), **never sentences copied from a publication**. Add optional `pt` when you have
checked the wording on a Portuguese page.

## Dates

Always write the normalized English spelling, in quotes, whatever the notes use:

| In the notes | Write | Meaning |
| --- | --- | --- |
| `607 a.E.V.`, `607 a.C.`, `607 B.C.E.` | `"607 BCE"` | that year |
| `33 E.V.`, `33 d.C.`, `33 C.E.` | `"33 CE"` | that year |
| `circa 1450`, `ca.`, `~`, `verso il` | `"c. 1450 BCE"` | about that year |
| `prima del 1000`, `entro il`, `non dopo` | `"before 1000 BCE"` | no earliest bound |
| `dopo il 443`, `non prima del` | `"after 443 BCE"` | no latest bound |
| "written sometime between 60 and 65" (one moment, not pinned down) | `"between 60 and 65 CE"` or `{ between = ["60 CE", "65 CE"] }` | window |
| "reigned from 659 to 629" (it lasted) | `"659-629 BCE"` | span |
| a span across the eras | `"2 BCE - 33 CE"`, `"607 BCE - 1914 CE"` | **era on both sides** |
| "until 1657", start unknown | `{ to = "1657 BCE" }` | open start |
| "from 607", end unknown | `{ from = "607 BCE" }` | open end |
| a span with fuzzy ends | `"c. 1450 BCE - c. 1120 BCE"` | each end has its own qualifier |

Rules that prevent the usual mistakes:

- **A year always has its era.** A bare `607` is an error. There is no year 0 and no negative
  year in the files. Do not convert anything to astronomical numbers; the tooling does.
- **Window or span?** One moment we cannot pin down → `between`. Something that lasted → `A-B`.
  A reign, a life, an exile are spans; "written c. 60–65" is a window.
- In `"A-B BCE"` the first year borrows the era of the second. That is fine for `"659-629 BCE"`
  and **wrong** for Jesus' life: write `"2 BCE - 33 CE"`.
- A qualifier covers only the year it is attached to: `"c. 1450-1120 BCE"` is "about 1450 to
  exactly 1120".
- **Derived dates.** When the notes give a regnal or relative date ("4th year of Jehoiakim",
  "40 years after…"), store the computed year *and* the wording, and show the arithmetic:

  ```toml
  [[overrides]]
  chapters = 25
  written = { year = "625 BCE", label = { en = "4th year of Jehoiakim", it = "4° anno di Ioiachim" } }
  notes = "Accession 628 BCE + 3."
  ```

  If the notes give only the wording and the anchor is not in the data, do **not** compute from
  memory: leave the date out, keep the wording in `notes`, and report it.
- Day or month ("14 nisan", "the 5th month"): goes in the date's `label`; within the same year,
  place the entry in the file in the order things happened.
- Decade- or century-level knowledge ("around the 9th century"):
  `{ year = "c. 850 BCE", precision = "century" }`.

## Where

Use `place` when the notes name a city or site, `region` when they only name a land.
`place = "jerusalem"` alone is enough (its region is known). If the place is missing from
`places/places.toml`, add it first: `id`, `name` (en/it), `region` (the most specific existing
region that contains it), `kind` if not a city. Use coordinates supplied in the notes. When a new
place is used in a journey or a territory and its coordinates are missing, **ask the owner for
`lat` and `lon`**. Never guess them. For other places, leave missing coordinates under "to check".
If an event's location is unknown, write `region = []`.

When the notes give a period of habitation, put it in `when`. For a place that came back, keep
one span and put the later history in `notes`. Use `ended` for the event id or bilingual wording
of how habitation ended. In `today`, give a bilingual `name`, a `state` (`inhabited`, `ruins`,
`unknown`), or both. Use `importance` (`major`, `normal`, `minor`) for the map zoom level.

## Descent

Use a plain person id for a blood parent. For adoption, levirate or a legal heir, use a parent
table such as `{ person = "joseph", kind = "legal" }`. Both forms can share a `parents` list.
Use `ancestors` only when the intervening generations are missing as people in the data. Put
the reference for the descent on that ancestor. For a named line, write a `lineages` entry
with `from` (ancestor), `to` (descendant), and `through` in descent order where the way forks.

## Passages

Whole chapter → `refersTo` in the writing. Some verses mentioning the entry, or a person
speaking → `passages` on the entry. Record the verses in one place. Each passage needs `refs`.
Use `narrates` (default), `recalls` or `foretells` on people and events. Use `speaks` only on a
person for their own words.

## Journeys

Write one leg per stretch between stops. Give `from` and `to` as place ids, and `by` as
`land`, `sea`, `river` or `unknown`. Give `days` only when a source states the duration.
Use `via` for places the text names as passed without stopping.

Add a `route` only when the owner supplies the points or asks for a supposed way. Give the
intermediate `[lon, lat]` points in travel order and put `sources` or `notes` on the route
saying what the reconstruction rests on. Describe it as a possible route. The stops and
named `via` places carry what the text actually says.

## Territories

Write one entry per group and span. Use `points` for a rough outline and a GeoJSON shape
file for a detailed border. Use `within` on a division to name its outer territory or
territories. Never invent a border from memory. For a traced border, use `confidence = "low"`
and name the maps in `sources`. Where the border ran is a fact. Trace roughly from more than
one source to avoid shipping a close copy of a published drawing.

## Colour

Set `color` on a group, region or journey only when the owner names a palette key, `c1` through
`c12`. Otherwise leave it out.

## Confidence and sources

For an online source, open the page and find the fact before citing it. Store the citation
and the address you opened together in `sources = { cite = "it-1 p. 460", url = "https://…" }`.
In the examples, `https://…` stands for the actual address to paste. Never guess a link.
A verse read on disk can use a citation string. Mix strings and tables in a list for several
sources. If you cannot verify a citation, follow the research rules and report the gap.

Normalize the citation text as follows.

| In the notes | Citation text (`cite` for a linked source) |
| --- | --- |
| `it-1 p. 460`, `Perspicacia vol. 1 p. 460`, `Insight 1:460` | `"it-1 p. 460"` |
| `w15 1/1 12`, `Torre di Guardia 1/1/2015 p. 12` | `"w15 1/1 p. 12"` |
| `si p. 124 §3`, `nwtsty app. A7`, `jv 60` | `"si p. 124 par. 3"`, `"nwtsty App. A7"`, `"jv p. 60"` |
| `Ger 25:1`, `Ger. 25:1`, `2 Re 25:8`, `Atti 2` | `"Jer 25:1"`, `"2 Ki 25:8"`, `"Acts 2"` — English abbreviations, also in `refs` (Italian abbreviations happen to parse there, full Italian book names do not) |
| a URL, a book, "mio calcolo" | Work or page title and locator for a source. Put the opened URL in `url` and your own calculation in `notes`. |

Page numbers differ between language editions. If the notes are in Italian, or say the page is
from the Italian edition, append ` (it)`: `"it-1 p. 460 (it)"`.

Choose `confidence` from what the notes show, not from how sure the statement sounds:

| Level | When |
| --- | --- |
| `high` | You opened a permitted source this session and saw it state the fact directly at the cited locator. This includes historical sources such as gazetteer records. Requires `sources`. |
| `medium` | Derived from cited data by counting (regnal years, ages), or the notes call it the usual understanding. |
| `low` | The notes hedge ("forse", "probabilmente", "secondo alcuni", "?"), give an estimate, or one view among several. |
| `unverified` | No citation at all, or the owner says it is from memory. |

Put `confidence`/`sources` on the smallest thing they apply to. If the citation supports only the
date, use the date's table form
(`{ year = "659 BCE", confidence = "high", sources = { cite = "it-2 p. 118", url = "https://…" } }`) and leave the entry's own
level alone. Do not raise the confidence of facts the notes do not mention. When notes confirm
something already stored, add the citation and raise the level according to the table — that is a
change to report.

`notes` is for the owner's reasoning in a few plain words. Never paste publication text.

## Conflicts with existing data

Compare every assertion with what is stored before writing.

| Situation | Do |
| --- | --- |
| Same value | Add the new citation to `sources`; raise `confidence` if the table allows. |
| Stored value is vaguer and the new one fits inside it (`"c. 1450 BCE"` → `"1467 BCE"`; a `between` → a year in the window; absent `died`) | Replace with the precise value, cite it, and report it as **refined**. |
| A **date** differs | Keep the stored date as the preferred one. Add the new one under `alternatives` in the date's table form, with its `sources` and a `notes` line (and `chronology = "secular"` if it is the secular dating). Report it as a **conflict**. |
| The owner explicitly says the stored date is wrong ("correggi", "it should be") | Make the new date the preferred one and move the old one into `alternatives` with `notes = "Previous value."` plus its old sources. Report it. |
| A **non-date** fact differs (writer, place, parent, region, the kind of a fulfilment) | Do not change it. Add a `notes` line on the entry starting with `CONFLICT:` that states the other reading and its source, and ask the owner in the report. |
| The notes contradict themselves | File neither; quote both in the report. |

```toml
# Stored: when = "625 BCE".  Notes: "gli storici secolari datano Carchemis al 605 a.C."
# The one-line `when` becomes a sub-table, placed after the event's plain keys:
[events.when]
year = "625 BCE"

[[events.when.alternatives]]
year = "605 BCE"
chronology = "secular"
notes = "Secular dating, from the owner's notes of 2026-12."
```

The chronology of JW publications is the one drawn (607 BCE for the fall of Jerusalem, 537 for
the return, 1513 for the Exodus, 29 CE for Jesus' baptism). A secular date is always an
alternative, never the preferred value, unless JW publications do not date the event at all — then
write it as `{ year = "753 BCE", chronology = "secular" }`.

## Writings: books, chapters, sections

- Book-level `written` = year the book was **completed**; `composed` = the period over which its
  parts originated (only for books that grew over time); override `written` = when **that
  chapter's content originated**.
- Overrides cascade in file order, field by field. Put broad ranges first, exceptions after. To
  add one fact about chapter 25, add a small `[[overrides]]` block for `chapters = 25` setting
  only that field; do not copy the other fields, and do not edit a broad override to change one
  chapter.
- Before adding an override, read the whole file: the chapter may already be covered.
- The book's own keys (`book`, `writers`, `written`, `refersTo`…) stay at the very top of the
  file, above `[defaults]`, `[composed]` and the first `[[overrides]]`.
- `refersTo` has three states. **Absent** = not researched. **`[]`** = the writing itself is the
  event (a prayer, a letter): use it only when the notes say so. **A list** = what it points at.
- Prefer linking: an event id (`refersTo = ["fall-of-jerusalem"]`), or a person
  (`{ person = "abraham" }`). Use `{ when = "…", region = "…" }` only when no event or person
  fits and creating one would be artificial. Something still future:
  `{ future = true, label = { en = "…", it = "…" } }` — only when the notes say it is unfulfilled.
- Add `mode = "narrates"` / `"recalls"` / `"foretells"` when the notes make it clear.
- To locate a chapter's curve more precisely, put `refs` on its `refersTo` item. For a passing
  mention use [Passages](#passages). When the writer, date or place differs for those verses,
  use a section (`chapters = 72` + `verses = 20`).

## Prophecies and fulfilments

A prophecy entry says **where it is written** (`refs`, first one = the chapter the curves start
from), optionally **when it was given** (`spoken`), **by whom** (`by`), and lists its fulfilments.
Use one whenever the notes speak of a fulfilment — always when there are several, or one in
modern times or still future. (A plain "this chapter looks ahead to event X" can stay a
`refersTo` with `mode = "foretells"`.)

Each `[[prophecies.fulfilments]]` block needs an `id` and **exactly one** of:

| The notes say | Write |
| --- | --- |
| it was fulfilled by something already in `events/` (or worth adding there) | `event = "fall-of-babylon"` |
| a year or period, in Bible times or later | `when = "1914 CE"`, `when = "607 BCE - 1914 CE"` |
| it is still to come | `future = true` (and `order = 1`, `2`… only if the notes give a sequence) |

`kind` — choose from the notes' own words, do not interpret:

| The notes say | `kind` |
| --- | --- |
| nothing special, "si adempì", one part of several | leave it out (`literal`) |
| "primo adempimento", "adempimento iniziale / in piccolo" | `"partial"` |
| "adempimento maggiore / principale / in grande" | `"major"`, with `extends = "<id of the partial one>"` |
| "tipo", "figura profetica", "prefigura" | `"type"` (may be dated before the prophecy) |
| "antitipo", "realtà prefigurata" | `"antitype"`, with `extends = "<id of the type>"` (required) |

- Never supply a modern or future fulfilment from memory, and never decide by yourself that
  something is a type: these are doctrinal statements. No citation → `unverified`; "a quanto
  ricordo" → `unverified` plus a note.
- `extends` always points at the **earlier** fulfilment. A dated fulfilment cannot end before the
  prophecy was given unless it is a `type`; if the validator says so, the `spoken` date or the
  fulfilment is wrong — report it, do not relabel it.
- Who and where (`people`, `groups`, `place`, `region`) only as far as the notes say; with
  `event`, the event already carries them.
- `refs` on a fulfilment = the verses that record or explain it (Matt 2:1-6 for Mic 5:2).
- If an existing chapter override already has the same thing as `refersTo`, leave it: both may
  coexist.

## Worked examples

The notes below are invented to show the mechanics. Do not add these entries unless the owner
pastes such notes.

### 1. A person with a reign

> Manasse, figlio di Ezechia, re di Giuda per 55 anni: 716–662 a.E.V. (2 Re 21:1; it-2 p. 199).
> Portato prigioniero a Babilonia per un periodo (2 Cron 33:11), anno non indicato.

`grep -rn "manasse\|manasseh" data/timeline/` finds nothing; `hezekiah`, `jerusalem`, `babylon`
and `kingdom-of-judah` exist. "Manasseh" is also Joseph's son and a tribe, so the id gets a
suffix. Add to `data/timeline/people/04-divided-kingdom.toml`, after Hezekiah's last block:

```toml
[[people]]
id = "manasseh-king-of-judah"
name = { en = "Manasseh", it = "Manasse" }
sex = "male"
roles = ["king"]
parents = ["hezekiah"]
region = "judah"
refs = ["2 Ki 21:1-18", "2 Chr 33:1-20"]
tags = ["king"]

[[people.periods]]
place = "jerusalem"
when = "716-662 BCE"
role = "reigned"
of = "kingdom-of-judah"
label = { en = "King of Judah for 55 years", it = "Re di Giuda per 55 anni" }
confidence = "high"
sources = ["2 Ki 21:1", { cite = "it-2 p. 199 (it)", url = "https://…" }]

[[people.periods]]
place = "babylon"
when = { between = ["716 BCE", "662 BCE"] }
role = "imprisoned"
label = { en = "Captive in Babylon", it = "Prigioniero a Babilonia" }
confidence = "low"
sources = ["2 Chr 33:11"]
notes = "Year not given; the window is the whole reign."
```

`refs` and `tags` describe the person, so they come **before** the periods; the `confidence`,
`sources` and `notes` under each `[[people.periods]]` describe that period. The reign is a span;
the captivity is one episode at an unknown point, so a window. No `born` or `died`: the notes do
not give them. Report: Italian page number kept with `(it)`; `refs` chosen by you from the cited
chapters — to check.

### 2. A dated chapter

> Ezechiele 8–11: visione del tempio di Gerusalemme, "sesto anno, sesto mese" (Ez 8:1) = 612 a.E.V.

`data/timeline/writings/26-ezekiel.toml` has only book-level values. The chapters originated in
612 BCE, in Babylon (book default, unchanged), and they are about Jerusalem at that time. Append:

```toml
[[overrides]]
chapters = "8-11"
confidence = "medium"
sources = ["Ezek 8:1"]
notes = "Counted from Jehoiachin’s exile, 617 BCE + 5."

[overrides.written]
year = "612 BCE"
label = { en = "6th year of the exile, 6th month", it = "6° anno dell’esilio, 6° mese" }

[[overrides.refersTo]]
when = "612 BCE"
place = "jerusalem"
label = { en = "Vision of the temple in Jerusalem", it = "Visione del tempio a Gerusalemme" }
```

`medium`, not `high`: the verse gives the regnal date, the year is a count. `writers` and `place`
are not repeated: they cascade from the book. The override's own `confidence`, `sources` and
`notes` sit above its sub-tables.

### 3. An event with an uncertain date

> Giona a Ninive: forse verso l'844 a.E.V. (è la data in cui fu completato il libro; la missione
> sarà di poco prima). Giona 3.

`jonah` exists with a period in Nineveh; no event does. Append to
`data/timeline/events/02-kingdom.toml`:

```toml
[[events]]
id = "jonah-preaches-in-nineveh"
title = { en = "Jonah preaches in Nineveh", it = "Giona predica a Ninive" }
when = { year = "c. 844 BCE", precision = "decade" }
place = "nineveh"
people = ["jonah"]
refs = ["Jonah 3:1-10"]
confidence = "low"
notes = "Only the completion of the book (c. 844 BCE) is known; the mission is placed shortly before."
```

"Forse" → `low`; no publication cited, so no `sources` (the verse is where it is told, hence
`refs`). Then link the chapters, in `data/timeline/writings/32-jonah.toml`:
`refersTo = ["jonah-preaches-in-nineveh"]` among the top keys if the file has no `refersTo` yet —
otherwise leave it and mention it.

### 4. A secular event

> Alessandro Magno muore a Babilonia nel 323 a.E.V.; l'impero poi si divide (Dan 8:8, 21-22).
> it-1 pp. 70-71.

World history goes in `data/timeline/events/world/01-world-powers.toml`, whose `[defaults]`
(`confidence = "unverified"`, `scope = "world"`) make it a World-lane entry:

```toml
[[events]]
id = "alexander-dies"
title = { en = "Alexander the Great dies in Babylon", it = "Alessandro Magno muore a Babilonia" }
when = "323 BCE"
place = "babylon"
refs = ["Dan 8:8", "Dan 8:21-22"]
confidence = "high"
sources = { cite = "it-1 pp. 70-71 (it)", url = "https://…" }
```

No `scope` line (it comes from the file's defaults). Alexander himself is not in `people/`: do
not add him just to fill `people` — the notes say nothing else about him; offer it in the report.
If the notes had also given the secular date of an event that JW publications date differently,
it would go under `alternatives` with `chronology = "secular"` (see Conflicts).

### 5. A prophecy with several fulfilments

> Daniele 9:24-27, le settanta settimane, visione ricevuta nel 1° anno di Dario (Da 9:1), 539/538
> a.E.V. Le 69 settimane (483 anni) vanno dal 455 a.E.V. al 29 E.V., quando compare il Messia
> (Lu 3:1, 21-22). A metà della 70ª settimana il Messia è stroncato: 33 E.V. it-2 pp. 899-901.

`grep` finds no prophecy about the weeks; the events `jesus-baptized` (29 CE) and `jesus-death`
(33 CE) exist, and their dates match the notes. Append to
`data/timeline/prophecies/prophecies.toml`:

```toml
[[prophecies]]
id = "seventy-weeks"
title = { en = "The seventy weeks", it = "Le settanta settimane" }
refs = ["Dan 9:24-27"]
spoken = { between = ["539 BCE", "538 BCE"], label = { en = "1st year of Darius", it = "1° anno di Dario" }, sources = ["Dan 9:1"] }
by = ["daniel"]
confidence = "high"
sources = { cite = "it-2 pp. 899-901 (it)", url = "https://…" }

[[prophecies.fulfilments]]
id = "seventy-weeks-messiah-appears"
label = { en = "After 69 weeks: Messiah appears", it = "Dopo 69 settimane: compare il Messia" }
event = "jesus-baptized"
refs = ["Luke 3:1", "Luke 3:21-22"]
notes = "69 weeks = 483 years: 455 BCE → 29 CE (no year 0)."

[[prophecies.fulfilments]]
id = "seventy-weeks-messiah-cut-off"
label = { en = "Messiah cut off at the half of the week", it = "Il Messia stroncato a metà della settimana" }
event = "jesus-death"
```

Both fulfilments link existing events instead of repeating their dates; no `kind` (the notes do
not call them partial, major or typical); no `place` on the prophecy (the notes do not say where
Daniel was). The notes do not say what happened in 455 BCE or when the 70th week ended: not
filed, listed in the report. Had the notes added "adempimento maggiore nel 1914" for another
prophecy, that would be one more block with `kind = "major"`, `when = "1914 CE"` and
`extends = "<the earlier fulfilment>"`.

### 6. A journey with two legs

The notes date Paul's first journey to c. 47–48 CE and give Acts 13:1–14:28 for the account.
For the opening legs they name the travellers and give Antioch → Seleucia by land, then
Seleucia → Salamis by sea (Acts 13:4-5). Look up the people and places first. If a new stop
lacks coordinates, ask the owner for them.

```toml
# journeys/paul.toml
[[journeys]]
id = "paul-first-journey"
title = { en = "Paul's first missionary journey", it = "Primo viaggio missionario di Paolo" }
people = ["paul", "barnabas"]
when = "c. 47-48 CE"
refs = ["Acts 13:1-14:28"]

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
people = ["paul", "barnabas", "john-mark"]
```

Seleucia is the end of one leg and the start of the next. The second leg names the company
on that stretch. Without a stated duration or a proposed route, leave `days` and `route` out.

## Validate

```sh
cargo --offline timeline-check --strict    # must end with "0 errors, 0 warnings"
cargo run -q -p bibliamap-timeline --offline -- compile
cargo test -p bibliamap-timeline --offline # includes the generated-file freshness check
```

Messages show `file:line` when a line is available, otherwise just the path. For an entry
check, start at the reported `id` (`book` for a writing, `chapters` for an override) and look
within that record for the field named in the message. For TOML syntax errors, the line
comes from the parser.

| Message | Fix |
| --- | --- |
| `unknown field …` | A typo; a field that does not exist on that kind of entry; or a plain key written **below a sub-table header** (a `refs` line after `[[people.periods]]`): move it up. |
| `string values must be quoted` | Text without quotes: `when = 607 BCE`, `region = judah`. |
| `duplicate key` | The key is already set in that entry: merge the two lines. |
| `unknown person/place/group/event/fulfilment …` | Add the target entry first, or fix the id. |
| `` `x` is a place, not a region `` | Move the id to the right field (`place` vs `region`). |
| `… was renamed: use …` | Use the current id. |
| `… has no era` | Add `BCE`/`CE`. |
| `… is confidence = "high" but cites no source` | Add `sources`, or lower to `medium`. |
| `… has no Italian text` | Give `{ en = "…", it = "…" }`. |
| `… has no English text` | Supply the English base text in `en`. |
| `` `x` died in …, before this was written `` | Writer or date is wrong for that chapter; re-read the notes, do not just silence it. |
| `place … is in …, not in …` | Drop the `region` next to `place`, or pick the right place. |
| `fulfilment … needs exactly one of event, when or future = true` | Keep one. With an `event`, the date comes from the event. |
| `fulfilment … ends (…) before the prophecy was given (…)` | Check `spoken` and the fulfilment's date against the notes. |
| `… is an antitype: extends must name its type` | Add `extends`, or ask the owner which fulfilment is the type. |

Never make a check pass by deleting information the notes gave, by weakening a date, or by
inventing a field value. If you cannot make it clean, undo that one entry and report it.

## Report

End with a report the owner can skim (Italian if the notes were in Italian). After an article
ingest, add a section headed **You can tick**. List each entry the article actually supports
once as `id — name — reference in the article`, using the `entry` IDs in the regenerated
`frontend/public/generated/timeline/checklists.json` (including `article:<id>` for articles).
Name the heading, paragraph or citation in the article that supports the entry. Say if there
are no supported entries. Never tick, run `mark-checked`, or write `review = "checked"` or
`reviewedBy`. See [Research checklist](../../../docs/timeline/research-checklist.md).

Example:

```text
Added (3)
- person manasseh-king-of-judah — people/04-divided-kingdom.toml — reign 716–662 BCE (high, 2 Ki 21:1; it-2 p. 199 (it))
- prophecy seventy-weeks — prophecies/prophecies.toml — 2 fulfilments (jesus-baptized, jesus-death)
- …
Changed (1)
- event battle-of-carchemish — added source it-1 p. 419; confidence medium → high
Refined (0)
Conflicts (1) — stored value kept, yours recorded as alternative
- event fall-of-samaria: stored 740 BCE, notes say 722 BCE (secular) → alternatives
Not filed (2)
- "Sedechia aveva 21 anni quando…": no year computable from the data; kept nowhere
- "la profezia riguarda il 1914": which prophecy, and is it a major fulfilment or an antitype?
To check
- Italian spelling "Manasse"; refs chosen by me for manasseh-king-of-judah; no coordinates for place X
Validator: cargo --offline timeline-check --strict → 0 errors, 0 warnings
Compile: done
You can tick
- manasseh-king-of-judah — Manasseh — article section “Manasseh’s reign”, 2 Kings 21:1
```

Every assertion from the notes appears in exactly one of the filing sections. **You can tick**
is a separate handoff for verification, not a filing category.
