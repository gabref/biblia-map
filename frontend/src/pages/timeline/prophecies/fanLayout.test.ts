import { expect, it } from 'vitest';
import { core, span, year } from '../../../timeline/__fixtures__/all/core';
import { prophecies } from '../../../timeline/__fixtures__/all/prophecies';
import { createTimeScale } from '../../../timeline/scale/timeScale';
import { axisRowsExtra, bandGutterLabels, FAN, fanFocus, focusZoom, offWindow, spanPieces, bandPoint, convergenceYears, fanAxisSelection, fanEraLabels, fanHeight, fanSpanLabels, fanWidths, fulfilmentStyle, landingCounts, landingYear } from './fanLayout';
import type { Tick } from '../../../timeline/scale/timeScale';
import { textWidth } from '../../../timeline/scale/packing';
import { tickLabel } from '../../../timeline/scale/ticks';

const tickLabelOf = (year: number, era: boolean) => tickLabel(year, 'en', era);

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

it('lists the selected prophecy\'s exact landing years, its range bars and one future spot for the axis (P-2, item 5)', () => {
   const scale = createTimeScale({ axis: core.axis, x0: 20, width: 1070, widths: fanWidths(200, 140), window: [-700, -500], eras: [] });
   const hit = (when: typeof ful.when, extra: Partial<typeof ful> = {}) => ({ prophecy: rows[0], fulfilment: { ...ful, when, ...extra } });
   const between = { lo: -623, hi: -581, q: 'between' as const, p: 'year' as const };
   const { years, spans, future } = fanAxisSelection([
      hit(year(-606)), hit(span(-606, -536)), hit(span(-620, -610)), hit(between), hit(year(1914), { zone: 'modern' }),
      hit(null, { future: true, zone: 'future', order: 2 }), hit(null, { future: true, zone: 'future', order: 1 }),
   ], scale, { modern: true, future: true });
   // A wide period gives both exact years; a short one and a "between" date a range label, never one year (PM ruling).
   expect(years).toEqual([ -606, -536, 1914 ]);
   expect(spans.map(s => [ s.lo, s.hi, s.wide, !!s.uncertain ])).toEqual([ [ -606, -536, true, false ], [ -620, -610, false, false ],
      [ -623, -581, false, true ] ]);
   expect(spans[0].b - spans[0].a).toBeGreaterThan(140);
   // "In the future" once, at the first future landing (review m-5).
   expect(future).toBe(scale.future(1));
   // A folded zone gives nothing; a "between" date alone is no exact year.
   expect(fanAxisSelection([ hit(year(1914), { zone: 'modern' }) ], scale, { modern: false, future: true }).years).toEqual([]);
   expect(fanAxisSelection([ hit(between) ], scale, { modern: true, future: true }).years).toEqual([]);
});

it('centres a range label on its bar on a row where it covers no selected label (item 5, review n-4)', () => {
   const tick = (x: number, year: number, label: string, kind: Tick['kind'] = 'round'): Tick => ({ x, year, label, zone: 'main', anchor: 'middle', kind });
   const range = (lo: number, hi: number) => `${1 - lo}–${1 - hi} B.C.E.`;
   const short = { lo: -619, hi: -609, a: 300, b: 340, wide: false };
   const plain = [ tick(100, -699, '700 B.C.E.'), tick(320, -599, '600'), tick(700, -399, '400') ];
   // On the tick row: the round label under it gives way.
   const first = fanSpanLabels(plain, [ short ], range, 20, 1090);
   expect(first.ranges).toEqual([ { x: 320, text: '620–610 B.C.E.', anchor: 'middle', row: 0 } ]);
   expect(first.ticks.map(t => t.label)).toEqual([ '700 B.C.E.', '', '400' ]);
   // A selected label there: the range takes the next row with its full width, the tick row stays as it was.
   const selected = [ ...plain, tick(290, -606, '607', 'selected') ];
   const second = fanSpanLabels(selected, [ { ...short, uncertain: true } ], range, 20, 1090);
   expect(second.ranges).toEqual([ { x: 320, text: '620–610 B.C.E.', anchor: 'middle', row: 1, uncertain: true } ]);
   expect(second.ticks).toEqual(selected);
   // A wide period keeps its two exact labels from ticks().
   expect(fanSpanLabels(plain, [ { ...short, wide: true } ], range, 20, 1090)).toEqual({ ticks: plain, ranges: [] });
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
   // Two selected years less than a line apart are never joined with a dash: the second is printed a line down, with a
   // leader to its own y (review n-3, PM; I-5). A "between" date is a range.
   const close = bandGutterLabels({ lo, hi, y, eras: [], selected: [ -606, -538 ], ranges: [ [ -3000, -2900 ] ] });
   expect(close.filter(l => l.kind === 'range').map(l => l.range)).toEqual([ [ -3000, -2900 ] ]);
   const [ first, second ] = close.filter(l => l.kind === 'selected');
   expect([ first.year, second.year ]).toEqual([ -606, -538 ]);
   expect(first.labelY).toBeUndefined();
   expect(second.labelY).toBe(first.y + 26);
   // Round years only inside the span that has chapters (review m-12).
   const content = bandGutterLabels({ lo, hi, y, eras: [], content: [ -1100, 100 ] });
   expect(content.filter(l => l.kind === 'round').every(l => l.year >= -1100)).toBe(true);
   expect(labels.length).toBeGreaterThanOrEqual(7);
   expect(labels.length).toBeLessThanOrEqual(9);
   for (let i = 1; i < labels.length; i++) {
      expect((labels[i].labelY ?? labels[i].y) - (labels[i - 1].labelY ?? labels[i - 1].y)).toBeGreaterThanOrEqual(26);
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

it('keeps a range label off another selected year: seventy years, full view, width 1100 (review I-4)', () => {
   const scale = createTimeScale({ axis: core.axis, x0: FAN.X0, width: FAN.AW, widths: fanWidths(0, 0), window: null, eras: [] });
   const hit = (when: typeof ful.when) => ({ prophecy: rows[0], fulfilment: { ...ful, when } });
   const selection = fanAxisSelection([ hit(span(-606, -536)), hit(year(-538)) ], scale, { modern: false, future: false });
   const { ticks, ranges } = fanSpanLabels(scale.ticks(30, 'en', { selected: selection.years }), selection.spans,
      (a, b) => `${1 - a}–${1 - b} B.C.E.`, scale.mainStart, scale.end);
   const selected = ticks.filter(t => t.kind === 'selected' && t.label);
   expect(selected.map(t => t.year)).toContain(-538);
   expect(ranges.map(r => r.text)).toEqual([ '607–537 B.C.E.' ]);
   // Every range label and every selected label on one row are clear of each other.
   const box = (x: number, w: number, anchor: string) => anchor === 'start' ? [ x, x + w ] : anchor === 'end' ? [ x - w, x ] : [ x - w / 2, x + w / 2 ];
   for (const range of ranges) {
      const [ a, b ] = box(range.x, textWidth(range.text, 11, 700), range.anchor);
      for (const tick of selected.filter(t => (t.row ?? 0) === range.row)) {
         const [ p, q ] = box(tick.x, textWidth(tick.label, 11, 700), tick.anchor ?? 'middle');
         expect(q <= a || p >= b).toBe(true);
      }
   }
});

it('zooms the fan around the selected prophecy and names landings outside the window (review I-6)', () => {
   const seventy = rows.find(r => r.id === 'seventy-years')!;
   const focus = fanFocus(seventy, 100)!;
   expect(focus.landings).toEqual([ { lo: -606, hi: -606 }, { lo: -538, hi: -538 } ]);
   expect(fanFocus(null, 100)).toBeNull();
   const bounds: [ number, number ] = [ -4025, 100 ];
   // From the whole axis, three "+" clicks keep the prophecy's years in the window.
   let win: [ number, number ] | null = null;
   for (let i = 0; i < 3; i++) win = focusZoom(win, 1.5, -572, bounds);
   expect(win![0]).toBeLessThanOrEqual(-606);
   expect(win![1]).toBeGreaterThanOrEqual(-538);
   // A window away from it re-centres on it; no selection zooms on the middle.
   const away = focusZoom([ -3000, -2000 ], 1.5, -572, bounds)!;
   expect(away[0]).toBeLessThan(-572);
   expect(away[1]).toBeGreaterThan(-572);
   expect(focusZoom([ -3000, -2000 ], 1.5, null, bounds)).toEqual([ -2833, -2167 ]);
   expect(offWindow(focus.landings, [ -600, -500 ])).toEqual({ before: [ { lo: -606, hi: -606 } ], after: [] });
   expect(offWindow(focus.landings, null)).toEqual({ before: [], after: [] });
});

it('fanEraLabels: "near C.E." is 180 screen px, whatever the scale of the drawing (review w1-m4)', () => {
   const tick = (year: number, x: number, era = false): Tick =>
      ({ year, x, zone: 'main', kind: 'round', anchor: 'middle', label: tickLabelOf(year, era || year > 0) });
   // 1000 lands at 0 with the era, 800 is 170 units from 61 C.E., 600 is the last B.C.E. label (always named).
   const ticks = [ tick(-999, 0, true), tick(-799, 230), tick(-599, 330), tick(61, 400) ];
   const named = (unitsPerPx: number) => fanEraLabels({ ticks, ranges: [] }, 'en', unitsPerPx)
      .filter(t => t.label.endsWith('B.C.E.')).map(t => t.year);
   // Drawn at its natural width (1 unit = 1px): 800 is within 180px of C.E.
   expect(named(1)).toEqual([ -999, -799, -599 ]);
   // Drawn 1375px wide (0.8 units per px): 170 units are 212px on screen, so 800 stays bare.
   expect(named(FAN.W / 1375)).toEqual([ -999, -599 ]);
});

it('drops a duplicate start year only when the range label prints, and leaves room around it', () => {
   const ticks: Tick[] = [
      { x: 290, year: -538, label: '539 B.C.E.', zone: 'main', kind: 'selected' },
      { x: 260, year: -630, label: '631', zone: 'main', kind: 'notable' },
      { x: 250, year: -996, label: '997', zone: 'main', kind: 'notable' },
      { x: 100, year: -1116, label: '1117', zone: 'main', kind: 'notable' },
   ];
   const span = { lo: -538, hi: -330, a: 290, b: 320, wide: false };
   const laid = fanSpanLabels(ticks, [span], () => '539–331 B.C.E.', 20, 1090);
   expect(laid.ranges[0].row).toBe(0);
   expect(laid.ticks.map(t => [t.year, t.label])).toEqual([[-538, ''], [-630, ''], [-996, '997'], [-1116, '1117']]);
   const blocked: Tick[] = [0, 1, 2, 3].map(row => ({ ...ticks[0], row, year: -537, label: '538' }));
   const overflow = fanSpanLabels([...ticks, ...blocked], [span], () => '539–331 B.C.E.', 20, 1090);
   expect(overflow.ranges).toEqual([]);
   expect(overflow.ticks).toContainEqual(ticks[0]);
});
