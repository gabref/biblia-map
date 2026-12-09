import { expect, it } from 'vitest';
import { core, span, year } from '../../../timeline/__fixtures__/all/core';
import { prophecies } from '../../../timeline/__fixtures__/all/prophecies';
import { createTimeScale } from '../../../timeline/scale/timeScale';
import { spanPieces, bandPoint, convergenceYears, fanAxisLabels, fanHeight, fanWidths, fulfilmentStyle, landingYear } from './fanLayout';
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

it('puts the selected landing years on the axis and blanks the tick labels they cover (P-2)', () => {
   const tick = (x: number, label: string): Tick => ({ x, year: x, label, zone: 'main', anchor: 'middle' });
   const ticks = [ tick(100, '700 B.C.E.'), tick(300, '600'), tick(500, '500'), tick(700, '400') ];
   const { ticks: kept, labels } = fanAxisLabels(ticks, [
      { x: 310, text: '607 B.C.E.' }, { x: 320, text: '587 B.C.E.' }, { x: 330, text: '539 B.C.E.' },
      { x: 310, text: '607 B.C.E.' }, { x: 1085, text: '1914 C.E.' },
   ], 20, 1090);
   // 607 in the tick row, 587 one row down, 539 has no room left; the duplicate is drawn once; 1914 ends at the edge.
   expect(labels).toEqual([
      { x: 310, text: '607 B.C.E.', anchor: 'middle', row: 0 },
      { x: 320, text: '587 B.C.E.', anchor: 'middle', row: 1 },
      { x: 1085, text: '1914 C.E.', anchor: 'end', row: 0 },
   ]);
   expect(kept.map(t => t.label)).toEqual([ '700 B.C.E.', '', '500', '400' ]);
   // Nothing selected: the ticks are untouched.
   expect(fanAxisLabels(ticks, [], 20, 1090)).toEqual({ ticks, labels: [] });
});
