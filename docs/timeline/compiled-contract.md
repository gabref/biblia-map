# Compiled contract: timeline data for the front-end

Status: **contract, version 3**, implemented by plan [2026-12-04-timeline-compile](../superpowers/plans/2026-12-04-timeline-compile.md). This document is the one
agreement between the compile step (Rust, crate
[`bibliamap-timeline`](../../crates/bibliamap-timeline)) and the Timeline pages (React,
[`frontend/`](../../frontend)). The TypeScript types are in
[`frontend/src/timeline/contract.ts`](../../frontend/src/timeline/contract.ts). Field names,
types and optionality there match this page exactly. If the two disagree, fix both in the same
change.

It replaces the version-2 sketch that used to be in [`data-model.md` §7](data-model.md#7-compiled-form-for-the-frontend).
The [extended axis](data-model.md#the-extended-axis-modern-era-and-future) (zones `main`, `gap`,
`modern`, `future`) stays in `data-model.md` and is still in force. Its constants reach the page
through `core.json` → `axis` (below).

[`demo-data.json`](demo-data.json) is still in the version-2 shape. [§12](#12-differences-from-version-2)
lists what changed.

## Contents

1. [Principles](#1-principles)
2. [Files and the split](#2-files-and-the-split)
3. [Manifest and cache busting](#3-manifest-and-cache-busting)
4. [Shared value shapes](#4-shared-value-shapes): text, sources, dates, verse ranges, metadata
5. [Ids](#5-ids)
6. [File shapes](#6-file-shapes)
7. [Research articles](#7-research-articles)
8. [What is derived and how](#8-what-is-derived-and-how)
9. [What each view loads, and when](#9-what-each-view-loads-and-when)
10. [Size estimates](#10-size-estimates)
11. [Checks the compile step adds](#11-checks-the-compile-step-adds)
12. [Differences from version 2](#12-differences-from-version-2)
13. [Choices made here](#13-choices-made-here)
14. [Schema additions implemented](#14-schema-additions-implemented)
15. [Sets, checklists and review marks](#15-sets-checklists-and-review-marks)

## 1. Principles

- **Static files.** There is no server. The compile step writes JSON into
  `frontend/public/generated/timeline/`, and the browser fetches it. Like the rest of
  `frontend/public/generated/`, the output is committed. `scripts/generate_all_datasets.sh` runs
  the compile step. It needs no `.jwpub`, so CI can always rebuild it.
- **Everything is resolved.** The compile step parses every date and Bible reference, applies
  every cascade, default and fallback, and checks every id. The page never parses a date string
  or a reference, never applies a fallback rule, and never infers a link. It only looks up ids,
  compares numbers and chooses a language.
- **English is the base.** Ids, object keys, enum values and file names are always English.
  Every text object has a required `en`. `it` and `pt` are optional translations. The page shows
  the reader's language and falls back to `en` when that translation is missing. Nothing is keyed
  by an Italian or Portuguese word. Article bodies are the one exception ([§7](#7-research-articles)).
- **Deterministic output.** The same input gives byte-identical files. JSON is compact (no
  whitespace) UTF-8 without a BOM or trailing newline. Keys appear in the order this page lists
  them, and array order is defined for every array. As a result, hashes and git diffs change only
  when the data changes.
- **Not exported.** `notes` (the author's own words, see
  [assertion metadata](data-model.md#assertion-metadata-confidence-sources-notes)) and
  `formerIds` (they become `redirects`) are not exported. Source file names and line numbers are
  also left out.
- **Errors stop the compile.** The compile step runs the validator first. Any error means that it
  writes nothing. Warnings do not stop it. The committed data is warning-free anyway.
- **Unknown keys are ignored.** The page ignores keys it does not know. Additive changes (a new
  key, file or enum value that older pages can safely ignore) keep `version: 3`. A change that
  renames, removes or retypes a field bumps `version`.

### Presence rule (applies to every shape)

- A key typed `T | null` is **always present**. `null` means "not known" or "not set".
- A key written `key?` is **omitted** when absent and is never `null`. Only these keys are
  optional: `LangText.it`, `LangText.pt`, `Source.url`, `Source.verses`, `reviewedBy`, the date
  extras (`label`, `chronology`, `alt`, `confidence`, `sources`), `RefersTo.prophecy`, every key
  of a chapter `section` other than `verses`, and the per-language entries of an article's
  `bodies`.
- Lists are always present. An empty list is `[]`, never `null`. The exception is
  `refersTo`, where `null` has its own meaning ([§6.4](#64-chaptersjson)).

## 2. Files and the split

```text
frontend/public/generated/timeline/
  manifest.json                 always fetched first, revalidated every time; lists both sets
  checklists.json               owner's research lists (Research admin only, §15)
  all/                          set "all": every entry
  checked/                      set "checked": only reviewed entries (§15)
```

The two sets have the same files with the same shapes. Each set folder holds:

```text
<set>/
  core.json                     axis, redirects, minor-id lists, regions, groups, places, books, lineages
  chapters.json                 all 1,189 chapters, cascade applied
  events.json                   events and eras of importance major or normal
  events-minor.json             events of importance minor
  people.json                   people of importance major or normal, with periods and family links
  people-minor.json             people of importance minor (mostly genealogy names)
  prophecies.json               prophecies with their fulfilments
  territories.json              territories with simplified polygons (Map only)
  journeys.json                 journeys with legs, paths and distances (Map only)
  passages/00.json … 1f.json    passages per person, event and group, 32 buckets by id hash
  research/index.json           article summaries, entry → articles index, names of the entries
  research/<id>.<lang>.json     one article body per language, as a block tree
```

**Why this split.** Every time chart loads `core`, `chapters` and `events` in parallel before
first paint. Main also loads `people` and `prophecies` then. Regions and Spiral add `people`.
Prophecies adds `prophecies` before first paint and loads `people` when idle.
**Minor** people and events (most of the 3,000 people are genealogy names) are drawn only when a
view is zoomed in, so they live in `people-minor.json` and `events-minor.json`. These files have
the same row shapes as the main files and are fetched only when needed ([§2.1](#21-minor-entries-and-resolving-an-id)).
Three other kinds of data are large and are needed only later or by one view, so they also live in
their own files. **Passages** are read only when a panel opens for one entry, and the full set for 5,000
entries would be the largest file of all, so they are cut into 32 buckets and a panel fetches the
one bucket it needs. **Territory polygons and journeys** are drawn only by the Map. **Research
bodies** are read one article and one language at a time, so each is its own file, with a small
index that every panel can use to list and count articles. `core` gathers the small tables that
every view uses to name and colour things: regions, groups, places, books and lineages. Small
tables are not split further, because each extra file costs a round trip and buys nothing.

Every data file is a JSON object at the top level, so keys can be added later.

The base map (land, coastlines, today's borders) is not compiled data. It is a front-end asset:
`world-atlas` 2.0.2 (Natural Earth TopoJSON at 110m, 50m and 10m), drawn with `d3-geo` and
`topojson-client`.

### 2.1 Minor entries and resolving an id

- A person or event with `importance: "minor"` is in `people-minor.json` or `events-minor.json`.
  Every other person or event is in `people.json` or `events.json`. Each entry is in exactly one
  file. The minor files have the same shapes (`{ people: Person[] }`, `{ events: TimelineEvent[] }`)
  and the same order rule.
- `core.json` → `minor` lists the ids in the two minor files: `{ people: string[], events: string[] }`,
  each sorted byte-wise. This is the id → file lookup. It names only the ids that a view cannot
  find in the files it already loads. Every other id is in a file that the views showing it load
  first ([§9](#9-what-each-view-loads-and-when)).
- **When a minor file is fetched.** It is fetched only when one of these happens:
  - a view first reaches the zoom level at which it draws `minor` entries (each view sets its own
    threshold);
  - the page needs a minor id: a pinned URL, a link from a loaded row (parent, child, spouse,
    lineage path, event `people`, `partOf`, a passage), or a search;
  - the Genealogy view opens (it needs `people-minor.json` first, because descent chains run
    through minor people);
  - the reader chooses the "all" level of the Map's people picker.
- **Resolving an id.** To resolve any id, the page follows these steps, in order. Every file
  named here is in the reader's set ([§15](#15-sets-checklists-and-review-marks)).
  1. Replace it through `core.redirects` if it is a former id.
  2. Look it up in the tables already loaded.
  3. If it is in `core.minor.people` or `core.minor.events`, fetch that file (once) and look again.
  4. Otherwise the id is not shown by this view: the page says so and fetches nothing more.
     Chapter ids are always found at step 2, because `chapters.json` is loaded first by every view
     that can show a chapter.
- **Search.** `minor` holds ids, not names. When a search box first gets input, the page fetches
  both minor files, so it can match names and open the hit.
- **Curves need no minor file.** A refersTo item carries `at` (the date it lands on, copied by
  the compile step), and a fulfilment carries `when`, so the time charts draw every curve without
  fetching minor events. Hovering or opening a minor target resolves its id as above.

A file can be split further later by adding files to the manifest. That is a `version` bump only
if an existing file loses rows.

The compile step empties `timeline/` before writing, so no stale bucket or body file is left
behind.

## 3. Manifest and cache busting

The `sets` layout is the first released version 3 shape. No published reader used the earlier
layout, so the manifest keeps version 3.

`manifest.json` is the only file with a fixed URL and no hash. The page fetches it with
`fetch(url, { cache: 'no-cache' })`, so it is revalidated on every visit (nginx serves
`/generated/` with `max-age=3600`). The page fetches every data file of the reader's set at
`/generated/timeline/<set>/<path>?v=<hash>`. The hash comes from the manifest, or from the
research index for bodies. File names stay stable, so git diffs stay readable. The query string
changes exactly when the bytes change.

```jsonc
{
  "format": "bibliamap-timeline",
  "version": 3,
  "languages": ["en", "it", "pt"],
  "passageBuckets": 32,
  "defaultSet": "all",
  "sets": {
    "all": {
      "dataHash": "9c1e0f2a7b3d4c55",      // hash of the sorted "path:hash" lines of `files`
      "counts": { "regions": 30, "places": 300, "groups": 150, "territories": 200, "people": 3000,
                  "lineages": 20, "events": 2000, "journeys": 100, "prophecies": 150,
                  "fulfilments": 350, "books": 66, "chapters": 1189, "articles": 200 },
      "files": {                            // every file of the set except article bodies
        "core.json":          { "hash": "3f9a2c1b7d4e8a01", "bytes": 301234 },
        "chapters.json":      { "hash": "…", "bytes": 0 },
        "passages/00.json":   { "hash": "…", "bytes": 0 },
        "research/index.json":{ "hash": "…", "bytes": 0 }
        // …
      }
    },
    "checked": { "dataHash": "…", "counts": { /* same keys */ }, "files": { /* same paths */ } }
  },
  "checklists": { "hash": "…", "bytes": 0 }   // checklists.json (§15)
}
```

- `hash` is the first 16 lowercase hex characters of the SHA-256 of the file's bytes. `bytes` is
  the uncompressed size.
- In each set, `files` keys are paths relative to the set folder (`timeline/<set>/`), with `/`
  separators and sorted byte-wise. Both sets list the same paths. Every passage bucket is listed,
  including an empty one (`{"byEntry":{}}`). `counts` counts that set's rows. In `checked`, `books`
  is always 66 and `chapters` always 1,189.
- Article bodies are listed in each set's `research/index.json`. They are not listed here, which
  keeps the manifest small. The index's own hash changes whenever a body changes.
- `dataHash` identifies one set, for example as a cache key for the page's own memo. It is the
  first 16 hex characters of the SHA-256 of the lines `"<path>:<hash>\n"`, one per entry of that
  set's `files`, in key order.
- No `generatedAt` is stored: a timestamp would change the manifest on every run.
- The page refuses a manifest whose `format` is not `bibliamap-timeline` or whose `version` it
  does not know, and shows "timeline data out of date, reload".

## 4. Shared value shapes

### Text

```ts
LangText = { en: string, it?: string, pt?: string }
```

`en` is required and non-empty. The page shows `text[lang] ?? text.en`. Aliases are plain
strings in any language (`["Abram", "Abramo"]`), used only for search.

### Sources

```ts
Source = { cite: string, url?: string, verses?: VerseRange[] }
```

`cite` is the citation as written (`"it-1 p. 460"`, `"Jer 25:1"`). `url` is present only when
the source gives one. It is always `https:`. When the whole `cite` parses as a Bible reference
under the [reference grammar](data-model.md#bible-references-refs-and-anywhere-a-verse-is-cited-in-a-check),
`verses` holds its ranges, so the page can link to the verse. Otherwise `verses` is omitted.
`sources` is always the **effective** list after the fallback rule (record → container → file
`[defaults]` → none), in source order.

### Verse ranges

`VerseRange = [start, end]`: inclusive verse ids `BBCCCVVV` as integers. Verse `000` means the
whole chapter: `[19090000, 19090000]` is Psalm 90, and `[6001000, 6024000]` is Joshua 1–24. Every
`refs` field is a `VerseRange[]` in source order. A single verse is `[24025001, 24025001]`.

### Dates

Years are **astronomical** integers: `1` = 1 CE, `0` = 1 BCE, `-606` = 607 BCE. The number of
years between two dates is a plain subtraction.

```ts
Instant = { lo: number | null, hi: number | null, q: Qualifier, p: Precision,
            label?, chronology?, confidence?, sources?, alt? }
Span    = { from: Instant | null, to: Instant | null,
            label?, chronology?, confidence?, sources?, alt? }
When    = Instant | Span          // a Span is the one with a `from` key
```

| Key | Meaning |
| --- | --- |
| `lo`, `hi` | Earliest and latest year of the moment. `null` is an open side. For `exact` and `circa`, `lo === hi`. |
| `q` | `exact` \| `circa` \| `before` (`lo` is `null`) \| `after` (`hi` is `null`) \| `between` (a window). |
| `p` | `year` \| `decade` \| `century`: how wide to draw the fuzz. Always present (default `year`). |
| `from`, `to` | Ends of a period. `null` means unknown or open. Each end is an `Instant` and may carry its own `alt`. |
| `label?` | `LangText`, such as "4th year of Jehoiakim" or "Nisan 14". |
| `chronology?` | `"secular"` only. If omitted, the date follows the JW chronology. |
| `confidence?`, `sources?` | Present only when the source gives **the date itself** its own value. If omitted, read the containing record's values. |
| `alt?` | Other datings of the same thing: `AltDate[]`. These have the same shapes but no `alt`. Each carries its own `chronology?`, `confidence?` and `sources?`. The page draws only the main value and shows `alt` in the detail panel. |

`zone` (the extended-axis zone) is precomputed only on fulfilments. To find the zone of any
other year, the page compares the year with `axis.zones`. At a shared boundary the later zone applies
(100 is in `gap`, 1870 in `modern`). Draw years after 2050 at the end of `modern`.

### Record metadata

Every **entry** (a record with an `id`: region, place, group, territory, person, lineage, event,
journey, prophecy, fulfilment, book, chapter) has the keys below. A research article has all of
them except `confidence`.

| Key | Type | Meaning |
| --- | --- | --- |
| `confidence` | `high` \| `medium` \| `low` \| `unverified` | Effective value after the fallback rule. |
| `review` | `pending` \| `checked` | Effective value. It follows the same fallback rule as `confidence` (record → container → file `[defaults]`), and the default is `pending`. |
| `reviewedBy?` | string | Present only when the effective `review` is `checked` and a reviewer is recorded (record or fallback). |
| `contributedBy?` | `string[]` | Contributor ids (`c_` + 10 characters from a-z and 0-9). Present only when non-empty: the first non-empty list in the chain that gives `sources` (record → container, e.g. override → book). Identical in `all` and `checked`. |
| `sources` | `Source[]` | Effective list. |
| `unverifiedLinks` | number | Links removed from this entry in the `checked` set ([§15](#15-sets-checklists-and-review-marks)). Always `0` in `all`. |

Sub-assertions (periods, legs, routes, links, passages, refersTo items) carry `confidence`, and
`sources` where listed. They do not carry `review`: review is per entry.

### Small enums

| Name | Values |
| --- | --- |
| `Scope` | `bible` \| `world` |
| `Importance` | `major` \| `normal` \| `minor` (never missing; default `normal`) |
| `PaletteKey` | `c1` … `c12` |
| `Lang` | `en` \| `it` \| `pt` |

## 5. Ids

- **Entry ids** are kebab-case (`^[a-z0-9]+(-[a-z0-9]+)*$`), English, stable, and unique across
  **every** kind: regions, places, groups, territories, people, lineages, events, journeys,
  prophecies and fulfilments. Rows refer to other rows **only by id string**, never by array
  position.
- **Chapter ids** are `<book slug>-<chapter>`: `jeremiah-25`, `1-samuel-3`, `song-of-solomon-2`.
  Slugs are the English `slug` of `frontend/public/generated/<dataset>/books.json`, the same as
  [`bookSlugs.ts`](../../frontend/src/routing/bookSlugs.ts). Every book also has its `slug` in
  `core.json` → `books`. A chapter id must not equal an entry id. The compile step checks this
  ([§11](#11-checks-the-compile-step-adds)). Chapter ids and entry ids together form the
  namespace of URL pins (`/timeline?pin=jeremiah-25`).
- **Article ids** are kebab-case and English, and they are the name of the folder
  `data/research/<id>/`. They are a namespace of their own (pages under a separate route), so an
  article may share an id with an entry.
- **Redirects.** `core.json` → `redirects` maps every former id (`formerIds`) to the **current**
  id. Chains are already resolved. The page applies it to ids in URLs only. Ids inside the data
  are always current.
- **Book numbers** are 1–66. Verse ids are `BBCCCVVV`.

## 6. File shapes

Shapes are written in the TypeScript notation of `contract.ts`. "File order" means: source files
sorted by relative path, byte-wise, then entries in the order they appear in each file. Within
one year, file order is the order of events (see
[within a year](data-model.md#within-a-year)), so **array position is the tie-breaker** when two
rows sort equal.

### 6.1 `core.json`

```ts
{
  axis: { start: number, end: number, zones: Zone[] },
  redirects: Record<string, string>,
  minor: { people: string[], events: string[] },   // ids in the -minor files, sorted (§2.1)
  regions: Region[],      // file order = lane order
  groups: Group[],        // file order
  places: Place[],        // file order
  books: Book[],          // 66 rows, book 1 … 66
  lineages: Lineage[]     // file order
}
```

`Zone = { id: 'main'|'gap'|'modern'|'future', from: number|null, to: number|null,
scale: 'linear'|'break'|'ordinal' }`. The four zones are in left-to-right order, with the
constants of [the extended axis](data-model.md#the-extended-axis-modern-era-and-future).
`axis.start`/`axis.end` are the bounds of the `main` zone.

**Region**

| Key | Type | Notes |
| --- | --- | --- |
| `id`, `name` | string, `LangText` | |
| `short` | `LangText \| null` | Shorter name for narrow places (the Regions gutter, chips, contemporaries headings). The page shows `short ?? name`. |
| `aliases` | `string[]` | |
| `parent` | `string \| null` | |
| `top` | string | Derived: the top-level region (itself when `parent` is `null`). |
| `color` | `PaletteKey` | Effective ([§8](#colours)). |
| `lat`, `lon` | `number \| null` | Both or neither. |
| metadata | | `confidence`, `review`, `reviewedBy?`, `contributedBy?`, `sources` |

**Group**

| Key | Type | Notes |
| --- | --- | --- |
| `id`, `name` | | |
| `short` | `LangText \| null` | Shorter name for narrow views (a world power's band). The page shows `short ?? name`. |
| `aliases` | | |
| `kind` | `nation` \| `kingdom` \| `empire` \| `tribe` \| `dynasty` \| `sect` \| `congregation` \| `other` | |
| `scope`, `importance` | | Effective. |
| `parent` | `string \| null` | |
| `when` | `When \| null` | |
| `regions`, `places` | `string[]` | Resolved [where](#where). `places[0]`, if any, is the capital or seat. |
| `color` | `PaletteKey` | Effective. |
| `territories` | `string[]` | Derived: ids of its territories, ordered by start year. |
| `refs`, `tags` | `VerseRange[]`, `string[]` | |
| metadata | | |

**Place**

| Key | Type | Notes |
| --- | --- | --- |
| `id`, `name`, `aliases` | | |
| `kind` | `city` \| `mountain` \| `water` \| `island` \| `site` \| `area` | |
| `region` | string | Its one region. |
| `lat`, `lon` | `number \| null` | Both or neither. |
| `when` | `When \| null` | When it was inhabited. `null` means no limit is known. |
| `known` | `[number \| null, number \| null] \| null` | For a place of a world file without `when`: the first and the last year of the events and groups at it, whatever their review. An end is `null` when one of them is open there. The map draws the place around those years only. `null` for every other place. |
| `ended` | `{ event: string } \| { text: LangText } \| null` | How habitation ended. |
| `today` | `{ name: LangText \| null, state: 'inhabited'\|'ruins'\|'unknown'\|null } \| null` | |
| `importance` | | Map zoom level, default `normal`. |
| `refs` | `VerseRange[]` | |
| metadata | | |

**Book**

| Key | Type | Notes |
| --- | --- | --- |
| `book` | number | 1–66 |
| `slug` | string | English slug (see Ids). |
| `name` | `LangText` | |
| `chapters` | number | Chapter count of the book. |
| `written` | `When \| null` | Completion. `null` only if the book has no writing file. |
| `composed` | `When \| null` | |
| `writers` | `string[]` | Person ids. `[]` means an unnamed writer, or no data. |
| `writersLabel`, `placeName` | `LangText \| null` | |
| `regions`, `places` | `string[]` | Where it was written. |
| `refersTo` | `RefersTo[] \| null` | Book-level "time covered" ([§6.4](#64-chaptersjson)). |
| metadata | | |

**Lineage**

| Key | Type | Notes |
| --- | --- | --- |
| `id`, `title` | string, `LangText` | |
| `from`, `to` | string | Ancestor and descendant. |
| `through` | `string[]` | As written. |
| `path` | `string[]` | Derived: every person id from `from` to `to`, inclusive, in descending order ([§8](#lineage-path)). |
| `refs` | `VerseRange[]` | |
| metadata | | |

### 6.2 `events.json`

`{ events: Event[] }` in file order. The same shape and order apply to `events-minor.json`.

| Key | Type | Notes |
| --- | --- | --- |
| `id`, `title` | string, `LangText` | |
| `kind` | `event` \| `era` | |
| `short` | `LangText \| null` | Eras and texts only. |
| `scope`, `importance` | | Effective. |
| `when` | `When` | |
| `regions`, `places` | `string[]` | Resolved where. |
| `people`, `groups` | `string[]` | |
| `partOf` | `string \| null` | |
| `parts` | `string[]` | Derived: events whose `partOf` is this one, in file order. |
| `color` | `PaletteKey \| null` | Derived colour of the land ([§8](#colours)). |
| `refs`, `tags` | | |
| `summary` | `LangText` | What it is, in a sentence or two. Absent when not written. |
| `textKind` | `TextKind` | `manuscript` \| `version` \| `edition` \| `writer` \| `inscription` \| `find`: its place in the history of texts. Absent on every other event. |
| `finds` | `string[]` | The texts a find brought back. Absent when empty. |
| `foundBy` | `string[]` | Derived: the finds that name this text, in file order. Absent when empty. |
| metadata | | |

### 6.3 `people.json`

`{ people: Person[] }` in file order. The same shape and order apply to `people-minor.json`.

| Key | Type | Notes |
| --- | --- | --- |
| `id`, `name`, `aliases` | | |
| `short` | `LangText \| null` | The name without a parenthesis the context gives (a king in his kingdom's row on the Regions view). The page shows `short ?? name` there only. |
| `sex` | `'male' \| 'female' \| null` | `null` when unknown. |
| `scope`, `importance` | | Effective. |
| `roles` | `PersonRole[]` | As written, in order. `[]` when none. |
| `color` | `PaletteKey \| 'neutral'` | Derived from `roles[0]` ([§8](#colours)). |
| `born`, `died` | `Instant \| null` | |
| `region` | `string \| null` | Home lane ([§8](#people)). |
| `periods` | `Period[]` | Written periods in source order, then periods derived from journeys. |
| `parents` | `{ person, kind: 'blood'\|'legal', label: LangText\|null, confidence, sources }[]` | |
| `ancestors` | `{ person, kind, label: LangText\|null, refs, confidence, sources }[]` | Descent across unrecorded generations. |
| `children` | `{ person, kind, label: LangText\|null }[]` | Derived reverse of `parents`. |
| `descendants` | `{ person, kind, label: LangText\|null }[]` | Derived reverse of `ancestors`. |
| `spouses` | `string[]` | Made symmetric. |
| `relations` | `{ person, kind, label: LangText\|null, confidence, sources }[]` | As written: "this person is the `kind` of `person`". |
| `relatedFrom` | `{ person, kind, label: LangText\|null }[]` | Derived reverse: "`person` is the `kind` of this person". |
| `groups` | `string[]` | |
| `tags` | `string[]` | Free text, for search and display only. Tags never drive colour. |
| `refs` | `VerseRange[]` | |
| `writings` | `number[]` | Derived: book numbers, ascending. |
| `lineages` | `string[]` | Derived: lineages whose `path` contains this person. |
| metadata | | |

`relations[].kind`: `sibling` \| `relative` \| `companion` \| `disciple` \| `successor` \|
`servant` \| `opponent`.

`PersonRole`: `patriarch` \| `judge` \| `king` \| `queen` \| `prophet` \| `priest` \| `apostle` \|
`disciple` \| `ruler` (a foreign ruler).

A link `label` describes the tie as written on the child's entry ("son-in-law of Heli", "heir of
Mahlon"). `children` and `descendants` carry the same label as the link they reverse.

**Period**

| Key | Type | Notes |
| --- | --- | --- |
| `regions`, `places` | `string[]` | Resolved where. |
| `when` | `When` | |
| `role` | `lived` \| `reigned` \| `judged` \| `prophesied` \| `served` \| `ministered` \| `governed` \| `led` \| `exiled` \| `imprisoned` \| `travelled` | |
| `of` | `string \| null` | Group whose office it is. |
| `label` | `LangText \| null` | For a derived period, this is the journey's title. |
| `journey` | `string \| null` | Set only on periods derived from a journey. |
| `confidence`, `sources` | | |

### 6.4 `chapters.json`

`{ chapters: Chapter[] }`: all 1,189 chapters in canonical order. A missing chapter is a compile
error.

| Key | Type | Notes |
| --- | --- | --- |
| `id` | string | `jeremiah-25` |
| `book`, `chapter` | number | |
| `written` | `When \| null` | Where the chapter is drawn. `null` only in `checked`, for a chapter whose writing data is not checked ([§15](#15-sets-checklists-and-review-marks)). |
| `writtenFrom` | `chapter` \| `composed` \| `book` \| `null` | Origin of `written` ([§8](#chapters)). `null` exactly when `written` is. |
| `writers` | `string[]` | |
| `writersLabel`, `placeName` | `LangText \| null` | |
| `regions`, `places` | `string[]` | |
| `refersTo` | `RefersTo[] \| null` | `null` means unresearched, or every target was removed in `checked`. An explicit `[]` means the writing itself is the event. A nonempty list means one curve per item. |
| `prophecies` | `string[]` | Prophecies whose `chapters` include this one, in file order. |
| `sections` | `Section[]` | In verse order. |
| metadata | | |

**RefersTo item.** `target` is the discriminator.

| Key | Present for | Type |
| --- | --- | --- |
| `target` | all | `event` \| `person` \| `period` \| `future` |
| `event` | `event` | string |
| `person` | `person` | string |
| `when` | `person`, `period` | `When \| null` for `person` (`null` means the whole life). `When` for `period`. |
| `regions`, `places` | `period` | `string[]` |
| `at` | all | `When \| null`: derived, the date the curve lands on. It is the event's `when`, or the person item's `when`. A person item with `when: null` gets a span from the person's `born` to `died` (`null` if both are unknown). A period item gets its own `when`. A `future` item gets `null`. |
| `mode` | all | `narrates` \| `recalls` \| `foretells` \| `null` |
| `forward` | all | `boolean \| null`: derived ([§8](#forward)) |
| `label` | all | `LangText \| null` |
| `refs` | all | `VerseRange[]`. Empty means the whole chapter. |
| `prophecy?` | all | Id of a prophecy that already draws this curve. When the prophecy lane is on, the page skips the item. |
| `confidence`, `sources` | all | |

**Section.** `{ verses: [from, to], …only the keys that differ from the resolved chapter }`. The
keys a section may carry are `written`, `writtenFrom`, `writers`, `writersLabel`, `regions`,
`places`, `placeName`, `refersTo`, `confidence`, `sources`, `review`, `reviewedBy` and
`contributedBy`. `from` and
`to` are verse numbers. A reader inherits omitted keys from the chapter, then ignores any
inherited `reviewedBy` if the section's effective `review` is `pending`. The compiler omits
`reviewedBy` on every pending chapter, section or entry. A key that is
present has the same type as on the chapter, so `writersLabel`, `placeName` and `refersTo` may be
`null` when the section clears the chapter's value. This is the one exception to the presence
rule.

### 6.5 `prophecies.json`

`{ prophecies: Prophecy[] }` in file order.

| Key | Type | Notes |
| --- | --- | --- |
| `id`, `title` | | |
| `refs` | `VerseRange[]` | The first one decides where curves start. |
| `chapters` | `string[]` | Chapter ids covered by `refs`, in order, without repeats. Curves start at `chapters[0]`. |
| `spoken` | `When \| null` | Always filled in `all`. In `checked` it is `null` when it would come from a chapter whose `written` is `null`. |
| `spokenFrom` | `prophecy` \| `chapter` \| `composed` \| `book` \| `null` | `null` exactly when `spoken` is. |
| `by` | `string[]` | |
| `regions`, `places` | `string[]` | |
| `importance`, `tags` | | |
| `fulfilments` | `Fulfilment[]` | In file order. |
| metadata | | |

**Fulfilment** (an entry, so it has its own metadata, which falls back to the prophecy's values)

| Key | Type | Notes |
| --- | --- | --- |
| `id` | string | |
| `kind` | `literal` \| `partial` \| `major` \| `type` \| `antitype` | |
| `event` | `string \| null` | |
| `when` | `When \| null` | A copy of the event's date when `event` is set. `null` only when `future`. |
| `future` | boolean | |
| `order` | `number \| null` | Only with `future`. `null` means unordered (drawn last). |
| `zone`, `zoneEnd` | `ZoneId`, `ZoneId \| null` | [Extended axis](data-model.md#the-extended-axis-modern-era-and-future). |
| `beforeWriting` | boolean | A `type` dated before the prophecy was given. |
| `extends` | `string \| null` | |
| `extendedBy` | `string[]` | Derived reverse, in file order. |
| `label` | `LangText \| null` | |
| `people`, `groups`, `regions`, `places` | `string[]` | Those given on the fulfilment, together with the event's own when `event` is set: given ones first, then the event's, without repeats. |
| `refs` | `VerseRange[]` | |
| metadata | | |

### 6.6 `territories.json`

`{ territories: Territory[] }`, ordered by group in file order of `groups`, then by start year.

| Key | Type | Notes |
| --- | --- | --- |
| `id` | string | |
| `group` | string | |
| `name` | `LangText` | `label` if given, else the group's name. |
| `when` | `When` | |
| `within` | `string[]` | Outer territories this one divides. |
| `divisions` | `string[]` | Derived reverse of `within`, in this file's order. |
| `importance` | | Default `normal`. |
| `color` | `PaletteKey` | The group's effective colour. |
| `bbox` | `[west, south, east, north]` | Of the simplified polygons. |
| `polygons` | `Position[][][]` | Polygons → rings → `[lon, lat]`. Ring 0 is the outer ring (counter-clockwise), and the rings after it are holes (clockwise). Rings are **open**: the first position is not repeated. |
| metadata | | The page draws a dashed edge when `confidence` is `low` or `unverified`. |

Simplification: Douglas–Peucker with a tolerance of 0.005° (about 500 m), with coordinates rounded
to 3 decimals. Keep a three-position ring as written. For rings with four or more distinct positions,
keep the original ring if simplification would leave fewer than four. Drop a hole if rounding
leaves fewer than three distinct positions. An inline `points` outline is one polygon with one ring.

### 6.7 `journeys.json`

`{ journeys: Journey[] }` in file order.

| Key | Type | Notes |
| --- | --- | --- |
| `id`, `title` | | |
| `people` | `string[]` | Travellers. The journey is listed under `people[0]`. |
| `when` | `When` | |
| `color` | `PaletteKey` | Effective. |
| `importance` | | |
| `stops` | `string[]` | Derived: place ids in travel order (`legs[0].from`, then each leg's `to`). |
| `distanceKm` | `number \| null` | Sum of the legs. `null` if any leg is `null`. |
| `legs` | `Leg[]` | Travel order. |
| `refs` | `VerseRange[]` | |
| metadata | | |

**Leg**

| Key | Type | Notes |
| --- | --- | --- |
| `from`, `to` | string | Place ids. |
| `by` | `land` \| `sea` \| `river` \| `unknown` | |
| `when` | `When \| null` | |
| `days` | `number \| null` | Only when a source gives it. |
| `people` | `string[]` | Effective travellers on this leg ([§8](#journeys)). |
| `via` | `string[]` | Places named as passed. |
| `route` | `{ points: Position[], confidence, sources } \| null` | The supposed way between the endpoints. |
| `path` | `Position[] \| null` | Derived: the line to draw ([§8](#journeys)). |
| `supposed` | boolean | `true` when `path` follows a `route`. Draw it as supposed. |
| `distanceKm` | `number \| null` | Derived. |
| `refs` | `VerseRange[]` | |
| `label` | `LangText \| null` | |
| `confidence`, `sources` | | |

### 6.8 `passages/<bb>.json`

`{ byEntry: Record<string, Passage[]> }`. The keys are ids of people, events and groups that have at
least one passage. A missing key means none.

**Bucket of an id.** `bb` is two lowercase hex digits: `FNV-1a-32(utf8(id)) mod
manifest.passageBuckets`, with offset basis `0x811c9dc5` and prime `0x01000193`, and 32-bit
wrap-around multiplication. Test vectors (32 buckets):

| id | FNV-1a 32 | bucket |
| --- | --- | --- |
| `abraham` | `0xd21a12ff` | `1f` |
| `fall-of-jerusalem` | `0x91befc35` | `15` |
| `jesus` | `0x50c52b9d` | `1d` |
| `paul` | `0x66895c93` | `13` |
| `babylonian-empire` | `0x18eb66bd` | `1d` |

**Passage**

| Key | Type | Notes |
| --- | --- | --- |
| `mode` | `narrates` \| `speaks` \| `recalls` \| `foretells` \| `wrote` | The five groups of the panel. `wrote` is "written by". |
| `refs` | `VerseRange[]` | Never empty. |
| `from` | `refs` \| `passage` \| `refersTo` \| `prophecy` \| `writer` | Where it was gathered ([§8](#passages)). |
| `chapter` | `string \| null` | The chapter whose mark "In the chart" lights up, for `refersTo` items. Otherwise `null`. |
| `prophecy`, `fulfilment` | `string \| null` | Set for `from: "prophecy"`. |
| `label` | `LangText \| null` | |
| `confidence` | | |
| `sources` | `Source[]` | |

Order within an entry: by `mode` in the order above, then by `refs[0][0]` ascending, then by
`from` in the order above.

### 6.9 Research: see [§7](#7-research-articles).

## 7. Research articles

Source: `data/research/<id>/meta.toml` (`id`, `title`, `summary`, `about`, `refs`, `updated`,
`sources`, `review`) and `it.md`, `en.md`, `pt.md`. Any of the bodies may be missing. Italian is
usually written first. `title` and `summary` follow the text rule (`en` required). Only the body
may exist in Italian alone.

### `research/index.json`

```ts
{
  articles: ArticleSummary[],                         // newest first: `updated` desc, then id asc
  byEntry: Record<string, string[]>,                  // entry or chapter id → article ids, newest first
  entries: Record<string, { kind: EntryKind, name: LangText }>  // every id named in any `about`
}
```

**ArticleSummary**

| Key | Type | Notes |
| --- | --- | --- |
| `id` | string | |
| `title`, `summary` | `LangText` | |
| `about` | `string[]` | Entry ids or chapter ids, as written, with redirects applied. |
| `refs` | `VerseRange[]` | |
| `updated` | string | `YYYY-MM-DD`. |
| `bodies` | `{ it?: BodyFile, en?: BodyFile, pt?: BodyFile }` | One key per body that exists. Each `BodyFile = { hash, bytes }`, and the file is `research/<id>.<lang>.json`. At least one key is present. |
| `review`, `reviewedBy?`, `contributedBy?`, `sources`, `unverifiedLinks` | | From `meta.toml`; `contributedBy` is the article's own list, omitted when empty; `unverifiedLinks` as in [§15](#15-sets-checklists-and-review-marks) (`review` default `pending`). There is no `confidence`: `meta.toml` has none, and an article argues rather than asserts. |

`entries` lets the Research view name and link every related entry without loading
`people.json` or `events.json`. `EntryKind`: `region` \| `place` \| `group` \| `territory` \|
`person` \| `lineage` \| `event` \| `journey` \| `prophecy` \| `fulfilment` \| `chapter`. A
chapter's `name` is the book name and number (`{ en: "Jeremiah 25", it: "Geremia 25" }`).

**Which body to show.** The page shows the reader's language if it is in `bodies`. Otherwise it
shows the first of `it`, `en`, `pt` that exists, with a notice that the article is not yet
available in the reader's language. The notice is written in the reader's language and names the
language shown. This is the only place where `en` is not the fallback.

### `research/<id>.<lang>.json`: the body

`{ id: string, lang: Lang, blocks: Block[] }`. The body is a **block tree**, not HTML. Every
string in it is plain text, which the page renders as React text nodes. No HTML string exists
anywhere in the output, so there is nothing to sanitise and nothing to inject.

```ts
Block =
  | { type: 'heading', level: 2 | 3 | 4, anchor: string, children: Inline[] }
  | { type: 'paragraph', children: Inline[] }
  | { type: 'list', ordered: boolean, start: number | null, items: Block[][] }
  | { type: 'quote', children: Block[] }
  | { type: 'table', align: ('left'|'center'|'right'|null)[], head: Inline[][], rows: Inline[][][] }
  | { type: 'rule' }

Inline =
  | string                                                     // plain text
  | { type: 'emphasis' | 'strong', children: Inline[] }
  | { type: 'code', text: string }
  | { type: 'break' }
  | { type: 'link', href: string, host: string, children: Inline[] }   // external, https only
  | { type: 'entry', id: string, kind: EntryKind, children: Inline[] } // a timeline entry or chapter
  | { type: 'verse', refs: VerseRange[], children: Inline[] }          // a Bible reference
```

Markdown accepted by the compile step (CommonMark plus GFM tables):

| Markdown | Becomes |
| --- | --- |
| `##`, `###`, `####` | `heading`, level 2–4. `anchor` is a kebab-case slug of the text, unique in the article (`-2`, `-3` … added). `#` is an error (the title comes from `meta.toml`), and `#####` or deeper is read as level 4. |
| paragraphs, `*em*`, `**strong**`, `` `code` ``, hard line breaks | as named |
| `-` / `1.` lists, `>` quotes, `---`, GFM tables | `list`, `quote`, `rule`, `table` |
| `[text](https://…)` | `link`. `host` is the URL's host (`wol.jw.org`), so the page can show where it goes. Any scheme other than `https:` is an error. |
| `[[id]]`, `[[id\|text]]` | `entry`. The id may be an entry id, a former id (redirected, with a warning) or a chapter id. Without `\|text`, `children` is the entry's name in the body's language (falling back to `en`). |
| `[[Jer 25:11-12]]`, `[[Ger 25:11\|text]]` | `verse`. A bracket that is not an id is parsed with the reference grammar. Without `\|text`, `children` is the reference as written. |
| anything else: raw HTML, images, footnotes, code blocks, `[[x]]` that is neither an id nor a reference | compile **error**, naming the file and line |

A Bible reference written in plain prose (`Ger 25:11` without brackets) stays plain text. Only
`[[…]]` makes a verse link.

## 8. What is derived and how

### Where

`regions` = the regions given, followed by the region of each place given that is not already
listed, without repeats. `places` = the places as given. This applies to periods, events, groups,
fulfilments, refersTo `period` items, books, chapters and prophecies.

### Defaults and fallbacks

`scope` (default `bible`) and `importance` (default `normal`) are never missing. Effective
`confidence`, `review`, `reviewedBy` and `sources` follow the rule in
[assertion metadata](data-model.md#assertion-metadata-confidence-sources-notes). That includes the
writing-file exception: overrides take only the file's `[defaults]`, not the book's values.

### Colours

The palette is `c1` … `c12`. Colours are assigned in the compile step, not by the page.

- **Regions.** Use the region's own `color`, else the parent's effective colour. A top-level region
  without a colour takes the next key, in lane order, from the keys that no top-level region has
  chosen. Once every key is taken, assignment cycles from `c1`.
- **Groups.** Use the group's own colour, else the parent group's colour, else the colour of the
  top-level region of `regions[0]`. A group with none of these takes a key the same way, counting
  over such groups in file order.
- **Journeys.** Use the journey's own colour, else the same scheme over journeys in file order.
- **Territories** take their group's colour.
- **Events.** A `world` event with `groups` takes the colour of its first group. Otherwise an event
  takes the colour of the **top-level** region of `regions[0]`. With no region, the colour is
  `null`.

- **People** take the colour of their first role (`roles[0]`) from this fixed table. A person with
  no role takes `neutral`, which the design system draws as ink.

  | Role | Key | | Role | Key |
  | --- | --- | --- | --- | --- |
  | `patriarch` | `c1` | | `priest` | `c5` |
  | `judge` | `c2` | | `apostle` | `c6` |
  | `king` | `c3` | | `disciple` | `c7` |
  | `queen` | `c3` | | `ruler` | `c8` |
  | `prophet` | `c4` | | (none) | `neutral` |

  `queen` shares `king`'s key because both are royalty on the same scale. Palette keys name
  colours, not meanings: the same key may appear on the land scale and on the role scale, and each
  legend says which scale it shows.

Chapter colours (by section of the Bible) are presentation. The page derives them from `book`.
The shape of a person's bar (reigned, prophesied …) comes from the period `role`.

### Chapters

The cascade of [writings](data-model.md#resolving-a-chapter-cascade) is applied. `written` and
`writtenFrom` come from the first of these that exists:

1. an override's `written` (`chapter`);
2. the book's `composed` as a `between` instant from `composed.from.lo` to `composed.to.hi`
   (`composed`);
3. the book's `written` (`book`).

Sections are attached as in [sections](data-model.md#sections-below-chapter-level).

### Forward

Each refersTo item gets `forward`:

- A `future` target is `true`.
- For every other target, let **S** be the target's start and **W** the chapter's `written`
  (section's `written` for items of a section). The target's start is the event's `when`, the
  `when` of a person or period item, or the person's `born` when `when` is `null`.
  - For an instant, S is (`lo`, `hi`). For a span, S is `from` (`lo`, `hi`). If `from` is `null`,
    S is (`null`, `to.hi`).
  - W is (`lo`, `hi`) for an instant, and (`from.lo`, `to.hi`) for a span.
- The result is `true` if `S.lo > W.hi`, `false` if `S.hi <= W.lo`, and `null` otherwise. Any
  comparison with `null` is unknown.

### Prophecy tag on refersTo

An item with `target: "event"` in chapter C gets `prophecy: P` when P's `chapters` contain C and
one of P's fulfilments has `event` equal to the item's event. When several prophecies match, the
first in file order wins.

### Prophecies and fulfilments

`chapters` come from `refs` (each range covers its chapters; a whole-chapter id covers that
chapter). `spoken` is the prophecy's own date (`spokenFrom: "prophecy"`), or else the
`written` of `chapters[0]` with that chapter's `writtenFrom`. A fulfilment with `event` copies the
event's `when`. `zone` is the zone of the start year, or of the end year when the start is open.
`zoneEnd` is set only when the end falls in another zone. A future fulfilment is in zone `future`.
`beforeWriting` is `true` for a `type` whose end is before `spoken` starts. `extendedBy` is the
reverse of `extends`.

### People

- `children`, `descendants`, `relatedFrom` are the reverse lists, ordered by person file order.
- `spouses` is made symmetric (the union of both sides), in person file order.
- `writings` are the books in which the person is a writer at book, chapter or section level.
- `region` is the given home lane. If none is given, it is the first region of the longest
  period, where length is `to.hi − from.lo` with the known bounds. An instant counts as length
  0, and a period with an open side counts as length 0. Ties go to the earlier period. A person
  with no periods gets the first region of their first writing's chapter, else `null`.
- **Periods from journeys.** For each journey and each traveller, the compile step adds one period
  with `role: "travelled"`, `journey` set to the journey id, and `label` set to the journey title.
  Its `places` are the stops of the legs that traveller is on, in order and without repeats, and
  its `regions` come from those places. Its `when` runs from the start of the first of those legs
  to the end of the last, when every one of them has a `when`. Otherwise the period takes the
  journey's `when`. Its `confidence` and `sources` are the journey's.
- `lineages` lists the lineages whose `path` contains the person.

### Lineage path

The path starts at `to` and goes up, through each `through` in reverse order, to `from`. Each
step is the shortest chain over `parents` and `ancestors` links. When several chains are equally
short, the one whose links come first in the people's source order wins. The list is then
reversed, so it reads from the ancestor down.

### Journeys

- **Effective travellers** of a leg: the leg's `people` if written, else the journey's `people`.
  A leg's `people` applies to that leg only.
- **`path`**: `from`, then the route points (if `route`) or else the coordinates of `via` places
  that have them, then `to`. It is `null` when `from` or `to` has no coordinates.
- **`distanceKm`**: the great-circle (haversine, R = 6371.0088 km) length of `path`, rounded to a
  whole km. It is `null` when `path` is `null`. A journey's `distanceKm` is the sum of its legs.

### Passages

Gathered for every person, event and group, with `refs` resolved:

| `from` | Gives | For |
| --- | --- | --- |
| `refs` | `narrates`, the entry's own `refs` | person, event, group |
| `passage` | the item's own `mode` | person, event |
| `refersTo` | the item's `mode` (`null` → `narrates`). Its `refs`, or the whole chapter when `refs` is empty. `chapter` = the chapter id. | person (`person` items), event (`event` items) |
| `prophecy` | `foretells`, the prophecy's `refs` | event (a fulfilment's `event`), person (a fulfilment's `people`), group (a fulfilment's `groups`) |
| `writer` | `wrote`. Whole-chapter ranges for the chapters the person wrote (book, chapter or section level; sections give their verse range), with consecutive chapters merged into one range per run. | person |

Items that are identical in every key are kept once.

### Territories, regions, events, groups

`divisions`, `top`, `parts` and `territories` are the reverse or upward lookups described in
[§6](#6-file-shapes).

### Redirects

Every `formerIds` value maps to its entry's current id.

## 9. What each view loads, and when

"First" means fetched in parallel before the first paint of the view. "Later" means fetched after
the first paint (idle) or on the action named. `manifest.json` always comes before everything
else. Files are shared across views, so a file loaded by one view is reused by the next. In every
view, a minor file is also fetched whenever an id resolves to it ([§2.1](#21-minor-entries-and-resolving-an-id)).

| View | First | Later |
| --- | --- | --- |
| **Written → refers to** (Main) | `core`, `chapters`, `events`, `people`, `prophecies` | `events-minor` and `people-minor` (on zooming in to the minor level); `research/index` (idle); the passage bucket of the selected entry (on selection) |
| **Regions** | `core`, `people`, `events`, `chapters` | `people-minor` (idle, so "All people" lists everyone; at once when zoomed in); `events-minor` (on zooming in); `research/index` (idle); passage bucket (on selection) |
| **Map** | `core`, `territories`, `journeys`, `people`, `events` | `people-minor` (people picker set to "all"); `events-minor` (on zooming in); `research/index` (idle); passage bucket (on selection) |
| **Spiral** | `core`, `events`, `chapters`, `people` | none (the Spiral draws no minor entries) |
| **Prophecies** | `core`, `prophecies`, `chapters`, `events` | `people` and `research/index` (idle) |
| **Research** | `core`, `research/index` | the body of the selected article in the chosen language (on selection) |
| **Genealogy** | `core`, `people`, `people-minor` | `research/index` (idle); passage bucket (on selection) |

What each view reads, so that no view needs anything outside its files:

- **Main**: chapters (`written`, `writtenFrom`, `refersTo`, `prophecies`, `sections`), events
  (bands of eras, Bible and world rows, `color`), people (rows by `importance`, `born`, `died`,
  `color` from `roles`, `parents`/`spouses` for ordering), prophecies (lane, curves), groups
  (world powers), axis zones. Curves use `refersTo[].at`, so minor targets need no fetch. "Who speaks of it" is computed from `chapters[].refersTo` and `prophecies`.
- **Regions**: regions (lanes, `top`, collapse), people `periods` (bars per lane, `role` for the
  bar shape), events, eras (`short` for the period strip), chapters (hover), groups.
- **Map**: places (`lat`/`lon`, `when`, `known`, `ended`, `today`, `importance`), territories
  (`polygons`, `within`/`divisions`, `color`, dashed by `confidence`), journeys (legs, `path`,
  `supposed`, `distanceKm`, `days`, `by`), people `periods` with places (where each person is in
  a year), regions `lat`/`lon`.
- **Spiral**: events and eras, chapters (by book), people life spans.
- **Prophecies**: prophecies, fulfilments (`zone`, `order`, `extends`, `beforeWriting`),
  chapters, events (dates of the fulfilment events are already copied), books (names), people
  (writers and the people named in `by`).
- **Research**: `research/index` (list, kinds via `entries[*].kind`, related entries) and
  bodies.
- **Genealogy**: people from both files (`sex` for the node shape, `parents`, `ancestors`,
  `children`, `descendants` with `kind` and `label`, `spouses`, `relations`, `importance`),
  lineages (`path`).

## 10. Size estimates

For about 3,000 people, 2,000 events, 300 places, 200 territories, 100 journeys and 200
articles, plus 1,189 chapters, 66 books, about 150 groups, 150 prophecies with 350
fulfilments, and 20 lineages. "Raw" is the uncompressed JSON. "gz" is the gzip transfer size
(nginx serves pre-compressed `.gz`/`.br`, and brotli is about 15 % smaller). The figures scale
from the per-record sizes of `demo-data.json`, plus the new fields.

| File | Rows | Raw | gz |
| --- | --- | --- | --- |
| `manifest.json` | both sets | 5 KB | 2 KB |
| `checklists.json` | ~5,600 items in 12 lists | 1.5 MB | 232 KB |
| `core.json` | 30 regions, 150 groups, 300 places, 66 books, 20 lineages, 3,200 minor ids | 350 KB | 65 KB |
| `chapters.json` | 1,189 | 750 KB | 75 KB |
| `events.json` | 1,200 major/normal | 780 KB | 120 KB |
| `events-minor.json` | 800 minor | 480 KB | 75 KB |
| `people.json` | 600 major/normal (~1 KB each) | 600 KB | 95 KB |
| `people-minor.json` | 2,400 minor (~550 B each, mostly a name and parents) | 1.3 MB | 200 KB |
| `prophecies.json` | 150 / 350 | 250 KB | 40 KB |
| `territories.json` | 200 (~150 positions each) | 560 KB | 200 KB |
| `journeys.json` | 100 (~10 legs each) | 400 KB | 70 KB |
| `passages/*.json` | 32 buckets, ~5,200 entries | 3 MB in all, ~95 KB each | ~15 KB each |
| `research/index.json` | 200 articles | 300 KB | 60 KB |
| `research/<id>.<lang>.json` | ~450 files | 10–30 KB each | 4–10 KB each |

The split between minor and other entries is an assumption: most of the 3,000 people are
genealogy names marked `minor`, and about 40 % of events are minor.

First screen per view (gz, raw in brackets):

| View | Files | Size |
| --- | --- | --- |
| Main | core, chapters, events, people, prophecies | ~395 KB (2.7 MB) |
| Regions | core, people, events, chapters | ~355 KB (2.5 MB) |
| Map | core, territories, journeys, people, events | ~550 KB (2.7 MB) |
| Spiral | core, events, chapters, people | ~355 KB (2.5 MB) |
| Prophecies | core, prophecies, chapters, events | ~300 KB (2.1 MB) |
| Research | core, research/index | ~125 KB (650 KB) |
| Genealogy | core, people, people-minor | ~360 KB (2.25 MB) |

Zooming in to the minor level adds about 275 KB gz (both minor files) to the time charts.

The table is for the `all` set. The `checked` set has the same files, and every file is at most
the size of its `all` counterpart. `chapters.json` and the books in `core.json` keep all their
rows, with `null`s where data is unchecked. While little is checked, the `checked` files are a
small fraction of `all`, and in total the folder holds at most twice the `all` size.

## 11. Checks the compile step adds

These come on top of the validator ([data-model §5](data-model.md#5-validation)). Each one is an
error, so no output is written:

- an entry id equal to a chapter id;
- a chapter missing after the cascade (every one of the 1,189 must resolve);
- checklists and review marks: the checks listed in [§15](#15-sets-checklists-and-review-marks);
- research: `meta.toml` missing a field, an unknown id in `about` (entry, former id or chapter),
  a `title`/`summary` without `en`, no body at all, Markdown outside the table in [§7](#7-research-articles),
  a link that is not `https:`, a `[[…]]` that is neither an id nor a reference, two articles with
  the same id;
- a source `url` that is not `https:`.

A warning, not an error: a `[[former-id]]` in an article (it is redirected).

## 12. Differences from version 2

Field names are kept wherever the field existed. The changes are:

- **One file → several files** with a manifest ([§2](#2-files-and-the-split)), and `version: 3`.
  People and events are split by importance into a main file and a `-minor` file, and
  `core.minor` lists the minor ids.
- **refersTo items** gain `at`, the date the curve lands on.
- **People** gain `sex`, `roles` and `color`. Their `parents`, `ancestors`, `children` and
  `descendants` links gain `label`.
- **Text:** `{ en, it }` → `{ en, it?, pt? }`, with `en` required.
- **`sources`:** `string[]` → `Source[]` (`{ cite, url?, verses? }`).
- **`review` and `reviewedBy?`** on every entry.
- **`parents`: `string[]` → link objects** with `kind`, `confidence` and `sources`, because the
  Genealogy view draws blood and legal links differently. For the same reason, **`children`:
  `string[]` → `{ person, kind }[]`**.
- **`relations` items** gain `label`, `confidence` and `sources`.
- **`refersTo` items** gain `target` (a discriminator for TypeScript) and `sources`. `label` and
  `refs` are now always present (`null` and `[]`), and `when` on a person item is always present
  (`null` means the whole life).
- **New keys:** `aliases` everywhere a name exists. On regions: `top`, `color`. On groups:
  `aliases`, `color`, `territories`, `refs`, `tags`. On places: `aliases`, `when`, `known`,
  `ended`, `today`, `importance`, `refs`. On people: `ancestors`, `descendants`, `relatedFrom`, `lineages`.
  On periods: `journey`, `sources`. On events: `short`, `parts`, `color`. On fulfilments: `review`.
- **New collections:** `lineages` (in `core`), territories, journeys, passages, research.
- **`demo` and `note`** (in the demo file only) are not part of the contract.

## 13. Choices made here

Each line is a decision this document had to take, with its reason.

1. **Files by kind, with passages in 32 buckets**: the time charts need the same four lists at
   once, while passages are read one entry at a time and would be the largest single file.
2. **`places`, `groups`, `books` and `lineages` in `core.json`**: they are small and every view
   needs them to name and colour things.
3. **Stable file names + `?v=<hash>`** rather than hashed file names: the output is committed, so
   stable names keep git diffs readable.
4. **SHA-256, first 16 hex characters**: collisions are negligible, and the hash is short in URLs.
5. **No `generatedAt`; `dataHash` instead**: a timestamp would change the manifest on every run.
6. **Article bodies listed in the research index, not in the manifest**: this keeps the manifest
   small, and the index hash still changes when a body changes.
7. **FNV-1a 32 for bucketing**: it is trivial to write the same way in Rust and TypeScript, and the
   test vectors pin it down.
8. **Presence rule (`| null` always present, `?` omitted)**: it keeps version 2's "null means
   unknown" style, and limits optional keys to small value objects where omission saves the most
   bytes.
9. **Block tree, not sanitised HTML, for article bodies**: React renders it as text nodes, so no
   sanitiser is needed at runtime and the compile step rejects anything it cannot represent.
10. **Strict Markdown subset, errors on the rest**: an image, raw HTML or footnote with no place
    to go fails loudly instead of disappearing.
11. **Bible references in articles only inside `[[…]]`**: detecting abbreviations in prose
    (Italian `Is`, `Gv`, `Atti`) would give false links.
12. **Only `https:` links**: it closes the `javascript:` hole, and the cited sites (jw.org,
    wol.jw.org) are https.
13. **`about` may name chapters**: the Research view filters articles about chapters, and chapter
    ids are already stable URL pins. The owner confirmed this, and the research schema will accept
    them.
14. **Article ids in their own namespace**: articles live in folders under their own route. Tying
    them to entry ids would forbid an article named like the entry it discusses.
15. **Body fallback `reader's → it → en → pt` with a notice**: articles are written in Italian
    first. Every other text falls back to `en`.
16. **`notes` not exported**: data-model says they are not shown to readers, and they may hold
    unchecked drafts.
17. **Colours assigned by the compile step**, not the page: every view and every visit then show
    the same colour for the same power.
18. **Event colour from the top-level region of `regions[0]`**: data-model says "through the
    top-level region", and the first region is the main one.
19. **`parents` and `children` as objects**: the Genealogy view needs the kind of each link in
    both directions.
20. **`spouses` made symmetric; `relations` not mirrored but reversed into `relatedFrom`**:
    marriage is symmetric, while "servant of" is not.
21. **`refersTo.target` discriminator added**: TypeScript can then narrow the union without key
    sniffing. All v2 keys are kept.
22. **`forward` defined on bounds, `null` on overlap**: it never claims a direction the dates do not
    prove.
23. **`prophecy` tag only for event targets**: only an event id can be matched exactly against a
    fulfilment.
24. **One derived `travelled` period per traveller and journey**, not one per leg: it gives a bar
    per journey on the Regions lanes, while the Map draws the legs from `journeys.json`.
25. **A leg's `people` applies to that leg only**: "when the company changes" is read per leg,
    without carrying over to later legs.
26. **Leg `path` skips `via` places without coordinates, and `distanceKm` uses haversine with
    R = 6371.0088 km**: one exact rule, so both sides agree to the kilometre.
27. **Territories: Douglas–Peucker 0.005°, 3 decimals, open rings, RFC 7946 winding**: this keeps
    about 500 m of detail at a fraction of the size, and fixed winding lets any renderer fill holes
    correctly.
28. **Lineage `path` as the shortest chain, ties by source order**: `through` lists only forks,
    so a deterministic rule is needed in between.
29. **Home `region` by longest period, with open periods counting as 0**: data-model says
    "longest", and an open side has no length.
30. **Passages for groups too** (from `refs` and fulfilments): Main shows "verses and research"
    for a world power.
31. **`wrote` passages merged into chapter runs**: Moses' 187 chapters become five ranges.
32. **The extended axis stays in `data-model.md` §7**: it is a data rule (where a fulfilment
    lands) as much as an output rule, and other sections link to it there.
33. **Id → file lookup = two sorted lists of minor ids in `core.json`**, and nothing more: those
    are the only ids a view cannot find in its first files. The lists add about 15 KB gz to
    `core`. A full id → file map would add about 45 KB gz, and adding names for search would add
    about 35 KB gz. The minor rows are needed to open a hit anyway.
34. **Search fetches both minor files on first input**: matching needs names, and opening a hit
    needs the row.
35. **Genealogy loads `people-minor` first**: descent chains run through minor people, and a tree
    with silent gaps would mislead.
36. **`at` copied onto refersTo items**: curves to minor events can be drawn without fetching
    `events-minor`, as fulfilments already carry a copy of `when`.
37. **The role → colour table** (patriarch `c1`, judge `c2`, king and queen `c3`, prophet `c4`,
    priest `c5`, apostle `c6`, disciple `c7`, ruler `c8`, none `neutral`): one fixed key per role
    group, which leaves `c9`–`c12` free for future roles. Royalty shares one key.
38. **Link `label` repeated on the reversed links**: the Genealogy view shows the tie on whichever
    end is selected.
39. **Two full set folders rather than a `review` filter applied in the page**: the page never
    applies a rule, and the `checked` files stay small while little is checked.
40. **Required link → drop the record; optional link → `null`; list → remove the item**: this is
    the smallest rule that keeps every remaining id resolvable, and it runs to a fixed point.
41. **`unverifiedLinks` on every entry in both sets** (`0` in `all`): one shape for both sets,
    and the page says "N links not yet verified" without comparing sets.
42. **Derived reverse lists are recomputed, not counted**: a missing child is counted once, on the
    entry that wrote the link.
43. **Unchecked chapters keep their row with every writing field emptied**, not only the dates:
    writers, place and `refersTo` come from the same unchecked research.
44. **`checklists.json` outside the sets**: it serves the Research admin, and its `status`
    must see unchecked entries.
45. **Checklist `entry` falls back to the item's own `id`**: the CSV says that `id` is the id the
    entry takes, so a filled-in entry counts without editing the CSV twice. Only an entry of the
    list's kind counts (§15.2): in `places`, `debir` is the town, not the man.
46. **`needs_check` is `yes` or empty → boolean**: this matches the existing draft lists in
    `docs/timeline/checklists/`.
47. **`article:<id>` to name an article**: articles have their own id namespace
    ([choice 14](#13-choices-made-here)), and the prefix removes any ambiguity in checklists and
    review marks.
48. **One manifest for both sets, `version` kept at 3**: nothing has shipped yet, so the manifest
    shape can still change without a version bump.

## 14. Schema additions implemented

The source schema and validator now support these person and descent fields.

| TOML field | On | Type | Exported as |
| --- | --- | --- | --- |
| `sex` | `[[people]]` | `"male"` \| `"female"`, optional | `sex` (`null` when absent) |
| `label` | parent table in `parents` (`{ person = "…", kind = "legal", label = { en = "son-in-law of Heli", it = "…" } }`) | text, optional | `parents[].label`, `children[].label` |
| `label` | ancestor table in `ancestors` | text, optional | `ancestors[].label`, `descendants[].label` |
| `roles` | `[[people]]` | list from `patriarch`, `judge`, `king`, `queen`, `prophet`, `priest`, `apostle`, `disciple`, `ruler`; optional; an unknown value is an error | `roles` (`[]` when absent), and `color` |

When supplied, both descent labels follow the [shared text rules](data-model.md#text-in-three-languages).
Missing or blank English is an error. With English present, missing or blank Italian gives a warning.

The source schema and validator also support `review`/`reviewedBy`, Portuguese (`pt`) in text
tables and `{ cite, url }` sources. Chapter ids in a research article's `about` are a separate
planned addition.

`Group.short` (`LangText | null`, right after `name`) is an additive key; the contract version stays 3. It comes from the optional
`short` text on a `[[groups]]` entry ([data model](data-model.md#groups)), and the validator rejects one that is not shorter
than the name. `Region.short` is added the same way (right after `name`, from `[[regions]]`, [data model](data-model.md#regions)),
with the same check, and so is `Person.short` (right after `name`, from `[[people]]`).

`contributedBy` is an additive optional key on every entry, on a section (only when it differs from its chapter's) and on article metadata; the contract version stays 3. It lists the ids of the people whose submission produced the entry, and is omitted when empty.

## 15. Sets, checklists and review marks

### 15.1 Two sets: `all` and `checked`

The compile step writes the whole dataset twice, as two **sets** under `timeline/`:

| Set | Folder | Holds |
| --- | --- | --- |
| `all` | `timeline/all/` | Every entry, researched by AI and checked. |
| `checked` | `timeline/checked/` | Only entries whose effective `review` is `checked`, plus the structure below. |

Both sets have the same files, paths and shapes ([§2](#2-files-and-the-split), [§6](#6-file-shapes),
[§7](#7-research-articles)). The manifest lists both, each with its own `dataHash`, `counts` and
`files` ([§3](#3-manifest-and-cache-busting)).

**The reader's choice.** The default is `all`. The set is kept in the URL as `?set=checked`. If
`set` is absent or has any other value, the page uses `all`. Switching sets reloads the view's
files from the other folder. Ids are the same in both sets, so a pinned id stays pinned if the
entry exists in the new set. Otherwise the page says it is not yet verified.

**What `checked` holds.**

- **Always present (structure).** All regions, the 66 books and the 1,189 chapters, each carrying
  its own `review`. Structure rows are never dropped, but their links are filtered like any other.
- **A book whose effective `review` is `pending`** is present with `written: null`,
  `composed: null`, `writers: []`, `writersLabel: null`, `regions: []`, `places: []`,
  `placeName: null` and `refersTo: null`. `book`, `slug`, `name`, `chapters`, metadata and
  `unverifiedLinks` (`0`) are kept.
- **A chapter whose effective `review` is `pending`** is present with `written: null`,
  `writtenFrom: null`, `writers: []`, `writersLabel: null`, `regions: []`, `places: []`,
  `placeName: null`, `refersTo: null` and `sections: []`. `id`, `book`, `chapter`, `prophecies`
  (filtered) and metadata are kept. `unverifiedLinks` is `0`, because nothing is counted for a
  chapter that is blanked. A checked chapter drops its sections whose effective `review` is
  `pending` (each counted as a link).
- **Every other entry**: places, groups, territories, people, lineages, events, journeys,
  prophecies, fulfilments and research articles are present only when their effective `review` is
  `checked`. A checked fulfilment of an unchecked prophecy is absent, because fulfilments live
  inside their prophecy.
- `redirects` keeps only targets that are present. `core.minor` lists only the minor ids that are
  present.

**Link rule.** The `checked` set must be self-consistent: no id in it names an entry that is not
in it. After choosing the entries, the compile step applies these rules to every id-valued field
of every remaining record, and repeats until nothing changes:

| Field kind | Examples | When the target is absent |
| --- | --- | --- |
| item of an id list | `people`, `groups`, `places`, `spouses`, `via`, `about`, `prophecies`, `by`, `within`, `extendedBy` | The item is removed. |
| optional id (`string \| null`) | `partOf`, `parent`, `of`, `extends`, `Passage.chapter`/`prophecy`/`fulfilment`, `PlaceEnded.event` | It becomes `null`. `ended: { event }` becomes `ended: null`. |
| a sub-record that names one target | a parent, ancestor or relation link; a refersTo item; a period whose only place is absent and that has no region; a passage | The sub-record is removed. |
| a required id of an entry | `Territory.group`, a leg's `from`/`to`, a lineage's `from`/`to`/`path` members, `Fulfilment.event` | The **entry** is excluded from `checked` (the territory, the journey, the lineage, the fulfilment). Then the rules run again. |
| article body `entry` link | `{ type: 'entry', id }` | It is replaced by its `children` (plain text). |

Each removal or nulling of a link **written in the entry's own data** (including its
sub-records and, for an article, its body) adds 1 to the entry's **`unverifiedLinks`**. The page
says "N links not yet verified". Derived lists (`children`, `descendants`, `relatedFrom`, `parts`,
`divisions`, `territories`, `extendedBy`, `lineages`, `writings`) and derived values (`color`,
`region`, `stops`, `distanceKm`, `chapters`, passages, `research/index.byEntry` and `entries`)
are **recomputed** from the remaining data and do not count. Removing a sub-record counts 1, not
the links inside it. For an article, count each removed `about` item, then add the largest
number of body `entry` links replaced by text in any one language. Translations can repeat the
same links. In `all`, `unverifiedLinks` is always `0`.

A prophecy whose `spoken` would come from a chapter that is blanked gets `spoken: null`,
`spokenFrom: null`. Passages and the research index of `checked` are built only from `checked`
data.

### 15.2 Checklists

The owner's lists of everything to research.

**Source.** `data/checklists/<list>.csv`, one file per list. The expected lists are `people`,
`places`, `prophecies`, `prayers` and `events`. Any other file name is another list, whose name
is the file name without `.csv`, kebab-case. The files are RFC 4180 CSV in UTF-8, comma-separated,
with `"` quoting and this header exactly:

```text
id,name_en,name_it,name_pt,kind,first_ref,other_refs,what,needs_check,entry
```

| Column | Rule | Output |
| --- | --- | --- |
| `id` | English kebab-case, unique in its list. It is the id the timeline entry takes when the entry exists. | `id` |
| `name_en` | Required. | `name.en` |
| `name_it`, `name_pt` | Optional. Where the row has no Italian name, the compile step writes the entry's own. | `name.it?`, `name.pt?` |
| `kind` | Free text (`man`, `woman`, `angel`, `city` …), may be empty. | `kind` (`string \| null`) |
| `first_ref` | One Bible reference, may be empty. | `firstRef: VerseRange[]` |
| `other_refs` | References separated by `;`, may be empty. | `otherRefs: VerseRange[]` |
| `what` | Free text: who or what it is. May be empty. | `what` (`string \| null`) |
| `needs_check` | `yes` or empty. | `needsCheck: boolean` |
| `entry` | The id of the timeline entry (or chapter) that covers the item, or `article:<id>` for a research article. May be empty. | `entry`, `entryKind` |

**Effective `entry`.** It is the `entry` column if filled. Otherwise it is the item's `id`, if a
timeline entry with that id exists and is of the list's kind: a person in `people`; a place, region
or territory in `places`; an event or journey in `events`; a prophecy or fulfilment in `prophecies`;
any kind in the other lists. A town and a man can share a name (`debir`), so the id alone never links
one to the other. Otherwise there is none. Former ids are redirected.

**The `world-history` list** has no CSV. It holds the events, groups and places of `scope = "world"`
without `refs`, the ones the Bible does not tell, so they do not stand among the Bible's own entries
or lower their percentage. One that a CSV row links stays in that list.

**The `texts` list** has no CSV either. It holds every event with a `textKind`
([History of the texts](data-model.md#history-of-the-texts)), with or without `refs`.

**Status** (derived from the **`all`** data):

| `status` | When |
| --- | --- |
| `todo` | No effective entry. |
| `pending` | The entry exists and its effective `review` is `pending`. |
| `checked` | The entry exists and its effective `review` is `checked`. |

**`checklists.json`**, at `timeline/checklists.json` beside the manifest, outside both sets.
Only the [Research admin](research-checklist.md) loads it, using a fresh same-origin request
to `/generated/timeline/checklists.json`.

```ts
{
  lists: ChecklistList[],                 // sorted by `list`, byte-wise
  counts: ChecklistCounts                 // over all lists
}
ChecklistList = { list: string, counts: ChecklistCounts, items: ChecklistItem[] }   // CSV rows first, generated rows by id
ChecklistCounts = { total: number, todo: number, pending: number, checked: number, entries: number, entriesChecked: number }
ChecklistItem = {
  id: string, name: LangText, kind: string | null,
  firstRef: VerseRange[], otherRefs: VerseRange[], what: string | null, needsCheck: boolean,
  entry: string | null,                   // effective entry: an id, or null
  entryKind: EntryKind | 'article' | null,
  status: 'todo' | 'pending' | 'checked',
  reviewedBy?: string                     // when status is `checked` and a reviewer is recorded
}
```

Article entries use the `article:<id>` key. The entry counts deduplicate linked ids per list
and across all lists. The other counts are row counts.

**Checks the compile step adds** (errors):

- a header other than the one above;
- a duplicate `id` in one list, or an `id` that is not kebab-case;
- an empty `name_en`;
- `entry` naming an unknown id (entry, chapter or `article:<id>`);
- a `first_ref` or `other_refs` item that does not parse with the reference grammar;
- `needs_check` other than `yes` or empty;
- a file in `data/checklists/` that is not `.csv`.

### 15.3 Review marks

The Research admin exports saved ticks for pending entries in `review-marks.json` with an
empty `unchecked` array. The CLI still supports the full format below. A CLI command of
`bibliamap-timeline` reads it and writes `review = "checked"` / `"pending"` and `reviewedBy` into
the source files.

```jsonc
{
  "format": "bibliamap-review-marks",
  "version": 1,
  "by": "owner",                 // the reviewer, written as reviewedBy
  "date": "2026-12-04",          // YYYY-MM-DD
  "checked": ["abraham", "fall-of-jerusalem", "article:why-607"],
  "unchecked": ["tower-of-babel"]
}
```

- Ids in `checked` and `unchecked` are entry ids (including fulfilments), chapter ids, `article:<id>`
  for research articles, or `book:<slug>` for a writing file. For example, `book:jeremiah`
  changes the review fields at the book level of that writing file.
- `checked` sets `review = "checked"` and `reviewedBy = by`. `unchecked` sets `review = "pending"`
  and removes `reviewedBy`.
- The CLI rejects these cases: a `format` other than `bibliamap-review-marks`; a `version` other
  than 1; an empty `by`; a `date` that is not `YYYY-MM-DD`; an unknown id; and an id that appears
  in both lists or twice.
- Both lists are sorted byte-wise when the page writes the file.
