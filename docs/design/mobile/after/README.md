# Mobile after-audit

The audit runs the same 18 routes as the before pass in Chromium with a coarse pointer. Each route is measured in dark and light, EN and IT, at 360×800, 390×844, 414×896, 768×1024, and 844×390. Horizontal overflow means `document.documentElement.scrollWidth !== clientWidth`. Text measurements include the SVG transform. The target pass includes positioned pseudo-element hit areas and accounts for clipping. It excludes inline prose links and disabled controls. Custom pointer-only SVG marks, gesture surfaces, and overlap between arbitrary controls are not fully covered by the automatic pass.

The retained set has 24 English viewport and chart/detail PNGs at 390px per theme. The 49 PNGs, including landscape, total about 3.1 MB and are each under 150 kB. Dark PNGs use the base filename, and light PNGs end in `-light.png` (for example, `home-390-light.png` and `timeline-map-390-chart-light.png`). `timeline-spiral-844x390.png` is the one dark English landscape capture.

Compare layout rather than raw pixels. Before used different viewport sizes and some captures include a 15px scrollbar. The counts are not like-for-like: before flagged text under 12px and measured raw target boxes; after uses an 11px text floor, screen-space SVG sizes and effective targets, including pseudo-elements and associated labels.

## Before → after

| Area | Before and after files | What changed |
| --- | --- | --- |
| Shell | `before/home-390.png` → `after/home-390.png` | Persistent phone search and display settings in the top bar, six destinations in the bottom bar. The top bar can grow when the text does, and sticky controls follow its actual height. |
| Reading and study | `before/read-390.png` → `after/read-390.png`, `before/verse-390.png` → `after/verse-390.png`, `after/verse-390-detail.png` | Verse actions fit the phone layout, with the note after the JW Library action when present, and first otherwise. The open editor sits below the icon row and follows it in keyboard order. |
| Charts | `before/timeline-main-390-chart.png` → `after/timeline-main-390-chart.png`, `before/timeline-prophecies-390-chart.png` → `after/timeline-prophecies-390-chart.png` | Natural-size timeline labels and chart-local horizontal scroll replace the scaled-down chart. |
| Map | `before/timeline-map-390-chart.png` → `after/timeline-map-390-chart.png` | The map uses the phone width. The open lens has a single-row header with full-size controls, and the main map and lens compensate for their own drawing scales. |
| Spiral | `before/timeline-spiral-390.png` → `after/timeline-spiral-390.png`, `after/timeline-spiral-390-chart.png`, `after/timeline-spiral-844x390.png` | The chart has its own zoom controls and the era lists no longer dominate landscape. Era content remains available through the accordion and Show all. |
| Book and Regions touch targets | `before/book-390.png` → `after/book-390.png`, `before/timeline-regions-390.png` → `after/timeline-regions-390.png` | Book spark bars occupy contiguous 44px columns in the existing horizontal scroller, without widening desktop bars. Collapsed Regions lanes reserve a 44px band for each toggle. |

## Results

- The fix-round audit covered 360 page/profile combinations with no horizontal overflow, text or tap-target flags, or page alerts. This clears the previous Book spark-bar and Regions lane-toggle flags.
- The Filters sheet close and both open-lens buttons measure 44×44px at every size and language/theme combination. The lens buttons also passed four corner hit checks. The lens header was 50px high in one row. The main and inset map labels reached 11px on screen, including at 768px.
- The default Spiral page is 1,768px tall at 844×390 in both languages and themes, down from 3,037px in the Wave E brief. That is 1,378px (3.53 viewports) of scrolling after the initial viewport. At 768×1024 it remains 3,557px in EN and measures 3,532px in IT.
- The verse note trigger and editor followed the expected keyboard order in all 20 profiles. The phone icon row uses the 4px token gap. At 200% text size the tested title/placeholder stayed within the top bar in all profiles, with the 360px bar growing from 56px to about 102px. The published sticky offset matched the measured height in all 20 profiles, including the 68px touch-tablet bar.
- The audit caught 10.8px Read chip counts and short touch targets on the shell brand, Read controls and Verse tablet controls. The follow-up adds the font floor and expands those targets. Radio and checkbox inputs are measured by their associated visible labels when those labels supply the tap area.

Keep the audit JSON outside the repository. To regenerate against a running Vite preview from the repository root:

```sh
flock /tmp/claude-1000/bibliamap-perf.lock node docs/design/mobile/audit.js http://127.0.0.1:5197 /tmp/bibliamap-after
```
