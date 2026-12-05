import { expect, it } from 'vitest';
import { core, span, year } from '../../../timeline/__fixtures__/all/core';
import { prophecies } from '../../../timeline/__fixtures__/all/prophecies';
import { createTimeScale } from '../../../timeline/scale/timeScale';
import { spanPieces, bandPoint, convergenceYears, fanHeight, fanWidths, fulfilmentStyle, landingYear } from './fanLayout';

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
