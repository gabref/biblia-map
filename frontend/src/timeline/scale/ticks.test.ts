import { describe, expect, it } from 'vitest';
import { fixtureAxis } from '../__fixtures__';
import { createTimeScale, type Tick } from './timeScale';
import { labelBox, notableFromCounts, roundYears, SELECTED_ROWS, spaceTickLabels, TICK_LABEL_GAP } from './ticks';

const zones = { axis: fixtureAxis, x0: 24, width: 1092, widths: { gap: 52, modern: 160, future: 140 }, eras: [] };
/** The era boundaries of data/timeline/events/00-eras.toml (4026, 2370, 1728, 1513, 1117, 997, 607, 537, 443, 2 B.C.E., 100 C.E.). */
const realEras = [ [ -4025, -2369 ], [ -2369, -1727 ], [ -1727, -1512 ], [ -1512, -1116 ], [ -1116, -996 ], [ -996, -606 ],
   [ -606, -536 ], [ -536, -442 ], [ -1, 100 ] ].map(([ lo, hi ]) => ({ lo, hi }));
const main = (ticks: Tick[]) => ticks.filter(t => t.zone === 'main');
const labelled = (ticks: Tick[]) => ticks.filter(t => t.label);
const step = (ticks: Tick[]) => new Set(ticks.slice(1).map((t, i) => t.year - ticks[i].year));

/** No two labels of the same row overlap. */
function expectRowsClear(ticks: Tick[]) {
   const byRow = new Map<number, Tick[]>();
   for (const tick of labelled(ticks)) byRow.set(tick.row ?? 0, [ ...byRow.get(tick.row ?? 0) ?? [], tick ]);
   for (const row of byRow.values()) {
      row.sort((a, b) => a.x - b.x).forEach((tick, i) => {
         if (i) expect(labelBox(tick)[0] - labelBox(row[i - 1])[1]).toBeGreaterThanOrEqual(TICK_LABEL_GAP - 1e-9);
      });
   }
}
function expectRoom(ticks: Tick[], minPx: number) {
   const shown = labelled(ticks);
   shown.forEach((tick, i) => {
      if (!i) return;
      expect(tick.x - shown[i - 1].x).toBeGreaterThanOrEqual(minPx - 1e-9);
      expect(labelBox(tick)[0] - labelBox(shown[i - 1])[1]).toBeGreaterThanOrEqual(TICK_LABEL_GAP - 1e-9);
   });
}

describe('roundYears', () => {
   it('counts B.C.E. years as people read them and skips year 0', () => {
      expect(roundYears(-660, -560, 10)).toEqual([ -659, -649, -639, -629, -619, -609, -599, -589, -579, -569 ]);
      expect(roundYears(-5, 12, 5)).toEqual([ -4, 1, 5, 10 ]);
      expect(roundYears(-3, 5, 2)).toEqual([ -3, -1, 1, 4 ]);
      expect(roundYears(-2, 3, 1)).toEqual([ -2, -1, 0, 1, 2, 3 ]);
   });
});

describe('ticks', () => {
   it('puts a tick every 10 years in a 100-year window, minors every 2, labels round', () => {
      const s = createTimeScale({ ...zones, window: [ -660, -560 ] });
      const ticks = main(s.ticks(30, 'en'));
      expect(ticks.every(t => !t.minor)).toBe(true);
      // The measured era label leaves room for its neighbour at this scale.
      expect(ticks.map(t => t.label)).toEqual([ '660 B.C.E.', '650', '640', '630', '620', '610', '600', '590', '580', '570' ]);
      expect(step(ticks)).toEqual(new Set([ 10 ]));
      expectRoom(ticks, 30);
      const withMinor = main(s.ticks(30, 'en', { minor: true }));
      const minors = withMinor.filter(t => t.minor).map(t => t.year).sort((a, b) => a - b);
      expect(minors.slice(0, 4)).toEqual([ -657, -655, -653, -651 ]);
      expect(withMinor.filter(t => t.minor).every(t => t.label === '' && t.anchor === undefined)).toBe(true);
   });
   it('goes down to every 5 or 2 years in a 30-year window', () => {
      const marks = main(createTimeScale({ ...zones, window: [ -630, -600 ] }).ticks(30, 'en')), ticks = labelled(marks);
      expect([ ...step(marks) ].every(s => s === 5 || s === 2)).toBe(true);
      expect(ticks.length).toBeGreaterThanOrEqual(5);
      expect(ticks[0].label).toMatch(/B\.C\.E\.$/);
      expect(ticks.slice(1).every(t => /^\d+$/.test(t.label))).toBe(true);
   });
   it('starts the full view from the era boundaries and fills round years between them', () => {
      const s = createTimeScale({ ...zones, window: null, eras: realEras });
      const ticks = main(s.ticks(30, 'en', { minor: true }));
      const years = labelled(ticks).map(t => t.year);
      for (const year of [ -4025, -2369, -1512, -606, 100 ]) expect(years).toContain(year);
      expect(years).toContain(-2999);   // 3000 B.C.E. between 4026 and 2370
      expect(labelled(ticks)[0]).toMatchObject({ label: '4026 B.C.E.', anchor: 'start' });
      expect(labelled(ticks).at(-1)!.label).toBe('100 C.E.');
      expect(ticks.some(t => t.minor)).toBe(true);
      expectRoom(ticks, 30);
   });
   it('keeps labels apart and inside the chart at any zoom', () => {
      for (const window of [ null, [ -4025, 100 ], [ -1100, -500 ], [ -660, -560 ], [ -630, -600 ], [ -620, -600 ], [ -40, 60 ] ] as const) {
         for (const minPx of [ 30, 36, 88 ]) {
            const s = createTimeScale({ ...zones, window: window && [ window[0], window[1] ], eras: realEras });
            const ticks = s.ticks(minPx, 'en');
            expectRoom(main(ticks), minPx);
            for (const tick of labelled(ticks)) {
               const [ a, b ] = labelBox(tick);
               expect(a).toBeGreaterThanOrEqual(s.mainStart - 1e-9);
               expect(b).toBeLessThanOrEqual(s.end + 1e-9);
            }
            if (minPx === 30) expect(labelled(main(ticks)).length).toBeGreaterThanOrEqual(5);
         }
      }
   });
   it('gives about 12–16 labels on the 1440 px desktop axis', () => {
      // Main at 1440: the drawing is 1092 viewBox units scaled up, the main zone 740 of them.
      for (const window of [ [ -1100, -500 ], [ -660, -560 ], [ -630, -600 ] ] as const) {
         const count = labelled(main(createTimeScale({ ...zones, window: [ window[0], window[1] ] }).ticks(30, 'en'))).length;
         expect(count).toBeGreaterThanOrEqual(6);
         expect(count).toBeLessThanOrEqual(16);
      }
   });
   it('anchors a label that would leave the chart', () => {
      const s = createTimeScale({ ...zones, window: [ -1000, -500 ] });
      const first = labelled(s.ticks(30, 'en'))[0];
      expect(first.year).toBe(-999);
      expect(first.anchor).toBe('start');
      const extended = createTimeScale({ ...zones, extended: true, window: [ -100, 2000 ] });
      expect(labelled(extended.ticks(30, 'en')).at(-1)).toMatchObject({ year: 2000, anchor: 'end' });
   });
   it('writes the era in Italian on the first B.C.E. label only and keeps it on C.E. labels', () => {
      const ticks = labelled(main(createTimeScale({ ...zones, window: [ -60, 60 ] }).ticks(30, 'it')));
      expect(ticks[0].label).toMatch(/^\d+ a\.E\.V\.$/);
      expect(ticks.filter(t => t.year <= 0).slice(1).every(t => /^\d+$/.test(t.label))).toBe(true);
      expect(ticks.filter(t => t.year > 0).every(t => /E\.V\.$/.test(t.label))).toBe(true);
      expect(ticks.map(t => t.year)).toContain(1);
      expect(ticks.map(t => t.year)).not.toContain(0);
   });
   it('puts the modern zone on round C.E. years', () => {
      const ticks = createTimeScale({ ...zones, widths: { gap: 52, modern: 340, future: 140 }, window: [ -660, -560 ] })
         .ticks(30, 'en').filter(t => t.zone === 'modern');
      expect(labelled(ticks).length).toBeGreaterThanOrEqual(3);
      expect(ticks.every(t => t.year % 5 === 0)).toBe(true);
      expect(labelled(ticks).every(t => t.label.endsWith('C.E.'))).toBe(true);
   });
   it('puts the era on every label when asked, with a step that leaves room for it', () => {
      for (const window of [ null, [ -1100, -500 ], [ -660, -560 ], [ -630, -600 ], [ -40, 60 ] ] as const) {
         const s = createTimeScale({ ...zones, window: window && [ window[0], window[1] ], eras: realEras });
         const ticks = s.ticks(30, 'en', { eraOnEvery: true });
         expect(labelled(ticks).every(t => /C\.E\.$/.test(t.label))).toBe(true);
         expect(labelled(main(ticks)).length).toBeGreaterThanOrEqual(5);
         expectRoom(main(ticks), 30);
      }
      const s = createTimeScale({ ...zones, window: [ -660, -560 ] });
      expect(labelled(main(s.ticks(30, 'it', { eraOnEvery: true }))).map(t => t.label).slice(0, 3))
         .toEqual([ '660 a.E.V.', '640 a.E.V.', '620 a.E.V.' ]);
      // Cached apart from the default labels.
      expect(labelled(main(s.ticks(30, 'it')))[1].label).toBe('650');
   });
   it('returns no tick at a NaN position (a window of one year)', () => {
      const ticks = createTimeScale({ ...zones, window: [ -606, -606 ] }).ticks(30, 'en', { minor: true });
      expect(ticks.every(t => Number.isFinite(t.x))).toBe(true);
   });
   it('keeps a wide era-weighted scale to round fills', () => {
      // The spiral: one long zone, ticks(12).
      const s = createTimeScale({ ...zones, width: 2827, widths: { gap: 0, modern: 0, future: 0 }, window: null, eras: realEras });
      const ticks = labelled(s.ticks(12, 'en'));
      expect(ticks.length).toBeLessThanOrEqual(30);
      const boundaries = new Set(realEras.flatMap(e => [ e.lo, e.hi ]));
      expect(ticks.filter(t => !boundaries.has(t.year)).every(t => (1 - t.year) % 50 === 0 || t.year % 50 === 0)).toBe(true);
   });
   it('does not add minor ticks unless asked', () => {
      const s = createTimeScale({ ...zones, window: null, eras: realEras });
      expect(s.ticks(30, 'en').some(t => t.minor)).toBe(false);
   });
});

describe('spaceTickLabels', () => {
   const tick = (x: number, year: number, label: string): Tick => ({ x, year, label, zone: 'main', anchor: 'middle' });
   it('keeps the era label and rounder years, blanks the rest, keeps every mark', () => {
      const out = spaceTickLabels([ tick(10, -609, '610 B.C.E.'), tick(60, -599, '600'), tick(72, -589, '590'), tick(90, -579, '580') ]);
      expect(out.map(t => t.label)).toEqual([ '610 B.C.E.', '600', '', '580' ]);
      expect(out).toHaveLength(4);
      // Roundness of the number people read: 600 B.C.E. (−599) beats its neighbours.
      const bce = spaceTickLabels([ tick(0, -699, '700 B.C.E.'), tick(200, -609, '610'), tick(215, -599, '600'), tick(230, -589, '590') ]);
      expect(bce.map(t => t.label)).toEqual([ '700 B.C.E.', '', '600', '' ]);
      const ce = spaceTickLabels([ tick(100, 1390, '1390'), tick(115, 1400, '1400'), tick(130, 1410, '1410') ]);
      expect(ce.map(t => t.label)).toEqual([ '', '1400', '' ]);
   });
   it('measures a label with its anchor', () => {
      const out = spaceTickLabels([ { ...tick(0, -999, '1000 B.C.E.'), anchor: 'start' }, tick(70, -899, '900') ]);
      expect(out[1].label).toBe('');
   });
});

describe('selected and notable years', () => {
   const shownLabels = (ticks: Tick[]) => labelled(main(ticks)).map(t => t.label);
   it('keeps a notable year beside a selected one when their labels clear, the pitch only between other ticks (m-r5-3)', () => {
      // 625 selected, 607 notable on a 960px axis from 800 to 400 B.C.E.: 18 years apart, about 43px.
      const axis = { ...fixtureAxis, start: -799, end: -399 };
      const at = (width: number) => main(createTimeScale({ axis, x0: 0, width, widths: { gap: 0, modern: 0, future: 0 }, window: null, eras: [] })
         .ticks(30, 'en', { selected: [ -624 ], notable: [ { year: -606, weight: 5 } ] }));
      const wide = at(960);
      expect(wide.find(t => t.year === -624)).toMatchObject({ kind: 'selected' });
      expect(wide.find(t => t.year === -606)).toMatchObject({ kind: 'notable', label: '607' });
      expectRowsClear(wide);
      // Squeezed so the two labels would print over each other: 607 is dropped, 625 stays.
      const narrow = at(400);
      expect(narrow.find(t => t.year === -624)).toMatchObject({ kind: 'selected' });
      expect(narrow.some(t => t.year === -606 && t.label)).toBe(false);
   });
   it('labels a selected year exactly and lets the round label beside it give way', () => {
      const s = createTimeScale({ ...zones, window: [ -660, -560 ] });
      const selected = [ -600 ];   // 601 B.C.E.
      const ticks = main(s.ticks(30, 'en', { selected }));
      expect(ticks.find(t => t.year === -600)).toMatchObject({ label: '601', kind: 'selected' });
      const round600 = ticks.find(t => t.year === -599)!;
      expect(round600.label).toBe('');                 // the mark stays, its label gives way
      expect(round600.kind).toBe('round');
      expect(shownLabels(ticks)[0]).toBe('660 B.C.E.');
      expectRoom(ticks.filter(t => t.kind !== 'selected'), 30);
      // Never blanked, even against the era label or another selected year: the later one moves up a row.
      const crowded = main(s.ticks(30, 'en', { selected: [ -659, -658 ] }));
      expect(labelled(crowded).filter(t => t.kind === 'selected').map(t => [ t.year, t.row ])).toEqual([ [ -659, 0 ], [ -658, 1 ] ]);
      expectRowsClear(crowded);
   });
   it('keeps two close selected years readable on two rows (Jeremiah 25: 539 and 537 B.C.E.)', () => {
      const s = createTimeScale({ ...zones, window: null, eras: realEras });
      const ticks = main(s.ticks(30, 'en', { selected: [ -538, -536 ] }));
      const picked = ticks.filter(t => t.kind === 'selected');
      expect(picked.map(t => t.label)).toEqual([ '539', '537' ]);
      expect(new Set(picked.map(t => t.row)).size).toBe(2);
      expectRowsClear(ticks);
   });
   it('merges selected years into a range only past the last row', () => {
      const s = createTimeScale({ ...zones, window: null, eras: realEras });
      const four = main(s.ticks(30, 'en', { selected: [ -540, -539, -538, -537 ] })).filter(t => t.kind === 'selected');
      expect(four.map(t => t.row)).toEqual([ 0, 1, 2, 3 ]);
      expect(four.every(t => /^\d+$/.test(t.label))).toBe(true);
      const six = main(s.ticks(30, 'en', { selected: [ -540, -539, -538, -537, -536, -535 ] }));
      const picked = six.filter(t => t.kind === 'selected');
      expect(picked).toHaveLength(6);
      expect(picked.every(t => (t.row ?? 0) < SELECTED_ROWS)).toBe(true);
      expect(picked.find(t => t.year === -537)!.label).toBe('538–536');   // 538, then 537 and 536 joined it
      expect(picked.filter(t => t.label).map(t => t.label)).toEqual([ '541', '540', '539', '538–536' ]);
      expectRowsClear(six);
   });
   it('never blanks a selected year where two zones meet', () => {
      // Gap closed: 1914 sits right after "100 C.E.".
      const s = createTimeScale({ ...zones, widths: { gap: 0, modern: 160, future: 140 }, window: [ -200, 100 ] });
      const ticks = s.ticks(30, 'en', { selected: [ 1914 ] });
      expect(ticks.find(t => t.year === 1914)).toMatchObject({ kind: 'selected', label: '1914 C.E.' });
      expectRowsClear(ticks);
      const both = s.ticks(30, 'en', { selected: [ 100, 1875 ] }).filter(t => t.kind === 'selected');
      expect(both.map(t => t.label)).toEqual([ '100 C.E.', '1875 C.E.' ]);
      expect(both[0].row ?? 0).not.toBe(both[1].row ?? 0);
   });
   it('keeps crowded selected years at the main / modern boundary readable, every row checked', () => {
      const s = createTimeScale({ ...zones, widths: { gap: 0, modern: 160, future: 140 }, window: [ -200, 100 ] });
      for (const selected of [ [ 99, 100, 1870 ], [ 98, 99, 100, 1870, 1871 ], [ 97, 98, 99, 100, 1870, 1871, 1872 ] ]) {
         const ticks = s.ticks(30, 'en', { selected });
         const picked = ticks.filter(t => t.kind === 'selected');
         expect(picked.map(t => t.year)).toEqual(selected);
         expect(picked.every(t => (t.row ?? 0) < SELECTED_ROWS)).toBe(true);
         expectRowsClear(ticks);
         // Every selected year is still read: on its own label or inside a range label.
         const text = picked.map(t => t.label).join(' ');
         for (const year of selected) {
            const shown = picked.find(t => t.year === year)!.label;
            expect(shown !== '' || /–/.test(text)).toBe(true);
         }
      }
   });
   it('shows a selected year in the gap while the gap is open', () => {
      const open = createTimeScale({ ...zones, window: [ -660, -560 ] });
      expect(open.ticks(30, 'en', { selected: [ 1260 ] }).find(t => t.year === 1260))
         .toMatchObject({ zone: 'gap', kind: 'selected', label: '1260 C.E.', x: (open.mainEnd + open.gapEnd) / 2 });
      const closed = createTimeScale({ ...zones, widths: { gap: 0, modern: 0, future: 140 }, window: [ -660, -560 ] });
      expect(closed.ticks(30, 'en', { selected: [ 1260 ] }).some(t => t.year === 1260)).toBe(false);
      expect(open.ticks(30, 'en', { notable: [ { year: 1260, weight: 9 } ] }).some(t => t.year === 1260)).toBe(false);
   });
   it('puts a heavy notable year in place of the round year within half a step', () => {
      const s = createTimeScale({ ...zones, window: [ -1100, -500 ] });
      const notable = [ { year: -606, weight: 12 } ];
      const ticks = main(s.ticks(30, 'en', { notable }));
      expect(shownLabels(ticks)).toContain('607');
      expect(ticks.some(t => t.year === -599)).toBe(false);   // 600 replaced (mark and label)
      expect(ticks.find(t => t.year === -606)!.kind).toBe('notable');
      expectRoom(ticks, 30);
   });
   it('shows only the heaviest notable years zoomed out and more of them zoomed in', () => {
      const notable = notableFromCounts(new Map([ [ -606, 9 ], [ -586, 5 ], [ -616, 4 ], [ -596, 3 ], [ -626, 1 ] ]));
      expect(notable.map(n => n.year)).toEqual([ -606, -586, -616, -596 ]);   // weight ≥ 2, heaviest first
      const notableIn = (window: [ number, number ]) => main(createTimeScale({ ...zones, window }).ticks(30, 'en', { notable }))
         .filter(t => t.kind === 'notable' && t.label).map(t => t.year);
      expect(notableIn([ -4025, 100 ])).toEqual([ -606 ]);
      expect(notableIn([ -660, -560 ]).sort((a, b) => a - b)).toEqual([ -616, -606, -596, -586 ]);
   });
   it('keeps era boundaries in the full view and marks every major tick with its kind', () => {
      const s = createTimeScale({ ...zones, window: null, eras: realEras });
      const ticks = main(s.ticks(30, 'en', { minor: true, notable: [ { year: -1942, weight: 3 } ], selected: [ -1000 ] }));
      expect(ticks.filter(t => !t.minor).every(t => t.kind)).toBe(true);
      expect(ticks.filter(t => t.minor).every(t => !t.kind)).toBe(true);
      for (const year of [ -4025, -1512, -606, 100 ]) expect(ticks.find(t => t.year === year)?.kind).toBe('era');
      expect(ticks.find(t => t.year === -1000)).toMatchObject({ kind: 'selected', label: '1001' });
      expect(labelled(ticks)[0].label).toBe('4026 B.C.E.');
   });
   it('caches by the content of the arrays', () => {
      const s = createTimeScale({ ...zones, window: [ -660, -560 ] });
      const a = [ -600 ], b = [ -640 ];
      const first = s.ticks(30, 'en', { selected: a });
      expect(main(first).find(t => t.kind === 'selected')!.year).toBe(-600);
      expect(main(s.ticks(30, 'en', { selected: b })).find(t => t.kind === 'selected')!.year).toBe(-640);
      expect(main(s.ticks(30, 'en')).some(t => t.kind === 'selected')).toBe(false);
      // A new array with the same years is a cache hit (same tick objects); an array changed in place is not stale.
      expect(s.ticks(30, 'en', { selected: [ -600 ] })[0]).toBe(first[0]);
      a[0] = -620;
      expect(main(s.ticks(30, 'en', { selected: a })).find(t => t.kind === 'selected')!.year).toBe(-620);
      const withNotable = s.ticks(30, 'en', { notable: [ { year: -606, weight: 3 } ] });
      expect(s.ticks(30, 'en', { notable: [ { year: -606, weight: 3 } ] })[0]).toBe(withNotable[0]);
      expect(s.ticks(30, 'en', { notable: [ { year: -606, weight: 4 } ] })[0]).not.toBe(withNotable[0]);
   });
});
