import { expect, it } from 'vitest';
import { core, span, year } from '../../../timeline/__fixtures__/all/core';
import { prophecies } from '../../../timeline/__fixtures__/all/prophecies';
import { createTimeScale } from '../../../timeline/scale/timeScale';
import { axisRowsExtra, bandGutterLabels, spanPieces, bandPoint, convergenceYears, fanAxisSelection, fanHeight, fanSpanLabels, fanWidths, fulfilmentStyle, landingCounts, landingYear } from './fanLayout';
import type { Tick } from '../../../timeline/scale/timeScale';

const rows = prophecies.prophecies;
const ful = rows[0].fulfilments[0];

it('folds zones to strips and sizes the drawing for the chain', () => {
   expect(fanWidths(0, 0)).toEqual({ gap: 0, modern: 9, future: 9 });
   expect(fanWidths(0, 140)).toEqual({ gap: 40, modern: 14, future: 140 });
   expect(fanWidths(200, 0)).toEqual({ gap: 40, modern: 200, future: 14 });
   expect(fanHeight('fan', 5)).toBe(426);
   expect(fanHeight('conv', 5)).toBe(350);
});

it('lands a zone-crossing period at its end and an open-start date at its known edge', () => {
   expect(landingYear({ ...ful, when: span(-606, 1914), zoneEnd: 'modern' })).toBe(1914);
   expect(landingYear({ ...ful, when: span(-606, -538) })).toBe(-606);
   expect(landingYear({ ...ful, when: year(-606) })).toBe(-606);
   expect(landingYear({ ...ful, when: { from: null, to: year(33) } })).toBe(33);
   expect(landingYear({ ...ful, future: true, when: null })).toBeNull();
});

it('lists shared landing years in order, counting individual fulfilments', () => {
   expect(convergenceYears(rows)).toEqual([-606]);
   expect(convergenceYears([...rows, rows[1]])).toEqual([-606, -603, 1914]);
});

it('maps canonical index and middle of the writing date, omitting undated marks', () => {
   expect(bandPoint(3, null, [0, 7], () => 0)).toBeNull();
   expect(bandPoint(3, span(20, 80), [1, 5], y => y / 100)).toEqual([590, 199]);
});

it('distinguishes all five kinds with glyph and stroke', () => {
   expect(fulfilmentStyle('literal')).toEqual({ width: 1.6, dash: 'none', glyph: 'dot' });
   expect(fulfilmentStyle('partial').glyph).toBe('ring');
   expect(fulfilmentStyle('major').glyph).toBe('big');
   expect(fulfilmentStyle('type')).toEqual({ width: 1.2, dash: '4 3', glyph: 'diamondOpen' });
   expect(fulfilmentStyle('antitype').glyph).toBe('diamond');
});

it('splits a crossing period at the gap and draws an open modern start inside its zone', () => {
   const widths = fanWidths(200, 140);
   const scale = createTimeScale({ axis: core.axis, x0: 20, width: 1070, widths, window: [-650, -600], eras: [] });
   const crossing = { ...ful, when: span(-700, 1914), zoneEnd: 'modern' as const };
   expect(spanPieces(crossing, scale, widths)).toEqual([
      { a: scale.mainStart, b: scale.mainEnd, gap: false },
      { a: scale.mainEnd, b: scale.gapEnd, gap: true },
      { a: scale.gapEnd, b: scale.x(1914), gap: false },
   ]);
   expect(spanPieces({ ...ful, when: { from: null, to: year(1914) }, zone: 'modern' }, scale, widths))
      .toEqual([{ a: scale.gapEnd, b: scale.x(1914), gap: false }]);
});

it('lists the selected prophecy\'s landing years, its span bars and one future spot for the axis (P-2, item 5)', () => {
   const scale = createTimeScale({ axis: core.axis, x0: 20, width: 1070, widths: fanWidths(200, 140), window: [-700, -500], eras: [] });
   const hit = (when: typeof ful.when, extra: Partial<typeof ful> = {}) => ({ prophecy: rows[0], fulfilment: { ...ful, when, ...extra } });
   const { years, spans, future } = fanAxisSelection([
      hit(year(-606)), hit(span(-606, -536)), hit(span(-620, -610)), hit(year(1914), { zone: 'modern' }),
      hit(null, { future: true, zone: 'future', order: 2 }), hit(null, { future: true, zone: 'future', order: 1 }),
   ], scale, { modern: true, future: true });
   // A wide span gives both years, a short one its start (a range label later); exact years, once each.
   expect(years).toEqual([ -620, -606, -536, 1914 ]);
   expect(spans.map(s => [ s.lo, s.hi, s.wide ])).toEqual([ [ -606, -536, true ], [ -620, -610, false ] ]);
   expect(spans[0].b - spans[0].a).toBeGreaterThan(140);
   // "In the future" once, at the first future landing (review m-5).
   expect(future).toBe(scale.future(1));
   // A folded zone gives nothing.
   expect(fanAxisSelection([ hit(year(1914), { zone: 'modern' }) ], scale, { modern: false, future: true }).years).toEqual([]);
});

it('labels a short span with its range on its bar and lets the round labels under it give way (item 5)', () => {
   const tick = (x: number, year: number, label: string, kind: Tick['kind'] = 'round'): Tick => ({ x, year, label, zone: 'main', anchor: 'middle', kind });
   const ticks = [ tick(100, -699, '700 B.C.E.'), tick(300, -619, '620', 'selected'), tick(320, -599, '600'), tick(700, -399, '400') ];
   const { ticks: out, ranges } = fanSpanLabels(ticks, [ { lo: -619, hi: -609, a: 300, b: 340, wide: false } ],
      (lo, hi) => `${1 - lo}–${1 - hi} B.C.E.`, 20, 1090);
   expect(ranges).toEqual([ { x: 320, text: '620–610 B.C.E.', anchor: 'middle', row: 0 } ]);
   expect(out.map(t => t.label)).toEqual([ '700 B.C.E.', '', '', '400' ]);
   // A wide span keeps its two selected labels.
   expect(fanSpanLabels(ticks, [ { lo: -619, hi: -399, a: 300, b: 700, wide: true } ], () => 'x', 20, 1090)).toEqual({ ticks, ranges: [] });
});

it('reserves room under the axis for selected labels past the second row', () => {
   expect(axisRowsExtra([ { row: 0 }, { row: 1 } ], 14)).toBe(0);
   expect(axisRowsExtra([ { row: 3 } ], 14)).toBe(28);
   expect(fanHeight('fan', 5, 28)).toBe(454);
});

it('counts landings per year, futures left out', () => {
   expect(landingCounts(rows).get(-606)).toBe(2);
   expect([ ...landingCounts(rows).keys() ].every(year => Number.isFinite(year))).toBe(true);
});

it('spaces the canon band\'s gutter years by line height, selected and era years first (P-1, item 7)', () => {
   // The whole axis on 226 px: about eight labels, 26 px apart.
   const lo = -4025, hi = 100, y = (year: number) => (year - lo) / (hi - lo) * 226;
   const labels = bandGutterLabels({ lo, hi, y, eras: [ -2369, -1512 ], selected: [ -606 ], notable: [ { year: -538, weight: 3 } ] });
   expect(labels.length).toBeGreaterThanOrEqual(7);
   expect(labels.length).toBeLessThanOrEqual(9);
   for (let i = 1; i < labels.length; i++) {
      if (labels[i].kind !== 'selected' && labels[i - 1].kind !== 'selected') expect(labels[i].y - labels[i - 1].y).toBeGreaterThanOrEqual(26);
   }
   expect(labels[0]).toMatchObject({ year: lo, kind: 'end' });
   expect(labels.at(-1)).toMatchObject({ year: hi, kind: 'end' });
   expect(labels.find(l => l.year === -606)?.kind).toBe('selected');
   expect(labels.find(l => l.year === -2369)?.kind).toBe('era');
   // Zoomed to a century: ends plus round years (600, 620, 580…), each a line apart.
   const near = bandGutterLabels({ lo: -650, hi: -550, y: year => (year + 650) / 100 * 226, eras: [] });
   expect(near.map(l => l.year)).toEqual(expect.arrayContaining([ -650, -550, -599 ]));
   expect(near.length).toBeGreaterThanOrEqual(5);
});
