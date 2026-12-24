import { expect, it } from 'vitest';
import { fixtureAxis, fixtureEras } from '../__fixtures__';
import { createTimeScale } from './timeScale';
import { ALL_YEARS, boundsFrom, clampWindow, includeWindowYear, zoomAnchor, zoomWindow, zoomWindowAt, panWindow, WINDOW_BOUNDS } from './windows';
import { buildPeriodSegments, laterSegments, layoutSegments, segmentWindow } from './periods';
import { beeswarm, createRowPacker, createLabelBoxes } from './packing';
const manySegments = Array.from({ length: 12 }, (_, i) => ({ lo: i, hi: i+1, label: String(i), title: '', gap: false }));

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
   expect(s.x(-2370)).toBeCloseTo(357.1, 1);
});
it('is linear inside a window', () => {
   const s = createTimeScale({ ...zones, window: [ -1010, -425 ] });
   expect(s.x(-1010)).toBe(24); expect(s.x(-425)).toBe(764); expect(s.inMain(s.x(-1200)!)).toBe(false);
});
it('clamps, zooms and pans windows', () => {
   expect(clampWindow(-5000, 200)).toBeNull();
   expect(clampWindow(-100, -95)).toEqual([ -107, -87 ]);        // widened to MIN_WINDOW around the centre
   expect(zoomWindow(null, 2, -2000)).toEqual([ -3032, -968 ]);   // span 4129 → 2064.5 around −2000, rounded
   expect(panWindow([ -1000, -500 ], 0.3)).toEqual([ -850, -350 ]);
});
it('zoom buttons zoom around what is on screen, preferring the year line (final audit I-1)', () => {
   const full = createTimeScale({ ...zones, window: null, eras: [ { lo: -4025, hi: -2370 }, { lo: -2370, hi: 100 } ] });
   const x625 = full.x(-625)!;
   // A phone shows 360 px around 625 B.C.E.: the year line there is the anchor and keeps its place on screen.
   const view = [ x625 - 200, x625 + 160 ] as const;
   const at = zoomAnchor(full, view, [ -625, -1500 ])!;
   expect(at.value).toBe(-625);
   expect(at.offset).toBeCloseTo(200, 5);
   const next = zoomWindowAt([ -4025, 100 ], 1.5, at)!;
   expect(next[0]).toBeLessThan(-625); expect(next[1]).toBeGreaterThan(-625);
   expect(next[1] - next[0]).toBe(2750);
   // Same place in the drawing: 625 lies the same fraction of the way across the new (linear) window.
   const zoomed = createTimeScale({ ...zones, window: next });
   expect(zoomed.x(-625)!).toBeCloseTo(x625, -1);
   // Off screen the preferred years are skipped: the middle of the screen is the anchor.
   const centre = zoomAnchor(full, [ 24, 200 ], [ -625 ])!;
   expect(centre.value).toBeCloseTo(full.invert(112)!, 5);
   expect(centre.offset).toBeCloseTo(88, 5);
   // A second tap still holds 625; zooming out never loses it either.
   const again = zoomWindowAt(next, 1.5, zoomAnchor(zoomed, [ 0, 1128 ], [ -625 ])!)!;
   expect(again[0]).toBeLessThan(-625); expect(again[1]).toBeGreaterThan(-625);
   expect(zoomWindowAt(next, 1 / 1.5, zoomAnchor(zoomed, [ 0, 1128 ], [ -625 ])!)).toEqual([ -4025, 100 ]);
   // Clamped at the bounds.
   expect(zoomWindowAt([ -4025, 100 ], 4, { value: -4000, fraction: 0.5 })).toEqual([ -4025, -2994 ]);
   // The offset is in screen px: a drawing shown at twice its viewBox size puts 625 twice as far from the edge.
   expect(zoomAnchor(full, view, [ -625 ], 2)!.offset).toBeCloseTo(400, 5);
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
it('opens on the Bible’s time where the strip has no room for the later centuries, which go on past its edge', () => {
   const early = buildPeriodSegments(fixtureEras, 'en'), all = [ ...early, ...laterSegments(fixtureAxis, 'en') ];
   const px = (width: number) => { const { spans, track } = layoutSegments(all, width); return spans.map(({ a, b }) => [ a * track, b * track ]); };
   const narrow = px(early.length * 90);
   expect(narrow[early.length - 1][1]).toBeCloseTo(early.length * 90, 5);
   for (const [ a, b ] of narrow) expect(b - a).toBeGreaterThanOrEqual(85.9);
   // On a small laptop they go a little narrower, so that the first century stays on screen.
   const laptop = px(early.length * 79);
   expect(laptop[early.length - 1][1]).toBeCloseTo(early.length * 79, 5);
   expect(px(early.length * 77)[early.length - 1][1]).toBeGreaterThan(early.length * 85.9);
   // With room for every one of them, nothing goes past it.
   expect(px(all.length * 90).at(-1)![1]).toBeCloseTo(all.length * 90, 5);
});
it('cuts the centuries after the Bible’s time where the later years begin, and never shows both sides of it', () => {
   const later = laterSegments(fixtureAxis, 'en');
   expect(later.map(s => s.label)).toEqual([ '100–500', '500–1000', '1000–1300', '1300–1500', '1500–1700', '1700–1870', 'Modern era' ]);
   expect(later[0].title).toBe('100–500 C.E.');
   expect(segmentWindow(later[0], ALL_YEARS)).toEqual([ 100, 524 ]);
   expect(segmentWindow(later.at(-1)!, ALL_YEARS)).toEqual([ 1858, 2050 ]);
   expect(segmentWindow(buildPeriodSegments(fixtureEras, 'en').at(-1)!, ALL_YEARS)![1]).toBe(104);
});
it('goes past the Bible’s time only from a window that is there already', () => {
   expect([ null, [ -500, 104 ], [ -500, 105 ] ].map(w => boundsFrom(w as [ number, number ] | null))).toEqual([ WINDOW_BOUNDS, WINDOW_BOUNDS, ALL_YEARS ]);
   expect(includeWindowYear([ 300, 500 ], 1455, ALL_YEARS)).toEqual([ 1255, 1455 ]);
   expect(includeWindowYear([ -300, 0 ], 1455)).toEqual([ -196, 104 ]);
});
it('packs rows and avoids label overlap', () => {
   const rows = createRowPacker();
   expect(rows.place(0, 50, 2)).toBe(0); expect(rows.place(10, 60, 2)).toBe(1); expect(rows.place(20, 30, 2)).toBe(-1);
   const boxes = createLabelBoxes();
   expect(boxes.fits(0, 0, 10, 10)).toBe(true); expect(boxes.fits(5, 5, 10, 10)).toBe(false);
});
it('inverts the weighted axis and inverts its linear extension', () => {
   const s = createTimeScale({ ...zones, window: null, eras: [ { lo: -900, hi: -500 } ] });
   for (const year of [ -4025, -901, -899, -500, 33, 100, 1914 ]) expect(s.invert(s.x(year)!)).toBeCloseTo(year);
   expect(s.invert(s.x(455)!)).toBeNull();
   const extended = createTimeScale({ ...zones, extended: true, window: [ 20, 2000 ] });
   expect(extended.invert(extended.x(500)!)).toBeCloseTo(500);
   expect(extended.visible(2001, null)).toBe(false);
});

it('keeps years past the biblical axis in their contract zone', () => {
   const s = createTimeScale({ ...zones, window: [ -200, 104 ] });
   expect(s.x(102)).toBe((s.mainEnd + s.gapEnd) / 2);
});

it('keeps ticks 30 px apart even when era weighting crowds the era boundaries', () => {
   const s = createTimeScale({ ...zones, window: null, eras: [ { lo: -4000, hi: -3999 }, { lo: -3998, hi: -3990 }, { lo: -3980, hi: -3500 } ] });
   const ticks = s.ticks(30, 'en').filter(t => t.zone === 'main');
   expect(ticks[0].year).toBe(-4025); expect(ticks.at(-1)!.year).toBe(100);
   expect(ticks.every((tick, i) => !i || tick.x - ticks[i - 1].x >= 30)).toBe(true);
});

it('stops a beeswarm drifting past maxDrift columns: the rest stack on the last row as overflow', () => {
   // Within 3 columns of the input's own column: 3 x 5.6 = 17 px, plus at most half a column of snapping.
   const points = beeswarm(Array.from({ length: 104 }, () => 400), 5.6, 2, 3);
   for (const p of points) {
      expect(Math.abs(p.x - 400)).toBeLessThanOrEqual(17 + 2.8);
      expect(p.row).toBeLessThan(2);
   }
   expect(points.filter(p => !p.overflow)).toHaveLength(14);
   expect(points.filter(p => p.overflow).every(p => p.row === 1)).toBe(true);
   // Without a bound the search never stops (Main and the spiral rely on that).
   expect(Math.max(...beeswarm(Array.from({ length: 104 }, () => 400), 5.6, 2).map(p => Math.abs(p.x - 400)))).toBeGreaterThan(100);
});
