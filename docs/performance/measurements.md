# BibliaMap performance measurements (main at 4fc602f, 2026-12-06)

Measurement only: no code was changed. Built with `npm run build` from `main` (what is deployed).
Another study covers the code and the options (WebAssembly, workers...).

## Summary

The site is not slow because of the amount of timeline data. The whole timeline data set is 6.8 MB raw
and 0.5 MB brotli, against 200 MB raw / 19.9 MB brotli for the Bible data. A cold load of any page is
0.3 to 0.7 MB on the wire and paints in about 1.3 to 1.8 s on an emulated mid-range phone. The cost
is **main-thread work to build very large SVGs** (about 5,200 SVG elements on the Main and Prophecies views
with the "Complete" set), which is cheap on a desktop (0.1 s) and heavy on a 4x slower CPU
(0.3 to 1.2 s per interaction). Details and ranking are in "Top 10 bottlenecks".

## Method

- Build: `frontend/` `npm run build`, then `node scripts/precompress.mjs dist` (the same brotli 11 / gzip 9
  siblings the Docker image makes). `vite preview` sends **no compression and no Cache-Control**
  (confirmed with curl: 207,708 B for `core.json`), so it is not used for numbers. Measurements are served by a
  small node server (scratch file, not committed) that mimics `frontend/nginx.conf`: serves `.br` when the client
  accepts it, else `.gz`, with the same `Cache-Control` per location (`index.html` no-cache,
  `/assets/` 1 year immutable, `/generated/` 1 h + stale-while-revalidate). Real TLS/HTTP2 latency is not included.
- Browser: Playwright 1.65 driving the installed Chromium 1228 headless shell, fresh context per page (cold HTTP cache),
  service workers blocked, Umami analytics script fails locally (not counted).
- **Mobile profile**: viewport 390x844, DPR 2, touch, CDP `Emulation.setCPUThrottlingRate` rate 4,
  `Network.emulateNetworkConditions` download 9 Mbit/s, upload 1.5 Mbit/s, latency 70 ms (Fast 4G-like).
  **Desktop profile**: 1280x800, no throttling, no network shaping (localhost).
- Metrics: `PerformanceObserver` for `paint`, `largest-contentful-paint`, `layout-shift` (no recent input),
  `longtask` (all buffered). Page considered loaded after `networkidle` + 2.5 s. TBT = sum of (long task - 50 ms).
  "Last long task ends" is the time-to-interactive proxy. Bytes from Resource Timing: `transferSize` (wire, headers
  included) and `decodedBodySize`. Heap = `JSHeapUsedSize` after `HeapProfiler.collectGarbage`.
  DOM = `document.getElementsByTagName('*')`, SVG = `svg, svg *` count.
- Interactions: Playwright mouse (no touch gestures; 25 moves, 16 ms apart for drags), `rAF` frame log
  during the action plus 700 ms settle, long tasks from the observer. SPA view switches use history navigation.
  A first single run was noisy, so the heaviest actions were repeated 5x and the median is reported
  ("to 2 rAF" = ms from the action until two animation frames have passed, i.e. next visible frame).
- CPU profiles: CDP `Profiler` (0.5 ms sampling) on the same flows at 4x throttling.
- Caveat: this machine's CPU is probably faster than a real mid-range phone, so 4x is an approximation.
  Numbers are indicative; compare rows with each other rather than against absolute targets.

## Per-page results (cold load)

Columns: bytes in KB. "JS (n / wire / decoded)" etc. count requests, wire KB, decoded KB.
Pages: `home` /, `read` /read/john/3, `verse` /verse/john/3/16, `study` /study, `insights` /insights,
`research` /research, `tl-*` /timeline[/regions|/map|/genealogy|/spiral|/prophecies|/review] (default set "all").
Wire sizes exclude the `index.html` document itself (about 3 KB).

#### 390x844, 4x CPU, Fast 4G-like network

| Page | FCP ms | LCP ms | CLS | Long tasks (n / total ms) | TBT ms | Last long task ends ms | Requests | Transferred KB | Decoded KB | JS (n/KB wire/KB decoded) | CSS | JSON | Fonts | Heap MB | DOM nodes | SVG elements |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| home | 1504 | 1776 | 0.071 | 5 / 605 | 355 | 1760 | 81 | 547 | 1728 | 57 / 199 / 617 | 10 / 36 / 166 | 8 / 190 / 825 | 3 / 121 / 120 | 4.3 | 372 | 83 |
| read | 1416 | 2356 | 0.757 | 6 / 547 | 247 | 2351 | 82 | 691 | 5633 | 57 / 199 / 617 | 10 / 36 / 166 | 9 / 332 / 4728 | 3 / 123 / 122 | 8.2 | 844 | 90 |
| verse | 1456 | 1924 | 0.129 | 7 / 736 | 386 | 2808 | 83 | 640 | 5376 | 57 / 199 / 617 | 10 / 36 / 166 | 10 / 281 / 4470 | 3 / 123 / 122 | 10.5 | 2949 | 1187 |
| study | 1468 | 1744 | 0.071 | 4 / 569 | 369 | 1721 | 73 | 318 | 864 | 57 / 199 / 617 | 10 / 36 / 166 | 1 / 1 / 1 | 2 / 81 / 81 | 2.6 | 354 | 114 |
| insights | 1760 | 1944 | 0.110 | 6 / 763 | 463 | 2230 | 83 | 568 | 1841 | 57 / 199 / 617 | 10 / 36 / 166 | 10 / 209 / 935 | 3 / 123 / 122 | 4.6 | 725 | 107 |
| research | 1392 | 1636 | 0.033 | 2 / 232 | 132 | 1372 | 78 | 391 | 1137 | 57 / 199 / 617 | 10 / 36 / 166 | 5 / 34 / 234 | 3 / 121 / 120 | 3.2 | 475 | 101 |
| tl-main | 1316 | 1880 | 0.060 | 8 / 837 | 437 | 2851 | 96 | 496 | 2654 | 71 / 232 / 706 | 11 / 37 / 169 | 8 / 105 / 1659 | 3 / 121 / 120 | 9.6 | 5721 | 5259 |
| tl-regions | 1328 | 1872 | 0.034 | 6 / 594 | 294 | 2659 | 92 | 444 | 2570 | 69 / 222 / 670 | 11 / 37 / 169 | 7 / 103 / 1650 | 2 / 81 / 81 | 8.6 | 4718 | 4112 |
| tl-map | 1324 | 1552 | 0.035 | 5 / 596 | 346 | 2205 | 90 | 590 | 2345 | 65 / 227 / 693 | 11 / 38 / 171 | 8 / 94 / 867 | 2 / 81 / 81 | 8.4 | 993 | 603 |
| tl-genealogy | 1344 | 1596 | 0.031 | 3 / 311 | 161 | 2018 | 88 | 516 | 4049 | 65 / 218 / 670 | 11 / 37 / 169 | 7 / 179 / 3128 | 2 / 81 / 81 | 8.3 | 675 | 137 |
| tl-spiral | 1344 | 1580 | 0.032 | 5 / 497 | 247 | 2184 | 87 | 470 | 2568 | 64 / 212 / 645 | 11 / 37 / 168 | 6 / 99 / 1634 | 3 / 121 / 120 | 7.3 | 2064 | 1268 |
| tl-prophecies | 1388 | 1696 | 0.040 | 8 / 975 | 575 | 2676 | 91 | 446 | 2590 | 67 / 223 / 682 | 11 / 37 / 168 | 8 / 105 / 1659 | 2 / 81 / 81 | 8.7 | 5606 | 5237 |
| tl-review | 1460 | 2080 | 0.026 | 6 / 552 | 252 | 2056 | 80 | 534 | 2308 | 60 / 206 / 634 | 11 / 37 / 169 | 3 / 169 / 1384 | 3 / 121 / 120 | 4.7 | 650 | 56 |

#### 1280x800, no throttling, localhost

| Page | FCP ms | LCP ms | CLS | Long tasks (n / total ms) | TBT ms | Last long task ends ms | Requests | Transferred KB | Decoded KB | JS (n/KB wire/KB decoded) | CSS | JSON | Fonts | Heap MB | DOM nodes | SVG elements |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| home | 1724 | 1944 | 0.000 | 6 / 636 | 336 | 1897 | 81 | 547 | 1728 | 57 / 199 / 617 | 10 / 36 / 166 | 8 / 190 / 825 | 3 / 121 / 120 | 4.2 | 372 | 83 |
| read | 692 | 1132 | 0.033 | 1 / 58 | 8 | 675 | 83 | 731 | 5673 | 57 / 199 / 617 | 10 / 36 / 166 | 9 / 332 / 4728 | 4 / 163 / 162 | 8.1 | 849 | 90 |
| verse | 416 | 640 | 0.089 | 3 / 201 | 51 | 1176 | 84 | 680 | 5415 | 57 / 199 / 617 | 10 / 36 / 166 | 10 / 281 / 4470 | 4 / 163 / 162 | 10.8 | 3357 | 1561 |
| study | 452 | 788 | 0.000 | 0 / 0 | 0 | 0 | 74 | 358 | 904 | 57 / 199 / 617 | 10 / 36 / 166 | 1 / 1 / 1 | 3 / 121 / 120 | 2.5 | 354 | 114 |
| insights | 472 | 820 | 0.000 | 0 / 0 | 0 | 0 | 84 | 607 | 1880 | 57 / 199 / 617 | 10 / 36 / 166 | 10 / 209 / 935 | 4 / 163 / 162 | 4.6 | 725 | 107 |
| research | 496 | 904 | 0.000 | 1 / 54 | 4 | 477 | 78 | 391 | 1137 | 57 / 199 / 617 | 10 / 36 / 166 | 5 / 34 / 234 | 3 / 121 / 120 | 3.1 | 475 | 101 |
| tl-main | 900 | 1368 | 0.005 | 2 / 355 | 255 | 1579 | 96 | 496 | 2654 | 71 / 232 / 706 | 11 / 37 / 169 | 8 / 105 / 1659 | 3 / 121 / 120 | 9.7 | 5721 | 5259 |
| tl-regions | 656 | 936 | 0.000 | 3 / 289 | 139 | 1176 | 93 | 484 | 2610 | 69 / 222 / 670 | 11 / 37 / 169 | 7 / 103 / 1650 | 3 / 121 / 120 | 8.6 | 4718 | 4112 |
| tl-map | 516 | 820 | 0.000 | 2 / 180 | 80 | 985 | 91 | 630 | 2385 | 65 / 227 / 693 | 11 / 38 / 171 | 8 / 94 / 867 | 3 / 121 / 120 | 8.4 | 993 | 603 |
| tl-genealogy | 836 | 1188 | 0.000 | 3 / 265 | 115 | 1397 | 89 | 556 | 4088 | 65 / 218 / 670 | 11 / 37 / 169 | 7 / 179 / 3128 | 3 / 121 / 120 | 8.3 | 686 | 148 |
| tl-spiral | 1228 | 2212 | 0.000 | 10 / 928 | 428 | 2199 | 87 | 470 | 2568 | 64 / 212 / 645 | 11 / 37 / 168 | 6 / 99 / 1634 | 3 / 121 / 120 | 7.3 | 2064 | 1268 |
| tl-prophecies | 520 | 796 | 0.000 | 2 / 150 | 50 | 895 | 92 | 486 | 2630 | 67 / 223 / 682 | 11 / 37 / 168 | 8 / 105 / 1659 | 3 / 121 / 120 | 8.7 | 5606 | 5237 |
| tl-review | 540 | 828 | 0.000 | 0 / 0 | 0 | 0 | 80 | 534 | 2308 | 60 / 206 / 634 | 11 / 37 / 169 | 3 / 169 / 1384 | 3 / 121 / 120 | 4.6 | 635 | 56 |

Before first paint (requests started before FCP, mobile):
- home: html 2/0KB, js 57/199KB, css 10/36KB, json 3/3KB, font 2/81KB, img 1/1KB; largest: verse-text/19.psalms.json 72KB, verse-text/01.genesis.json 59KB, assets/react-vendor-Cm2vDcyR.js 57KB
- read: html 2/0KB, js 57/199KB, css 10/36KB, json 4/125KB, font 2/81KB, img 1/1KB; largest: nwtsty/chapters.json 122KB, study-notes/43.john.json 80KB, assets/react-vendor-Cm2vDcyR.js 57KB
- verse: html 2/0KB, js 57/199KB, css 10/36KB, json 6/132KB, font 2/81KB, img 1/1KB; largest: nwtsty/chapters.json 122KB, verse-text/01.genesis.json 59KB, assets/react-vendor-Cm2vDcyR.js 57KB
- study: html 2/0KB, js 57/199KB, css 10/36KB, json 1/1KB, font 2/81KB, img 1/1KB; largest: assets/react-vendor-Cm2vDcyR.js 57KB, assets/literata-latin-wght-normal-DLxlUchJ.woff2 52KB, assets/instrument-sans-latin-wght-normal-BbzFLZTg.woff2 30KB
- insights: html 2/0KB, js 57/199KB, css 10/36KB, json 5/8KB, font 2/81KB, img 1/1KB; largest: verse-text/19.psalms.json 72KB, verse-text/01.genesis.json 59KB, assets/react-vendor-Cm2vDcyR.js 57KB
- research: html 2/0KB, js 57/199KB, css 10/36KB, json 2/2KB, font 2/81KB, img 1/1KB; largest: assets/react-vendor-Cm2vDcyR.js 57KB, assets/literata-latin-wght-normal-DLxlUchJ.woff2 52KB, assets/jetbrains-mono-latin-wght-normal-B9CIFXIH.woff2 40KB
- tl-main: html 2/0KB, js 57/199KB, css 10/36KB, json 2/2KB, font 2/81KB, img 1/1KB; largest: assets/react-vendor-Cm2vDcyR.js 57KB, assets/literata-latin-wght-normal-DLxlUchJ.woff2 52KB, assets/jetbrains-mono-latin-wght-normal-B9CIFXIH.woff2 40KB
- tl-regions: html 2/0KB, js 57/199KB, css 10/36KB, json 2/2KB, font 2/81KB, img 1/1KB; largest: assets/react-vendor-Cm2vDcyR.js 57KB, assets/literata-latin-wght-normal-DLxlUchJ.woff2 52KB, all/people.json 37KB
- tl-map: html 2/0KB, js 57/199KB, css 10/36KB, json 2/2KB, font 2/81KB, img 1/1KB; largest: assets/land-50m-B7heijyN.json 149KB, assets/react-vendor-Cm2vDcyR.js 57KB, assets/literata-latin-wght-normal-DLxlUchJ.woff2 52KB
- tl-genealogy: html 2/0KB, js 57/199KB, css 10/36KB, json 2/2KB, font 2/81KB, img 1/1KB; largest: all/people-minor.json 107KB, assets/react-vendor-Cm2vDcyR.js 57KB, assets/literata-latin-wght-normal-DLxlUchJ.woff2 52KB
- tl-spiral: html 2/0KB, js 61/209KB, css 10/36KB, json 2/2KB, font 2/81KB, img 1/1KB; largest: assets/react-vendor-Cm2vDcyR.js 57KB, assets/literata-latin-wght-normal-DLxlUchJ.woff2 52KB, assets/jetbrains-mono-latin-wght-normal-B9CIFXIH.woff2 40KB
- tl-prophecies: html 2/0KB, js 57/199KB, css 10/36KB, json 2/2KB, font 2/81KB, img 1/1KB; largest: assets/react-vendor-Cm2vDcyR.js 57KB, assets/literata-latin-wght-normal-DLxlUchJ.woff2 52KB, all/people.json 37KB
- tl-review: html 2/0KB, js 57/199KB, css 10/36KB, json 2/2KB, font 2/81KB, img 1/1KB; largest: timeline/checklists.json 167KB, assets/react-vendor-Cm2vDcyR.js 57KB, assets/literata-latin-wght-normal-DLxlUchJ.woff2 52KB

Reading the tables:

- Every page loads the same shell before it can render: 57 JS requests (about 199 KB brotli, 617 KB decoded),
  10 CSS files (36 KB brotli, 166 KB decoded), 2 to 3 font files (81 to 121 KB). That is the floor of about
  350 KB wire and FCP of 1.3 to 1.5 s on the mobile profile for every page, including `study`.
- "Before first render" (requests started before FCP): the whole shell, plus on `read`/`verse`
  `nwtsty/chapters.json` (122 KB wire, 2.9 MB decoded), on timeline pages the manifest and `datasets.json`
  only. Timeline data files (`core`, `chapters`, `events`, `people`, `prophecies`) start about 500 ms later
  (about 700 ms desktop trace), after the view chunk has loaded: a waterfall of shell JS -> manifest -> view chunk
  -> data (see bottleneck 8).
- Timeline data per view (wire / decoded): main 105 KB / 1.66 MB, regions 103 KB / 1.65 MB, map 94 KB / 0.87 MB
  (+ `land-50m` world atlas 149 KB wire), genealogy 179 KB / 3.1 MB (`people-minor.json` is 2.5 MB decoded),
  spiral 99 KB / 1.63 MB, prophecies 105 KB / 1.66 MB, review 169 KB / 1.4 MB (`checklists.json`).
- Home fetches the verse text of four books (Psalms, Genesis, John, Romans: 185 KB wire, 806 KB decoded)
  at start-up.

## Interaction cost

### Heaviest actions, median of 5 runs (action -> second animation frame, long-task total / max)

| Action | Mobile (4x CPU) | Desktop |
|---|---|---|
| Main: switch "Verified only" (42 SVG elements) | 236 ms / 0 | 81 ms / 0 |
| Main: switch back to "Complete" (5,236 SVG elements) | 408 ms / 293 / 281 | 112 ms / 55 |
| Main: open an event or person | 189 ms / 129 / 65 | 60 ms / 0 |
| Main: zoom in (button, full window) | 260 ms / 138 | 78 ms / 0 |
| Main: period segment click | 144 ms / 85 | 44 ms / 0 |
| Return to Main from another view (data cached) | 320 ms / 246 / 195 | 74 ms / 0 |
| Switch to Regions | 44 ms / 247 / 99 | 28 ms / 0 |
| Regions: open a person | 138 ms / 68 | 44 ms / 0 |
| Switch to Map | 50 ms / 298 / 298 | 28 ms / 67 |
| Map: zoom in button | 174 ms / 96 | 61 ms / 0 |
| Switch to Genealogy | 32 ms / 85 | 28 ms / 0 |
| Switch to Spiral | 39 ms / 125 / 68 | 27 ms / 0 |
| Switch to Prophecies | 33 ms / 168 / 168 | 52 ms / 0 |
| Switch to Review | 48 ms / 0 | 26 ms / 0 |

Note: for view switches the first frame is the loading state; the long tasks after it are the real render cost,
which is why "to 2 rAF" is small and the long-task column is the one to read.

### Single-run flows (mobile 4x unless noted; desktop worst values in brackets)

| Action | Long tasks (n / total / max ms) | Frames |
|---|---|---|
| Main: toggle Complete, first time | 4 / 1843 / 1201 [desktop 1 / 114] | one 1.4 s frame |
| Main: zoom out button | 1 / 889 / 889 | one 0.9 s frame |
| Main: zoom in button | 2 / 650 / 598 | |
| Main: period segment click | 3 / 705 / 495 | |
| Main: open an event (first) | 3 / 854 / 298 | one 550 ms frame |
| Main: drag pan 25 moves, full window | 2 / 156 / 98 | p95 frame 33 ms |
| Main: drag the period window | 1 / 55 / 55 | p95 17 ms |
| Main: Ctrl+wheel zoom x3 | 0 | 17 ms |
| Switch to Regions (first) | 4 / 766 / 476 | |
| Regions: open person (first) | 6 / 1145 / 397 | |
| Switch to Map (first, loads d3-geo + atlas) | 8 / 1963 / 1264 [desktop 1 / 190] | 300 ms frames |
| Map: zoom in x3 | 3 / 1448 / 567 | |
| Map: drag pan | 1 / 53 / 53 | p95 33 ms |
| Switch to Genealogy (first) | 1 / 331 / 331 | |
| Genealogy: drag pan, zoom x3 | 1 / 67, 1 / 71 | p95 17 to 50 ms |
| Switch to Spiral (first) | 3 / 1263 / 717 | one 1.17 s frame |
| Spiral: drag | 7 / 494 / 118 | 3 frames > 50 ms |
| Switch to Prophecies | 2 / 113 / 61 | |
| Prophecies: drag | 11 / 854 / 117 | 7 frames > 50 ms |
| Back to Main (single run) | 3 / 1069 / 763 | one 0.98 s frame |
| Search: open dialog / type "john 3:16" | 0 | fine |
| Search: Enter -> verse page | 5 / 511 / 134 [desktop 1 / 159] | 5 frames > 50 ms |
| Search: type "love one another" | 1 / 91 / 91 [desktop 50] | 4 frames > 50 ms |
| Verse: next verse key | 2 / 124 / 65 | |
| Read: scroll | 0 | 17 ms |

Single runs are noisier than medians (first use includes chunk parse and JIT warm-up); both are shown on purpose.
Dragging and wheel zoom are cheap on the time charts (frame time p95 17 to 33 ms on desktop, 17 to 50 ms mobile);
drags on Spiral and Prophecies at 4x show 7 slow frames. Search typing does not produce long tasks.
Mouse events were used for drags (no touch gestures), so real-phone scrolling/touch costs are not covered.

### Heap, DOM, caching of data

- JS heap (after GC) on the SPA tour: Main 9.5 MB, +Regions 11.4, +Map 13.0, +Genealogy 16.4, +Spiral 18.0,
  +Prophecies 19.5, back to Main 20.2, Review 18.6 MB. About 10 MB growth for all seven views; nothing leaks
  to a worrying size, but data of visited views is never released (see also `generatedCache` and the timeline `cache`).
- Data is fetched once per page lifetime: returning to Main after visiting every other view issued 0 new
  `/generated/` requests (in-memory promise caches in `src/data/generated.ts` and `src/timeline/data/cache.ts`).
  Full reloads rely on the HTTP cache (`max-age=3600`, then `stale-while-revalidate=604800`).
- DOM / SVG element count (desktop = mobile): main 5,721 / 5,259, regions 4,718 / 4,112, prophecies 5,606 / 5,237,
  spiral 2,064 / 1,268, map 993 / 603, genealogy 686 / 148, review 635 / 56, verse 3,357 / 1,561, read 849 / 90.
  Verified-only Main: 42 SVG elements.

## Build output

`dist/` is 216 MB, almost entirely `generated/` JSON (1,888 files, 218.6 MB raw, 19.9 MB brotli, 29.0 MB gzip).
Other: 87 JS files 1,037 KB raw / 345 KB gzip / 310 KB brotli, 17 CSS files 193 KB raw / 46 KB gzip / 40 KB brotli,
21 font files 469 KB (woff2, not recompressed), 15 other files 909 KB.
Initial entry: `index-DUmxK7z1.js` + `react-vendor` + `bookSlugs` + `rolldown-runtime` + `index-*.css`;
the other 55+ JS chunks are fetched during the first render (route chunks, i18n, shared).
Sizes in KB: raw / gzip / brotli.

Largest JS chunks:

| Chunk | Raw | gzip | brotli |
|---|---|---|---|
| react-vendor | 213.1 | 65.7 | 56.6 |
| it (translations) | 82.6 | 21.4 | 19.3 |
| en (translations) | 76.8 | 20.0 | 17.3 |
| index (entry) | 53.3 | 18.8 | 16.7 |
| VersePage | 44.9 | 13.8 | 12.5 |
| MainView | 41.7 | 14.0 | 12.7 |
| MapView | 40.2 | 13.6 | 12.4 |
| StudyPage | 31.5 | 9.3 | 8.4 |
| RegionsView | 29.4 | 10.0 | 9.2 |
| PropheciesView | 27.1 | 9.0 | 8.2 |
| ReadPage | 25.6 | 8.2 | 7.5 |
| geo-vendor (d3-geo, topojson) | 23.3 | 8.8 | 8.0 |
| d3-vendor | 21.4 | 5.3 | 4.8 |
| SpiralView | 20.8 | 7.3 | 6.6 |
| GenealogyView | 20.0 | 7.2 | 6.6 |
| shared | 19.2 | 7.0 | 6.3 |

Largest CSS: `index` 75.8 / 16.7 / 14.4, `shared` 22.2 / 4.6 / 4.1, `VersePage` 18.6 / 4.0 / 3.5, `labels` 13.4 / 2.9 / 2.6,
`ReadPage` 12.0 / 2.8 / 2.5.

Top 20 generated JSON files (default dataset `nwtsty` is the one loaded; the others are alternative translations):

| File | Raw | gzip | brotli |
|---|---|---|---|
| rbi8/edges/combined.compact.json | 4729.4 | 822.5 | 406.4 |
| rbi8/edges/crossrefs.compact.json | 4729.4 | 822.5 | 406.4 |
| rbi8/verse-index.json | 4026.5 | 423.8 | 173.1 |
| nwt/verse-index.json | 4023.4 | 423.4 | 173.0 |
| nwtsty/verse-index.json | 4023.4 | 423.4 | 173.0 |
| nwtsty-i/verse-index.json | 4014.3 | 423.5 | 173.1 |
| nwtsty/edges/combined.compact.json | 3053.9 | 583.4 | 318.1 |
| nwtsty-i/edges/combined.compact.json | 3009.8 | 573.2 | 312.9 |
| rbi8/chapters.json | 2875.6 | 281.1 | 121.7 |
| nwt/chapters.json | 2873.5 | 280.8 | 121.5 |
| nwtsty/chapters.json | 2873.5 | 280.8 | 121.5 |
| nwtsty-i/chapters.json | 2864.0 | 280.6 | 121.4 |
| nwtsty/edges/crossrefs.compact.json | 2478.6 | 459.9 | 243.7 |
| nwtsty-i/edges/crossrefs.compact.json | 2473.2 | 458.7 | 243.2 |
| timeline/all/people-minor.json | 2423.4 | 149.1 | 106.3 |
| nwt/edges/combined.compact.json | 2392.8 | 448.7 | 237.6 |
| nwt/edges/crossrefs.compact.json | 2392.8 | 448.7 | 237.6 |
| rbi8/adjacency/target/19.psalms.json | 1994.4 | 170.4 | 119.4 |
| rbi8/adjacency/source/19.psalms.json | 1872.0 | 139.6 | 89.7 |
| timeline/checklists.json | 1377.6 | 213.8 | 166.3 |

Per directory (files, raw MB, brotli MB): nwtsty 414 files 50.6 / 4.8, nwtsty-i 414 / 50.1 / 4.9, rbi8 348 / 59.9 / 4.8,
nwt 348 / 38.8 / 3.3, compare 265 / 2.3 / 0.6, timeline 98 / 6.7 / 0.5 (`all/` core+chapters+events+people+prophecies+...
4.2 MB raw / 0.2 MB brotli; `all/passages` 32 files 0.85 MB; `checked/` 0.4 MB raw / 8 KB brotli).
Several files are identical or near-identical across datasets (`combined.compact.json` = `crossrefs.compact.json` in
`rbi8` and `nwt`; `chapters.json` and `verse-index.json` have identical sizes in `nwt` and `nwtsty` and differ by under 0.5 % in `nwtsty-i`).
That costs disk and image size, not user load time, because only the selected dataset is fetched.

## Compression and cache headers (from `frontend/nginx.conf` and `frontend/Dockerfile`)

- Static brotli 11 and gzip 9 siblings are written at build time (`scripts/precompress.mjs`) and served with
  `brotli_static on; gzip_static on`; `/generated/` has only `.br`/`.gz` in the image (`gzip_static always; gunzip on`).
  On-the-fly gzip level 6 is the fallback. Fonts (woff2) and PNG are not recompressed. This is good: `core.json`
  207,708 B -> 25,855 B on the wire.
- `index.html`: `Cache-Control: no-cache` (one conditional request per visit, correct for a shell that references hashed files).
- `/assets/*`: `public, max-age=31536000, immutable` (hashed files; good). Fonts live here too.
- `/generated/*`: `public, max-age=3600, stale-while-revalidate=604800`, ETag/Last-Modified from nginx, not hashed.
  Good for repeat visits (instant from cache, revalidate in the background); but after a data deploy users can see old data
  for up to an hour, and mixed old/new files are possible for a cross-file set (for example `core.json` new, `people.json` old).
- Not covered: files in the web root (`og-image.png`, icons, `site.webmanifest`, `robots.txt`) have no explicit
  Cache-Control (heuristic caching). Minor. Umami script is third-party (`defer`, does not block render).
- No Brotli or HTTP/2 measurement against the live server was made (live server not touched). `vite preview`
  sends nothing compressed and `no-cache` on everything, so do not use it for performance work.

## Top 10 bottlenecks, ranked by user impact

1. **Big SVG charts render synchronously on the main thread (Main, Prophecies, Regions: 4,100 to 5,300 SVG elements).**
   Mobile 4x: toggling to the "Complete" set takes a 281 ms median long task (1.2 s on first use, one 1.4 s frame);
   zoom out button 889 ms and zoom in 598 ms single run (138 ms median); returning to Main 195 to 763 ms; first load of
   Main has a 721 ms inclusive React render (`Fd` in `react-vendor`) in the 4x profile, with `createElementNS`,
   `setAttribute`, `appendChild` and GC on top. Desktop is 55 to 114 ms. The "Verified only" set has 42 elements and
   is never a problem, so the cost scales with element count, not with the data size on the wire.
2. **Forced synchronous layout in the period strip.** The single biggest self-time function in the 4x profiles is
   `t` in `ZoomBar-*.js` (column 1843): the `ResizeObserver` callback `t=()=>S(e.clientWidth)` of `PeriodStrip`
   (`src/timeline/ui/PeriodStrip.tsx`, `useLayoutEffect`). Reading `clientWidth` right after the large SVG is
   mounted forces a full layout of the page: 137 to 156 ms self on Main load, 91 ms on the Complete toggle,
   82 ms on return to Main, 99 ms on Prophecies. Same shape on every view that has the strip.
3. **Layout shift on the reader.** `/read/john/3` on mobile has CLS **0.757** (single shift of 0.74 at about 2.3 s:
   `.read-layout`, `.read-toolbar`, `.read-nav` and the surface card move down 57 px when the chapter data arrives).
   Also `p.mobile-credit` shifts on every page (0.018 to 0.07 on home, study, insights; verse 0.129, insights 0.11).
   Google's "good" limit is 0.1. Cause of the 57 px insertion was not isolated here.
4. **Map view first use.** Switching to Map the first time costs 8 long tasks / 1.96 s (max 1.26 s) at 4x
   (median 298 ms on later visits, 190 ms desktop): `d3-geo` projection work (`v`, `k`, `point` in `geo-vendor`
   about 200 ms self), plus the 149 KB `land-50m` world atlas fetched at first draw (it is a JSON in `assets/`,
   fetched before the map can show) and +1.6 MB heap. Zoom in button x3: 1.45 s of long tasks.
5. **Fixed start-up cost for every page.** 57 JS requests (199 KB brotli, 617 KB decoded), 10 CSS files and 2 to 3
   fonts before the first paint; FCP 1.3 to 1.8 s on the mobile profile on every page, even `study` (no data at all).
   Both translation chunks `it` (83 KB raw) and `en` (77 KB raw) are in this set; `react-vendor` is 213 KB raw.
   Home also prefetches four book texts (185 KB wire, 806 KB decoded) and parses them, and its mobile TBT is 355 ms (605 ms of long tasks).
6. **Spiral and Prophecies on mobile.** Spiral: desktop LCP 2.2 s (worst desktop page), 10 long tasks / 928 ms
   total, mobile switch 1.26 s of long tasks (717 ms max, one 1.17 s frame); 1,076 `path` elements. Prophecies: drag
   with 11 long tasks / 854 ms and 7 slow frames at 4x, mobile TBT 575 ms (highest of all pages).
7. **Verse and Read pages build large DOMs.** `/verse` has 3,357 DOM nodes (1,561 SVG), 10.8 MB heap (highest of
   the first-load pages); "Enter" in search -> verse page is 511 ms of long tasks (5 tasks, 5 slow frames), and the
   profile of read -> verse shows about 1.7 s of "(program)" time (style, layout, paint) at 4x. `chapters.json` is
   fetched on `read` and `verse` (122 KB wire, 2.9 MB decoded JSON parse) before the first render.
8. **Request waterfall on timeline pages.** Data files (`core`, `chapters`, `events`, `people`, `prophecies`) start only
   after shell JS -> `manifest.json` -> view chunk -> `datasets.json` (about 700 ms on desktop, 1.4 s on mobile).
   The data itself is small (105 KB wire for Main); the latency is the chain, not the size.
9. **Genealogy data volume.** `people-minor.json` is 2.5 MB decoded (107 KB wire), total 3.1 MB decoded JSON for the view;
   mobile TBT 161 ms, LCP 1.6 s, so it is currently fine, but this is the file that grows with the people list
   (the other timeline files are under 0.9 MB decoded). `review` loads `checklists.json` 1.4 MB decoded for a rarely used page.
10. **Retained memory and cache policy.** Heap grows from 9.5 to 20 MB over a tour of all views (data and stores of
    visited views are kept; harmless today, relevant on low-memory phones). `/generated/` is cached for only 1 h and not
    content-hashed, so each revalidation after an hour is a request per file for non-immutable data (cheap: 304),
    and a data deploy can briefly mix old and new files.

Not a bottleneck (measured): wire size of timeline data (0.5 MB brotli in total), drag/pan frame rate on the time charts
and the genealogy tree, wheel zoom, search typing, desktop performance in general (all long tasks under 200 ms,
except Spiral LCP 2.2 s and Map first use 190 ms), and brotli/gzip/caching configuration.

## Files

Scratch scripts and raw results (not committed) were kept outside the repository: page-load harness,
interaction harness, 5x repeat harness, CPU profile script, nginx-like static server.

## Baseline on feat/mobile (harness)

Measured on `feat/mobile` 5136d5f (after wave D) with the committed harness: `cd frontend && npm run build && node scripts/precompress.mjs dist && npm run perf:measure -- --profile mobile --runs 3 --out m.json` (same for `desktop`). Full data: [baseline-2026-12-06.json](baseline-2026-12-06.json). Method as in "Method" above: `frontend/scripts/perf/serve.mjs` mimics `nginx.conf`, `frontend/scripts/perf/measure.mjs` drives Chromium 149 headless shell (Playwright 1.61), fresh context per run, median of 3 runs. Mobile = 390x844 DPR 2 touch, 4x CPU, 9/1.5 Mbit/s 70 ms; desktop = 1280x800 unthrottled. Interactions use history navigation for view switches (the view tabs are behind a menu on a phone) and mouse events for drags. "LT" = long tasks (count / total ms); "to 2 rAF" = action to second animation frame (for the Prophecies drag it includes the 25 moves x 16 ms the script spends dragging, so read the long-task and slow-frame columns).

**Noise warning:** this WSL machine is noisy. Between repeated full runs the same mobile interaction moved a lot (Main tap 365 / 505 / 1521 ms to 2 rAF; Main TBT 339 / 436 / 1062 ms), and the first desktop pages of the last run were 3-5x slower than in the run before. Compare only differences well beyond that; rerun with `--runs 5` before concluding anything small.

#### Page loads

| Page (mobile) | FCP ms | LCP ms | CLS | LT n | LT ms | TBT ms | Last LT ms | KB wire | SVG |
|---|---|---|---|---|---|---|---|---|---|
| home | 1252 | 1556 | 0.126 | 2 | 170 | 70 | 1258 | 550 | 87 |
| read | 1260 | 2100 | 0.697 | 3 | 212 | 60 | 1950 | 695 | 94 |
| verse | 1324 | 1856 | 0.096 | 5 | 427 | 177 | 2046 | 644 | 1191 |
| study | 1220 | 1484 | 0.126 | 1 | 118 | 67 | 1209 | 322 | 118 |
| insights | 1280 | 1580 | 0.127 | 3 | 233 | 83 | 1722 | 571 | 111 |
| research | 1220 | 1492 | 0.032 | 1 | 99 | 49 | 1205 | 352 | 110 |
| tl-main | 1248 | 1824 | 0.044 | 5 | 559 | 326 | 2511 | 504 | 5267 |
| tl-regions | 1252 | 1520 | 0.139 | 4 | 430 | 227 | 2234 | 452 | 3272 |
| tl-map | 1272 | 1540 | 0.035 | 3 | 405 | 228 | 2068 | 597 | 282 |
| tl-genealogy | 1248 | 1520 | 0.035 | 2 | 199 | 99 | 1936 | 522 | 172 |
| tl-spiral | 1364 | 1624 | 0.035 | 5 | 492 | 242 | 2029 | 480 | 506 |
| tl-prophecies | 1288 | 1540 | 0.047 | 4 | 514 | 314 | 2436 | 457 | 5261 |
| tl-review | 1328 | 2012 | 0.047 | 4 | 304 | 104 | 1978 | 537 | 67 |

| Page (desktop) | FCP ms | LCP ms | CLS | LT n | LT ms | TBT ms | Last LT ms | KB wire | SVG |
|---|---|---|---|---|---|---|---|---|---|
| home | 668 | 1072 | 0 | 2 | 172 | 72 | 1011 | 550 | 93 |
| read | 664 | 1228 | 0.002 | 3 | 253 | 103 | 1145 | 734 | 100 |
| verse | 1004 | 1776 | 0.089 | 11 | 1108 | 608 | 2509 | 684 | 1571 |
| study | 744 | 1084 | 0 | 2 | 146 | 46 | 996 | 361 | 124 |
| insights | 1048 | 1736 | 0 | 6 | 534 | 234 | 1537 | 611 | 117 |
| research | 360 | 712 | 0 | 1 | 51 | 1 | 343 | 395 | 111 |
| tl-main | 160 | 476 | 0 | 1 | 93 | 43 | 566 | 504 | 5263 |
| tl-regions | 168 | 480 | 0 | 0 | 0 | 0 | 0 | 492 | 4122 |
| tl-map | 172 | 476 | 0 | 1 | 79 | 29 | 565 | 637 | 604 |
| tl-genealogy | 152 | 456 | 0 | 0 | 0 | 0 | 0 | 562 | 158 |
| tl-spiral | 152 | 512 | 0 | 0 | 0 | 0 | 0 | 480 | 1279 |
| tl-prophecies | 152 | 456 | 0 | 1 | 53 | 3 | 502 | 497 | 5247 |
| tl-review | 168 | 472 | 0 | 0 | 0 | 0 | 0 | 537 | 66 |

#### Interactions

| Action (mobile) | to 2 rAF ms | LT n | LT ms | LT max ms | slow frames |
|---|---|---|---|---|---|
| main-tap | 1521 | 5 | 1418 | 913 | 5 |
| main-set-checked | 593 | 1 | 343 | 289 | 3 |
| main-set-complete | 419 | 1 | 97 | 97 | 4 |
| main-zoom-in | 533 | 1 | 213 | 213 | 2 |
| main-zoom-out | 413 | 1 | 190 | 190 | 1 |
| main-view-return | 402 | 3 | 342 | 216 | 2 |
| prophecies-drag | 2064 | 1 | 90 | 72 | 4 |
| map-first-use | 764 | 2 | 247 | 145 | 3 |
| map-zoom-3 | 840 | 3 | 513 | 232 | 3 |

| Action (desktop) | to 2 rAF ms | LT n | LT ms | LT max ms | slow frames |
|---|---|---|---|---|---|
| main-tap | 111 | 0 | 0 | 0 | 0 |
| main-set-checked | 98 | 0 | 0 | 0 | 0 |
| main-set-complete | 83 | 1 | 72 | 72 | 1 |
| main-zoom-in | 128 | 0 | 0 | 0 | 0 |
| main-zoom-out | 128 | 0 | 0 | 0 | 0 |
| main-view-return | 85 | 1 | 50 | 50 | 0 |
| prophecies-drag | 907 | 0 | 0 | 0 | 0 |
| map-first-use | 930 | 1 | 71 | 71 | 1 |
| map-zoom-3 | 234 | 0 | 0 | 0 | 0 |

PeriodStrip forced layout (Main load, Chrome trace, layout events with a JS stack whose top frame is in the ZoomBar chunk that holds `PeriodStrip`): mobile 196.3 ms in 35 layouts, desktop 30.9 ms (all stack-carrying layouts: mobile 237.5 ms, desktop 45.2 ms). Reader CLS on `/read/john/3` is the `read` row.

#### Differences from the study (main 4fc602f)

- Mixed after wave D: Main tap is unstable (365 / 505 / 1,521 ms to 2 rAF over three full runs; study 189-550 ms), so no conclusion, zoom buttons 0.4-0.5 s with one 190-210 ms long task (study: 650-889 ms), Prophecies drag now 1 long task / 90 ms or none (study: 11 / 854 ms), Map first use 764 ms / 247 ms of long tasks (study: 1,963 ms), Map 3 zoom-ins 513 ms (study: 1,448 ms). Regions has 3,272 SVG elements (study 4,112), Spiral 506 (1,268), Map 282 (603), Genealogy 172 (137), Main 5,267 (5,259, unchanged), Prophecies 5,261 (unchanged).
- Whole-page TBT on the mobile profile is lower for Spiral/Prophecies/Genealogy/Map (about 100-310 ms vs 160-575); Main is about the same.
- CLS: `read` 0.697 (study 0.757, still far above 0.1), home/study/insights 0.126 (study 0.07-0.11, slightly worse), Regions 0.139 (study 0.034, worse).
- PeriodStrip forced layout is about 180-200 ms in the trace (study: 137-156 ms self time); the measure differs (wall time of the layouts, not profiler self time), so treat it as the same problem, not a regression.
- Desktop page loads here are faster than the study (FCP 150-220 ms vs 400-1,700 ms) on quiet runs; the study's desktop numbers looked inflated by its own load. Not comparable, keep this table as the new baseline.
