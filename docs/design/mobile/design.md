# BibliaMap on phones: design

Status: revised after review, 2026-12-05 (`review.md`: 2 critical, 15 important, 14 minor; what
was decided while resolving them is in section 9). Nothing here is implemented; no CSS or TSX was
changed. The problems it answers are listed in section 0; screenshots of today's state are in
`before/` (`<screen>-390.png`; `-390-detail.png` is the first screen, `-390-chart.png` is scrolled
to the chart; the other widths were measured and can be regenerated with `audit.js`).

Paths are relative to `frontend/src/` unless they start with `docs/`.

## 0. Problems this design answers

Measured at 360, 390, 414 and 768px with Playwright (viewport only: no real phone and no touch
emulation; gesture findings come from the code). Severity: A = unusable or unreadable on a phone,
B = hard to use, C = polish.

Already right: no horizontal page scroll anywhere; 16px gutter on phones and 20px at 768; top bar
and bottom tab bar under 1100px; default buttons 44px and small buttons, chips and tabs with a
44px hit area; the verse graph pans and pinches; red is used only for errors and delete actions.

| # | Sev | Where | Problem | Screenshot in `before/` | Section |
| --- | --- | --- | --- | --- | --- |
| S1 | B | Shell | Top bar: five controls in 328px, edition select cut to "St…", all under 44px high | `home-390.png` (measured at 360) | 2.1 |
| S2 | B | Shell | 7 tabs: 46px each at 360, "Timeline" and "Research" touch | `home-390.png` (measured at 360) | 2.2 |
| S3 | A | All | Selects and inputs render at 14px (12px for the small select): iOS zooms on focus | all | 1.3 |
| P1 | C | Home | "Try" chips 28px high | measured at 768 | 5.1 |
| P2 | C | About | Keyboard shortcuts shown on touch devices | `about-390.png` | 5.2 |
| P3 | B | Read | Chapter navigation only at the top of a 5,900px page | `read-390.png` | 5.3 |
| P4 | C | Read | "+30" button 47x30 | `read-390.png` | 5.3 |
| P5 | C | Verse | One-digit picker crumbs 28px wide | `verse-390-detail.png` | 5.4 |
| P6 | C | Verse | Eight verse actions in two uneven rows | `verse-390-detail.png` | 5.4 |
| P7 | C | My study | "New collection" squeezes the title to 130px; history link 25px high | `study-390.png` | 5.5 |
| P8 | B | Insights | Matrix: 66x66 cells in 313px, 9px axis labels, value only on hover | `insights-chord-390.png` | 5.6 |
| P9 | B | Book profile | Chapter bars are links 11 to 14px wide | `book-390.png` | 5.6 |
| P10 | C | Insights | Tab strip cut with no sign it scrolls; "Hub verses" header wraps to four lines | `insights-390.png`, `book-390.png` | 3, 5.6 |
| R1 | B | Research | An opened article starts about 550px down, under the list | `research-390.png` | 5.7 |
| R2 | C | Research | Search 36 high, filters 38, rows 37 | `research-390.png` | 5.7 |
| T1 | A | Timeline | Fixed-viewBox charts stretched to 313px: labels render at 3 to 4.5px | `timeline-main-390-chart.png`, `timeline-regions-390-chart.png` | 4.2 |
| T2 | A | Timeline | Chart far below the first screen: main 1,230px, regions 1,000px, genealogy 2,520px | `timeline-*-390-detail.png` | 4.1 |
| T3 | A | Timeline | No pinch; on the main chart a touch drag is taken by the browser (no `touch-action`) | code | 4.4 |
| T4 | B | Timeline | Period strip squeezed to about 130px; grips 10px; 10 and 11px text | `timeline-main-390-chart.png` | 4.3 |
| T5 | B | Timeline | Raw buttons under 44px: zoom 30x30, chips 33, segments 38, selects 36 | all timeline | 4.6 |
| T6 | B | Timeline | A tap fills a panel one or two screens below; hover cards and "year follows the mouse" have no touch equivalent | `timeline-regions-390.png` | 4.5, 1.6 |
| T7 | C | Timeline | Period window drawn in `--accent`; it is a selection | code | 1.5 |
| V1 | B | Main | Fulfilment title column 60px wide, words break | `timeline-main-390.png` | 5.8 |
| V2 | B | Regions | Chart 1,585px high; chevrons 20x20; event hits 13px high | `timeline-regions-390-chart.png` | 5.9 |
| V3 | A | Map | Map 325x202, no pinch, lens covers a fifth, time bar 33px high | `timeline-map-390-detail.png`, `timeline-map-390-chart.png` | 5.10 |
| V4 | A | Family tree | Viewport 772px high with `touch-action: none` on an 800px screen: scroll trap | `timeline-genealogy-390-chart.png` | 5.11 |
| V5 | A | Family tree | Viewport opens empty at 390px (confirm on a real phone) | `timeline-genealogy-390-chart.png` | 5.11 |
| V6 | B | Family tree | About 35 "hidden generations" buttons (1,300px) above the tree | `timeline-genealogy-390-detail.png` | 5.11 |
| V7 | B | Spiral | Page 10,100px long; side panels capped at 330px | `timeline-spiral-390.png` | 5.12 |
| V8 | B | Prophecies | List titles cut; chain cards half width | `timeline-prophecies-390.png` | 5.13 |
| V9 | B | Review | Export bar covers rows; row buttons 45x30; inputs 14px | `timeline-review-390.png` | 5.14 |
| X1 | B | Tablet | Charts at 0.63 scale at 768 (11px labels at 7px) | measured at 768 | 4.2 |

32 problems: 9 A, 15 B, 8 C. None fixed in this pass.

Not checked: real devices (iOS Safari zoom on focus, safe areas, `dvh`, pinch delivery); light
theme; Italian labels (longer: watch the tab bar and segmented controls); landscape; sheets in
their open state; collection and print views of My study.

## 1. Rules that apply everywhere

### 1.1 Breakpoints

Keep the three bands the code already uses. Do not add new ones.

| Band | Query | Shell | Gutter |
| --- | --- | --- | --- |
| Phone | `(max-width: 760px)` | top bar + bottom tab bar (6 tabs) | `--space-4` (16px), or the safe-area inset when larger |
| Tablet | `(760px < width <= 1100px)` | top bar + bottom tab bar (7 tabs) | `--space-5` (20px) |
| Desktop | `(min-width: 1101px)` | sidebar | unchanged |

Three extra queries:

- `(width < 900px)`: the timeline's own breakpoint (`timeline/ui/timeline.css`). The view switcher
  appears here, and from now on the timeline's phone frame and the charts' "scroll mode" start here
  too (section 4).
- `(pointer: coarse)`: tap-size rules. Always write tap-size rules as
  `@media (max-width: 760px), (pointer: coarse)` (the form `pages/insights/insights.css` uses), so a
  touch tablet or a touch laptop gets 44px targets as well. The existing hit-area block at the end
  of `styles/ui.css` uses only `(max-width: 760px)`; extend it to this form.
- `(orientation: landscape) and (max-height: 500px)`: a phone held sideways (section 1.8). New.

Design sizes: 360, 390, 414 wide (phone, portrait), 768 (tablet) and 844x390 (phone, landscape).
Everything below must hold at 360.

### 1.2 Tap targets

- Minimum 44x44px: `--tap-min`.
- Controls that are drawn smaller keep their look and get an invisible hit area with the `::after`
  pattern at the end of `styles/ui.css` ("Touch targets (phones)"). This already covers
  `.ui-button--sm`, `button.ui-chip`, `.ui-chip__remove` and `.ui-tabs__tab`.
- Controls that are not covered today, and must be (details per page):
  - shell: `.shell-search` trigger (44x38), `.dataset-badge select` (36), language buttons (38),
    `.ui-theme-toggle` (36);
  - every raw timeline button: `.tl-seg button`, `.tl-zoom button` (30x30), `.tl-period > button`,
    `.tl-period-segment` (40), `.tl-period-grip` (10x40), `.tl-disclosure > button`, `.main-chip`,
    `.main-mini` (33), `.map-primary` (34), `.map-tools button`, `.map-region-name` (28),
    `.regions-chevron` (20x20), `.regions-event-hit` (13 high), `.gen-kin-row` (37),
    `.tl-zone-handle` (4px wide);
  - research: search input and filter buttons (36 to 38), article rows (37);
  - review: row buttons (45x30), text inputs (36);
  - study: `.study-history__link` (25 high);
  - verse: `.vs-picker__crumb` (28 wide);
  - book profile: `.ins-spark__bar` (11 to 14 wide).
- Two targets next to each other keep at least `--space-2` (8px) between them.

### 1.3 Type

Only the scale in `styles/tokens.css`. No new sizes, no new families.

| Use | Token | Rendered on a phone |
| --- | --- | --- |
| Hero title (home only) | `--text-4xl` | 36px |
| Page title | `--text-2xl` under 761px (`styles/shell.css`, `.page-header h1`, as today); `--text-3xl` from 761px | 28px |
| Panel title (serif) | `--text-xl` | 22px |
| Scripture | `--text-lg`, `--leading-scripture` | 18px |
| Body | `--text-md`, `--leading-normal` | 16px |
| Controls, dense UI | `--text-sm` | 14px |
| Captions, eyebrows | `--text-xs` | 12px |
| Chart labels, tab-bar labels, kbd | `--text-2xs` | 11px |

Two hard rules:

1. Every `input`, `select` and `textarea` renders at `--text-md` (16px) in the phone and coarse
   bands. Today most are 14px and the small select is 12px, which makes iOS zoom the page on focus.
   One rule in `styles/ui.css` for `.ui-input, .ui-select, .ui-textarea`, plus the raw controls
   listed per page (`.dataset-badge select`, `.tl-view-switch select`, `.main-actions select`,
   `.main-picker select, .main-picker input`, `.gen-strip select`, research and review inputs,
   verse connection filter, `.ui-select--sm`).
2. No text renders smaller than 11px (`--text-2xs`). Today SVG labels are 11px in viewBox units and
   the SVG is scaled down to the screen, so they render at about 3px. Section 4.2 fixes the scale;
   the 9px and 10px SVG sizes (`.main-tick`, `.main-pill`, `.regions-number`, `.ins-matrix__axis`,
   `.tl-period-segment small`) go up to 11.

   One exception, stated on purpose: the spiral at 1x on a phone is an overview of shape and
   colour. Its text labels are hidden under 2x (section 5.12) instead of being drawn at 5px; the
   table under the chart carries them.

### 1.4 Spacing and surfaces

- Side gutter on phones: `max(var(--space-4), env(safe-area-inset-left / right))`, as
  `styles/shell.css` sets it on `.main-surface` today; `--space-5` from 761 to 1100px.
- The gutter becomes two layout variables on `.main-surface`, with exactly today's expressions:
  `--gutter-start` and `--gutter-end` (`padding-inline: var(--gutter-start) var(--gutter-end)`).
- Full bleed is always written with them:
  `margin-inline: calc(var(--gutter-start) * -1) calc(var(--gutter-end) * -1)`. Never with
  `--space-4`: on a notched phone in landscape the gutter is the safe-area inset, and at 768 it is
  20px, so a fixed 16px bleed either causes page scroll or stops short of the edge. A full-bleed
  surface that holds controls pads them back in with the same variables.
- Card and panel padding on phones: `--space-4`. Gap between page sections: `--space-5`.
- Radii: panels `--radius-lg`, controls `--radius-sm`, pills `--radius-full`. Several timeline files
  use literal `6px`, `8px`, `10px`, `12px`; when a rule is touched, switch it to the token.
- No horizontal page scroll. Wide content (tables, charts, tab strips) scrolls inside its own
  container, with `overscroll-behavior-x: contain` so the edge of the inner scroll does not trigger
  browser back-swipe. The after-audit checks `scrollWidth === clientWidth` on the document at 360,
  390, 414, 768 and 844x390.
- Sticky and fixed layers: `--z-sticky` for in-page sticky bars, `--z-nav` for the tab bar,
  `--z-overlay` for sheets.

### 1.5 Colour

- No new colours.
- Selection, pressed state, "you are here", the current tab, the selected mark in a chart, the
  period window: `--select`, `--select-soft`, `--on-select`.
- `--danger` and `--danger-soft` only for destructive actions (delete collection, clear history,
  clear marks) and error states. The audit found no violation today (uses are in `styles/shell.css`
  error banner and `study/study.css` delete actions); keep it that way in the new sheets.
- The period window in `timeline/ui/timeline.css` is drawn with `--accent`. It is a selection, so
  it moves to `--select` (border) and `--select-soft` (fill). Same for `.tl-period-grip::after`.
- Year marks. A year the user has set is a selection and moves to `--select`: the pinned year flag
  (`timeline/ui/YearFlag.tsx` when pinned, the regions year cursor when pinned, main's year line)
  and the current-year flag on the map's time bar. A year that only follows the mouse (desktop
  hover, not pinned) stays `--accent`, so "pinned" and "just passing" look different.

### 1.6 Hover

Nothing may depend on hover. Where a hover card exists (`timeline/ui/HoverCard.tsx`, chart tooltips
in insights), a tap selects the mark and the same content appears in the selection panel or in the
selection sheet (section 4.5). Hover cards are not shown for `pointerType === 'touch'`. Help text that
says "hover", "mouse wheel", "Ctrl + wheel" or "double-click" gets a touch wording (new i18n keys,
chosen with `useMediaQuery('(pointer: coarse)')`): "tap", "pinch", "drag".

### 1.7 Bottom sheets

Use the existing `components/ui/Sheet.tsx` with `side="bottom"` (or `side="responsive"`, which is a
bottom sheet under 760px). It already has a 44px close button, safe-area padding and full-width
footer buttons on phones. Do not write another overlay.

### 1.8 Landscape

A phone held sideways (for example 844x390) is in the tablet band by width: inline edition,
language and theme in the top bar, 7 tabs, and scroll mode for charts (under 900px). The only
problem is height: top bar 56 + tab bar 68 + sticky period strip 48 leave about 218px.

Rules for `(orientation: landscape) and (max-height: 500px)`:

- Tab bar: icons only, 48px high. Labels are visually hidden (`.visually-hidden` on the label
  span), each tab keeps its accessible name and a 44px target. `--tabbar-h` becomes `3rem` in this
  query (`styles/shell.css`).
- The period strip is not sticky (`position: static`); it scrolls away with the page.
- Map, family tree, spiral and verse graph viewports:
  `height: min(62dvh, calc(100dvh - var(--topbar-h) - var(--tabbar-h) - 4rem))`. The `4rem` keeps a
  strip of page above or below the viewport to scroll the page by, so a `touch-action: none`
  surface never fills the gap between the bars.
- Bottom sheets: `max-height: calc(100dvh - var(--space-4))`; content scrolls inside (the `Sheet`
  already scrolls its body; check at 844x390).
- Everything else follows the tablet band. No landscape-specific layouts.

`audit.js` gains the 844x390 viewport.

### 1.9 Accessibility of the new parts

- Scroll containers that hold a chart or the insights matrix (`.tl-chart-scroll`, the matrix
  scroller): `tabIndex={0}`, `role="region"`, `aria-label` = the chart's title (key
  `timeline.chart.scrollRegion`), so they scroll from the keyboard and pass axe's
  `scrollable-region-focusable`.
- Sticky HTML lane labels over a chart: `aria-hidden="true"`; the SVG and the table carry the
  names.
- "Filters" button: `aria-haspopup="dialog"`, accessible name with the count ("Filters, 2 active" /
  "Filtri, 2 attivi", key `timeline.filters.openActive`); without active filters just "Filters".
  The settings button in the top bar: `aria-haspopup="dialog"`, name "Edition and display".
- "About this view" button: the disclosure pattern (`aria-expanded`, `aria-controls`). Only one copy
  of the description is rendered; the choice between toggle and plain text is made with
  `useMediaQuery('(width < 900px)')`, not with CSS, so the text is not read twice.
- Book profile on phones: the chapter bars leave the tab order (`tabIndex={-1}`, the chart
  `aria-hidden`), and the "Connections of one chapter" select is the keyboard and screen-reader
  path (section 5.6).
- Reduced motion: every scripted scroll (centring the selected chapter, scrolling the active tab
  into view, syncing the strip and the chart) uses `behavior: 'auto'` under
  `prefers-reduced-motion`, and `scrollIntoView` uses `block: 'nearest'` so the page does not jump.
- Focus order on a timeline page follows the DOM order of section 4.1: control row, period strip,
  chart scroller, zoom bar, legend, table, selection panel.
- When a sheet opened from a chart mark closes, focus goes to the chart's scroll region (a tap on
  an SVG mark leaves focus on `body`, so the native `<dialog>` has nothing to return to).

### 1.10 Empty states, the on-screen keyboard, light theme

Empty states (one sentence in `--ink-2`, `--text-sm`, and the action that gets out of it):

| Where | State | Shows |
| --- | --- | --- |
| Filters button | no active filter | no count pill; name "Filters" |
| Regions | every lane collapsed because nothing is in the window | `timeline.regions.noneInWindow` + "Show all regions" |
| Family tree | the selected person has no node in the tree shown | `timeline.genealogy.notInTree` in a `TimelineEmpty`-style box, not a blank well |
| Family tree, hidden generations search | no match | `timeline.genealogy.hiddenNoMatch` |
| Map, "On the scene" | nobody in this year | `timeline.map.sceneEmpty`; the heading stays |
| Research | search or filter with no result | `research.noResults` + a "Clear" button |
| Selection sheet | entry loading / failed / not in this set | the same three states `SelectionPanel` has (section 4.5) |

On-screen keyboard: under 761px the tab bar and the review export bar are hidden while a text
field has focus, or they float over the content above the iOS keyboard:
`.app-shell:has(:is(input:not([type="checkbox"], [type="radio"], [type="range"]), textarea):focus-visible) .nav-list { display: none; }`
(and the same for `.review-marks`). Selects are left out: they open a picker, not a keyboard.
Sheets that contain a search field (hidden generations, `PeoplePicker`) put the field first so it
stays above the keyboard.

Light theme: every changed screen is checked in light as well as dark. Known points to look at:

- period window: `--select-soft` is 10% black over `--bg-sunken`; the `--select` border must keep
  3:1 against the track (it is near black on a light track, so it should pass; measure it);
- the stroke halo of SVG labels (`paint-order: stroke; stroke: var(--bg-sunken)`) on the
  full-bleed well;
- the fade masks on scroll containers (masks use alpha only, so they follow the theme).

The after-audit adds light-theme screenshots at 390.

## 2. Shell

Files: `App.tsx`, `styles/shell.css`, `components/VerseSearchTrigger.tsx` + `.css`,
`components/DatasetBadge.tsx`, `components/LanguageSwitcher.tsx`, `components/ui/ThemeToggle.tsx`,
`components/shell.test.tsx`, `e2e/shell.spec.ts`.

For the implementer: there is no separate top-bar element. Under 1101px the phone top bar is
`aside.sidebar` restyled as a row, and the tab bar is `nav.nav-list` fixed to the bottom
(`styles/shell.css`, `@media (max-width: 1100px)`).

### 2.1 Top bar (phone)

Today five controls share 328px: brand mark, search icon, edition select (cut to "St…"), EN/IT,
theme. All are under 44px high.

```
360px
+------------------------------------------+
| (B)  [ Q  Search a verse             ] (=)|   56px high, sticky
+------------------------------------------+
  44px  flex: 1, 44px high               44x44
```

- Brand mark: 32px image inside a 44x44 link to home. No word mark on phones (as today).
- Search: the trigger becomes a field-shaped button that fills the row: icon + short placeholder
  text, `--text-md`, `--ink-3`, height `--tap-min`, radius `--radius-md`, one line with
  `text-overflow: ellipsis`. It still opens the palette (`VerseSearchPalette`); it is not a real
  input. The text is a new short key `shell.search.short` ("Search a verse" / "Cerca un
  versetto"): the hero's long placeholder ("Cerca un versetto, per es. Giovanni 3:16") does not fit
  the 210px the field has at 360. The hero on Home keeps the long one.
- Settings button `(=)`: a 44x44 icon button (lucide `SlidersHorizontal`), name "Edition and
  display" (`shell.settings.open`), `aria-haspopup="dialog"`. It opens a bottom sheet (new
  `components/ShellSettingsSheet.tsx`, built on `Sheet`, `side="bottom"`):
  - "Edition": the editions as a radio list built from the same `datasets` array `App.tsx` already
    holds (name + one-line description), 56px rows, the current one with `--select` border and
    `--select-soft` background. It is its own small list; it does not import from `HomePage.tsx`;
  - "Language": the EN / IT segmented control (`LanguageSwitcher`), 44px high, full width;
  - "Theme": the theme toggle (`ThemeToggle`) as a labelled row;
  - links: About, Source code.
- The inline `DatasetBadge`, `LanguageSwitcher` and `ThemeToggle` are hidden under 761px and shown
  from 761px up exactly as today.
- The bar stays `position: sticky; top: 0` with `--z-sticky`. Its height becomes a layout variable
  on `.app-shell`: `--topbar-h: calc(3.5rem + env(safe-area-inset-top))`, the same expression as
  the bar's `min-height`, so the sticky period strip (4.3) and the read navigation (5.3) never
  slide under a notch.

Tablet (761 to 1100): unchanged layout; only the tap sizes grow to `--tap-min`.

### 2.2 Bottom tab bar

Today: 7 tabs. At 360 each is 46px wide and "Timeline" and "Research" touch.

Phone (under 761px): 6 tabs. Research leaves the bar (section 8.3).

```
+------------------------------------------+
|  Home  Study  Read  Insights  Time-  My   |   68px + safe area
|   ⌂     ⑂      ▯       ▥     line ◷  study|
+------------------------------------------+
   6 x minmax(0, 1fr), each 57px at 360
```

- `styles/shell.css`: under 761px, `grid-template-columns: repeat(6, minmax(0, 1fr))` and
  `.nav-link[data-nav="research"] { display: none; }`. From 761px the bar keeps 7 tabs.
- Active tab on research routes. The sliding highlight (`hooks/useSlidingIndicator.ts`) looks for
  `[data-active="true"]` and removes itself when that element has `offsetWidth === 0`; the notch is
  drawn by `.nav-link.active::before`. So a hidden active Research link would leave the bar with no
  highlight at all. Fix in `App.tsx`, not in CSS: `activeNav` is computed with
  `useMediaQuery('(max-width: 760px)')`; on phones a `research` route maps to `'timeline'`. The
  Timeline link then gets `active`, `data-active="true"` and `aria-current="page"` through the
  existing code path (on phones Research is a part of the Timeline section), the indicator measures
  a visible element, and `useSlidingIndicator(activeNav)` re-measures because its key changes.
  Desktop and tablet are unchanged. Add a case to `components/shell.test.tsx` (phone query mocked:
  on `/research` the timeline link has `aria-current="page"` and the research link does not).
- Where Research is reached from on a phone (one list, used by 4.1 and 5.1):
  1. the last option of the timeline view switcher (exists);
  2. a "Research behind the timeline" link at the end of every timeline page (4.1);
  3. a "Research behind the timeline" link inside the Home "See the big picture" card (5.1).
- Tab: icon 20px, label `--text-2xs`, weight 600, `min-height: 3.25rem` (already there).
- Labels. A tab is 57px wide at 360, about 53px for text. Under 761px the tabs use short label
  keys `shell.tab.*`; the link keeps its full name (`shell.nav.*`, `timeline.nav.group`) as
  `aria-label`, and tablet and desktop keep the full labels.

  | Tab | EN `shell.tab.*` | IT `shell.tab.*` | IT today |
  | --- | --- | --- | --- |
  | home | Home | Home | Home |
  | verse | Study | Studio | Studio |
  | read | Read | Leggi | Leggi |
  | insights | Insights | Analisi | Statistiche (64px, does not fit) |
  | timeline | Timeline | Tempo | Linea del tempo (three words) |
  | study | My study | Mio studio | Il mio studio (three lines) |

  Labels may wrap to two lines at a space (`text-wrap: balance`, `overflow-wrap: normal`,
  `-webkit-line-clamp: 2`), never inside a word, so "My study" and "Mio studio" sit on two lines
  as "My study" does today. Every single word in the table is 8 characters or fewer and fits 53px
  at 11px weight 600.
- Current tab: icon in `--select`, notch on the top edge in `--select` (already there). No red.
- The saved-verses count stays on "My study" as today.
- The bar height is repeated as the literal `4.25rem` in `shell.css`; it becomes `--tabbar-h` on
  `.app-shell`: `4.25rem`; `8rem` in `(900px < width <= 1100px)` when `.nav-sublist` shows
  (`.app-shell:has(.nav-sublist)`, as today); `3rem` in the landscape query (1.8). Sticky bars at
  the bottom (review marks bar) and toasts sit above it.
- Hidden while a text field has focus (1.10).

### 2.3 Footer links

`.mobile-credit` stays. Hide "Keyboard shortcuts" for `(hover: none) and (pointer: coarse)` (already
done) and give the remaining links a 44px row height.

## 3. Shared components

| Component | File | Phone design |
| --- | --- | --- |
| Page header | `components/PageHeader.tsx`, `styles/shell.css` | Eyebrow, title, description. `description` becomes optional and a new optional `titleAction` slot renders beside the `h1` (one row, `align-items: center`, `gap: var(--space-2)`). Only the timeline uses both (4.1). Actions go under the title, full width. |
| Buttons | `styles/ui.css` | Already 44px (`--btn-h: var(--tap-min)`) and hit areas for `sm`. Extend the hit-area block to `(max-width: 760px), (pointer: coarse)`. |
| Inputs, selects | `styles/ui.css` | 16px text and `min-height: var(--tap-min)` in the phone and coarse bands (rule 1.3). |
| Tabs | `components/ui/Tabs.tsx`, `styles/ui.css` | The strip scrolls sideways inside itself (it does). A 24px fade (mask with `linear-gradient`, alpha only) on each side that has more: `Tabs.tsx` sets `data-overflow-start` and `data-overflow-end` on the list from a scroll listener and a `ResizeObserver` (`scrollLeft > 0`; `scrollLeft + clientWidth < scrollWidth - 1`), and the CSS picks the mask by attribute. On mount and when the active tab changes, the active tab is scrolled into view (`inline: 'nearest', block: 'nearest'`, `behavior: 'auto'` under reduced motion). |
| Chips | `components/ui/Chip.tsx` | No change (hit areas exist). |
| Sheet | `components/ui/Sheet.tsx` | No change. Note for users of it: the sheet renders its children only while open, so state shown in a sheet lives in the caller. |
| Tooltip | `components/ui/Tooltip.tsx` | Not shown on touch; the control's visible label or `aria-label` carries the meaning. |
| Toast | `components/ui/Toast.tsx`, `styles/ui.css` | Fix: `.ui-toast-region` is `bottom: var(--space-4)` with `--z-toast` above `--z-nav`, so toasts cover the tab bar today. Under 1101px: `bottom: calc(var(--tabbar-h) + env(safe-area-inset-bottom) + var(--space-3))`; under 761px also `left: var(--space-4)` so the toast spans the width. |
| Verse search palette | `components/VerseSearch.tsx` + `.css` | Has its own phone rule at 760px; keep it. Make sure the input is 16px. |
| Save verse button, note editor | `components/SaveVerseButton.tsx`, `NoteEditor.tsx` | Textarea at 16px. No layout change. |
| Disclosure (timeline) | `timeline/ui/Disclosure.tsx` | Button row 44px high, full width, chevron on the left as today. |
| Chart table | `timeline/ui/ChartTable.tsx` | Stays the accessible fallback. Table scrolls inside `.tl-scroll` (`tabIndex={0}`, `role="region"`, labelled by the caption); first column sticky (`position: sticky; left: 0; background: var(--surface)`); row height 44px on phones. |

## 4. Timeline: common design

Applies to main, regions, map, genealogy, spiral, prophecies. Files: `timeline/ui/*`,
`pages/timeline/<view>/*`.

### 4.1 Page order on a phone

Today the chart starts 800 to 2,500px down the page (main: 1,230; regions: 1,000; genealogy: 2,520)
because the title, the description, the set switch with its help text, the view select and all the
controls come first.

Target: the top of the period strip is visible on the first screen for every view (at most 330px
from the top at 390x800), and the chart starts right under it. Main has one more strip (the
selected chapter, about 56px), so its chart starts at about 390px; that is accepted.

```
+------------------------------------------+
| (B)  [ Q  Search a verse             ] (=)|  top bar
+------------------------------------------+
| ◆ TIMELINE                               |
| Written → refers to               ( i )  |  title + "about" toggle
| [ Written → refers to        v ] [Filters 2]  view select + filters button
+------------------------------------------+
| [From Adam…|Patriarchs|Israel in…|…] [All]|  period strip, sticky
+------------------------------------------+
|                                          |
|   chart, drawn at natural size,          |
|   scrolls sideways under the finger   →  |
|                                          |
+------------------------------------------+
| [−] [‹]  1513–1473 B.C.E.  [›] [+]       |  zoom bar
| > Legend                                 |  closed
| > Show as a table                        |  closed
+------------------------------------------+
| selection panel / rest of the page       |
| Research behind the timeline →           |
+------------------------------------------+
| Home  Study  Read  Insights  Timeline  My|  tab bar
+------------------------------------------+
```

Everything in this section applies under `(width < 900px)`, chosen in code with
`useMediaQuery('(width < 900px)')` (called "narrow" below); from 900px the page is as today.

1. Description and "About this view". `TimelineLayout.tsx` passes no `description` to
   `PageHeader` when narrow, and passes a `titleAction`: a 44x44 "i" button (`aria-expanded`,
   `aria-controls`, name `timeline.layout.about`). Under the header it renders one collapsible
   block (closed by default) with the description and the view's hint texts: the zoom hint
   (`timeline.zoom.hint`), `timeline.main.hint`, `timeline.map.timeHint`,
   `timeline.genealogy.hint`, each in its touch wording (keys ending in `Touch`, section 7.1).
   Views give their hints to the layout through a new optional prop `about?: React.ReactNode` on
   `TimelineLayout` (plain strings from `t()`, known without the store, so a prop works here). From
   900px the description is plain text in the header and the hints stay where they are today.
2. One control row, rendered by `TimelineLayout`: the view select (`TimelineViewSwitcher`) takes
   the free width (`flex: 1; min-width: 0`), 44px high, 16px text, without the "Timeline views"
   text label (kept as `aria-label`). To its right an empty slot element for the "Filters" button.
3. Filters: section 4.1.1.
4. Period strip directly above the chart (4.3), then the chart (4.2), then the zoom bar (4.6).
5. Legend (`DotLegend` and the per-view legends) inside a `Disclosure` named "Legend"
   (`timeline.legend.title`), closed when narrow. "Show as a table" and "Select in the chart" stay
   as they are, after the legend.
6. A link "Research behind the timeline" (`timeline.layout.researchLink`) at the end of the page,
   rendered by `TimelineLayout` after `children` when narrow, 44px row. (Entry points to Research:
   the list in 2.2.)

Tablet at 768: same order (it is under 900px). From 900 to 1100: today's layout.

#### 4.1.1 The filters sheet: `TimelineFilters`

Why a plain prop on `TimelineLayout` does not work: each view's controls are built inside the
gate's render prop, from state that lives in the view's content component (`MainControls` inside
`MainContent`, `main/MainView.tsx`; `RegionsControls` inside `Regions`,
`regions/RegionsView.tsx`). The layout is their grandparent and cannot be handed that JSX.

Mechanism (the reviewer's proposal, with a context instead of an element id so there is no lookup
by id and no timing problem on first render):

- `TimelineLayout` owns the slot: `const [slot, setSlot] = useState<HTMLElement | null>(null)`,
  renders `<div className="tl-filters-slot" ref={setSlot} />` in the control row and provides
  `{ slot, set }` through a new `TimelineFiltersContext` (`set` is the current `SetId`).
- New `timeline/ui/TimelineFilters.tsx`:

  ```tsx
  <TimelineFilters count={n}>{controls}</TimelineFilters>
  ```

  - Narrow: it renders the "Filters" button into the slot with `createPortal` (nothing while
    `slot` is null), and its own `Sheet` (`side="bottom"`, `size="lg"`, title
    `timeline.filters.title`). Sheet content, top to bottom: the set switch (`SetSwitch`, as a
    full-width two-segment control with its help text), then `children`. Footer: "Done"
    (`timeline.filters.done`, primary), which only closes the sheet. Filters apply as they are
    changed, as today; there is no "Apply".
  - From 900px: it renders `children` in place and nothing else. The `SetSwitch` stays where
    `TimelineLayout` renders it today (`TimelineLayout` skips its own `SetSwitch` when narrow,
    because the sheet shows it).
  - The button: 44px high, label "Filters", and when `count > 0` a `--select-soft` pill with the
    number (`--text-xs`, weight 650). Accessible name per 1.9.
- The sheet's open state is local to `TimelineFilters`. All filter state stays in the views, as
  today: `Sheet` mounts its children only while open, so anything kept inside the sheet's subtree
  is lost on close. That includes open/closed state of a `Disclosure` inside the sheet, which
  resets each time; this is accepted (the hidden-generations list in 5.11 opens closed every time).
- A view with no store yet (loading, error) renders no `TimelineFilters`, so the slot is empty and
  the view select takes the whole row.
- Research (`pages/research/ResearchPage.tsx`) uses the same layout and has no controls of its
  own for the sheet: it renders `<TimelineFilters count={n} />` with no children, so the set switch
  stays reachable (count 1 when "Verified only").
- Each view moves its controls into `<TimelineFilters>`. The `ZoomBar` comes out of the controls
  (it is inside `MainControls` and `RegionsControls` today) and is rendered by the view under its
  chart (4.6) at every width under 900px; from 900px it stays in the controls block.
- Main's header actions (`MainActions`: Books, All curves, Hide uncertain) are passed to
  `TimelineLayout` as `actions` only from 900px; when narrow `MainContent` renders them as the
  first group inside its `TimelineFilters` (it already receives `options`, `onOptions`, `book`,
  `onBook`; it also needs `books`).

`count` = the number of controls that differ from their default. Per view:

| View | Counted (default) |
| --- | --- |
| All | set = "Verified only" (default "Complete") counts 1 |
| Main | each lane switched off (all on); each "Show" option that differs from its default: Modern era, Future, Gap, Labels on the arrows (on), Year line (off), Bible times only (off); a book chosen (All 66 books); All curves (off); Hide uncertain (off) |
| Regions | each lane kind switched off (People, Writing, Events, World history: on); each region switched off (all on). Collapsing lanes is not a filter and is not counted |
| Map | People to show ≠ "Main and secondary"; hand-picked people (1 if any); each layer that differs from the default layer set; a chosen place |
| Family tree | Show ≠ "Main and secondary"; Light up ≠ "Ancestors"; opened hidden generations (1 if any) |
| Prophecies | Modern era or Future switched off (1 each); each kind switched off; each "Fulfilled in" switched off |
| Spiral | each label kind that differs from the default label set; a pinned person |

Each view computes it next to its state with a small pure function (`filterCount(state)`), tested
in the view's test file. The defaults are the values the view starts with today; the implementer
reads them from the `useState` initialisers and the URL-state parsers and must not change them.

### 4.2 Chart scale: "scroll mode"

Problem: every chart is an SVG with a fixed viewBox (main 1128, regions 1110, fan and canon band
1100, spiral 860x800, map 900x560, scrubber 900x96) stretched to the container. On a 390px phone
the main chart is 313px wide, a scale of 0.28: labels render at 3px.

Two kinds of chart, two answers:

| Kind | Charts | Narrow (under 900px) |
| --- | --- | --- |
| Time charts | main, regions lanes, prophecy fan, canon band | scroll mode (this section): drawn at natural width, scrolled sideways |
| Viewport charts | map, family tree, spiral | no scroll mode: a fixed-height viewport with its own pan and zoom (4.4, 5.10 to 5.12) |

How the time charts work today, which scroll mode must respect: each one draws **only the current
time window**, stretched across its whole viewBox (`mainScale`: `x0: 24, width: 1092` in
`main/mainLayout.ts`; regions `GUTTER 150`, `AXIS_WIDTH 946`; fan `X0 20`, `AW 1070`; canon band
`GUTTER 150`, `BW 880`). The window is not a crop of a longer drawing. So in scroll mode there are
two independent things: the **window** (which years are drawn; changed by the strip, the zoom bar,
"All" and pinch) and the **scroll position** (which part of that drawing is on screen; changed by
one finger). A narrower window means the same three screens of width show fewer years in more
detail.

#### The `ChartScroll` contract

New `timeline/ui/ChartScroll.tsx` + `timeline/ui/chartScroll.css`, used by main, regions, fan and
canon band.

```tsx
<ChartScroll width={W} label={title} scale={scale} onVisible={setVisible} ref={api}>
   {/* the view's drawing: the <svg>, hover card, sticky lane labels */}
</ChartScroll>
```

(a) Two elements.

- Outer scroller, `.tl-chart-scroll`: `overflow-x: auto; overflow-y: hidden;
  overscroll-behavior-x: contain; touch-action: pan-x pan-y; scrollbar-width: thin;`,
  `tabIndex={0}`, `role="region"`, `aria-label` (1.9). It owns nothing but native scrolling and the
  edge fades (24px masks, shown by `data-overflow-start` / `data-overflow-end` like the tabs).
- Inner host, `.tl-chart-host`: `width: <W>px` when narrow (1128, 1110, 1100), `width: 100%` from
  900px; the SVG inside is `width: 100%; height: auto` as today. **The wheel, pinch, drag and
  hover code of the view binds to the inner host** (`api.host`), never to the scroller, so
  `getBoundingClientRect()` on it keeps giving fractions of the whole drawing and the existing
  maths (`MainChart.tsx:206`/`:210`, `CanonBand.tsx:47`/`:48`, `FanChart.tsx:63`/`:73`) stays
  valid. Regions binds its wheel to the well (strip + chart) today (`RegionsView.tsx:121`); when
  narrow it binds to the host instead, and from 900px it keeps the well, so desktop is unchanged.
- From 900px `ChartScroll` still renders both elements, but the scroller has `overflow: visible`
  and no region role or tab stop: one DOM shape, nothing scrolls, desktop behaves as today.

(b) Window changes reset the scroll. When the window changes from the strip, the zoom bar's
buttons or "All", `scrollLeft` is set to 0: the new window's start is at the left edge. (Stated
plainly because the first draft said "scroll to the window's start", which is always 0.) Two
exceptions: a pinch (c), and a programmatic "show this mark" (`api.reveal(x)`, used by 5.8 and
5.13), which centres viewBox x in the scroller after the window change has rendered.

(c) Pinch keeps the year under the fingers. On pinch start the view records the anchor:
`midX` = the pinch midpoint's x in host pixels, `y0 = scale.invert(midX * W / hostWidth)`, and
`offset = midX - scrollLeft` (the midpoint's x inside the scroller). The view zooms the window
around `y0` with its existing zoom function (the same one Ctrl + wheel calls). After the new
window has rendered (in a layout effect keyed on the scale), it sets

`scrollLeft = newScale.x(y0) * (hostWidth / W) - offset`

clamped to `[0, scrollWidth - clientWidth]`. `ChartScroll` exposes this as
`api.anchor(year, offset)`; the view calls it with the values it stored. If `y0` falls in a zone
where `invert` returns null (main's gap), the anchor is the nearest edge of the main zone.

(d) Visible range for the period strip. `ChartScroll` reports, on scroll and on resize
(`requestAnimationFrame`-throttled), the years at the scroller's edges:

`[scale.invert(scrollLeft * W / hostWidth), scale.invert((scrollLeft + clientWidth) * W / hostWidth)]`

clamped to the window. `scale.invert` already handles main's gap, modern and future zones; where
it returns null for an edge (the edge is inside the left gutter, the gap, or the modern or future
zone), that edge reports the window's start or end. The view passes the pair to `PeriodStrip` as
`visible` (4.3).

(e) Regions measures the drawing, not the container. `RegionsView` passes
`drawing.clientWidth` to `chartLayout(…, chartWidth)`, where
`eventRowHeight = 13 * VIEW_WIDTH / chartWidth`: at 313px that is 46 per event row, which is why
the regions chart is 1,585px high on a phone. In scroll mode the measured element is the inner
host (1110px), so `eventRowHeight` returns to 13 and the chart's height drops to roughly what
desktop shows.

(f) Pinch and the browser. The scroller is `touch-action: pan-x pan-y`, so the browser owns
one-finger panning and the page never gets stuck. A two-finger gesture is read from touch events
on the inner host (4.4). `preventDefault()` is called on `touchmove` only while two touches are
down and only when `event.cancelable` is true. If it is not cancelable (the browser has already
started a native scroll for this gesture), the pinch is ignored until all fingers lift; the zoom
bar is the fallback. This must be tried on a real iOS and a real Android phone before T3 is
closed.

Other points:

- The well bleeds to the screen edges when narrow (1.4: `--gutter-start` / `--gutter-end`,
  `border-radius: 0; border-inline: 0`), so the chart uses the full width. The strip and the zoom
  bar inside the well are padded back in by the gutter.
- Row labels that sit in the SVG's left gutter (lane names in main and regions, the book gutter
  in the canon band) scroll away. Each of these views adds sticky HTML labels inside the host: one
  `<span className="tl-lane-label" aria-hidden="true">` per lane, absolutely positioned at the
  lane's `y` (scaled by `hostWidth / W`), `position: sticky; left: var(--space-2)`, `--text-2xs`,
  weight 700, `--ink-2`, background `--bg-sunken`, `pointer-events: none`. The SVG's own lane
  names stay (they are what desktop and screen readers use). In regions the lane names are SVG
  `<text>` in the 150-unit gutter (`RegionLane.tsx:125`) and only the chevron is HTML: the chevron
  button moves into the sticky label there (5.9).
- From 900px: unchanged (stretched to the container, as today).

Why this and not a responsive re-layout: decided in 8.1.

### 4.3 Period strip

Files: `timeline/ui/PeriodStrip.tsx`, `timeline/ui/periodStrip.css` (the strip's rules, moved out
of `timeline.css` by task 1, section 7).

Today on a phone the strip shares its row with the "PERIOD" label (76px), two arrow buttons and
"All", which leaves about 130px for the strip itself.

```
+--------------------------------------+-----+
|[From Adam to t…][Patriarchs][Israel i…]| All |   48px high
| 4026 B.C.E.     2370        1728      |     |
+--------------------------------------+-----+
   strip scrolls sideways by drag          44x44
```

- Stays directly above the chart, inside the well, on every time chart.
- Narrow: the "PERIOD" eyebrow is visually hidden (`.visually-hidden`; the group keeps its
  `aria-label`), and the `‹` `›` buttons are hidden for `(pointer: coarse)` (the box scrolls under
  the finger). The strip box takes the full width minus the "All" button.
- Track height 44px (`--tap-min`), was 40. Segment label `--text-xs` weight 650; year
  `--text-2xs`.
- "All": 44x44, pressed state with `--select-soft` and `--select` (already).
- Sticky when narrow: `.tl-period { position: sticky; top: var(--topbar-h); z-index: 1;
  background: var(--bg-sunken); }`, so the strip stays in view while a tall chart scrolls under it.
  It un-sticks when the well ends. Not sticky in landscape (1.8).
- Gestures on the strip:
  - drag on the strip background: scrolls the strip (`.tl-period-box { touch-action: pan-x; }`);
  - tap a segment: the window snaps to that period (as today);
  - drag the window: moves it (`touch-action: none` on `.tl-period-window`, already);
  - drag a grip: resizes. The grip keeps its 3x16 mark and gets a 44px-wide hit area in the coarse
    band (`::before`, `inset-inline: -17px`). When the window is narrower than 104px the hit areas
    are cut so they never meet: the middle 16px of the window always belongs to the window itself
    (drag to move), and each grip takes half of what is left on its side plus its outside part.
- Window colour: `--select` border, `--select-soft` fill (rule 1.5).
- The strip as the chart's map. New optional prop `visible?: [number, number] | null` (from
  `ChartScroll`, 4.2 d). When set and narrower than the window, the strip draws two 1.5px `--ink`
  lines at those years (the `.tl-period-year` style) with a `--select-soft` band between them,
  inside the window, and keeps the band in view by scrolling the strip box (`behavior: 'auto'`
  under reduced motion). The band is not interactive; `aria-hidden`. The group's `aria-label` adds
  "In view: {range}" (`timeline.period.visible`).
- Changing the window from the strip resets the chart's scroll to 0 (4.2 b).

### 4.4 Touch gestures

One table for all views. "Wheel" is today's desktop behaviour and stays.

| Surface | Desktop (unchanged) | One finger | Two fingers (pinch) | Double tap | Page scroll |
| --- | --- | --- | --- | --- | --- |
| Time charts: main, regions, fan, canon band | wheel scrolls the page; Ctrl/⌘ + wheel zooms the window; drag pans the window | horizontal: scrolls the chart inside its container (native); vertical: scrolls the page (native) | zooms the time window around the pinch centre (the same zoom as Ctrl + wheel), anchored per 4.2 c | nothing | never blocked: `touch-action: pan-x pan-y` |
| Period strip | drag window and grips | 4.3 | none | none | vertical drags scroll the page except on the window and grips |
| Map | wheel zooms; drag pans | pans the map | zooms around the pinch centre | zooms in (1.5625x, two wheel steps) at the tap | map is at most 62dvh high, so there is always page above or below to grab |
| Map time bar (scrubber) | wheel changes the year; drag scrubs | horizontal drag scrubs the year; a tap sets it (5.10) | none | none | `touch-action: pan-y`: vertical drags scroll the page |
| Family tree | wheel zooms; drag pans | pans | zooms around the pinch centre | nothing | viewport at most 60dvh |
| Spiral | Ctrl/⌘ + wheel changes the spiral scale | at 1x: scrolls the page; when zoomed in: pans | zooms the drawing 1x to 3x | nothing | `touch-action: pan-y` at 1x, `none` when zoomed; viewport at most 62dvh |
| Verse graph ("Map" mode on the verse page) | wheel zooms; drag pans | pans (exists) | zooms (exists) | none | cap height at 60dvh on phones |

Single tap and double tap. A single tap always acts at once (no delay): on a mark it selects and
opens the selection sheet (4.5); on empty space in regions and main it pins the year (5.8, 5.9);
on empty map it clears the pick. Double tap exists only on the map, where a single tap on empty
space is harmless and a second tap can zoom. It is left out of the time charts (the first tap
opens a modal sheet, so the second would land on its scrim and close it), the tree and the spiral
(a tap selects; telling one tap from two would need a 350ms wait on every tap, which `TreeCanvas`
only accepts today for names that have a second meaning). There, zooming is pinch or the `+` /
`−` buttons.

Who owns what:

| Element | Owns |
| --- | --- |
| `.tl-chart-scroll` (outer) | native one-finger scroll, keyboard scroll, edge fades. No listeners that zoom or pan |
| `.tl-chart-host` (inner) | Ctrl + wheel (`useTimeChartWheel`), pinch (`usePinchZoom`), mouse drag-to-pan (`useDragPan`), hover, tap |
| `.tl-period-box` | native horizontal scroll of the strip |
| `.tl-period-window`, `.tl-period-grip`, `.tl-zone-handle` | their own pointer drags (`touch-action: none`) |
| `.map-interaction`, `.gen-viewport`, the spiral's zoom layer | all pointer gestures (`touch-action: none`; the spiral `pan-y` at 1x) |

Implementation notes:

- Reference for pointer-based pan + pinch: `pages/verse/VerseGraph.tsx` (a `Map` of active
  pointers).
- `timeline/ui/wheel.ts`:
  - `bindDrag(el, move, end, { touch })`: a new options argument; with `touch: false` it ignores
    `pointerType === 'touch'`. `useDragPan` gets the same option; the time charts pass
    `touch: false` when narrow, because the native scroll does the panning there. Mouse and pen
    keep today's drag-to-pan at every width.
  - New `usePinchZoom(ref, { onStart(midClientX, midClientY), onZoom(factor), onEnd() })`. Touch
    events on the host: `touchstart` with a second touch starts a pinch (calls `onStart` with the
    midpoint); `touchmove` with two touches calls `onZoom(distance / previousDistance)` when the
    change is over 2%, and `preventDefault()` under the rule in 4.2 (f); `touchend` /
    `touchcancel` with fewer than two touches ends it. Listeners are `{ passive: false }`.
    A pinch counts as a drag for the "no click right after" guards.
  - `MainChart.tsx`, `RegionsView.tsx`, `FanChart.tsx`, `CanonBand.tsx` call it next to
    `useTimeChartWheel`, with the same zoom callback, and do the anchor step of 4.2 (c).
- `timeline/ui/panZoom.ts` (`usePanZoom`, used by the tree and, new, by the spiral): track active
  pointers; with two, call `zoomBy(distance ratio, midpoint)` and pan by the midpoint's movement.
  The element is `touch-action: none`, so pointer events are enough here.
- `pages/timeline/map/MapCanvas.tsx` has its own drag code (`drag` ref + pointer capture): add the
  second pointer the same way and call `zoomAt(view, ratio, midpoint)`; double tap = two
  `pointerup` of type touch within 300ms and 24px, without movement.
- `pages/timeline/main/main.css`: `.main-drawing` has no `touch-action` today, so on a phone the
  browser cancels the drag and nothing pans. Scroll mode replaces it.
- No gesture is the only way to do something. Every zoom has `−` / `+` buttons (the zoom bar, the
  map and tree tools), every pan has `‹` / `›` or the period strip, and every chart has "Show as a
  table".
- Tests to add with the implementation: 7.2.

### 4.5 Selecting a mark on a phone

Today a click selects and the `SelectionPanel` under the chart fills in; on a phone the panel is one
or two screens below the tap, so nothing seems to happen.

Narrow: a tap on a mark opens a bottom sheet (decided in 8.5). From 900px: the inline panel only,
as today.

Components (new file `timeline/ui/SelectionSheet.tsx`; the name avoids the local `EntrySheet` in
`pages/timeline/review/ReviewPage.tsx`):

- `SelectionSheet`: `{ open, onClose, title, footer?, returnFocus?, children }`. A `Sheet` with
  `side="bottom"`, `size="md"`. It knows nothing about entries: views put any content in it (an
  entry, an era summary, a route summary, a list). On close it focuses `returnFocus` (the chart's
  scroll region or viewport element), per 1.9.
- `EntrySelection`: `{ store, entry, params, extra? }`. Renders what `SelectionPanel` renders for
  an entry (`EntryCard`, `PassagesPanel`, `ResearchCards`) with the same three states
  `useResolvedEntry` has: loading (skeleton rows), error (`ErrorState` with retry), not shown in
  this set (the `timeline.set.notInSet` sentence). `SelectionPanel` is refactored to use it, so
  the panel and the sheet cannot drift apart. `extra` is a slot under the entry for view-specific
  actions (genealogy's "Close generations").
- `SelectionList`: `{ items: { id, title, meta }[], onPick }`. Several entries as 44px rows
  (title `--text-md`, meta `--text-sm` `--ink-2`); picking one swaps the sheet's content to that
  entry, with a "‹ Back" row to return to the list. Sheet title for a list:
  `timeline.selection.several` ("3 entries here").

What goes in the sheet, per view:

| View | Tap on | Sheet content | Footer |
| --- | --- | --- | --- |
| Main | chapter, event, person, world power, axis point | `EntrySelection` | "Open in BibliaMap" when the entry has a chapter |
| Regions | bar, name, event | `EntrySelection`; `SelectionList` first when the tap hits more than one event (5.9) | same |
| Prophecies | prophecy origin, fulfilment mark | `EntrySelection` | same |
| Map | person, place, territory | `EntrySelection` with the route summary as `extra` | none |
| Family tree | person | `EntrySelection` with "Close generations" as `extra` when that person has opened generations | none |
| Spiral | era | the era's `EraPanel` (5.12) | none |
| Spiral | chapter | the `ChapterPanel` content | "Open in BibliaMap" |

- The selected mark keeps its `--select` outline in the chart behind the sheet.
- The inline panel stays in the page under the chart when narrow too (so the selection survives
  closing the sheet and is reachable by scrolling).
- Hover cards: `useHoverCard` ignores pointer events with `pointerType === 'touch'` (a touch
  "hover" would leave the card stuck open).

### 4.6 Zoom bar and raw controls

`timeline/ui/ZoomBar.tsx`, `timeline/ui/timeline.css`:

- Narrow: the view renders the bar under the chart (thumb zone), one row:
  `[−] [‹] label [›] [+]`, each button 44x44, label `--text-sm` weight 600 in the free space
  (`min-width: 0`, was a fixed 150px). The hint text is not shown (it lives in "About this view",
  4.1). "All" is on the period strip and is not repeated in the bar when narrow.
- All `.tl-seg button`, `.main-chip`, `.main-mini`, `.tl-passages button`, `.tl-entry-heading
  button`: `min-height: var(--tap-min)`, padding `var(--space-2) var(--space-3)`, `--text-sm`,
  radius `--radius-sm`, in the phone and coarse bands.
- Segmented groups (`.tl-seg`) with two or three options fill the row with equal columns inside the
  filters sheet.
- Zone handles (`timeline/ui/ZoneHandles.tsx`, 4px wide): a 44-unit-wide transparent hit rect
  around each handle, rendered only in the coarse band (`useMediaQuery('(pointer: coarse)')`). On
  desktop the chart is scaled down and a wide transparent rect would catch clicks meant for marks
  next to the handle.

## 5. Pages

Each page: what a phone shows, top to bottom; what changes; files.

### 5.1 Home (`pages/HomePage.tsx`, `pages/HomePage.css`)

Already a single column that works. Before: `before/home-390.png`.

1. Hero: eyebrow, title (`--text-4xl`), lead (`--text-lg`), search field (56px, 16px text), "Try"
   chips.
2. "How it works": three steps stacked, dismiss button top right.
3. "Start here": verse cards, one column.
4. "Choose an edition": radio cards, one column.
5. "See the big picture" card.

Changes:

- "Try" chips (`.home-hero__query`, 28px high): 44px hit area (`::after` pattern), `--space-2`
  between them.
- "See the big picture" card (`.home-insights`): under the "Open Insights" button, a text link
  "Research behind the timeline" (`timeline.layout.researchLink`) to `/research`, 44px row. It is
  shown at every width; on phones it is one of the three ways to reach Research (2.2).
- Tablet: verse cards and edition cards in two columns (already).
- With the search field in the top bar (2.1), the hero keeps its own larger field and its long
  placeholder; no change.

### 5.2 About (`pages/AboutPage.tsx`, `styles/about.css`)

Single column of prose; fine. Before: `before/about-390.png`.

- Hide the keyboard shortcuts section for `(hover: none) and (pointer: coarse)` (same rule as the
  footer's shortcuts link).
- Long URLs and code: `overflow-wrap: anywhere`.

### 5.3 Read (`pages/read/ReadPage.tsx`, `ChapterText.tsx`, `ChapterConnections.tsx`, `read.css`)

Works today. Before: `before/read-390.png`, `before/read-390-detail.png`.

```
| READ                                     |
| John 3            36 verses · 453 conn.  |
| [‹] [ John        v ] [ 3   v ] [›]      |  sticky under the top bar
| [All|Cross references|Study notes]       |
| [Both ways|Refers to|Referred by]        |
| (Heatmap)  fewer ▫▫▫▪▪ more              |
|------------------------------------------|
| 1  There was a man of the Pharisees…  12 |
```

Changes:

- Chapter navigation row (`‹`, book select, chapter select, `›`): `position: sticky;
  top: var(--topbar-h)`, background `--bg`, `--z-sticky`, so changing chapter never needs a scroll
  to the top. Selects at 16px, all four controls 44px high; book select `flex: 1`.
- The two segmented filters: each fills the row with equal columns (today they hug the left and
  their 22px tabs rely on hit areas).
- Verse rows: the whole row is the tap target and opens the connections sheet (exists, `Sheet` at
  `ReadPage.tsx:385`). The count on the right keeps `--text-2xs`.
- "Previous chapter / Next chapter" at the end: two equal buttons, 44px high.
- "This chapter connects to" list: rows 44px; "+30" (`.read-cc__more`, 47x30) gets the hit area.
- Tablet: unchanged.

### 5.4 Verse (`pages/verse/VersePage.tsx`, `VersePicker.tsx`, `StudiedVerse.tsx`, `ConnectionList.tsx`, `DetailPanel.tsx`, `VerseGraph.tsx`, `verse.css`)

Works today. Before: `before/verse-390.png`, `before/verse-390-detail.png`.

1. Breadcrumb picker `John › 3 › 16`.
2. Verse card with its action rows.
3. `List | Map` switch and "Filters" button (opens a sheet; exists).
4. Connections: tabs All / Cites / Cited by, testament chips, filter field, grouped list.

Changes:

- Picker crumbs (`.vs-picker__crumb`, 28px wide for one-digit numbers): `min-width: var(--tap-min)`.
- Verse actions: today two rows (prev, next, "Read in context", bookmark / 6 icon buttons). Phone:
  row 1 = `‹` `›` on the left, bookmark on the right, all 44px; row 2 = "Read in context" full
  width (secondary button); the six secondary icon actions (open in JW Library, note, copy, sheet,
  text size down, text size up) in one evenly spaced row of 44px targets.
- Filter field: 16px text, 44px high.
- Connection rows: reference + chips on line 1, verse text on line 2 (already); row padding
  `--space-3`.
- Map mode: graph height `min(60dvh, 520px)` under 761px (`.vs-graph`; the landscape height of
  1.8), so the page can be scrolled past it; pinch and pan exist. Keep "List" as the default on phones (it is).
- Detail of a connection: the existing responsive `Sheet` (bottom sheet on phones). No change.

### 5.5 My study (`pages/StudyPage.tsx`, `pages/study/*`, `study/study.css`)

Works today. Before: `before/study-390.png`.

Order: header, Collections, Notes, Recently studied, Backup. Changes:

- Collections header: "New collection" button goes under the description, full width, on phones
  (today it squeezes the title into 130px).
- Recently studied rows (`.study-history__link`, 25px): row `min-height: var(--tap-min)`; the whole
  row is the link; the remove button keeps its own 44px target on the right.
- "Clear history" is destructive: keep it a ghost button with `--danger` text (as today) and keep
  its confirmation.
- Backup: "Export JSON" and "Import…" as two equal buttons in one row.
- Collection view (`CollectionView.tsx`): reorder arrows stay as buttons (no drag needed); export
  dialog is already a sheet.
- Print route (`/study/<id>/print`): not a phone screen; no change.

### 5.6 Insights (`pages/insights/*`, `insights.css`)

Mostly handled already (it has its own phone and coarse rules). Before: `before/insights-390.png`,
`before/insights-chord-390.png`, `before/insights-clusters-390.png`, `before/book-390.png`.

- Tab strip (Overview, Books graph, Hub verses, …): fade on the cut edge (section 3).
- "Reference type" segmented control: full width, equal columns.
- Selects: `.ui-select--sm` renders at 12px; 16px on phones (rule 1.3).
- Books graph: phones get the matrix, not the chord (already, `ChordPanel.tsx:99`). The matrix axis
  labels (`.ins-matrix__axis`, 9px in the SVG) go to 11. The matrix is drawn at a minimum of
  10px per cell: at 66 books that is 660px plus margin, inside a scroller that scrolls both ways
  (`overflow: auto; max-height: 70dvh; overscroll-behavior: contain`, `tabIndex={0}`,
  `role="region"`, `aria-label` `insights.matrix.scrollRegion`), instead of 4.7px cells squeezed to
  313px. Tap a cell: selects the pair and scrolls to "Strongest links shown" (`block: 'nearest'`;
  the hover read-out is not available on touch).
- "Minimum references per link" slider: native range input with a 44px-high hit area
  (`min-height: var(--tap-min)`), full width.
- Rank lists (books, links, verses, chapters): one column, rows 44px (already).
- "Between the testaments" 2x2 table: keeps its grid; row labels move above each row on phones
  when the label column gets under 80px (it is 70px at 360).
- Book profile (`BookProfilePage.tsx`): "References by chapter" bars (`.ins-spark__bar`) are links
  11 to 14px wide. Under 761px a tap anywhere on the chart selects the nearest bar (pointer x to
  chapter index) and sets the "Connections of one chapter" select below, which is the real control;
  "Read chapter" then opens it. Under 761px the bars are taken out of the tab order
  (`tabIndex={-1}`) and the chart is `aria-hidden`; the select is the keyboard and screen-reader
  path. Individual bars stay links from 761px.
- Hub verses header: title above, "Most cited / Cite the most" segmented control full width below
  (today the title wraps to four lines beside it).

### 5.7 Research (`pages/research/ResearchPage.tsx`, `research.css`, `timeline/ui/ResearchCards.tsx`)

Before: `before/research-390.png`. Reading layout is good; navigation is not: the article list and
filters come first, so an opened article starts 550px down.

Phone, two states:

```
/research (list)                      /research/<id> (article)
| ◆ RESEARCH                     |    | ‹ All articles                  |
| The research behind…    ( i )  |    | Italian [English] Portuguese    |
| [ Research            v ][Filters]  | Artaxerxes I: 475 or 465 BCE?  |
| [ Q  Search research articles ]|    | …article…                       |
| [All 4][Chapters][Events][…]   |    | DETAILS                         |
| ┌ Artaxerxes I: 475 or 465… ┐  |    | OPEN IN THE TIMELINE            |
| └ Event · 2026-12-05        ┘  |    | RELATED RESEARCH                |
```

- The "Filters" button in the control row opens the sheet with the set switch only (4.1.1); search
  and kind filters stay in the page.
- No result for the search or the kind filter: the empty state of 1.10.
- List state: header as in 4.1 (description closed), search field (44px, 16px), kind filters as a
  chip row that scrolls sideways inside itself, article cards one per row, at least 64px high, the
  whole card a link.
- Article state: the list, search and filters are not rendered above the article under 761px.
  A back link "All articles" (44px row) at the top. Language chips (Italian / English / Portuguese)
  under it, 44px targets; the current one in `--select-soft`.
- Article text: `--text-md`, `--leading-normal`, headings `--text-xl` serif, full width. Lists keep
  `--space-5` indent. `overflow-wrap: anywhere` for source URLs in the Details block (mono,
  `--text-sm`).
- "Open in the timeline" and "Related research": link rows 44px high.
- From 761px: today's layout, unchanged.

### 5.8 Timeline: Written → refers to (`pages/timeline/main/*`)

Before: `before/timeline-main-390.png`, `before/timeline-main-390-chart.png`.

Order when narrow (4.1): header row, control row, then the well: selected-chapter strip, period
strip, chart, zoom bar, legend, table, "Select in the chart"; then "Chapter in focus" and
"Prophecies in this chapter".

- `TimelineFilters` content, in this order: `MainActions` ("Books" select full width, 16px; "All
  curves", "Hide uncertain" as 44px toggle rows); the lanes group of `MainControls` opened in place
  (no nested disclosure); "Show" chips (Modern era, Future, Gap, Labels on the arrows, Year line,
  Bible times only) as a wrapping chip group with 44px targets. Count: 4.1.1.
- The `ZoomBar` leaves `MainControls` and is rendered by `MainContent` under `MainChart` when
  narrow.
- Selected chapter (`ChapterHeader.tsx`): one compact strip above the period strip: title
  `--text-xl`, "written 625 B.C.E." in `--text-sm`, review mark; the "is about" and prophecy lines
  move into the "Chapter in focus" panel when narrow. `‹` `›` (previous / next chapter) 44px, at
  the right of the strip.
- The hint sentence under the chapter header (`timeline.main.hint`, about 40px at 390) is not
  rendered in the well when narrow; its touch wording (`timeline.main.hintTouch`) goes to "About
  this view" through `TimelineLayout`'s `about` prop. `WhoSpeaksBar` (shown instead of the hint
  when something is targeted) stays.
- Chart (`MainChart.tsx`): inside `ChartScroll`, `width={1128}`. Wheel, pinch, drag and hover bind
  to `api.host`. On load and when the selected chapter changes, `api.reveal(x)` centres the
  selected chapter's column. Sticky lane labels (4.2) for the lanes of `mainLayout` (written,
  prophecies, events, people, world history, fulfilments), from each lane's `y`.
- Year line (`timeline/ui/yearLine.ts`, option "Year line"): it follows the mouse today. On touch
  a tap on empty chart space sets it at that x (the click handler already runs on a tap; only the
  wording changes: `timeline.main.yearLineTouch` in "About this view"). The set line uses
  `--select` (1.5).
- Zone handles: hit rect per 4.6 (coarse only); they keep `touch-action: none`.
- `.main-tick` 9 to 11, `.main-pill` 10 to 11.
- "Chapter in focus" (`ChapterDetail.tsx`): the definition list keeps two columns
  (`auto 1fr`); links "Open the chapter in BibliaMap" and "Open in JW Library" become two stacked
  44px link rows.
- "Prophecies in this chapter": each fulfilment is a stacked block (kind, title, date, review mark)
  instead of three columns; today the title column is 60px wide and breaks words ("desolatio / n").

### 5.9 Timeline: Regions and people (`pages/timeline/regions/*`)

Before: `before/timeline-regions-390.png`, `before/timeline-regions-390-chart.png`.

- `TimelineFilters` content (`RegionsControls.tsx`): "Lanes" chips; "Regions" chips, with
  "Collapse all" and "Expand all" as two equal buttons under them. The zoom row leaves the controls
  (zoom bar under the chart, 4.6). Count: 4.1.1.
- Chart (`RegionsView.tsx`, `RegionLane.tsx`): one `ChartScroll` (`width={1110}`) around all lanes
  so they scroll together. The layout's `chartWidth` is measured on the inner host (4.2 e), which
  brings `eventRowHeight` back to 13 and is the main reason the chart gets shorter. Wheel and
  pinch bind to the host when narrow; the well keeps the wheel from 900px.
- Lane names are SVG text in the 150-unit gutter and scroll away. When narrow each lane gets a
  sticky HTML label (4.2): the region name and, inside it, the chevron button (the only HTML part
  today), as one 44px-high row that toggles the lane; `pointer-events: auto` on the button only.
  The SVG name stays for desktop and for screen readers; the HTML name is `aria-hidden`, the button
  keeps its accessible name.
- Lanes open by default on phones (8.6): a lane is open when it has at least one bar or event in
  the current window, the others are collapsed. `collapsed` stays local state
  (`RegionsView.tsx:57`), it is not put in the URL and not remembered between visits. When narrow
  it is derived from the window until the user toggles a lane by hand; after that the user's set
  wins until the window changes through the strip (then it is derived again).
- "Show all regions" (`timeline.regions.showAll`): a 44px button under the chart, next to the zoom
  bar, shown when narrow while at least one lane is collapsed by the rule above; it expands every
  lane. If every lane is collapsed because nothing is in the window: the empty state of 1.10.
- Event hits (`.regions-event-hit`, 13px high): in the coarse band the hit area is 44px high,
  centred on the mark (transparent). A tap that falls inside the hit areas of more than one event
  opens the selection sheet with `SelectionList` (4.5); one event opens it directly.
- "The year follows the mouse": on touch there is no pointer to follow. A tap on empty chart space
  pins the year at that x (`YearFlag`, in `--select` when pinned); "Pin the year" reads "Release
  the year" (`timeline.regions.release`) while pinned. The "Contemporaries in <year>" panel's
  `−10` / `+10` buttons (44px) step the pinned year. The wording goes to "About this view"
  (`timeline.regions.pinTouch`).
- Panels after the chart, in this order: Person, Contemporaries, All people. "All people" list rows
  44px; "By date / By name" full-width segmented control.

### 5.10 Timeline: Map in time (`pages/timeline/map/*`)

Before: `before/timeline-map-390.png`, `before/timeline-map-390-detail.png`,
`before/timeline-map-390-chart.png`.

```
| [ Map in time           v ] [Filters 3]  |
+------------------------------------------+
|[Ancient|Today]                     (lens)|
|                                          |
|              map, full bleed             |   min(62dvh, 520px)
|                                      [+] |
|                                      [−] |
|  ─ land  ┄ sea                       [⌂] |
+------------------------------------------+
| 601 B.C.E.   Exile in Babylon            |
| [▶ Play]   [−50] [−5] [+5] [+50]         |   44px buttons
| ├────────────●──────────────────────┤    |   time bar, 64px
+------------------------------------------+
| On the scene in 601 B.C.E. …             |
```

- Map stage (`MapCanvas.tsx`, `projection.ts`, `map.css`): full bleed (1.4, radius 0) and
  `height: min(62dvh, 520px)` under 761px instead of the fixed 900:560 ratio (213px high today);
  the landscape height of 1.8.
  - What has to change for that. `MAP_W` and `MAP_H` are constants used by `clampView`, `zoomAt`,
    `fitBounds`, `pointInMap`, the drag maths (`MapCanvas.tsx:173`), `center`, the lens box
    (`width / MAP_W`) and `ZOOM_MIN`. Give the functions in `projection.ts` an optional last
    argument `size: { w: number; h: number } = { w: MAP_W, h: MAP_H }`, and have `MapCanvas` pass
    the measured stage size under 761px (a `ResizeObserver` on the stage) and nothing otherwise.
    The SVG's viewBox becomes `0 0 ${w} ${h}`.
  - Opening view. At 390x496, `START_VIEW` (zoom 1.875) shows about 21° of longitude (roughly
    21.6°E to 42.4°E): Babylon (44.4°E) and Persia fall off. On phones the start view and the
    "home" button use `fitBounds(BIBLE_LANDS_BBOX, pad, size)`, with a new constant next to
    `START_VIEW`: `BIBLE_LANDS_BBOX = [24, 22, 54, 42]` (west, south, east, north: Greece's east
    coast to Persia, Egypt to the Black Sea coast). `home` is "the view equals the start view for
    this size".
  - Time box and fallback. If the change spills outside `projection.ts`, `MapCanvas.tsx` and their
    tests (for example into `mapData.ts` or the lens), stop and take the fallback: keep the
    900:560 ratio, keep the full bleed (390x243), and "Enlarge the map" is the phone's large
    view. Pinch, tools and the time bar below do not depend on which one ships.
- Tools: "Ancient / Today" segmented control top left; zoom `+`, `−`, home and globe (whole world)
  as a vertical stack bottom right (thumb side), each 44x44. Background `--surface`, radius
  `--radius-sm`.
- Lens inset ("Bible lands ×3.6"): closed by default under 761px (it covers a fifth of the map);
  the existing show button (`.map-lens-show`) opens it.
- Route legend: bottom left, `--text-2xs`.
- Labels (`.map-label`, 11px) render at real size once the map is not scaled down; keep the existing
  label collision boxes.
- Gestures: section 4.4 (pan, pinch, double tap to zoom). `.map-interaction` keeps
  `touch-action: none`.
- Year controls (`TimeScrubber.tsx`): year in `--text-2xl` serif with the period name beside it;
  Play (primary, 44px) and the four step buttons in one row; then the time bar.
  - The bar is drawn at the container's width, 64px high, under 761px (today a 900x96 viewBox
    scaled to 33px high). This means parametrising its maths, which is written for 900 wide: the
    viewBox `0 0 900 96`, the literals `824` and `M16 78H884`, the flag width 76 and the scale's
    width all derive from one measured `width` (and stay 900 from 761px). Tick labels only at
    period boundaries, `--text-2xs`; the thumb is a 44px-high hit area; the current-year flag in
    `--select` (1.5).
  - Touch rule. The bar scrubs on `pointerdown` today (`TimeScrubber.tsx:75`); with
    `touch-action: pan-y` (was `none`) a vertical page scroll that starts on the bar would first
    jump the year. For `pointerType === 'touch'`: do nothing on `pointerdown`; start scrubbing on
    the first horizontal move over 6px (then capture the pointer); a `pointerup` with no move and
    no `pointercancel` is a tap and sets the year at that x. Mouse and pen keep scrub-on-down.
  - The helper sentence goes to "About this view" (`timeline.map.timeHintTouch`).
- Under the year controls: "On the scene" (people chips, 44px targets, grouped by land; empty
  state in 1.10), "Events of these years" (cards), "Territories this year".
- `TimelineFilters` content: "People to show" (Main only / Main and secondary / All, "Choose
  people…" opens the existing `PeoplePicker` sheet, search field first); "Layers" chips; "Choose a
  place". Count: 4.1.1.
- Selecting a person: selection sheet (4.5) with their route summary; the route is drawn on the map
  behind it.

### 5.11 Timeline: Family tree (`pages/timeline/genealogy/*`)

Before: `before/timeline-genealogy-390.png`, `before/timeline-genealogy-390-chart.png`.

Two problems found in the audit.

V4, scroll trap: the tree viewport is 772px high with `touch-action: none` on a 800px screen.

V5, "opens empty": cause found (measured in Playwright at 390x800 and at 1280x900, default person
Jesus). It is not the initial size and not a missing re-centre: `TreeCanvas` does call
`centred(1)` and re-centres when the size is measured. The cause is `limitOffset`
(`TreeCanvas.tsx`): when the tree is larger than the viewport it clamps the offset to
`[available - scaled, 0]`, so the tree's edge can never leave the viewport's edge. The default
person is in the last generation (`target.y` = 1147 of a 1184-high tree), so "centred" is clamped
to "tree bottom at viewport bottom": the transform is `translate(-4119.5 -412)` and the selected
node is drawn at y = 735 of the 772px viewport, 37px above its bottom edge. On a phone the
viewport is taller than the visible screen (top bar above, tab bar below), so that bottom strip is
off screen or under the tab bar, and the 600px the user does see are the part of the tree where
this branch has no people (the ancestors' columns are off to the left). On desktop the same
clamping happens (the node is at y = 832 of 872) but the whole viewport is visible, so it only
looks bottom-heavy.

Fixes:

- Viewport (`TreeCanvas.tsx`, `genealogy.css`): `height: min(60dvh, 520px)` under 761px (was
  `clamp(380px, calc(100dvh - 28px), 960px)`), full bleed (1.4); the landscape height of 1.8. This
  removes the trap and makes the whole viewport visible at once.
- `limitOffset` gets a margin so a person at the edge of the tree can be centred: when the tree is
  larger than the viewport, the allowed range becomes
  `[available - scaled - available / 2, available / 2]` (the tree's edge may come in as far as the
  middle of the viewport). `centred(k)` then really centres the selected person, at every width.
  Desktop changes too: the selected person is in the middle instead of at the edge (listed in 6).
- Regression test (`GenealogyView.test.tsx` or `treeLayout.test.ts`): with a viewport of 321x468
  and a last-generation person selected, the selected node's drawn position is within the middle
  third of the viewport, horizontally and vertically.
- If the selected person has no node in the tree shown, a `TimelineEmpty`-style message
  (`timeline.genealogy.notInTree`) instead of a blank well (today `byId.get(selected)!` assumes
  the node exists).

Layout:

- Person strip (`.gen-strip`): the person select full width, 44px, serif `--text-xl`; the caption
  "All recorded ancestors are highlighted" under it. It sits right under the control row.
- Initial view on phones: centred on the selected person at 100% (as the code intends).
- Tools as a vertical stack bottom right inside the viewport: `+`, `−`, "whole tree" (icon
  `Maximize`), "centre on the selected person" (icon `LocateFixed`), 44x44 each. The percentage
  read-out sits top right, `--text-xs`. The `.gen-viewbar` row above the tree is not rendered under
  761px; its hint goes to "About this view" (`timeline.genealogy.hintTouch`).
- Gestures: 4.4 (pan, pinch; no double tap). Tap a person: selects and opens the selection sheet.
  The "−n" pills that close opened generations get a 44px target; "double-click the name" is
  replaced on touch by a "Close generations" button in the sheet (`extra` slot, 4.5).
- `TimelineFilters` content (`GenealogyPanels.tsx`): "Show": Main only / Main and secondary / All;
  the hidden-generation buttons (about 35 today, 1,300px of page) inside a disclosure "Hidden
  generations (35)" (`timeline.genealogy.hiddenGroup`), closed each time the sheet opens (the sheet
  unmounts its content; accepted, 4.1.1), with a search field first when there are more than 12
  (no match: 1.10); "Light up": Ancestors / Descendants / Both; "Cases to check". Count: 4.1.1.
- Line legend (by blood, by law, intervening generations): in the "Legend" disclosure.
- After the tree: Selected person, "Child or descendant of", "Children and descendants", Passages.
  Kin rows (`.gen-kin-row`, 37px): 44px.

### 5.12 Timeline: Time spiral (`pages/timeline/spiral/*`)

Before: `before/timeline-spiral-390.png`, `before/timeline-spiral-390-detail.png`.

Two problems.

Scale: the spiral is a square drawing (860x800) with 12px labels; at 325px wide they render at
4.5px.

Page length, 10,100px on a phone. Cause (corrected from the first draft): not "every era summary
open". `SpiralView.tsx` renders one `EraPanel`, for the selected era, and its two lists are not
capped: "Events" and "Who was alive" (the first century has about 60 events and 90 people). The
era picker (`.spiral-eras` buttons in the `.spiral-side` aside) is a separate list above it, so
the era names appear twice.

- Spiral viewport (`SpiralChart.tsx`, `spiral.css`): full bleed (1.4), square
  (`aspect-ratio: 860 / 800`), at most 62dvh; landscape height per 1.8. The drawing goes in a pan
  and zoom layer (`usePanZoom`, `min: 1`, `max: 3`): a `<g transform>` around the existing
  content. The chart's hit test (`hit(svg, clientX, clientY)`) must go through the inverse of that
  transform. Gestures: 4.4. `touch-action` is `pan-y` at 1x and `none` above (set from the zoom
  state).
- Labels: under 761px the text labels are not rendered while the zoom is under 2 (1.3, the stated
  exception); from 2x they are 9px and up, from 2.5x over 11px. Era bands, chapter marks and
  colours are always drawn. The table under the chart carries every label.
- Tools bottom right: `+`, `−`, reset (`timeline.spiral.reset`), 44x44. The existing Ctrl + wheel
  "spiral scale" stays a desktop control.
- Tap an era: selects it (`setViewParams({ era })`) and opens the selection sheet with that era's
  `EraPanel`. Tap a chapter: sheet with the `ChapterPanel` content (4.5).
- Era list and era panel become one accordion under 761px (`SpiralView.tsx`, `SpiralPanels.tsx`):
  one row per era (the `.spiral-eras` button: name, years, review text, chapter count; 44px
  minimum; `aria-expanded`), and the selected era's row is open with its `EraPanel` right under
  it. Selecting another era closes the previous one (there is one selected era, as today). The
  separate `EraPanel` in `.spiral-panels` is not rendered under 761px.
- `EraPanel` lists "Events" and "Who was alive" show 8 rows and a button "Show all (n)"
  (`timeline.spiral.showAll`) at every width under 761px; the expanded state is local and resets
  when the era changes. This is what brings the page from about 10,000px to about 1,500px.
- The selected chapter's panel (`ChapterPanel`) stays after the accordion.
- "Labels" panel (label kinds, person select): in `TimelineFilters`. Count: 4.1.1.
- `.spiral-side` has `max-width: 330px`; remove the cap under 761px so panels use the full width.

### 5.13 Timeline: Prophecies and fulfilments (`pages/timeline/prophecies/*`)

Before: `before/timeline-prophecies-390.png`, `before/timeline-prophecies-390-chart.png`.

Order when narrow: header row, control row, counts line ("5 prophecies · 12 fulfilments",
`--text-sm`), prophecy title strip, period strip, fan chart, zoom bar, prophecy list, chain of
fulfilments, canon band.

- "Fan of one prophecy / Convergence on a year": full-width two-segment control above the chart
  (it changes what the chart is, so it stays out of the filters sheet and is not counted).
- `TimelineFilters` content: "Show": Modern era, Future; "Kind" chips; "Fulfilled in" chips.
  Count: 4.1.1.
- Fan chart (`FanChart.tsx`): inside `ChartScroll`, `width={1100}`; wheel, pinch, drag and hover
  on `api.host`. On selection, `api.reveal(x)` brings the prophecy's origin into view.
  `.pf-drawing` has `touch-action: pan-y` today; the scroller's `pan-x pan-y` replaces it when
  narrow.
- Prophecy list (`ProphecyList.tsx`): each row is a card: title on its own line(s), no ellipsis
  (today "The great tree c…"), then "Daniel 4 · 2 fulfilments · …" in `--text-sm`, then the
  mini-timeline under the text. The mini-timeline SVG has `width="176" height="18"` as attributes:
  under 761px it gets `width: 100%; height: 18px` in CSS with `preserveAspectRatio="none"` on the
  track and marks positioned in percent, so the marks keep their size and only the track
  stretches; check that the 18px height still reads at 330px wide. Selected row: `--select`
  border, `--select-soft` background.
- Chain of fulfilments: cards full width, stacked; the arrow between cards points down, not right.
- Canon band (`CanonBand.tsx`): its own `ChartScroll`, `width={1100}`; the 150-unit book gutter
  gets sticky labels (4.2). Its own `−` `‹` label `›` `+` bar goes under it.

### 5.14 Timeline: Review checklists (`pages/timeline/review/*`)

Before: `before/timeline-review-390.png`. This is the owner's working tool; on phones it must work,
it does not need a different layout (8.7).

- Counters: one line that wraps ("0 of 5322 checked · Pending 3071 · To do 2251"), `--text-sm`.
- List tabs (Events, People, Places…) with their progress bars: strip scrolls sideways, fade on the
  cut edge.
- Search field full width (16px, 44px); status filters (All, To do, Pending, Checked, Needs check)
  as a chip row that scrolls sideways.
- Table (`ReviewTable.tsx`): stays a table inside its scroll container, first column ("Name")
  sticky (it is); row height 44px on phones; text inputs in cells at 16px; the per-row buttons
  (45x30) 44px high.
- Marks bar ("0 marks not exported", Export; `.review-marks`, `position: sticky; bottom: 0`
  today): sticky at `bottom: calc(var(--tabbar-h) + env(safe-area-inset-bottom))`, full bleed
  (1.4), and the table gets the same amount of bottom padding so the last rows are not covered
  (today the bar overlaps rows). Hidden while a text field has focus (1.10).
- "Clear marks" is destructive: `--danger`, with its existing confirmation sheet.
- Row detail: the right-side `Sheet` (`ReviewPage.tsx:65`) becomes `side="responsive"` so it is a
  bottom sheet on phones.

### 5.15 Styleguide (`pages/StyleguidePage.tsx`)

Internal page. No layout work beyond what the shared rules give it. Add one section "Touch"
(`styleguide.touch.title`) that shows: a default button, a small button and a chip with their 44px
hit areas outlined (`outline: 1px dashed var(--line-strong)` on the `::after`), and the 16px input
rule. It is the visual check for section 1. (The period strip is not shown there, so the page does
not depend on the timeline tasks.)

## 6. What desktop keeps

Everything, with these exceptions, which also change at 1101px and up:

- Period window colour moves from `--accent` to `--select` / `--select-soft` (rule 1.5).
- Pinned year marks and the map's current-year flag move from `--accent` to `--select`; a year
  that only follows the mouse stays `--accent` (rule 1.5).
- SVG label sizes 9 and 10 go to 11 in viewBox units (rule 1.3).
- Family tree: `limitOffset` lets the selected person be centred when they are at the edge of the
  tree (5.11). The view opens with the person in the middle instead of at the bottom edge.
- Home: a "Research behind the timeline" link in the "See the big picture" card (5.1).
- Toasts sit above the tab bar from 761 to 1100px (section 3).
- Literal radii replaced by tokens where rules are touched (same values or 2px apart).
- Layout variables `--topbar-h`, `--tabbar-h`, `--gutter-start`, `--gutter-end` are introduced;
  their values equal today's expressions.
- The period strip's rules move from `timeline.css` to `periodStrip.css` (no visual change).
- DOM: time charts are wrapped in `ChartScroll`'s two elements (no scrolling and no visual change
  from 900px); `PageHeader` has an optional `titleAction` slot.

Not changed on desktop: sidebar, 7 navigation items and their labels, wheel behaviour (wheel
scrolls the page over time charts, Ctrl/⌘ + wheel zooms the window, wheel zooms map and tree),
drag to pan, hover cards, the year following the mouse, charts stretched to the container, inline
filters and selection panels, the zoom bar inside the controls, the "PERIOD" label and the strip's
arrow buttons, the spiral's scale and labels, the map's 900:560 stage and `START_VIEW`.

## 7. Tasks

The reviewer's split, with three changes so that no two tasks in the same wave edit the same file:

- all new i18n keys are added once, by task 1 (list in 7.1); later tasks do not edit
  `i18n/en.ts` or `i18n/it.ts`;
- the period strip's CSS moves to its own file in task 1, so task 3 (`timeline.css`) and task 4
  (`periodStrip.css`, `chartScroll.css`) do not share a stylesheet;
- existing test files have one owner each: `timeline/ui/layout.test.tsx` task 3,
  `timeline/ui/controls.test.tsx` and `timeline/ui/interaction.test.ts` task 4,
  `timeline/ui/entry.test.tsx` task 5.

Rules for every task:

- run `npm run -s typecheck`, `npm run -s test` (769 tests pass today) and the listed
  `e2e/*.spec.ts`;
- check 360, 390 and 768 in dark and light, EN and IT, plus 844x390;
- edit only the files listed for the task. A task that finds it needs a file it does not own, or
  an i18n key that is not in 7.1, stops and reports it; it does not edit the file;
- view tasks put their CSS in their own view stylesheet;
- no new packages; tokens only; red only for danger; nothing under `data/` or
  `frontend/public/generated`.

Paths are under `frontend/src/` unless they start with `e2e/` (`frontend/e2e/`) or `docs/`.

| # | Task | Files owned | Depends on | Model |
| --- | --- | --- | --- | --- |
| 1 | Shared rules. 16px form controls and `min-height: var(--tap-min)`; hit-area block extended to `(max-width: 760px), (pointer: coarse)`; layout variables `--topbar-h`, `--tabbar-h`, `--gutter-start`, `--gutter-end` (values = today's expressions, 2.1, 2.2, 1.4) and their use in the existing shell rules; toast above the tab bar; Tabs fade and active-tab scroll; all i18n keys of 7.1; move the `.tl-period*` and `.tl-zone-handle` rules verbatim from `timeline.css` to new `periodStrip.css`, imported by `PeriodStrip.tsx` | `styles/ui.css`, `styles/shell.css`, `components/ui/Tabs.tsx`, `components/ui/ui.test.tsx`, `components/VerseSearch.css`, `components/NoteEditor.tsx`, `i18n/en.ts`, `i18n/it.ts`, `timeline/ui/timeline.css`, new `timeline/ui/periodStrip.css`, `timeline/ui/PeriodStrip.tsx` (the import line only) | none | sonnet |
| 2 | Shell. Top-bar search field with the short placeholder, `ShellSettingsSheet`, 6-tab bar with short labels and two-line wrap, phone `activeNav` for research routes (2.2), footer rows, tab bar hidden while a text field has focus (1.10), landscape tab bar (1.8) | `App.tsx`, `App.test.tsx`, `styles/shell.css`, `components/VerseSearchTrigger.tsx`, `components/VerseSearchTrigger.css`, `components/DatasetBadge.tsx`, `components/LanguageSwitcher.tsx`, `components/ui/ThemeToggle.tsx`, new `components/ShellSettingsSheet.tsx`, `components/shell.test.tsx`, `e2e/shell.spec.ts` | 1 | sonnet |
| 3 | Timeline frame. `PageHeader` `titleAction` and optional description; `TimelineLayout` narrow order, "About this view" block and `about` prop, control row with the filters slot and context, research end link; `TimelineFilters` (portal, sheet, set switch, count pill); `ZoomBar` narrow layout; "Legend" disclosure; `ChartTable` sticky column, 44px rows, focusable scroll region; raw timeline control sizes | `components/PageHeader.tsx`, `timeline/ui/TimelineLayout.tsx`, new `timeline/ui/TimelineFilters.tsx`, new `timeline/ui/timelineFilters.test.tsx`, `timeline/ui/TimelineViewSwitcher.tsx`, `timeline/ui/SetSwitch.tsx`, `timeline/ui/Disclosure.tsx`, `timeline/ui/ZoomBar.tsx`, `timeline/ui/ChartTable.tsx`, `timeline/ui/DotLegend.tsx`, `timeline/ui/timeline.css`, `timeline/ui/layout.test.tsx`, `e2e/timeline-shell.spec.ts` | 1 | opus |
| 4 | Gesture and scroll primitives. `ChartScroll` (contract 4.2 a to f: two elements, `reveal`, `anchor`, visible range, fades, keyboard region); `bindDrag` / `useDragPan` `touch` option; `usePinchZoom`; `usePanZoom` two-pointer pinch; `PeriodStrip` (full width, sticky, select tokens, grips with the narrow-window rule, `visible` band); zone-handle hit rect (coarse only); pinned year colour | new `timeline/ui/ChartScroll.tsx`, new `timeline/ui/chartScroll.css`, new `timeline/ui/chartScroll.test.tsx`, `timeline/ui/wheel.ts`, `timeline/ui/panZoom.ts`, `timeline/ui/PeriodStrip.tsx`, `timeline/ui/periodStrip.css`, `timeline/ui/ZoneHandles.tsx`, `timeline/ui/YearFlag.tsx`, `timeline/ui/yearLine.ts`, `timeline/ui/interaction.test.ts`, `timeline/ui/controls.test.tsx` | 1 | opus |
| 14 | Read + verse. Sticky chapter navigation, equal-column filters, row targets, "+30" hit area, picker crumbs, action rows, graph height (portrait and landscape) | `pages/read/*`, `pages/verse/*`, `pages/VersePage.test.ts`, `e2e/read-mode.spec.ts`, `e2e/verse-study.spec.ts` | 1 | sonnet |
| 15 | Home, About, My study, Styleguide. "Try" chips, Research link on Home, shortcuts hidden on touch, collection header, history rows, backup row, Styleguide "Touch" section | `pages/HomePage.tsx`, `pages/HomePage.css`, `pages/AboutPage.tsx`, `styles/about.css`, `pages/StudyPage.tsx`, `pages/StudyPage.test.tsx`, `pages/study/*`, `study/study.css`, `pages/StyleguidePage.tsx`, `e2e/my-study.spec.ts` | 1 | sonnet |
| 16 | Insights + book profile. Matrix at 10px per cell in a focusable scroller, axis labels 11, tap to select a cell, chapter-bar nearest-tap with the select as keyboard path, Hub verses header, 2x2 table labels, slider | `pages/insights/*`, `e2e/insights.spec.ts` | 1 | opus |
| 5 | Selection sheet. `SelectionSheet`, `EntrySelection` (loading, error, not-shown), `SelectionList`, `SelectionPanel` refactored onto `EntrySelection`, touch guard in `useHoverCard`, focus return | new `timeline/ui/SelectionSheet.tsx`, new `timeline/ui/selectionSheet.test.tsx`, `timeline/ui/SelectionPanel.tsx`, `timeline/ui/HoverCard.tsx`, `timeline/ui/EntryCard.tsx`, `timeline/ui/entry.test.tsx`, `timeline/ui/timeline.css` | 3 | sonnet |
| 12 | Review. Counters, marks bar above the tab bar with table padding and keyboard hiding, 44px row buttons, 16px inputs, responsive sheet | `pages/timeline/review/*`, `e2e/timeline-review.spec.ts` | 1, 3 | sonnet |
| 13 | Research. List and article states, back link, language chips, link rows, empty state | `pages/research/*`, `e2e/research.spec.ts` | 1, 3 | sonnet |
| 6 | Main view. Controls and `MainActions` into `TimelineFilters` with `filterCount`; `ZoomBar` under the chart; `ChartScroll` + pinch with anchor; sticky lane labels; reveal the selected chapter; chapter strip; hint to "About"; year line on tap; fulfilment blocks; SVG sizes 9/10 to 11; selection sheet | `pages/timeline/main/*`, `e2e/timeline-main.spec.ts` | 3, 4, 5 | opus |
| 7 | Regions. Filters with `filterCount`; one `ChartScroll` around the lanes, layout width from the host; sticky lane labels with the chevron; default collapse and "Show all regions"; 44px event hits and `SelectionList`; tap to pin the year; empty state | `pages/timeline/regions/*`, `e2e/timeline-regions.spec.ts` | 3, 4, 5 | opus |
| 8 | Prophecies. Filters with `filterCount`; fan and canon band in `ChartScroll` with pinch; list cards and mini-timeline width; vertical chain; canon band zoom bar under the band; selection sheet | `pages/timeline/prophecies/*`, `e2e/timeline-prophecies.spec.ts` | 3, 4, 5 | opus |
| 9 | Map. Stage size with `size` in `projection.ts` and `BIBLE_LANDS_BBOX`, or the fallback (time-boxed, 5.10); tool stack; lens closed by default; pinch and double tap in `MapCanvas`; `TimeScrubber` at container width with the touch rule; filters with `filterCount`; empty "On the scene"; selection sheet | `pages/timeline/map/*`, `e2e/timeline-map.spec.ts` | 3, 4, 5 | opus |
| 10 | Family tree. Viewport height and bleed; `limitOffset` margin and its regression test (5.11); not-in-tree message; tool stack; hidden generations in the filters sheet with search; kin rows 44px; "Close generations" in the sheet; pinch through `usePanZoom` | `pages/timeline/genealogy/*`, `e2e/timeline-genealogy.spec.ts` | 3, 4, 5 | opus |
| 11 | Spiral. Pan-and-zoom layer (`usePanZoom`, hit test through the transform), dynamic `touch-action`, labels hidden under 2x on phones, tools, era accordion and capped lists, labels panel in the filters sheet, side panel cap removed | `pages/timeline/spiral/*`, `e2e/timeline-spiral.spec.ts` | 3, 4, 5 | opus |
| 17 | After-audit. `audit.js` with `PHASE = 'after'` at 360, 390, 414, 768 and 844x390, dark and light, EN and IT; `scrollWidth === clientWidth` check; compare with `before/`; commit only the 390 set (8.8) | `docs/design/mobile/audit.js`, `docs/design/mobile/after/` | 2 to 16 | sonnet |

Waves (tasks inside one wave own disjoint files):

| Wave | Tasks |
| --- | --- |
| A | 1 |
| B | 2, 3, 4, 14, 15, 16 |
| C | 5, 12, 13 |
| D | 6, 7, 8, 9, 10, 11 |
| E | 17 |

Checked overlaps: `styles/shell.css` is task 1 in wave A and task 2 in wave B; `timeline.css` is
task 1 (A), task 3 (B), task 5 (C); `PeriodStrip.tsx` is task 1 (A, one import line) and task 4
(B). `pages/timeline/main/MainChart.test.tsx` and the other view tests live in the view folders and
belong to the view tasks. Task 4 can develop against the current `TimelineLayout`; nothing in it
needs task 3.

Judgment-heavy (opus): 3, 4, 6, 7, 8, 9, 10, 11, 16. Mechanical (sonnet): 1, 2, 5, 12, 13, 14, 15,
17.

### 7.1 New i18n keys (added by task 1)

Each key goes next to its namespace in `i18n/en.ts` and `i18n/it.ts` (for example after the last
`timeline.period.*` key), not at the end of the file. If a key with this meaning already exists,
task 1 keeps the existing one and notes the name for the task that uses it. Italian wording is a
first proposal; the owner may change it without changing the design.

| Key | EN | IT |
| --- | --- | --- |
| `shell.tab.home` | Home | Home |
| `shell.tab.verse` | Study | Studio |
| `shell.tab.read` | Read | Leggi |
| `shell.tab.insights` | Insights | Analisi |
| `shell.tab.timeline` | Timeline | Tempo |
| `shell.tab.study` | My study | Mio studio |
| `shell.search.short` | Search a verse | Cerca un versetto |
| `shell.settings.open` | Edition and display | Edizione e aspetto |
| `shell.settings.edition` | Edition | Edizione |
| `shell.settings.language` | Language | Lingua |
| `shell.settings.theme` | Theme | Tema |
| `timeline.layout.about` | About this view | Informazioni su questa vista |
| `timeline.layout.researchLink` | Research behind the timeline | Le ricerche dietro la linea del tempo |
| `timeline.filters.title` | Filters | Filtri |
| `timeline.filters.openActive` | Filters, {count} active | Filtri, {count} attivi |
| `timeline.filters.done` | Done | Fatto |
| `timeline.legend.title` | Legend | Legenda |
| `timeline.chart.scrollRegion` | {title}: scroll sideways to see more | {title}: scorri di lato per vedere il resto |
| `timeline.period.visible` | In view: {range} | In vista: {range} |
| `timeline.period.snapTouch` | {name} · {range} · tap to show only this | {name} · {range} · tocca per mostrare solo questo |
| `timeline.zoom.hintTouch` | Pinch the chart to zoom. Scroll it sideways. Drag the window in the period strip to move through time. | Pizzica il grafico per ingrandire. Scorrilo di lato. Trascina la finestra nella striscia dei periodi per spostarti nel tempo. |
| `timeline.zoom.canvasHintTouch` | Pinch to zoom. Drag to move. | Pizzica per ingrandire. Trascina per spostare. |
| `timeline.selection.several` | {count} entries here | {count} voci qui |
| `timeline.selection.back` | Back to the list | Torna all’elenco |
| `timeline.main.hintTouch` | Tap an event, a person, a world power or a point on the lower axis to highlight the chapters that speak of it. | Tocca un evento, una persona, una potenza mondiale o un punto dell’asse in basso per evidenziare i capitoli che ne parlano. |
| `timeline.main.yearLineTouch` | With “Year line” on, tap the chart to set the year. | Con “Linea dell’anno” attiva, tocca il grafico per fissare l’anno. |
| `timeline.regions.showAll` | Show all regions | Mostra tutte le regioni |
| `timeline.regions.noneInWindow` | No region has entries in this period. | Nessuna regione ha voci in questo periodo. |
| `timeline.regions.pinTouch` | Tap the chart to pin a year; tap “Release the year” to let it go. | Tocca il grafico per fissare un anno; tocca “Rilascia l’anno” per liberarlo. |
| `timeline.regions.release` | Release the year | Rilascia l’anno |
| `timeline.map.timeHintTouch` | Drag the time bar or use the buttons to change the year. Pinch the map to zoom. | Trascina la barra del tempo o usa i pulsanti per cambiare anno. Pizzica la mappa per ingrandire. |
| `timeline.map.sceneEmpty` | Nobody is recorded here in this year. | Nessuno è registrato qui in quest’anno. |
| `timeline.genealogy.hintTouch` | Pinch to zoom. Drag to move. Tap “−n” to close opened generations. | Pizzica per ingrandire. Trascina per spostare. Tocca “−n” per chiudere le generazioni aperte. |
| `timeline.genealogy.hiddenGroup` | Hidden generations ({count}) | Generazioni nascoste ({count}) |
| `timeline.genealogy.hiddenSearch` | Search a name | Cerca un nome |
| `timeline.genealogy.hiddenNoMatch` | No name matches. | Nessun nome corrisponde. |
| `timeline.genealogy.closeGenerations` | Close generations | Chiudi le generazioni |
| `timeline.genealogy.notInTree` | {name} is not in the tree shown. | {name} non è nell’albero mostrato. |
| `timeline.spiral.showAll` | Show all ({count}) | Mostra tutti ({count}) |
| `timeline.spiral.reset` | Reset the view | Ripristina la vista |
| `research.back` | All articles | Tutti gli articoli |
| `research.noResults` | No article matches. | Nessun articolo corrisponde. |
| `research.clear` | Clear | Azzera |
| `insights.matrix.scrollRegion` | Books matrix: scroll in both directions | Matrice dei libri: scorri nelle due direzioni |
| `styleguide.touch.title` | Touch | Tocco |

### 7.2 Tests that come with the tasks

| Task | Test |
| --- | --- |
| 1 | `ui.test.tsx`: Tabs set `data-overflow-end` when the list overflows and scroll the active tab into view |
| 2 | `shell.test.tsx`: with the phone query matched, `/research` marks the timeline link `aria-current="page"` and the nav has six visible links; the settings button opens the sheet; tabs render `shell.tab.*` with the full name as `aria-label` |
| 3 | `timelineFilters.test.tsx`: narrow, the button is rendered in the layout's slot with the count in its name and the children only after opening; wide, the children are rendered in place and no button. `layout.test.tsx`: narrow, one copy of the description, behind the "About this view" toggle |
| 4 | `interaction.test.ts`: `bindDrag` with `touch: false` ignores touch pointers and still pans with the mouse; `usePinchZoom` reports the factor and the midpoint from synthetic touch events and does not call `preventDefault` when the event is not cancelable; `usePanZoom` zooms with two pointers around their midpoint. `chartScroll.test.tsx`: `anchor(year, offset)` sets the `scrollLeft` of formula 4.2 c; the visible range falls back to the window's end when `invert` returns null; a window change resets `scrollLeft` to 0. `controls.test.tsx`: no arrow buttons for coarse pointers; the middle 16px of a 60px window moves the window |
| 5 | `selectionSheet.test.tsx`: loading, error and not-shown states; list mode opens an entry and goes back; closing focuses `returnFocus`; `useHoverCard` ignores touch pointers |
| 6 to 8, 11 | `filterCount` returns 0 for the default state and counts each changed control; the view renders its `ZoomBar` under the chart when narrow |
| 7 | default collapsed lanes follow the window until a manual toggle; `eventRowHeight` is 13 when the host is 1110 wide |
| 9 | `MapCanvas.test.tsx`: a two-pointer pinch calls `onView` with a zoomed view; a touch `pointerdown` on the time bar does not change the year, a horizontal move over 6px does, a tap does; `fitBounds(BIBLE_LANDS_BBOX, undefined, { w: 390, h: 496 })` contains Babylon (44.4°E, 32.5°N) |
| 10 | the regression test of 5.11; the not-in-tree message |
| 11 | the hit test finds the same chapter at 1x and at 2x with a pan; lists are capped at 8 with "Show all (n)" |

## 8. Decisions on the open questions (PM, for the owner, 2026-12-05)

The owner asked the PM to settle the design questions; each can be overruled.

1. **Charts on phones: natural size, scrolled sideways** (labels at a real 11px). No
   phone-specific chart layout in this round: it needs no layout-code change and keeps every
   label. Revisit only if testing on a device shows the three-screen width is too much.
2. **One finger scrolls the chart, it does not move the time window.** The period strip and
   `‹` `›` move the window; the strip stays visible above the chart. Pinch changes the zoom where
   the mouse wheel zooms today (map, family tree).
3. **Research leaves the phone tab bar** (6 tabs), reached from the timeline view switcher and a
   link on Home. Home stays a tab: the brand mark alone is not discoverable enough.
4. **Yes: one "Edition and display" sheet** for edition, language and theme on phones; the
   search field takes the top bar.
5. **A tap on a mark opens a bottom sheet** on phones (keeps the chart in view); desktop keeps
   the side panel.
6. **Regions: phones open only the lanes with data in the current window**, with a "Show all
   regions" control.
7. **Review checklists: a scrolling table is enough** (an editor tool, not a reading page).
8. **Screenshots: only the 390 set is kept** in the repository (public repo, 26MB). The other
   widths can be regenerated with `audit.js`.

Also checked before building (raised by the audit): light theme, Italian labels (longer),
landscape, open sheets. The implementers verify these on each page they change.

## 9. Decisions in the revision

Made by the design author while resolving `review.md`; section 8 is unchanged. "Reviewer" means the
fix proposed in `review.md` was taken as written; otherwise the difference is stated.

| # | Finding | Decision | Where |
| --- | --- | --- | --- |
| 1 | C1 | Filters reach the sheet through a `TimelineFilters` component that portals its button into a slot owned by `TimelineLayout`. Reviewer's mechanism, except the slot is passed by React context (a callback-ref element), not looked up by element id | 4.1.1 |
| 2 | C1 | The filter count is "controls that differ from their default", plus 1 for "Verified only". Collapsed lanes (regions) and the fan / convergence switch (prophecies) are not filters and are not counted | 4.1.1 |
| 3 | C1, M8 | State inside the filters sheet is not preserved between openings (the sheet unmounts). The hidden-generations disclosure opens closed each time; accepted rather than lifting the state | 4.1.1, 5.11 |
| 4 | C2 | Two chart kinds: time charts (main, regions, fan, canon band) get scroll mode; map, tree and spiral are window-only viewports with their own pan and zoom, never scroll mode | 4.2 |
| 5 | C2 | `ChartScroll` contract a to f as the reviewer wrote it. Added: an imperative `reveal(x)` for "show this mark" and `anchor(year, offset)` for the pinch; the pinch anchor falls back to the nearest edge of the main zone when the midpoint is in the gap | 4.2 |
| 6 | C2 | Wheel, pinch, drag and hover belong to the inner host. Regions keeps its wheel on the well from 900px, so desktop does not change; under 900px it uses the host | 4.2, 4.4 |
| 7 | M5 | Pinch stays on the time charts, as window zoom (same zoom as Ctrl + wheel) | 4.4 |
| 8 | I5 | Double tap only on the map. None on time charts, tree or spiral; a single tap always acts at once. Reviewer | 4.4 |
| 9 | I1 | Spiral page length: the cause is the uncapped "Events" and "Who was alive" lists of the one selected era. Era list and era panel merge into one accordion; lists capped at 8 with "Show all (n)". Reviewer | 5.12 |
| 10 | I6 | Family tree "opens empty": cause is `limitOffset` pinning the tree's edge to the viewport's edge, so a last-generation person is drawn 37px from the bottom of a viewport taller than the screen. Fix: viewport 60dvh, and `limitOffset` allows half a viewport of margin so the selected person can be centred. This also changes desktop (person centred). Differs from the reviewer, who listed candidates; none of the three was the cause | 5.11, 6 |
| 11 | I7 | On phones a research route makes Timeline the active tab, computed in `App.tsx` with `useMediaQuery`, so the sliding highlight measures a visible element. Reviewer | 2.2 |
| 12 | I8 | Tab labels: short keys `shell.tab.*` on phones and wrapping at spaces to two lines; full names stay as accessible names and on tablet and desktop. Italian: "Analisi", "Tempo", "Mio studio" (first proposal). Both of the reviewer's options combined, because "Statistiche" does not fit even on two lines | 2.2, 7.1 |
| 13 | I8 | Top-bar search uses a short placeholder key with ellipsis; the hero keeps the long one. Reviewer | 2.1 |
| 14 | I9 | Landscape: one query, `(orientation: landscape) and (max-height: 500px)`: icon-only 48px tab bar, period strip not sticky, viewport heights leave 4rem of page. Reviewer, plus the sheet max-height | 1.8 |
| 15 | I10 | Full bleed always uses `--gutter-start` / `--gutter-end`. Reviewer | 1.4 |
| 16 | I14 | Research is reached from: the view switcher, a link at the end of each timeline page, a link in Home's "See the big picture" card. No link in the timeline header. The Home link is shown at every width | 2.2, 4.1, 5.1 |
| 17 | I2 | Regions: collapsed lanes stay local state, not in the URL and not remembered; on phones they follow the window until a manual toggle. "Show all regions" sits under the chart. The chevron moves into the sticky HTML lane label | 5.9 |
| 18 | I3 | Map at the measured size through an optional `size` argument and a `BIBLE_LANDS_BBOX` start view (`[24, 22, 54, 42]`), time-boxed to `projection.ts` and `MapCanvas.tsx`, with the keep-the-ratio fallback. Reviewer; the bounding-box values are the author's | 5.10 |
| 19 | I4 | Time bar on touch: scrub after 6px of horizontal movement, or on a tap; mouse unchanged. Reviewer | 5.10 |
| 20 | I11 | `SelectionSheet` (generic), `EntrySelection` (entry with the panel's three states), `SelectionList` (several entries). `SelectionPanel` is rebuilt on `EntrySelection` so sheet and panel share one implementation (the last point is the author's addition) | 4.5 |
| 21 | I13 | Tab bar and review marks bar hide while a text input or textarea has focus; selects are left out of the rule (they open a picker, not a keyboard). Differs from the reviewer's selector on that point | 1.10 |
| 22 | I15 | All new i18n keys are added by task 1 from the list in 7.1, and the period strip's CSS moves to its own file, so no two tasks in a wave share a file. Stricter than the reviewer's "blocks next to the namespace" | 7 |
| 23 | I15 | `ShellSettingsSheet` builds its own edition list from `datasets`; it does not share a component with `HomePage.tsx`, so tasks 2 and 15 stay independent | 2.1 |
| 24 | M1 | Page title on phones stays `--text-2xl` (28px), as the code has it; the type table was wrong | 1.3 |
| 25 | M13 | A year the user set (pinned year, year line, the map's current year) is a selection and uses `--select`; a year that only follows the mouse stays `--accent` | 1.5 |
| 26 | M10 | `PageHeader` gains an optional `titleAction` slot and an optional description; `TimelineLayout` chooses with `useMediaQuery` so only one copy of the description is rendered | 3, 4.1 |
| 27 | M9 | The first-screen target is "top of the period strip within 330px". Main's hint moves to "About this view"; main's chart starts at about 390px because of the chapter strip, accepted | 4.1, 5.8 |
| 28 | M11 | Spiral labels are hidden under 2x on phones: the one stated exception to the 11px rule | 1.3, 5.12 |
| 29 | M7 | A narrow period window always keeps its middle 16px for moving it | 4.3 |
| 30 | M6 | The wide zone-handle hit rect is rendered only for coarse pointers | 4.6 |
| 31 | M12 | Prophecy mini-timeline stretches its track with CSS; marks are positioned in percent so they keep their size | 5.13 |
| 32 | M2, M3, M4, M14 | Taken as the reviewer wrote them: toast above the tab bar is a fix; hit areas use the coarse query; `--topbar-h` includes the top safe area and `--tabbar-h` is 8rem with the sub-list; tab fades are driven by `data-overflow-*` | 3, 1.1, 2.1, 2.2 |
| 33 | §0 T6 | Main's "Year line" gets the same tap wording as regions' pinned year | 5.8 |
| 34 | 8.8 | The 360, 414 and 768 screenshots were removed from this branch too; section 0 now points at the 390 files | 0 |
| 35 | — | The Styleguide "Touch" section does not show the period strip, so task 15 does not depend on task 4 | 5.15 |
| 36 | — | "All" is not repeated in the zoom bar when narrow; it is on the period strip | 4.6 |
