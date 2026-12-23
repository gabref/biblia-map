import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readyStore } from '../../../timeline/__fixtures__/testing';
import { clearTimelineCache } from '../../../timeline/data/loader';
import { FIRST_FILES } from '../../../timeline/views';
import { span, year } from '../../../timeline/__fixtures__/all/core';
import type { Chapter, TimelineEvent, When } from '../../../timeline/contract';
import { createLabelBoxes, textWidth } from '../../../timeline/scale/packing';
import { LAST_YEAR } from '../../../timeline/scale/windows';
import { addLit, drawnLane, eventItem, eventYears, isLater, laterOffsets, laterRows, mainLanes, textRows, eventRows, axisPlateY, PLATE_HEIGHT, axisCounts, axisSelection, backdropLabels, placeEra, placeFill, bandNames, bookLabels, layoutAxis, OPEN_BAR_PX, PLATE_GAP, plateBox, rangeText, chapterCell, chapterCurves, chapterLabels, chapterMarks, flagExtent, laneOffsets, type LaneItem, reservedDetailRows, mainScale, namesUnderFlag, packPeople,
   selectedAxisYears, splitCurve, type Plate } from './mainLayout';
import { SELECTED_ROWS, SPAN_ENDS_PX } from '../../../timeline/scale/ticks';
import { formatTarget, parseTarget, whoSpeaks } from './whoSpeaks';

beforeEach(clearTimelineCache);
afterEach(() => vi.restoreAllMocks());
const widths = { gap: 52, modern: 160, future: 140 };
it('stacks only enabled lanes at the prototype offsets', () => {
   expect(laneOffsets(new Set([ 'writing', 'events', 'people', 'world', 'prophecies' ]), 2).offsets).toEqual({
      writingAxis: 236, referredAxis: 430, names: 447, events: 484, people: 596, world: 762, fulfilments: 846, height: 914 });
   expect(laneOffsets(new Set([ 'people' ]), 0).offsets).toMatchObject({ writingAxis: 30, referredAxis: 64, events: null, people: 118 });
});
it('reserves the Prophecies detail rows of the chapter that needs the most, whatever the focus', async () => {
   const store = await readyStore('all', FIRST_FILES.main);
   const counts = new Map(store.prophecies().map(p => [p.id, p.fulfilments.length]));
   const rows = reservedDetailRows(store.chapters(), id => counts.get(id) ?? 0);
   const daniel = store.chapters().find(c => c.id === 'daniel-2')!;
   expect(rows).toBeGreaterThanOrEqual((daniel.prophecies ?? []).reduce((n, id) => n + (counts.get(id) ?? 0), 0));
   expect(rows).toBeGreaterThan(0);
});
it('numbers chapter squares only when there is room', () => {
   expect(chapterCell([100, 300, 500], false, 24).cell).toBe(5);
   expect(chapterCell([100, 300, 500], true, 24)).toMatchObject({ cell: 24, numbered: true });
   expect(chapterCell(Array(200).fill(400), true, 24).cell).toBeLessThan(13);
});
it('draws curves only from a drawn chapter, except a lit one (focus or pin), and respects prophecy and confidence filters', async () => {
   const store = await readyStore('all', FIRST_FILES.main);
   const chapter = store.chapters().find(ch => ch.id === 'jeremiah-25')!;
   const options = { prophecyLane: false, hideLow: false, edgeX: 1111, lit: true };
   const scale = mainScale(store, [-612, -590], widths);
   // Written 625 B.C.E., outside the window: no mark, so no dim curves (I-3); lit, its curves start at the edge.
   expect(chapterCurves(chapter, scale, { ...options, lit: false })).toEqual([]);
   expect(chapterCurves(chapter, scale, options)[0]).toMatchObject({ width: 1.2, dash: '5 3', x1: scale.mainStart });
   expect(chapterCurves(chapter, mainScale(store, [-640, -600], widths), { ...options, lit: false }).length).toBeGreaterThan(0);
   expect(chapterCurves(chapter, scale, { ...options, prophecyLane: true })).toEqual([]);
   expect(chapterCurves({ ...chapter, refersTo: [{ ...chapter.refersTo![0], confidence: 'low' }] }, scale,
      { ...options, hideLow: true })).toEqual([]);
   expect(chapterCurves(chapter, mainScale(store, [0, 30], widths), options)).toEqual([]);
});
it('orders a family top to bottom and leaves unknown edges open', async () => {
   const store = await readyStore('all', FIRST_FILES.main);
   const rows = packPeople(store.people(), mainScale(store, null, widths), { maxRows: 6 });
   expect(rows.find(r => r.person.id === 'abraham')!.row).toBeLessThan(rows.find(r => r.person.id === 'isaac')!.row);
   expect(rows.find(r => r.person.id === 'jeremiah')).toMatchObject({ bornKnown: false, diedKnown: true });
   const compact = packPeople(store.people(), mainScale(store, null, widths), { maxRows: 3, compact: true });
   expect(compact.every(row => row.row < 3)).toBe(true);
   // A selected person used to be packed first (row 0); they now stay in their row, with everyone else (owner 2026-12-22).
   expect(addLit(compact, compact.filter(r => r.person.id === 'jeremiah'), 3, -0.87, 90)).toEqual(compact);
});
describe('what the selection lights in a lane (owner 2026-12-22: selecting moves nothing)', () => {
   /** A mark at `x` with a name of `width` px after it. */
   const item = (id: string, x: number, width: number, row = 0, label = true): LaneItem =>
      ({ id, lane: 'events', name: id, x1: x, x2: x, left: x - 5, right: label ? x + width + 10 : x + 5, nameX: x + 8, row, label });
   const light = (rest: LaneItem[], lit: LaneItem[], last?: LaneItem[]) => addLit(rest, lit, 2, -1.5, 90, last);
   const rows = (drawn: readonly LaneItem[]) => Object.fromEntries(drawn.map(d => [ d.id, d.row ]));
   it('changes nothing for an entry whose name is there', () => {
      const rest = [ item('a', 100, 60), item('b', 300, 60, 1) ];
      expect(light(rest, [ item('b', 300, 60) ])).toEqual(rest);
   });
   it('puts an entry without a place on the line of the lane’s name, which is free at rest', () => {
      const rest = [ item('a', 200, 60), item('b', 200, 60, 1) ];
      expect(rows(light(rest, [ item('new', 210, 60) ]))).toEqual({ a: 0, b: 1, new: -1.5 });
   });
   it('names a mark that has no name where the mark is, and hides only what the name covers', () => {
      const rest = [ item('mark', 200, 0, 1, false), item('covered', 230, 60, 1), item('clear', 400, 60, 1), item('above', 200, 60) ];
      const drawn = light(rest, [ item('mark', 200, 60) ]);
      expect(rows(drawn)).toEqual({ mark: 1, clear: 1, above: 0 });
      expect(drawn.find(d => d.id === 'mark')!.label).toBe(true);
   });
   it('takes the row where it hides the fewest when the name’s line is not free there', () => {
      // At x = 60 the lane's own name is in the way (free from 90).
      const rest = [ item('a', 50, 20), item('b', 80, 20), item('c', 60, 60, 1) ];
      expect(rows(light(rest, [ item('new', 60, 60) ]))).toEqual({ a: 0, b: 0, new: 1 });
   });
   it('never hides another lit entry, and an entry never depends on the ones after it', () => {
      const rest = [ item('a', 200, 60), item('b', 200, 60, 1) ], lit = [ item('one', 210, 60), item('b', 200, 60), item('two', 215, 60), item('three', 220, 60) ];
      // The name's line, then the row of `a`; `b` is lit, so the third has no place left.
      expect(rows(light(rest, lit))).toEqual({ b: 1, one: -1.5, two: 0 });
      for (let i = 1; i < lit.length; i++) {
         const first = light(rest, lit.slice(0, i)), all = light(rest, lit);
         for (const { id } of lit.slice(0, i)) expect(all.find(d => d.id === id)).toEqual(first.find(d => d.id === id));
      }
   });
   it('leaves an entry that stays lit where it was, whatever is selected or let go', () => {
      const rest = [ item('a', 200, 60), item('b', 200, 60, 1) ], one = item('one', 210, 60), two = item('two', 215, 60);
      const drawn = light(rest, [ one, two ]);
      expect(rows(drawn)).toEqual({ one: -1.5, two: 0, b: 1 });
      // The first pin goes: the line of the lane's name is free again, and `two` does not jump to it.
      expect(rows(light(rest, [ two ], drawn))).toEqual({ two: 0, b: 1 });
      expect(rows(light(rest, [ two ]))).toEqual({ two: -1.5, a: 0, b: 1 });
      // A pick from a list comes first (it always has to be seen), and `one` still does not make room for it.
      expect(rows(light(rest, [ two, one ], light(rest, [ one ])))).toEqual({ one: -1.5, two: 0, b: 1 });
      // `a` was hidden under `two`: lit in its turn it takes another row, and `two` stays; so does `a` when `two` goes.
      const a = item('a', 200, 60), under = light(rest, [ a, one, two ], drawn);
      expect(rows(under)).toEqual({ a: 1, one: -1.5, two: 0 });
      expect(rows(light(rest, [ a, one ], under))).toEqual({ a: 1, one: -1.5 });
      expect(light(rest, [], under)).toEqual(rest);
   });
   it('keeps the bar of a life that reaches past the lane’s name, with the person’s name after it', () => {
      const life = { ...item('life', 40, 0), lane: 'people' as const, name: 'Methuselah', x2: 300, left: 40, right: 300, nameX: 40 };
      const [ drawn ] = light([], [ life ]);
      expect(drawn).toMatchObject({ row: -1.5, x1: 40, x2: 300, nameX: 90 });
      // One that ends before the free part of the line takes a row instead.
      expect(light([], [ { ...life, x2: 70, right: 110 } ])[0]).toMatchObject({ row: 0, nameX: 40 });
   });
});
it('matches only explicit targets, dates and future fulfilments', async () => {
   const store = await readyStore('all', FIRST_FILES.main);
   expect(whoSpeaks(store, { kind: 'event', id: 'fall-of-jerusalem' })).toEqual({
      chapters: ['jeremiah-25', 'jeremiah-52'], prophecies: ['seventy-years'] });
   expect(whoSpeaks(store, { kind: 'years', lo: 1914, hi: 1914 }).prophecies).toEqual(['statue-dream']);
   expect(whoSpeaks(store, { kind: 'future' }).chapters).toEqual(['daniel-2', 'matthew-24']);
   expect(whoSpeaks(store, { kind: 'group', id: 'babylonian-empire' })).toEqual({ chapters: [], prophecies: [] });
   expect(parseTarget('year:-606..-606')).toEqual({ kind: 'years', lo: -606, hi: -606 });
   expect(formatTarget(parseTarget('year:-606..-606'))).toBe('year:-606..-606');
   expect(parseTarget('year:5..2')).toBeNull();
});

function book(base: Chapter, number: number, count: number, written: Chapter['written']): Chapter[] {
   return Array.from({ length: count }, (_, i) => ({ ...base, id: `b${number}-${i + 1}`, book: number, chapter: i + 1, written }));
}
it('draws a chapter only when the middle of its writing is inside the window (no marks pushed onto the edge)', async () => {
   const store = await readyStore('all', FIRST_FILES.main);
   const base = store.chapters()[0];
   const psalms = book(base, 19, 150, span(-1100, -440));
   const habakkuk = book(base, 35, 3, year(-628));
   const scale = mainScale(store, [-630, -600], widths);
   const { marks } = chapterMarks([...psalms, ...habakkuk], scale, true);
   expect(marks.filter(m => m.chapter.book === 19)).toEqual([]);
   expect(marks.filter(m => m.chapter.book === 35)).toHaveLength(3);
   for (const m of marks) expect(scale.inMain(m.x)).toBe(true);
});
it('sizes chapter squares per cluster: a short book is numbered while a dense column keeps a smaller cell', async () => {
   const store = await readyStore('all', FIRST_FILES.main);
   const base = store.chapters()[0];
   const habakkuk = book(base, 35, 3, year(-628));
   const jeremiah = book(base, 24, 52, year(-580));
   const scale = mainScale(store, [-660, -560], widths);
   const alone = chapterMarks(habakkuk, scale, true);
   const both = chapterMarks([...habakkuk, ...jeremiah], scale, true);
   const cellOf = (result: typeof both, n: number) => result.marks.find(m => m.chapter.book === n)!.cell;
   expect(cellOf(alone, 35)).toBeGreaterThanOrEqual(13);
   expect(cellOf(both, 35)).toBe(cellOf(alone, 35));
   expect(cellOf(both, 24)).toBeLessThan(cellOf(both, 35));
   expect(both.numbered).toBe(true);
   expect(both.enlarged).toBe(true);
   // Each cluster stays within 3 cells of its year and keeps 4px clear of its neighbour.
   const extent = (n: number) => {
      const own = both.marks.filter(m => m.chapter.book === n);
      return [Math.min(...own.map(m => m.x - m.cell / 2)), Math.max(...own.map(m => m.x + m.cell / 2))];
   };
   expect(extent(24)[0] - extent(35)[1]).toBeGreaterThanOrEqual(4);
   for (const m of both.marks) expect(m.row).toBeLessThan(Math.floor(132 / m.cell));
});
it('keeps neighbouring clusters 4px apart when both would grow', async () => {
   const store = await readyStore('all', FIRST_FILES.main);
   const base = store.chapters()[0];
   const scale = mainScale(store, [-660, -560], widths);
   const a = book(base, 34, 3, year(-620)), b = book(base, 36, 3, year(-616));
   const { marks } = chapterMarks([...a, ...b], scale, true);
   const right = Math.max(...marks.filter(m => m.chapter.book === 34).map(m => m.x + m.cell / 2));
   const left = Math.min(...marks.filter(m => m.chapter.book === 36).map(m => m.x - m.cell / 2));
   expect(left - right).toBeGreaterThanOrEqual(4);
});
it('keeps the small overview cell and no numbers when not zoomed', async () => {
   const store = await readyStore('all', FIRST_FILES.main);
   const result = chapterMarks(store.chapters(), mainScale(store, null, widths), false);
   expect(result.marks.every(m => m.cell === 5)).toBe(true);
   expect(result).toMatchObject({ numbered: false, enlarged: false });
});

it('puts a chapter name on the side where it covers no other square, lit or not (design n-3)', async () => {
   const store = await readyStore('all', FIRST_FILES.main);
   const [dan, other] = store.chapters();
   const mark = { chapter: { ...dan, id: 'daniel-2', book: 27, chapter: 2 }, x: 300, row: 0, cell: 16 };
   const next = { chapter: { ...other, id: 'daniel-8', book: 27, chapter: 8 }, x: 320, row: 0, cell: 16 };
   const [alone] = chapterLabels([mark], 236, 1128, 'en');
   expect(alone.anchor).toBe('start');
   const [flipped] = chapterLabels([mark], 236, 1128, 'en', undefined, [mark, next]);
   expect(flipped.anchor).toBe('end');
});
it('leaves a chapter name on its side when the pin that sent it there goes (owner 2026-12-22: selecting moves nothing)', async () => {
   const store = await readyStore('all', FIRST_FILES.main);
   const [one, two] = store.chapters().map((chapter, i) => ({ chapter, x: 300 + i * -20, row: 0, cell: 5 }));
   const label = (lit: typeof one[], last?: ReturnType<typeof chapterLabels>) => chapterLabels(lit, 236, 1128, 'en', undefined, [], false, last).at(-1)!;
   const both = chapterLabels([one, two], 236, 1128, 'en');
   expect(both[1].anchor).toBe('end');
   expect(label([two], both)).toEqual(both[1]);
   expect(label([two]).anchor).toBe('start');
});
describe('selected years on the axes', () => {
   const words = { until: (date: string) => `until ${date}`, from: (date: string) => `from ${date}` };
   it('gives the focus chapter’s writing year and every landing, also those of the Prophecies lane', async () => {
      const store = await readyStore('all', FIRST_FILES.main);
      const chapter = store.chapters().find(c => c.id === 'jeremiah-25')!;
      const scale = mainScale(store, null, widths);
      const fulfilments = (id: string) => store.prophecies().find(p => p.id === id)?.fulfilments ?? [];
      const years = selectedAxisYears({ lit: [{ chapter, mark: { x: 500 }, color: 'var(--select)', focus: true }], scale,
         locale: 'en', hideLow: false, fulfilments, futureLabel: 'future' });
      expect(years.writing).toEqual([expect.objectContaining({ year: -624, weight: 700, chapter: 'jeremiah-25' })]);
      expect(years.referred.map(y => y.year)).toEqual([-606, -606, -538]);
      expect(axisSelection(years.referred).years).toEqual([-606, -538]);
      // A pinned chapter: its references, not its prophecies; weight 600.
      const pinned = selectedAxisYears({ lit: [{ chapter, mark: { x: 500 }, color: 'var(--both)', focus: false }], scale,
         locale: 'en', hideLow: false, fulfilments, futureLabel: 'future' });
      expect(pinned.referred.map(y => [y.year, y.weight])).toEqual([[-606, 600]]);
      // Outside the window: no year on the axis.
      const outside = selectedAxisYears({ lit: [{ chapter, mark: null, color: 'var(--select)', focus: true }],
         scale: mainScale(store, [-700, -650], widths), locale: 'en', hideLow: false, fulfilments, futureLabel: 'future' });
      expect(outside).toEqual({ writing: [], referred: [] });
   });
   it('keeps a span and the future slot as their own labels; a wide span prints its two ends at its two ends', async () => {
      const store = await readyStore('all', FIRST_FILES.main);
      const matthew = store.chapters().find(c => c.id === 'matthew-24')!;
      const lit = [{ chapter: matthew, mark: { x: 900 }, color: 'var(--select)', focus: true }];
      const scale = mainScale(store, null, widths);
      const years = selectedAxisYears({ lit, scale, locale: 'it', hideLow: false, fulfilments: () => [], futureLabel: 'futuro' });
      expect(years.referred.map(y => y.when ? 'span' : y.text)).toEqual(['span', 'futuro']);
      const wideScale = mainScale(store, [-20, 80], widths);
      const wide = selectedAxisYears({ lit, scale: wideScale, locale: 'en', hideLow: false, fulfilments: () => [], futureLabel: 'future' });
      const layout = layoutAxis({ ticks: [], items: wide.referred, scale: wideScale, locale: 'en', words });
      expect(layout.plates.filter(p => p.text !== 'future').map(p => [p.text, p.anchor])).toEqual([['2 B.C.E.', 'start'], ['70 C.E.', 'end']]);
      expect(layout.bars).toHaveLength(1);
   });
   it('prints a range with its era once, and anchors an open or clipped span at the end in view', async () => {
      const store = await readyStore('all', FIRST_FILES.main);
      const circa = { from: year(-617), to: { ...year(-535), q: 'circa' as const } };
      expect(rangeText(circa, 'en')).toBe('618–c. 536 B.C.E.');
      expect(rangeText(circa, 'it')).toBe('618–ca. 536 a.E.V.');
      const scale = mainScale(store, [-700, -500], widths);
      const item = (key: string, when: When) => ({ key, chapter: 'x', color: 'var(--select)', weight: 700, when });
      const plates = (when: When) => layoutAxis({ ticks: [], items: [item('a', when)], scale, locale: 'en', words }).plates;
      // Open start: "until 539 B.C.E.", ending at 539.
      const open = plates({ from: null, to: year(-538) } as unknown as When);
      expect(open).toEqual([expect.objectContaining({ text: 'until 539 B.C.E.', anchor: 'end', x: scale.x(-538)! - 6 })]);
      // The end is outside the window: one label at the start with an arrow.
      expect(plates(span(-606, -400))).toEqual([expect.objectContaining({ text: '607–401 B.C.E. →', anchor: 'start', x: scale.x(-606)! + 6 })]);
   });
   it('puts spans and selected years on shared rows: no two plates overlap, a year inside its own span gives way', async () => {
      const store = await readyStore('all', FIRST_FILES.main);
      const scale = mainScale(store, null, widths);
      const x = (y: number) => scale.x(y)!;
      const tick = (year: number, label: string) => ({ x: x(year), year, label, zone: 'main' as const, kind: 'selected' as const, anchor: 'middle' as const, row: 0 });
      const base = { color: 'var(--select)', weight: 700 };
      // Jeremiah 25 in the full view: 539 and 607–537 of the same chapter (its single years come first), 625 of another.
      const items = [{ ...base, key: '539', chapter: 'jer', year: -538 }, { ...base, key: 's', chapter: 'jer', when: span(-606, -536) },
         { ...base, key: '625', chapter: 'other', year: -624 }];
      const ticks = [tick(-624, '625'), tick(-538, '539'), { x: x(-599), year: -599, label: '600', zone: 'main' as const, kind: 'round' as const, anchor: 'middle' as const }];
      const layout = layoutAxis({ ticks, items, scale, locale: 'en', words });
      const boxes = layout.plates.map(p => ({ row: p.row, box: plateBox(p) }));
      for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) {
         if (a.row === b.row) expect(a.box[1] <= b.box[0] || b.box[1] <= a.box[0]).toBe(true);
      }
      expect(layout.plates.filter(p => p.text === '607–537 B.C.E.')).toHaveLength(1);
      // The same range again (a fulfilment of the same chapter) is not printed twice.
      const twice = layoutAxis({ ticks, items: [...items, { ...base, key: 's2', chapter: 'jer', when: span(-606, -536) }], scale, locale: 'en', words });
      expect(twice.plates.filter(p => p.text === '607–537 B.C.E.')).toHaveLength(1);
      expect(layout.plates.map(p => p.text)).not.toContain('539');
      // Its mark stays; the ordinary label it covers is blanked, the selected ticks are not in the backdrop list.
      expect(layout.marks.map(m => m.key)).toContain('y-538');
      expect(layout.labels.every(t => t.kind !== 'selected')).toBe(true);
   });
   it('prints a year or a range of a pin and the focus once: in the pin’s place, with the focus’s look (owner 2026-12-22)', async () => {
      const scale = mainScale(await readyStore('all', FIRST_FILES.main), null, widths);
      const pin = { chapter: 'pin', color: 'var(--both)', weight: 600 }, focus = { chapter: 'focus', color: 'var(--select)', weight: 700 };
      const years = (chapter: typeof pin) => [{ ...chapter, key: chapter.chapter, year: -1512 }, { ...chapter, key: chapter.chapter + '/r0', when: span(-606, -536) }];
      const draw = (...items: Parameters<typeof layoutAxis>[0]['items'][number][]) => layoutAxis({ items, scale, locale: 'en', words,
         ticks: [-1512, -570].map(year => ({ x: scale.x(year)!, year, label: String(1 - year), zone: 'main' as const, kind: 'selected' as const, anchor: 'middle' as const, row: 0 })) });
      const alone = draw(...years(pin)), both = draw(...years(pin), ...years(focus));
      expect(alone.plates.map(p => [p.text, p.color, p.weight])).toEqual([['1513', 'var(--both)', 600], ['607–537 B.C.E.', 'var(--both)', 600]]);
      expect(both.plates).toEqual(alone.plates.map(p => ({ ...p, color: 'var(--select)', weight: 700 })));
      // The focus's tick is drawn over the pin's.
      expect(both.marks.filter(m => m.x === scale.x(-1512)).at(-1)!.color).toBe('var(--select)');
      // A year that the pin gives up to its own range is still printed for the focus.
      const given = draw({ ...pin, key: 'a', year: -570 }, { ...pin, key: 'b', when: span(-606, -536) }, { ...focus, key: 'c', year: -570 });
      expect(given.plates.map(p => [p.text, p.color])).toEqual([['607–537 B.C.E.', 'var(--both)'], ['571', 'var(--select)']]);
   });
   it('prints a span’s two ends only when both plates fit with a gap, and keeps 4px between plates in a row (code n-1, design n-2)', async () => {
      const store = await readyStore('all', FIRST_FILES.main);
      const scale = mainScale(store, [-1780, -1660], widths);
      const base = { color: 'var(--select)', weight: 700, chapter: 'gen' };
      // A span a little over SPAN_ENDS_PX: too narrow for "1750 B.C.E." and "1737 B.C.E." on two plates.
      let lo = -1749;
      let hi = lo + 1;
      while (scale.x(hi)! - scale.x(lo)! <= SPAN_ENDS_PX) hi++;
      const narrow = layoutAxis({ ticks: [], items: [{ ...base, key: 'a', when: span(lo, hi) }], scale, locale: 'en', words });
      expect(narrow.plates).toHaveLength(1);
      expect(narrow.plates[0].anchor).toBe('middle');
      // Selected single years close together go to different rows, 4px apart within a row.
      const tick = (year: number) => ({ x: scale.x(year)!, year, label: String(1 - year), zone: 'main' as const, kind: 'selected' as const, anchor: 'middle' as const, row: 0 });
      const years = [-1750, -1748, -1700, -1699];
      const layout = layoutAxis({ ticks: years.map(tick), items: years.map(year => ({ ...base, key: 'y' + year, year })), scale, locale: 'en', words });
      for (const [i, a] of layout.plates.entries()) for (const b of layout.plates.slice(i + 1)) {
         if (a.row !== b.row) continue;
         const [a0, a1] = plateBox(a), [b0, b1] = plateBox(b);
         expect(a1 + PLATE_GAP <= b0 || b1 + PLATE_GAP <= a0).toBe(true);
      }
      expect(new Set(layout.plates.map(p => p.row)).size).toBeGreaterThan(1);
      // The first year goes: the second stays in its row (owner 2026-12-22), unless a short screen no longer has it.
      const second = (options: { last?: Plate[]; plateRows?: number }) => layoutAxis({ ticks: years.map(tick), scale, locale: 'en', words, ...options,
         items: [{ ...base, key: 'pin', year: -1748 }] }).plates;
      expect(layout.plates.find(p => p.year === -1748)!.row).toBe(1);
      expect(second({ last: layout.plates })).toMatchObject([{ year: -1748, row: 1 }]);
      expect(second({ last: layout.plates, plateRows: 1 })).toMatchObject([{ row: 0 }]);
      expect(second({})).toMatchObject([{ row: 0 }]);
   });
   it('draws an open span as a short bar fading from its known end, and words it "until"/"from" everywhere (design n-1, n-5)', async () => {
      const store = await readyStore('all', FIRST_FILES.main);
      const scale = mainScale(store, null, widths);
      const open = { from: null, to: year(-538) } as unknown as When;
      expect(rangeText(open, 'en')).toBe('until 539 B.C.E.');
      expect(rangeText({ from: year(-29), to: null } as unknown as When, 'it')).toBe('dal 30 a.E.V.');
      const layout = layoutAxis({ ticks: [], items: [{ key: 'o', chapter: 'dan', color: 'var(--select)', weight: 700, when: open }], scale, locale: 'en', words });
      expect(layout.bars).toEqual([expect.objectContaining({ fade: 'left', x2: scale.x(-538) })]);
      expect(layout.bars[0].x2 - layout.bars[0].x1).toBeLessThanOrEqual(OPEN_BAR_PX);
   });
   it('names B.C.E. on the plate that covers the label that named it; no other label changes', async () => {
      const store = await readyStore('all', FIRST_FILES.main), scale = mainScale(store, [-700, -500], widths);
      const tick = (year: number, label: string) => ({ x: scale.x(year)!, year, label, zone: 'main' as const, anchor: 'middle' as const, kind: 'round' as const });
      const rest = [tick(-649, '650 B.C.E.'), tick(-599, '600'), tick(-549, '550')];
      const lit = (year: number, label: string) => {
         const { plates, labels } = layoutAxis({ rest, ticks: [{ ...tick(year, label), kind: 'selected' }], scale, locale: 'en', words,
            items: [{ key: 'a', chapter: 'x', color: 'var(--select)', weight: 700, year }] });
         return [plates.map(p => p.text), labels.map(t => t.label)];
      };
      expect(lit(-647, '648')).toEqual([['648 B.C.E.'], ['', '600', '550']]);
      expect(lit(-597, '598')).toEqual([['598'], ['650 B.C.E.', '', '550']]);
      // A round label on a span's end year gives way to the span.
      expect(backdropLabels(rest, [], new Set([-599])).map(t => t.label)).toEqual(['650 B.C.E.', '', '550']);
   });
   it('labels a minor tick with a fill year without replacing its mark, and marks fill ticks explicitly (review n-5)', () => {
      const minor = { x: 200, year: -599, label: '', zone: 'main' as const, minor: true };
      const labelled = { x: 100, year: -699, label: '700 B.C.E.', zone: 'main' as const, anchor: 'middle' as const, kind: 'round' as const };
      const out = placeFill([labelled, minor], [{ year: -599, x: 200, label: '600', kind: 'round' }, { year: -699, x: 100, label: '700', kind: 'round' }]);
      expect(out).toHaveLength(2);
      expect(out[1]).toMatchObject({ year: -599, label: '600', minor: true, fill: true });
      // A year that already has its label keeps it, and is no fill tick.
      expect(out[0]).toEqual(labelled);
      // Not on a selected year or a span's end, not under a row-0 plate: the label goes, the tick stays.
      expect(backdropLabels(out, [], new Set([-599]))[1]).toMatchObject({ year: -599, label: '', minor: true });
      expect(backdropLabels(out, [[190, 230]], new Set())[1]).toMatchObject({ year: -599, label: '', minor: true });
   });
   it('puts the era on the B.C.E. labels next to the change of era, not only on the first (design r4-1)', () => {
      const tick = (x: number, year: number, label: string) => ({ x, year, label, zone: 'main' as const, anchor: 'middle' as const, kind: 'round' as const });
      const ticks = [tick(100, -999, '1000 B.C.E.'), tick(400, -499, '500'), tick(740, -49, '50'), tick(800, -9, '10'), tick(900, 20, '20 C.E.')];
      const labels = (every: boolean, ce = [900]) => placeEra(ticks, { every, locale: 'en', ce }).map(t => t.label);
      expect(labels(false)).toEqual(['1000 B.C.E.', '500', '50 B.C.E.', '10 B.C.E.', '20 C.E.']);
      // Scroll mode: again ERA_EVERY_PX past the last one. The C.E. label counts on its own, without `ce`:
      // 10, the last B.C.E. label before it, names its era.
      expect(labels(true, [])).toEqual(['1000 B.C.E.', '500 B.C.E.', '50 B.C.E.', '10 B.C.E.', '20 C.E.']);
   });
});
it('places era names, then zone names, without overlap; cuts a name to its band and drops the ones under the flag', () => {
   const names = bandNames([
      { key: 'first', x1: 100, x2: 300, name: 'First temple', fixed: false },
      { key: 'return', x1: 180, x2: 320, name: 'Return and restoration', fixed: false },
      { key: 'tiny', x1: 400, x2: 410, name: 'Tiny era', fixed: false },
      { key: 'long', x1: 500, x2: 560, name: 'A very long era name', fixed: false },
      { key: 'zone-modern', x1: 470, x2: 590, name: 'Modern era', fixed: true },
   ]);
   expect(names.map(n => [n.key, n.label])).toEqual([['first', 'First temple'], ['long', 'A very l…']]);
   const flag = flagExtent(200, '600 B.C.E.', 'follows the mouse · click = pin', false, 1128)!;
   expect(flag[0]).toBeLessThan(200);
   expect(namesUnderFlag(names, flag)).toBe('first');
   expect(namesUnderFlag(names, null)).toBe('');
});
it('splits a curve 12px before its landing: a solid head and a dashed tail that meet', () => {
   const [head, tail] = splitCurve(100, 240, 400, 426, 12);
   const end = head.match(/([-\d.]+),([-\d.]+)$/)!.slice(1).map(Number);
   expect(tail.startsWith(`M${end[0]},${end[1]}C`)).toBe(true);
   expect(end[1]).toBeCloseTo(414, 0);
   expect(tail.endsWith('400,426')).toBe(true);
});
it('marks a reference that lands outside the window and leaves it null inside', async () => {
   const store = await readyStore('all', FIRST_FILES.main);
   const chapter = store.chapters().find(ch => ch.id === 'jeremiah-52')!;
   const options = { prophecyLane: false, hideLow: false, edgeX: 1111 };
   expect(chapterCurves(chapter, mainScale(store, [-590, -560], widths), options)[0]).toMatchObject({ outside: 'left' });
   expect(chapterCurves(chapter, mainScale(store, [-620, -560], widths), options)[0]).toMatchObject({ outside: null });
});
it('puts a book name above every mark in its columns, also another book’s marks stacked on the same years', async () => {
   const store = await readyStore('all', FIRST_FILES.main);
   const base = store.chapters()[0];
   const { marks } = chapterMarks([...book(base, 24, 4, year(-607)), ...book(base, 25, 5, year(-607))], mainScale(store, [-660, -560], widths), true);
   // Numbered: one block per book, side by side, each under its own name; no name covers a square.
   expect(marks.every(m => m.cell >= 13)).toBe(true);
   const extent = (b: number) => { const ms = marks.filter(m => m.chapter.book === b); return [Math.min(...ms.map(m => m.x - m.cell / 2)), Math.max(...ms.map(m => m.x + m.cell / 2))]; };
   const [a, b] = [extent(24), extent(25)].sort((p, q) => p[0] - q[0]);
   expect(b[0] - a[1]).toBeGreaterThanOrEqual(6);
   const labels = bookLabels(marks, true, 236, store, 'en');
   expect(labels.map(l => l.book).sort()).toEqual([24, 25]);
   for (const label of labels) {
      const half = textWidth(label.label) / 2;
      for (const m of marks) if (m.x + m.cell / 2 > label.x - half && m.x - m.cell / 2 < label.x + half) {
         expect(label.y).toBeLessThanOrEqual(236 - 8 - (m.row + 1) * m.cell);
      }
   }
});
it('tries a short book name when its full name crowds a neighbouring cluster', async () => {
   const store = await readyStore('all', FIRST_FILES.main);
   const chapter = store.chapters()[0];
   const marks = [
      { chapter: { ...chapter, book: 24 }, x: 300, row: 0, cell: 8 },
      { chapter: { ...chapter, book: 24 }, x: 301, row: 0, cell: 8 },
      { chapter: { ...chapter, book: 27 }, x: 344, row: 0, cell: 8 },
   ];
   const [first, second] = bookLabels(marks, true, 236, store, 'en');
   expect(first.label).toBe('Jeremiah');
   expect(second.label).toBe('Dan');
   expect(second.y).toBe(first.y);
   expect(second.x - first.x - (textWidth(first.label) + textWidth(second.label)) / 2).toBeGreaterThanOrEqual(8);
});
it('counts the chapters written and the landings on each year of the two axes', async () => {
   const store = await readyStore('all', FIRST_FILES.main);
   const counts = axisCounts(store.chapters(), store.prophecies().flatMap(p => p.fulfilments));
   expect(counts.writing.get(-624)).toBe(1);
   // Jeremiah 25 and 52 refer to 607 B.C.E., and two fulfilments land there.
   expect(counts.referred.get(-606)).toBe(4);
   expect(counts.referred.get(70)).toBe(1);
   // Only what the view draws: the chapters of the chosen book, without the low references when they are hidden, and
   // without the references the Prophecies lane draws as fulfilments.
   const jeremiah = store.chapters().filter(c => c.book === 24);
   expect(axisCounts(jeremiah, []).writing.get(-1512)).toBeUndefined();
   const low = store.chapters().flatMap(c => (c.refersTo ?? []).filter(r => r.confidence === 'low' || r.confidence === 'unverified'));
   const prophetic = store.chapters().flatMap(c => (c.refersTo ?? []).filter(r => r.prophecy && r.target !== 'future'));
   const total = (map: Map<number, number>) => [...map.values()].reduce((a, b) => a + b, 0);
   const all = total(axisCounts(store.chapters(), []).referred);
   if (low.length) expect(total(axisCounts(store.chapters(), [], { hideLow: true }).referred)).toBeLessThan(all);
   if (prophetic.length) expect(total(axisCounts(store.chapters(), [], { prophecyLane: true }).referred)).toBeLessThan(all);
   expect(low.length + prophetic.length).toBeGreaterThan(0);
});

it('fits short windows and blends from the 800px geometry to the natural height', () => {
   const lanes = new Set(['writing', 'events', 'people', 'world', 'prophecies'] as const);
   const compact = laneOffsets(lanes, 5, { room: 600, height: 720 });
   expect(compact).toMatchObject({ compact: true, field: 80, rows: 3, offsets: { writingAxis: 156, referredAxis: 269, height: 665 } });
   const tall = laneOffsets(lanes, 5);
   const fit = (height: number) => laneOffsets(lanes, 5, { room: 745, height });
   const short = fit(800), halfway = fit(850);
   expect(short.offsets.height).toBe(745);
   expect(halfway.field).toBeCloseTo((short.field + tall.field) / 2);
   for (const axis of ['writingAxis', 'referredAxis'] as const) {
      expect(halfway.offsets[axis]).toBeCloseTo((short.offsets[axis] + tall.offsets[axis]) / 2);
   }
   expect(fit(900)).toEqual(tall);
   expect(laneOffsets(lanes, 5, { room: 400, height: 950 })).toEqual(tall);
   const seen = new Set<number>();
   let previous = short.offsets.height;
   for (let height = 800; height <= 900; height++) {
      const current = fit(height);
      expect(current.offsets.height - previous).toBeGreaterThanOrEqual(0);
      expect(current.offsets.height - previous).toBeLessThanOrEqual(3);
      seen.add(current.rows);
      previous = current.offsets.height;
   }
   expect([...seen]).toEqual([3, 4, 5, 6]);
   const cell = chapterCell(Array(130).fill(400), false, 24, undefined, undefined, compact.field);
   expect(Math.max(...cell.rows.map(r => r.row))).toBe(15);
   expect(cell.cell).toBe(5);
});

it('keeps full writing and landing plate stacks clear even when all plates share the same x', async () => {
   const lanes = new Set(['writing', 'events', 'people', 'world', 'prophecies'] as const);
   const scale = mainScale(await readyStore('all', FIRST_FILES.main), null, widths);
   const items = Array.from({ length: 5 }, (_, i) => ({ key: String(i), chapter: String(i), x: 400, text: 'Place ' + i, color: 'red', weight: 700 }));
   for (const room of [0, 665, 745, 795, 796, 810, 958, 959, undefined]) {
      const { plateRows, offsets: { writingAxis, referredAxis } } = laneOffsets(lanes, 5, room === undefined ? undefined : { room, height: 800 });
      expect(plateRows).toBe(room !== undefined && room < 796 ? 3 : SELECTED_ROWS);
      const { plates, marks } = layoutAxis({ ticks: [], items, scale, locale: 'en', plateRows, words: { until: String, from: String } });
      expect(plates.map(p => p.row)).toEqual(Array.from({ length: plateRows }, (_, i) => i));
      expect(marks).toHaveLength(items.length);
      const deepestWritingBottom = Math.max(...plates.map(p => axisPlateY(0, writingAxis, p.row) - 12 + PLATE_HEIGHT));
      const highestLandingTop = Math.min(...plates.map(p => axisPlateY(1, referredAxis, p.row) - 12));
      expect(highestLandingTop - deepestWritingBottom).toBeGreaterThanOrEqual(PLATE_GAP);
   }
});

describe('rows of events', () => {
   const setup = async (window: [ number, number ] | null) => {
      const store = await readyStore('all', FIRST_FILES.main);
      const scale = mainScale(store, window, widths), base = store.events().find(e => e.id === 'fall-of-jerusalem')!;
      const event = (id: string, when: When, patch: Partial<TimelineEvent> = {}) => ({ ...base, id, when, title: { en: id }, ...patch });
      return { scale, event };
   };

   it('places an event with an open date at its known year only, never in every later window', async () => {
      const after: When = { lo: -1466, hi: null, q: 'after', p: 'year' }, open: When = { from: year(-442), to: null };
      const own = await setup([ -1500, -1400 ]), later = await setup([ -700, -500 ]), end = await setup([ -500, -400 ]);
      expect(eventRows([ own.event('joshua', after) ], own.scale, 'en', 3)).toMatchObject([ { x1: own.scale.x(-1466), x2: own.scale.x(-1466) } ]);
      expect(eventRows([ later.event('joshua', after) ], later.scale, 'en', 3)).toEqual([]);
      // Its bar does not run on to today either.
      const [ nehemiah ] = eventRows([ end.event('nehemiah', open) ], end.scale, 'en', 3);
      expect(nehemiah.x2).toBe(nehemiah.x1);
   });

   it('gives the room to what the Bible tells before the rest of the world', async () => {
      const { scale, event } = await setup([ -700, -500 ]);
      const world = (id: string, refs: TimelineEvent['refs']) => event(id, year(-600), { scope: 'world', refs });
      const rows = eventRows([ world('elsewhere', []), world('told', [ [ 24025001, 24025001 ] ]) ], scale, 'en', 1);
      expect(rows.map(r => r.id)).toEqual([ 'told' ]);
   });

   it('leaves out a name the edge of the drawing would cut, and keeps its mark', async () => {
      const { scale, event } = await setup(null);
      const rows = eventRows([ event('a name far too long for the room that is left here', year(2040)), event('short', year(-600)) ], scale, 'en', 3);
      expect(Object.fromEntries(rows.map(r => [ r.id, r.label ]))).toEqual({ 'a name far too long for the room that is left here': false, short: true });
      for (const row of rows) expect(row.right).toBeLessThanOrEqual(scale.end + 12);
   });
});

describe('the years after the Bible’s time, opened', () => {
   const written = (id: string, when: When, textKind: TimelineEvent['textKind'], rest: Partial<TimelineEvent> = {}) =>
      ({ id, title: { en: id }, short: null, when, textKind, kind: 'event', scope: 'world', importance: 'major', refs: [], color: 'c1', ...rest }) as TimelineEvent;
   const lanes = new Set(mainLanes), scaleOf = async (window: [ number, number ]) => mainScale(await readyStore('all', FIRST_FILES.main), window, widths);
   it('gives them the whole axis, without a break and without the zones beside it', async () => {
      const scale = await scaleOf([ 100, LAST_YEAR ]);
      expect([ scale.x(100), scale.x(LAST_YEAR), scale.zoneOpen('future') ]).toEqual([ 24, 1116, false ]);
      expect(scale.x(1075)).toBeCloseTo(570, 0);
      // One that begins before them is as continuous.
      const both = await scaleOf([ -900, 1100 ]);
      expect(both.x(100)).toBeCloseTo(570, 0);
   });
   it('has them to itself but for a sliver of the time before', () => {
      expect([ [ 100, 2050 ], [ 80, 300 ], [ 60, 300 ], [ -900, 104 ], [ -900, 1100 ], null ].map(w => isLater(w as [ number, number ] | null)))
         .toEqual([ true, true, false, false, false, false ]);
   });
   it('keeps what was found with what happened, and both under one switch', () => {
      const lane = (textKind: TimelineEvent['textKind'], on = lanes, scope: 'bible' | 'world' = 'world') => drawnLane(written('x', year(330), textKind, { scope }), on);
      expect([ lane('manuscript'), lane('writer'), lane('find'), lane(undefined), lane(undefined, lanes, 'bible') ]).toEqual([ 'texts', 'texts', 'events', 'world', 'events' ]);
      const off = new Set(mainLanes.filter(l => l !== 'texts' && l !== 'world'));
      expect([ lane('manuscript', off), lane('find', off), lane(undefined, off), lane(undefined, off, 'bible') ]).toEqual([ null, null, null, 'events' ]);
   });
   it('writes a name where it can be read: on a longer bar, else after the mark, before it at the end of the drawing', async () => {
      const scale = await scaleOf([ 100, LAST_YEAR ]);
      const [ long ] = eventItem(written('Long', span(200, 900), 'version'), scale, 'en'), [ short ] = eventItem(written('Short', year(330), 'manuscript'), scale, 'en'),
         [ last ] = eventItem(written('At the end', year(2040), 'edition'), scale, 'en');
      expect(long.nameX).toBeGreaterThan(long.x1);
      expect(long.barFrom!).toBeLessThan(long.x2);
      expect(short).toMatchObject({ nameX: short.x2 + 8 });
      expect(short.before ?? short.barFrom).toBeUndefined();
      expect(last).toMatchObject({ before: true, nameX: last.x1 - 8 });
      expect(last.right).toBeLessThanOrEqual(scale.end + 12);
      // With the break closed nothing changes: the name is after the bar.
      const [ closed ] = eventItem(written('Long', span(-900, -200), 'version'), await scaleOf([ -1000, -100 ]), 'en');
      expect(closed).toMatchObject({ nameX: closed.x2 + 8 });
      expect(closed.barFrom).toBeUndefined();
   });
   it('stands a text on the lowest row that is free of chapters, the ones everyone knows first', async () => {
      const scale = await scaleOf([ 100, LAST_YEAR ]), texts = [ 'a', 'b', 'c' ].map(id => written(id, year(1000), 'manuscript', { importance: 'normal' }));
      const rows = (count: number, taken = createLabelBoxes(), of = texts) => textRows(of, scale, 'en', { writingAxis: 200, rows: count, taken, named: true })
         .map(r => [ r.event.id, r.row ]);
      expect(rows(3)).toEqual([ [ 'a', 0 ], [ 'b', 1 ], [ 'c', 2 ] ]);
      expect(rows(3, createLabelBoxes(), [ ...texts.slice(0, 2), { ...texts[2], importance: 'major' } ])).toEqual([ [ 'c', 0 ], [ 'a', 1 ], [ 'b', 2 ] ]);
      const squares = createLabelBoxes();
      squares.fits(scale.x(1000)! - 10, 170, 20, 30);
      expect(rows(4, squares)).toEqual([ [ 'a', 2 ], [ 'b', 3 ] ]);
   });
   it('draws only the beginning of a bar that meets the chapters, then the name before the mark, then the mark alone', async () => {
      const scale = await scaleOf([ 100, LAST_YEAR ]), x = scale.x(1000)!, scroll = written('Scroll', span(1000, 1200), 'manuscript');
      const alone = (named: boolean, ...squares: Array<[from: number, to: number]>) => {
         const taken = createLabelBoxes();
         for (const [from, to] of squares) taken.fits(x + from, 150, to - from, 50);
         return textRows([ scroll ], scale, 'en', { writingAxis: 200, rows: 1, taken, named })[0];
      };
      expect(alone(false)).toMatchObject({ x1: x, label: true });
      expect(alone(false).x2).toBeGreaterThan(x + 60);
      expect(alone(false, [ 70, 90 ])).toMatchObject({ x1: x, x2: x, nameX: x + 8, label: true });
      expect(alone(false, [ 20, 90 ])).toMatchObject({ x1: x, x2: x, nameX: x - 8, before: true, label: true });
      expect(alone(false, [ -90, -20 ], [ 20, 90 ])).toMatchObject({ x1: x, x2: x, left: x - 5, right: x + 5, label: false });
      // Among all the chapters of the Bible a mark alone would pass for one of them.
      expect(alone(true, [ -90, -20 ], [ 20, 90 ])).toBeUndefined();
      expect(alone(false, [ -90, 90 ])).toBeUndefined();
   });
   it('makes the lanes as tall as what they hold, a few rows at a time', async () => {
      const scale = await scaleOf([ 100, LAST_YEAR ]);
      const need = (texts: number, finds: number, on = lanes) => laterRows([ ...Array.from({ length: texts }, (_, i) => written('t' + i, year(1000), 'manuscript')),
         ...Array.from({ length: finds }, (_, i) => written('f' + i, year(1900), 'find')) ], on, scale, 'en');
      expect([ need(0, 0), need(1, 1), need(5, 4), need(40, 40) ]).toEqual([ { texts: 0, finds: 0 }, { texts: 4, finds: 3 }, { texts: 8, finds: 6 }, { texts: 12, finds: 9 } ]);
      const few = laterOffsets(lanes, need(1, 1)).offsets, many = laterOffsets(lanes, need(5, 4)).offsets, none = laterOffsets(lanes, need(1, 0)).offsets;
      expect(few.writingAxis).toBeLessThan(many.writingAxis);
      expect(few).toMatchObject({ people: null, fulfilments: null });
      // Without finds they have no lane, and the history of the world begins there.
      expect(none).toMatchObject({ events: null, world: few.events });
      expect(few.world!).toBeGreaterThan(few.events!);
      const alone = new Set(mainLanes.filter(l => l === 'world'));
      expect(laterOffsets(alone, need(5, 4, alone)).offsets).toMatchObject({ writingAxis: 30, events: null });
   });
   it('writes the years of a picked text on its axis: one year as a year, a window in its own words', async () => {
      const scale = await scaleOf([ 100, LAST_YEAR ]);
      expect(eventYears(written('a', year(405), 'version'), scale, 'en')).toMatchObject([ { year: 405, chapter: 'a' } ]);
      expect(eventYears(written('b', { lo: 301, hi: 400, q: 'between', p: 'year' } as When, 'manuscript'), scale, 'en')[0].text).toMatch(/301.*400/);
      expect(eventYears(written('c', year(-300), 'version'), scale, 'en')).toEqual([]);
   });
   it('puts a lit text on the line of the lane’s name past that name, whatever row the line is', () => {
      const lit = (left: number): LaneItem => ({ id: 'lit', lane: 'texts', name: 'lit', x1: left + 5, x2: left + 5, left, right: left + 60, nameX: left + 13, row: 0, label: true });
      const full = (left: number): LaneItem[] => [ { ...lit(left), id: 'other' } ];
      const row = (left: number) => addLit(full(left), [ lit(left) ], 1, 6.4, 90).find(r => r.id === 'lit')!.row;
      expect([ row(200), row(40) ]).toEqual([ 6.4, 0 ]);
   });
});
