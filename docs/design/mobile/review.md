# BibliaMap on phones: design review

Reviewed: `docs/design/mobile/design.md` (commit 4d0d07a) against the code at 4fc602f + 4d0d07a,
the 390px screenshots in `before/`, and `frontend/src/**`. Section 8 is treated as settled.
Paths are relative to `frontend/src/` unless they start with `docs/`.

## Verdict: CHANGES_REQUESTED

The design is mostly concrete and implementable. Every §0 problem has a section, the token, colour and
tap-size rules are correct, and most file and class names exist (all 20 classes the design names
were checked). Two parts don't match how the code works: how the filters get into the sheet (§4.1)
and how scroll mode fits the chart's time window (§4.2 to §4.4). An implementer would have to
redesign both. Both are the base for the A-severity timeline fixes (T1 to T3), so fix them in the
design before work starts. The important findings are smaller corrections. The design author can
fold them in, or the task briefs below can carry them.

Counts: 2 critical, 15 important, 14 minor.

## §0 coverage

All 32 problems map to a section. Partially answered:

- V5 (family tree opens empty): the fix the design prescribes is already the current code. See I6.
- V7 (spiral page 10,100px): wrong cause, so the accordion would not fix it. See I1.
- V2 (regions chart height): the cause is partly the measured-width code in `RegionsView.tsx`. See C2(e) and I2.
- T6 (hover-only features): §5.9 covers "the year follows the mouse" for regions only. Main's
  "Year line" option (`timeline/ui/yearLine.ts`, `options.yearLine`) needs the same tap-to-pin
  wording. A tap already calls `onClick`, so only the copy and the hint change.

## Findings

Format: `severity | section | problem | fix`.

### Critical

**C1 | §4.1 item 3, §7 step 3 | Filters: the `filters?: ReactNode` prop on `TimelineLayout` can't get the controls.**
Problem: The controls live inside the gate's render prop, with state local to the view's content
component. Examples: `MainControls` inside `MainContent` (`main/MainView.tsx:113`), and
`RegionsControls` inside `Regions` (`regions/RegionsView.tsx:135`). Main also has a second group
(`MainActions`: Books, All curves, Hide uncertain) passed as the header `actions`. A parent prop
can't receive JSX that only a grandchild can build. `MainControls` also contains the `ZoomBar`,
which §4.6 moves under the chart. There is no definition of the count of active filters on the
"Filters" button.
Fix: Specify the mechanism.
- `TimelineLayout` renders the control row: the view select and an empty slot `<div id=...>` for the Filters button.
- New `timeline/ui/TimelineFilters.tsx`: `<TimelineFilters count={n}>{controls}</TimelineFilters>`.
  - Under `useMediaQuery('(width < 900px)')` it portals the button into the slot and renders its own
    `Sheet` (`side="bottom"`, `size="lg"`) with the set switch first.
  - From 900px it renders the children in place, with the `SetSwitch` where it is today.
- Views move their controls, and main's `MainActions`, into it. The `ZoomBar` comes out of `MainControls` and goes under the chart.
- Define `count` per view as the number of controls that differ from their defaults. List them per view in §5: main (lanes, zones, arrow labels, year line, book, all curves, hide uncertain), regions, map, genealogy, prophecies.
- Note: `Sheet` mounts its children only while open (`components/ui/Sheet.tsx`, `open ? … : null`), so all filter state must stay in the view, as it does today.

**C2 | §4.2, §4.3 "Link with scroll mode", §4.4 | Scroll mode doesn't fit the time-window model.**
Problem: Every time chart draws only the current window across its viewBox:
- `mainScale`: `x0: 24, width: 1092` in `main/mainLayout.ts:38`;
- regions: `GUTTER 150`, `AXIS_WIDTH 946`;
- fan: `FAN.X0 20`, `AW 1070`;
- canon band: `BAND.GUTTER 150`, `BW 880`.

The consequences:
- "scroll so the window's start is at the left edge" always means `scrollLeft = 0`.
- The "visible part" lines on the strip need `scale.invert` through main's gap, modern and future zones.
- A pinch zooms the window, so the drawing is redrawn under the fingers. Nothing says how `scrollLeft` keeps the pinched year in place.
- Today the wheel and pan maths take fractions of the host's bounding rect:
  - `RegionsView.tsx:121` binds to `well` (strip and chart together) and multiplies by `VIEW_WIDTH`;
  - `CanonBand.tsx:47` and `:48`;
  - `MainChart.tsx:206` and `:210`.

  These break if the host becomes the narrow scroll container.
- `RegionsView` measures `drawing.clientWidth` and passes it to `chartLayout(…, chartWidth)`, where `eventRowHeight = 13 * VIEW_WIDTH / chartWidth`. This is why regions is 1,585px tall at 390, and it interacts with the 44px event hits (I2).

Fix: Write a `ChartScroll` contract in §4.2 (new `timeline/ui/ChartScroll.tsx`):
- (a) Two elements. The outer scroller has `.tl-chart-scroll`. The inner host is at its natural width, and the wheel, pinch, drag and hover code binds to the inner host, so `getBoundingClientRect()` keeps giving fractions of the whole drawing.
- (b) When the window changes from the strip, the zoom bar or "All", reset `scrollLeft` to 0. State it as that.
- (c) On pinch, keep the anchor year `y0 = scale.invert(midX)`. After the new window renders, set `scrollLeft = newScale.x(y0) * (hostWidth / W) - midpointOffsetInScroller`.
- (d) Visible range for the strip: `[scale.invert(scrollLeft * W / hostWidth), scale.invert((scrollLeft + clientWidth) * W / hostWidth)]`, clamped to the main zone. When the right edge is in the modern or future zone, show the window's end.
- (e) Regions measures the SVG's drawn width (1110 in scroll mode), not the container. `eventRowHeight` then returns to 13.
- (f) Call `preventDefault()` on the pinch only when `e.cancelable`. If the browser already started a native scroll, ignore the pinch for that gesture; the zoom bar is the fallback. Verify on a real iOS and Android device before closing T3.

### Important

**I1 | §5.12 | The spiral's long page has a different cause.**
Problem: The 10,100px page is not "every era summary open". `SpiralView.tsx:91` renders one
`EraPanel` for the selected era. Its "Events" and "Who was alive" lists are long: the first century
has about 60 events and 90 people in `before/timeline-spiral-390.png`. The era picker
(`.spiral-eras` buttons in the `.spiral-side` aside) is a separate list.
Fix:
- Merge the `.spiral-eras` list and `EraPanel` into one accordion: the open row renders that era's panel.
- Cap "Events" and "Who was alive" at 8 rows with a "Show all (n)" button. This is what brings the page down to about 1,500px.
- The selected chapter's panel stays after the accordion.

**I2 | §4.2, §5.9 | The regions specifics don't match `RegionLane.tsx` / `RegionsView.tsx`.**
Problem:
- (a) Lane names are SVG `<text>` at x 22/34 inside the 150-unit gutter (`RegionLane.tsx:125`). Only the chevron is HTML. "Make the HTML headers sticky" has nothing to apply to.
- (b) `collapsed` is local `useState` (`RegionsView.tsx:57`), not URL state.
- (c) "where two events are closer than 44px … entry sheet with both listed" needs a list mode the entry sheet doesn't have (I11).
- (d) §8.6's "Show all regions" control is missing from §5.9.

Fix:
- (a) Add sticky HTML lane labels positioned from `row.y` (the same technique as main). The SVG name stays for desktop; hide it under scroll mode, or keep it and give the HTML label `aria-hidden`.
- (b) Either add `collapsed` to the view params (`setViewParams`), or drop "remember the choice". Decide which.
- (c) Use the list mode from I11.
- (d) Put a "Show all regions" button next to the chart when lanes are collapsed by default. "Collapse all / Expand all" stay in the sheet.

**I3 | §5.10 | Map stage at the measured size: the feasibility gaps aren't listed.**
Problem: `MAP_W` and `MAP_H` are baked into:
- `clampView`, `zoomAt`, `fitBounds`;
- `pointInMap` and the drag maths (`MapCanvas.tsx:173`);
- `center`, the lens box and its width (`width / MAP_W`);
- `ZOOM_MIN`.

At 390x496, `START_VIEW` (zoom 1.875) shows about 21° of longitude, roughly 21.6°E to 42.4°E, so Babylon (44.4°E) and Persia drop off the opening view.
Fix:
- Give the projection functions an optional `{ w, h }`, and pass the measured stage size from `MapCanvas`.
- Compute the phone start view with `fitBounds(BIBLE_LANDS_BBOX)` for that size. The bounding box is a constant to add next to `START_VIEW`.
- Time-box the work. If it spills past `projection.ts` and `MapCanvas.tsx`, take the documented fallback (keep the ratio, full bleed, use "Enlarge the map").

**I4 | §5.10, §4.4 | The time bar under `touch-action: pan-y` jumps on scroll.**
Problem: `TimeScrubber.tsx:75` scrubs on `pointerdown`. With `pan-y`, a vertical page scroll that starts on the bar first jumps the year. Drawing the bar "at container width, 64px" also means rewriting the bar's maths:
- viewBox `0 0 900 96`;
- literals `824`, `M16 78H884`, flag width 76;
- the scale width.

Fix:
- For `pointerType === 'touch'`, scrub on the first horizontal move over 6px, or on `pointerup` without `pointercancel` (a tap). Mouse keeps scrub-on-down.
- List the bar-maths parametrisation as part of the task.

**I5 | §4.4, §5.11, §5.12 | Double tap conflicts with single tap.**
Problem:
- On time charts, a tap on a mark opens a modal sheet. The second tap lands on the scrim and closes it.
- On empty regions space, a tap pins the year (§5.9).
- On the spiral, a tap on an era opens the sheet.
- On the tree, a tap selects. Making double tap work needs the 350ms single-tap delay `TreeCanvas` already uses for names (`TreeCanvas.tsx:115`) on every tap.

Fix: Remove double tap from the time charts, the tree and the spiral; the zoom buttons and pinch remain. Keep it on the map only. A tap on empty map clears the pick, which is harmless.

**I6 | §5.11 (V5) | The prescribed fix is the current code.**
Problem: `TreeCanvas` already starts with `clamp(centred(1))` and re-centres in a layout effect that
depends on `size` (`TreeCanvas.tsx:86`, `:93-95`), so the cause of the empty viewport is unknown.
Fix: Make the task "reproduce at 390x800 in Playwright, find the cause, add a regression test". Candidates:
- the initial size `{ w: 800, h: 700 }` against the measured 772px viewport;
- the `previousView` snapping in `clamp` when the first `setView` happens below `min`;
- `limitOffset`.

If the selected person has no node, show a `TimelineEmpty`-style message instead of a blank well.

**I7 | §2.2 | The active tab on `/research` breaks the sliding indicator.**
Problem: `useSlidingIndicator` (`hooks/useSlidingIndicator.ts`) looks for `[data-active="true"]`.
With the research link `display: none`, `offsetWidth` is 0, so the indicator is removed. The notch
is drawn by `.nav-link.active::before`, which a `data-active-alt` attribute doesn't trigger.
Fix:
- In `App.tsx`, compute `activeNav` with `useMediaQuery('(max-width: 760px)')`: on phones, research routes map to `'timeline'`. The timeline link then gets `active`, `data-active` and `aria-current="page"` (it is the current section on phones).
- Desktop is unchanged.
- Add a case to `components/shell.test.tsx`.

**I8 | §2.1, §2.2 | Italian labels don't fit.**
Problem:
- Tab labels at 11px/600 in tabs about 57px wide at 360: "Statistiche", "Linea del tempo" and "Il mio studio" don't fit on one line.
- The top-bar placeholder "Cerca un versetto, per es. Giovanni 3:16" has about 210px.

Fix:
- Tabs: allow two lines (`-webkit-line-clamp: 2`, `overflow-wrap: anywhere` off, `hyphens: auto` with the `lang` attribute), keeping `min-height: 3.25rem`. Or add short keys `shell.tab.*` (for example IT "Tempo" and "Mio studio"; the owner picks the wording).
- Top-bar field: a short key `shell.search.short` ("Search a verse" / "Cerca un versetto") with `text-overflow: ellipsis`. The hero keeps the long placeholder.

**I9 | (missing) | Landscape is not designed.**
Problem: A phone in landscape (844x390) is in the tablet band (inline edition, language and theme; 7 tabs) and under 900 (scroll mode):
- top bar 56, tab bar 68 and sticky strip 48 leave about 218px;
- the map at 62dvh (242px) and the spiral fill almost the whole gap between the bars. That is a near scroll trap (`touch-action: none`).

Fix: Add a rule for `(orientation: landscape) and (max-height: 500px)`:
- the period strip is not sticky;
- the tab bar is icons only (labels visually hidden), 48px high;
- map, tree and spiral heights are `min(62dvh, calc(100dvh - var(--topbar-h) - var(--tabbar-h) - 4rem))`.

Add 844x390 to `audit.js`.

**I10 | §1.4, §4.2, §5.10–5.14 | Full bleed vs the real gutter can cause horizontal scroll.**
Problem: The phone gutter is `max(var(--space-4), env(safe-area-inset-left/right))`
(`styles/shell.css:768`), and 761–1100 uses `--space-5`. A bleed of `calc(var(--space-4) * -1)`
causes horizontal page scroll on a notched phone in landscape, and isn't full bleed at 768.
Fix: Define `--gutter-start` and `--gutter-end` on `.main-surface` with the same expressions, and
bleed with `margin-inline: calc(var(--gutter-start) * -1) calc(var(--gutter-end) * -1)`. Check
`scrollWidth === clientWidth` at 360, 390, 414, 768 and 844x390 in the after-audit.

**I11 | §4.5 | The `EntrySheet` API is too narrow, and the sheet has gaps.**
Problem: §4.5 says the sheet renders `EntryCard` + `PassagesPanel` + `ResearchCards`, but other content needs it too:
- the spiral era summary (`EraPanel`);
- the map route summary;
- the genealogy "Close generations" button;
- the regions multi-event list.

There is no loading or error state (`useResolvedEntry` has `loading` / `error` / `notShown`). Native `<dialog>` returns focus to the last focused element; after a tap on an SVG mark that is `body`. `pages/timeline/review/ReviewPage.tsx:61` already has a local `EntrySheet`.
Fix:
- `timeline/ui/SelectionSheet.tsx`: `{ open, onClose, title, footer?, children }`.
- A helper `EntrySelection` renders the entry content with the same loading, error and not-shown states as `SelectionPanel`.
- A list mode renders several entries as 44px rows that open one.
- On close, focus the chart scroller (`tabIndex=-1` or 0, see I12).
- Rename to avoid the clash.

**I12 | §2, §3, §4, §5.6 | Accessibility of the new controls is unspecified.**
Fix, add:
- `.tl-chart-scroll` and the matrix scroller: `tabIndex={0}`, `role="region"`, an `aria-label` (the chart title). This makes them keyboard-scrollable (axe `scrollable-region-focusable`).
- Sticky HTML lane labels: `aria-hidden="true"`, because the SVG and the table carry the names.
- The Filters button: accessible name with the count ("Filters, 2 active" / "Filtri, 2 attivi") and `aria-haspopup="dialog"`. Same for the settings button.
- The "About this view" button: the `Disclosure` pattern (`aria-expanded`, `aria-controls`). Render only one copy of the description; choose with `useMediaQuery` rather than CSS, so the text isn't read twice.
- Book profile on phones: if the bars stop being links, take them out of the tab order and make the "Connections of one chapter" select the keyboard path. Say so.
- Reduced motion: centring the selected chapter (§5.8), scrolling the tab strip and syncing the strip and the chart all use `behavior: 'auto'` under `prefers-reduced-motion`. `scrollIntoView` uses `block: 'nearest'` so the page doesn't jump.
- Focus order: the control row, then the strip, the chart scroller, the zoom bar, the legend and the table, in DOM order. It already follows from §4.1; state it.

**I13 | (missing) | Empty states, open keyboard and light theme.**
Fix, add:
- Empty states:
  - regions with every lane collapsed because nothing is in the window: a sentence and the "Show all regions" button;
  - no active filters: no count pill;
  - the hidden-generations search with no match;
  - research with no results;
  - the map with an empty "On the scene".
- Open keyboard: under 760px, hide `.nav-list` and the review export bar while `.app-shell:has(:is(input, textarea, select):focus-visible)`. Otherwise they float over the content above the iOS keyboard. Bottom sheets with a search field (genealogy hidden generations, `PeoplePicker`) put the field first, so it stays visible above the keyboard.
- Light theme: `--select-soft` is 10% black on `--bg-sunken` for the period window. Check the window border (`--select`) for 3:1 non-text contrast, and check the stroke halo of SVG labels on the full-bleed well. Add light-theme screenshots at 390 to the after-audit.

**I14 | §2.2, §4.1 item 6, §5.1 vs §8.3 | Research entry points disagree.**
Problem: §8.3 says Research is reached from the view switcher and a link on Home, but §5.1 has no Home link. §2.2 says "a link in the timeline header"; §4.1 says "at the end of the page".
Fix: One list:
- the view switcher's last option (exists);
- a "Research behind the timeline" link at the end of each timeline page;
- a link inside the Home "See the big picture" card (`HomePage.tsx`).

Drop "header".

**I15 | §7 | The build order has steps that edit the same files.**
Problem:
- Step 3 must move every view's controls and `ZoomBar` (C1), so it edits `pages/timeline/*/` files that steps 5–7 also edit.
- Steps 1, 3, 4 and 5 all edit `timeline/ui/timeline.css`.
- Every step adds keys to `i18n/en.ts` and `i18n/it.ts`.
- §4.4 puts `panZoom.ts` pinch in step 7, but both the tree and the spiral need it.

Fix: Use the task split below:
- the shared primitives first;
- then one task per view, which owns its folder, including moving its controls into `TimelineFilters`.

For i18n, each task adds its keys in a block next to its existing namespace (for example after the last `timeline.map.*` key), never at the end of the file, so the merges don't overlap.

### Minor

**M1 | §1.3 | Page title size.** The table says `--text-3xl` (30px) on phones, but `shell.css:776` sets `.page-header h1 { font-size: var(--text-2xl) }` (28px). Pick one and say so.

**M2 | §3 Toast | Toast covers the tab bar.** `.ui-toast-region` is `bottom: var(--space-4)` with `--z-toast` above `--z-nav`, so it does cover the tab bar today. Make the §3 rule a fix, not a "check".

**M3 | §1.1, §1.2 | Hit-area rule queries.** The existing hit-area rules in `styles/ui.css:1167` use only `(max-width: 760px)`. Extend them to `(max-width: 760px), (pointer: coarse)` as §1.1 requires.

**M4 | §2.1, §2.2 | Values for `--topbar-h` and `--tabbar-h`.**
- `--topbar-h` must be `calc(3.5rem + env(safe-area-inset-top))`, matching `.sidebar` min-height, or the sticky strip slides under the notch.
- `--tabbar-h` is `8rem` in 900–1100 when `.nav-sublist` shows (`shell.css` `.app-shell:has(.nav-sublist)`).
- The phone top bar is `aside.sidebar` restyled; there is no separate element. Say so for the implementer.

**M5 | §4.4 vs §8.2 | Pinch on time charts.** §8.2 mentions pinch only for map and tree. §4.4 adds it on time charts. Confirm that it stays in (assumed here: yes, as window zoom per C2).

**M6 | §5.8 | Zone-handle hit rect.** The 44-unit zone-handle hit rect is in viewBox units. On desktop the chart is scaled down, and a wide transparent rect can catch clicks meant for nearby marks. Apply it only in the coarse band.

**M7 | §4.3 | Narrow period window.** When the window is narrower than 88px, splitting the grip hit areas leaves nothing to drag the window by. Keep the middle 16px for moving the window, and split the rest between the grips.

**M8 | §5.11 | Disclosure inside the filters sheet.** The "Hidden generations" disclosure resets each time the sheet opens, because `Sheet` unmounts its content (C1 note). Accept it or lift the state; say which.

**M9 | §4.1 | Main's first-screen budget.** The 330px target is unlikely on main: `ChapterHeader` plus the `timeline.main.hint` caption (about 40px at 390) sit above the strip. Move the hint into "About this view" on phones, as §4.6 does for the zoom hint.

**M10 | §4.1 item 1 | About toggle placement.** `PageHeader` takes `description` as a string, and the title sits inside it. Say whether `PageHeader` gains a `titleAction` slot, or whether `TimelineLayout` passes no description under 900 and renders its own toggle row.

**M11 | §5.12 | Spiral labels at 1x.** The spiral at 1x knowingly breaks rule 1.3.2: labels are about 5px. State it as an exception, and hide the text labels at k < 2 (the table carries them).

**M12 | §5.13 | Mini-timeline width.** The `ProphecyList` mini-timeline SVG has `width="176"` as an attribute. "Full width" needs CSS `width: 100%` and a check that its 18px height still reads.

**M13 | §1.5 | Year marks in `--accent`.** `YearFlag`, the regions year cursor and the map time-bar year flag use `--accent`. §1.5 lists "you are here" under `--select`. Say whether these move.

**M14 | §3 Tabs | Tab strip fade.** "Fade on the cut edge" needs scroll state, so the fade shows only while there is more in that direction. Specify `data-overflow-start` and `data-overflow-end` set from a scroll listener, with the mask chosen by attribute.

## Checks that pass

- Tokens only: no new colours, fonts or sizes are proposed. Every size maps to `styles/tokens.css`.
- Red: only for destructive actions ("Clear history", "Clear marks", delete collection). Selection uses `--select` / `--select-soft` throughout, and the period window moves off `--accent`.
- Tap targets: the §1.2 list covers every raw control the audit measured. All classes exist.
- Inputs: the 16px rule covers `.ui-input`, `.ui-select`, `.ui-textarea` and the raw selects.
- Scroll traps: the gesture table keeps vertical page scroll on every time chart. Map, tree and spiral are capped at 60–62dvh in portrait (landscape: I9).
- No packages needed: confirmed. `useMediaQuery`, `Sheet side="bottom" | "responsive"` and the `VerseGraph` pinch reference exist.

## Proposed task split

Rules for every task:
- run `npm run -s typecheck`, `npm run -s test` and the touched `e2e/*.spec.ts`;
- check 360, 390 and 768 in dark and light, EN and IT, plus 844x390;
- edit only the files listed;
- `styles/ui.css`, `styles/shell.css`, `App.tsx` and `timeline/ui/*` belong to the tasks that list them;
- view tasks put their CSS in their own view stylesheet;
- i18n keys go in a block next to the task's namespace (I15).

| # | Task | Files | Depends on | Model |
| --- | --- | --- | --- | --- |
| 0 | Design fixes: fold C1, C2 and the important findings into `design.md` | `docs/design/mobile/design.md` | none | opus |
| 1 | Shared rules: 16px form controls; coarse query on hit areas; layout variables `--topbar-h`, `--tabbar-h`, `--gutter-start`, `--gutter-end` (M4, I10); toast above the tab bar (M2); Tabs fade and active-tab scroll (M14, I12) | `styles/ui.css`, `styles/shell.css` (variables only), `components/ui/Tabs.tsx`, `components/VerseSearch.css`, `components/NoteEditor.tsx` (if a class is needed) | 0 | sonnet |
| 2 | Shell: top-bar search field, `ShellSettingsSheet`, 6-tab bar, phone active-tab logic (I7), Italian label handling (I8), footer rows, keyboard-open hiding of the tab bar (I13) | `App.tsx`, `styles/shell.css`, `components/VerseSearchTrigger.tsx`/`.css`, `components/DatasetBadge.tsx`, `components/LanguageSwitcher.tsx`, `components/ui/ThemeToggle.tsx`, new `components/ShellSettingsSheet.tsx`, `components/shell.test.tsx`, `e2e/shell.spec.ts`, i18n `shell.*` | 1 | sonnet |
| 3 | Timeline frame: `TimelineLayout` order and about toggle, `TimelineFilters` (portal + sheet + count, C1), `ZoomBar` phone layout, legend disclosure, `ChartTable` sticky column and 44px rows, raw timeline control sizes, research end link | `timeline/ui/TimelineLayout.tsx`, new `timeline/ui/TimelineFilters.tsx`, `TimelineViewSwitcher.tsx`, `SetSwitch.tsx`, `Disclosure.tsx`, `ZoomBar.tsx`, `ChartTable.tsx`, `DotLegend.tsx`, `timeline/ui/timeline.css` (frame and control blocks), `timeline/ui/controls.test.tsx`, `e2e/timeline-shell.spec.ts`, i18n `timeline.layout.*` | 1 | opus |
| 4 | Gesture and scroll primitives: `ChartScroll` (C2 contract, fades, keyboard region), `bindDrag({ touch })`, `usePinchZoom`, `usePanZoom` two-pointer pinch, `PeriodStrip` (full width, sticky, select tokens, 44px grips, visible-range lines) | new `timeline/ui/ChartScroll.tsx`, `timeline/ui/wheel.ts`, `timeline/ui/panZoom.ts`, `timeline/ui/PeriodStrip.tsx`, `timeline/ui/timeline.css` (new period and scroll block only), `timeline/ui/interaction.test.ts`, `timeline/ui/layout.test.tsx` | 1 (can run beside 3; merge 3 first) | opus |
| 5 | Selection sheet: `SelectionSheet` + `EntrySelection` + list mode (I11), touch guard in `useHoverCard`, focus return | new `timeline/ui/SelectionSheet.tsx`, `timeline/ui/SelectionPanel.tsx`, `timeline/ui/HoverCard.tsx`, `timeline/ui/EntryCard.tsx` (footer link only), `timeline/ui/entry.test.tsx` | 3 | sonnet |
| 6 | Main view: controls into `TimelineFilters`, `ZoomBar` under the chart, scroll mode + pinch with anchor (C2c), sticky lane labels, centring the selected chapter, chapter strip, fulfilment blocks, SVG sizes 9/10 to 11, zone-handle hit (M6), hint to About (M9) | `pages/timeline/main/*`, `e2e/timeline-main.spec.ts` | 3, 4, 5 | opus |
| 7 | Regions: filters, scroll mode with measured SVG width (C2e), HTML sticky lane labels, default collapse + "Show all regions" (I2), 44px event hits + list mode, tap to pin the year | `pages/timeline/regions/*`, `e2e/timeline-regions.spec.ts` | 3, 4, 5 | opus |
| 8 | Prophecies: filters, fan + canon band scroll mode and pinch, list cards, vertical chain, canon band zoom bar under the band | `pages/timeline/prophecies/*`, `e2e/timeline-prophecies.spec.ts` | 3, 4, 5 | opus |
| 9 | Map: stage size with parametrised projection or the fallback (I3), tool stack, lens closed by default, pinch in `MapCanvas`, double tap, `TimeScrubber` at container width with the touch rules (I4), filters | `pages/timeline/map/*` (including `projection.ts`, `MapCanvas.test.tsx`), `e2e/timeline-map.spec.ts` | 3, 4, 5 | opus |
| 10 | Family tree: viewport height and bleed, V5 root cause and test (I6), tool stack, hidden generations in the filters sheet with search, kin rows 44px, "Close generations" in the sheet | `pages/timeline/genealogy/*`, `e2e/timeline-genealogy.spec.ts` | 3, 4, 5 | opus |
| 11 | Spiral: pan-and-zoom layer (`usePanZoom`, hit-test through the transform), tools, era accordion + capped lists (I1), side panel cap removed, label exception (M11) | `pages/timeline/spiral/*`, `e2e/timeline-spiral.spec.ts` | 3, 4, 5 | opus |
| 12 | Review: counters, sticky export bar above the tab bar with table padding, 44px row buttons, 16px inputs, responsive sheet, hiding the export bar when the keyboard is open | `pages/timeline/review/*`, `e2e/timeline-review.spec.ts` | 1, 3 | sonnet |
| 13 | Research: list and article states, back link, language chips, link rows | `pages/research/*`, `e2e/research.spec.ts` | 1, 3 | sonnet |
| 14 | Read + verse: sticky chapter navigation, equal-column filters, row targets, "+30" hit area, picker crumbs, action rows, graph height | `pages/read/*`, `pages/verse/*`, `e2e/read-mode.spec.ts`, `e2e/verse-study.spec.ts` | 1 | sonnet |
| 15 | Home, About, My study, Styleguide: "Try" chips, Research link (I14), shortcuts hidden on touch, collection header, history rows, backup row, Styleguide "Touch" section | `pages/HomePage.tsx`/`.css`, `pages/AboutPage.tsx`, `styles/about.css`, `pages/StudyPage.tsx`, `pages/study/*`, `study/study.css`, `pages/StyleguidePage.tsx`, `e2e/my-study.spec.ts` | 1 | sonnet |
| 16 | Insights + book profile: matrix at at least 10px per cell in a scroller (I12 region), axis labels 11, tap to select a cell, chapter-bar nearest-tap with the keyboard path, Hub verses header, 2x2 table labels, slider | `pages/insights/*`, `e2e/insights.spec.ts` | 1 | opus |
| 17 | After-audit: run `audit.js` with `PHASE = 'after'` at 360, 390, 414, 768 and 844x390, dark + light, EN + IT; horizontal-scroll check; compare with `before/`; keep only the 390 set (§8.8) | `docs/design/mobile/audit.js`, `docs/design/mobile/after/` | 2–16 | sonnet |

Parallel waves:
- 0;
- then 1;
- then 2, 3, 4, 14, 15 and 16 in parallel (3 and 4 touch separate blocks of `timeline.css`; merge 3 first);
- then 5, 12 and 13;
- then 6, 7, 8, 9, 10 and 11 in parallel (each owns one folder);
- then 17.

Judgment-heavy (opus): 0, 3, 4, 6, 7, 8, 9, 10, 11, 16. These cover the timeline gestures and scroll-mode contract, the chart layout and sticky labels, the map projection, the tree's V5 root cause, and the spiral transform.

Mechanical (sonnet): 1, 2, 5, 12, 13, 14, 15, 17. These are CSS sizes, sheets on existing `Sheet`, row targets and the audit run.

## Re-review 1

Scope: revised `design.md` (feat/mobile, fe6c25b). For each critical and important finding: is it
resolved, and in which section of the revision. Then §7 (task waves) and §9 (designer decisions).
Section 8 and the minor findings are not reopened.

### Verdict: APPROVED

Both critical findings and all 15 important ones are resolved. The §7 waves have no shared file
ownership. No §9 decision breaks §8, uses red for something that is not a danger, or is infeasible
in the code. Three notes for the task briefs follow below; none of them changes the design.

### Findings

| Finding | Resolved | Where |
| --- | --- | --- |
| C1 Filters can't reach the sheet | yes | §4.1.1 `TimelineFilters`: context-held slot, portal, own `Sheet`; per-view count table; main's `MainActions` moved; `ZoomBar` out of the controls |
| C2 Scroll mode vs the time window | yes | §4.2 `ChartScroll` contract a to f (inner host binding, reset to 0, pinch anchor formula, visible range, regions measuring the host, `cancelable` rule), §4.4 table of which element owns which gesture |
| I1 Spiral page length | yes | §5.12: cause corrected, era list and panel merged into an accordion, lists capped at 8 |
| I2 Regions specifics | yes | §5.9: sticky HTML labels with the chevron, `collapsed` stays local and follows the window, `SelectionList`, "Show all regions" |
| I3 Map stage size | yes | §5.10: optional `size` argument, `BIBLE_LANDS_BBOX` start view (checked: about 38° of longitude at 390x496, Babylon inside), time box and fallback |
| I4 Time bar under `pan-y` | yes | §5.10: touch scrubs after 6px of horizontal movement or on a tap; bar maths parametrised |
| I5 Double tap | yes | §4.4: map only, single tap acts at once |
| I6 Family tree empty (V5) | yes | §5.11: cause found in `limitOffset` (checked against the code: it clamps to `[available - scaled, 0]`), margin fix, regression test, not-in-tree message |
| I7 Active tab on research routes | yes | §2.2: `activeNav` with `useMediaQuery` in `App.tsx`, plus a test |
| I8 Italian labels | yes | §2.1, §2.2, §7.1: short `shell.tab.*` keys and two-line wrap; short search key |
| I9 Landscape | yes | §1.8 |
| I10 Full bleed vs gutter | yes | §1.4: `--gutter-start` / `--gutter-end`, plus the after-audit `scrollWidth` check |
| I11 Selection sheet API | yes | §4.5: `SelectionSheet`, `EntrySelection` with three states, `SelectionList`, `returnFocus`, renamed |
| I12 Accessibility | yes | §1.9; also §3 (ChartTable region) and §5.6 |
| I13 Empty states, keyboard, light theme | yes | §1.10 |
| I14 Research entry points | yes | §2.2 (one list), §4.1 item 6, §5.1 |
| I15 Build order | yes | §7 and §7.1: i18n added once by task 1, period strip CSS split out, test files owned per task |

### §7 check

- Every task lists the files it owns, its dependencies and a model tier.
- Within each wave the owned files are disjoint. Checked:
  - wave B: tasks 2, 3, 4, 14, 15, 16;
  - wave C: tasks 5, 12, 13;
  - wave D: tasks 6 to 11, one view folder each.
- Shared files move across waves in order:
  - `timeline.css`: task 1 (wave A), then 3 (wave B), then 5 (wave C);
  - `styles/shell.css`: task 1, then 2;
  - `PeriodStrip.tsx`: task 1 (import line only), then 4.
- All test files the tasks name exist: `App.test.tsx`, `components/ui/ui.test.tsx`,
  `pages/VersePage.test.ts`, `pages/StudyPage.test.tsx` and the e2e specs.
- The opus / sonnet split matches the judgment-heavy / mechanical split.

### §9 check

None of the 36 decisions breaks §8, uses red for something that is not a danger, or is infeasible.

- #7 (pinch zooms the time window): adds to §8.2, does not contradict it. One finger still scrolls and never moves the window.
- #10 (`limitOffset`) and #25 (pinned years move to `--select`): change desktop. That is listed in §6 and is allowed.
- #18: the bounding-box arithmetic works out (see I3 above).

### Notes for the task briefs (not blocking)

1. **Task 11, spiral wheel.** `usePanZoom` calls `preventDefault()` and zooms on every wheel event
   (`timeline/ui/panZoom.ts`, the `wheel` listener), not only Ctrl + wheel. If the spiral's pan and
   zoom layer is bound at desktop widths, a plain wheel over the spiral stops scrolling the page.
   That breaks §6 ("wheel behaviour … the spiral's scale" unchanged). Task 11 binds it only under
   761px: `pan.bind(narrow ? el : null)`, inside its own folder.
2. **Test files nobody owns in a later wave.**
   - `timeline/ui/layout.test.tsx` (task 3, wave B) renders `RegionsView`, `GenealogyView` and `PropheciesView`, which tasks 7, 10 and 8 change in wave D.
   - `timeline/ui/controls.test.tsx` (task 4) also tests `Disclosure` and `ChartTable` (task 3, same wave) and `useHoverCard` (task 5).

   If a later task breaks one of these tests, the "stop and report" rule applies. The PM should
   expect it and make the one-line fixes when merging, in wave order.
3. **No owner for the `.tl-lane-label` style.** §4.2 defines the class, but no task owns it.
   Task 4 should put it in `chartScroll.css`, so tasks 6, 7 and 8 only use the class.
