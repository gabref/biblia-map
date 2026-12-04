# Timeline Front-end Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The six Timeline views (Written → refers to, Regions and people, Map in time, Family tree, Time spiral, Prophecies), the Research pages and the internal review page run in `frontend/` on the compiled timeline data of contract v3, in either data set (`all` or `checked`). They are built from the approved prototype and tested against a hand-made fixture.

**Architecture:** One Sprint 0 lands everything the views share: routes and the page registry, the contract loader (manifest, two sets, cache, late files, id resolution), the time scale with zones, the shared chart controls that the prototype repeats, the entry card with sources and review mark, the shared i18n keys, the fixture and stub pages. After that, each view is one track. A track owns one folder and its own test files, so tracks merge without conflicts. Charts are React SVG with d3-shape for paths and d3-geo for the map. Every layout rule is a pure function with unit tests, and the components only render what those functions return.

**Tech Stack:** React 19, Vite 8 (rolldown), TypeScript 7, Tailwind 4 (existing CSS files with design tokens; new CSS is plain CSS next to each view, as in `pages/insights/insights.css`), d3-array 3.2.5, d3-shape 3.2.1, d3-geo 3.1.2, topojson-client 3.1.0, world-atlas 2.0.2, lucide-react, vitest 5 + Testing Library (jsdom), Playwright 1.61 with `@axe-core/playwright`. No new npm dependency.

**Spec:** the design prototype `.superpowers/design/timeline-canvas/` (`Main`, `Regions`, `Map`, `Spiral`, `Prophecies`, `Research`, `Genealogy` `.dc.html`, and `canvas.json` for the designer's notes; ignore `TerrA/B/C`), and the binding data contract [`docs/timeline/compiled-contract.md`](../../timeline/compiled-contract.md) with its types in [`frontend/src/timeline/contract.ts`](../../../frontend/src/timeline/contract.ts) (version 3, including §15 "Sets, checklists and review marks"). Read the prototype file of your view and the contract sections named in your task before you start. The prototype's measures are quoted in this plan. Where the plan and the prototype differ, the plan wins (see "Decisions made in this plan").

**Not in this plan** (each needs its own plan):

- A Portuguese interface. The site has `en` and `it` dictionaries only. Portuguese data text falls back as the contract says (`text[locale] ?? text.en`).
- The compile step and the real data (`frontend/public/generated/timeline/`). Pages are built and tested on the fixture only.
- Replacing `--rubric` / `--selected` / `--clay` in the rest of the site (owner note "NIENTE ROSSO"). Timeline code never uses those tokens.
- Mobile-first layouts. The prototype is desktop only. Pages must not overflow at 390 px (the existing e2e sweep checks this), but no phone-specific design is planned.
- A collapsible global sidebar (the Map prototype's "rail of icons" mode).
- Search across the timeline (contract §2.1 "Search"). The only search boxes here are in the Map's people picker, the Research list and the review page, and none of them searches minor entries by name.
- Writing `review-marks.json` back into the data (that is the `bibliamap-timeline mark-checked` CLI).

---

## How this plan is executed

- **Sprint 0** (Tasks 0.1–0.12) is sequential and is done by one agent in one worktree. The project manager (PM) commits it and merges it before any track starts.
- **Tracks 1–8** then run in parallel, one Codex agent per track, each in its own git worktree branched from the merged Sprint 0:

| Track | Tasks | Owns (create and edit only these) |
| --- | --- | --- |
| T1 Main ("Written → refers to") | 1.1–1.4 | `frontend/src/pages/timeline/main/**`, `frontend/e2e/timeline-main.spec.ts`, the `timeline.main.*` block of `en.ts`/`it.ts` |
| T2 Regions | 2.1–2.3 | `frontend/src/pages/timeline/regions/**`, `frontend/e2e/timeline-regions.spec.ts`, block `timeline.regions.*` |
| T3 Map | 3.1–3.4 | `frontend/src/pages/timeline/map/**`, `frontend/e2e/timeline-map.spec.ts`, block `timeline.map.*` |
| T4 Genealogy | 4.1–4.3 | `frontend/src/pages/timeline/genealogy/**`, `frontend/e2e/timeline-genealogy.spec.ts`, block `timeline.genealogy.*` |
| T5 Spiral | 5.1–5.2 | `frontend/src/pages/timeline/spiral/**`, `frontend/e2e/timeline-spiral.spec.ts`, block `timeline.spiral.*` |
| T6 Prophecies | 6.1–6.3 | `frontend/src/pages/timeline/prophecies/**`, `frontend/e2e/timeline-prophecies.spec.ts`, block `timeline.prophecies.*` |
| T7 Research | 7.1–7.2 | `frontend/src/pages/research/**`, `frontend/e2e/research.spec.ts`, block `research.*` |
| T8 Review page | 8.1–8.3 | `frontend/src/pages/timeline/review/**`, `frontend/e2e/timeline-review.spec.ts`, block `timeline.review.*` |

- A track never edits a file outside its row. If a shared file (`frontend/src/timeline/**`, routing, `App.tsx`, tokens) needs a fix, the agent stops and reports it to the PM with the exact change. It does not patch the shared file locally.
- Agents do not commit. Each track ends with its "Finish" step. The PM commits per track and runs the e2e specs (`npm run e2e -- e2e/<spec>`).
- Paths in this plan are relative to `frontend/` unless they start with `docs/` or `.superpowers/`.

## Global Constraints

- **No network, no new dependency.** Use only the packages in `frontend/package.json`. If a task seems to need another package, stop and report to the PM.
- **Finish of every task and track**, run in `frontend/`: `npm run typecheck && npm run test && npm run i18n:check && npm run build && npm run size`. Each must pass. `i18n:check` must print no missing or mismatched key.
- **Data only through the loader** (`src/timeline/data/`). No view calls `fetch` itself. No view parses a date string or a reference, applies a fallback rule or infers a link (contract §1). Views only look up ids, compare numbers and choose a language.
- **Text:** data text is shown with `txt(text, locale)` (`text[locale] ?? text.en`). Interface text comes only from `t()` keys. No string literal in JSX except punctuation and symbols (`→`, `‹`, `›`, `⋯`, `−`, `+`).
- **Colour:** no red anywhere except danger actions and errors. Selection uses `--select` (stroke or fill), `--select-soft` (wash) and `--on-select` (text on a select fill). Never use `--rubric`, `--selected`, `--clay` or `--danger` for anything but danger. Data colours come from `paletteVar(key)` (`--tl-c1`…`--tl-c12`) and chapter colours from `chapterColor(book)`. Highlight ("the selected chapter speaks of it") uses `--gilt` / `--gilt-soft`.
- **Wheel:** on time charts (Main, Regions, Prophecies fan and canonical band, Spiral) a plain wheel scrolls the page and is never cancelled. Ctrl/⌘ + wheel zooms. On 2D canvases (Map, Genealogy) a plain wheel zooms (non-passive listener, `preventDefault`), and on the Map's time bar the wheel changes the year.
- **Period strip** is the last control above a time chart's drawing area: nothing sits between the strip and the SVG.
- **Secondary lists above a chart** ("Who speaks of it", Main's lane filters) are closed by default behind a `Disclosure`.
- **Review mark:** an entry whose `review` is `pending` shows `<ReviewMark>` ("to be verified"). `checked` shows nothing. An entry with `unverifiedLinks > 0` shows `<UnverifiedLinksNote>`.
- **Hover card:** only while the pointer is over the mark. It closes on pointer leave and on click, and it never stays after a click.
- **Accessibility:** every control is a native `button`, `a`, `input` or `select`, or has a role with keyboard support as specified. SVG marks are never tab stops (`tabIndex` is not set). Every chart has `role="img"` with an `aria-label` summary and a `ChartTable` text alternative. The existing axe sweep (`e2e/sweeps.spec.ts`) must pass on every new route in dark and light themes.
- **Performance:** a view fetches its contract §9 "First" files before the first paint and nothing else. The other files are fetched later, as §9 says. No view renders an SVG element for an item that is outside the visible window or viewport (each track names its rule). The page never copies fixture or demo data into `data/` or `public/`.
- **Years** are astronomical integers (contract §4). Formatting goes through `formatYear` / `formatWhen` only.
- **Code style** follows the existing files: 3-space indent, single quotes, `function` components with explicit return types, named exports, `cx()` from `src/lib/cx.ts` for class names.

## Review Focus

1. **A chapter in the `checked` set whose `refersTo` items were all removed** (contract §15.1 turns the list into `[]`, which in `all` means "the writing itself is the event"). Expected: the chapter reads "references not yet verified", not "it is the event itself". Pinned in Task 0.7 (`describes refersTo [] with unverified links as not verified`) and Task 1.3 (`checked set: a chapter with removed references is not self-anchored`).
2. **A URL that names a former id or a minor entry** (`/timeline/genealogy?sel=obed`, `/timeline?pin=jeremias`). Expected: the redirect is applied, the minor file is fetched once, and the entry opens. An id that is in no file shows "not shown in this view" and fetches nothing more. Pinned in Task 0.7 (`resolves a former id and a minor id, then stops`).
3. **A manifest with an unknown `version` or `format`, or one that fails to load.** Expected: every Timeline view shows "Timeline data out of date, reload" (or the load error) with a reload button. It never shows a blank chart or throws. Pinned in Task 0.6 (`refuses an unknown manifest version`) and Task 0.11 (`TimelineGate shows the out-of-date message`).
4. **A plain wheel over a time chart or its period strip.** Expected: the page scrolls and the zoom label does not change. Pinned in Task 0.10 (`plain wheel is not cancelled`) and the Main and Regions e2e specs.
5. **The review page when `localStorage` throws or is full** (private window). Expected: ticks still work for the session, a line says they will not be kept after reload, and Export still downloads the file. Pinned in Task 8.1 (`keeps marks in memory when storage throws`).

---

## File map

Shared (Sprint 0):

| File | Responsibility |
| --- | --- |
| `src/styles/tokens.css` | New tokens: `--select`, `--select-soft`, `--on-select`, `--tl-c1`…`--tl-c12`, `--sea`, `--land`, `--coast`, `--zone-gap`, `--zone-modern`. |
| `vite.config.ts` | `geo-vendor` chunk group (d3-geo, topojson-client) before `d3-vendor`. |
| `scripts/check-size.mjs`, `docs/performance/performance-report.md` | `totalJs` budget 240 → 400 KB gz, with the reason. |
| `src/routing/routes.ts`, `routes.test.ts` | Routes `timeline` and `research`, `set` query param, `timelineHref`, `researchHref`. |
| `src/routing/pageRegistry.tsx` | `timeline` and `research` pages and their data prefetchers. |
| `src/App.tsx`, `src/App.test.tsx`, `src/styles/shell.css` | Nav items "Timeline" and "Research", nested view links, titles, `renderPage` cases. |
| `src/timeline/views.ts` | View ids, paths and the "First" files of contract §9. |
| `src/timeline/urlState.ts` | View query params (`pin`, `sel`, `win`, `year`, `era`, `line`, `mode`, `body`, `pick`, `journey`) read and written. |
| `src/timeline/data/fnv.ts` | FNV-1a 32 and passage bucket. |
| `src/timeline/data/sets.ts` | `parseSet`, entry totals per set. |
| `src/timeline/data/loader.ts` | Manifest, set files, passages, article bodies, checklists; promise cache. |
| `src/timeline/data/store.ts` | `TimelineStore`: tables, id index, redirects, minor resolution. |
| `src/timeline/data/hooks.ts` | `useTimeline`, `useTimelineSet`, `useEnsureMinor`, `usePassages`, `useResolvedEntry`, `useResearchIndex`. |
| `src/timeline/format/text.ts`, `dates.ts`, `verses.ts`, `colors.ts`, `entries.ts` | Language choice, year and date text, verse labels and links, palette and chapter colours, entry names, kinds and links. |
| `src/timeline/scale/timeScale.ts` | Axis with zones, era-weighted main zone, ticks. |
| `src/timeline/scale/windows.ts` | Clamp, zoom and pan of a year window; window label. |
| `src/timeline/scale/periods.ts` | Period-strip segments and their layout. |
| `src/timeline/scale/packing.ts` | Row packer, label boxes, text width, beeswarm. |
| `src/timeline/ui/*.tsx`, `src/timeline/ui/timeline.css` | Shared components (Task 0.10, Task 0.11). |
| `src/timeline/__fixtures__/**` | Typed fixture of both sets, the manifest and `checklists.json`, plus `mockTimelineFetch`. |
| `src/pages/timeline/TimelinePage.tsx` | Picks the view chunk for the route. Sprint 0 only. |
| `src/pages/timeline/<view>/<View>View.tsx`, `src/pages/research/ResearchPage.tsx`, `src/pages/timeline/review/ReviewPage.tsx` | Stubs, handed to the tracks. |
| `src/i18n/en.ts`, `src/i18n/it.ts` | Shared `timeline.*` keys, view titles, empty per-view blocks with end markers. |
| `e2e/timelineFixture.ts`, `e2e/support.ts`, `e2e/sweeps.spec.ts`, `e2e/timeline-shell.spec.ts` | Fixture served by `page.route`, new routes in the sweeps, shell smoke test. |

Per track (each folder also holds its tests and its `.css`):

| Track | Main files |
| --- | --- |
| T1 | `pages/timeline/main/MainView.tsx`, `mainLayout.ts`, `whoSpeaks.ts`, `MainChart.tsx`, `MainControls.tsx`, `ChapterHeader.tsx`, `ChapterDetail.tsx`, `main.css` |
| T2 | `pages/timeline/regions/RegionsView.tsx`, `regionsLayout.ts`, `RegionLane.tsx`, `RegionsControls.tsx`, `PersonPanels.tsx`, `regions.css` |
| T3 | `pages/timeline/map/MapView.tsx`, `projection.ts`, `mapData.ts`, `baseMap.ts`, `MapCanvas.tsx`, `TimeScrubber.tsx`, `usePlayback.ts`, `MapSidePanels.tsx`, `PeoplePicker.tsx`, `map.css` |
| T4 | `pages/timeline/genealogy/GenealogyView.tsx`, `treeLayout.ts`, `TreeCanvas.tsx`, `GenealogyPanels.tsx`, `genealogy.css` |
| T5 | `pages/timeline/spiral/SpiralView.tsx`, `spiralGeometry.ts`, `SpiralChart.tsx`, `SpiralPanels.tsx`, `spiral.css` |
| T6 | `pages/timeline/prophecies/PropheciesView.tsx`, `fanLayout.ts`, `FanChart.tsx`, `ProphecyList.tsx`, `CanonBand.tsx`, `prophecies.css` |
| T7 | `pages/research/ResearchPage.tsx`, `ArticleBody.tsx`, `researchList.ts`, `research.css` |
| T8 | `pages/timeline/review/ReviewPage.tsx`, `marks.ts`, `ReviewTable.tsx`, `ExportDialog.tsx`, `review.css` |

---

# Sprint 0 (sequential, shared)

### Task 0.1: Tokens, chunking and size budget

**Files:**
- Modify: `src/styles/tokens.css` (Data viz block)
- Modify: `vite.config.ts` (`codeSplitting.groups`)
- Modify: `scripts/check-size.mjs` (`budgetsKb.totalJs`), `docs/performance/performance-report.md` (budget table)
- Test: `src/timeline/tokens.test.ts`

**Interfaces:**
- Produces: CSS custom properties used by every later task:
  - `--select: light-dark(#0b0e14, #ffffff)`, `--select-soft: light-dark(rgb(11 14 20 / 0.1), rgb(255 255 255 / 0.13))`, `--on-select: light-dark(#ffffff, #0d1015)`. These are the design system's `here` values.
  - `--tl-c1: var(--canon-law)`, `--tl-c2: var(--canon-history)`, `--tl-c3: var(--canon-revelation)`, `--tl-c4: var(--canon-gospels)`, `--tl-c5: var(--canon-letters)`, `--tl-c6: var(--canon-poetry)`, `--tl-c7: light-dark(#8a3f8f, #d08ad4)`, `--tl-c8: light-dark(#4f6475, #9fb3c4)`, `--tl-c9: light-dark(#3d7a2a, #8fcf72)`, `--tl-c10: light-dark(#3c3f9e, #9ea2f0)`, `--tl-c11: light-dark(#6e5a46, #c2ab92)`, `--tl-c12: light-dark(#1d6f8f, #6cc3e4)`.
  - `--sea: light-dark(oklch(0.87 0.06 248), oklch(0.35 0.09 256))`, `--coast: light-dark(oklch(0.58 0.12 255), oklch(0.62 0.115 252))`, `--land: light-dark(#fdfdfb, var(--surface-raised))`, `--zone-gap: var(--viz-grid)`, `--zone-modern: color-mix(in oklab, var(--accent) 8%, transparent)`.

- [ ] **Step 1: Write the failing test** `src/timeline/tokens.test.ts`. It reads `tokens.css` with `node:fs`:

```ts
it('declares the timeline tokens', () => {
   for (const name of [ '--select', '--select-soft', '--on-select', '--sea', '--land', '--coast', '--zone-gap', '--zone-modern' ]) {
      expect(css).toMatch(new RegExp(`${name}:`));
   }
   for (let k = 1; k <= 12; k += 1) expect(css).toMatch(new RegExp(`--tl-c${k}:`));
});
it('never derives selection from the red tokens', () => {
   const select = /--select:[^;]*;/.exec(css)![0];
   expect(select).not.toMatch(/rubric|danger|selected/);
});
```

- [ ] **Step 2: Run** `npm run test -- src/timeline/tokens.test.ts`. Expected: FAIL (tokens missing).
- [ ] **Step 3: Add the tokens** with the values above. Add `{ name: 'geo-vendor', test: /node_modules[\\/](d3-geo|topojson-client)[\\/]/ }` as the **first** group in `vite.config.ts`, so the Insights pages do not download d3-geo inside `d3-vendor`. Set `totalJs: 400` in `check-size.mjs` with the comment `// raised for the Timeline (7 views, research, review): users only load the views they open`. Update the same figure in `docs/performance/performance-report.md`.
- [ ] **Step 4: Run** the test. Expected: PASS. Run `npm run build && npm run size`. Expected: `ok` on all four budgets.

### Task 0.2: Shared i18n keys and per-view blocks

**Files:**
- Modify: `src/i18n/en.ts`, `src/i18n/it.ts`
- Test: `src/i18n/index.test.ts` (one added test)

**Interfaces:**
- Produces: every key of **Appendix A** (English in `en.ts`, Italian in `it.ts`), and nine empty per-view blocks, each in both files and in this order: `timeline.main.*`, `timeline.regions.*`, `timeline.map.*`, `timeline.genealogy.*`, `timeline.spiral.*`, `timeline.prophecies.*`, `timeline.review.*`, `research.*`. Each block is:

```ts
   // ---- timeline.main.* (Track T1) ----
   'timeline.main.title': 'Written → refers to',
   // ---- end timeline.main.* ----

```

  The block's first key is the view title from Appendix A, so no block is empty. The end-marker line and the blank line after it keep any two blocks apart. A track adds keys only between its own header and end marker, so git merges the tracks cleanly.
- Update the header comment of `en.ts` with the line `- timeline.*, research.* Timeline (shared keys by Sprint 0; each view's block by its track)`.

- [ ] **Step 1: Write the failing test** in `src/i18n/index.test.ts`:

```ts
it('has the shared timeline keys in both languages', async () => {
   await setLocale('it');
   expect(t('timeline.set.checked')).toBe('Solo verificata');
   expect(t('timeline.unverifiedLinks', { count: 2 })).toBe('2 collegamenti non ancora verificati');
   await setLocale('en');
   expect(t('timeline.review.pending')).toBe('to be verified');
   expect(t('timeline.year.bce', { year: '607' })).toBe('607 B.C.E.');
});
```

  Use the helpers the existing tests in this file already use to switch language.
- [ ] **Step 2: Run** `npm run test -- src/i18n/index.test.ts`. Expected: FAIL (unknown key, type error).
- [ ] **Step 3: Add the keys** of Appendix A and the nine blocks.
- [ ] **Step 4: Run** the test and `npm run i18n:check`. Expected: PASS, and no missing or mismatched key.

### Task 0.3: Routes and the `set` parameter

**Files:**
- Modify: `src/routing/routes.ts` (header table, `AppRoute`, `RouteParams`, `parseParams`, `parsePath`, `withQuery`, `routeHref`)
- Test: `src/routing/routes.test.ts`

**Interfaces:**
- Produces:
  - `type TimelinePageId = 'main' | 'regions' | 'map' | 'genealogy' | 'spiral' | 'prophecies' | 'review'` (exported from `src/timeline/views.ts`, which routes.ts imports type-only).
  - `AppRoute` gains `{ name: 'timeline'; view: TimelinePageId }` and `{ name: 'research'; articleId?: string }`.
  - Paths: `/timeline` → `main`; `/timeline/regions|map|genealogy|spiral|prophecies|review` → that view; any other `/timeline/<x>` → `notFound`; `/research` → `{ name: 'research' }`; `/research/<id>` with a kebab-case id (`^[a-z0-9]+(-[a-z0-9]+)*$`) → `{ name: 'research', articleId }`, anything else → `notFound`.
  - `RouteParams.set?: 'checked'`. `parseParams` keeps `set` only when it is exactly `checked` (contract §15.1: any other value means `all`). `withQuery` writes `set=checked` after `lang`. Every in-app link built from `linkParams` therefore keeps the reader's set across views.
  - `timelineHref(view: TimelinePageId, params?: RouteParams, extra?: Array<[string, string]>): string` and `researchHref(articleId?: string, params?: RouteParams): string`. `routeHref` handles both new routes.

- [ ] **Step 1: Write the failing tests** in `routes.test.ts`:

```ts
it('parses the timeline routes', () => {
   expect(parse('/timeline').route).toEqual({ name: 'timeline', view: 'main' });
   expect(parse('/timeline/map').route).toEqual({ name: 'timeline', view: 'map' });
   expect(parse('/timeline/review').route).toEqual({ name: 'timeline', view: 'review' });
   expect(parse('/timeline/nope').route).toEqual({ name: 'notFound' });
   expect(parse('/research').route).toEqual({ name: 'research' });
   expect(parse('/research/why-607').route).toEqual({ name: 'research', articleId: 'why-607' });
   expect(parse('/research/Why_607').route).toEqual({ name: 'notFound' });
});
it('keeps set=checked and drops any other value', () => {
   expect(parse('/timeline?set=checked').params.set).toBe('checked');
   expect(parse('/timeline?set=all').params.set).toBeUndefined();
   expect(parse('/timeline?set=CHECKED').params.set).toBeUndefined();
});
it('carries the set across views', () => {
   expect(timelineHref('regions', { set: 'checked', ds: 'nwt' })).toBe('/timeline/regions?ds=nwt&set=checked');
   expect(researchHref('why-607', { set: 'checked' })).toBe('/research/why-607?set=checked');
   expect(timelineHref('main', undefined, [ [ 'pin', 'jeremiah-25' ] ])).toBe('/timeline?pin=jeremiah-25');
});
```

  `parse(path)` is the file's existing helper (or `parseLocation(new URL(path, 'https://x.invalid'))`).
- [ ] **Step 2: Run** `npm run test -- src/routing/routes.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** as specified. Add the two rows to the header table of the file.
- [ ] **Step 4: Run** the test. Expected: PASS.

### Task 0.4: Page registry, navigation, titles and stub pages

**Files:**
- Create: `src/timeline/views.ts`
- Create: `src/pages/timeline/TimelinePage.tsx`
- Create (stubs): `src/pages/timeline/main/MainView.tsx`, `regions/RegionsView.tsx`, `map/MapView.tsx`, `genealogy/GenealogyView.tsx`, `spiral/SpiralView.tsx`, `prophecies/PropheciesView.tsx`, `review/ReviewPage.tsx`, `src/pages/research/ResearchPage.tsx`
- Modify: `src/routing/pageRegistry.tsx`, `src/App.tsx`, `src/styles/shell.css`
- Test: `src/App.test.tsx`

**Interfaces:**
- Produces in `src/timeline/views.ts`:

```ts
export type TimelineViewId = 'main' | 'regions' | 'map' | 'genealogy' | 'spiral' | 'prophecies';
export type TimelinePageId = TimelineViewId | 'review';
/** Navigation order of the prototype. */
export const TIMELINE_VIEWS: readonly TimelineViewId[] = [ 'main', 'regions', 'map', 'genealogy', 'spiral', 'prophecies' ];
export const VIEW_SEGMENT: Record<TimelinePageId, string>; // main: '', regions: 'regions', …, review: 'review'
export type SetFile = 'core.json' | 'chapters.json' | 'events.json' | 'events-minor.json' | 'people.json'
   | 'people-minor.json' | 'prophecies.json' | 'territories.json' | 'journeys.json' | 'research/index.json';
/** Contract §9 "First" files. */
export const FIRST_FILES: Record<TimelineViewId | 'research', readonly SetFile[]>;
// main: core, chapters, events, people, prophecies · regions: core, people, events, chapters
// map: core, territories, journeys, people, events · spiral: core, events, chapters, people
// prophecies: core, prophecies, chapters, events · research: core, research/index
// genealogy: core, people, people-minor
```

- `PagePropsByRoute.timeline: TimelinePageProps = BasePageProps & { view: TimelinePageId }`, `PagePropsByRoute.research: ResearchPageProps = BasePageProps & { articleId?: string }`. Loaders: `timeline` → `pages/timeline/TimelinePage` (`TimelinePage`), `research` → `pages/research/ResearchPage` (`ResearchPage`).
- `dataPrefetchers.timeline(datasetId, route)` warms `loadTimelineManifest()` only (Task 0.6). The set files are warmed by the view itself, because the set depends on the URL. `dataPrefetchers.research` does the same.
- `TimelinePage({ view, params, datasetId })` renders one `React.lazy` chunk per view (`main/MainView` … `review/ReviewPage`) inside `<Suspense fallback={<LoadingShimmer rows={6} />}>`. Every view component receives `TimelineViewProps = { params: RouteParams; datasetId: string }`.
- `App.tsx`: `NavId` gains `'timeline' | 'research'`. Two items are added after `insights`: "Timeline" (`History` icon, `timelineHref('main', linkParams)`) and "Research" (`FileText` icon, `researchHref(undefined, linkParams)`). `activeNav` is `timeline` for every timeline route except `review` (the review page is not in the navigation), and `research` for research routes. Under the active "Timeline" item, `<TimelineSubnav>` (Task 0.11) lists the six views. `routeTitle` adds `timeline` → `t('timeline.view.<view>.title')` and `research` → `t('research.title')`. `renderPage` adds both cases.
- Every stub renders `<main>`-level content: an `<h1>` with the view title key and `<EmptyState>` with `timeline.stub.body`. Task 0.11 Step 5 switches the stubs to `TimelineLayout`.

- [ ] **Step 1: Write the failing test** in `App.test.tsx`, using the file's existing render helper and datasets mock:

```ts
it('shows Timeline and Research in the navigation, and the timeline views under Timeline', async () => {
   renderAt('/timeline/regions');
   const nav = await screen.findByRole('navigation', { name: 'Pages' });
   expect(within(nav).getByRole('link', { name: 'Timeline' })).toHaveAttribute('aria-current', 'page');
   expect(within(nav).getByRole('link', { name: 'Research' })).toBeInTheDocument();
   expect(within(nav).getByRole('link', { name: 'Regions and people' })).toHaveAttribute('href', '/timeline/regions');
   expect(document.title).toBe('Regions and people · BibliaMap');
});
it('keeps the review page out of the navigation', async () => {
   renderAt('/timeline/review');
   const nav = await screen.findByRole('navigation', { name: 'Pages' });
   expect(within(nav).queryByRole('link', { name: /review/i })).toBeNull();
});
```

- [ ] **Step 2: Run** `npm run test -- src/App.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement** views.ts, the registry entries, `TimelinePage`, the stubs and the App changes. In `shell.css`, style `.nav-sublist` (indent 28 px, `--text-sm`, active link with a 3 px `--select` inset bar, not a hue).
- [ ] **Step 4: Run** the test. Expected: PASS. Run `npm run build && npm run size`. Expected: every chunk within 25 KB gz.

### Task 0.5: Fixture and fetch mocks

**Files:**
- Create: `src/timeline/__fixtures__/index.ts`, `manifest.ts`, `checklists.ts`, `all/core.ts`, `all/chapters.ts`, `all/events.ts`, `all/people.ts`, `all/prophecies.ts`, `all/territories.ts`, `all/journeys.ts`, `all/passages.ts`, `all/research.ts`, `checked/*.ts` (same names), `testing.ts`
- Create: `src/timeline/data/fnv.ts` (needed by the fixture to place passages)
- Test: `src/timeline/__fixtures__/fixture.test.ts`, `src/timeline/data/fnv.test.ts`

**Interfaces:**
- Produces:
  - `fnv1a32(text: string): number` and `passageBucket(id: string, buckets: number): string` (two lowercase hex digits) in `data/fnv.ts`. The algorithm and its test vectors are in contract §6.8.
  - `fixtureFiles: Readonly<Record<string, unknown>>` in `__fixtures__/index.ts`. Keys are paths under `/generated/timeline/`: `manifest.json`, `checklists.json`, `all/core.json`, …, `all/passages/00.json` … `all/passages/1f.json` (all 32 buckets, empty ones as `{ byEntry: {} }`), `all/research/index.json`, `all/research/seventy-years.it.json`, `all/research/seventy-years.en.json`, `all/research/abraham-dates.it.json`, and the same for `checked/` (present files only).
  - Every fixture module is typed with the contract types (`export const core: TimelineCore = { … }`), so `npm run typecheck` checks the fixture against the contract. Nothing under `__fixtures__/` is imported by app code.
  - `mockTimelineFetch(options?: { fail?: string[]; override?: Record<string, unknown> }): { requests: string[]; restore(): void }` in `testing.ts`. It stubs `globalThis.fetch` with `vi.fn`, answers `/generated/timeline/<path>?v=…` from `fixtureFiles` (query ignored), returns 404 for unknown paths and for paths in `fail`, and records each requested path without the query in `requests`.
- **Fixture content** (ids are fixed, because the track tests use them):

| Kind | `all` set | Notes |
| --- | --- | --- |
| axis | zones `main` −4025…100 linear, `gap` 100…1870 break, `modern` 1870…2050 linear, `future` null ordinal | |
| redirects | `jeremias` → `jeremiah` | |
| minor | people `boaz`, `mahlon`, `obed`, `terah`; events `jehoiachin-released` | ids in the `-minor` files |
| regions | `judah` (top, `c1`, lat 31.7 / lon 35.2), `benjamin` (parent `judah`), `babylonia` (top, `c3`), `asia-minor` (top, `c5`) | `judah` is `checked`, `reviewedBy: 'owner'` |
| groups | `kingdom-of-judah` (kingdom, bible, −996…−606), `babylonian-empire` (empire, **world**, −644…−538), `tribe-of-benjamin` (tribe) | |
| places | `jerusalem` (city, `today` inhabited, major), `babylon` (city, `ended: { text }`, `today` ruins, major), `ur` (city, `when` up to −300, ruins, normal), `caesarea`, `ephesus` | all with lat/lon; `jerusalem` checked |
| books | 1 Genesis, 19 Psalms, 24 Jeremiah, 27 Daniel, 40 Matthew, 66 Revelation | fixture subset (Decision 16) |
| lineages | `abraham-to-paul` (`from: 'abraham'`, `to: 'paul'`, `path: ['abraham', 'paul']`) | |
| eras (`events.json`, kind `era`) | `era-patriarchs` (−2017…−1727), `era-divided-kingdom` (−996…−606), `era-exile` (−606…−536), `era-first-century` (−1…100), each with `short` en/it | |
| events | `fall-of-jerusalem` (−606, bible, major, region `judah`, `c1`), `fall-of-babylon` (−538, world, group `babylonian-empire`, `c3`), `paul-in-ephesus` (52…55, normal) | `events-minor`: `jehoiachin-released` (−579) |
| people | `abraham` (major, patriarch, male, born −2017 exact, died −1842 exact, `parents: [terah]`), `isaac` (normal, parent `abraham`), `jeremiah` (major, prophet, `born: null`, died circa −580, period `prophesied` −646…−580 in `judah`), `daniel` (major, prophet, period `exiled` −617…−536 in `babylon`), `nebuchadnezzar` (major, ruler, **world**, period `reigned` −624…−581 `of: 'babylonian-empire'`), `paul` (normal, apostle, `ancestors: [{ person: 'abraham', kind: 'blood', refs: Rom 11:1 }]`, a `travelled` period from the journey) | `jeremiah` checked (`reviewedBy: 'owner'`); all others pending |
| people-minor | `terah`, `boaz`, `mahlon`, `obed` (`parents`: `boaz` blood and `mahlon` **legal**, label "heir of Mahlon" / "erede di Malon") | |
| chapters | `genesis-12` (`writtenFrom: 'book'`, refersTo person `abraham` with `when: null`), `psalms-90` (`composed`, `refersTo: null`), `jeremiah-25` (`chapter`, exact −624, refersTo event `fall-of-jerusalem`, `foretells`, `forward: true`, `prophecy: 'seventy-years'`; one section verses 1–14), `jeremiah-52` (`narrates` `fall-of-jerusalem`, `forward: false`), `daniel-2` (refersTo `future`), `matthew-24` (refersTo `period` −1…70 and `future`), `revelation-1` (`refersTo: []`) | `jeremiah-25` checked; one source with `url` and one with `verses` |
| prophecies | `seventy-years` (Jer 25:11-12; fulfilments `seventy-years-desolation` literal −606…−536, `seventy-years-babylon` partial event `fall-of-babylon`), `statue-dream` (Dan 2:31-45; fulfilments `statue-babylon` literal, `statue-type` type, `statue-1914` major exact 1914 zone `modern`, `statue-kingdom` antitype `future: true`, `order: 1`, `extends: 'statue-1914'`) | every fulfilment kind once; one modern; one future; one `extends` chain |
| territories | `judah-territory` (group `kingdom-of-judah`, confidence `low`), `benjamin-territory` (within `judah-territory`), `babylon-605` (group `babylonian-empire`, −605…−539) | one square ring each |
| journeys | `paul-to-ephesus`: legs `caesarea` → `jerusalem` (land, `days: 3`) and `jerusalem` → `ephesus` (sea, `route` with 2 points, `supposed: true`) | |
| passages | `jeremiah` (`wrote`, `speaks`), `fall-of-jerusalem` (`narrates` with `chapter: 'jeremiah-52'`, `foretells` from prophecy `seventy-years`), `babylonian-empire` (`narrates`) | placed in the bucket given by `passageBucket` |
| research | articles `seventy-years` (bodies `it` and `en`, about `jeremiah-25` and `seventy-years`, checked) and `abraham-dates` (body `it` only, about `abraham`, pending); the `seventy-years` bodies hold every block and inline type of contract §7 | |

  `checked` set: all four regions; the six books (pending ones blanked as contract §15.1 says); the seven chapters, with only `jeremiah-25` filled (`refersTo: []`, `unverifiedLinks: 1`, Review Focus 1) and the others blanked (`written: null`, `writtenFrom: null`, `refersTo: null`, `sections: []`); places `jerusalem`; people `jeremiah` (`unverifiedLinks: 2`); no event, prophecy, territory or journey; article `seventy-years` only (`unverifiedLinks: 1`, its entry links to pending entries replaced by text); empty minor lists.

  `checklists.json` (`ChecklistsFile`): lists `events` (`fall-of-jerusalem` pending; `flood` todo; `why-607` checked with `entryKind: 'article'`, `entry: 'seventy-years'`), `people` (`abraham` pending, `jeremiah` checked `reviewedBy: 'owner'`, `obed` pending, `eve` todo, `satan` todo `needsCheck: true`), `places` (`jerusalem` checked, `ur` pending, `nineveh` todo), `prayers` (`hannahs-prayer` todo, `jonahs-prayer` todo), `prophecies` (`seventy-years` pending, `statue-dream` pending). Lists are sorted by `list`. The counts are correct.

  `manifest.json`: `format: 'bibliamap-timeline'`, `version: 3`, `languages: ['en','it','pt']`, `passageBuckets: 32`, `defaultSet: 'all'`, `sets.all` and `sets.checked` with true `counts` and a `files` entry for every set file (hash `'f1x7' + 12 hex`, bytes 0), `checklists: { hash, bytes }`.

- [ ] **Step 1: Write the failing tests:**

```ts
// fnv.test.ts — vectors of contract §6.8
it.each([ [ 'abraham', 0xd21a12ff, '1f' ], [ 'fall-of-jerusalem', 0x91befc35, '15' ], [ 'jesus', 0x50c52b9d, '1d' ],
   [ 'paul', 0x66895c93, '13' ], [ 'babylonian-empire', 0x18eb66bd, '1d' ] ])('%s', (id, hash, bucket) => {
   expect(fnv1a32(id)).toBe(hash);
   expect(passageBucket(id, 32)).toBe(bucket);
});
// fixture.test.ts
it('serves every file the manifest lists, in both sets', () => {
   for (const set of [ 'all', 'checked' ] as const) {
      for (const path of Object.keys(manifest.sets[set].files)) expect(fixtureFiles[`${set}/${path}`]).toBeDefined();
   }
   expect(fixtureFiles['checklists.json']).toBeDefined();
});
it('puts each passage key in its own bucket', () => {
   for (const [ path, file ] of Object.entries(fixtureFiles).filter(([ p ]) => /\/passages\//.test(p))) {
      for (const id of Object.keys((file as TimelinePassagesFile).byEntry)) expect(path.endsWith(`${passageBucket(id, 32)}.json`)).toBe(true);
   }
});
it('keeps the checked set self-consistent', () => {
   const ids = allIdsOf('checked'); // helper in the test: every entry id of the checked files
   for (const id of linkedIdsOf('checked')) expect(ids.has(id)).toBe(true);
});
it('counts the checklists correctly', () => {
   for (const list of checklists.lists) expect(list.counts.total).toBe(list.items.length);
});
```

- [ ] **Step 2: Run** `npm run test -- src/timeline/__fixtures__ src/timeline/data/fnv.test.ts`. Expected: FAIL.
- [ ] **Step 3: Write** `fnv.ts` and the fixture modules. Keep each set file small: the whole fixture stays under 60 KB of source.
- [ ] **Step 4: Run** the tests and `npm run typecheck`. Expected: PASS.

### Task 0.6: Loader (manifest, sets, files, passages, bodies, checklists)

**Files:**
- Create: `src/timeline/data/sets.ts`, `src/timeline/data/loader.ts`
- Test: `src/timeline/data/loader.test.ts`, `src/timeline/data/sets.test.ts`

**Interfaces:**
- Consumes: `fnv.ts`, `views.ts` (`SetFile`), contract types.
- Produces:

```ts
// sets.ts
export function parseSet(value: string | null | undefined): SetId;       // 'checked' only when exactly 'checked'
/** Entries of a set, for the switch: every count except books and chapters (structure, same in both sets). */
export function setEntryTotal(counts: TimelineCounts): number;
// loader.ts
export const TIMELINE_BASE = '/generated/timeline';
export class TimelineOutOfDateError extends Error {}
export interface SetFileShapes { 'core.json': TimelineCore; 'chapters.json': TimelineChaptersFile; 'events.json': TimelineEventsFile;
   'events-minor.json': TimelineEventsFile; 'people.json': TimelinePeopleFile; 'people-minor.json': TimelinePeopleFile;
   'prophecies.json': TimelinePropheciesFile; 'territories.json': TimelineTerritoriesFile; 'journeys.json': TimelineJourneysFile;
   'research/index.json': ResearchIndex }
export function loadTimelineManifest(): Promise<TimelineManifest>;
export function loadSetFile<F extends SetFile>(set: SetId, file: F): Promise<SetFileShapes[F]>;
export function loadPassages(set: SetId, id: string): Promise<Passage[]>;  // [] when the key is missing
export function loadArticleBody(set: SetId, summary: ArticleSummary, lang: Lang): Promise<ArticleBody>;
export function loadChecklists(): Promise<ChecklistsFile>;
export function clearTimelineCache(): void;                                // tests only
```

  Rules: the manifest is fetched with `{ cache: 'no-cache' }` from `/generated/timeline/manifest.json` once per page life, and its promise is shared. It is refused with `TimelineOutOfDateError` when `format !== 'bibliamap-timeline'`, `version !== 3` or `sets` is missing. Set files are fetched at `/generated/timeline/<set>/<path>?v=<hash>`, with the hash from `manifest.sets[set].files[path]`. Passages use `passages/<bucket>.json` with `manifest.passageBuckets`. Bodies use `research/<id>.<lang>.json?v=<summary.bodies[lang].hash>`. Checklists use `/generated/timeline/checklists.json?v=<manifest.checklists.hash>`. Results are cached by URL in a promise map, and a rejected promise is removed from the map so that a retry can work. A non-2xx response rejects with `Error('timeline: <status> <path>')`.

- [ ] **Step 1: Write the failing tests** (using `mockTimelineFetch`):

```ts
it('fetches the manifest without cache, once', async () => {
   const { requests } = mockTimelineFetch();
   await Promise.all([ loadTimelineManifest(), loadTimelineManifest() ]);
   expect(requests).toEqual([ 'manifest.json' ]);
   expect(vi.mocked(fetch).mock.calls[0][1]).toEqual({ cache: 'no-cache' });
});
it('refuses an unknown manifest version', async () => {
   mockTimelineFetch({ override: { 'manifest.json': { ...manifest, version: 4 } } });
   await expect(loadTimelineManifest()).rejects.toBeInstanceOf(TimelineOutOfDateError);
});
it('loads a file of the chosen set with its hash', async () => {
   mockTimelineFetch();
   await loadSetFile('checked', 'people.json');
   expect(vi.mocked(fetch).mock.calls.at(-1)![0]).toBe(`/generated/timeline/checked/people.json?v=${manifest.sets.checked.files['people.json'].hash}`);
});
it('reads passages from the bucket of the id', async () => {
   const { requests } = mockTimelineFetch();
   expect((await loadPassages('all', 'jeremiah')).map((p) => p.mode)).toEqual([ 'speaks', 'wrote' ]);
   expect(requests).toContain(`all/passages/${passageBucket('jeremiah', 32)}.json`);
   expect(await loadPassages('all', 'nobody')).toEqual([]);
});
it('retries after a failed request', async () => {
   const mock = mockTimelineFetch({ fail: [ 'all/core.json' ] });
   await expect(loadSetFile('all', 'core.json')).rejects.toThrow('timeline: 404 all/core.json');
   mock.restore(); mockTimelineFetch();
   await expect(loadSetFile('all', 'core.json')).resolves.toHaveProperty('axis');
});
// sets.test.ts
it('parses the set', () => { expect(parseSet('checked')).toBe('checked'); expect(parseSet('x')).toBe('all'); expect(parseSet(null)).toBe('all'); });
it('totals entries without books and chapters', () => { expect(setEntryTotal({ ...zeroCounts, people: 3, books: 66, chapters: 1189, fulfilments: 2 })).toBe(5); });
```

  The passage order (`speaks`, `wrote`) follows the contract order of modes. Call `clearTimelineCache()` in `beforeEach`.
- [ ] **Step 2: Run** `npm run test -- src/timeline/data`. Expected: FAIL.
- [ ] **Step 3: Implement** `sets.ts` and `loader.ts`.
- [ ] **Step 4: Run** the tests. Expected: PASS.

### Task 0.7: Store, id resolution and data hooks

**Files:**
- Create: `src/timeline/data/store.ts`, `src/timeline/data/hooks.ts`, `src/timeline/urlState.ts`
- Test: `src/timeline/data/store.test.ts`, `src/timeline/data/hooks.test.tsx`, `src/timeline/urlState.test.ts`

**Interfaces:**
- Consumes: Task 0.6.
- Produces:

```ts
// store.ts
export type EntryRef =
   | { kind: 'region'; row: Region } | { kind: 'place'; row: Place } | { kind: 'group'; row: Group }
   | { kind: 'territory'; row: Territory } | { kind: 'person'; row: Person } | { kind: 'lineage'; row: Lineage }
   | { kind: 'event'; row: TimelineEvent } | { kind: 'journey'; row: Journey } | { kind: 'prophecy'; row: Prophecy }
   | { kind: 'fulfilment'; row: Fulfilment; prophecy: Prophecy } | { kind: 'chapter'; row: Chapter };
export class TimelineStore {
   readonly set: SetId;
   readonly manifest: TimelineManifest;
   /** Increments after every load; hooks use it to re-render. */
   readonly version: number;
   load(files: readonly SetFile[]): Promise<void>;
   has(file: SetFile): boolean;
   core(): TimelineCore;                    // throws when core.json is not loaded
   chapters(): Chapter[]; prophecies(): Prophecy[]; territories(): Territory[]; journeys(): Journey[];
   people(): Person[];                      // people.json, plus people-minor.json once loaded
   events(): TimelineEvent[];               // the same for events
   eras(): TimelineEvent[];                 // kind 'era', sorted by start
   researchIndex(): ResearchIndex | null;
   book(n: number): Book | undefined;
   /** Steps 1–2 of contract §2.1: redirect, then the loaded tables. */
   get(id: string): EntryRef | null;
   /** Steps 1–4: also fetches a minor file once when the id is in core.minor. */
   resolve(id: string): Promise<EntryRef | null>;
   ensureMinor(kind: 'people' | 'events'): Promise<void>;
   subscribe(listener: () => void): () => void;
}
/** One store per set and dataHash, shared by every view of the page. */
export function getTimelineStore(set: SetId, manifest: TimelineManifest): TimelineStore;
// hooks.ts
export type TimelineState =
   | { status: 'loading' }
   | { status: 'error'; error: Error; outOfDate: boolean }
   | { status: 'ready'; store: TimelineStore; set: SetId; version: number };
export function useTimelineSet(): SetId;   // parseSet of the current ?set=
/** Loads `first` before 'ready'; then loads `idle` in requestIdleCallback (timeout 4000, setTimeout 2000 fallback). */
export function useTimeline(first: readonly SetFile[], options?: { idle?: readonly SetFile[] }): TimelineState;
export function useEnsureMinor(store: TimelineStore | null, kind: 'people' | 'events', when: boolean): boolean;
export function usePassages(store: TimelineStore | null, id: string | null): AsyncState<Passage[]>;
export function useResolvedEntry(store: TimelineStore | null, id: string | null): { entry: EntryRef | null; status: 'idle' | 'loading' | 'found' | 'notShown' };
export function useResearchIndex(store: TimelineStore | null): ResearchIndex | null;
// urlState.ts
export type ViewParam = 'pin' | 'sel' | 'win' | 'year' | 'era' | 'line' | 'mode' | 'body' | 'pick' | 'journey';
export function useViewParam(name: ViewParam): string | null;          // re-renders on navigate/popstate
export function setViewParams(patch: Partial<Record<ViewParam, string | null>>): void;  // navigate(…, { replace: true }), keeps every other param
export function parseWindow(value: string | null): [ number, number ] | null;  // 'lo..hi', integers, lo < hi
export function formatWindow(window: [ number, number ] | null): string | null;
export function parseYear(value: string | null): number | null;               // integer in −4100…2100
```

  `get(id)` indexes every loaded table: regions, groups, places and lineages from core, and the people, events, chapters, prophecies (with each fulfilment), territories and journeys that are loaded. It returns `null` when the id is not loaded. `resolve(id)` applies `core.redirects`, calls `get`, then, if the id is in `core.minor.people` or `core.minor.events`, calls `ensureMinor` and `get` again. Otherwise it returns `null`.

- [ ] **Step 1: Write the failing tests:**

```ts
// store.test.ts
it('resolves a former id and a minor id, then stops', async () => {
   const { requests } = mockTimelineFetch();
   const store = getTimelineStore('all', manifest);
   await store.load([ 'core.json', 'people.json' ]);
   expect((await store.resolve('jeremias'))?.row).toMatchObject({ id: 'jeremiah' });
   expect(store.get('obed')).toBeNull();
   expect((await store.resolve('obed'))?.kind).toBe('person');
   expect(requests.filter((r) => r === 'all/people-minor.json')).toHaveLength(1);
   expect(await store.resolve('no-such-id')).toBeNull();
   expect(requests).not.toContain('all/events-minor.json');
});
it('indexes fulfilments with their prophecy', async () => {
   mockTimelineFetch();
   const store = getTimelineStore('all', manifest);
   await store.load([ 'core.json', 'prophecies.json' ]);
   expect(store.get('statue-1914')).toMatchObject({ kind: 'fulfilment', prophecy: { id: 'statue-dream' } });
});
it('keeps the two sets apart', async () => {
   mockTimelineFetch();
   expect(getTimelineStore('all', manifest)).not.toBe(getTimelineStore('checked', manifest));
   expect(getTimelineStore('all', manifest)).toBe(getTimelineStore('all', manifest));
});
// hooks.test.tsx
it('is ready only after the first files, then loads the idle ones', async () => {
   const { requests } = mockTimelineFetch();
   const { result } = renderHook(() => useTimeline(FIRST_FILES.regions, { idle: [ 'research/index.json' ] }));
   await waitFor(() => expect(result.current.status).toBe('ready'));
   expect(requests).toEqual(expect.arrayContaining([ 'all/core.json', 'all/people.json', 'all/events.json', 'all/chapters.json' ]));
   expect(requests).not.toContain('all/prophecies.json');
   await waitFor(() => expect(requests).toContain('all/research/index.json'));
});
it('reports an out-of-date manifest', async () => {
   mockTimelineFetch({ override: { 'manifest.json': { format: 'other' } } });
   const { result } = renderHook(() => useTimeline([ 'core.json' ]));
   await waitFor(() => expect(result.current).toMatchObject({ status: 'error', outOfDate: true }));
});
// urlState.test.ts
it('round-trips a window', () => { expect(parseWindow('-1010..-425')).toEqual([ -1010, -425 ]); expect(formatWindow([ -1010, -425 ])).toBe('-1010..-425'); expect(parseWindow('5..1')).toBeNull(); });
```

- [ ] **Step 2: Run** `npm run test -- src/timeline/data src/timeline/urlState.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** store, hooks and URL state. `useTimelineSet` reads `useRoute().params.set`. `setViewParams` builds the new URL from `window.location` and calls `navigate(href, { replace: true })`.
- [ ] **Step 4: Run** the tests. Expected: PASS.

### Task 0.8: Formatting: text, dates, verses, colours, entries

**Files:**
- Create: `src/timeline/format/text.ts`, `dates.ts`, `verses.ts`, `colors.ts`, `entries.ts`
- Test: `src/timeline/format/format.test.ts`

**Interfaces:**
- Consumes: `bookName` (i18n), `bookSlug`, `verseHref`, `chapterHref`, `timelineHref`, `researchHref` (routing), `jwFinderHref`, `jwFinderChapterHref` (`routing/externalLinks.ts`), `canonSection` (`pages/insights/canon.ts`, imported read-only).
- Produces:

```ts
// text.ts
export function txt(text: LangText | null | undefined, locale: Locale): string;   // '' for null
// dates.ts
export function isSpan(when: When | AltDate): when is Span;
export function whenBounds(when: When | null): { lo: number | null; hi: number | null };   // instant lo/hi; span from.lo … to.hi
export function whenMid(when: When | null): number | null;                                  // (lo+hi)/2 when both known, else the known one
export function formatYear(year: number, locale: Locale): string;   // −606 → '607 B.C.E.' / '607 a.E.V.'; 33 → '33 C.E.' / '33 E.V.'
export function formatRange(lo: number | null, hi: number | null, locale: Locale): string;
export function formatWhen(when: When | null, locale: Locale): string;  // q: circa → 'c. …', before, after, between → range
export function edgeKnown(instant: Instant | null): boolean;           // q is 'exact' or 'circa' and lo !== null
// verses.ts
export function verseRangeLabel(range: VerseRange, locale: Locale): string;   // 'Jeremiah 25:11-12', 'Psalms 90', 'Joshua 1–24'
export function verseRangeHref(range: VerseRange, params: RouteParams): string; // verse 000 → chapterHref, else verseHref of the start
export function verseRangeJwHref(range: VerseRange, lang: string | undefined): string | null;
// colors.ts
export function paletteVar(key: PaletteKey | 'neutral' | null): string;      // 'var(--tl-c3)'; neutral / null → 'var(--ink-2)'
/** Section colour, shaded per book: shade = (book − section.first) % 3 → 0: base, 1: mix 70 % with --ink, 2: mix 70 % with --bg. */
export function chapterColor(book: number): string;
export const ROLE_GROUPS: ReadonlyArray<{ roles: PersonRole[] | []; key: PaletteKey | 'neutral'; label: MessageKey }>;
// entries.ts
export function entryName(entry: EntryRef, store: TimelineStore, locale: Locale): string;   // chapter → '<book name> <n>'
export function chapterName(chapterId: string, store: TimelineStore, locale: Locale): string;
export function entryKindKey(kind: EntryKind | 'article'): MessageKey;                       // 'timeline.kind.person', …
/** Where an entry opens in the timeline; contract §5 pins and this plan's view params. */
export function entryHref(id: string, kind: EntryKind, params: RouteParams): string;
/** refersTo state of a chapter, Review Focus 1. */
export function refersState(chapter: Chapter | Section, set: SetId, unverifiedLinks: number): 'notResearched' | 'selfAnchored' | 'notVerified' | 'items';
```

  `entryHref` maps: `chapter` → `/timeline?pin=<id>`; `event`, `group` → `/timeline?sel=<id>`; `person` → `/timeline/regions?sel=<id>`; `prophecy`, `fulfilment` → `/timeline/prophecies?sel=<prophecy id>` (a fulfilment id resolves to its prophecy through the store when one is given; otherwise `sel=<id>` and the Prophecies view resolves it); `place`, `territory`, `region` → `/timeline/map?pick=<kind>:<id>`; `journey` → `/timeline/map?journey=<id>`; `lineage` → `/timeline/genealogy?line=<id>`. Every href keeps `params`.

- [ ] **Step 1: Write the failing tests:**

```ts
it('formats years and ranges', () => {
   expect(formatYear(-606, 'en')).toBe('607 B.C.E.');
   expect(formatYear(0, 'en')).toBe('1 B.C.E.');
   expect(formatYear(33, 'it')).toBe('33 E.V.');
   expect(formatRange(-1512, -1472, 'en')).toBe('1513–1473 B.C.E.');
   expect(formatRange(-1, 33, 'it')).toBe('2 a.E.V.–33 E.V.');
   expect(formatRange(null, 33, 'en')).toBe('?–33 C.E.');
});
it('formats qualifiers', () => {
   expect(formatWhen({ lo: -580, hi: -580, q: 'circa', p: 'year' }, 'en')).toBe('c. 581 B.C.E.');
   expect(formatWhen({ lo: null, hi: -606, q: 'before', p: 'year' }, 'it')).toBe('prima del 607 a.E.V.');
   expect(formatWhen(null, 'en')).toBe('?');
});
it('labels and links verse ranges', () => {
   expect(verseRangeLabel([ 24025011, 24025012 ], 'en')).toBe('Jeremiah 25:11-12');
   expect(verseRangeLabel([ 19090000, 19090000 ], 'en')).toBe('Psalms 90');
   expect(verseRangeLabel([ 6001000, 6024000 ], 'en')).toBe('Joshua 1–24');
   expect(verseRangeHref([ 19090000, 19090000 ], {})).toBe('/read/psalms/90');
   expect(verseRangeHref([ 24025011, 24025012 ], { set: 'checked' })).toBe('/verse/jeremiah/25/11?set=checked');
});
it('maps palette keys and chapter shades', () => {
   expect(paletteVar('c3')).toBe('var(--tl-c3)');
   expect(paletteVar('neutral')).toBe('var(--ink-2)');
   expect(chapterColor(1)).toBe('var(--canon-law)');
   expect(chapterColor(2)).toBe('color-mix(in oklab, var(--canon-law) 70%, var(--ink))');
});
it('describes refersTo [] with unverified links as not verified', () => {
   expect(refersState({ ...chapterStub, refersTo: [] }, 'all', 0)).toBe('selfAnchored');
   expect(refersState({ ...chapterStub, refersTo: [] }, 'checked', 1)).toBe('notVerified');
   expect(refersState({ ...chapterStub, refersTo: null }, 'checked', 0)).toBe('notResearched');
});
it('links entries to the view that shows them', () => {
   expect(entryHref('jeremiah-25', 'chapter', {})).toBe('/timeline?pin=jeremiah-25');
   expect(entryHref('jerusalem', 'place', { set: 'checked' })).toBe('/timeline/map?pick=place%3Ajerusalem&set=checked');
});
```

- [ ] **Step 2: Run** `npm run test -- src/timeline/format`. Expected: FAIL.
- [ ] **Step 3: Implement.** Year words come from the `timeline.year.*` keys (`t()` outside React reads the current locale). Book names come from `bookName(book, locale)`. Verse numbers are not padded.
- [ ] **Step 4: Run** the tests. Expected: PASS.

### Task 0.9: Time scale, windows, period segments and packing

**Files:**
- Create: `src/timeline/scale/timeScale.ts`, `windows.ts`, `periods.ts`, `packing.ts`
- Test: `src/timeline/scale/scale.test.ts`

**Interfaces:**
- Produces:

```ts
// timeScale.ts
export interface ZoneWidths { gap: number; modern: number; future: number }   // viewBox px; 0 = closed
export interface EraSpan { lo: number; hi: number }
export interface TimeScaleOptions {
   axis: Axis;                       // core.axis
   x0: number; width: number;        // first x and total width of all zones
   widths: ZoneWidths;
   window: [ number, number ] | null; // null = whole main zone, era-weighted
   eras: readonly EraSpan[];         // for the era-weighted main zone
   futureSlots?: number;             // default 7
   extended?: boolean;               // Regions: one linear axis over the window, which may pass 100; widths ignored
}
export interface Tick { x: number; year: number; label: string; zone: ZoneId }
export interface TimeScale {
   readonly mainStart: number; readonly mainEnd: number; readonly gapEnd: number; readonly modernEnd: number; readonly end: number;
   x(year: number): number | null;        // null when its zone is closed
   future(order: number | null): number;  // x of a future slot; null order → after the last slot
   invert(x: number): number | null;      // year under x (main, modern); null in gap and future
   inMain(x: number): boolean;
   visible(lo: number | null, hi: number | null): boolean;   // overlaps the drawn range
   zoneOpen(zone: ZoneId): boolean;
   ticks(minPx: number, locale: Locale): Tick[];
}
export function createTimeScale(options: TimeScaleOptions): TimeScale;
export const MAIN_BOUNDS: readonly [ number, number ] = [ -4025, 100 ];
// windows.ts
export const MIN_WINDOW = 20;                       // years
export const WINDOW_BOUNDS: readonly [ number, number ] = [ -4025, 104 ];
export function clampWindow(lo: number, hi: number, bounds?: readonly [ number, number ]): [ number, number ] | null; // null = covers everything
export function zoomWindow(window: [ number, number ] | null, factor: number, centre?: number, bounds?: readonly [ number, number ]): [ number, number ] | null; // factor > 1 zooms in
export function panWindow(window: [ number, number ], fraction: number, bounds?: readonly [ number, number ]): [ number, number ];
export function windowLabel(window: [ number, number ] | null, locale: Locale): string;   // null → t('timeline.period.all')
// periods.ts
export interface PeriodSegment { lo: number; hi: number; label: string; title: string; gap: boolean }
export function buildPeriodSegments(eras: TimelineEvent[], locale: Locale, bounds?: readonly [ number, number ]): PeriodSegment[];
export function layoutSegments(segments: readonly PeriodSegment[], boxWidth: number, minPx?: number): { fits: boolean; track: number; spans: Array<{ a: number; b: number }> };
export function segmentWindow(segment: PeriodSegment): [ number, number ] | null;   // snap with padding
// packing.ts
export function textWidth(text: string, px?: number): number;              // length × px × 0.54 (px default 11)
export function createRowPacker(): { place(x1: number, x2: number, maxRows: number, pad?: number): number };  // −1 when full
export function createLabelBoxes(): { fits(x: number, y: number, w: number, h: number, pad?: number): boolean; free(x: number, y: number, w: number, h: number, pad?: number): boolean };
export function beeswarm(xs: readonly number[], cell: number, maxRows: number): Array<{ x: number; row: number }>;
```

  Values pinned by the prototype:
  - Main zone width = `width − widths.gap − widths.modern − widths.future`. Zones follow in the order main, gap, modern, future. A year in the gap zone (100 < y < 1870) maps to the middle of the notch. A year after 2050 maps to `modernEnd`.
  - **Era-weighted main zone** (when `window` is null, Decision 5): the main range is cut at every era start and end. The pieces between eras and before the first era are pieces too. Each piece gets a width ∝ `√(hi − lo)`, and inside a piece the scale is linear. With a window, the main zone is linear over the window.
  - `future(order)`: `modernEnd + futureWidth × (k + 0.7) / (slots + 1.4)`, with `k = order − 1`, or `k = slots` when `order` is null (Spiral's formula, reused everywhere).
  - Ticks: main every 100/200/500/1000 years (the smallest step whose spacing ≥ `minPx`), modern every 10/20/50 years, none in gap and future.
  - `segmentWindow`: padding `max(gap ? 4 : 12, (hi − lo) × 0.06)`, then `clampWindow`.
  - `buildPeriodSegments`: one segment per era (label = `short`, else `title`), plus a `gap` segment where two eras are more than 60 years apart (label `'<lo>–<hi>'`, title key `timeline.period.between`). The first segment starts at `bounds[0]` and the last one ends at `bounds[1]`.
  - `layoutSegments`: every segment is at least `minPx` = 86 wide, with weight `max(3 + span^0.3, 7.4, label.length × 0.75)`. When the segments fit, the spare width is shared by weight. Otherwise the track is wider than the box, and each segment is `86 + 34 × (w − wMin) / (wMax − wMin)` wide.

- [ ] **Step 1: Write the failing tests:**

```ts
const zones = { axis: fixtureAxis, x0: 24, width: 1092, widths: { gap: 52, modern: 160, future: 140 }, eras: [] };
it('places the zones like the prototype', () => {
   const s = createTimeScale({ ...zones, window: [ -4025, 100 ] });
   expect(s.mainEnd).toBe(764); expect(s.gapEnd).toBe(816); expect(s.modernEnd).toBe(976); expect(s.end).toBe(1116);
   expect(s.x(100)).toBe(764); expect(s.x(455)).toBe(790);
   expect(s.x(1914)).toBeCloseTo(855.1, 1);
   expect(s.future(1)).toBeCloseTo(987.7, 1);
   expect(s.future(null)).toBeGreaterThan(s.future(7));
});
it('returns null for a closed zone', () => {
   const s = createTimeScale({ ...zones, widths: { gap: 0, modern: 0, future: 140 }, window: null });
   expect(s.x(1914)).toBeNull(); expect(s.zoneOpen('modern')).toBe(false); expect(s.mainEnd).toBe(976);
});
it('weights the main zone by era when not zoomed', () => {
   const s = createTimeScale({ ...zones, window: null, eras: [ { lo: -4025, hi: -2370 }, { lo: -2370, hi: 100 } ] });
   expect(s.x(-2370)).toBeCloseTo(357.1, 0);
});
it('is linear inside a window', () => {
   const s = createTimeScale({ ...zones, window: [ -1010, -425 ] });
   expect(s.x(-1010)).toBe(24); expect(s.x(-425)).toBe(764); expect(s.inMain(s.x(-1200)!)).toBe(false);
});
it('clamps, zooms and pans windows', () => {
   expect(clampWindow(-5000, 200)).toBeNull();
   expect(clampWindow(-100, -95)).toEqual([ -110, -90 ]);        // widened to MIN_WINDOW around the centre
   expect(zoomWindow(null, 2, -2000)).toEqual([ -3031, -969 ]);   // span 4129 → 2064.5 around −2000, rounded
   expect(panWindow([ -1000, -500 ], 0.3)).toEqual([ -850, -350 ]);
});
it('builds period segments with gaps', () => {
   const segs = buildPeriodSegments(fixtureEras, 'en');
   expect(segs.map((s) => s.gap)).toContain(true);
   expect(segs[0].lo).toBe(-4025); expect(segs.at(-1)!.hi).toBe(100);
});
it('gives every segment at least 86 px', () => {
   const { spans, track } = layoutSegments(manySegments, 400);
   for (const { a, b } of spans) expect((b - a) * track).toBeGreaterThanOrEqual(85.9);
});
it('packs rows and avoids label overlap', () => {
   const rows = createRowPacker();
   expect(rows.place(0, 50, 2)).toBe(0); expect(rows.place(10, 60, 2)).toBe(1); expect(rows.place(20, 30, 2)).toBe(-1);
   const boxes = createLabelBoxes();
   expect(boxes.fits(0, 0, 10, 10)).toBe(true); expect(boxes.fits(5, 5, 10, 10)).toBe(false);
});
```

  `fixtureAxis` and `fixtureEras` are imported from the fixture. `manySegments` is twelve segments built in the test.
- [ ] **Step 2: Run** `npm run test -- src/timeline/scale`. Expected: FAIL.
- [ ] **Step 3: Implement.** `zoomWindow` rounds both ends to whole years. When the window is null, it zooms around `centre` (default: the middle of `bounds`).
- [ ] **Step 4: Run** the tests. Expected: PASS.

### Task 0.10: Shared chart controls

The canvas note "ELEMENTI CHE SI RIPETONO" lists eleven elements. Checked against the files, they map to these components: 1 period strip → `PeriodStrip`; 2 collapsible zones → `ZoneHandles` + `useZoneWidths`; 3 year line → `useYearLine` + `YearFlag`; 4 zoom bar → `ZoomBar`; 5 collapsible section → `Disclosure`; 6 verses-and-research panel → `SelectionPanel`, `PassagesPanel`, `ResearchCards` (Task 0.11); 7 hover card → `HoverCard` + `useHoverCard`; 8 life bar with uncertain dates → `LifeBar`; 9 dot legend and three colour scales → `DotLegend`, `landLegend`, `roleLegend`, `sectionLegend`; 10 draggable, zoomable canvas → `usePanZoom`; 11 side menu of the views → `TimelineSubnav` + `TimelineViewSwitcher` (Task 0.11). Added for the brief: `useTimeChartWheel`, `useDragPan`, `VirtualList`, `ChartTable`.

**Files:**
- Create: `src/timeline/ui/PeriodStrip.tsx`, `ZoomBar.tsx`, `ZoneHandles.tsx`, `yearLine.ts`, `YearFlag.tsx`, `HoverCard.tsx`, `LifeBar.tsx`, `DotLegend.tsx`, `Disclosure.tsx`, `ChartTable.tsx`, `VirtualList.tsx`, `wheel.ts`, `panZoom.ts`, `timeline.css`
- Test: `src/timeline/ui/controls.test.tsx`, `src/timeline/ui/interaction.test.ts`

**Interfaces:**
- Consumes: Task 0.9.
- Produces:

```ts
export interface PeriodStripProps {
   segments: readonly PeriodSegment[]; window: [ number, number ] | null;
   onWindow(window: [ number, number ] | null): void;
   yearMark?: number | null;               // the "now" line of the year line
   label?: string;                          // default t('timeline.period.label')
}
export function PeriodStrip(props: PeriodStripProps): React.ReactElement;
export interface ZoomBarProps { label: string; onZoomIn(): void; onZoomOut(): void; onBack?(): void; onForward?(): void; onAll?(): void; allPressed?: boolean; hint?: string }
export function ZoomBar(props: ZoomBarProps): React.ReactElement;
export interface ZoneHandleSpec { zone: 'gap' | 'modern' | 'future'; x: number; width: number; min: number; max: number; def: number; snap: number }
export function ZoneHandles(props: { handles: readonly ZoneHandleSpec[]; viewWidth: number; top: number; bottom: number; height: number; onChange(zone: ZoneHandleSpec['zone'], width: number): void }): React.ReactElement;
export function useZoneWidths(defaults: ZoneWidths, limits: { total: number; mainMin: number }): { widths: ZoneWidths; set(zone: keyof ZoneWidths, width: number): void; toggle(zone: keyof ZoneWidths): void; onlyBible(): void; showAll(): void };
export function useYearLine(options: { enabled: boolean; yearAt(x: number): number | null }): { year: number | null; pinned: boolean; onMove(x: number): void; onLeave(): void; onClick(x: number): void; release(): void };
export function snapYear(year: number, yearsPerPx: number): number;   // step 5 when ≥ 4 y/px, 2 when ≥ 1.5, else 1
export function YearFlag(props: { x: number; year: number; pinned: boolean; viewWidth: number; height: number }): React.ReactElement; // SVG group
export function useHoverCard<T>(): { card: { item: T; x: number; y: number } | null; enter(item: T, x: number, y: number): void; leave(): void; click(): void };
export function HoverCard(props: { x: number; y: number; viewWidth: number; viewHeight: number; children: React.ReactNode }): React.ReactElement; // role="tooltip"
export function LifeBar(props: { x1: number; x2: number; y: number; height: number; color: string; opacity?: number; bornKnown: boolean; diedKnown: boolean; fade?: number; hollow?: boolean }): React.ReactElement; // SVG group
export function DotLegend(props: { title: string; items: ReadonlyArray<{ label: string; color: string; shape?: 'dot' | 'diamond' | 'square' | 'bar' }> }): React.ReactElement;
export function landLegend(core: TimelineCore, locale: Locale): Array<{ label: string; color: string; shape: 'diamond' }>;  // top-level regions + 'other lands'
export function roleLegend(t: TranslateFn): Array<{ label: string; color: string; shape: 'bar' }>;
export function sectionLegend(t: TranslateFn): Array<{ label: string; color: string; shape: 'square' }>;
export function Disclosure(props: { label: string; summary?: React.ReactNode; defaultOpen?: boolean; children: React.ReactNode; id?: string }): React.ReactElement;
export function ChartTable(props: { caption: string; columns: ReadonlyArray<{ key: string; label: string }>; rows: ReadonlyArray<Record<string, string>> }): React.ReactElement;
export function useVirtualRows(options: { count: number; rowHeight: number; viewport: number; scrollTop: number; overscan?: number }): { start: number; end: number; padTop: number; padBottom: number };
export function VirtualList<T>(props: { items: readonly T[]; rowHeight: number; maxHeight: number; renderRow(item: T, index: number): React.ReactNode; label: string }): React.ReactElement;
/** Time charts: plain wheel untouched; Ctrl/⌘ + wheel → onZoom(factor, xFraction). Non-passive listener. */
export function useTimeChartWheel(ref: React.RefObject<HTMLElement | null>, onZoom: (factor: number, xFraction: number) => void): void;
/** Time charts: drag the chart to pan when zoomed; dragged() is true for 250 ms after a drag. */
export function useDragPan(ref: React.RefObject<HTMLElement | null>, options: { enabled: boolean; onPan(dxFraction: number): void }): { dragged(): boolean };
export interface PanZoomView { x: number; y: number; k: number }
/** 2D canvases: plain wheel zooms at the pointer (×1.25 / ×0.8); drag pans (3 px threshold); keyboard: arrows pan 40 px, + / − zoom. */
export function usePanZoom(options: { min: number; max: number; initial: PanZoomView; clamp?(view: PanZoomView): PanZoomView }): {
   view: PanZoomView; setView(view: PanZoomView): void; zoomBy(factor: number, at?: [ number, number ]): void;
   bind: React.RefCallback<HTMLElement>; dragged(): boolean };
```

  Prototype measures and behaviour:
  - **PeriodStrip**: a row with the eyebrow label (min-width 76 px), a `‹` button, the strip, a `›` button and a "All" chip (`aria-pressed` = window is null). The strip is 42 px high, radius 8, `--bg-sunken` with a `--line` border. Segments are buttons with the label (11 px, weight 650) and the start year (10 px, `--ink-3`). A segment's ink is `--ink` inside the window and `--ink-2` outside. The window has a 1.5 px `--accent` border, radius 7, a `color-mix(in oklab, var(--accent) 17%, transparent)` fill, `min-width` 14 px and two 10 px edge grips (a 3×16 px bar). The year mark is a 1.5 px `--ink` line at 75 % opacity. The track scrolls with `‹` / `›` by `max(86, 2 × track / n)` px when the segments do not fit, and the window scrolls into view when it moves. Drag rules: a 3 px threshold; dragging the window body pans and keeps the span; dragging an edge resizes, keeping at least `MIN_WINDOW`; a click on the window without a drag snaps to the segment under the pointer; a click on a segment snaps to `segmentWindow`. Keyboard: the window body is a `button` (arrows pan by 10 % of the span, Home / End go to the start / end); each edge is `role="slider"` with `aria-valuemin/max/now` in years and `aria-valuetext` = `formatYear` (arrows ±5 % of the span, at least 1 year; PageUp/PageDown × 10). The strip group has `aria-label` = `timeline.period.aria`. A wheel over the strip is not cancelled.
  - **ZoomBar**: buttons −, ‹, a label (min-width 150 px, tabular numerals, 13 px, weight 600), ›, +, then "All", each 30×30 px with the `aria-label` keys of Appendix A; an optional caption hint. Main, Regions and the canonical band use all buttons. The Prophecies fan uses −, + and "All". Genealogy uses −, the % label, +, plus its own buttons. The Map uses − and + only.
  - **ZoneHandles**: each handle is 14 px wide and centred on the zone's left edge, with a 5 px wide grip (height clamped 12–30 px), `--line-strong` when open and `--accent` when closed. It has `role="separator"`, `aria-orientation="vertical"`, `aria-valuenow` = width, `aria-valuemin` 0, `aria-valuemax` = max, `tabIndex=0`, and the label `timeline.zone.handleOpen` / `handleClosed`. Dragging left widens the zone. Below `snap` it closes (width 0). A double-click or Enter toggles between closed and `def`. ←/→ change the width by 8.
  - **useZoneWidths**: closing `modern` also closes `gap`. The main zone never gets narrower than `mainMin`, so widths are capped. `onlyBible()` closes modern and future; `showAll()` reopens all three at their last open widths.
  - **useYearLine**: when not pinned, it follows `onMove`; a click pins at the year under the pointer; a click while pinned releases. Clicks on marks (elements inside `.tl-hit`) are ignored by the caller.
  - **YearFlag**: a 1.2 px dashed (`4 3`) `--accent` line, solid 1.8 px when pinned. The flag is an 18 px high `--accent` box with the year (12 px bold, `--on-accent`) and a pin glyph when pinned. A caption beside it reads `timeline.yearLine.follow` / `pinned`, placed right of the flag if it fits, else left.
  - **HoverCard**: class `tl-pop` (surface-raised, radius 10, `--shadow-2`, 12 px padding, max-width 320 px). It is placed below the anchor, flipped to the left of the anchor when `x > 0.72 × viewWidth`. `useHoverCard.click()` closes the card.
  - **LifeBar**: a bar of `height`. A known edge has a tick 1.2 px wide and 2 × height tall. An unknown edge fades over `fade` px (default 20) in three 4 px steps at opacity .45 / .25 / .1 of `opacity` before the bar. `hollow` draws a 1.5 px outline.
  - **Disclosure**: a ghost button with a 14 px chevron rotated 90° when open (160 ms), `aria-expanded`, `aria-controls`; closed by default.
  - **ChartTable**: a `Disclosure` labelled `timeline.table.show`, holding a `<table>` with `<caption>`; above 200 rows the body is virtualised (row height 32 px, max height 480 px).

- [ ] **Step 1: Write the failing tests:**

```tsx
// controls.test.tsx
it('snaps the window to a clicked period and resets with All', async () => {
   const onWindow = vi.fn();
   render(<PeriodStrip segments={segs} window={null} onWindow={onWindow} />);
   await user.click(screen.getByRole('button', { name: /Divided kingdom/ }));
   expect(onWindow).toHaveBeenLastCalledWith(segmentWindow(segs[2]));
   await user.click(screen.getByRole('button', { name: 'All' }));
   expect(onWindow).toHaveBeenLastCalledWith(null);
});
it('moves the window edges with the keyboard', async () => {
   const onWindow = vi.fn();
   render(<PeriodStrip segments={segs} window={[ -1000, -500 ]} onWindow={onWindow} />);
   const start = screen.getByRole('slider', { name: 'Start of the window' });
   expect(start).toHaveAttribute('aria-valuenow', '-1000');
   start.focus(); await user.keyboard('{ArrowRight}');
   expect(onWindow).toHaveBeenLastCalledWith([ -975, -500 ]);
});
it('closes a zone below its snap width and reopens it with Enter', async () => {
   const onChange = vi.fn();
   render(<svg><ZoneHandles handles={[ { zone: 'modern', x: 764, width: 160, min: 44, max: 340, def: 160, snap: 26 } ]} viewWidth={1128} top={246} bottom={414} height={480} onChange={onChange} /></svg>);
   const handle = screen.getByRole('separator');
   handle.focus(); await user.keyboard('{Enter}');
   expect(onChange).toHaveBeenLastCalledWith('modern', 0);
});
it('keeps secondary lists closed by default', () => {
   render(<Disclosure label="Who speaks of it">list</Disclosure>);
   expect(screen.getByRole('button', { name: 'Who speaks of it' })).toHaveAttribute('aria-expanded', 'false');
   expect(screen.queryByText('list')).toBeNull();
});
it('closes the hover card on click', () => {
   const { result } = renderHook(() => useHoverCard<string>());
   act(() => result.current.enter('a', 1, 2)); expect(result.current.card).not.toBeNull();
   act(() => result.current.click()); expect(result.current.card).toBeNull();
});
// interaction.test.ts
it('plain wheel is not cancelled', () => {
   const el = document.createElement('div'); const onZoom = vi.fn();
   renderHook(() => useTimeChartWheel({ current: el }, onZoom));
   const plain = new WheelEvent('wheel', { deltaY: 100, cancelable: true });
   el.dispatchEvent(plain);
   expect(plain.defaultPrevented).toBe(false); expect(onZoom).not.toHaveBeenCalled();
   const ctrl = new WheelEvent('wheel', { deltaY: -100, ctrlKey: true, cancelable: true });
   el.dispatchEvent(ctrl);
   expect(ctrl.defaultPrevented).toBe(true); expect(onZoom).toHaveBeenCalledWith(1.5, expect.any(Number));
});
it('zooms a canvas on plain wheel at the pointer', () => { /* usePanZoom: wheel deltaY<0 → k × 1.25, point under pointer unchanged */ });
it('snaps the year line by scale', () => { expect(snapYear(-603.4, 5)).toBe(-605); expect(snapYear(-603.4, 2)).toBe(-604); expect(snapYear(-603.4, 0.5)).toBe(-603); });
it('windows virtual rows', () => {
   expect(useVirtualRowsPure({ count: 3000, rowHeight: 40, viewport: 400, scrollTop: 4000, overscan: 8 })).toEqual({ start: 92, end: 118, padTop: 3680, padBottom: 115280 });
});
```

  Export the pure core of `useVirtualRows` as `virtualRows()` for the last test (written as `useVirtualRowsPure` above). The `usePanZoom` test asserts that, after a wheel with `deltaY: -100` at `[200, 100]` on a 400×200 element, `view.k` is `1.25 × initial.k` and the content point under `[200, 100]` is unchanged.
- [ ] **Step 2: Run** `npm run test -- src/timeline/ui`. Expected: FAIL.
- [ ] **Step 3: Implement** the components and hooks, and the CSS in `timeline.css` (class prefix `tl-`). Chart text is SVG `<text>` with `paint-order: stroke; stroke: var(--bg-sunken); stroke-width: 3px` for the halo (the prototype's HTML label overlay was a tool limitation and is not needed in React).
- [ ] **Step 4: Run** the tests. Expected: PASS.

### Task 0.11: Layout, set switch, entry card and the verses-and-research panel

**Files:**
- Create: `src/timeline/ui/TimelineLayout.tsx`, `TimelineGate.tsx`, `TimelineSubnav.tsx`, `TimelineViewSwitcher.tsx`, `SetSwitch.tsx`, `TimelineEmpty.tsx`, `ReviewMark.tsx`, `UnverifiedLinksNote.tsx`, `SourceList.tsx`, `EntryCard.tsx`, `PassagesPanel.tsx`, `ResearchCards.tsx`, `SelectionPanel.tsx`
- Modify: the eight stubs of Task 0.4 (switch them to `TimelineLayout` and `TimelineGate`)
- Test: `src/timeline/ui/entry.test.tsx`, `src/timeline/ui/layout.test.tsx`

**Interfaces:**
- Consumes: Tasks 0.6–0.10.
- Produces:

```ts
export function TimelineLayout(props: { view: TimelineViewId | 'research'; title: string; description: string; actions?: React.ReactNode; showSetSwitch?: boolean; children: React.ReactNode }): React.ReactElement;
export function TimelineGate(props: { state: TimelineState; isEmpty?(store: TimelineStore): boolean; children(store: TimelineStore): React.ReactNode }): React.ReactElement;
export function TimelineSubnav(props: { params: RouteParams; active: TimelineViewId | null }): React.ReactElement;   // used by App.tsx
export function TimelineViewSwitcher(props: { params: RouteParams; active: TimelineViewId | 'research' }): React.ReactElement; // shown below 900 px only
export function SetSwitch(props: { set: SetId; manifest: TimelineManifest }): React.ReactElement;
export function TimelineEmpty(): React.ReactElement;
export function ReviewMark(props: { review: Review }): React.ReactElement | null;
export function UnverifiedLinksNote(props: { count: number }): React.ReactElement | null;
export function SourceList(props: { sources: readonly Source[]; params: RouteParams }): React.ReactElement;
export function EntryCard(props: { entry: EntryRef; store: TimelineStore; params: RouteParams; onClose?(): void; headingLevel?: 2 | 3; children?: React.ReactNode }): React.ReactElement;
export function PassagesPanel(props: { store: TimelineStore; id: string; isPerson: boolean; params: RouteParams; onShowInChart?(chapterId: string): void; cap?: number }): React.ReactElement;
export function ResearchCards(props: { store: TimelineStore; id: string; params: RouteParams }): React.ReactElement;
export function SelectionPanel(props: { store: TimelineStore; entry: EntryRef; params: RouteParams; onClose(): void; onShowInChart?(chapterId: string): void }): React.ReactElement;
```

  Behaviour:
  - **TimelineLayout**: `PageHeader` (eyebrow `timeline.eyebrow`, or `research.eyebrow` on Research; the `title`; the `description`) with `actions`; under it `SetSwitch` (unless `showSetSwitch` is false) and the `TimelineViewSwitcher`; then `children` in a column with a gap of 18 px. Main padding follows the shell's `main-surface`.
  - **TimelineGate**: `loading` → `LoadingShimmer rows={6}`; `error` with `outOfDate` → `ErrorState` with title `timeline.error.outOfDate` and the reload button; other errors → `ErrorState` with title `timeline.error.title`; `ready` and `isEmpty(store)` true while the set is `checked` → `TimelineEmpty`; otherwise `children(store)`.
  - **SetSwitch**: a `role="group"` labelled `timeline.set.label`, with two buttons `aria-pressed`: `timeline.set.all` and `timeline.set.checked`, each followed by `timeline.set.count` with `setEntryTotal(manifest.sets[set].counts)`. Below them is the line `timeline.set.help` (caption). A click calls `navigate(href with set changed, { replace: false })` and keeps every other parameter.
  - **TimelineEmpty**: `EmptyState` with `timeline.set.emptyTitle`, `timeline.set.emptyBody` and a button `timeline.set.showAll` that switches to `all`.
  - **ReviewMark**: `null` for `checked`. For `pending`, a `span.tl-review-mark` (12 px, `--ink-3`, a dashed 1 px `--line-strong` border, radius 999, 0 6 px padding) with a 10 px `CircleDashed` icon (`aria-hidden`), the text `timeline.review.pending` and `title` = `timeline.review.pendingTitle`.
  - **UnverifiedLinksNote**: `null` for 0, else a caption `timeline.unverifiedLinks` with `count`.
  - **SourceList**: `<ul>` of sources. `cite` is mono text. When `url` is present, the cite is an external link (`target="_blank" rel="noreferrer"`, host shown in brackets). When `verses` is present, a `VerseLink`-style link goes to `verseRangeHref(verses[0])`. An empty list shows `timeline.entry.noSources`.
  - **EntryCard**: eyebrow = the kind; `h2`/`h3` name with a 4 px `--select` bar and the `ReviewMark`; `formatWhen` line; a badge `timeline.entry.confidence` unless `high`; a kind-specific `dl` (person: life, roles, home region; event: when, regions, places; chapter: written, how dated, writers or `writersLabel`, place; place: region, today; group: kind, when; prophecy: refs, number of fulfilments; fulfilment: kind, when, event; territory/journey: when, group/travellers); `alt` dates as badges `timeline.entry.altDating`; `SourceList`; `UnverifiedLinksNote`; `timeline.entry.reviewedBy` when `reviewedBy` is set; `children`; a close button when `onClose` is given.
  - **PassagesPanel**: loads `usePassages`. Title `timeline.passages.title` (`titlePerson` when `isPerson`) with the count. A `seg` group (`aria-label` `timeline.passages.kindGroup`) of mode buttons with counts, in contract order (all, narrates, speaks, recalls, foretells, wrote); a mode with 0 passages is hidden. Rows (`vrow`, columns 158 px / 1fr / auto): the reference label, a badge of the mode, the passage `label`, then the links "In the chart" (only when `passage.chapter` is set and `onShowInChart` is given), "BibliaMap" (`verseRangeHref`) and "JW Library" (`verseRangeJwHref`, external). It shows `cap` rows (default 10), then a toggle `timeline.passages.more` / `less`. With no passages it shows `timeline.passages.none`.
  - **ResearchCards**: reads `useResearchIndex`. The ids come from `byEntry[id]`. With 0 articles: a dashed box `timeline.research.none`. With 1: a card with title, summary, meta (updated date, `ReviewMark`) and a primary link `timeline.research.read`. With more: card links and the caption `timeline.research.openFull`. While the index is not loaded, it shows a one-line `Skeleton`.
  - **SelectionPanel**: a `section.panel` (padding 20×22, gap 20×28) with `EntryCard` + `PassagesPanel` (flex 3 1 520 px) and `ResearchCards` (flex 2 1 340 px). It is used for "verses and research" below charts.

- [ ] **Step 1: Write the failing tests:**

```tsx
it('marks pending entries only', () => {
   const { rerender } = render(<ReviewMark review="pending" />);
   expect(screen.getByText('to be verified')).toHaveAttribute('title', 'Researched, not yet verified by the owner');
   rerender(<ReviewMark review="checked" />);
   expect(screen.queryByText('to be verified')).toBeNull();
});
it('shows unverified links in the checked set', async () => {
   mockTimelineFetch();
   const store = await readyStore('checked', [ 'core.json', 'people.json' ]);
   render(<EntryCard entry={store.get('jeremiah')!} store={store} params={{ set: 'checked' }} />);
   expect(screen.getByText('2 links not yet verified')).toBeInTheDocument();
   expect(screen.queryByText('to be verified')).toBeNull();
});
it('links sources by url and by verse', async () => {
   const store = await readyStore('all', [ 'core.json', 'chapters.json' ]);
   render(<EntryCard entry={store.get('jeremiah-25')!} store={store} params={{}} />);
   expect(screen.getByRole('link', { name: /wol\.jw\.org/ })).toHaveAttribute('target', '_blank');
   expect(screen.getByRole('link', { name: 'Jeremiah 25:1' })).toHaveAttribute('href', '/verse/jeremiah/25/1');
});
it('filters passages by mode and links them', async () => {
   const store = await readyStore('all', [ 'core.json', 'events.json' ]);
   const onShow = vi.fn();
   render(<PassagesPanel store={store} id="fall-of-jerusalem" isPerson={false} params={{}} onShowInChart={onShow} />);
   await user.click(await screen.findByRole('button', { name: /Foretells 1/ }));
   expect(screen.getAllByRole('listitem')).toHaveLength(1);
   await user.click(screen.getByRole('button', { name: /All 2/ }));
   await user.click(screen.getByRole('button', { name: 'In the chart' }));
   expect(onShow).toHaveBeenCalledWith('jeremiah-52');
});
it('switches set and keeps the other params', async () => {
   window.history.replaceState(null, '', '/timeline/regions?sel=jeremiah&ds=nwt');
   render(<SetSwitch set="all" manifest={manifest} />);
   await user.click(screen.getByRole('button', { name: /Verified only/ }));
   expect(window.location.search).toBe('?sel=jeremiah&ds=nwt&set=checked');
});
it('TimelineGate shows the out-of-date message', () => {
   render(<TimelineGate state={{ status: 'error', error: new TimelineOutOfDateError(''), outOfDate: true }}>{() => 'x'}</TimelineGate>);
   expect(screen.getByText('Timeline data out of date, reload')).toBeInTheDocument();
});
it('shows the empty state in the checked set', async () => {
   const store = await readyStore('checked', [ 'core.json', 'prophecies.json' ]);
   render(<TimelineGate state={{ status: 'ready', store, set: 'checked', version: 1 }} isEmpty={(s) => s.prophecies().length === 0}>{() => 'x'}</TimelineGate>);
   expect(screen.getByText('Nothing verified here yet')).toBeInTheDocument();
});
```

  `readyStore(set, files)` is a helper in `__fixtures__/testing.ts`: `mockTimelineFetch()`, load the manifest, `getTimelineStore`, `load(files)`.
- [ ] **Step 2: Run** `npm run test -- src/timeline/ui`. Expected: FAIL.
- [ ] **Step 3: Implement** the components. Then switch the eight stubs to:

```tsx
<TimelineLayout view="regions" title={t('timeline.view.regions.title')} description={t('timeline.view.regions.description')}>
   <TimelineGate state={useTimeline(FIRST_FILES.regions)}>{() => <EmptyState title={t('timeline.stub.body')} />}</TimelineGate>
</TimelineLayout>
```

  (The review page stub uses `showSetSwitch={false}` and no gate. The research stub uses `view="research"`.)
- [ ] **Step 4: Run** the tests. Expected: PASS.

### Task 0.12: E2E scaffolding and Sprint 0 finish

**Files:**
- Create: `e2e/timelineFixture.ts`, `e2e/timeline-shell.spec.ts`
- Modify: `e2e/support.ts` (`ROUTES`), `e2e/sweeps.spec.ts` (serve the fixture before each test)

**Interfaces:**
- Produces: `serveTimelineFixture(page: Page): Promise<void>`. It routes `**/generated/timeline/**` to `fixtureFiles` (imported from `../src/timeline/__fixtures__/index.ts`). The query is stripped, the response is `application/json`, and an unknown path gets 404. New `ROUTES`: `timeline` (`/timeline`), `timeline checked` (`/timeline?set=checked`), `timeline regions`, `timeline map`, `timeline genealogy`, `timeline spiral`, `timeline prophecies`, `timeline prophecies checked` (`/timeline/prophecies?set=checked`, the empty state), `timeline review`, `research`, `research article` (`/research/seventy-years`).

- [ ] **Step 1: Write** `e2e/timeline-shell.spec.ts`:

```ts
test.beforeEach(async ({ page }) => serveTimelineFixture(page));
test('every timeline view opens from the navigation and keeps the set', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   await gotoReady(page, '/timeline?set=checked');
   await page.getByRole('navigation', { name: 'Pages' }).getByRole('link', { name: 'Regions and people' }).click();
   await expect(page).toHaveURL(/\/timeline\/regions\?set=checked$/);
   await expect(page.getByRole('button', { name: /Verified only/ })).toHaveAttribute('aria-pressed', 'true');
});
test('the review page is not in the navigation', async ({ page }) => {
   await gotoReady(page, '/timeline/review');
   await expect(page.getByRole('navigation', { name: 'Pages' }).getByRole('link', { name: /review/i })).toHaveCount(0);
});
```

- [ ] **Step 2: Add** `await serveTimelineFixture(page)` at the start of each test in `sweeps.spec.ts` (it does nothing for routes that load no timeline file).
- [ ] **Step 3: Finish Sprint 0.** Run in `frontend/`: `npm run typecheck && npm run test && npm run i18n:check && npm run build && npm run size`. Expected: all pass. Hand back to the PM, who runs `npm run e2e -- e2e/timeline-shell.spec.ts e2e/sweeps.spec.ts` (expected: pass, including axe on the stub pages) and commits Sprint 0.

---

# Track T1: Main — "Written → refers to"

Prototype: `Main.dc.html` (template lines 56–316, logic 319–969). Contract: §6.4, §6.5, §8 "Forward" and "Prophecy tag", §9 Main.

**Files owned:** `src/pages/timeline/main/**`, `e2e/timeline-main.spec.ts`, block `timeline.main.*`.

**URL:** `pin` (comma list, up to 4 chapter ids; the last one is the focus), `sel` (the target: an event, person or group id; `year:<lo>..<hi>` for an axis click; `future`), `win`.

**Off-screen rule:** only chapters with `scale.visible(written)`, events and people that overlap the window, and curves whose chapter or landing is visible are built. Minor people and events are fetched (`useEnsureMinor`) and drawn only when the window span is ≤ 300 years (Decision 15). People rows are capped at 8, Bible events at 6 rows and world events at 3 rows, so a frame holds at most about 1,189 chapter marks plus a few hundred bars.

**Text alternative:** the SVG `aria-label` = `timeline.main.takeaway` (focus chapter, written date, number of references, number forward). `ChartTable` columns: chapter, written, refers to, mode, landing date, for every chapter drawn in the window.

### Task 1.1: Main layout geometry (pure)

**Files:**
- Create: `src/pages/timeline/main/mainLayout.ts`, `src/pages/timeline/main/whoSpeaks.ts`
- Test: `src/pages/timeline/main/mainLayout.test.ts`

**Interfaces:**
- Consumes: `createTimeScale`, `beeswarm`, `createRowPacker`, `whenBounds`, `whenMid`, `edgeKnown`, `TimelineStore`.
- Produces:

```ts
export type MainLane = 'writing' | 'events' | 'people' | 'world' | 'prophecies';
export interface LaneOffsets { writingAxis: number; referredAxis: number; names: number; events: number | null; people: number | null; world: number | null; fulfilments: number | null; height: number }
export function laneOffsets(lanes: ReadonlySet<MainLane>, detailFulfilments: number): LaneOffsets;
export function chapterCell(xs: readonly number[], zoomed: boolean, minX: number): { cell: number; numbered: boolean; rows: Array<{ x: number; row: number }> };
export interface Curve { chapter: string; x1: number; x2: number; mode: RefersToMode | null; forward: boolean | null; width: number; dash: string; lowConfidence: boolean; hiddenZone: boolean; item: RefersTo }
export function chapterCurves(chapter: Chapter, scale: TimeScale, options: { prophecyLane: boolean; hideLow: boolean; edgeX: number }): Curve[];
export interface PeopleRow { person: Person; row: number; x1: number; x2: number; bornKnown: boolean; diedKnown: boolean }
export function packPeople(people: readonly Person[], scale: TimeScale, options: { hot: ReadonlySet<string>; maxRows: number }): PeopleRow[];
// whoSpeaks.ts
export type Target = { kind: 'event' | 'person' | 'group'; id: string } | { kind: 'years'; lo: number; hi: number } | { kind: 'future' };
export function whoSpeaks(store: TimelineStore, target: Target): { chapters: string[]; prophecies: string[] };
export function parseTarget(value: string | null): Target | null;   // 'fall-of-jerusalem', 'year:-606..-606', 'future'
export function formatTarget(target: Target | null): string | null;
```

  Values: `writingAxis` 236 and `referredAxis` 430 when `writing` or `prophecies` is on, else 30 and 64. `names` = referredAxis + 17. The lanes start at `referredAxis + 22 + 2 × 14 + 4` and follow in the order events (112), people (166), world (72), fulfilments (26 + max(1, n) × 15). `height` = max(round(y + 12), 480). The SVG viewBox is 1128 wide; the axis has `x0` 24 and `width` 1092; zone defaults are gap 52 (20–96), modern 160 (44–340) and future 140 (44–260); the main zone keeps at least 520. Chapter cell: 5 when not zoomed (beeswarm cap 24 rows); when zoomed, the first of 24, 20, 16, 13, 10, 8, 6.5 whose beeswarm fits `floor(132 / q)` rows with every mark within 3q of its x and not left of `minX + q/2 − 1`. Numbers are printed from 13 up, and the chapters of one book in one column read in chapter order. Curve width: narrates 1.7, recalls 0.9, foretells 1.2, null 1.2; dash `'5 3'` when `forward` is true. An item with `prophecy` is skipped while the prophecy lane is on (contract §6.4). `hideLow` skips `low` and `unverified` items. People: the most important first (`hot` before major before normal), placed in at most `maxRows` (6) rows with a 7 px pad; the kept people are then re-placed in order of birth in up to 8 rows, so a family reads from top to bottom. The rows are 23 px apart and start at `people + 30`. Unknown edges get 20 px of fade room.

  `whoSpeaks`: event / person → the chapters whose `refersTo` has that target, and the prophecies whose fulfilments have that `event` / include the person in `people`; group → none (the selection panel shows passages); years → chapters whose item `at` overlaps `[lo − 0.5, hi + 0.5]` and prophecies with a fulfilment `when` that overlaps; future → `target: 'future'` items and `future` fulfilments.

- [ ] **Step 1: Write the failing tests:**

```ts
it('stacks the lanes at the prototype offsets', () => {
   expect(laneOffsets(new Set([ 'writing', 'events', 'people', 'world', 'prophecies' ]), 2)).toEqual({
      writingAxis: 236, referredAxis: 430, names: 447, events: 484, people: 596, world: 762, fulfilments: 834, height: 902 });
   expect(laneOffsets(new Set([ 'people' ]), 0)).toMatchObject({ writingAxis: 30, referredAxis: 64, events: null, people: 118 });
});
it('grows chapter squares only when zoomed', () => {
   expect(chapterCell([ 100, 300, 500 ], false, 24).cell).toBe(5);
   expect(chapterCell([ 100, 300, 500 ], true, 24)).toMatchObject({ cell: 24, numbered: true });
   expect(chapterCell(Array(200).fill(400), true, 24).cell).toBeLessThan(13);
});
it('skips a curve the prophecy lane already draws', async () => {
   const { store, scale } = await mainFixture();
   const ch = store.get('jeremiah-25')!.row as Chapter;
   expect(chapterCurves(ch, scale, { prophecyLane: true, hideLow: false, edgeX: 1111 })).toHaveLength(0);
   expect(chapterCurves(ch, scale, { prophecyLane: false, hideLow: false, edgeX: 1111 })[0]).toMatchObject({ width: 1.2, dash: '5 3' });
});
it('orders a family top to bottom', async () => {
   const { store, scale } = await mainFixture();
   const rows = packPeople(store.people(), scale, { hot: new Set(), maxRows: 6 });
   expect(rows.find((r) => r.person.id === 'abraham')!.row).toBeLessThan(rows.find((r) => r.person.id === 'isaac')!.row);
   expect(rows.find((r) => r.person.id === 'jeremiah')).toMatchObject({ bornKnown: false, diedKnown: true });
});
it('finds who speaks of an event, a year and the future', async () => {
   const { store } = await mainFixture();
   expect(whoSpeaks(store, { kind: 'event', id: 'fall-of-jerusalem' })).toEqual({ chapters: [ 'jeremiah-25', 'jeremiah-52' ], prophecies: [] });
   expect(whoSpeaks(store, { kind: 'years', lo: 1914, hi: 1914 }).prophecies).toEqual([ 'statue-dream' ]);
   expect(whoSpeaks(store, { kind: 'future' }).chapters).toEqual([ 'daniel-2', 'matthew-24' ]);
   expect(parseTarget('year:-606..-606')).toEqual({ kind: 'years', lo: -606, hi: -606 });
});
```

  `mainFixture()` is a local test helper: `readyStore('all', FIRST_FILES.main)` and a scale with the default widths and no window.
- [ ] **Step 2: Run** `npm run test -- src/pages/timeline/main`. Expected: FAIL.
- [ ] **Step 3: Implement** `mainLayout.ts` and `whoSpeaks.ts`.
- [ ] **Step 4: Run** the tests. Expected: PASS.

### Task 1.2: The chart and its controls

**Files:**
- Create: `src/pages/timeline/main/MainChart.tsx`, `MainControls.tsx`, `main.css`
- Test: `src/pages/timeline/main/MainChart.test.tsx`

**Interfaces:**
- Consumes: Task 1.1, `PeriodStrip`, `ZoomBar`, `ZoneHandles`, `useZoneWidths`, `useYearLine`, `YearFlag`, `useHoverCard`, `HoverCard`, `LifeBar`, `DotLegend`, `landLegend`, `useTimeChartWheel`, `useDragPan`, `chapterColor`, `paletteVar`.
- Produces: `MainChart(props: { store: TimelineStore; lanes: ReadonlySet<MainLane>; window: [number, number] | null; widths: ZoneWidths; options: { allCurves: boolean; hideLow: boolean; arrowLabels: boolean; yearLine: boolean }; pins: readonly string[]; focus: string; target: Target | null; onHover(chapterId: string | null): void; onPin(chapterId: string): void; onTarget(target: Target | null): void; onWindow(w: [number, number] | null): void; onZone(zone, width): void })` and `MainControls(props: { lanes; onLanes; options; onOptions; widths controls; books; book; onBook })`.

  Rendering, from the prototype:
  - **Header controls** (in `TimelineLayout.actions`): "Books" select (`timeline.main.books`, "All N books" + each book that has chapters drawn), chips "All curves" and "Hide uncertain" (checkbox chips).
  - **Filters panel** (`section.panel`, padding 8×14): a `Disclosure` "Filters" with the summary `timeline.main.filtersSummary` holding the lane chips; then the `ZoomBar` with hint `timeline.zoom.hint`; then the row "Show": chips Modern era, Future, Gap of 1,770 years (⋯) (half opacity and inert while modern is closed), Labels on the arrows, Year line; a mini button "Bible times only" / "Show all"; and the year-line note.
  - **Chart well** (`section.well`, padding 14×14×10): the chapter header (Task 1.3), then the "who speaks" bar (Task 1.3), then the `PeriodStrip` directly above the SVG.
  - **SVG** (viewBox 1128 × height): era bands alternate `--viz-grid` from y 26 to height − 8, with names at y 16 (cut with "…" when they do not fit); zone backgrounds `--zone-gap` / `--zone-modern` with labels "⋯", "Modern era", "Future" and slot numbers "1°"…"7°" (all when the future is ≥ 110 wide, odd ones from 64, else 1° and 7°); the two axes with ticks (minimum spacing 30 px) and the extra modern ticks 1914, 1945, 2000; the lane pills (eyebrow text on a `--bg-sunken` 0.9 box) "Written · when", "Prophecies" (y 58), "Bible events", "People", "World history", "Fulfilments".
  - **Writing lane**: chapter marks by `writtenFrom` (chapter ■ filled; composed □ 1 px outline, 1.6 when numbered; book • dot), colour `chapterColor(book)`. Opacity: focus / pinned / target-match 1; `refersTo` null → 0.2 (0.5 when numbered); others 0.36 (0.82). Focus ring: `--select` 1.6 px. Pinned rings use the colours `--accent`, `--both`, `--canon-revelation`, `--gilt`, in pin order. A gilt 1.3 px ring marks chapters that speak of the target. Book labels (name, else abbreviation) above clusters of ≥ 2 marks (any size when zoomed), in the book colour. A chapter with `written: null` (checked set) is not drawn.
  - **Curves**: `d3-shape` `linkVertical` from (x1, writingAxis + 3) to (x2, referredAxis − 4). Dimmed curves have opacity 0.022 (0.1 with "All curves"); low-confidence ones × 0.6; target matches 0.7; the focus and pinned chapters 0.95 with an arrow marker. `refersTo: []` → a dotted (`1 3`) vertical line and a ring on the axis. A landing inside a closed zone draws to `edgeX` (= `scale.end − 5`) and labels it `→ name (hidden)`. For the focus chapter, a span target gets a 4 px `--gilt` bar on the axis, and the mode word ("← narrates", "foretells →") sits at the curve's middle when "Labels on the arrows" is on and there is room.
  - **Names under the axis**: the landing year sits just above the referred axis (up to 4 stacked rows, 14 px apart). The landing name is drawn on the event itself when the events lane shows it (a dotted `--gilt` leader), otherwise in the two rows under the axis with a short leader line.
  - **Events lane**: Bible events (scope `bible`, kind `event`), colour `paletteVar(event.color)`; point events are diamonds (r 3.3, 3.9 major, 4.2 hot), spans are 5 px bars; the label is to the right in a tint of the colour; 6 rows 15 px apart; hot events (what the focus or pinned chapters speak of) have a gilt ring; the selected target has a gilt box. **People lane**: `LifeBar` 4 px (6 on the year line), colour `paletteVar(person.color)` (gilt when hot), opacity 0.62 (1 when hot or alive on the year line), name above the bar. **World lane**: groups with scope `world` as 16 px bands (fill 0.26, stroke 1) in the group colour with the name inside; world events below in 3 rows 13 px apart. **Prophecies lane**: a gilt diamond at y 62 above each prophecy's first chapter (r 4, 5.5 when hot); fulfilment curves with width per kind (literal 1.6, partial 1.1, major 2.2, type 1.2 dashed `4 3`, antitype 1.6) and glyphs on the referred axis (literal ●, partial ○, major big ●, type ◇, antitype ◆); for the focus chapter's prophecies, a fulfilment row each (15 px apart) with a span bar (crossing the gap with a `2 3` dashed segment), the label `label · kind · when` and an arrow from an `extends` fulfilment.
  - **Interactions**: hovering a chapter mark or a prophecy diamond sets the focus (`onHover`) without pinning; clicking pins or unpins (max 4, the oldest dropped); clicking an event, person or world power sets the target (clicking it again clears it); clicking the referred axis (a 26 px tall strip) picks the nearest notable year within 7 px (the ticks, 1914/1945/2000, every landing year), else `±5 px` of years, or `future` right of `modernEnd`; clicking the background clears pins and target (except while the year line is on). A hover card (name, date, `timeline.main.hoverHint`) shows on events, people and powers only while hovered. Plain wheel scrolls; Ctrl/⌘ + wheel zooms ×1.5 around the pointer; dragging pans when zoomed. Year line: off by default; when on, it follows the pointer between `x0` and `modernEnd` (`snapYear`), a background click pins or releases it, and the people and events alive in that year are drawn stronger (nobody is dimmed).
  - **Legends** under the chart: `DotLegend` "Events and world history · colour = land where it happens" (`landLegend`) + the gold-outline note; a second row with the mark shapes, curve kinds, fulfilment glyphs, section colours and the uncertain-dates sample.

- [ ] **Step 1: Write the failing tests** (render `MainChart` on the fixture store):

```tsx
it('draws a mark per drawable chapter, with the focus ring', async () => {
   const { container } = renderChart({ focus: 'jeremiah-25' });
   expect(container.querySelectorAll('[data-chapter]')).toHaveLength(7);
   expect(container.querySelector('[data-chapter="jeremiah-25"]')).toHaveAttribute('data-level', 'focus');
});
it('pins on click and keeps at most four', async () => { /* click 5 marks → onPin called 5 times; parent state test in 1.3 */ });
it('sets the target from an event and from the axis', async () => {
   const onTarget = vi.fn(); renderChart({ onTarget });
   await user.click(screen.getByText('Fall of Jerusalem'));
   expect(onTarget).toHaveBeenLastCalledWith({ kind: 'event', id: 'fall-of-jerusalem' });
});
it('shows the hover card only while hovering', async () => {
   renderChart({});
   await user.hover(screen.getByText('Fall of Jerusalem'));
   expect(screen.getByRole('tooltip')).toHaveTextContent('607 B.C.E.');
   await user.click(screen.getByText('Fall of Jerusalem'));
   expect(screen.queryByRole('tooltip')).toBeNull();
});
it('ends a curve into a closed zone at the right edge', () => {
   renderChart({ focus: 'daniel-2', widths: { gap: 52, modern: 160, future: 0 } });
   expect(screen.getByText(/\(hidden\)$/)).toBeInTheDocument();
});
it('draws minor entries only when zoomed in', async () => {
   const { requests } = mockTimelineFetch();
   renderChart({ window: [ -620, -560 ] });
   await waitFor(() => expect(requests).toContain('all/events-minor.json'));
});
```

- [ ] **Step 2: Run** `npm run test -- src/pages/timeline/main`. Expected: FAIL.
- [ ] **Step 3: Implement** `MainChart`, `MainControls` and the CSS. Add the `timeline.main.*` keys used here (Appendix B, T1) to the T1 block of `en.ts` and `it.ts`.
- [ ] **Step 4: Run** the tests. Expected: PASS.

### Task 1.3: The page: header, "who speaks", panels, URL state

**Files:**
- Create: `src/pages/timeline/main/ChapterHeader.tsx`, `ChapterDetail.tsx`
- Modify: `src/pages/timeline/main/MainView.tsx` (replaces the stub)
- Test: `src/pages/timeline/main/MainView.test.tsx`

**Interfaces:**
- Consumes: Tasks 1.1–1.2, `SelectionPanel`, `EntryCard`, `refersState`, `useViewParam`, `setViewParams`, `parseWindow`.
- Produces: `MainView(props: TimelineViewProps)`.

  Page structure (prototype order): `TimelineLayout` (title, description, actions = Books select and chips) → `TimelineGate` (`isEmpty`: no chapter with `written`) → filters panel → chart well: **chapter header** (a 4×40 `--select` bar, eyebrow "Selected chapter", the chapter name in serif 24 px with `ReviewMark`, "written <date>", one chip per refersTo item (`mode` in `--ink-2`, name, date), gilt prophecy chips (link to `/timeline/prophecies?sel=`), and the "Pinned" badges with remove buttons) → **who speaks** bar, only with a target: a mini button "List" (▸/▾, `aria-expanded`, **closed by default**), a gilt badge ("Who speaks of it", or "World power" / "Written in or referring to those years"), the target label, the count ("N chapters · M prophecies", "(in the visible period)" when windowed), and a "Remove" button; when open, chips for up to 6 prophecies and 16 chapters (clicking one focuses it); without a target, the caption `timeline.main.hint` → `PeriodStrip` → the chart → the legends. Below the well: `SelectionPanel` for an event, person or group target. Then two panels: **chapter detail** (eyebrow "Chapter in focus", name with a `--select` bar, section colour and name, ‹ › chapter buttons, `dl`: Written, How it is dated, Writer, Place, Source; "Refers to" rows with direction icon, mode, name, date and a confidence badge, or the texts of `refersState` (self-anchored, not researched, **not verified**); links "Open the chapter in BibliaMap" (`chapterHref`), "Open in JW Library", "Read the research" when an article exists) and **prophecies in this chapter** (title, gilt badge with the number of fulfilments, the fulfilment rows (84 px kind column, label, date) and a link "Open in the prophecy study").

  State: `pin`, `sel` and `win` live in the URL (`setViewParams`, replace). Hover focus, lanes, options, zone widths and the "who speaks" open state are component state. Default focus: the last pin, else `jeremiah-25` if it is drawable, else the first drawable chapter. ‹ › step through chapters in canonical order and replace the last pin. "Nel grafico" (`onShowInChart`) focuses that chapter.

- [ ] **Step 1: Write the failing tests:**

```tsx
it('opens on the pinned chapter from the URL and keeps the list closed', async () => {
   renderView('/timeline?pin=jeremiah-25&sel=fall-of-jerusalem');
   expect(await screen.findByRole('heading', { level: 1, name: 'Written → refers to' })).toBeInTheDocument();
   expect(screen.getByText('Selected chapter').parentElement).toHaveTextContent('Jeremiah 25');
   expect(screen.getByRole('button', { name: /Show the list of chapters and prophecies/ })).toHaveAttribute('aria-expanded', 'false');
   expect(screen.getByText('2 chapters · 0 prophecies')).toBeInTheDocument();
});
it('opens verses and research for the target', async () => {
   renderView('/timeline?sel=fall-of-jerusalem');
   expect(await screen.findByText(/Passages that speak of it · 2/)).toBeInTheDocument();
});
it('marks pending chapters only', async () => {
   renderView('/timeline?pin=jeremiah-52');
   expect(await screen.findByText('to be verified')).toBeInTheDocument();
});
it('checked set: a chapter with removed references is not self-anchored', async () => {
   renderView('/timeline?pin=jeremiah-25&set=checked');
   expect(await screen.findByText('References not yet verified.')).toBeInTheDocument();
   expect(screen.queryByText(/is the event itself/)).toBeNull();
   expect(screen.getByText('1 link not yet verified')).toBeInTheDocument();
});
it('writes the window to the URL from the period strip', async () => {
   renderView('/timeline');
   await user.click(await screen.findByRole('button', { name: /Divided kingdom/ }));
   expect(window.location.search).toMatch(/win=-1\d{3}\.\.-\d{3}/);
});
```

- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement** the panels and `MainView`. Add the remaining T1 keys of Appendix B.
- [ ] **Step 4: Run** the tests. Expected: PASS.

### Task 1.4: Main e2e and finish

**Files:**
- Create: `e2e/timeline-main.spec.ts`

- [ ] **Step 1: Write** the spec (`test.beforeEach(serveTimelineFixture)`; desktop only where noted):

```ts
test('plain wheel over the chart scrolls the page and does not zoom', async ({ page }) => {
   await gotoReady(page, '/timeline');
   const chart = page.getByRole('img', { name: /written/ });
   await chart.hover(); const before = await page.evaluate(() => window.scrollY);
   await page.mouse.wheel(0, 400);
   await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before);
   await expect(page.getByRole('button', { name: 'All' }).first()).toHaveAttribute('aria-pressed', 'true');
});
test('ctrl + wheel zooms', async ({ page }) => { /* keyboard.down('Control'); wheel(0, -200) → URL has win= */ });
test('the period strip sits right above the chart', async ({ page }) => {
   await gotoReady(page, '/timeline');
   const strip = await page.getByRole('group', { name: /Period shown/ }).boundingBox();
   const chart = await page.getByRole('img', { name: /written/ }).boundingBox();
   expect(chart!.y - (strip!.y + strip!.height)).toBeLessThan(16);
});
test('the chart has a table alternative', async ({ page }) => {
   await gotoReady(page, '/timeline');
   await page.getByRole('button', { name: 'Show as a table' }).click();
   await expect(page.getByRole('table')).toContainText('Jeremiah 25');
});
```

- [ ] **Step 2: Finish.** Run in `frontend/`: `npm run typecheck && npm run test && npm run i18n:check && npm run build && npm run size`. Expected: all pass, `MainView` chunk ≤ 25 KB gz (if over, move `ChapterDetail` and the legends into a second lazy chunk). Hand back to the PM (no commit). The PM runs `npm run e2e -- e2e/timeline-main.spec.ts e2e/sweeps.spec.ts`.

---

# Track T2: Regions and people

Prototype: `Regions.dc.html` (template 37–249, logic 250–715). Contract: §6.1 Region, §6.3 Period, §9 Regions.

**Files owned:** `src/pages/timeline/regions/**`, `e2e/timeline-regions.spec.ts`, block `timeline.regions.*`.

**URL:** `sel` (person id), `year`, `win` (may pass 100 up to 2050: extended axis).

**Off-screen rule:** each top-level region lane is its own `<svg>` block (`RegionLane`). It is rendered only when it is within 600 px of the viewport (`useInView`, `rootMargin: '600px 0px'`), and otherwise as a placeholder with the height of its last render (initial estimate: 36 px collapsed, 120 px open). Inside a lane, only periods, events, chapters and groups overlapping the window are built. Minor people and events load and draw when the window span is ≤ 300 years. The "all people" list is a `VirtualList` (row 44 px, max height 520 px).

**Text alternative:** each lane's `aria-label` = `timeline.regions.laneLabel` (region, number of people, number of events in the window). `ChartTable`: person, role, region, from, to, for every period drawn.

### Task 2.1: Regions layout (pure)

**Files:**
- Create: `src/pages/timeline/regions/regionsLayout.ts`
- Test: `src/pages/timeline/regions/regionsLayout.test.ts`

**Interfaces:**
- Produces:

```ts
export function chapterDotSize(span: number): { r: number; cell: number; cap: number; numbered: boolean };
export type BarShape = 'solid' | 'hollow' | 'line';
export function barShape(role: Role): BarShape;
export function stripIntensity(people: number, events: number, chapters: number): number | null;   // null = no cell
export interface LaneContent { region: Region; children: Region[]; periods: Array<{ person: Person; period: Period; index: number; first: boolean; last: boolean }>; kings: Array<{ person: Person; period: Period }>; events: TimelineEvent[]; chapters: Chapter[]; groups: Group[] }
export function laneContents(store: TimelineStore, scale: TimeScale, options: { lanes: ReadonlySet<'people' | 'writing' | 'events' | 'world'>; regions: ReadonlySet<string> | null }): LaneContent[];
export function emptyLanes(contents: readonly LaneContent[]): string[];       // region ids hidden because empty in the window
export function contemporaries(store: TimelineStore, year: number): Array<{ region: Region; people: Array<{ person: Person; role: Role }> }>;
```

  Values: `chapterDotSize`: span > 900 → r 1.8, cell 4, cap 2; > 300 → 2.5 / 5.6 / 2; > 100 → 3.4 / 7.4 / 3; > 45 → 4.6 / 10 / 3; else 7.5 / 16 / 3 numbered. `barShape`: reigned, governed, judged, led → solid (6 px, 7 px selected); prophesied, served, ministered → hollow (4.8 px, 1.5 outline); lived, travelled, exiled, imprisoned → line (1.8 px). `stripIntensity` = `0.1 + 0.82 × min(1, (v / 9)^0.75)` with `v = people + 1.5 × events + 0.25 × chapters`, `null` when v ≤ 0. Kings are the `reigned` periods whose `of` is a group of kind `kingdom` and scope `bible`; they share one succession row per lane. Lanes follow `core.regions` order with children under their parent; `periods` go to the lane of each period's `regions[0]`. A period with no region goes to the person's home `region`.

- [ ] **Step 1: Write the failing tests:**

```ts
it('sizes chapter dots by window span', () => {
   expect(chapterDotSize(4125)).toEqual({ r: 1.8, cell: 4, cap: 2, numbered: false });
   expect(chapterDotSize(50)).toEqual({ r: 4.6, cell: 10, cap: 3, numbered: false });
   expect(chapterDotSize(40)).toMatchObject({ r: 7.5, numbered: true });
});
it('maps roles to bar shapes', () => {
   expect(barShape('reigned')).toBe('solid'); expect(barShape('prophesied')).toBe('hollow'); expect(barShape('travelled')).toBe('line');
});
it('computes the compressed-lane intensity', () => {
   expect(stripIntensity(0, 0, 0)).toBeNull(); expect(stripIntensity(9, 0, 0)).toBeCloseTo(0.92, 2);
});
it('puts people in the lane of their period', async () => {
   const lanes = laneContents(store, scaleFor([ -700, -500 ]), { lanes: allLanes, regions: null });
   expect(lanes.find((l) => l.region.id === 'babylonia')!.periods.map((p) => p.person.id)).toEqual(expect.arrayContaining([ 'daniel', 'nebuchadnezzar' ]));
   expect(emptyLanes(lanes)).toContain('asia-minor');
});
it('lists contemporaries by region', async () => {
   expect(contemporaries(store, -600).map((g) => g.region.id)).toEqual([ 'judah', 'babylonia' ]);
});
```

- [ ] **Step 2: Run** `npm run test -- src/pages/timeline/regions`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the tests. Expected: PASS.

### Task 2.2: Lanes, controls and panels

**Files:**
- Create: `src/pages/timeline/regions/RegionLane.tsx`, `RegionsControls.tsx`, `PersonPanels.tsx`, `regions.css`
- Modify: `src/pages/timeline/regions/RegionsView.tsx`
- Test: `src/pages/timeline/regions/RegionsView.test.tsx`

**Interfaces:**
- Consumes: Task 2.1, shared controls, `SelectionPanel` parts (`EntryCard`, `PassagesPanel`, `ResearchCards`).
- Produces: `RegionsView(props: TimelineViewProps)`.

  From the prototype:
  - **Filters panel** (padding 14×16, gap 10): "Lanes" chips (People, Writing, Events, World history); "Regions" chips, one per top-level region, plus the mini buttons "Collapse all" / "Expand all"; "Zoom" `ZoomBar` with caption `timeline.regions.zoomHint`.
  - **Chart well** (padding 12×12×8): `PeriodStrip` directly above the lanes. Lanes: a gutter of 150 px (viewBox 1110, axis `x0` 150, width 946, `extended: true`). Ticks every ≥ 36 px at y 22, with grid lines over every lane. The year cursor (`YearFlag`) is always on; its flag and caption replace the tick labels under them. An open lane is a `--surface-hover` band with the region name (bold, at 22; children at 34) and a 20×20 chevron button (`aria-expanded`, label "Collapse <name>" / "Expand <name>") at x 2 (children 14). Its content, top to bottom: kingdoms and empires seated there (15 px bars, fill 0.16, stroke 0.6; `--canon-history` for Bible, `--canon-revelation` for world; name and dates inside); chapters written there (dots from `chapterDotSize`, beeswarm, book labels; the writer's chapters ringed in `--select`; hover → hover card with the chapter name, date and writer); the kings' succession row (14 px bars alternating `--canon-history` and its 62 % mix, names inside or below in up to 3 rows, with the label "Kings of Judah" / "Kings of Israel" in the gutter); people periods (up to 10 rows 13 px apart, shape from `barShape`, `LifeBar` fades on unknown first or last edges, label "name · period label"); events (diamonds r 3.4, 3 rows); dashed `2 2` connectors between one person's consecutive periods in different lanes. A collapsed lane is one 22 px strip of 8 px cells with `stripIntensity` (`--accent`), the selected person's span as a 3 px `--select` underline, the caption "N people · M events", hover → card with the names and events in that cell, click → expand. Lanes empty in the window are hidden, and the note `timeline.regions.hiddenEmpty` lists them.
  - Under the chart: the hidden-lanes note; a mini toggle "Pin the year" / "Release the year" (`aria-pressed`); a mini button "After 100 C.E. →" (`aria-pressed` when `win` ends after 150) that sets `win` to `80..2050` and the year to `max(year, 325)`.
  - **Legends**: "Colour = who they were" (`roleLegend` + "selected" in `--select`); "Shape = what they did" (the three shapes, uncertain dates, lane change, chapter written here, event, lane intensity).
  - **Panels** (three, wrapping): **Person** (`EntryCard` of the selected person, with born / died badges (sharp or fading), roles, the periods list (86 px role column, region, dates, label), "Chapters written", source; links "Read the research" and "See their writings" → `/timeline?sel=<id>`); **Contemporaries in <year>** (pin state, the year in serif 28 px, buttons "[ −10" and "+10 ]", groups by region of chips with the role colour; a click selects); **All people** (count, "By date" / "By name" chips, `VirtualList` of row buttons with name, roles, dates · regions, and a 170×16 sparkline of the life on the whole axis). Second row: `PassagesPanel` for the selected person (`isPerson`), and `ResearchCards`.
  - **Interactions**: the year follows the pointer over the lanes; a click on the background pins / releases it; a click on any bar, name, king or chapter selects (a chapter selects its writer); plain wheel scrolls; Ctrl/⌘ + wheel zooms ×1.5; dragging pans when zoomed.

  Defaults: no selection; `year` = −1000 (Decision 26); window "All". The people panel without a selection shows `timeline.regions.pickPerson`.

- [ ] **Step 1: Write the failing tests:**

```tsx
it('moves the year with the ±10 buttons and writes it to the URL', async () => {
   renderView('/timeline/regions?year=-600');
   await user.click(await screen.findByRole('button', { name: 'Back 10 years' }));
   expect(window.location.search).toContain('year=-610');
});
it('collapses and expands a lane', async () => {
   renderView('/timeline/regions');
   const toggle = await screen.findByRole('button', { name: 'Collapse Judah' });
   await user.click(toggle);
   expect(screen.getByRole('button', { name: 'Expand Judah' })).toHaveAttribute('aria-expanded', 'false');
   await user.click(screen.getByRole('button', { name: 'Expand all' }));
   expect(screen.getByRole('button', { name: 'Collapse Judah' })).toBeInTheDocument();
});
it('selects a person from the list and shows their passages', async () => {
   renderView('/timeline/regions');
   await user.click(await screen.findByRole('button', { name: /^Jeremiah/ }));
   expect(window.location.search).toContain('sel=jeremiah');
   expect(await screen.findByText(/Passages about Jeremiah/)).toBeInTheDocument();
});
it('hides lanes that are empty in the window and says so', async () => {
   renderView('/timeline/regions?win=-700..-500');
   expect(await screen.findByText(/Hidden because empty in this period: Asia Minor/)).toBeInTheDocument();
});
it('loads only its first files', async () => {
   const { requests } = mockTimelineFetch(); renderView('/timeline/regions');
   await screen.findByRole('heading', { level: 1 });
   expect(requests).not.toContain('all/prophecies.json'); expect(requests).not.toContain('all/territories.json');
});
```

- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement** the components. Add the T2 keys of Appendix B.
- [ ] **Step 4: Run** the tests. Expected: PASS.

### Task 2.3: Regions e2e and finish

**Files:**
- Create: `e2e/timeline-regions.spec.ts`

- [ ] **Step 1: Write** the spec: plain wheel over a lane scrolls the page (as in 1.4); a click on the chart background pins the year ("year pinned · click to release" visible) and a second click releases it; "After 100 C.E. →" sets `win=80..2050`; the `PeriodStrip` is the last control above the first lane (bounding-box check as in 1.4); `‹` is disabled when the strip is at its start.
- [ ] **Step 2: Finish** as in Task 1.4 Step 2, with `e2e/timeline-regions.spec.ts`.

---

# Track T3: Map in time

Prototype: `Map.dc.html` (template 36–386, logic 387–1150). Contract: §2 (base map), §6.1 Place, §6.6, §6.7, §9 Map.

**Files owned:** `src/pages/timeline/map/**`, `e2e/timeline-map.spec.ts`, block `timeline.map.*`.

**URL:** `year`, `sel` (person), `pick` (`place:<id>`, `territory:<id>`, `region:<id>`), `journey`.

**Base map (Decision 8):** land = `world-atlas/land-50m.json` (545 KB raw, 170 KB gzip; brotli about 15 % smaller). It is imported as a URL (`import landUrl from 'world-atlas/land-50m.json?url'`), so Vite emits it under `/assets/` (immutable cache, precompressed by `scripts/precompress.mjs`) instead of inlining it into a JS chunk. It is fetched in parallel with the data. Today's borders = `world-atlas/countries-110m.json` (108 KB raw, 38 KB gzip, interior borders only via `topojson.mesh(t, t.objects.countries, (a, b) => a !== b)`), fetched only when "Today's borders" is on or the base is "Today". The 110m land and every 10m file are not used.

**Off-screen rule:** territories are drawn only when their `when` covers the year and their `bbox` intersects the view bounds; places only when they pass the zoom rule below and fall inside the view; people only at their place of that year, inside the view. Land paths are drawn once per view change through `geoPath` with the view's projection; d3-geo's clipping (`clipExtent` to the view plus 20 px) drops off-screen geometry.

**Text alternative:** the map `aria-label` = `timeline.map.takeaway` (year, number of territories, places and people shown). `ChartTable`: who, where, from, to for the people on the scene; a second `ChartTable` for the territories of the year. The time bar is a `role="slider"` (year, `aria-valuetext` = `formatYear`), with ←/→ ±5 years and PageUp/PageDown ±50.

### Task 3.1: Projection and map data (pure)

**Files:**
- Create: `src/pages/timeline/map/projection.ts`, `mapData.ts`
- Test: `src/pages/timeline/map/mapData.test.ts`

**Interfaces:**
- Produces:

```ts
export const MAP_W = 900, MAP_H = 560;
export const KXW = 10;                      // px per degree of longitude at zoom 1
export const KYW = MAP_H / 45;              // px per degree of latitude at zoom 1 (12.444…)
export const START_VIEW: MapView = { lon: 32, lat: 34, zoom: 1.875 };
export const ZOOM_MAX = 16;
export const ZOOM_MIN = MAP_W / (360 * KXW);     // 0.25: the whole world across
export interface MapView { lon: number; lat: number; zoom: number }
/** d3 geoProjection of the raw function (λ, φ) → (λ · cos φ0, φ), φ0 = acos(KXW / KYW) ≈ 36.53°. */
export function mapProjection(view: MapView): GeoProjection;
export function clampView(view: MapView): MapView;           // keeps the view inside lon −180…180, lat −60…84
export function zoomAt(view: MapView, factor: number, point: [ number, number ]): MapView;
export function fitBounds(bbox: [ number, number, number, number ], pad?: number): MapView;  // pad default 0.78
export function pxPerDegree(view: MapView): number;          // KXW × zoom
// mapData.ts
export function territoriesAt(territories: readonly Territory[], year: number, bounds: [ number, number, number, number ]): Array<{ territory: Territory; dashed: boolean }>;
export type PlaceState = 'notYet' | 'exists' | 'gone';
export function placeState(place: Place, year: number): PlaceState;
export function placesAt(places: readonly Place[], year: number, view: MapView, options: { gone: boolean }): Array<{ place: Place; state: PlaceState }>;
export function whereIs(person: Person, year: number, core: TimelineCore): { lon: number; lat: number; period: Period } | null;
export function legStyle(leg: Leg): { dash: string; opacity: number };
export function eventsNear(events: readonly TimelineEvent[], year: number, limit?: number): TimelineEvent[];   // ±6 years, now first, then importance, 5 max
```

  Rules: `dashed` when the territory's `confidence` is `low` or `unverified`. Place zoom rule: major always; normal when `pxPerDegree ≥ 12`; minor when ≥ 40. A `gone` place (its `when` ended before the year, or `ended` is set and the year is after `when.hi`) is shown only with the "Cities that no longer exist" layer, as a hollow diamond; `notYet` places are hidden. `whereIs`: the person's period covering the year whose places have coordinates (the first such place), else the first region with lat/lon, else `null`. `legStyle`: land `none`, sea `6 4`, river `2 3`, unknown `1 3`; `supposed` → opacity 0.6 (else 1).

- [ ] **Step 1: Write the failing tests:**

```ts
it('projects the start view like the prototype', () => {
   const p = mapProjection(START_VIEW);
   expect(p([ 32, 34 ])).toEqual([ 450, 280 ]);
   expect(p([ 33, 34 ])![0]).toBeCloseTo(468.75, 2);
   expect(p([ 32, 33 ])![1]).toBeCloseTo(280 + 12.444 * 1.875, 1);
});
it('keeps the point under the pointer when zooming', () => {
   const next = zoomAt(START_VIEW, 1.25, [ 600, 200 ]);
   const before = mapProjection(START_VIEW).invert!([ 600, 200 ])!;
   expect(mapProjection(next)(before)).toEqual([ expect.closeTo(600, 3), expect.closeTo(200, 3) ]);
});
it('clamps to the world', () => { expect(clampView({ lon: 170, lat: 0, zoom: ZOOM_MIN }).lon).toBe(0); expect(clampView({ ...START_VIEW, zoom: 99 }).zoom).toBe(16); });
it('shows territories of the year and dashes uncertain ones', () => {
   expect(territoriesAt(store.territories(), -600, world).map((t) => [ t.territory.id, t.dashed ])).toEqual([ [ 'judah-territory', true ], [ 'benjamin-territory', false ], [ 'babylon-605', false ] ]);
});
it('knows when a city is gone', () => { expect(placeState(ur, -200)).toBe('gone'); expect(placeState(ur, -600)).toBe('exists'); });
it('finds where a person is in a year', () => { expect(whereIs(daniel, -600, store.core())).toMatchObject({ lon: 44.42, lat: 32.54 }); });
it('styles legs by way of travel', () => {
   expect(legStyle(seaLeg)).toEqual({ dash: '6 4', opacity: 0.6 }); expect(legStyle(landLeg)).toEqual({ dash: 'none', opacity: 1 });
});
```

- [ ] **Step 2: Run** `npm run test -- src/pages/timeline/map`. Expected: FAIL.
- [ ] **Step 3: Implement.** `mapProjection` uses `geoProjection(raw).scale(KYW × zoom × 180 / π)`, translated so that `[view.lon, view.lat]` maps to `[450, 280]`, with `raw.invert`.
- [ ] **Step 4: Run** the tests. Expected: PASS.

### Task 3.2: Map canvas, base map and lens

**Files:**
- Create: `src/pages/timeline/map/baseMap.ts`, `MapCanvas.tsx`, `map.css`
- Test: `src/pages/timeline/map/MapCanvas.test.tsx`

**Interfaces:**
- Consumes: Task 3.1, `usePanZoom`-style handlers (the Map keeps its own `MapView` state and uses `zoomAt`), `topojson-client` `feature` / `mesh`, d3-geo `geoPath`.
- Produces: `useBaseMap(which: 'land' | 'borders', enabled: boolean): { land: GeoJSON.FeatureCollection | null; borders: GeoJSON.MultiLineString | null }` (fetch once, module cache) and `MapCanvas(props: { store; year; view; onView(v: MapView): void; base: 'old' | 'new'; layers: ReadonlySet<MapLayer>; selected: Person | null; journey: Journey | null; legSel: number | null; pick: Pick | null; onPick(p: Pick | null): void; onSelect(personId: string): void; lens: 'on' | 'max' | 'off'; onLens(l): void; visiblePeople: ReadonlySet<string>; colorOf(journeyId: string): string })`, with `type MapLayer = 'terr' | 'places' | 'gone' | 'people' | 'mbord' | 'mcity'`.

  From the prototype:
  - The well (padding 8) holds a line with the view note (`timeline.map.view.*`: start view / whole world / "Zoom N % of the start view", "· enlarged") and the button "Enlarge the map" / "Reduce the map" (it hides the side column and the panels below the map; Decision 11). The map is an SVG 900×560 (radius 8) on `--sea`, with land in `--land` and a 1 px `--coast` stroke (`vector-effect: non-scaling-stroke`).
  - Territories: fill in `paletteVar(color)` at opacity 0.3 (0.45 when picked), 1.2 px stroke, dashed `5 3` when `dashed`; a click picks the territory. While a power's divisions are open, only those divisions are drawn, each in its own colour, with a breadcrumb "‹ Whole map · <power> › N divisions" at the top left.
  - Places: dots (r 2.6, 3.4 major) with labels in priority order, avoiding overlap (`createLabelBoxes`); gone places as hollow diamonds; with "Today's cities" (or base "Today"), `place.today.name` is added in brackets in `--accent` (Decision 10); a click picks the place.
  - People at the year: dots in the role colour at `whereIs`, with names; the selected person gets a `--select` ring (r 10, 2.4 px, `--select-soft` fill, centre r 3.4) that moves with a 300 ms transition (none with reduced motion).
  - The selected person's route: every stop of the open journey (or all journeys when "All journeys together" is on) in the journey colour, 2 px, `legStyle` dashes, arrows at the leg ends, the selected leg at 3.4 px; the stops with numbers; a small legend at the bottom right (land / sea / supposed).
  - Today's borders: a `--accent` 1.1 px dashed `5 3` mesh at 0.85 opacity, drawn over the ancient map; with base "Today", territories and the ancient layers are hidden, and the caption "Today's borders and cities · blue dashes" shows.
  - Top-left controls: a `seg` group "Map zoom" with − and + (`timeline.map.zoomOut` / `zoomIn`), and a `seg` group "Base map" with "Ancient" / "Today" (`aria-pressed`).
  - **Lens** (the inset over the Bible lands): 176×236 px (300×400 when maximised) at the top right, 10 px from the edges, magnification 67.5 px/° (94 when maximised), centred on lon 35.3 / lat 32.1. It is shown when `pxPerDegree` < 0.75 × magnification and ≥ 6. It redraws land, territories and places at its own scale, with a 1.2 px `--ink-2` frame and a title bar "Bible lands", the magnification ("×N") and a maximise / restore button; it has a close button, and the chip "Show the lens" brings it back. While the lens shows, the matching area of the main map is framed with a dashed rectangle.
  - World view (`pxPerDegree` < 6): no people dots and no lists of people; continent and ocean names instead (`timeline.map.world.*`).
  - Interactions: a plain wheel zooms ×1.25 / ×0.8 at the pointer (non-passive, `preventDefault`); drag pans (3 px threshold); a click on empty sea or land clears `pick`. Keyboard: the map container is focusable (`tabIndex=0`, label `timeline.map.canvasLabel`); arrows pan 40 px; + and − zoom.

- [ ] **Step 1: Write the failing tests:**

```tsx
it('zooms on plain wheel and prevents the page scroll', async () => {
   const onView = vi.fn(); renderCanvas({ onView });
   const wheel = new WheelEvent('wheel', { deltaY: -100, clientX: 450, clientY: 280, cancelable: true, bubbles: true });
   screen.getByRole('img', { name: /Map in/ }).parentElement!.dispatchEvent(wheel);
   expect(wheel.defaultPrevented).toBe(true);
   expect(onView.mock.calls.at(-1)![0].zoom).toBeCloseTo(1.875 * 1.25);
});
it('draws only the territories of the year, dashed when uncertain', () => {
   const { container } = renderCanvas({ year: -600 });
   expect(container.querySelectorAll('[data-territory]')).toHaveLength(3);
   expect(container.querySelector('[data-territory="judah-territory"]')).toHaveAttribute('stroke-dasharray', '5 3');
});
it('fetches today’s borders only when asked', async () => {
   const fetchSpy = vi.spyOn(globalThis, 'fetch'); renderCanvas({ layers: new Set([ 'terr', 'places', 'people' ]) });
   expect(fetchSpy.mock.calls.some(([ u ]) => String(u).includes('countries-110m'))).toBe(false);
});
it('shows the lens at the start view and hides it for the whole world', () => { /* start view → 'Bible lands' visible; ZOOM_MIN → not */ });
```

- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement.** The `world-atlas` JSON is never imported as a module (that would inline it into a chunk); only `?url` is allowed. Add the T3 keys of Appendix B.
- [ ] **Step 4: Run** the tests and `npm run build && npm run size`. Expected: PASS; `geo-vendor` and the map chunks ≤ 25 KB gz each.

### Task 3.3: Time bar, playback and side panels

**Files:**
- Create: `src/pages/timeline/map/TimeScrubber.tsx`, `usePlayback.ts`, `MapSidePanels.tsx`, `PeoplePicker.tsx`
- Modify: `src/pages/timeline/map/MapView.tsx`
- Test: `src/pages/timeline/map/MapView.test.tsx`, `src/pages/timeline/map/usePlayback.test.ts`

**Interfaces:**
- Produces: `usePlayback(options: { year: number; setYear(y: number): void; speed: 0.5 | 1 | 2 | 4; yearsPer2px(year: number): number }): { playing: boolean; toggle(): void; stop(): void }`, `TimeScrubber(props: { year; onYear(y): void; powers: Group[]; selected: Person | null; eras: TimelineEvent[] })`, `PeoplePicker(props: { open: boolean; onClose(): void; people: Person[]; level: 0 | 1 | 2; hidden: ReadonlySet<string>; extra: ReadonlySet<string>; onChange(next: { level; hidden; extra }): void })`, `MapView(props: TimelineViewProps)`.

  From the prototype:
  - **Time panel** (padding 12×14×8): a primary "Play" / "Pause" button (34 px); while playing, a `seg` group "Speed" with 0.5×, 1×, 2×, 4×; buttons −50, −5, +5, +50 (34 px, `aria-label` "Back 50 years"…); the year in serif 26 px; the era name; the caption `timeline.map.timeHint`. Then the **scrubber**: SVG 900×96, axis `x0` 16, width 868 over −4025…100 (era-weighted, no zones); era bands (alternate `--viz-grid`, y 20, h 58, names at y 32, the current era in `--ink`); power bars (Bible kingdoms at y 39 / 47, 6 px; world powers at y 56, 8 px; the active ones at opacity 1 with a 1 px `--ink` stroke, others 0.55); the selected person's life at y 68, 4 px `--select`, with the name; the axis line at y 78 with ticks every ≥ 40 px (labels at y 93); the year handle: a 2 px `--accent` line from 18 to 82 and a 76×17 `--accent` flag with the year in `--on-accent`. It is a `role="slider"`; pointer down and drag set the year; a plain wheel over it changes the year by 4 px of axis per notch (`preventDefault`, playback stopped). A caption below explains the bars.
  - **Playback**: an interval of `round(90 / speed)` ms; each tick advances the year by the years covered by 2 px of the scrubber (at least 1); it stops at 100. Play from ≥ 99 restarts at −2100. Changing speed restarts the timer. Reduced motion does not change playback (it is user-started).
  - **Panels below the map**: "On the scene in <year>" (count; groups by top-level region in the order of `core.regions`; chips with the role colour, name, `where` when it differs from the group, pressed when selected; a click selects; empty → `timeline.map.hereEmpty`) and "Events of these years" (`eventsNear`, rows with name, date, region and a "now" badge; empty → `timeline.map.noEvents`).
  - **Side column** (flex 1 1 290 px, max 360 px): **People to show** (count; importance chips "Main only", "Main and secondary" (default), "All" (loads `people-minor`); the button "Choose people…" (`aria-haspopup="dialog"`) and a note when the choice is custom); "Layers" chips (Territories, Fixed places, Cities that no longer exist, People, Today's borders, Today's cities; the last two are forced on, with a title, under base "Today"); the zoom note (`N places visible at this zoom`, today's cities, the world-view hint, gone places). **Pick box** (when a place or territory is picked): kind eyebrow, Close, the name with a swatch (hollow / dashed for gone or uncertain), "In <year>: <status>" (`timeline.map.status.*`), a `dl` (when, region or group, today, ended), and for a territory with `divisions`: "Internal divisions" badges and the button "Show the divisions" / "Back to the whole map" (opens the divisions, fits the view to the bbox at 0.8, and sets the year to `lo + 20` when the year is outside the territory). Then `EntryCard` details through a `Disclosure` "Sources". **Route of <person>** (when selected): Close; life · number of moves; "In <year>: <status>" in a `--select-soft` box; a `seg` "Journeys" / "Stops by region" when the person has journeys; the chip "All journeys together"; per journey a colour swatch button (opens a row of six colours: `--canon-letters`, `--canon-history`, `--canon-revelation`, `--canon-law`, `--canon-poetry`, `--ink`, saved in `localStorage['bibliamap-map-journey-colors']`, Decision 20), and a row button with title, date, total distance and days, and the split by way of travel; when open, the legs (number, from → to, a 20×6 line sample in the leg style, distance) and the selected leg's detail (from → to, way, distance, days, label, refs with "Read here" and "JW Library"). The caption `timeline.map.routeHint`. **Territories this year** (rows with swatch, name, divisions count, dates; `aria-current` for the picked one; a fold button "▸ All territories (N)" / "▾ Only this year's").
  - **People picker** (`Sheet side="center"`, `role="dialog"`, labelled, max width 900 px): a title with the count; a search box; the importance quick chips; groups per importance (sticky header, count, "all" / "none" buttons); a grid (`minmax(250px, 1fr)`) of checkbox rows with the role dot, name and dates; footer: the note `timeline.map.pickerNote`, "Show all", primary "Done". Esc and a click outside close it. The choice is saved in `localStorage['bibliamap-map-people']`.

- [ ] **Step 1: Write the failing tests:**

```ts
// usePlayback.test.ts
it('plays at the chosen speed and stops at 100', () => {
   vi.useFakeTimers(); const setYear = vi.fn();
   const { result } = renderHook(() => usePlayback({ year: 96, setYear, speed: 2, yearsPer2px: () => 3 }));
   act(() => result.current.toggle()); act(() => vi.advanceTimersByTime(45));
   expect(setYear).toHaveBeenLastCalledWith(99);
});
it('restarts from 2101 B.C.E. when played at the end', () => { /* year 99 → toggle → setYear(-2100) first */ });
```

```tsx
// MapView.test.tsx
it('moves the year with the step buttons and the scrubber keys', async () => {
   renderView('/timeline/map?year=-600');
   await user.click(await screen.findByRole('button', { name: 'Forward 5 years' }));
   expect(window.location.search).toContain('year=-595');
   const slider = screen.getByRole('slider', { name: /Year/ }); slider.focus(); await user.keyboard('{PageDown}');
   expect(window.location.search).toContain('year=-645');
});
it('changes the year on wheel over the time bar without scrolling', () => { /* wheel deltaY 100 on slider → defaultPrevented, year increases */ });
it('selects a person on the scene and shows their route', async () => {
   renderView('/timeline/map?year=55');
   await user.click(await screen.findByRole('button', { name: /^Paul/ }));
   expect(await screen.findByText('Route of')).toBeInTheDocument();
   expect(screen.getByRole('button', { name: /From Caesarea to Ephesus/ })).toBeInTheDocument();
});
it('opens the people picker as a dialog and closes it with Escape', async () => {
   renderView('/timeline/map');
   await user.click(await screen.findByRole('button', { name: 'Choose people…' }));
   expect(screen.getByRole('dialog', { name: 'Choose the people to show' })).toBeInTheDocument();
   await user.keyboard('{Escape}');
   expect(screen.queryByRole('dialog')).toBeNull();
});
it('loads people-minor only for the All level', async () => {
   const { requests } = mockTimelineFetch(); renderView('/timeline/map');
   await user.click(await screen.findByRole('button', { name: 'All' }));
   await waitFor(() => expect(requests).toContain('all/people-minor.json'));
});
```

- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement.** Add the remaining T3 keys.
- [ ] **Step 4: Run** the tests. Expected: PASS.

### Task 3.4: Map e2e and finish

**Files:**
- Create: `e2e/timeline-map.spec.ts`

- [ ] **Step 1: Write** the spec: a plain wheel over the map changes the view note to "Zoom …" and does not scroll the page (`scrollY` unchanged); a wheel over the time bar changes the year; "Today" turns on today's borders (a request for `countries-110m` is seen); `?pick=place:jerusalem` opens the pick box; "Enlarge the map" hides the side column.
- [ ] **Step 2: Finish** as in Task 1.4 Step 2, with `e2e/timeline-map.spec.ts`.

---

# Track T4: Family tree

Prototype: `Genealogy.dc.html` (template 20–195, logic 196–563). Contract: §6.1 Lineage, §6.3 parents / ancestors / children / descendants / spouses / relations, §9 Genealogy.

**Files owned:** `src/pages/timeline/genealogy/**`, `e2e/timeline-genealogy.spec.ts`, block `timeline.genealogy.*`.

**URL:** `sel` (person), `line` (lineage id).

**Off-screen rule:** after layout, only nodes, pills and labels whose box lies inside the viewport (from the pan-zoom view, plus a 200 px margin) are rendered, and only links with at least one end inside it. Levels and collapsed runs keep the tree at most a few hundred nodes even with 3,000 people.

**Text alternative:** the canvas `aria-label` = `timeline.genealogy.takeaway` (selected person, numbers of ancestors and descendants shown). The side panel lists every parent, ancestor, spouse, child and descendant as buttons, and these are the keyboard path through the tree. `ChartTable`: person, generation, linked to, kind of link.

### Task 4.1: Tree layout (pure)

**Files:**
- Create: `src/pages/timeline/genealogy/treeLayout.ts`
- Test: `src/pages/timeline/genealogy/treeLayout.test.ts`

**Interfaces:**
- Produces:

```ts
export type Highlight = 'anc' | 'desc' | 'both';
export type Level = 0 | 1 | 2;      // 0 main only, 1 main and secondary, 2 all
export interface TreeNode { id: string; person: Person; row: number; lane: number; x: number; y: number; onTimeline: boolean; lit: boolean }
export interface TreeLink { from: string; to: string; kind: DescentKind; via: 'parent' | 'ancestor'; d: string; dash: string; lit: boolean }
export interface TreePill { id: string; x: number; y: number; w: number; label: string; kind: 'gap' | 'hidden' | 'close'; run: string[] }
export interface TreeLayout { width: number; height: number; rowH: number; colW: number; nodes: TreeNode[]; links: TreeLink[]; pills: TreePill[]; spouses: Array<{ a: string; b: string; d: string }> }
export function treeLayout(people: ReadonlyMap<string, Person>, options: { selected: string; level: Level; highlight: Highlight; line: Lineage | null; open: ReadonlySet<string> }): TreeLayout;
export function fitZoom(layout: TreeLayout, viewport: { w: number; h: number }): { fit: number; min: number; max: number };
```

  Values: `width` = max(800, 30 + lanes × 104); `colW` = clamp((width − 30) / lanes, 84, 150); `rowH` = 24 when the deepest row > 44, 27 when > 34, else 30; top padding 26; `height` = 26 + maxRow × rowH + 30; x = 16 + (lane − minLane) × colW; y = 26 + row × rowH. One row per generation, top to bottom. A node is a circle (r 4.5; 6 when selected), hollow for `sex: 'female'` (1.8 px stroke, 2.8 selected), filled in `paletteVar(person.color)` otherwise, `--ink-3` when the person is not on the timeline (no `born`, `died` or periods). Links are smooth cubic curves: `kind: 'blood'` solid, `legal` dashed `3 2`; an `ancestors` link carries a "⋯" gap pill (dashed for legal). People below the level form runs between shown people; a run collapses into a pill "N hidden generations" (click opens; open runs show a "−N" pill that closes them). Spouses on the same row and at most two lanes apart are joined by a `--gilt` ring pair, and by an arc when someone sits between them. `line` lights the lineage path; otherwise `highlight` lights ancestors, descendants or both of the selected person. `fitZoom`: fit = min(1, vw / width, vh / height); min = max(0.08, fit × 0.35); max = 3.

- [ ] **Step 1: Write the failing tests:**

```ts
it('lays out generations and lanes with the prototype measures', () => {
   const l = treeLayout(people, { selected: 'obed', level: 2, highlight: 'anc', line: null, open: new Set() });
   expect(l.rowH).toBe(30); expect(l.width).toBe(800);
   expect(l.nodes.find((n) => n.id === 'obed')!.row).toBeGreaterThan(l.nodes.find((n) => n.id === 'boaz')!.row);
});
it('draws legal links dashed', () => {
   const l = treeLayout(people, { selected: 'obed', level: 2, highlight: 'anc', line: null, open: new Set() });
   expect(l.links.find((k) => k.from === 'mahlon' && k.to === 'obed')).toMatchObject({ kind: 'legal', dash: '3 2' });
   expect(l.links.find((k) => k.from === 'boaz' && k.to === 'obed')).toMatchObject({ kind: 'blood', dash: 'none' });
});
it('marks descent across unrecorded generations with a gap pill', () => {
   const l = treeLayout(people, { selected: 'paul', level: 2, highlight: 'anc', line: null, open: new Set() });
   expect(l.pills.some((p) => p.kind === 'gap' && p.label === '⋯')).toBe(true);
});
it('lights a named lineage', () => {
   const l = treeLayout(people, { selected: 'paul', level: 2, highlight: 'anc', line: lineage, open: new Set() });
   expect(l.nodes.filter((n) => n.lit).map((n) => n.id)).toEqual([ 'abraham', 'paul' ]);
});
it('collapses people below the level into a hidden-generations pill', () => { /* level 0 with minor chain → kind 'hidden', label '2 hidden generations' */ });
it('computes the zoom limits', () => { expect(fitZoom(layout, { w: 800, h: 700 })).toEqual({ fit: 1, min: 0.35, max: 3 }); });
```

- [ ] **Step 2: Run** `npm run test -- src/pages/timeline/genealogy`. Expected: FAIL.
- [ ] **Step 3: Implement.** Lane assignment: an in-order walk of the lit tree (ancestors to the left of the selected person in order of `parents`, descendants under them), so that siblings are adjacent.
- [ ] **Step 4: Run** the tests. Expected: PASS.

### Task 4.2: Canvas, filters and panels

**Files:**
- Create: `src/pages/timeline/genealogy/TreeCanvas.tsx`, `GenealogyPanels.tsx`, `genealogy.css`
- Modify: `src/pages/timeline/genealogy/GenealogyView.tsx`
- Test: `src/pages/timeline/genealogy/GenealogyView.test.tsx`

**Interfaces:**
- Produces: `GenealogyView(props: TimelineViewProps)`.

  From the prototype:
  - The view loads `FIRST_FILES.genealogy` (people-minor first, contract §9) and `research/index.json` when idle.
  - **Filters panel** (padding 12×18×14): `Disclosure` "Show" (open by default here, because these are the main filters of the view) with the level chips "Main only", "Main and secondary" (default), "All", and the mini button "Close the opened generations" when any run is open; `Disclosure` "Light up" with "Ancestors", "Descendants", "Both"; the count of people shown on the right; below a rule, `Disclosure` "Cases to check" (closed): groups "Named lines" (one chip per `core.lineages`, which sets `line`) and "Ties by law" (people with a `legal` parent or ancestor link: the first 6 chips, then "+N more" / "Fewer").
  - **Selected strip** (`--select-soft`, radius 12): a 4×24 `--select` bar, the name in serif 20 px and the line note (`timeline.genealogy.lineNote.*`).
  - **View bar**: −, the zoom in % (min-width 48 px), +, "Whole tree", "Centre on the selected person", and the caption `timeline.genealogy.hint`.
  - **Canvas** (well, padding 10): height = clamp(window.innerHeight − 28, 380, 960) px; it can zoom out past "Whole tree" down to `min` and keeps the tree centred when smaller than the box; plain wheel zooms ×1.25 at the pointer (`usePanZoom`); drag pans; keyboard as `usePanZoom`. A click on a node selects it; a double-click on a name below an open run closes the run; a click on a pill opens or closes its run. Labels are SVG text that stays at least 8.5 px on screen.
  - **Legend**: solid = child by blood; dashed = child by law (adoption, levirate, son-in-law); solid with "⋯" = blood descendant, generations between not recorded; dashed with "⋯" = descendant by law. Caption: one row per generation; colour of the dot = who they were (as in Regions); grey = not yet on the timeline.
  - **Side column** (flex 1 1 300 px, max 360 px): **Selected** (role-colour dot, name, life · importance, counts of ancestors / descendants; `ResearchCards` (the first one in full, the rest as titles); links "See in the timeline" (`/timeline/regions?sel=`) or the caption "Not yet on the timeline.", and "All research"; "Child or descendant of" rows (a 24 px line sample, solid or dashed, with "⋯" for an ancestor link; name; kind text; label); "Spouse" chips; "Children and descendants" rows; `EntryCard` details (sources, review mark, unverified links) in a `Disclosure` "Sources"); **Special ties** (gilt-soft cards with the link `label`s of `parents`, `children`, `relations`); **Passages** (`PassagesPanel`, cap 4, with "Show all").

- [ ] **Step 1: Write the failing tests:**

```tsx
it('opens on the person in the URL, after loading people-minor', async () => {
   const { requests } = mockTimelineFetch(); renderView('/timeline/genealogy?sel=obed');
   expect(await screen.findByText('Child or descendant of')).toBeInTheDocument();
   expect(requests).toContain('all/people-minor.json');
   expect(screen.getByRole('button', { name: /Mahlon.*by law/ })).toBeInTheDocument();
});
it('zooms with the buttons and keeps the label in percent', async () => {
   renderView('/timeline/genealogy?sel=paul');
   await user.click(await screen.findByRole('button', { name: 'Zoom in' }));
   expect(screen.getByText('125%')).toBeInTheDocument();
});
it('lights a named line from the cases', async () => {
   renderView('/timeline/genealogy?sel=paul');
   await user.click(await screen.findByRole('button', { name: 'Cases to check' }));
   await user.click(screen.getByRole('button', { name: /Abraham to Paul/ }));
   expect(window.location.search).toContain('line=abraham-to-paul');
});
```

- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement.** Add the T4 keys of Appendix B.
- [ ] **Step 4: Run** the tests. Expected: PASS.

### Task 4.3: Genealogy e2e and finish

**Files:**
- Create: `e2e/timeline-genealogy.spec.ts`

- [ ] **Step 1: Write** the spec: a plain wheel over the canvas changes the zoom label and does not scroll the page; "Whole tree" restores the fit zoom; ←/→ on the focused canvas pan it; selecting a parent in the side list updates `sel`.
- [ ] **Step 2: Finish** as in Task 1.4 Step 2, with `e2e/timeline-genealogy.spec.ts`.

---

# Track T5: Time spiral

Prototype: `Spiral.dc.html` (template 20–159, logic 160–376). Contract: §9 Spiral.

**Files owned:** `src/pages/timeline/spiral/**`, `e2e/timeline-spiral.spec.ts`, block `timeline.spiral.*`.

**URL:** `era` (era id), `pin` (chapter id).

**Off-screen rule:** the whole spiral is always in view (fixed 860×800 viewBox). The 1,189 chapter marks are drawn as one `<path>` per book colour, not one element per chapter, and hits use a grid index of 8 px cells (`createHitGrid`) for hover and click. No minor file is loaded.

**Text alternative:** `aria-label` = `timeline.spiral.takeaway` (era and the highlighted chapter). The era list and the chapter panel's ‹ › buttons are the keyboard path. `ChartTable`: chapter, written, era.

### Task 5.1: Spiral geometry (pure)

**Files:**
- Create: `src/pages/timeline/spiral/spiralGeometry.ts`
- Test: `src/pages/timeline/spiral/spiralGeometry.test.ts`

**Interfaces:**
- Produces:

```ts
export const SPIRAL = { W: 860, H: 800, CX: 430, CY: 420, R0: 50, R1: 310, TURNS: 2.5, SLOTS: 7 } as const;
export function spiralT(year: number | null, main: (year: number) => number): number | null;  // main = era-weighted fraction 0…1
export function spiralFutureT(order: number | null): number;
export function spiralPoint(t: number, offset?: number): [ number, number ];
export function spiralArc(t1: number, t2: number, offset?: number): string;
export function createHitGrid<T>(cell: number): { add(x: number, y: number, item: T): void; nearest(x: number, y: number, radius: number): T | null };
```

  Values: `t` = main fraction for years ≤ 100; `1 + 0.03 × (y − 100) / 1770` for the gap; `1.03 + 0.08 × (y − 1870) / 180` for 1870–2050; `1.11` after. Future: `1.11 + 0.06 × (k + 0.7) / (SLOTS + 1.4)`. Radius `R0 + (R1 − R0) × t`; angle `−π/2 + 2π × TURNS × (t − 1)`. Arcs are polylines with `max(2, ceil((t2 − t1) × TURNS × 90))` steps. The `main` function is `createTimeScale` for the main zone over a width of 1 (era-weighted), so the spiral shares the axis of the other views.

- [ ] **Step 1: Write the failing tests:**

```ts
it('starts at the centre and ends at the top', () => {
   expect(spiralPoint(1).map(Math.round)).toEqual([ 430, 110 ]);
   expect(spiralPoint(0).map(Math.round)).toEqual([ 430, 470 ]);
});
it('maps the zones after the main axis', () => {
   expect(spiralT(1870, mainFn)).toBeCloseTo(1.03); expect(spiralT(2050, mainFn)).toBeCloseTo(1.11);
   expect(spiralFutureT(1)).toBeCloseTo(1.11 + 0.06 * 0.7 / 8.4);
});
it('finds the nearest mark in the hit grid', () => {
   const g = createHitGrid<string>(8); g.add(10, 10, 'a'); g.add(30, 30, 'b');
   expect(g.nearest(12, 11, 5)).toBe('a'); expect(g.nearest(20, 20, 3)).toBeNull();
});
```

- [ ] **Step 2: Run** `npm run test -- src/pages/timeline/spiral`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the tests. Expected: PASS.

### Task 5.2: Spiral chart, panels, e2e and finish

**Files:**
- Create: `src/pages/timeline/spiral/SpiralChart.tsx`, `SpiralPanels.tsx`, `spiral.css`, `e2e/timeline-spiral.spec.ts`
- Modify: `src/pages/timeline/spiral/SpiralView.tsx`
- Test: `src/pages/timeline/spiral/SpiralView.test.tsx`

**Interfaces:**
- Produces: `SpiralView(props: TimelineViewProps)`.

  From the prototype:
  - **Spiral** (well, flex 3 1 640 px): zone bands (`--zone-modern` 1.03–1.11 and `--zone-gap` 1–1.03 and 1.11–1.17 as 44 px strokes); era bands as 84 px strokes along the spiral (selected era `--accent` at 0.2, others `--ink-3` at 0.11 / 0.05 alternating), clickable (select the era); the guide line; people arcs (with "People" on) as thin arcs offset outward, `--ink-2`, hover → hover card with the name and life, click → pin (a second click unpins); chapter marks by `writtenFrom` (as in Main), coloured by `chapterColor`, the hit radius 4.5; events as diamonds; fulfilments of prophecies as gilt marks; for the highlighted chapter, numbered chords to each refersTo landing (`--ink-2`, dashed when forward) and its numbers on the spiral. Labels only where there is room (`createLabelBoxes`): books with the most chapters first, then major events, eras, years. The hover card shows only while hovering (chapter name, written date, writer, prophecies).
  - **Legend** under the spiral: the three mark shapes, the section colours with shades, event, prophecy fulfilment, person (hover for the name, click to pin).
  - **Side column** (flex 1 1 270 px, max 330 px): "Labels on the spiral" chips (Books, Events, People, Eras, Years; all on except People) with the caption `timeline.spiral.labelsNote`; "Eras" list (row buttons, `aria-pressed`, name, dates, "N ch.").
  - **Below**: **Era summary** ("Era N of M", the name, dates · span; "Books written in this era" badges with counts, or `timeline.spiral.noBooks`; "Events" (118 px date column); "Who was alive"; links "Open the era in Regions and people" (`/timeline/regions?win=…`) and "Open in Written → refers to" (`/timeline?win=…`)); **Chapter** (the highlighted chapter: colour bar, name, `ReviewMark`, badges "written <date>" and the dating kind, `dl` writer and place, the "Refers to" rows numbered as on the spiral (128 px column), the note for `refersState`, "Prophecies of the chapter", source, links to BibliaMap, JW Library, the research).
  - Default: the era that contains the most chapters; the highlighted chapter is the pinned one, else the hovered one, else the first chapter of the era.

- [ ] **Step 1: Write the failing tests** (`SpiralView.test.tsx`):

```tsx
it('selects an era from the list and shows its summary', async () => {
   renderView('/timeline/spiral');
   await user.click(await screen.findByRole('button', { name: /Exile/ }));
   expect(window.location.search).toContain('era=era-exile');
   expect(screen.getByRole('heading', { name: 'Exile' })).toBeInTheDocument();
});
it('turns the people arcs on and shows a name only on hover', async () => { /* click 'People' chip → hover arc → tooltip 'Daniel' → click → tooltip gone */ });
it('never loads a minor file', async () => {
   const { requests } = mockTimelineFetch(); renderView('/timeline/spiral');
   await screen.findByRole('heading', { level: 1 });
   expect(requests.some((r) => r.includes('-minor'))).toBe(false);
});
```

- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement.** Add the T5 keys of Appendix B. Write `e2e/timeline-spiral.spec.ts`: a plain wheel scrolls the page; the era list is reachable by Tab and Enter selects an era; the `ChartTable` opens.
- [ ] **Step 4: Run** the tests. Expected: PASS.
- [ ] **Step 5: Finish** as in Task 1.4 Step 2, with `e2e/timeline-spiral.spec.ts`.

---

# Track T6: Prophecies

Prototype: `Prophecies.dc.html` (template 35–277, logic 278–778). Contract: §6.5, §8 "Prophecies and fulfilments", the extended axis of `data-model.md` §7, §9 Prophecies.

**Files owned:** `src/pages/timeline/prophecies/**`, `e2e/timeline-prophecies.spec.ts`, block `timeline.prophecies.*`.

**URL:** `sel` (prophecy id, or a fulfilment id that is resolved to its prophecy), `mode` (`conv`; absent = fan), `year` (convergence year), `win`.

**Wheel (Decision 4):** the fan and the canonical band follow the time-chart rule: a plain wheel scrolls the page; Ctrl/⌘ + wheel zooms. This differs from the prototype and is for the owner to confirm.

**Data note (Contract defect 2):** besides its §9 files, the view loads `people.json` when idle, to name chapter writers in the band's hover card. Until it is loaded, the card shows `writersLabel` or nothing.

**Off-screen rule:** the fan draws one prophecy (or the hits of one year). The band draws the chapters inside its index window. The list is a `VirtualList` (row 52 px, max height 520 px).

**Text alternative:** fan `aria-label` = `timeline.prophecies.takeaway` (prophecy, number of fulfilments per zone). Band `aria-label` = `timeline.prophecies.bandAlt`. `ChartTable`s: fulfilments (kind, label, when, zone, extends) and chapters in the band window (chapter, written).

### Task 6.1: Fan and band layout (pure)

**Files:**
- Create: `src/pages/timeline/prophecies/fanLayout.ts`
- Test: `src/pages/timeline/prophecies/fanLayout.test.ts`

**Interfaces:**
- Produces:

```ts
export const FAN = { W: 1100, X0: 20, AW: 1070, GAP: 40, MODERN: 200, FUTURE: 140, FOLDED: 9, FOLDED_ONE: 14, Y_ORIGIN: 74, Y_LAND: 284, CHAIN_TOP: 46, CHAIN_ROW: 18 } as const;
export function fanWidths(modern: number, future: number): ZoneWidths;   // folded zones become 9 or 14 px strips; gap 0 when both are folded
export function fanHeight(mode: 'fan' | 'conv', fulfilments: number): number;  // fan: 284 + 46 + 6 + n × 18; conv: 284 + 66
export function landingYear(f: Fulfilment): number | null;   // start, or the end when the period crosses into another zone (data-model §7)
export function convergenceYears(prophecies: readonly Prophecy[]): number[];   // landing years shared by ≥ 2 fulfilments, sorted
export function fulfilmentStyle(kind: FulfilmentKind): { width: number; dash: string; glyph: 'dot' | 'ring' | 'big' | 'diamondOpen' | 'diamond' };
export const BAND = { W: 1100, H: 330, GUTTER: 150, BW: 880, BY: 26, BH: 26, FY: 86, FHT: 226 } as const;
export function bandPoint(index: number, written: When | null, window: [ number, number ], main: (y: number) => number): [ number, number ] | null;
```

  `fulfilmentStyle`: literal 1.6 / none / dot; partial 1.1 / none / ring; major 2.2 / none / big; type 1.2 / `4 3` / diamondOpen; antitype 1.6 / none / diamond (the Main legend uses the same glyphs). `bandPoint`: x = GUTTER + (index − w0) / (w1 − w0) × BW, y = FY + `main(year)` × FHT for the chapter's `whenMid(written)`; `null` when `written` is null.

- [ ] **Step 1: Write the failing tests:**

```ts
it('folds the zones like the prototype', () => {
   expect(fanWidths(0, 0)).toEqual({ gap: 0, modern: 9, future: 9 });
   expect(fanWidths(0, 140)).toEqual({ gap: 40, modern: 14, future: 140 });
   expect(fanHeight('fan', 5)).toBe(426); expect(fanHeight('conv', 5)).toBe(350);
});
it('lands a zone-crossing period on its end', () => {
   expect(landingYear({ ...ful, when: span(-606, 1914), zone: 'main', zoneEnd: 'modern' })).toBe(1914);
   expect(landingYear({ ...ful, when: instant(-606), zone: 'main', zoneEnd: null })).toBe(-606);
});
it('lists convergence years', () => { expect(convergenceYears(store.prophecies())).toEqual([ -606 ]); });
it('drops undated chapters from the band', () => { expect(bandPoint(3, null, [ 0, 7 ], mainFn)).toBeNull(); });
```

- [ ] **Step 2: Run** `npm run test -- src/pages/timeline/prophecies`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the tests. Expected: PASS.

### Task 6.2: Fan, list, chain and canonical band

**Files:**
- Create: `src/pages/timeline/prophecies/FanChart.tsx`, `ProphecyList.tsx`, `CanonBand.tsx`, `prophecies.css`
- Modify: `src/pages/timeline/prophecies/PropheciesView.tsx`
- Test: `src/pages/timeline/prophecies/PropheciesView.test.tsx`

**Interfaces:**
- Produces: `PropheciesView(props: TimelineViewProps)`. `TimelineGate.isEmpty` = no prophecy in the set.

  From the prototype:
  - **Header**: title "Prophecies and fulfilments", the description and the stat `timeline.prophecies.stat` (N prophecies, M fulfilments).
  - **Fan well** (padding 14×14×8), at full width and first: a `seg` "Fan of one prophecy" / "Convergence on a year"; on the right "Show" with mini toggles "Modern era" and "Future" (fold to a strip / open at 200 / 140). In fan mode: the reference eyebrow, the title (serif 22 px) and the subtitle. In convergence mode: "Converges on" year chips (`convergenceYears`, plus 1914 when present) and a note. Then the **period strip** row: `PeriodStrip` + − / + / "All" (`ZoomBar` subset), then the hover note and the caption `timeline.prophecies.zoomHint`, then the SVG directly. Fan SVG (1100 × `fanHeight`): era bands, zone bands and `ZoneHandles` on the modern and future left edges (modern 0–340, def 200; future 0–260, def 140; snap 26; 0 = folded); the origin gilt diamond at `Y_ORIGIN` over the prophecy's `spoken` year (a prophecy with `spoken: null`, possible in `checked`, draws no origin and shows `timeline.prophecies.spokenNotVerified`); curves from the origin to each landing on the axis at `Y_LAND`, styled by kind; fulfilment glyphs; a span bar per period fulfilment, crossing the gap dashed `2 3`; `type` fulfilments dated before the prophecy drawn to the left with the badge "before it was written"; the chain rows under the axis (`CHAIN_TOP` + n × `CHAIN_ROW`) with the label, kind and date and an arrow from the fulfilment it `extends`. A click on a fulfilment isolates it (others dim to 0.15); a second click releases. The hover card (only while hovered) shows the event title, the date, the prophecy and the hint. In convergence mode, every fulfilment landing in the chosen year is drawn from its own prophecy's origin.
  - **List panel** (flex 2 1 340 px): "Prophecies N"; "Kind" chips (the five kinds with their glyphs); "Fulfilled in" chips (Bible times, Modern era, Future); column heads "Prophecy" and "Bible · modern · future"; a `VirtualList` of row buttons (`aria-pressed`) with the title, sub (chapter · N fulfilments · zones) and a 176×18 strip of glyphs on a mini axis.
  - **Chain panel** (fan mode, flex 3 1 560 px): "Chain of fulfilments" with the note; cards per fulfilment (`aria-pressed`) with glyph, kind, label, date, badges "confidence …", "alternative dating", `ReviewMark`, "before it was written", linked by "→" when one extends the previous; a `dl` chapter and source; `ResearchCards`; "Open <chapter>" links (BibliaMap, JW Library); "Go to" links (Written → refers to with `pin`, Map with the year). **Convergence panel** (conv mode): "Converge on <year>" with the count and row buttons (glyph, chapter abbreviation in the book colour, title, kind · label, date); empty → `timeline.prophecies.convEmpty`.
  - **Canonical band** (well, last): title "When each chapter was written", the description, the `ZoomBar` (−, ‹, label "All books" / "<book> 3–12", ›, +, "All") with the caption `timeline.prophecies.bandHint` (no "wheel = zoom"), the band note, then the SVG 1100×330: a gutter of 150 with year labels; book columns (alternate background at y 24, h 52) with names when they fit; one mark per chapter at `bandPoint` in `chapterColor`; prophecy chapters with a gilt ring; hover (only while hovering) → card with chapter, date, writers (when `people.json` is loaded), its prophecies and the hint; a click on a chapter with prophecies selects the first one, and further clicks cycle through them. The caption under the band: `timeline.prophecies.bandCaption`. Drag pans the band's index window when zoomed; Ctrl/⌘ + wheel zooms it.

- [ ] **Step 1: Write the failing tests:**

```tsx
it('shows the fan of the prophecy in the URL', async () => {
   renderView('/timeline/prophecies?sel=statue-dream');
   expect(await screen.findByRole('heading', { name: /statue/i })).toBeInTheDocument();
   expect(screen.getAllByRole('button', { pressed: false, name: /antitype/i }).length).toBeGreaterThan(0);
});
it('resolves a fulfilment id to its prophecy', async () => {
   renderView('/timeline/prophecies?sel=statue-1914');
   expect(await screen.findByRole('heading', { name: /statue/i })).toBeInTheDocument();
});
it('switches to convergence on 607 B.C.E.', async () => {
   renderView('/timeline/prophecies');
   await user.click(await screen.findByRole('button', { name: 'Convergence on a year' }));
   await user.click(screen.getByRole('button', { name: '607 B.C.E.' }));
   expect(window.location.search).toContain('mode=conv'); expect(window.location.search).toContain('year=-606');
});
it('folds the future zone', async () => {
   renderView('/timeline/prophecies?sel=statue-dream');
   await user.click(await screen.findByRole('button', { name: 'Future' }));
   expect(screen.getByRole('separator', { name: /Future closed/ })).toBeInTheDocument();
});
it('shows the empty state in the checked set', async () => {
   renderView('/timeline/prophecies?set=checked');
   expect(await screen.findByText('Nothing verified here yet')).toBeInTheDocument();
});
```

- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement.** Add the T6 keys of Appendix B.
- [ ] **Step 4: Run** the tests. Expected: PASS.

### Task 6.3: Prophecies e2e and finish

**Files:**
- Create: `e2e/timeline-prophecies.spec.ts`

- [ ] **Step 1: Write** the spec: a plain wheel over the fan and over the band scrolls the page (zoom labels unchanged); the period strip is directly above the fan SVG; a click on a band chapter with a prophecy selects it (`sel=` in the URL).
- [ ] **Step 2: Finish** as in Task 1.4 Step 2, with `e2e/timeline-prophecies.spec.ts`.

---

# Track T7: Research

Prototype: `Research.dc.html`. Contract: §7, §15.1 (articles in `checked`), §9 Research.

**Files owned:** `src/pages/research/**`, `e2e/research.spec.ts`, block `research.*`.

**URL:** `/research`, `/research/<id>`; `?body=it|en|pt` chooses another existing body.

### Task 7.1: List and article body renderer

**Files:**
- Create: `src/pages/research/researchList.ts`, `src/pages/research/ArticleBody.tsx`
- Test: `src/pages/research/research.test.tsx`

**Interfaces:**
- Produces:

```ts
export type ResearchKindFilter = 'all' | 'chapter' | 'event' | 'person' | 'prophecy' | 'other';
export function articleKind(summary: ArticleSummary, index: ResearchIndex): Exclude<ResearchKindFilter, 'all'>;  // kind of about[0]; prophecy covers fulfilment
export function filterArticles(index: ResearchIndex, query: string, kind: ResearchKindFilter, locale: Locale): ArticleSummary[];   // title or summary, reader's language and en, case and accent insensitive
export function relatedArticles(index: ResearchIndex, id: string): ArticleSummary[];        // sharing at least one about id, newest first
export function pickBodyLang(summary: ArticleSummary, locale: Locale, requested: Lang | null): { lang: Lang; fallback: boolean };
export function ArticleBody(props: { blocks: readonly Block[]; params: RouteParams; lang: Lang }): React.ReactElement;
```

  `pickBodyLang`: a `requested` language that exists wins (no notice); otherwise the reader's language if it exists (no notice); otherwise the first of `it`, `en`, `pt` that exists, with `fallback: true` (contract §7). `ArticleBody` renders the block tree as React elements only, never with `dangerouslySetInnerHTML`: headings `h2`–`h4` with `id={anchor}`; paragraphs; `ul` / `ol start`; `blockquote`; `table` with `align` per column; `hr`; inlines `em`, `strong`, `code`, `br`; `link` → external `<a target="_blank" rel="noreferrer">` followed by the host in brackets; `entry` → `AppLink` to `entryHref(id, kind, params)`; `verse` → `AppLink` to `verseRangeHref(refs[0], params)`.

- [ ] **Step 1: Write the failing tests:**

```tsx
it('picks the body language with the contract fallback', () => {
   expect(pickBodyLang(withBodies('it'), 'en', null)).toEqual({ lang: 'it', fallback: true });
   expect(pickBodyLang(withBodies('it', 'en'), 'en', null)).toEqual({ lang: 'en', fallback: false });
   expect(pickBodyLang(withBodies('en', 'pt'), 'it', null)).toEqual({ lang: 'en', fallback: true });
   expect(pickBodyLang(withBodies('it', 'en'), 'en', 'it')).toEqual({ lang: 'it', fallback: false });
});
it('renders every block and inline type as text', () => {
   render(<ArticleBody blocks={fixtureBody.blocks} params={{}} lang="en" />);
   expect(screen.getByRole('heading', { level: 2 })).toHaveAttribute('id');
   expect(screen.getByRole('table')).toBeInTheDocument();
   expect(screen.getByRole('link', { name: 'Jer 25:11-12' })).toHaveAttribute('href', '/verse/jeremiah/25/11');
   expect(screen.getByRole('link', { name: /Jeremiah 25/ })).toHaveAttribute('href', '/timeline?pin=jeremiah-25');
   expect(screen.getByText('<b>not html</b>')).toBeInTheDocument();
});
it('filters by kind and query', () => {
   expect(filterArticles(index, '', 'person', 'en').map((a) => a.id)).toEqual([ 'abraham-dates' ]);
   expect(filterArticles(index, 'settant', 'all', 'it').map((a) => a.id)).toEqual([ 'seventy-years' ]);
});
```

  The fixture body holds a paragraph with the literal text `<b>not html</b>`.
- [ ] **Step 2: Run** `npm run test -- src/pages/research`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the tests. Expected: PASS.

### Task 7.2: Research page, e2e and finish

**Files:**
- Modify: `src/pages/research/ResearchPage.tsx`
- Create: `src/pages/research/research.css`, `e2e/research.spec.ts`
- Test: `src/pages/research/ResearchPage.test.tsx`

**Interfaces:**
- Produces: `ResearchPage(props: ResearchPageProps)`.

  From the prototype (`TimelineLayout view="research"`, eyebrow "Research", title "The research behind the timeline", description): the three-step strip "1 · Research — notes in Markdown", "2 · Data — validated entries", "3 · Site — the timeline, with a link to the research" (the file paths of the prototype are not shown, Decision 17). Then three columns:
  - **List** (flex 1 1 310 px, max 380 px): a search box (36 px); kind chips with counts (All, Chapters, Events, People, Prophecies, Other); a list (max height 820 px, `VirtualList` when > 200) of row buttons (`aria-pressed`) with a 4 px colour bar (the book colour for a chapter, else `--ink-3`), title, kind · updated date and the `ReviewMark`; the caption `research.listNote` (number shown of total).
  - **Article** (`article.panel`, padding 26×30×30): the language line (the body language; buttons for the other bodies, `?body=`); the fallback notice `research.notInYourLanguage` with the language shown; the title (`h1` is the page title, so the article title is `h2` in serif 28 px); the summary; `ArticleBody` (class `md`, `--measure` width); `UnverifiedLinksNote` (`checked`).
  - **Aside** (flex 1 1 230 px, max 300 px): "Details" (`dl`: id (mono), updated, review (`ReviewMark` or "Verified by …"), sources (`SourceList`)); "Open in the timeline" (a button per `about` id with its name from `index.entries` and `entryHref`); "Related research" (row buttons, or `research.noRelated`).
  - With no `articleId`, the newest article (`articles[0]`) is shown, and the URL stays `/research`. An unknown id shows `research.notFound` with a link to `/research`. `TimelineGate.isEmpty` = no article in the set.

- [ ] **Step 1: Write the failing tests:**

```tsx
it('opens an article and loads only its body', async () => {
   const { requests } = mockTimelineFetch(); renderPage('/research/seventy-years');
   expect(await screen.findByRole('heading', { level: 2, name: /Seventy years/ })).toBeInTheDocument();
   expect(requests).toContain('all/research/seventy-years.en.json');
   expect(requests).not.toContain('all/research/seventy-years.it.json');
});
it('says when the article is not in the reader’s language', async () => {
   renderPage('/research/abraham-dates');
   expect(await screen.findByText('This research is not yet available in English. It is shown in Italian.')).toBeInTheDocument();
});
it('shows the review mark on pending articles', async () => { renderPage('/research/abraham-dates'); expect(await screen.findByText('to be verified')).toBeInTheDocument(); });
it('checked set: hides pending articles and counts unverified links', async () => {
   renderPage('/research?set=checked');
   expect(await screen.findByText('1 link not yet verified')).toBeInTheDocument();
   expect(screen.queryByRole('button', { name: /Abraham/ })).toBeNull();
});
```

- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement.** Add the `research.*` keys of Appendix B. Write `e2e/research.spec.ts`: the list search narrows the rows; a related-entry link opens the timeline view with `pin` / `sel`; Tab reaches the body language buttons.
- [ ] **Step 4: Run** the tests. Expected: PASS.
- [ ] **Step 5: Finish** as in Task 1.4 Step 2, with `e2e/research.spec.ts`.

---

# Track T8: Review page (internal)

Owner requirement B (2026-12-04). Contract: §15.2 (checklists), §15.3 (review marks), §9 Review.

**Files owned:** `src/pages/timeline/review/**`, `e2e/timeline-review.spec.ts`, block `timeline.review.*`.

**URL:** `/timeline/review` (not in the navigation). `?list=<list>`, `?status=todo|pending|checked`, `?check=1` (needs check only) and `?q=` keep the filters. These are page-local params read with `URLSearchParams` (they are not in `ViewParam`).

**Off-screen rule:** each list is a virtualised table (row 40 px, viewport up to 70 vh, overscan 8); with thousands of rows, about 30 are in the DOM.

### Task 8.1: Marks state and the exported file (pure)

**Files:**
- Create: `src/pages/timeline/review/marks.ts`
- Test: `src/pages/timeline/review/marks.test.ts`

**Interfaces:**
- Produces:

```ts
export interface Marks { checked: string[]; unchecked: string[] }
export const MARKS_KEY = 'bibliamap-review-marks';
export const BY_KEY = 'bibliamap-review-by';
export function markId(item: ChecklistItem): string | null;          // null for todo; 'article:<entry>' for entryKind 'article'
export function toggleMark(marks: Marks, item: ChecklistItem): Marks; // pending: add to / remove from checked; checked: add to / remove from unchecked; todo: same object
export function effectiveStatus(item: ChecklistItem, marks: Marks): ChecklistStatus | 'markedChecked' | 'markedUnchecked';
export function pendingCount(marks: Marks): number;
export function loadMarks(): { marks: Marks; persistent: boolean };   // tolerant of missing, bad JSON or a throwing storage
export function saveMarks(marks: Marks): boolean;                      // false when storage throws
export function buildReviewMarks(marks: Marks, by: string, today: Date): ReviewMarks;  // throws on empty `by`
export function reviewMarksFileName(): 'review-marks.json';
```

  `buildReviewMarks`: `format: 'bibliamap-review-marks'`, `version: 1`, `by` trimmed, `date` = local `YYYY-MM-DD`, both lists de-duplicated and sorted byte-wise (`a < b`, not `localeCompare`). An id never appears in both lists (`toggleMark` keeps them apart).

- [ ] **Step 1: Write the failing tests:**

```ts
it('ticks pending, unticks checked, ignores todo', () => {
   let m: Marks = { checked: [], unchecked: [] };
   m = toggleMark(m, item('abraham', 'pending')); expect(m.checked).toEqual([ 'abraham' ]);
   m = toggleMark(m, item('abraham', 'pending')); expect(m.checked).toEqual([]);
   m = toggleMark(m, item('jeremiah', 'checked')); expect(m.unchecked).toEqual([ 'jeremiah' ]);
   const same = toggleMark(m, item('eve', 'todo')); expect(same).toBe(m);
});
it('names articles with the article: prefix', () => {
   expect(markId({ ...item('why-607', 'checked'), entry: 'seventy-years', entryKind: 'article' })).toBe('article:seventy-years');
});
it('builds the file of contract §15.3', () => {
   const file = buildReviewMarks({ checked: [ 'b', 'B', 'a' ], unchecked: [ 'z' ] }, ' owner ', new Date(2026, 11, 4));
   expect(file).toEqual({ format: 'bibliamap-review-marks', version: 1, by: 'owner', date: '2026-12-04', checked: [ 'B', 'a', 'b' ], unchecked: [ 'z' ] });
   expect(() => buildReviewMarks({ checked: [ 'a' ], unchecked: [] }, '  ', new Date())).toThrow();
});
it('keeps marks in memory when storage throws', () => {
   vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied'); });
   vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied'); });
   expect(loadMarks()).toEqual({ marks: { checked: [], unchecked: [] }, persistent: false });
   expect(saveMarks({ checked: [ 'a' ], unchecked: [] })).toBe(false);
});
it('survives bad JSON', () => { localStorage.setItem(MARKS_KEY, '{oops'); expect(loadMarks().marks).toEqual({ checked: [], unchecked: [] }); });
```

- [ ] **Step 2: Run** `npm run test -- src/pages/timeline/review`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the tests. Expected: PASS.

### Task 8.2: The review page

**Files:**
- Create: `src/pages/timeline/review/ReviewTable.tsx`, `ExportDialog.tsx`, `review.css`
- Modify: `src/pages/timeline/review/ReviewPage.tsx`
- Test: `src/pages/timeline/review/ReviewPage.test.tsx`

**Interfaces:**
- Consumes: Task 8.1, `loadTimelineManifest`, `loadChecklists`, `getTimelineStore('all', …)`, `EntryCard`, `Sheet`, `Tabs`, `useVirtualRows`, `verseRangeHref`, `verseRangeLabel`, `loadArticleBody`, `pickBodyLang`.
- Produces: `ReviewPage(props: TimelineViewProps)`.

  Behaviour:
  - On mount, it sets `<meta name="robots" content="noindex">` in `document.head` and removes it on unmount (nginx already sends `X-Robots-Tag: noindex` for the whole site). It is not in the navigation and has no `SetSwitch` (it always reads the `all` set).
  - It loads the manifest and `checklists.json` only. Opening a row loads the `all` set's files for that entry's kind: core for region, place, group or lineage; `people.json` (then `people-minor.json` through `resolve`) for a person; `events.json` for an event; `chapters.json` for a chapter; `prophecies.json` for a prophecy or fulfilment; `territories.json`, `journeys.json`; for an article, `research/index.json` and its body.
  - **Header**: `TimelineLayout` with `showSetSwitch={false}`, title `timeline.review.title`, description `timeline.review.description`. Then a summary of the overall counts (`checklists.counts`) and the line about the CLI (`timeline.review.cliNote`, with the command `bibliamap-timeline mark-checked` in `<code>`).
  - **Tabs**: one per list (`Tabs`, tablist label `timeline.review.lists`). The labels are `timeline.review.list.<list>` for the five expected lists, else the list name with its first letter upper-cased. Each tab shows its progress: "checked / total" and a bar of 6 px (checked in `--success`, pending in `--gilt`, todo in `--line`), with `role="progressbar"` (`aria-valuenow` = checked, `aria-valuemax` = total).
  - **Filters**: a search box (name in the reader's language and `en`, `what`, `kind`, id), status chips (All, To do, Pending, Checked; `aria-pressed`) and a "Needs check" toggle chip. The count shown is "N of M".
  - **Table** (`role="table"` with `role="row"` / `role="cell"` / `columnheader`, virtualised): name (reader's language, `en` fallback) with the id in mono under it; first reference (`verseRangeLabel` linked to `verseRangeHref`, `/read/…` for a whole chapter; empty when none); what (kind · what); needs check (a gilt "Needs check" badge); status (badge: To do / Pending / Checked / "Checked (not exported)" / "Unchecked (not exported)"); a tick box (`checkbox`, label "Verified: <name>"; checked for `checked` rows, for rows marked checked, and not for rows marked unchecked; disabled for `todo` with the title `timeline.review.todoTitle`); an "Open" button when the row has an entry.
  - **Open**: a `Sheet side="right"` with `EntryCard` (sources, links, review mark) of the resolved entry; for an article, the summary, its `ReviewMark`, a link to `/research/<id>` and the body (`ArticleBody` from Track 7 is not imported: show the title, summary and a link only). If the entry is not found, show `timeline.notShown`.
  - **Marks bar** (sticky at the bottom of the page): "N marks not exported" (`timeline.review.pendingMarks`), the warning `timeline.review.notPersistent` when storage is not available, the primary "Export" (disabled with 0 marks) and "Clear marks" (danger variant, with a confirm dialog; the one place where red is allowed).
  - **Export**: if no `by` is stored, `ExportDialog` (`Sheet side="center"`, labelled `timeline.review.byTitle`) asks for it with a text field (`timeline.review.byLabel`, required) and "Save and export"; the name is stored in `localStorage[BY_KEY]` and asked only once (a "Change" link beside the bar's "Export" lets the owner edit it). Then the page downloads `review-marks.json` (a `Blob` of `JSON.stringify(file, null, 2) + '\n'`, `application/json`, through a temporary `<a download>`). Marks stay until "Clear marks", so a lost download can be repeated.

- [ ] **Step 1: Write the failing tests:**

```tsx
it('shows a tab per list with progress', async () => {
   renderPage('/timeline/review');
   expect(await screen.findByRole('tab', { name: /People/ })).toBeInTheDocument();
   expect(screen.getByRole('tab', { name: /Prayers/ })).toBeInTheDocument();
   expect(screen.getAllByRole('progressbar')[0]).toHaveAttribute('aria-valuemax');
});
it('does not let a todo row be ticked', async () => {
   renderPage('/timeline/review?list=people');
   expect(await screen.findByRole('checkbox', { name: 'Verified: Eve' })).toBeDisabled();
});
it('ticks a pending row and counts the mark', async () => {
   renderPage('/timeline/review?list=people');
   await user.click(await screen.findByRole('checkbox', { name: 'Verified: Abraham' }));
   expect(screen.getByText('1 mark not exported')).toBeInTheDocument();
   expect(JSON.parse(localStorage.getItem(MARKS_KEY)!)).toEqual({ checked: [ 'abraham' ], unchecked: [] });
});
it('asks for the reviewer once and exports the file', async () => {
   const created: Blob[] = []; vi.stubGlobal('URL', { ...URL, createObjectURL: (b: Blob) => { created.push(b); return 'blob:x'; }, revokeObjectURL: vi.fn() });
   localStorage.setItem(MARKS_KEY, JSON.stringify({ checked: [ 'abraham' ], unchecked: [ 'jeremiah' ] }));
   renderPage('/timeline/review');
   await user.click(await screen.findByRole('button', { name: 'Export' }));
   await user.type(screen.getByRole('textbox', { name: 'Your name, written as reviewedBy' }), 'owner');
   await user.click(screen.getByRole('button', { name: 'Save and export' }));
   const file = JSON.parse(await created[0].text());
   expect(file).toMatchObject({ format: 'bibliamap-review-marks', version: 1, by: 'owner', checked: [ 'abraham' ], unchecked: [ 'jeremiah' ] });
   expect(localStorage.getItem(BY_KEY)).toBe('owner');
});
it('opens the entry card of a row', async () => {
   const { requests } = mockTimelineFetch(); renderPage('/timeline/review?list=places');
   await user.click((await screen.findAllByRole('button', { name: 'Open' }))[0]);
   expect(await screen.findByRole('dialog')).toHaveTextContent('Jerusalem');
   expect(requests).toContain('all/core.json'); expect(requests).not.toContain('all/people.json');
});
it('loads nothing but the manifest and the checklists at first', async () => {
   const { requests } = mockTimelineFetch(); renderPage('/timeline/review');
   await screen.findByRole('tab', { name: /People/ });
   expect(requests).toEqual([ 'manifest.json', 'checklists.json' ]);
});
it('sets noindex while open', async () => {
   const { unmount } = renderPage('/timeline/review');
   await waitFor(() => expect(document.head.querySelector('meta[name="robots"]')).toHaveAttribute('content', 'noindex'));
   unmount(); expect(document.head.querySelector('meta[name="robots"]')).toBeNull();
});
```

- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement.** Add the T8 keys (Appendix B, T8: English and Italian given).
- [ ] **Step 4: Run** the tests. Expected: PASS.

### Task 8.3: Review e2e and finish

**Files:**
- Create: `e2e/timeline-review.spec.ts`

- [ ] **Step 1: Write** the spec: tick a pending row, reload, and the mark is still counted; Export downloads `review-marks.json` (`page.waitForEvent('download')`, then check the name and the parsed content); the status filter "To do" shows only todo rows; Tab reaches the tick boxes and Space toggles one.
- [ ] **Step 2: Finish** as in Task 1.4 Step 2, with `e2e/timeline-review.spec.ts`.

---

## Appendix A: shared i18n keys (Sprint 0, Task 0.2)

`key` — English — Italian. Placeholders must match in both languages.

| Key | English | Italian |
| --- | --- | --- |
| `timeline.nav.group` | Timeline | Linea del tempo |
| `timeline.nav.research` | Research | Ricerche |
| `timeline.nav.views` | Timeline views | Viste della linea del tempo |
| `timeline.nav.toggle` | Show or hide the timeline views | Mostra o nascondi le viste |
| `timeline.eyebrow` | Timeline | Linea del tempo |
| `timeline.view.main.title` | Written → refers to | Scritto → riferito a |
| `timeline.view.main.description` | Above, when each chapter was written; below, the time it speaks of, with the names of the events just under the line. Hover over a chapter, or click an event or a year to see who speaks of it. | In alto quando fu scritto ogni capitolo; in basso il tempo di cui parla, con i nomi degli eventi subito sotto la linea. Passa sopra un capitolo, oppure clicca un evento o un anno per vedere chi ne parla. |
| `timeline.view.regions.title` | Regions and people | Regioni e personaggi |
| `timeline.view.regions.description` | Who was alive, where, and what was happening there. The year follows the mouse on the chart: a click pins it, another click releases it. Click any bar or name to open the card. The colour says who they were: king, prophet, priest… | Chi era vivo, dove, e cosa succedeva lì. L’anno segue il mouse sul grafico: un clic lo fissa, un altro clic lo sblocca. Tocca una barra o un nome, di chiunque, per aprire la scheda. Il colore dice chi era: re, profeta, sacerdote… |
| `timeline.view.map.title` | Map in time | Mappa nel tempo |
| `timeline.view.map.description` | Move through the years and watch the territories and the people change. Drag the map to move it; the mouse wheel or + and − zoom, out to the whole world. On the time bar under the map the wheel moves through the years. Click a person to see their route. | Scorri gli anni e guarda cambiare i territori e chi viveva dove. Trascina la mappa per spostarla, usa la rotella del mouse o + e − per lo zoom, fino a vedere tutto il mondo. Sulla barra del tempo sotto la mappa la rotella scorre gli anni. Clicca un personaggio per vederne il tragitto. |
| `timeline.view.genealogy.title` | Family tree | Albero genealogico |
| `timeline.view.genealogy.description` | Everyone whose family tie is recorded. Not every “son” is a son by blood: the line says whether the tie is by blood or by law, and whether generations are missing in between. | Tutti quelli di cui è registrata una parentela. Non ogni «figlio» è figlio di sangue: la linea dice se il legame è di sangue o per legge, e se in mezzo mancano generazioni. |
| `timeline.view.spiral.title` | Time spiral | Spirale del tempo |
| `timeline.view.spiral.description` | From the centre outwards: from Adam to the first century, then the modern era and the future. Each mark is a chapter, set on the year it was written. Click an era for its summary, a chapter to see what it refers to. | Dal centro verso l’esterno: da Adamo al primo secolo, poi l’epoca moderna e il futuro. Ogni segno è un capitolo, posato sull’anno in cui fu scritto. Tocca un’era per il riepilogo, un capitolo per vedere a cosa si riferisce. |
| `timeline.view.prophecies.title` | Prophecies and fulfilments | Profezie e adempimenti |
| `timeline.view.prophecies.nav` | Prophecies | Profezie |
| `timeline.view.prophecies.description` | Written once, fulfilled more than once: in Bible times, in the modern era, in the future. | Scritta una volta, adempiuta più volte: nei tempi biblici, in epoca moderna, nel futuro. |
| `timeline.view.review.title` | Review checklists | Liste da verificare |
| `timeline.stub.body` | This view is being built. | Questa vista è in costruzione. |
| `timeline.loading` | Loading the timeline… | Carico la linea del tempo… |
| `timeline.error.title` | The timeline data could not be loaded | Non è stato possibile caricare i dati della linea del tempo |
| `timeline.error.outOfDate` | Timeline data out of date, reload | Dati della linea del tempo non aggiornati: ricarica |
| `timeline.notShown` | Not shown in this view. | Non mostrato in questa vista. |
| `timeline.set.label` | Data | Dati |
| `timeline.set.all` | Complete | Completa |
| `timeline.set.checked` | Verified only | Solo verificata |
| `timeline.set.count` | {count, plural, one {# entry} other {# entries}} | {count, plural, one {# voce} other {# voci}} |
| `timeline.set.help` | Complete includes entries researched with AI help that are still to be verified; Verified only shows what has been checked. | Completa include le voci ricercate con l’aiuto dell’IA e ancora da verificare; Solo verificata mostra ciò che è stato controllato. |
| `timeline.set.emptyTitle` | Nothing verified here yet | Qui non c’è ancora niente di verificato |
| `timeline.set.emptyBody` | This view has no verified entries yet. The complete data shows the entries still to be verified. | Questa vista non ha ancora voci verificate. I dati completi mostrano le voci ancora da verificare. |
| `timeline.set.showAll` | Show the complete data | Mostra i dati completi |
| `timeline.set.notInSet` | {name} is not verified yet. | {name} non è ancora verificato. |
| `timeline.review.pending` | to be verified | da verificare |
| `timeline.review.pendingTitle` | Researched, not yet verified by the owner | Ricercato, non ancora verificato |
| `timeline.unverifiedLinks` | {count, plural, one {# link not yet verified} other {# links not yet verified}} | {count, plural, one {# collegamento non ancora verificato} other {# collegamenti non ancora verificati}} |
| `timeline.year.bce` | {year} B.C.E. | {year} a.E.V. |
| `timeline.year.ce` | {year} C.E. | {year} E.V. |
| `timeline.year.circa` | c. {date} | ca. {date} |
| `timeline.year.before` | before {date} | prima del {date} |
| `timeline.year.after` | after {date} | dopo il {date} |
| `timeline.year.unknown` | ? | ? |
| `timeline.year.future` | in the future | nel futuro |
| `timeline.zone.gap` | Gap of 1,770 years | Salto di 1.770 anni |
| `timeline.zone.modern` | Modern era | Epoca moderna |
| `timeline.zone.future` | Future | Futuro |
| `timeline.zone.handleOpen` | Drag to narrow or close: {zone} | Trascina per stringere o chiudere: {zone} |
| `timeline.zone.handleClosed` | {zone} closed: drag left or press Enter to reopen | {zone} chiuso: trascina a sinistra o premi Invio per riaprirlo |
| `timeline.zone.onlyBible` | Bible times only | Solo tempi biblici |
| `timeline.zone.showAll` | Show all | Mostra tutto |
| `timeline.period.label` | Period | Periodo |
| `timeline.period.prev` | Earlier periods | Periodi precedenti |
| `timeline.period.next` | Later periods | Periodi successivi |
| `timeline.period.all` | All | Tutto |
| `timeline.period.aria` | Period shown: {window}. Drag the window, pull its edges or choose a period. | Periodo mostrato: {window}. Trascina la finestra, tira i bordi o scegli un periodo. |
| `timeline.period.between` | Between periods | Tra un periodo e l’altro |
| `timeline.period.start` | Start of the window | Inizio della finestra |
| `timeline.period.end` | End of the window | Fine della finestra |
| `timeline.period.window` | Window: drag or use the arrow keys to move it | Finestra: trascinala o usa le frecce per spostarla |
| `timeline.period.snap` | {name} · {range} · click to show only this | {name} · {range} · clic = mostra solo questo |
| `timeline.zoom.out` | Zoom out | Riduci zoom |
| `timeline.zoom.in` | Zoom in | Aumenta zoom |
| `timeline.zoom.back` | Move back | Sposta indietro |
| `timeline.zoom.forward` | Move forward | Sposta avanti |
| `timeline.zoom.all` | All | Tutto |
| `timeline.zoom.hint` | zoom: pull the edges of the “Period” strip · Ctrl + wheel · drag the chart to move | zoom: tira i bordi della riga «Periodo» · Ctrl + rotella · trascina il grafico per spostarti |
| `timeline.zoom.canvasHint` | Wheel: zoom · drag to move · arrow keys and + − work too | Rotella: zoom · trascina per spostarti · funzionano anche le frecce e + − |
| `timeline.yearLine.label` | Year line | Riga dell’anno |
| `timeline.yearLine.follow` | follows the mouse · click = pin | segue il mouse · clic = fissa |
| `timeline.yearLine.pinned` | year pinned · click to release | anno fissato · clic per sbloccare |
| `timeline.table.show` | Show as a table | Mostra come tabella |
| `timeline.table.caption` | What the chart shows in {window} | Che cosa mostra il grafico in {window} |
| `timeline.legend.lands` | Events and world history · colour = land where it happens | Eventi e storia del mondo · colore = terra in cui accade |
| `timeline.legend.otherLands` | other lands | altre terre |
| `timeline.legend.roles` | Colour = who they were | Colore = chi era |
| `timeline.legend.sections` | colour = section; shade = book | colore = sezione; sfumatura = libro |
| `timeline.legend.selected` | selected | selezionato |
| `timeline.legend.uncertain` | unknown birth (fading) · known death (sharp) | nascita ignota (sfumata) · morte nota (netta) |
| `timeline.role.patriarch` | patriarchs | patriarchi |
| `timeline.role.judge` | judges | giudici |
| `timeline.role.king` | kings and queens | re e regine |
| `timeline.role.prophet` | prophets | profeti |
| `timeline.role.priest` | priests | sacerdoti |
| `timeline.role.apostle` | apostles | apostoli |
| `timeline.role.disciple` | disciples | discepoli |
| `timeline.role.ruler` | foreign rulers | sovrani stranieri |
| `timeline.role.none` | others | altri |
| `timeline.periodRole.lived` … `.travelled` (11 keys) | lived, reigned, judged, prophesied, served, ministered, governed, led, in exile, in prison, travelled | visse, regnò, giudicò, profetizzò, servì, svolse il ministero, governò, guidò, in esilio, in prigione, viaggiò |
| `timeline.writtenFrom.chapter` | dated by the chapter | datato dal capitolo |
| `timeline.writtenFrom.composed` | composition window | finestra di composizione |
| `timeline.writtenFrom.book` | year of the book only | solo anno del libro |
| `timeline.mode.narrates` | narrates | narra |
| `timeline.mode.recalls` | recalls | ricorda |
| `timeline.mode.foretells` | foretells | preannuncia |
| `timeline.mode.about` | is about | riguarda |
| `timeline.fulfilment.literal` | literal | letterale |
| `timeline.fulfilment.partial` | partial | parziale |
| `timeline.fulfilment.major` | major | maggiore |
| `timeline.fulfilment.type` | type | tipo |
| `timeline.fulfilment.antitype` | antitype | antitipo |
| `timeline.confidence.high` / `.medium` / `.low` / `.unverified` | high / medium / low / not verified | alta / media / bassa / non verificata |
| `timeline.kind.region` … `.chapter`, `timeline.kind.article` (12 keys) | Region, Place, Power or group, Territory, Person, Line of descent, Event, Journey, Prophecy, Fulfilment, Chapter, Research | Regione, Luogo, Potenza o gruppo, Territorio, Personaggio, Discendenza, Evento, Viaggio, Profezia, Adempimento, Capitolo, Ricerca |
| `timeline.refers.selfAnchored` | Nothing else: the chapter is itself the event, anchored to its time and region. | Nessun altro tempo: il capitolo è esso stesso l’evento, ancorato al suo punto e alla sua regione. |
| `timeline.refers.notResearched` | Not researched yet. | Non ancora ricercato. |
| `timeline.refers.notVerified` | References not yet verified. | Riferimenti non ancora verificati. |
| `timeline.entry.sources` | Sources | Fonti |
| `timeline.entry.noSources` | No source recorded | Nessuna fonte registrata |
| `timeline.entry.close` | Close | Chiudi |
| `timeline.entry.confidence` | confidence {level} | confidenza {level} |
| `timeline.entry.altDating` | alternative dating | datazione alternativa |
| `timeline.entry.reviewedBy` | Verified by {name} | Verificato da {name} |
| `timeline.entry.written` | Written | Scritto |
| `timeline.entry.how` | How it is dated | Come è datato |
| `timeline.entry.writer` | Writer | Scrittore |
| `timeline.entry.place` | Place | Luogo |
| `timeline.entry.life` | Life | Vita |
| `timeline.entry.roles` | Roles | Ruoli |
| `timeline.entry.home` | Home region | Regione |
| `timeline.entry.today` | Today | Oggi |
| `timeline.entry.when` | When | Quando |
| `timeline.entry.openBibliaMap` | Open {ref} in BibliaMap | Apri {ref} in BibliaMap |
| `timeline.entry.openJw` | Open {ref} in JW Library | Apri {ref} in JW Library |
| `timeline.passages.title` | Passages that speak of it · {count} | Passi che ne parlano · {count} |
| `timeline.passages.titlePerson` | Passages about them, where they speak or are quoted · {count} | Passi che ne parlano, in cui parla o è citato · {count} |
| `timeline.passages.kindGroup` | Kind of passage | Tipo di passo |
| `timeline.passages.all` | All {count} | Tutti {count} |
| `timeline.passages.narrates` | Narrates {count} | Narra {count} |
| `timeline.passages.speaks` | Speaks {count} | Parla {count} |
| `timeline.passages.recalls` | Recalls or quotes {count} | Ricorda o cita {count} |
| `timeline.passages.foretells` | Foretells {count} | Preannuncia {count} |
| `timeline.passages.wrote` | Written by {count} | Scritto da {count} |
| `timeline.passages.none` | No passage recorded yet. | Nessun passo registrato per ora. |
| `timeline.passages.inChart` | In the chart | Nel grafico |
| `timeline.passages.bibliamap` | BibliaMap | BibliaMap |
| `timeline.passages.jw` | JW Library | JW Library |
| `timeline.passages.more` | Show all {count} passages | Mostra tutti i {count} passi |
| `timeline.passages.less` | Show fewer | Mostra meno |
| `timeline.research.one` | Our research | La nostra ricerca |
| `timeline.research.many` | Our research · {count} | Le nostre ricerche · {count} |
| `timeline.research.none` | No research on this yet. | Nessuna ricerca ancora su questo argomento. |
| `timeline.research.read` | Read the research | Leggi la ricerca |
| `timeline.research.openFull` | Click a research note to open it in full. | Clicca una ricerca per aprirla per intero. |
| `timeline.canvas.label` | {name}: arrow keys move, + and − zoom | {name}: le frecce spostano, + e − fanno zoom |
| `research.title` | Research | Ricerche |
| `research.eyebrow` | Research | Ricerche |

## Appendix B: per-view keys (added by each track in its own block)

Each track adds its keys between its block header and end marker, in English and Italian. The **Italian text is the prototype's wording** (the template line cited); the English is its translation in the tone of the existing `en.ts` (sentence case, no full stop on labels). Keys named in a task's tests are required with the English shown there. Beyond those, use these names:

- **T1** `timeline.main.*`: `books`, `allBooks` ({count}), `allCurves`, `hideUncertain`, `filters`, `hideFilters`, `filtersSummary` ({lanes}), `show`, `lanes`, `lane.writing|events|people|world|prophecies`, `pill.writing|prophecies|events|people|world|fulfilments`, `arrowLabels`, `yearLineNote` ({year}, {count} plural), `selectedChapter`, `writtenOn` ({date}), `pinned`, `unpin` ({name}), `prophecyChip`, `fulfilmentsCount` (plural), `notResearched`, `isTheEvent`, `whoSpeaks`, `writtenOrReferred`, `worldPower`, `targetCount` ({chapters} plural, {prophecies} plural), `inWindow`, `list`, `listShow`, `listHide`, `clearTarget`, `hint`, `aroundYear` ({year}), `stillFuture`, `hoverHint`, `goldRing`, `legend.marks|back|forward|isEvent|glyphs`, `focusEyebrow`, `prevChapter`, `nextChapter`, `source`, `refersTo`, `openChapter`, `openJw`, `propsTitle`, `noProps`, `openProphecies`, `hidden`, `takeaway` ({chapter}, {date}, {count}, {forward}). Template lines 59–315.
- **T2** `timeline.regions.*`: `lanes`, `lane.people|writing|events|world`, `regions`, `collapseAll`, `expandAll`, `collapse` ({name}), `expand` ({name}), `zoom`, `zoomHint`, `hiddenEmpty` ({names}), `pinYear`, `releaseYear`, `after100`, `kingsOfJudah`, `kingsOfIsrael`, `stripSummary` ({people}, {events}), `laneLabel`, `shape.title|solid|hollow|line|move|chapter|event|intensity`, `person`, `pickPerson`, `chaptersWritten`, `seeWritings`, `contemporaries`, `yearPinned`, `yearFollows`, `back10`, `forward10`, `allPeople` ({count}), `byDate`, `byName`, `passagesAbout` ({name}, {count}), `verseNote`. Template lines 40–247.
- **T3** `timeline.map.*`: `view.start|world|zoom` ({percent}), `view.enlarged`, `enlarge`, `reduce`, `zoomOut`, `zoomIn`, `base`, `base.old`, `base.new`, `lens.title`, `lens.max`, `lens.restore`, `lens.close`, `lens.show`, `crumb.back`, `crumb.count` ({count}), `legend.land|sea|supposed`, `modCaption.new|old`, `play`, `pause`, `speed`, `back50`, `back5`, `forward5`, `forward50`, `year`, `timeHint`, `scrubberCaption`, `onScene` ({year}), `hereCount`, `hereEmpty`, `events`, `noEvents`, `now`, `peopleToShow`, `level.main|secondary|all`, `choosePeople`, `customNote`, `layers`, `layer.terr|places|gone|people|mbord|mcity`, `layer.forced`, `zoomNote` ({count}), `pick.place|territory|region`, `status.exists|notYet|gone` ({year}), `status.active|inactive`, `divisions`, `showDivisions`, `backToMap`, `routeOf`, `moves` (plural), `tab.journeys|stops`, `allJourneys`, `changeColor` ({name}), `color.*` (6), `leg` ({from}, {to}), `distance` ({km}), `days` (plural), `by.land|sea|river|unknown`, `readHere`, `routeHint`, `powers`, `powersAll` ({count}), `powersYear`, `picker.title`, `picker.count`, `picker.search`, `picker.quick`, `picker.all`, `picker.none`, `picker.empty`, `picker.note`, `picker.reset`, `picker.done`, `world.*` (continents and oceans), `canvasLabel`, `takeaway`. Template lines 59–384.
- **T4** `timeline.genealogy.*`: `show`, `level.main|secondary|all`, `closeOpened`, `lightUp`, `hl.anc|desc|both`, `count` (plural), `cases`, `cases.lines`, `cases.legal`, `more` ({count}), `fewer`, `lineNote.line` ({title}), `lineNote.anc|desc|both`, `wholeTree`, `centre`, `hint`, `legend.blood|legal|gapBlood|gapLegal`, `caption`, `selected`, `resTitle`, `noRes` ({name}), `seeInTimeline`, `notInTimeline`, `allResearch`, `up`, `noUp`, `spouse`, `down`, `noDown`, `kind.blood|legal`, `gap` ({count}), `hidden` ({count}), `closeRun` ({count}), `specialTies`, `takeaway`. Template lines 38–193.
- **T5** `timeline.spiral.*`: `labels`, `label.books|events|people|eras|years`, `labelsNote`, `eras`, `chapters` ({count}), `eraOf` ({n}, {total}), `booksWritten`, `noBooks`, `events`, `alive`, `openRegions`, `openMain`, `chapter`, `writtenOn`, `propsOfChapter`, `legend.event|fulfilment|person`, `takeaway`. Template lines 38–157.
- **T6** `timeline.prophecies.*`: `stat` ({count}, {fulfilments}), `modeFan`, `modeConv`, `showZones`, `zoneModern`, `zoneFuture`, `convergesOn`, `convNote`, `zoomHint`, `hovNote`, `spokenNotVerified`, `beforeWriting`, `list` ({count}), `kind`, `fulfilledIn`, `zone.bible|modern|future`, `colProphecy`, `colStrip`, `chain`, `chainNote`, `chainNoteSel` ({n}), `extendsPrev`, `chapter`, `openChapter` ({name}), `goTo`, `goMain`, `goMap`, `convergeTitle` ({year}), `convCount` (plural), `convEmpty`, `bandTitle`, `bandDescription`, `bandHint`, `bandAll`, `bandNote`, `bandCaption`, `bandAlt`, `bandHover`, `takeaway`. Template lines 38–275.
- **T7** `research.*`: `heroTitle` ("The research behind the timeline"), `description`, `step1|2|3` (title and text), `search`, `kind.all|chapter|event|person|prophecy|other`, `listNote` ({shown}, {total}), `bodyIn` ({lang}), `notInYourLanguage` ({wanted}, {shown}) — English "This research is not yet available in {wanted}. It is shown in {shown}." — `lang.it|en|pt`, `details`, `id`, `updated`, `review`, `open`, `related`, `noRelated`, `notFound`, `backToList`, `empty`.
- **T8** `timeline.review.*` (English | Italian, all given here because the review page has no prototype):

| Key | English | Italian |
| --- | --- | --- |
| `title` | Review checklists | Liste da verificare |
| `description` | Everything to research, list by list. Tick what you have verified, then export the marks. | Tutto ciò che c’è da ricercare, lista per lista. Spunta ciò che hai verificato, poi esporta i segni. |
| `cliNote` | The exported file is applied to the data with the command | Il file esportato si applica ai dati con il comando |
| `lists` | Checklists | Liste |
| `list.people` / `.places` / `.prophecies` / `.prayers` / `.events` | People / Places / Prophecies / Prayers / Events | Personaggi / Luoghi / Profezie / Preghiere / Eventi |
| `progress` | {checked} of {total} checked | {checked} di {total} verificati |
| `search` | Search this list | Cerca in questa lista |
| `filter.all` / `.todo` / `.pending` / `.checked` | All / To do / Pending / Checked | Tutti / Da fare / In attesa / Verificati |
| `filter.needsCheck` | Needs check | Da controllare |
| `shown` | {shown} of {total} | {shown} di {total} |
| `col.name` / `.ref` / `.what` / `.check` / `.status` / `.verified` | Name / First reference / What or who / Check / Status / Verified | Nome / Primo riferimento / Che cosa o chi / Controllo / Stato / Verificato |
| `status.todo` / `.pending` / `.checked` | To do / Pending / Checked | Da fare / In attesa / Verificato |
| `status.markedChecked` | Checked (not exported) | Verificato (non esportato) |
| `status.markedUnchecked` | Unchecked (not exported) | Tolto (non esportato) |
| `tick` | Verified: {name} | Verificato: {name} |
| `todoTitle` | No entry yet: there is nothing to verify | Nessuna voce ancora: non c’è niente da verificare |
| `open` | Open | Apri |
| `pendingMarks` | {count, plural, one {# mark not exported} other {# marks not exported}} | {count, plural, one {# segno non esportato} other {# segni non esportati}} |
| `notPersistent` | This browser does not keep the marks: export before you close the page. | Questo browser non conserva i segni: esporta prima di chiudere la pagina. |
| `export` | Export | Esporta |
| `changeBy` | Change name | Cambia nome |
| `clear` | Clear marks | Cancella i segni |
| `clearConfirm` | Clear all marks that are not exported? This cannot be undone. | Cancellare tutti i segni non esportati? Non si può annullare. |
| `byTitle` | Who is reviewing? | Chi sta verificando? |
| `byLabel` | Your name, written as reviewedBy | Il tuo nome, scritto come reviewedBy |
| `saveExport` | Save and export | Salva ed esporta |
| `articleLink` | Open the research | Apri la ricerca |

---

## Decisions made in this plan (not in the spec)

The owner can overrule any of these before or during the work:

1. **Routes**: `/timeline` (Main), `/timeline/regions|map|genealogy|spiral|prophecies`, `/timeline/review`, `/research`, `/research/<id>`. View state lives in the query (`pin`, `sel`, `win`, `year`, `era`, `line`, `mode`, `body`, `pick`, `journey`), and `set=checked` is a site-wide parameter, so it survives navigation between views.
2. **Navigation**: two items in the global sidebar ("Timeline", "Research"). The six views are nested under "Timeline", collapsible, when a timeline page is open. Below 900 px a view switcher sits at the top of each view.
3. **Ctrl/⌘ + wheel zooms the time charts** (the designer's note keeps it as a shortcut). The plain wheel always scrolls.
4. **The Prophecies fan and the canonical band follow the time-chart rule** (plain wheel scrolls; zoom on the strip, the buttons and Ctrl + wheel). The prototype still zooms on the wheel there; the owner has not decided.
5. **The main zone is era-weighted in the full view** (each era and each gap between eras gets a width ∝ √years) and linear inside a zoom window. This is a drawing choice: the contract's `scale: 'linear'` stays the data rule for which zone a date belongs to.
6. **Palette `c1`…`c12`**: `c1`–`c6` reuse the canon section colours, and `c7`–`c12` are new (plum, slate, green, indigo, brown, cyan). None is red. Chapter colours keep the existing section tokens, including the terracotta `--canon-prophets` (the owner may want to revisit it under the "no red" rule).
7. **`--select` = the design system's `here`** (full ink: near-black in light theme, white in dark), with `--select-soft` and `--on-select`. The site-wide `--rubric` clean-up is not in this plan.
8. **Map base**: land at 50m (`land-50m.json`, 545 KB raw / about 170 KB gzip), loaded as a static asset with the Map; today's borders at 110m (`countries-110m.json`, 108 KB raw / about 38 KB gzip) only when that layer or the "Today" base is on. The 110m land (too coarse at the start view, 18.75 px per degree) and every 10m file (3–3.7 MB) are not used.
9. **Map projection**: equirectangular with a standard parallel of 36.53° (the prototype's 10 : 12.44 px ratio), built with `d3.geoProjection`, so the antimeridian is handled.
10. **Map gaps**: no rivers and no inland seas (world-atlas has neither and the contract carries none). "Today's cities" shows `place.today.name` beside the ancient places instead of a separate list of modern cities.
11. **"Enlarge the map"** hides the map's side column and the panels below, not the global sidebar.
12. **Text alternatives**: every chart has an `aria-label` summary and a "Show as a table" disclosure. SVG marks are not tab stops; the keyboard reaches every selection through the lists, panels and buttons beside each chart.
13. **Chart labels are SVG `<text>`** with a stroke halo. The prototype's HTML label overlay was a design-tool workaround.
14. **Minor entries**: the time charts fetch and draw them when the window span is ≤ 300 years; the Map draws minor places from 40 px per degree and minor people only with the "All" level.
15. **Defaults**: Main focuses on the last pin, else `jeremiah-25` when drawable, else the first dated chapter. Regions opens on the full window, year −1000 (1001 B.C.E.), with no selection. The Map opens on year −600 at the start view. Spiral opens on the era with the most chapters.
16. **The fixture is partial**: 6 books and 7 chapters instead of 66 and 1,189. The pages must not assume complete tables.
17. **Research shows no source file paths** (contract §1 does not export them). An article's kind is the kind of its first `about` entry.
18. **Genealogy "Cases to check"** are derived from the data: the named lineages and the people with a legal parent or ancestor link. The prototype's hand-picked examples are demo content.
19. **Prophecies convergence years** are the landing years shared by at least two fulfilments, plus 1914 when present.
20. **Per-browser choices** (Map journey colours, the Map people picker, the review marks and the reviewer's name) live in `localStorage` and are never sent anywhere.
21. **The set switch count** is the sum of a set's entry counts without books and chapters, which are the same in both sets.
22. **The review page** keeps marks in `localStorage`, asks for `by` once in a dialog, and offers "Clear marks" as a danger action with a confirm. It never reads the `checked` set.
23. **Bundle budget**: `totalJs` goes from 240 to 400 KB gzip. The route-chunk budget (25 KB) is unchanged, and a new `geo-vendor` chunk keeps d3-geo out of the Insights pages.
24. **i18n**: Sprint 0 lands the shared keys and an end-marked block per view; each track adds keys only inside its own block.
25. **Years are written in the JW style**: "607 B.C.E." / "33 C.E." in English, "607 a.E.V." / "33 E.V." in Italian, "c." / "ca." for circa.
26. **Undated chapters in `checked`** (`written: null`) are not drawn on any time chart. They still appear in lists and tables with "date not verified".
27. **Prophecies loads `people.json` when idle** to name chapter writers in the band's hover card (see Contract defect 2).
28. **Pinned chapters on Main**: at most 4, in the order accent, teal (`--both`), violet, gilt; the focus ring is `--select`.

## Contract defects found

1. **The manifest changed shape without a version bump.** Contract §1 says that renaming, removing or retyping a field bumps `version`. §3 moved `dataHash`, `counts` and `files` from the top level into `sets.<set>` and kept `version: 3`. A version-2-era or early version-3 page would read `manifest.files` as `undefined` instead of refusing the manifest. Either bump to `version: 4` (and `contract.ts`), or state in §1 that version 3 is still a draft with no published reader. This plan accepts `version: 3` with `sets`, and treats a missing `sets` as out of date.
2. **§9 Prophecies needs people names it does not load.** The view's hover card on the canonical band names the chapter writers (`chapters[].writers`, person ids), and the prophecy's `by` are person ids too. `people.json` is in neither "First" nor "Later" for Prophecies, and §2.1 step 4 then says such ids are "not shown by this view". Suggest adding `people` to Prophecies "Later (idle)". This plan already loads it when idle (Decision 27).
3. **`refersTo: []` is ambiguous in the `checked` set.** In `all`, `[]` means "the writing itself is the event". §15.1 removes refersTo items whose target is not checked, so a checked chapter whose items were all removed also ends with `[]`, and a reader would be told the chapter is self-anchored. Suggest: when every item is removed, write `refersTo: null` (not researched in this set), or say so in §6.4. Until then the page reads `[]` together with `unverifiedLinks > 0` in `checked` as "references not yet verified" (`refersState`, Review Focus 1). The same question applies to a section's `refersTo`.
