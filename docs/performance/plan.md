# Performance plan (PM synthesis, 2026-12-06)

Sources: [architecture.md](architecture.md) (CPU timings of the real functions on the real data, WebAssembly study) and [measurements.md](measurements.md) (every page and view at 390x844 with 4x CPU and Fast-4G-like network, and at 1280).

## Verdict

- **The data is not the problem.** All timeline data is 0.5 MB brotli; Main's first data is about 100 KB and parses in about 8 ms; every layout function takes 0.3–7 ms. Data was not refetched when returning to a view.
- **The cost is drawing.** Main, Prophecies and Regions mount 4,100–5,300 SVG elements synchronously, and almost every hover, tap, pan or URL change redraws all of them. On a phone this is 200 ms–1.2 s per action; on desktop 55–114 ms.
- **WebAssembly: no.** The hot code works on JS objects and takes milliseconds; copying in and out of wasm costs as much as the work, and wasm cannot touch the DOM, where the time goes. The only case worth reopening later is reusing the Rust validator in the submission form, which needs a toolchain download (owner approval).

## Ranked work

| # | Change | Fixes | Measured now (phone, 4x) | Expected | Size |
|---|---|---|---|---|---|
| P1 | `PeriodStrip`: take the width from the `ResizeObserver` entry (`contentRect`/`borderBoxSize`), never read `clientWidth` right after the chart mounts | forced layout on every view with the strip | 137–156 ms self time per Main load | ~0 | ½ day |
| P1 | Reader: reserve the toolbar/nav height before chapter data arrives; reserve the `p.mobile-credit` line | CLS | `/read/john/3` CLS 0.757; credit 0.02–0.13 on every page | < 0.1 | ½ day |
| P2 | Main, Regions, Prophecies, Spiral: split each chart into a memoised static layer and a small overlay (hover, focus, year cursor); stable props so URL changes stop re-rendering the shell | taps, set toggle, zoom buttons, view return | 195 ms–1.2 s | 10–30 ms per tap; one render per data/zoom change | 2–4 days |
| P2 | Gestures (Genealogy, Main and Regions drag, Regions year, playback): move the drawing through a ref during the gesture, write state and URL at the end | drag frames on Prophecies/Spiral | 7 slow frames, 854 ms long tasks on Prophecies drag | no long tasks during drag | 1 day |
| P3 | Map: project the coastline once, pan/zoom by SVG transform; use `land-110m` (already in the bundle's package) when zoomed out | Map first use and zoom buttons | 1.96 s first use, 1.45 s for 3 zoom-ins | < 300 ms first use, < 16 ms per frame | 1–2 days |
| P4 | Start-up: fetch the view's data in parallel with its code (manifest + datasets at boot / on nav hover); load only the active language's strings; defer Home's four book-text prefetches to idle | FCP and the data waterfall | FCP 1.3–1.8 s on every page; 1.4 s chain before data | −0.3–0.6 s | 1 day |
| P5 | Only if the numbers still need it after P1–P4: slim `genealogy.json`, split `chapters.json` for read/verse, content-hash `/generated/` and cache it `immutable` | growth headroom | genealogy 3.1 MB decoded, fine today | — | later |

Not doing: WebAssembly, binary data formats, finer data splits, layouts precomputed in Rust, a worker-backed store, a service worker (for now).

## Order

The mobile implementation (`feat/mobile`, waves C–E) rewrites the same chart files (`MainChart`, `RegionLane`, prophecies, map, `PeriodStrip`/`ZoomBar`). Building P1–P4 in parallel would conflict on every file. So: P1–P4 start on `feat/mobile` after wave D is merged, as one wave of four tasks, measured again with the same script (`measurements.md` § Method) before and after, phone profile first.

Each item is done when the phone measurement meets the "Expected" column and desktop is not worse.
