# BibliaMap performance architecture study

Date: 2026-12-05. Base: `main` at `4fc602f` (timeline build merged).

The owner's question: the site holds much more data now (timeline ~2,900 people, 221 events,
research articles, Bible text and cross-references). Did it get slow, and could WebAssembly "or
something like it" help?

This study reads the code and runs the real hot functions on the real data. It does not measure
the deployed site in a browser. A parallel measurement of the live site does that, and its numbers
should be used as the baseline for every item below. No product code was changed.

## Short answer

- **The data is not the problem.** All timeline data the Main view needs is about 100 KB brotli
  on the wire and about 8 ms of `JSON.parse` on a desktop. Every layout function (packing,
  beeswarm, family-tree layout, spiral) runs in 0.3–7 ms on a desktop with the real data.
- **The cost is rendering, and how often it happens.** The time charts draw 2,000–6,000 SVG
  elements, and almost every interaction (hover, tap, pan, zoom, pointer move over Regions, map
  drag, playback) re-renders all of them, plus the app shell. The Map also re-projects the whole
  world coastline on every drag frame, which costs 25–80 ms on a desktop.
- **WebAssembly would not help.** It speeds up tight numeric loops. The hot code here is
  object- and string-heavy, takes milliseconds, and wasm cannot touch the DOM, where the time
  goes. The fixes that help are React render hygiene, a transform-based map pan, canvas for the
  densest layers, and one less step in the loading waterfall.

## How this was measured

- **Sizes:** `du` and a Node script that reads every JSON file under
  `frontend/public/generated/` and compresses it with brotli 11 and gzip 9, the same settings as
  `frontend/scripts/precompress.mjs`.
- **Compute:** the real TypeScript modules (`mainLayout.ts`, `regionsLayout.ts`, `treeLayout.ts`,
  `mapData.ts`, `projection.ts`, `spiralGeometry.ts`, `store.ts`, `relationshipComponents.ts`) were
  bundled with the repo's own `rolldown` and run in Node 24. `fetch` was shimmed to read the
  committed files, so `TimelineStore` loaded the real `all` set. Each number is the median of 5–9
  runs after two warm-up runs.
- **Element counts:** `MainChart`, `RegionLane` and `TreeCanvas` were rendered with
  `react-dom/server` `renderToStaticMarkup` on the real data, and the elements in the output were
  counted. Effects do not run in that mode, so the counts are what the first render produces.
- **Machine:** a 17-core desktop under WSL2, shared with the parallel browser measurement, so
  small timings are noisy. **For a mid-range phone, multiply CPU timings by about 4–6.** The
  Sprint 1 report used Lighthouse's 4× slowdown, and real mid-range Android phones are often
  slower than that.
- The scripts are scratch files and are not committed, the same as in
  [performance-report.md](performance-report.md). The steps above are enough to repeat them.

## 1. What the site holds now

### Timeline (`frontend/public/generated/timeline/`, set `all`)

Counts from `manifest.json`: 2,880 people (340 major or normal, 2,540 minor), 221 events (0 minor),
1,189 chapters with 858 refersTo items, 27 regions, 115 places, 19 territories, 4 journeys,
5 prophecies with 12 fulfilments, 4 articles.

| File | Raw | Brotli | Parse (desktop) | Heap after parse | Loaded by |
| --- | --- | --- | --- | --- | --- |
| `people-minor.json` | 2,423 KB | 106 KB | 13–26 ms | **11.0 MB** | Genealogy first; other views on zoom-in, a minor id or search |
| `checklists.json` | ~1,490 KB | ~179 KB | 6 ms (prior build) | | Research admin only |
| `chapters.json` | 822 KB | 15 KB | 4 ms | | Main, Regions, Spiral, Prophecies |
| `people.json` | 453 KB | 37 KB | 2 ms | | every view except Prophecies and Research |
| `core.json` | 203 KB | 25 KB | 0.7 ms | | every view |
| `events.json` | 150 KB | 18 KB | 0.5 ms | | most views |
| 32 `passages/*.json` | 855 KB total | ~3 KB each | < 1 ms each | | one bucket on selection |
| everything else | < 25 KB each | | < 0.1 ms | | |
| **Main view, first paint** (core, chapters, events, people, prophecies) | **1.6 MB** | **≈ 100 KB** | **≈ 8 ms** | **3.8 MB** | |

The whole timeline folder is 6.8 MB raw and 519 KB brotli across 98 files. The size estimates in
[compiled-contract.md §10](../timeline/compiled-contract.md#10-size-estimates) were written for
3,000 people and 2,000 events. The real `events.json` is a tenth of that estimate, so today the
views load less than the contract planned for.

The JSON compresses 15–55× because it repeats keys and default values. Brotli removes that
repetition on the wire, but the browser still parses the raw bytes and keeps the objects. That is
why `people-minor.json` is 106 KB to download, yet 11 MB of heap and the largest single parse.

### Bible datasets (four datasets, 40–61 MB raw each)

Sprint 1 already moved these to precompressed brotli, removed the `verse-index.json` download and
split routes. The large files that are still fetched, per dataset (nwtsty):

| File | Raw | Brotli | Parse (desktop) | Used by |
| --- | --- | --- | --- | --- |
| `edges/combined.compact.json` | 3.0 MB | 318 KB | 7.5 ms | Insights Clusters, verse-degree fallback |
| `chapters.json` | 2.9 MB | 122 KB | 8.4 ms | Verse and Read selects (prefetched) |
| `adjacency/target/19.psalms.json` (largest book) | 1.0 MB | 62 KB | 3.2 ms | Verse graph, one file per book and direction |

`buildRelationshipComponents` (union-find over 81,711 edges, Clusters tab) takes 6.9 ms on the
desktop, and `computeVerseDegrees` takes 1.4 ms.

### JavaScript

The JS bundle is not the issue. The Sprint 1 budget table says 85.9 KB gz initial and 331 KB gz in
total across all lazy chunks, and one view loads only its own chunk (`MainView` is 42 KB raw).

## 2. Where the work goes

### 2.1 Download

- Compression is already at the ceiling: `.br` at quality 11 is precompressed and served with
  `brotli_static` (`frontend/nginx.conf`, `frontend/Dockerfile`). Nothing more is available here.
- **Loading waterfall for a timeline view.** The steps are: `index.html`, then the entry and
  React chunks, then the `TimelinePage` chunk, then the view chunk (`TimelinePage.tsx:6-13`
  lazy-loads each view a second time), then the set files. The boot prefetcher fetches only
  `manifest.json` for the timeline (`routing/pageRegistry.tsx:140`). It does not fetch the view
  chunk or the view's `FIRST_FILES`. So the about 100 KB of data starts only after two chained
  chunk downloads. On slow 4G (150 ms RTT) that is about 0.3–0.6 s of avoidable latency before
  the first paint.
- **Caching.** Timeline URLs carry `?v=<hash>` (`timeline/data/loader.ts:48-52`), so they never
  change content. nginx still sends `max-age=3600, stale-while-revalidate` for all of
  `/generated/` (`nginx.conf:62-68`). After an hour, each file costs a revalidation round trip
  where it could be `immutable`. Bible dataset files are not hashed. The Sprint 1 recommendation of
  a versioned data folder is still open.

### 2.2 Parse and indexing

For Main, the first files take about 20 ms on the desktop, counting disk read, parse and the
id index in `TimelineStore.loadOne` (`store.ts:28-52`). That is about 80–120 ms on a phone. It
happens once per session, while the shimmer is showing. The two minor files add about 28 ms
(desktop), almost all of it `people-minor.json`. That cost is noticeable only on Genealogy, which
needs that file before its first paint.

### 2.3 Derived computations on the main thread

The view-model work each view does on render, with real data:

| Work | Desktop median | Phone estimate (×4–6) | What it produces |
| --- | --- | --- | --- |
| Main, full view: scale, chapter beeswarm, event rows, packPeople, curves, book labels | 3.0 ms | 12–18 ms | 1,189 marks, 843 curves, 39 people, 39 events |
| Main, 300-year window with minor people | 2.9 ms | 12–17 ms | 413 marks, 282 curves |
| of which `packPeople`, all 2,880 people in a 300-year window | 1.8 ms | 7–11 ms | |
| Regions, full view: `laneContents` + `chartLayout` | 5.8 ms | 23–35 ms | 27 lanes, 1,370 marks |
| Regions, 300-year window with minor | 5.1 ms | 20–30 ms | 330 marks |
| `contemporaries(year)` (Regions side panel, every year change) | 0.3 ms | 1–2 ms | |
| Genealogy `treeLayout`, level "main" / "secondary" | 0.6–1.5 ms | 3–9 ms | 10 / 180 nodes |
| Genealogy `treeLayout`, level "all" | 4.9–7.3 ms | 20–45 ms | 1,786 nodes, 1,575 links, 43,918 px wide |
| Spiral `layoutSpiral` | 3.9 ms | 15–23 ms | |
| Map `mapContent` (territories, places, people) | 0.3 ms | 1–2 ms | |
| **Map `geoPath(land-50m)` for one view** | **25–80 ms** | **100–400 ms** | the coastline path |
| Map `geoPath(land-110m)` for one view | 5–10 ms | 20–60 ms | coarser coastline |

Apart from the Map coastline, nothing here is above 7 ms on a desktop, and most of it is memoised
or cheap. The code is a lot of small objects, `Map` lookups, string widths and short loops. V8
optimises that kind of code well.

### 2.4 Rendering: element counts and what re-renders them

Element counts from server-rendering the real components:

| Component | SVG/DOM elements | Server render (desktop) |
| --- | --- | --- |
| `MainChart`, full view | **5,243** (1,617 rect, 1,408 g, 1,015 circle, 931 path) | 18.9 ms |
| `MainChart`, 300-year window | 2,093 | 9.9 ms |
| Regions, every lane mounted, full view | **6,260** (2,070 circle, 1,799 g, 1,119 rect) | 10.0 ms |
| Regions, every lane mounted, 300-year window | 2,244 | 3.5 ms |
| `TreeCanvas`, level "all", first view (culled to the viewport) | 301 | 1.8 ms |
| `TreeCanvas`, level "all", "Whole tree" (nothing culled) | about 8,700 (1,786 × g, circle, title, text, plus 1,575 links) | |

Regions unmounts lanes more than 600 px off screen (`RegionLane.tsx:28-48`), and Genealogy culls
to the viewport (`TreeCanvas.tsx:96-102`). Both are good. Main draws everything every time.

A React render of 5,000 SVG elements, plus the browser's style, layout and paint of a large SVG,
typically costs 15–30 ms on a desktop and **about 80–200 ms on a mid-range phone**. That is the
budget of one interaction. The problem is that cheap interactions pay it again and again:

| Trigger | What re-renders | Where |
| --- | --- | --- |
| Hovering a chapter mark on Main | `MainContent` state → the whole `MainChart`: all layout recomputed, about 5,200 elements reconciled | `MainView.tsx:68,121`, `MainChart.tsx:233-235` |
| Hovering an event or person on Main | `useHoverCard` state in `MainChart` → the whole chart | `timeline/ui/HoverCard.tsx`, `MainChart.tsx:217,227-231` |
| Any URL-held state change: pin, select, window, year | `setViewParams` → `navigate` → every `useRoute()` subscriber, including `App` (`App.tsx:173`). A new `params` object (`App.tsx:206-209`) is passed to the page, so the shell, the nav and the whole view re-render. | `timeline/urlState.ts:8-15`, `routing/routes.ts:402-411` |
| Drag-pan or wheel-zoom on Main and Regions | a URL change per pointer event (row above), so the full chart re-renders per frame | `MainChart.tsx:206-216`, `RegionsView.tsx:121-127` |
| **Pointer move over Regions** (desktop) | `setViewParams({ year })` on every move → App, then every visible lane redrawn, because the year cursor is drawn inside each lane | `RegionsView.tsx:147-151`, `RegionLane.tsx:81-86,186` |
| Map drag | `setView` per pointer move → new projection → `geoPath(land-50m)` again (25–80 ms) and every territory re-projected | `MapCanvas.tsx:126,170-178`, `MapCanvas.tsx:40-41`, `projection.ts:14-17` |
| Map playback | a URL change every 22–180 ms (`setInterval(90 / speed)`) → App and Map | `map/usePlayback.ts:11-21`, `MapView.tsx:95` |
| Genealogy drag-pan or wheel | `usePanZoom` state per pointer event → `TreeCanvas` re-filters every node and re-renders, up to about 8,700 elements at "Whole tree" | `timeline/ui/panZoom.ts:16,22`, `TreeCanvas.tsx:96-160` |

`TimelineStore.people()` and `events()` build a new concatenated array on every call
(`store.ts:68-69`). It is cheap (0.02 ms), but it makes `useMemo` dependencies on those arrays
useless. `store.resolve` scans `core.minor.people` with `includes` (`store.ts:89`), which is O(n)
but runs rarely.

### 2.5 Memory

The Main first files take about 3.8 MB of JS heap, and `people-minor.json` adds about 11 MB. One
Bible dataset's combined edges take about 5 MB. That is fine for any phone from the last five
years. Memory is not the problem, but `people-minor.json` is the one file worth slimming (§3.8).

## 3. Options

Each option has an expected gain, a cost, a risk, and a fit with this codebase. Gains for phones
are estimates from the desktop numbers above. The live measurement should confirm them.

### 3.1 React render hygiene (memoisation, layers, URL-state isolation)

**What.** Make interactions repaint only what changes.

1. **Split each chart into a static layer and an overlay.** The static layer is the backdrop,
   chapter marks, faint curves, event rows, people rows and lanes. Wrap it in `React.memo` with
   inputs that change only on data, window, lanes or locale. Hover, focus, pins, the year cursor
   and hover cards go in a small overlay `<g>` drawn on top. In Regions, draw the year cursor once
   over the stacked lanes, not inside each `LaneDrawing`.
2. **Stop App-wide re-renders on view-param changes.** Pass the page stable props (memoise
   `linkParams` by value: only `ds`, `kind`, `dir`, `depth`, `lang`, `set`), and wrap the page
   in `memo`. The views already read their own params through `useViewParam`, so they still
   update.
3. **Keep gesture state out of the URL until the gesture ends.** For the pointer year in Regions,
   the window during a drag, and the playback year, keep local state per frame and write the URL
   on pointer-up, or throttle it to about 4 per second with `replaceState`. Wrap the
   non-urgent part in `startTransition`.
4. **Hover through refs, not state,** where the result is only a highlight. Toggle a CSS class or
   `data-hot` on the hovered `<g>`, as `VerseGraph.tsx` already does for its animation
   (refs + `requestAnimationFrame`, comment at line 87).

- **Gain:** the largest of all the options for interaction latency (INP). A hover or tap on
  Main's full view drops from a full 5,000-element pass (about 80–200 ms on a phone) to an
  overlay of tens of elements (a few ms). Regions pointer-move and Map playback stop re-rendering
  the shell.
- **Cost:** 2–4 days in total for Main, Regions and the shell. No new dependencies.
- **Risk:** low to medium. Stale-closure bugs in memoised layers. The existing Vitest and
  Playwright tests cover the views.
- **Fit:** very good. The code already separates layout functions (`mainLayout.ts`,
  `regionsLayout.ts`) from rendering, so the layers can be cut along those lines.

### 3.2 Map: project once, transform while panning

**What.** The projection in `projection.ts` is linear in longitude and latitude
(`raw = [λ·ratio, φ]`). A change of `lon`, `lat` or `zoom` is therefore an exact affine
transform of the projected plane. So:

- compute the coastline and territory paths once at a reference scale, without `clipExtent`
  (or clipped to the Bible-lands extent plus a margin);
- render them inside `<g transform="translate(...) scale(...)">`. The land path already has
  `vectorEffect="non-scaling-stroke"` (`MapCanvas.tsx:47`).
- Recompute paths only when zoom crosses a level-of-detail step: use `land-110m` below a zoom
  threshold, `land-50m` above it.
- Throttle `onView` to `requestAnimationFrame`.

- **Gain:** a drag frame goes from 25–80 ms (desktop) or 100–400 ms (phone) of `geoPath` to
  near zero. This is the single largest per-frame cost in the app.
- **Cost:** 1–2 days. Place markers and labels keep their size by being positioned in screen
  space from the same transform, which they already are.
- **Risk:** low. Watch stroke widths and the lens inset, which has its own projection.
- **Fit:** excellent. It needs no new library and no data change.

### 3.3 Pan and zoom without React state per pointer event

**What.** For Genealogy (`usePanZoom`), and for Main and Regions while a drag is in progress,
write the transform straight to the `<g>` through a ref during the gesture. Commit to state
(culling, labels, URL) on gesture end, or at most once per animation frame.

- **Gain:** smooth 60 fps pans on phones even at Genealogy "Whole tree" (about 8,700 elements),
  where today every frame re-renders.
- **Cost:** 1 day, mostly in `timeline/ui/panZoom.ts` and `wheel.ts`, which every view shares.
- **Risk:** low.
- **Fit:** good. The binding helpers (`bindDrag`, `useElementBinding`) already live in one place.

### 3.4 Canvas instead of SVG for the dense layers

**What.** Draw the dense, mostly passive marks on a `<canvas>` behind the SVG. These are Main's
1,189 chapter marks and 843 faint curves, the Regions chapter dots and bars, and Genealogy
"Whole tree". Keep the interactive and labelled items in SVG on top. Hit-testing uses a grid
(`spiralGeometry.ts:38` already has `createHitGrid`).

- **Gain:** removes about 3,000–8,000 DOM nodes from the heaviest views, so style, layout and
  paint costs drop, and memory per view falls. A canvas redraw of 2,000 marks is about 1–3 ms.
- **Cost:** 1–2 weeks across the views. Theming means reading CSS variables into the canvas, and
  a theme change needs a redraw. HiDPI scaling. Tests that assert on SVG nodes need changes.
- **Risk:** medium. Accessibility relies on the SVG `aria-label` summary and the
  `ChartTable` fallback, which already exists for every chart (`timeline/ui/ChartTable.tsx`), so
  the canvas layer can be `aria-hidden`. Design-canvas lessons apply: check rendering in Chrome.
- **Fit:** good, but do it only after 3.1–3.3. With layers memoised, SVG at 5,000 elements may
  be good enough. Use the live INP numbers to decide.

### 3.5 Virtualisation and culling

Regions (lane unmounting) and Genealogy (viewport culling) already do this. Main is a fixed
1,128-unit viewBox that shows the whole window, so there is nothing to virtualise, only to
layer (3.1) or move to canvas (3.4). The long lists already use `VirtualList` and the virtual
`ChartTable`. **No further work is needed here.**

### 3.6 Loading waterfall and prefetch

**What.** Two changes:

- Make `dataPrefetchers.timeline` in `pageRegistry.tsx` read the view and set from the URL. It
  should start the view chunk (the same `import()` that `TimelinePage.tsx` uses) and
  `loadSetFile` for that view's `FIRST_FILES` right after the manifest. Hovering the Timeline
  nav link warms the same files.
- Prefetch the other view chunks when idle, as the shell already does for pages.

- **Gain:** removes one or two chained round trips before the first data request. That is about
  0.3–0.6 s off the first paint of a timeline view on slow 4G, and it is the biggest win for a
  *first* visit.
- **Cost:** half a day.
- **Risk:** low. The fetch cache (`timeline/data/cache.ts`) dedups requests.
- **Fit:** excellent. This is the same pattern Sprint 1 used for the Bible pages.

### 3.7 HTTP caching and a service worker

- **`immutable` for hashed timeline files.** In nginx, a `map $arg_v $gen_cache { "" "public,
  max-age=3600, stale-while-revalidate=604800"; default "public, max-age=31536000, immutable"; }`
  would serve every `?v=` request as immutable. **Gain:** repeat visits need no revalidation
  round trips (about 5 requests per view). **Cost:** 1 hour. **Risk:** low, because the hash
  changes with the bytes and `manifest.json` stays `no-cache`.
- **Versioned Bible data folder** (Sprint 1 recommendation, still open): the same gain for the
  Bible pages. **Cost:** 1 day across the extractor, the registry and the loader.
- **Service worker** (precache the shell, runtime-cache `/generated/`): instant repeat visits and
  offline use. **Gain:** small on top of `immutable` caching, apart from offline. **Cost:**
  1–2 days. **Risk:** medium, because stale-shell bugs are the classic service-worker failure,
  and the shell already had one (see the `index.html` `no-cache` note in `nginx.conf`).
  **Defer** until offline use is a product goal.

### 3.8 Data shape

- **Split per view or era.** Main already loads only the 340 major and normal people. Minor
  entries are split into their own files, and passages into 32 buckets. Splitting further by era
  saves a few KB of brotli per view and adds requests. **Skip.**
- **Slim genealogy file.** Genealogy needs only id, name, sex, parents, ancestors, spouses and
  importance for the 2,540 minor people. A compile-time projection (array rows with integer
  indices) is about 160 KB raw against 2.4 MB, and well under 1 MB of heap against 11 MB. Full
  rows load on selection through the existing `resolve`. **Gain:** Genealogy first paint skips
  the largest parse (about 50–150 ms on a phone) and 10 MB of heap. **Cost:** 1–2 days in
  `bibliamap-timeline` (a new additive file, so contract version 3 stays) and the view.
  **Risk:** low. **Worth doing in Phase 2.**
- **Sparse encoding** (omit `null` and `[]`): this saves only about 25 % of raw size on
  `people-minor.json` and did not change parse time in the test. It would also break the
  contract's presence rule. **Skip.**
- **Repeated text.** In `people-minor.json`, `periods` are 800 KB of the 2.4 MB, mostly the same
  "Estimated lifetime from the genealogy" label in two languages on each estimated person. A
  label key or a shared table would shrink the file a lot. **Cheap, optional,** and it fits into
  the slim-genealogy work.

### 3.9 Precomputed layouts at compile time (Rust)

Most layouts depend on the window, zoom, selection, locale (label widths) or the screen width.
So the compile step can only precompute the parts that depend on none of these: the full-view
chapter beeswarm, `lifeExtent` per person, the sorted eras, and the full Spiral geometry (3.9 ms).
Each is a few ms at most. **Gain:** small. **Cost:** contract additions and Rust code that
duplicates TS geometry (two implementations to keep in sync). **Skip for now.** The one
exception is the slim genealogy file in 3.8, which is data shaping, not layout.

### 3.10 Binary or columnar formats (MessagePack, FlatBuffers, typed-array columns)

**Gain:** faster parse and less heap. But the parse of a view's first files is about 8–20 ms on
the desktop, while brotli already makes the wire size small. A binary decoder in JS is often
*slower* than the native `JSON.parse` for object-shaped data. Columnar typed arrays help only
where the code reads them as columns, and the views read rows. **Cost:** a decoder in the bundle,
non-diffable committed data (the contract values readable git diffs), and changes in the Rust
writer. **Skip.**

### 3.11 Web Workers

**What could move:** `JSON.parse` and indexing of `people-minor.json`; `treeLayout` at level
"all"; Clusters `buildRelationshipComponents`; the Regions `chartLayout`.

- **Gain:** these are 5–30 ms on the desktop, so 20–150 ms long tasks on a phone. Moving them
  off the main thread would keep taps responsive while they run. But the results must come back
  through `postMessage`. A structured clone of a large object graph costs about as much as
  parsing it, and the store's object identity (the `EntryRef` maps) would have to live on one
  side. The views read the store synchronously in render, so a worker means async boundaries in
  every view.
- **Cost:** 3–5 days for a worker-backed store, plus a Vite worker entry.
- **Risk:** medium, from complexity and duplicated state.
- **Fit:** poor for the store as a whole. It is acceptable for one self-contained job that
  returns a small result: Clusters, which returns a summary, or a background "minor files
  ready" index.
- **Verdict: Phase 3, only if the live measurement shows a long task from one of these.** A
  smaller alternative is to schedule the work with `requestIdleCallback`, which the code already
  uses for idle loads, or to yield with `scheduler.yield()`.

### 3.12 WebAssembly

**What would actually move.** The Rust code in this repo runs at build time:

- `bibliamap-timeline` parses TOML, validates, compiles and writes JSON.
- `bibliamap-extractor` reads `.jwpub` files, builds edges and stats, and fetches verse text.
- `bibliamap-core` holds shared types and book tables.

None of it runs in the browser today, and the browser's hot code (packing, beeswarm, tree layout,
projection, React rendering) has no Rust counterpart. "Compile the existing Rust to wasm" would
therefore not speed up anything users wait for. It would mean *rewriting* the TS layout code in
Rust.

**When wasm beats JS, and why that does not apply here:**

- Wasm wins on long, tight numeric loops over flat memory, such as image and audio processing,
  physics, large force simulations, compression, cryptography, and parsers over megabytes of
  bytes. There, 1.5–3× over good JS is common.
- It does not win on code that works with JS objects, strings and `Map`s, which is all of the
  layout code here. The inputs are `Person` and `Chapter` objects and the outputs are coordinates
  plus labels for React. Every call would serialise the inputs across the boundary (with
  `serde-wasm-bindgen` or JSON strings) and build JS objects on the way back. That marshalling
  costs about as much as the 1–7 ms the computation takes today.
- Wasm cannot touch the DOM. Rendering and re-rendering SVG, the real cost (§2.4), stays in JS
  whatever the compute language is.
- **Best case:** if all layout moved to wasm and ran 2× faster with free marshalling, a phone
  would save about 5–15 ms per render. The same interaction costs about 80–200 ms in rendering,
  which §3.1 removes for no new toolchain.

**Costs and toolchain.**

- **Toolchain:** `rustup target add wasm32-unknown-unknown`, `wasm-bindgen-cli` (its version
  must match the `wasm-bindgen` crate exactly) or `wasm-pack`, and optionally `wasm-opt` from
  binaryen. **None of these is installed now** (`rustup target list --installed` shows only
  `x86_64-unknown-linux-gnu`; `wasm-pack`, `wasm-bindgen` and `wasm-opt` are not on `PATH`). Each
  is a download that needs the owner's approval, and CI would need them too.
- **Build:** the frontend Docker image builds with `node:24-alpine` only, and the generated data
  is committed so the image needs no Rust. Wasm would either add a Rust stage to the image
  (slower builds) or commit a `.wasm` artifact (a binary in git that must be rebuilt in step with
  the Rust source).
- **Bundle:** a module with `serde` + `serde_json` is typically 150–400 KB raw (about
  60–150 KB brotli). That is about the same as all of Main's first data. It adds a fetch and an
  instantiate step on the critical path of any view that needs it.
- **Serving:** nginx must send `application/wasm` (needed for `instantiateStreaming`), and
  `precompress.mjs` should include `.wasm`.

**Where wasm could make sense later (not for speed):**

- Client-side **validation of research submissions** with the exact Rust validator
  (`bibliamap-timeline`'s `validate`), so a contributor sees the same errors the compile step
  gives. That is code reuse and correctness, and it would live only on the submission page.
  `toml`, `serde_json` and `sha2` compile to wasm. The `std::fs` parts would need an in-memory
  input.
- A future feature with real numeric weight: a force layout of tens of thousands of verses,
  full-text search over all Bible text in the browser, or heavy geometry. Even then, a JS library
  or a precomputed index is usually enough.

**"Something like it".** Other technologies that also come up for this kind of problem:

- WebGL or WebGPU rendering of marks: overkill at 5,000 marks, where canvas 2D is enough.
- `OffscreenCanvas` in a worker: a possible later step after §3.4.
- The Scheduler API (`scheduler.yield`, `startTransition`): cheap, and it fits §3.1.

## 4. Recommendation

### Ranked by user-visible gain on a mid-range phone

| # | Do | Expected gain on a phone (estimate) | Cost | Risk |
| --- | --- | --- | --- | --- |
| 1 | **Map: project once, pan and zoom by transform, LOD coastline, rAF throttle** (§3.2) | drag frames from 100–400 ms to under 16 ms | 1–2 d | low |
| 2 | **Stop full re-renders on interactions:** static and overlay layers in Main and Regions, year cursor out of the lanes, stable page props so URL changes do not re-render the shell (§3.1) | taps and hovers on Main/Regions from about 80–200 ms to about 10–30 ms; no shell re-render during playback | 2–4 d | low–medium |
| 3 | **Gestures without per-event React state** (Genealogy pan and zoom, Main/Regions drag, URL written on gesture end) (§3.3, §3.1 point 3) | smooth pans, including Genealogy "Whole tree" | 1 d | low |
| 4 | **Prefetch the view chunk and its first data files at boot and on nav hover** (§3.6) | first paint of a timeline view 0.3–0.6 s sooner on slow 4G | 0.5 d | low |
| 5 | **`immutable` cache for `?v=` timeline files; versioned Bible data folder** (§3.7) | repeat visits without revalidation round trips | 1 h + 1 d | low |
| 6 | Slim `genealogy.json` from the compile step (§3.8) | Genealogy first paint without the 2.4 MB parse; about 10 MB less heap | 1–2 d | low |
| 7 | Canvas for the dense passive layers, if INP is still over budget after 1–3 (§3.4) | 3,000–8,000 fewer DOM nodes per view | 1–2 wk | medium |
| 8 | A worker for one heavy self-contained job, only on evidence (§3.11) | removes one long task | 2–3 d | medium |

### Skip

- **WebAssembly** for performance (§3.12): it does not address rendering, which is where the time
  goes. Reconsider it only for reusing the Rust validator on the submission page.
- **Binary or columnar data formats** (§3.10) and **sparse JSON**: small parse gains, and they
  lose readable diffs and the presence rule.
- **Splitting the data further per era** (§3.8): requests go up, bytes barely go down.
- **Layouts precomputed in Rust** (§3.9): two implementations for a few ms.
- **Service worker** (§3.7), until offline use is a goal.
- **A worker-backed store** (§3.11): too much churn for 20–30 ms of one-time work.

### Phased plan

**Phase 0: baseline (half a day).** From the parallel live measurement, record mobile INP and TBT
for these interactions: Main hover and tap, Main zoom and drag, Regions pointer-move, Map drag
and playback, and Genealogy "Whole tree" pan. Record the first-paint time per view too. Add
those rows to the budget table in [performance-report.md](performance-report.md). Suggested new
budgets: **INP ≤ 200 ms** for every interaction on the mobile profile, and **no long task over
100 ms during a pan or playback**.

**Phase 1: render hygiene and quick wins (about 1 week).** Items 1–5 above, in that order. Each
is self-contained and can ship alone. After each one, re-measure against Phase 0.

**Phase 2: data and density (about 1–2 weeks, only where Phase 1 left a view over budget).**
Item 6 (slim genealogy file, an additive contract change). Then item 7 (canvas), starting with
Main's full view and Genealogy "Whole tree", which are the two largest node counts.

**Phase 3: only on evidence.** Item 8 (one worker job). A service worker, if offline use becomes
a goal. Wasm, only for validator reuse on the research-submission page, after the owner approves
the toolchain downloads.

## Appendix: numbers at a glance

- Main first data: 5 files, 1.6 MB raw, ≈ 100 KB brotli, ≈ 8 ms parse, 3.8 MB heap (desktop).
- Largest file a view needs first: `people-minor.json` (Genealogy), 2.4 MB raw, 106 KB brotli,
  13–26 ms parse, 11 MB heap.
- Heaviest compute per render: Regions layout at 5.8 ms; Genealogy "all" layout at 7.3 ms.
- Heaviest per-frame compute: Map coastline `geoPath(land-50m)`, 25–80 ms.
- Largest DOMs: Regions with all lanes at 6,260 elements; Main full view at 5,243; Genealogy
  "Whole tree" at about 8,700.
- All CPU figures are from a desktop. Multiply by about 4–6 for a mid-range phone.
