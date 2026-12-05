# Timeline data model: additions for the new views

Status: **schema and validation implemented** (plan
[`docs/superpowers/plans/2026-12-04-timeline-data-model-additions.md`](../superpowers/plans/2026-12-04-timeline-data-model-additions.md)).
The compile step, research contract and real data are still to do.

Approved by the owner on 2026-12-04 after design rounds 5 and 6 of the Timeline canvas.
This spec extends [`data-model.md`](data-model.md).

The canvas shows all of this with fake data. This document says what the real data under
`data/timeline/` must be able to hold so the views can be built.

## Contents

1. [What the views need, and where it comes from](#1-what-the-views-need-and-where-it-comes-from)
2. [Passages about a person or an event](#2-passages-about-a-person-or-an-event)
3. [Research articles](#3-research-articles)
4. [Descent: blood, legal, and skipped generations](#4-descent-blood-legal-and-skipped-generations)
5. [Territories](#5-territories)
6. [Places in time](#6-places-in-time)
7. [Journeys](#7-journeys)
8. [Colours and categories](#8-colours-and-categories)
9. [History after 100 CE](#9-history-after-100-ce)
10. [Validation, compile step, ingest skill](#10-validation-compile-step-ingest-skill)
11. [Approaches considered](#11-approaches-considered)
12. [Order of work](#12-order-of-work)
13. [Decisions for the owner](#13-decisions-for-the-owner)

## 1. What the views need, and where it comes from

| View | Needs | Today | Proposal |
| --- | --- | --- | --- |
| Written → refers to, Regions, Genealogy | List of passages about a person or event, with the kind of passage and links to open them | `refs` on the entry; `refersTo` items in writings | Derived index + a small `passages` list (§2) |
| All | "Our research" on a person, event, power, prophecy | Nothing (no research content in the repo) | Articles declare what they are about (§3) |
| Genealogy | Blood vs legal parent; "son of David" over skipped generations; named lines (Matthew, Luke) | `parents` = list of ids | `parents` with `kind`, `ancestors`, `lineages` (§4) |
| Map | A shape per power and period; sub-divisions (tribes) when a power is opened | Regions have a centre point only | `territories/` (§5) |
| Map | Cities that no longer exist; what is there today; what shows at which zoom | Places have `kind`, `region`, `lat`, `lon` | `when`, `ended`, `today`, `importance` on places (§6) |
| Map | Paul's journeys leg by leg, by sea or on foot | A period with `role = "travelled"` | `journeys/` (§7) |
| Map, Written → refers to | A colour per power, tribe, journey; events coloured by land | Nothing | `color` on groups, regions, journeys (§8) |
| Regions | Lanes and events after 100 CE | Axis extends; little data | Data only, one rule (§9) |
| Eras ("From Adam to the Flood"…) | Named period bands | Already there: `events/00-eras.toml`, `kind = "era"` | No change |
| Map people picker (main / secondary / others) | A level per person | `importance` | No change |
| "Open in JW Library" / "Open in BibliaMap" | A link per passage | Built from the verse ids | No change |

## 2. Passages about a person or an event

The panel under a selected person or event lists passages in five groups: **narrates**,
**speaks**, **recalls or quotes**, **foretells**, **written by**.

Most of this is already in the data and only has to be gathered by the compile step:

| Group | Gathered from |
| --- | --- |
| narrates | the entry's own `refs`; `refersTo` items that target it with `mode = "narrates"` (or no mode) |
| recalls or quotes | `refersTo` items that target it with `mode = "recalls"` |
| foretells | `refersTo` items with `mode = "foretells"`; prophecies whose fulfilment is this event or names this person |
| written by | writings and overrides whose `writers` include the person |

A `refersTo` item gives the verses when it has `refs`, the whole chapter when it does not.

Two things cannot be derived: passages where the person **speaks**, and single verses that
mention a person or event without the chapter being about it (Hebrews 11 on Abraham). For these,
people and events take a new optional list:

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

| Field | Req. | Notes |
| --- | --- | --- |
| `refs` | yes | One reference or a list, same grammar as everywhere. |
| `mode` | | `narrates` (default) \| `recalls` \| `foretells` \| `speaks`. The first three mean what they mean on `refersTo`. `speaks` is only for people. |
| `label` | | Short text shown next to the reference. |
| `confidence`, `sources`, `notes` | | |

**Which place for which fact.** If the chapter as a whole is about the event or person, write a
`refersTo` in the writing: it draws a curve. If only some verses mention it and no curve is
wanted, write a `passages` item on the person or event. The validator warns when the same verses
appear in both.

## 3. Research articles

**Status:** format decided in compiled-contract §7; implemented by plan 2026-12-04-timeline-compile.

There is no research content in the repo yet, so this fixes only the contract with the
timeline: **an article says what it is about; timeline entries never list articles.** One place
to edit, and an article can be added without touching timeline files.

```toml
# front matter of research/607-bce.md (format of the article body is out of scope here)
id = "why-607"
title = { en = "Why 607 BCE", it = "Perché il 607 a.E.V." }
summary = { en = "…", it = "…" }          # one or two sentences, shown in lists
about = ["fall-of-jerusalem", "seventy-years", "babylonian-empire"]
refs = ["Jer 25:11-12", "Dan 9:2"]
updated = "2026-11-20"
```

`about` takes any timeline id: person, event, group, place, region, prophecy, fulfilment,
journey, territory. The compile step builds the reverse index (entry → articles, newest first).
A view shows the article itself when there is one, a list with summaries when there are
several.

## 4. Descent: blood, legal, and skipped generations

The owner approved the round 4 descent proposal. Its schema and validation are implemented.

**Parents with a kind.** `parents` keeps accepting plain ids (blood). An item may also be a
table:

```toml
[[people]]
id = "jesus"
parents = ["mary", { person = "joseph", kind = "legal" }]
```

`kind`: `blood` (default) | `legal` (adoption, levirate, legal heir). Items take `confidence`,
`sources`, `notes`.

**Ancestors without every generation.** When the Bible says "son of" across a gap and the
generations between are not recorded as people:

```toml
[[people]]
id = "zerubbabel"
ancestors = [{ person = "david", kind = "blood", refs = "Matt 1:6-12" }]
```

An `ancestors` item says "descends from", with the same `kind`. The tree draws it as a broken
line with a "⋯" tag. It is a warning when a chain of `parents` already reaches that ancestor.

**Named lines.** The lines the page can light up (Matthew's and Luke's, the priestly line) are
entries, so a new one is data, not code:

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

The validator checks that a way exists from `from` to `to` over `parents` and `ancestors`
passing through every `through`.

## 5. Territories

Decided in round 5: **one shape per power and period** (form B). A territory is the land a
group held during a span of time.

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

| Field | Req. | Notes |
| --- | --- | --- |
| `id` | yes | Global id like any other. |
| `group` | yes | Whose land. Its `name` and `color` label the shape. |
| `when` | yes | Span. A group that grows or shrinks has several territories, one per span; spans of one group may not overlap (error). |
| `shape` \| `points` | exactly one | `shape`: path of a GeoJSON file under `territories/shapes/` (Polygon or MultiPolygon, longitude/latitude, WGS 84). `points`: a rough outline written by hand, `[[lon, lat], …]`, closed automatically. |
| `within` | | Territory id or list: this shape is a division of that one. The map shows divisions only when the outer territory is opened or zoomed into (Israel → the tribes). |
| `importance` | | `major` \| `normal` \| `minor`: from how far out it is drawn. |
| `label` | | Text when the group's name is not what the map should say. |
| `confidence`, `sources`, `notes` | | `low` or `unverified` draws a dashed edge. |

**Why GeoJSON files.** A real border has hundreds of points; that does not belong in a TOML
file edited by hand. GeoJSON opens in any map editor (geojson.io, QGIS), can be traced over a
screenshot of a published map, and is what agents can produce and check. The compile step
simplifies and rounds the shapes for the browser.

**Copyright.** A shape traced from a published map records where a border ran, which is a fact,
but a close copy of someone's drawing is not ours to ship. Trace roughly, from more than one
source, and name the sources.

## 6. Places in time

New optional fields on `[[places]]`:

| Field | Type | Notes |
| --- | --- | --- |
| `when` | when | When the place existed as a lived-in place. Open ends are fine (`{ to = "632 BCE" }`). Absent = no limit known. |
| `ended` | event id or text | How it ended: `"fall-of-nineveh"` or `{ en = "Abandoned", it = "Abbandonata" }`. |
| `today` | table | `{ name = { en = "Ruins near Mosul", it = "Rovine presso Mosul" }, state = "ruins" }`. `state`: `inhabited` \| `ruins` \| `unknown`. |
| `importance` | `major` \| `normal` \| `minor` | Zoom level: `major` always, `minor` only close in. Default `normal`. |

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

The map hides a place outside its `when` unless the "cities that no longer exist" layer is on;
then it is drawn hollow. A place that came back (Jerusalem after 537) needs no second span for
now: keep one `when`, say the rest in `notes`. If that proves too coarse, `when` can become a
list later without breaking files.

## 7. Journeys

A journey is an ordered list of legs between places.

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

| Field | Req. | Notes |
| --- | --- | --- |
| journey `id`, `title` | yes | |
| `people` | yes | Who travels; the first is the one the journey is listed under. |
| `when` | yes | |
| `refs`, `color`, `importance` | | |
| leg `from`, `to` | yes | Place ids. A leg starts where the previous one ended (warning otherwise). |
| leg `by` | yes | `land` \| `sea` \| `river` \| `unknown`. |
| leg `when`, `days`, `refs`, `label`, `notes` | | `days` only when a source says so. |
| leg `people` | | When the company changes on the way. |
| leg `via` | | Place ids the text names as passed without stopping. |
| leg `route` | | The supposed way, when it was not a straight line: `{ points = [[lon, lat], …] }`, in travel order, between `from` and `to` (neither is repeated). Points are free coordinates, not places. Takes its own `confidence`, `sources`, `notes`. |
| `confidence`, `sources`, `notes` | | On the journey and on each leg. |

**A route is a reconstruction.** The Bible seldom says which road or sea lane was taken. A
`route` records where the travellers *may* have passed (from Babylon to Jerusalem along the
Euphrates and down through Syria rather than straight across the desert; a ship following the
coast), worked out from geography and roads, not from the text. The map draws it as a smooth
line through the points and marks it as supposed; without `route` it draws a straight line from
`from` through any `via` places to `to`. When a leg has a `route`, the line follows the route
and `via` places are only shown as named points. Add or move points freely: nothing else refers
to them.

The future compile step will compute distance along the path described above so the map can
show “about … km”. It will also derive travellers' `role = "travelled"` periods from the legs.

## 8. Colours and categories

**`color`** on groups, journeys and regions: a key of a fixed palette (`c1` … `c12`, final
names to be set in the design system), never a hex value, so both themes stay readable and red
stays reserved for danger. A territory takes the colour of its group; a tribe may have its own.
Without `color` the page assigns one in a stable order.

**Events are coloured by land.** Round 6 of the canvas colours the marks on the "Bible events"
and "World history" rows by the land where the event happens, with the same colours the map
uses: Egypt, Israel, Mesopotamia and Babylonia, Assyria, Persia and Media, the Greek world,
Rome, other lands. That needs no new field: the colour comes from the event's `region` (through
its top-level region), and a world-history event with `groups` takes the colour of its first
group, so Babylon's events look like Babylon's band. This is why `color` is on regions too.

**`category`** on events is optional and only needed if you later want to colour by kind of
event instead of by land (`covenant`, `judgment`, `deliverance`, `worship`, `kingdom`, `exile`,
`ministry`…). Not required by the current design.

**Short names.** Eras take an optional `short` text (`{ en = "Patriarchs", it = "Patriarchi" }`)
for narrow places such as the period strip of the Regions view; today the short names are
hard-coded in the design.

## 9. History after 100 CE

No schema change. The Regions view and the map already draw beyond the main axis. What is
needed is data: regions for later history (`europe` …), groups with `scope = "world"`
(Byzantine, Ottoman…), events and people with CE dates. One rule to relax: "year after 2100 CE"
stays a warning, but the main-axis limit of 100 CE no longer applies to `scope = "world"`
entries in any check.

## 10. Validation, compile step, ingest skill

**New errors:** unknown id in `about`, `within`, `group`, leg `from`/`to`/`via`, lineage
`from`/`to`/`through`, `ended`; territory with neither or both of `shape`/`points`; shape file
missing or not a polygon; overlapping spans for one group's territories; cycle in `within`;
lineage with no way from `from` to `to`; unknown `color` key; `mode = "speaks"` on an event;
leg `route` without points or with a point out of range.

**New warnings:** territory outside its group's dates; leg not starting where the last one
ended; leg between places without coordinates; place used on the map without coordinates;
`ancestors` already reachable through `parents`; same verses in `passages` and in a `refersTo`;
article with empty `about`.

**Folders:** `territories/` (with `shapes/`), `journeys/`, `lineages/` become valid under
`data/timeline/`; `research/` lives beside it.

**Planned compiled output:** passages per person and event; articles per entry; territories with
simplified rings and their divisions; places with existence span and zoom level; journeys with
distances and supposed routes; parents with kind, ancestors, lineages as id lists.

**Ingest skill** (`timeline-ingest`): learns the new entry kinds, and asks for coordinates when
a new place is used in a journey or territory.

## 11. Approaches considered

**Passages.** (a) Type every passage list by hand on each person and event: simple, but repeats
what `refersTo` already says and drifts. (b) Derive everything: no typing, but cannot express
"speaks" or a passing mention. (c) Derive, plus a small hand list for what cannot be derived.
Chosen: **c**.

**Research links.** (a) Entries list their articles. (b) Articles list their entries.
Chosen: **b**, one place to edit and no timeline change when an article is added.

**Territory shapes.** (a) Points inline in TOML: fine for a rough box, unreadable for a real
border. (b) One GeoJSON file per shape, referenced from TOML: editable in map tools, diffable
per shape. (c) One big GeoJSON for everything with properties: loses TOML metadata, comments and
the validator's line numbers. Chosen: **b**, with (a) allowed for rough shapes.

**Divisions.** (a) Derive from the group tree (a tribe's `parent` is the nation). (b) Explicit
`within` on the territory. Chosen: **b**: the same allotments sit inside two different outer
territories (Judges, united kingdom), which the group tree cannot say.

**Journeys.** (a) More fields on people's periods. (b) Their own entries with legs. Chosen:
**b**: a journey has companions, a title, references and a colour of its own.

## 12. Order of work

Each step is useful alone and ends with `cargo timeline-check` clean.

1. Descent (`parents` kind, `ancestors`, `lineages`): small, unblocks the Genealogy view.
2. Passages (derived index + `passages`): unblocks the panels of three views.
3. Places in time + `importance`: small, unblocks the map's place layer.
4. `color`, era `short`.
5. Journeys.
6. Territories: schema first, then shapes power by power (the long job).
7. Research contract, once the research content format exists.

## 13. Decisions for the owner

1. **Descent (§4)** is approved. The schema and validator support parent kinds, skipped
   generations and named lineages.
2. **`passages` vs `refersTo`** (§2): is the rule "whole chapter → `refersTo`, some verses →
   `passages`" clear enough to edit by?
3. **Research format** (§3): where articles live and how the body is written is undecided; only
   `about` is fixed here.
4. **Event colours** (§8): by land, as the canvas now shows, or by kind of event? By kind needs
   `category` and a list of kinds that is yours to choose.
5. **Palette** (§8): how many colours, and their names, belong to the design system.
6. **Base map**: the real map needs a world coastline (for example Natural Earth, public
   domain) and a way to draw it. That is a dependency to choose, not timeline data.
7. **Sources for shapes** (§5): which published maps the borders are traced from.
