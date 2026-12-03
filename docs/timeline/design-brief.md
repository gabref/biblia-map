# Timeline — design brief

For: Claude Design (mock-ups). Data model: [`data-model.md`](data-model.md). Real seed data:
[`data/timeline/`](../../data/timeline). House style: [`../design/design-spec.md`](../design/design-spec.md).

**Data to mock with:** [`demo-data.json`](demo-data.json) — one self-contained file (~540 KB:
673 chapters, 145 people, 136 events, 50 prophecies with 105 fulfilments) of *fake but plausible*
data in the exact shape the page will receive; field guide in [`demo-data.md`](demo-data.md).
Upload it to the design tool. It is demo data: never a source of facts.

## What the page is for

One page that answers, for a student reading a chapter: **when was this written, what time is it
talking about, who was alive then, and where.** BibliaMap already shows *which verses cite which*
(arcs, chords, flows). The Timeline adds the missing axis: time.

## The lanes (toggleable, at most 3 visible at once)

All lanes share one horizontal time axis, **c. 4026 BCE → c. 100 CE**, which continues to the
right into two short zones for prophecy: a compressed **modern era** and an open **future**
(see [The extended axis](#the-extended-axis-modern-era-and-future)).

1. **Writing** — each of the 1,189 chapters placed at *when it was written*. Chapter-level on
   purpose: Psalms spans Moses → David → after the exile; Jeremiah's chapters are not in
   chronological order. Many chapters are only known as "completed by" or "somewhere between".
2. **Referred period / events** — what time each chapter talks about: an event (the Exodus, the
   fall of Jerusalem in 607 BCE), a person's life (Genesis 12–25 → Abraham), a plain span, or
   something still future (an arrow off the right edge). **Hover a chapter → curves light up** from its
   writing point to the period(s) it refers to. Some chapters refer to nothing past (a prayer of
   David): the "event" is the writing itself, drawn as a self-anchored mark at its place. Prophecy
   points *forward* (Jer 25, written 625 BCE, → the seventy years 607–537 BCE): make forward and
   backward curves distinguishable.
3. **People** — lifespans and periods (reigns, exile, travels) grouped by **region**, to see who
   was contemporary with whom and what happened there. People move between regions (Abraham:
   Ur → Haran → Canaan → Egypt): a bar can change lane. A period can be an **office in a group**
   (Josiah reigned 659–629 *of* the kingdom of Judah): the kings of one kingdom can be shown as a
   single succession row, with the prophets of the same years right under it.
4. **Regions and places** — not a lane but the grouping/filter for all of them: Egypt, Sinai,
   Canaan/Israel (› Judah, Samaria, Galilee), East of the Jordan, Aram, Mesopotamia (› Babylonia,
   Assyria), Persia, Greco-Roman world (› Asia Minor, Greece, Italy). Inside a region, **places**
   (Jerusalem, Babylon, Patmos…) are points with coordinates: labels on a bar ("at Hebron"), and
   pins on a future mini-map.
5. **World history** — the same axis seen from outside the Bible: **empires as bands** (Egypt,
   Assyria, Babylon, Medo-Persia, Greece, Rome), their rulers' reigns, and secular events
   (Carchemish, Gaugamela). Everything is dated on the one chronology so it lines up with the
   other lanes; where secular dating differs (607 vs 587 BCE) the alternative date is shown in
   the detail panel, never as a second mark.

6. **Prophecies** — a prophecy is written once and may be fulfilled **several times**. Each
   prophecy is a mark on (or just above) its chapter in the Writing lane; hover or pin it and
   **one curve per fulfilment** fans out to where each one lands: an event in Bible times, a
   period of the modern era, a slot in the future. Fulfilments have a **kind** — *literal*,
   *partial* (a first, smaller one), *major* (the larger one), *type* (a pattern, which may lie
   *before* the prophecy: that curve runs backward), *antitype* (what the type pictured) — and
   may form a **chain** (partial → major, type → antitype, sometimes three long): show the chain
   as linked landings, so "first on Nebuchadnezzar, then 607 BCE – 1914 CE" reads as one story.
   The lane can also stand alone as a list of prophecies with a small strip of their landings
   (main axis · modern · future), a quick way to see which are still open.

Behind the lanes, **era bands** (From Adam to the Flood, Patriarchs, Israel in Egypt, Exodus to
Judges, United kingdom, Divided kingdom, Exile, Restoration, First century) name the stretches of
the axis and are the targets of "zoom to era".

Plus a **People list**: every person with name (EN/IT), dates, regions, role tags, and a tiny
lifespan sparkline on the shared axis; sortable by date, filterable by region/tag; clicking a
person highlights them in the People lane and their writings in the Writing lane.

## The extended axis: modern era and future

Bible history stops around 100 CE; fulfilments do not. The data gives the axis four **zones**:

| Zone | Years | Scale |
| --- | --- | --- |
| main | 4026 BCE – 100 CE | Linear, zoomable: everything described above. |
| gap | 100 – 1870 CE | **Collapsed** to a narrow break mark ("⋯ 1,770 years ⋯"); almost nothing lands here. |
| modern | 1870 – 2050 CE | A short, fixed-width segment with its own denser scale, so that 1914, 1919 and 1945 are distinct. |
| future | — | No years: an open-ended area after "today". Future fulfilments sit in **ordered slots** (first, next, …), unordered ones last. |

Design questions this raises: how to make the break honest (distances left and right of it are
not comparable — a torn edge, a change of background, a different tick style?); whether the
modern and future zones stay pinned to the right edge while the main axis zooms and pans (they
probably should, like a frozen column); how a period that **crosses** the break is drawn
(607 BCE – 1914 CE: a bar that enters the gap and comes out the other side); where "today"
sits; and how curves that travel very far (a psalm of c. 1040 BCE → the future) stay traceable —
a curve may bundle with others through the gap and fan out again.

## Interactions

- **Hover** a chapter / event / person → focus + context: its curves and related marks at full
  strength, everything else dims (same pattern as the chord diagram: partners stay, rest ~0.3).
- **Click to pin** (multiple pins allowed, each pin a colour); Esc / click empty space clears.
  State lives in the URL (`/timeline?lanes=writing,people&pin=jer-25`).
- **Prophecy focus**: pinning a prophecy keeps all its curves; pinning one fulfilment highlights
  its chain (`extends`) and the people, groups and event it links to. A filter by kind
  (literal / partial / major / type / antitype) and by zone (Bible era / modern / future).
- **Lane toggles** (max 3; a 4th replaces the oldest), **region filter** (multi-select, top-level
  groups expand to children), **book filter** (reuse the book picker), **confidence filter**
  ("hide low/unverified").
- **Zoom/brush** on the axis; double-click an era name to fit it (Patriarchs, Exodus–Judges,
  Kingdom, Exile, First century).
- **Detail panel** for the focused item: dates with their labels ("4th year of Jehoiakim"),
  alternative datings (with which chronology each follows), confidence, sources, the sections of
  a chapter that differ from the rest (John 1:1-18), links to the chapter in BibliaMap and in JW
  Library.
- **Level of detail**: every person, event and group has an importance (major / normal / minor).
  Zoomed out, only *major* items are labelled; events can also fold into the larger event they
  are part of (the plagues → the Exodus).
- Keyboard: arrow keys step chapter by chapter in canonical order, `[`/`]` step through time.

## Showing uncertainty (the data is full of it)

Every date is one of: exact year · *circa* year · *before* / *after* a year (open on one side) ·
a *window* (one moment somewhere in A–B) · a *span* (lasting A–B, each end possibly fuzzy or
open). Each assertion also has a confidence: high / medium / low / unverified. Suggested
vocabulary (designers may improve): crisp tick = exact; soft gradient = circa (width from
precision: year / decade / century); fading tail = before/after; bracket with hatch = window;
solid bar = span; dashed outline or lower opacity = low/unverified. A legend must explain it in
one line.

Chapters add one more axis of doubt — **how the chapter got its date**: dated itself (Jer 25,
"4th year of Jehoiakim"); only known to fall somewhere in the period the book was composed
(an undated psalm: 1513–460 BCE); or only the book's completion year is known. These three must
look different, or 150 psalms pile up on 460 BCE and read as facts.

Prophecy fulfilments carry the same confidence levels, and they matter more here: an explanation
may be *unverified* or have an **alternative dating** (an earlier explanation, shown in the detail
panel). A future fulfilment has no date at all: do not draw it with a year-like position.

Curves have a **mode** when known: the text *narrates* the event, *recalls* it, or *foretells*
it. Forward/backward is always derivable from the dates; narrates vs. recalls is worth a subtle
difference (weight or dash), not a new colour.

## Data volumes (design for the full set, not the seed)

| | Seed now | Eventually |
| --- | --- | --- |
| Chapters (Writing lane) | 1,189 (all books have book-level data; 186 chapters refined) | 1,189 |
| Books | 66 | 66 |
| People | 60 | 200–400 (+ world rulers) |
| Events | 35 (+ 9 era bands) | 150–300 (+ ~100 world history) |
| Groups (kingdoms, empires, tribes) | 5 | 30–60 |
| Regions | 17 (9 groups) | ~20 |
| Places | 15 | 100–200 |
| Curves per chapter | 0–3 | 0–5 |
| Prophecies | 5 (12 fulfilments) | 150–300, 1–4 fulfilments each; perhaps a third with a modern or future one |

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
5. **Prophecy fan.** A prophecy as a node on its chapter with a fan of curves to its fulfilments,
   colour or dash by kind, chain links drawn between landings; on the right the fan crosses the
   break into the modern segment and the future slots. Also try the inverse: pick a year
   (33 CE, 1914) and see every prophecy that lands there converge.

## Constraints

- Fits BibliaMap: **dark theme by default** (light available), the "Reference Column" style —
  ink-slate dark, cool paper light, three pigments (lapis = actionable, gilt = highlight,
  rubric = *you are here*), Literata for scripture, quiet sans elsewhere.
- Arcs/chords/flows are the existing visual vocabulary; reuse their hover/pin behaviour.
- Bilingual EN/IT: labels may be ~30% longer in Italian.
- Phone width: one lane at a time with the barcode strip as navigator.
- Facts only (dates, names, places, short labels); no publication prose on screen.
