# Timeline — design brief

For: Claude Design (mock-ups). Data model: [`data-model.md`](data-model.md). Real seed data:
[`data/timeline/`](../../data/timeline). House style: [`../design/design-spec.md`](../design/design-spec.md).

## What the page is for

One page that answers, for a student reading a chapter: **when was this written, what time is it
talking about, who was alive then, and where.** BibliaMap already shows *which verses cite which*
(arcs, chords, flows). The Timeline adds the missing axis: time.

## The lanes (toggleable, at most 3 visible at once)

All lanes share one horizontal time axis, **c. 4026 BCE → c. 100 CE**.

1. **Writing** — each of the 1,189 chapters placed at *when it was written*. Chapter-level on
   purpose: Psalms spans Moses → David → after the exile; Jeremiah's chapters are not in
   chronological order. Many chapters are only known as "completed by" or "somewhere between".
2. **Referred period / events** — what time each chapter talks about: an event (the Exodus, the
   fall of Jerusalem in 607 BCE) or a plain span. **Hover a chapter → curves light up** from its
   writing point to the period(s) it refers to. Some chapters refer to nothing past (a prayer of
   David): the "event" is the writing itself, drawn as a self-anchored mark at its place. Prophecy
   points *forward* (Jer 25, written 625 BCE, → the seventy years 607–537 BCE): make forward and
   backward curves distinguishable.
3. **People** — lifespans and periods (reigns, exile, travels) grouped by **region**, to see who
   was contemporary with whom and what happened there. People move between regions (Abraham:
   Ur → Haran → Canaan → Egypt): a bar can change lane.
4. **Regions** — not a lane but the grouping/filter for all three: Egypt, Sinai, Canaan/Israel
   (› Judah, Samaria, Galilee), East of the Jordan, Aram, Mesopotamia (› Babylonia, Assyria),
   Persia, Greco-Roman world (› Asia Minor, Greece, Italy). Each has a rough lat/lon for a future
   mini-map.
5. *(Later, reserve space)* **World history** — empires and secular events outside the Bible.

Plus a **People list**: every person with name (EN/IT), dates, regions, role tags, and a tiny
lifespan sparkline on the shared axis; sortable by date, filterable by region/tag; clicking a
person highlights them in the People lane and their writings in the Writing lane.

## Interactions

- **Hover** a chapter / event / person → focus + context: its curves and related marks at full
  strength, everything else dims (same pattern as the chord diagram: partners stay, rest ~0.3).
- **Click to pin** (multiple pins allowed, each pin a colour); Esc / click empty space clears.
  State lives in the URL (`/timeline?lanes=writing,people&pin=jer-25`).
- **Lane toggles** (max 3; a 4th replaces the oldest), **region filter** (multi-select, top-level
  groups expand to children), **book filter** (reuse the book picker), **confidence filter**
  ("hide low/unverified").
- **Zoom/brush** on the axis; double-click an era name to fit it (Patriarchs, Exodus–Judges,
  Kingdom, Exile, First century).
- **Detail panel** for the focused item: dates with their labels ("4th year of Jehoiakim"),
  confidence, sources, links to the chapter in BibliaMap and in JW Library.
- Keyboard: arrow keys step chapter by chapter in canonical order, `[`/`]` step through time.

## Showing uncertainty (the data is full of it)

Every date is one of: exact year · *circa* year · *before* / *after* a year (open on one side) ·
a *window* (one moment somewhere in A–B) · a *span* (lasting A–B, each end possibly fuzzy or
open). Each assertion also has a confidence: high / medium / low / unverified. Suggested
vocabulary (designers may improve): crisp tick = exact; soft gradient = circa (width from
precision: year / decade / century); fading tail = before/after; bracket with hatch = window;
solid bar = span; dashed outline or lower opacity = low/unverified. A legend must explain it in
one line.

## Data volumes (design for the full set, not the seed)

| | Seed now | Eventually |
| --- | --- | --- |
| Chapters (Writing lane) | 1,189 (all books have book-level data; 186 chapters refined) | 1,189 |
| Books | 66 | 66 |
| People | 60 | 200–400 |
| Events | 34 | 150–300 (+ world history) |
| Regions | 17 (9 groups) | ~20 |
| Curves per chapter | 0–3 | 0–5 |

**Density is extreme and uneven.** Genesis covers ~2,400 years in 50 chapters; the 260 NT
chapters were written within ~60 years (41–98 CE); most OT chapters were written 1513–443 BCE but
refer back as far as 4026 BCE. A linear axis will crush the first century into a sliver. Explore
a piecewise/fisheye axis, era bands of adjustable width, or a "focus era" zoom.

## Visual directions worth exploring

1. **Braided arcs between two time axes.** Top axis = *written*, bottom axis = *referred to*;
   chapters are ticks on the top axis, events/periods are bands on the bottom; curves braid between
   them. Hovering a chapter lights its braid. Close kin of BibliaMap's arcs and flows; backward
   references slope left, prophecy slopes right.
2. **Swimlanes by region with lifespan bars.** Regions as horizontal lanes (dark bands), people as
   thin bars inside their lane (bars hop lanes when people move), events as markers/bands,
   chapters as dots on the lane of their place of writing. Best for "who was contemporary with
   whom, and where".
3. **Radial / spiral overview.** 4,100 years wound as a spiral (or concentric era rings), books as
   coloured segments, chapters as ticks; acts as the page's overview and navigator (brush a
   sector → the main lanes zoom there). Handles the density problem by giving dense eras more arc.
4. **Chapter barcode strip.** All 1,189 chapters in canonical order as 1-px bars, coloured by
   writing date (or by the gap between writing and referred time). Works as a compact
   filter/scrubber above any lane and as a book-level fingerprint ("Jeremiah is out of order").

## Constraints

- Fits BibliaMap: **dark theme by default** (light available), the "Reference Column" style —
  ink-slate dark, cool paper light, three pigments (lapis = actionable, gilt = highlight,
  rubric = *you are here*), Literata for scripture, quiet sans elsewhere.
- Arcs/chords/flows are the existing visual vocabulary; reuse their hover/pin behaviour.
- Bilingual EN/IT: labels may be ~30% longer in Italian.
- Phone width: one lane at a time with the barcode strip as navigator.
- Facts only (dates, names, places, short labels); no publication prose on screen.
