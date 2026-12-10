import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readyStore } from '../../../timeline/__fixtures__/testing';
import { clearTimelineCache } from '../../../timeline/data/loader';
import { FIRST_FILES } from '../../../timeline/views';
import { span, year } from '../../../timeline/__fixtures__/all/core';
import type { Chapter } from '../../../timeline/contract';
import { textWidth } from '../../../timeline/scale/packing';
import { axisCounts, axisSelection, axisTickLabels, mergeAxisYears, bandNames, blankedTicks, bookLabels, chapterCell, chapterCurves, chapterMarks, flagExtent, laneOffsets, mainScale, namesUnderFlag, packPeople,
   selectedAxisYears, splitCurve, stackAxisYears, type AxisYear } from './mainLayout';
import { formatTarget, parseTarget, whoSpeaks } from './whoSpeaks';

beforeEach(clearTimelineCache);
afterEach(() => vi.restoreAllMocks());
const widths = { gap: 52, modern: 160, future: 140 };
it('stacks only enabled lanes at the prototype offsets', () => {
   expect(laneOffsets(new Set([ 'writing', 'events', 'people', 'world', 'prophecies' ]), 2)).toEqual({
      writingAxis: 236, referredAxis: 430, names: 447, events: 484, people: 596, world: 762, fulfilments: 834, height: 902 });
   expect(laneOffsets(new Set([ 'people' ]), 0)).toMatchObject({ writingAxis: 30, referredAxis: 64, events: null, people: 118 });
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
   const rows = packPeople(store.people(), mainScale(store, null, widths), { hot: new Set(), maxRows: 6 });
   expect(rows.find(r => r.person.id === 'abraham')!.row).toBeLessThan(rows.find(r => r.person.id === 'isaac')!.row);
   expect(rows.find(r => r.person.id === 'jeremiah')).toMatchObject({ bornKnown: false, diedKnown: true });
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

describe('selected years on the axes', () => {
   const item = (x1: number, x2 = x1, text = '607 B.C.E.'): AxisYear =>
      ({ key: text + x1, x1, x2, text, ends: null, weight: 700, color: 'var(--select)' });
   it('prints the focus chapter’s writing year and every landing, also those of the Prophecies lane', async () => {
      const store = await readyStore('all', FIRST_FILES.main);
      const chapter = store.chapters().find(c => c.id === 'jeremiah-25')!;
      const scale = mainScale(store, null, widths);
      const fulfilments = (id: string) => store.prophecies().find(p => p.id === id)?.fulfilments ?? [];
      const years = selectedAxisYears({ lit: [{ chapter, mark: { x: 500 }, color: 'var(--select)', focus: true }], scale,
         locale: 'en', hideLow: false, fulfilments, futureLabel: 'future' });
      expect(years.writing).toEqual([expect.objectContaining({ x1: 500, text: '625 B.C.E.', weight: 700 })]);
      expect(years.referred.map(y => y.text)).toEqual(['607 B.C.E.', '607 B.C.E.', '539 B.C.E.']);
      // The same year at the same place prints once.
      expect(stackAxisYears(years.referred).map(y => y.text)).toEqual(['607 B.C.E.', '539 B.C.E.']);
      // A pinned chapter: its references, not its prophecies; weight 600.
      const pinned = selectedAxisYears({ lit: [{ chapter, mark: { x: 500 }, color: 'var(--both)', focus: false }], scale,
         locale: 'en', hideLow: false, fulfilments, futureLabel: 'future' });
      expect(pinned.referred.map(y => [y.text, y.weight])).toEqual([['607 B.C.E.', 600]]);
      // Outside the window: no year on the axis.
      const outside = selectedAxisYears({ lit: [{ chapter, mark: null, color: 'var(--select)', focus: true }],
         scale: mainScale(store, [-700, -650], widths), locale: 'en', hideLow: false, fulfilments, futureLabel: 'future' });
      expect(outside).toEqual({ writing: [], referred: [] });
   });
   it('prints a future landing at its slot and a wide span at its two ends', async () => {
      const store = await readyStore('all', FIRST_FILES.main);
      const daniel = store.chapters().find(c => c.id === 'matthew-24')!;
      const years = selectedAxisYears({ lit: [{ chapter: daniel, mark: { x: 900 }, color: 'var(--select)', focus: true }],
         scale: mainScale(store, null, widths), locale: 'it', hideLow: false, fulfilments: () => [], futureLabel: 'futuro' });
      expect(years.referred.map(y => y.text)).toEqual(['2 a.E.V.–70 E.V.', 'futuro']);
      const wide = selectedAxisYears({ lit: [{ chapter: daniel, mark: { x: 900 }, color: 'var(--select)', focus: true }],
         scale: mainScale(store, [-20, 80], widths), locale: 'en', hideLow: false, fulfilments: () => [], futureLabel: 'future' });
      expect(wide.referred[0].ends).toEqual(['2 B.C.E.', '70 C.E.']);
   });
   it('stacks colliding years in up to four rows and blanks the ordinary tick labels they cover', () => {
      const placed = stackAxisYears([item(100), item(110, 110, '600 B.C.E.'), item(300, 300, '500 B.C.E.'),
         ...[1, 2, 3].map(i => item(105 + i, 105 + i, `60${i} B.C.E.`))]);
      expect(placed.map(p => p.row)).toEqual([0, 1, 0, 2, 3]);
      const ticks = [{ x: 104, year: -599, label: '600 B.C.E.', zone: 'main' as const },
         { x: 200, year: -549, label: '550 B.C.E.', zone: 'main' as const }, { x: 120, year: -589, label: '', zone: 'main' as const }];
      expect([...blankedTicks(ticks, placed)]).toEqual([-599]);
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
it('counts the chapters written and the landings on each year of the two axes', async () => {
   const store = await readyStore('all', FIRST_FILES.main);
   const counts = axisCounts(store.chapters(), store.prophecies().flatMap(p => p.fulfilments));
   expect(counts.writing.get(-624)).toBe(1);
   // Jeremiah 25 and 52 refer to 607 B.C.E., and two fulfilments land there.
   expect(counts.referred.get(-606)).toBe(4);
   expect(counts.referred.get(70)).toBe(1);
});
it('hands the B.C.E. era to the next label when a selected year covers the one that carried it', () => {
   const tick = (x: number, year: number, label: string) => ({ x, year, label, zone: 'main' as const, anchor: 'middle' as const });
   const ticks = [tick(100, -649, '650 B.C.E.'), tick(200, -599, '600'), tick(300, -549, '550')];
   const placed = stackAxisYears([{ key: 'w', x1: 104, x2: 104, text: '651 B.C.E.', ends: null, weight: 700, color: 'var(--select)' }]);
   expect(axisTickLabels(ticks, placed, 'en').map(t => t.label)).toEqual(['', '600 B.C.E.', '550']);
   expect(axisTickLabels(ticks, [], 'en').map(t => t.label)).toEqual(['650 B.C.E.', '600', '550']);
});
it('turns single selected years into selected ticks, focus first, and prints only what the ticks do not', () => {
   const item = (key: string, x: number, text: string, year: number | undefined, color = 'var(--select)', weight = 700) =>
      ({ key, x1: x, x2: x, text, ends: null, weight, color, ...(year === undefined ? {} : { year }) });
   const items = [item('a', 100, '601 B.C.E.', -600), item('b', 300, 'future', undefined), item('c', 100, '601 B.C.E.', -600, 'pin', 600)];
   const picked = axisSelection(items);
   expect(picked.years).toEqual([-600]);
   expect(picked.style.get(-600)).toEqual({ color: 'var(--select)', weight: 700 });
   const ticks = [
      { x: 100, year: -600, label: '601', zone: 'main' as const, kind: 'selected' as const, anchor: 'middle' as const },
      { x: 300, year: -549, label: '550 B.C.E.', zone: 'main' as const, kind: 'round' as const, anchor: 'middle' as const },
   ];
   const merged = mergeAxisYears(ticks, stackAxisYears(items), 'en');
   expect(merged.text.map(p => p.key)).toEqual(['b']);
   // The round label under the future text gives way; the selected one never does.
   expect(merged.labels.map(t => t.label)).toEqual(['601', '']);
   // A selected year merged into a range label on the last row ("601–600") keeps its mark and is not printed again.
   const ranged = mergeAxisYears([{ ...ticks[0], label: '601–600', row: 3 }, { x: 102, year: -599, label: '', zone: 'main', kind: 'selected', row: 3 }],
      stackAxisYears([item('a', 100, '601 B.C.E.', -600), item('d', 102, '600 B.C.E.', -599)]), 'en');
   expect(ranged.text).toEqual([]);
});
