import { BOOK_ALIASES } from '../../../data/bookAliases';
import type { Chapter, Fulfilment, Person, RefersToMode, RefersTo, When } from '../../../timeline/contract';
import type { TimelineStore } from '../../../timeline/data/store';
import { edgeKnown, formatDated, formatYear, isSpan, whenBounds, whenMid } from '../../../timeline/format/dates';
import { beeswarm, createLabelBoxes, createRowPacker, textWidth } from '../../../timeline/scale/packing';
import { labelBox, roundYears, SELECTED_ROWS, tickLabel, type NotableYear, type TickAnchor } from '../../../timeline/scale/ticks';
import { createTimeScale, MAIN_BOUNDS, type Tick, type TimeScale, type ZoneWidths } from '../../../timeline/scale/timeScale';
import { txt } from '../../../timeline/format/text';
import { translate, type Locale } from '../../../i18n';

export const mainLanes = [ 'writing', 'events', 'people', 'world', 'prophecies' ] as const;
export type MainLane = typeof mainLanes[number];
export type MainWindow = [number, number] | null;
export const defaultWidths = { gap: 52, modern: 160, future: 140 };
export const pinColors = ['var(--accent)', 'var(--both)', 'var(--canon-revelation)', 'var(--gilt)'];
export interface LaneOffsets {
   writingAxis: number; referredAxis: number; names: number; events: number | null;
   people: number | null; world: number | null; fulfilments: number | null; height: number;
}
/** World history is 84px: its third row of events stays clear of the Fulfilments lane name below (design n-8). */
export function laneOffsets(lanes: ReadonlySet<MainLane>, detailFulfilments: number): LaneOffsets {
   const top = lanes.has('writing') || lanes.has('prophecies');
   const referredAxis = top ? 430 : 64;
   let y = referredAxis + 54;
   function lane(id: MainLane, height: number) {
      if (!lanes.has(id)) return null;
      const start = y;
      y += height;
      return start;
   }
   return { writingAxis: top ? 236 : 30, referredAxis, names: referredAxis + 17, events: lane('events', 112),
      people: lane('people', 166), world: lane('world', 84), fulfilments: lane('prophecies', 26 + Math.max(1, detailFulfilments) * 15),
      height: Math.max(Math.round(y + 12), 480) };
}
/**
 * Rows the Prophecies lane keeps for the focus chapter's fulfilments: the most any chapter needs, so the chart's height
 * never depends on the chapter under the pointer (design I-1).
 */
export function reservedDetailRows(chapters: readonly Chapter[], fulfilments: (id: string) => number): number {
   return chapters.reduce((most, c) => Math.max(most, (c.prophecies ?? []).reduce((n, id) => n + fulfilments(id), 0)), 0);
}
export function mainScale(store: TimelineStore, window: MainWindow, widths: ZoneWidths): TimeScale {
   const eras = store.eras().flatMap(era => {
      const { lo, hi } = whenBounds(era.when);
      return lo === null || hi === null ? [] : [{ lo, hi }];
   });
   return createTimeScale({ axis: store.core().axis, window, widths, x0: 24, width: 1092, eras });
}
/** Chapter square sizes when zoomed (prototype), largest first; numbers from 13px. */
export const CELL_LADDER = [24, 20, 16, 13, 10, 8, 6.5];
export const BASE_CELL = 5;
/** Space between the squares of two groups, and between the book blocks of one numbered group. */
export const GROUP_GAP = 4, BLOCK_GAP = 6;
/** How far a square may sit from its year: 5 cells (design m-6), at most 72px for the large cells (3 cells of 24px). */
function maxShift(cell: number): number { return Math.min(5 * cell, Math.max(3 * cell, 72)); }
type Placed = Array<{ x: number; row: number }>;
/**
 * One beeswarm at `cell`; a numbered cell with several books stacks one block per book side by side (`BLOCK_GAP` apart,
 * ordered by their years, then centred on the group), so a number always sits under its own book's name (design I-6).
 */
function swarm(xs: readonly number[], books: readonly number[], cell: number, maxRows: number): Placed {
   const kinds = [...new Set(books)];
   if (cell < 13 || kinds.length < 2) return beeswarm(xs, cell, maxRows);
   const blocks = kinds.map(book => {
      const indices = xs.map((_, i) => i).filter(i => books[i] === book);
      return { indices, mean: indices.reduce((sum, i) => sum + xs[i], 0) / indices.length };
   }).sort((a, b) => a.mean - b.mean);
   const out: Placed = new Array(xs.length);
   let right = -Infinity;
   for (const { indices } of blocks) {
      const rows = beeswarm(indices.map(i => xs[i]), cell, maxRows);
      const left = Math.min(...rows.map(r => r.x)) - cell / 2;
      const shift = Math.max(0, right + BLOCK_GAP - left);
      rows.forEach((r, j) => { out[indices[j]] = { x: r.x + shift, row: r.row }; });
      right = Math.max(...rows.map(r => r.x)) + shift + cell / 2;
   }
   const centre = (xs.reduce((sum, x) => sum + x, 0) - out.reduce((sum, r) => sum + r.x, 0)) / xs.length;
   return out.map(r => ({ x: r.x + centre, row: r.row }));
}
/**
 * The largest cell whose layout fits 132px of height, keeps every mark within `maxShift` of its year and inside `room`
 * (`[left, right]` edges the squares may not cross). Not zoomed, or when nothing fits: the 5px overview cell, whose
 * layout ignores `room` (the caller merges it with its neighbour when it crosses one).
 */
export function chapterCell(xs: readonly number[], zoomed: boolean, minX: number, room: readonly [number, number] = [-Infinity, Infinity],
   books: readonly number[] = xs.map(() => 0)) {
   if (zoomed) for (const cell of CELL_LADDER) {
      const rows = swarm(xs, books, cell, Math.floor(132 / cell));
      if (rows.every(({ x }, i) => Math.abs(x - xs[i]) <= maxShift(cell) && x >= minX + cell / 2 - 1
         && x - cell / 2 >= room[0] && x + cell / 2 <= room[1])) {
         return { cell, numbered: cell >= 13, rows };
      }
   }
   return { cell: BASE_CELL, numbered: false, rows: beeswarm(xs, BASE_CELL, 24) };
}
/**
 * Groups of mark indices that share one layout: the marks of one book within 36px form a cluster, and clusters whose
 * spans overlap (or come within 4px) share a group. `chapterMarks` lays the groups out left to right.
 */
export function markGroups(marks: ReadonlyArray<{ book: number; x: number }>): number[][] {
   const byBook = new Map<number, number[]>();
   marks.forEach((m, i) => { const list = byBook.get(m.book); if (list) list.push(i); else byBook.set(m.book, [i]); });
   const clusters: Array<{ lo: number; hi: number; items: number[] }> = [];
   for (const indices of byBook.values()) {
      indices.sort((a, b) => marks[a].x - marks[b].x);
      let current: typeof clusters[number] | null = null;
      for (const i of indices) {
         if (current && marks[i].x - current.hi <= 36) { current.hi = marks[i].x; current.items.push(i); }
         else clusters.push(current = { lo: marks[i].x, hi: marks[i].x, items: [i] });
      }
   }
   clusters.sort((a, b) => a.lo - b.lo);
   const groups: typeof clusters = [];
   for (const c of clusters) {
      const last = groups.at(-1);
      if (last && c.lo - last.hi < 4) { last.hi = Math.max(last.hi, c.hi); last.items.push(...c.items); }
      else groups.push({ ...c, items: [...c.items] });
   }
   return groups.map(g => g.items);
}
/** A chapter is drawn (and its curves start) only when the middle of its writing is inside the window (M-6, I-3). */
export function markVisible(chapter: Pick<Chapter, 'written'>, scale: TimeScale): boolean {
   const mid = whenMid(chapter.written);
   return mid !== null && scale.visible(mid, mid) && scale.x(mid) !== null;
}
export function visible(when: When | null, scale: TimeScale): boolean {
   const { lo, hi } = whenBounds(when);
   return scale.visible(lo, hi);
}
// Zoom extrapolates the main zone. A clipped ancient date must never land in a modern or future lane.
export function clippedX(year: number, scale: TimeScale): number | null {
   const x = scale.x(year);
   return x !== null && year <= MAIN_BOUNDS[1] ? Math.max(scale.mainStart, Math.min(scale.mainEnd, x)) : x;
}
export interface Curve {
   chapter: string; x1: number; x2: number; mode: RefersToMode | null; forward: boolean | null;
   width: number; dash: string; lowConfidence: boolean; hiddenZone: boolean; item: RefersTo;
   /** The landing is a biblical-era year outside the window: the curve stops at that edge (M-7). */
   outside: 'left' | 'right' | null;
}
/**
 * The reference curves of a chapter. Only a chapter with a mark (`markVisible`) has curves (I-3), except a lit one (the
 * focus or a pin, `lit`): its curves start at the window's edge while its writing or a landing is in view.
 */
export function chapterCurves(chapter: Chapter, scale: TimeScale, options: { prophecyLane: boolean; hideLow: boolean; edgeX: number; lit?: boolean }): Curve[] {
   const written = whenMid(chapter.written);
   if (written === null || (!options.lit && !markVisible(chapter, scale))) return [];
   const x1 = clippedX(written, scale);
   if (x1 === null) return [];
   return (chapter.refersTo ?? []).flatMap(item => {
      const lowConfidence = item.confidence === 'low' || item.confidence === 'unverified';
      if ((options.prophecyLane && item.prophecy) || (options.hideLow && lowConfidence)) return [];
      const future = item.target === 'future';
      const landing = whenMid(item.at);
      if (!future && landing === null) return [];
      if (!visible(chapter.written, scale) && !(future ? scale.zoneOpen('future') : visible(item.at, scale))) return [];
      const x2 = future ? (scale.zoneOpen('future') ? scale.future(null) : null) : clippedX(landing!, scale);
      const raw = future ? null : scale.x(landing!);
      const outside = future || landing! > MAIN_BOUNDS[1] || raw === null || visible(item.at, scale) ? null
         : raw < scale.mainStart ? 'left' : 'right';
      return [{ chapter: chapter.id, x1, x2: x2 ?? options.edgeX, mode: item.mode, forward: item.forward,
         width: item.mode === 'narrates' ? 1.7 : item.mode === 'recalls' ? 0.9 : 1.2, dash: item.forward ? '5 3' : '',
         lowConfidence, hiddenZone: x2 === null, item, outside } satisfies Curve];
   });
}
export interface PeopleRow { person: Person; row: number; x1: number; x2: number; bornKnown: boolean; diedKnown: boolean }
export function lifeExtent(person: Person) {
   const years = [person.born, ...person.periods.map(p => p.when), person.died].flatMap(when => {
      const { lo, hi } = whenBounds(when);
      return [lo, hi].filter((v): v is number => v !== null);
   });
   return years.length ? { lo: Math.min(...years), hi: Math.max(...years) } : null;
}
export function packPeople(people: readonly Person[], scale: TimeScale, options: { hot: ReadonlySet<string>; maxRows: number; locale?: Locale }): PeopleRow[] {
   const candidates = people.flatMap(person => {
      const life = lifeExtent(person);
      if (person.scope === 'world' || !life || !scale.visible(life.lo, life.hi)) return [];
      const x1 = clippedX(life.lo, scale), x2 = clippedX(life.hi, scale);
      if (x1 === null || x2 === null) return [];
      const bornKnown = edgeKnown(person.born), diedKnown = edgeKnown(person.died);
      return [{ person, x1, x2, bornKnown, diedKnown, birth: life.lo, left: x1 - (bornKnown ? 0 : 20),
         right: Math.max(x1 + textWidth(txt(person.name, options.locale ?? 'en')) + 2, Math.max(x1 + 3, x2) + (diedKnown ? 0 : 20)),
         priority: options.hot.has(person.id) ? 0 : person.importance === 'major' ? 1 : 2 }];
   });
   const first = createRowPacker(), second = createRowPacker();
   return candidates.sort((a, b) => a.priority - b.priority || a.birth - b.birth)
      .filter(p => first.place(p.left, p.right, options.maxRows, 7) >= 0)
      .sort((a, b) => a.birth - b.birth || a.priority - b.priority)
      .flatMap(p => {
         const row = second.place(p.left, p.right, Math.min(8, options.maxRows + 2), 7);
         return row < 0 ? [] : [{ person: p.person, x1: p.x1, x2: p.x2, bornKnown: p.bornKnown, diedKnown: p.diedKnown, row }];
      });
}

export interface ChapterMark { chapter: Chapter; x: number; row: number; cell: number }
/**
 * Chapter marks of the writing lane. A chapter is drawn only when the middle of its writing is inside the window (as the
 * prototype; no mark is pushed onto an edge). Zoomed, the groups (`markGroups`) are laid out left to right: each takes
 * the largest cell that keeps its squares `GROUP_GAP` clear of the squares already placed on its left and of half the
 * room to the next group; a group that only fits the 5px cell and would cross its left neighbour is merged with it and
 * laid out again, so no two squares ever overlap (C-1).
 */
export function chapterMarks(chapters: Chapter[], scale: TimeScale, zoomed: boolean): { marks: ChapterMark[]; numbered: boolean; enlarged: boolean } {
   const drawn = chapters.flatMap(chapter => {
      if (!markVisible(chapter, scale)) return [];
      return [{ chapter, x: scale.x(whenMid(chapter.written)!)!, book: chapter.book }];
   });
   const marks: ChapterMark[] = drawn.map(({ chapter, x }) => ({ chapter, x, row: 0, cell: BASE_CELL }));
   const groups = zoomed ? markGroups(drawn) : [drawn.map((_, i) => i)];
   const lo = (indices: readonly number[]) => Math.min(...indices.map(i => drawn[i].x));
   const hi = (indices: readonly number[]) => Math.max(...indices.map(i => drawn[i].x));
   const placed: Array<{ indices: number[]; right: number }> = [];
   groups.forEach((group, k) => {
      let indices = group;
      for (;;) {
         const previous = placed.at(-1);
         const left = previous ? previous.right + GROUP_GAP : -Infinity;
         const right = k + 1 < groups.length ? (hi(indices) + lo(groups[k + 1])) / 2 - GROUP_GAP / 2 : Infinity;
         const { cell, numbered, rows } = chapterCell(indices.map(i => drawn[i].x), zoomed, scale.mainStart, [left, right],
            indices.map(i => drawn[i].book));
         if (previous && Math.min(...rows.map(r => r.x)) - cell / 2 < left) {
            placed.pop();
            indices = [...previous.indices, ...indices];
            continue;
         }
         indices.forEach((index, i) => { marks[index] = { ...marks[index], ...rows[i], cell }; });
         placed.push({ indices, right: Math.max(...rows.map(r => r.x)) + cell / 2 });
         if (numbered) numberColumns(indices, cell);
         return;
      }
   });
   // Numbered columns read top to bottom in chapter order.
   function numberColumns(indices: readonly number[], cell: number) {
      const columns = new Map<string, number[]>();
      for (const index of indices) {
         const key = drawn[index].book + '/' + Math.round(marks[index].x / cell);
         if (!columns.has(key)) columns.set(key, []);
         columns.get(key)!.push(index);
      }
      for (const column of columns.values()) {
         const slots = column.map(i => ({ x: marks[i].x, row: marks[i].row })).sort((a, b) => a.x - b.x || b.row - a.row);
         column.sort((a, b) => drawn[a].chapter.chapter - drawn[b].chapter.chapter)
            .forEach((index, i) => { marks[index] = { ...marks[index], ...slots[i] }; });
      }
   }
   return { marks, numbered: marks.some(m => m.cell >= 13), enlarged: marks.some(m => m.cell > BASE_CELL) };
}
/** Centre of a chapter mark's square. */
export function markY(mark: { row: number; cell: number }, writingAxis: number): number {
   return writingAxis - 8 - (mark.row + 0.5) * mark.cell;
}

export function pixels(when: When | null, scale: TimeScale) {
   if (!visible(when, scale)) return null;
   const { lo, hi } = whenBounds(when);
   const x1 = lo === null ? scale.mainStart : clippedX(lo, scale);
   const x2 = hi === null ? scale.modernEnd : clippedX(hi, scale);
   if (x1 === null && x2 === null) return null;
   return { x1: x1 ?? scale.gapEnd, x2: x2 ?? scale.mainEnd };
}

export function eventRows(events: ReturnType<TimelineStore['events']>, scale: TimeScale, locale: Locale,
   hot: ReadonlySet<string>, selected: string | null, maxRows: number) {
   const packer = createRowPacker();
   const items = events.flatMap(event => {
      const span = pixels(event.when, scale);
      if (!span) return [];
      // An uncertain instant still has a single mark. Only a span has two ends.
      const mid = whenMid(event.when);
      const point = !isSpan(event.when) && mid !== null ? clippedX(mid, scale) : null;
      const name = txt(event.title, locale);
      return [{ event, ...(point === null ? span : { x1: point, x2: point }), name, priority: event.id === selected ? 0 : hot.has(event.id) ? 1 : event.importance === 'major' ? 2 : 3 }];
   });
   return items.sort((a, b) => a.priority - b.priority || a.x1 - b.x1).flatMap(item => {
      const end = item.x2 + textWidth(item.name) + 10;
      let row = packer.place(item.x1 - 5, end, maxRows, 4);
      const label = row >= 0;
      if (!label) row = packer.place(item.x1 - 5, item.x2 + 5, maxRows, 4);
      return row >= 0 ? [{ ...item, row, label }] : [];
   });
}

/** "Jer 25" / "Ger 25": the short book name of the locale and the chapter number. */
export function chapterShortName(chapter: Pick<Chapter, 'book' | 'chapter'>, locale: Locale): string {
   const names = BOOK_ALIASES[chapter.book - 1]?.[locale];
   return (names?.[1] ?? names?.[0] ?? String(chapter.book)) + ' ' + chapter.chapter;
}
export const CHAPTER_LABEL_FONT = 12;
export type LabelBoxes = ReturnType<typeof createLabelBoxes>;
/**
 * The short name beside every lit mark (focus first, then the pins in order): 12px at `x + r + 5`, baseline `y + 4`, on
 * a plate. On the left when the mark is within 80px of the right edge, when another lit mark is within 60px on its right
 * (design m-2), or when the right side is taken. A label that fits nowhere is left out.
 */
export function chapterLabels(lit: ReadonlyArray<{ mark: ChapterMark; focus: boolean }>, writingAxis: number,
   viewWidth: number, locale: Locale, boxes: LabelBoxes = createLabelBoxes(), all: readonly ChapterMark[] = []) {
   return lit.flatMap(({ mark, focus }) => {
      const label = chapterShortName(mark.chapter, locale), width = textWidth(label, CHAPTER_LABEL_FONT);
      const y = markY(mark, writingAxis), r = mark.cell * 0.41;
      const crowded = lit.some(o => o.mark !== mark && o.mark.x > mark.x && o.mark.x - mark.x <= 60
         && Math.abs(markY(o.mark, writingAxis) - y) < 20);
      const preferred = mark.x > viewWidth - 80 || crowded ? ['end', 'start'] as const : ['start', 'end'] as const;
      // Any other square under the label's plate (not only a lit one) sends it to the other side first (design n-3).
      const covers = (anchor: 'start' | 'end') => {
         const x0 = anchor === 'start' ? mark.x + r + 2 : mark.x - r - 8 - width, x1 = x0 + width + 6;
         return all.some(o => o !== mark && o.chapter.id !== mark.chapter.id && o.x + o.cell / 2 > x0 && o.x - o.cell / 2 < x1
            && Math.abs(markY(o, writingAxis) - y) < (o.cell + 16) / 2);
      };
      const sides = [...preferred].sort((a, b) => Number(covers(a)) - Number(covers(b)));
      for (const anchor of sides) {
         const x = anchor === 'start' ? mark.x + r + 5 : mark.x - r - 5;
         if (boxes.fits(anchor === 'start' ? x - 3 : x - width - 3, y - 8, width + 6, 16, 1)) {
            return [{ id: mark.chapter.id, label, x, y: y + 4, anchor, focus, width }];
         }
      }
      return [];
   });
}
/** Reserve every square in `boxes`, so a book name never prints over a mark (m-1). Call before placing book names. */
export function reserveMarks(marks: readonly ChapterMark[], writingAxis: number, boxes: LabelBoxes): void {
   for (const m of marks) boxes.fits(m.x - m.cell / 2, markY(m, writingAxis) - m.cell / 2, m.cell, m.cell);
}
/**
 * Book names above their clusters (a numbered cluster stacks one block per book, so each block gets its own name). A name
 * sits above every mark in its columns, then one row higher if the first place is taken, else it is left out.
 */
export function bookLabels(marks: readonly ChapterMark[], zoomed: boolean, writingAxis: number, store: TimelineStore,
   locale: Locale, placed: LabelBoxes = createLabelBoxes()) {
   const clusters: Array<{ book: number; left: number; right: number; top: number; count: number }> = [];
   for (const { chapter, x, row, cell } of [...marks].sort((a, b) => a.chapter.book - b.chapter.book || a.x - b.x)) {
      const top = writingAxis - 10 - (row + 1) * cell;
      const last = clusters.at(-1);
      if (last && last.book === chapter.book && x - last.right <= 36) {
         last.right = x; last.top = Math.min(last.top, top); last.count++;
      } else clusters.push({ book: chapter.book, left: x, right: x, top, count: 1 });
   }
   // A label sits above every mark in its columns, also those of another book stacked on the same years.
   for (const c of clusters) for (const m of marks) {
      if (m.x + m.cell / 2 > c.left - 2 && m.x - m.cell / 2 < c.right + 2) c.top = Math.min(c.top, writingAxis - 10 - (m.row + 1) * m.cell);
   }
   return clusters.sort((a, b) => b.count - a.count).flatMap(c => {
      if (!zoomed && c.count < 2) return [];
      const name = txt(store.book(c.book)?.name, locale), x = (c.left + c.right) / 2;
      for (const lift of [0, 14]) for (const label of [name, BOOK_ALIASES[c.book - 1]?.[locale][1] ?? name]) {
         const width = textWidth(label);
         // Above every square under the name's whole width, not only under its own cluster (m-1).
         const top = marks.reduce((t, m) => m.x + m.cell / 2 > x - width / 2 - 2 && m.x - m.cell / 2 < x + width / 2 + 2
            ? Math.min(t, writingAxis - 10 - (m.row + 1) * m.cell) : t, c.top);
         if (placed.fits(x - width / 2, top - 12 - lift, width, 13, 3)) return [{ book: c.book, label, x, y: top - 2 - lift }];
      }
      return [];
   });
}

// ---------- Era and zone names (M-8) ----------
export interface Band { key: string; x1: number; x2: number; name: string; fixed: boolean }
export interface BandName { key: string; x: number; label: string; fixed: boolean }
/**
 * Era names, then zone names, through one set of label boxes: a name is cut to its band ("…") and left out when its
 * band is too narrow or it would print over a name already placed.
 */
export function bandNames(bands: readonly Band[]): BandName[] {
   const boxes = createLabelBoxes();
   return bands.flatMap(band => {
      const chars = Math.floor((band.x2 - band.x1) / 6) - 1;
      if (chars < Math.min(2, band.name.length)) return [];
      const label = band.name.length <= chars ? band.name : band.name.slice(0, chars - 1) + '…';
      const width = textWidth(label), x = (band.x1 + band.x2) / 2;
      return boxes.fits(x - width / 2, 6, width, 13, 4) ? [{ key: band.key, x, label, fixed: band.fixed }] : [];
   });
}
/** The horizontal extent of the year flag's tab and caption (as `YearFlag` lays them out), or null without a flag. */
export function flagExtent(x: number | null, label: string, caption: string, pinned: boolean, viewWidth: number): [number, number] | null {
   if (x === null) return null;
   const width = textWidth(label, 12) + (pinned ? 27 : 14);
   const left = Math.max(0, Math.min(viewWidth - width, x - width / 2)), right = left + width + 5;
   const captionWidth = textWidth(caption);
   return right + captionWidth < viewWidth ? [left, right + captionWidth] : [left - 5 - captionWidth, left + width];
}
/** Names under the year flag are dropped (the flag sits on the same row). Joined keys, so a memo sees a string. */
export function namesUnderFlag(names: readonly BandName[], flag: [number, number] | null): string {
   if (!flag) return '';
   return names.filter(n => {
      const half = textWidth(n.label) / 2;
      return n.x + half + 8 > flag[0] && n.x - half - 8 < flag[1];
   }).map(n => n.key).join(',');
}

// ---------- Curves that land outside the window (M-7) ----------
/**
 * The braid curve of `linkVertical` from (x1, y1) to (x2, y2), split `tail` px (in y) before its end: the head is drawn
 * solid, the tail dashed. Near its end the curve is vertical, so `tail` in y is about `tail` along the curve.
 */
export function splitCurve(x1: number, y1: number, x2: number, y2: number, tail: number): [ string, string ] {
   const ym = (y1 + y2) / 2;
   const p = [ [ x1, y1 ], [ x1, ym ], [ x2, ym ], [ x2, y2 ] ];
   const yAt = (t: number) => (1 - t) ** 3 * y1 + 3 * (1 - t) ** 2 * t * ym + 3 * (1 - t) * t * t * ym + t ** 3 * y2;
   let lo = 0, hi = 1;
   const goal = y2 - Math.sign(y2 - y1) * tail;
   for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if ((yAt(mid) - goal) * Math.sign(y2 - y1) < 0) lo = mid; else hi = mid;
   }
   const t = (lo + hi) / 2;
   const mix = (a: number[], b: number[]) => [ a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t ];
   const a = mix(p[0], p[1]), b = mix(p[1], p[2]), c = mix(p[2], p[3]);
   const d = mix(a, b), e = mix(b, c), f = mix(d, e);
   const pt = (q: number[]) => `${+q[0].toFixed(2)},${+q[1].toFixed(2)}`;
   return [ `M${pt(p[0])}C${pt(a)},${pt(d)},${pt(f)}`, `M${pt(f)}C${pt(e)},${pt(c)},${pt(p[3])}` ];
}

// ---------- Busy years on the axes (owner rule 2026-12-09) ----------
/**
 * How many things sit on each year of the two axes: on the writing axis the chapters written that year, on the referred
 * axis the references and fulfilments landing that year (a span counts at both ends). Years are whole (astronomical).
 */
/**
 * Busy years: chapters written and landings per year, counting only what the view draws (code m-4): the chapters after the
 * book filter, their references without the low ones when `hideLow`, and without the prophecy ones when the Prophecies lane
 * draws those (its fulfilments are passed instead, already filtered to the drawn prophecies).
 */
export function axisCounts(chapters: readonly Chapter[], fulfilments: readonly Fulfilment[], options: { prophecyLane?: boolean; hideLow?: boolean } = {}):
   { writing: Map<number, number>; referred: Map<number, number> } {
   const low = (confidence: string | null | undefined) => !!options.hideLow && (confidence === 'low' || confidence === 'unverified');
   const writing = new Map<number, number>(), referred = new Map<number, number>();
   const add = (map: Map<number, number>, year: number | null) => {
      if (year !== null && Number.isFinite(year)) map.set(Math.round(year), (map.get(Math.round(year)) ?? 0) + 1);
   };
   const landing = (when: When | null) => {
      if (!when) return;
      if (isSpan(when)) { const { lo, hi } = whenBounds(when); add(referred, lo); if (hi !== lo) add(referred, hi); }
      else add(referred, whenMid(when));
   };
   for (const chapter of chapters) {
      add(writing, whenMid(chapter.written));
      for (const item of chapter.refersTo ?? []) {
         if (item.target !== 'future' && !(options.prophecyLane && item.prophecy) && !low(item.confidence)) landing(item.at);
      }
   }
   for (const f of fulfilments) if (!f.future && !low(f.confidence)) landing(f.when);
   return { writing, referred };
}

// ---------- Selected years on the two axes (M-4) ----------
export const AXIS_FONT = 11;
/** A selected label sits on a plate: 4px each side, 16px tall (design I-2), 4px between plates, rows 18px apart (n-2). */
export const PLATE_PAD = 4, PLATE_HEIGHT = 16, PLATE_GAP = 4, PLATE_ROW_PX = 18;
/**
 * What the focus or a pinned chapter puts on an axis. `year`: a single exact year, which becomes a selected tick of the
 * axis. `when`: a span landing, drawn as a bar with its own label. `x` + `text`: a label at a place (a writing window
 * under its mark, the future slot).
 */
export interface AxisItem {
   key: string; chapter: string; color: string; weight: number;
   year?: number; when?: When; x?: number; text?: string;
}
/** A label on a plate: a selected year (from the axis ticks) or a span's or a place's own text. */
export interface Plate {
   key: string; x: number; anchor: TickAnchor; text: string; row: number; color: string; weight: number;
   /** The chapter it belongs to; `year` only on a selected single year. */
   chapter?: string; year?: number;
}
export interface AxisMark { key: string; x: number; color: string }
/** `fade`: an open span, drawn only 28px from its known end, fading out on the open side (design n-1). */
export interface AxisBar { key: string; x1: number; x2: number; color: string; fade?: 'left' | 'right' }
/** How far an open span's bar runs from its known end. */
export const OPEN_BAR_PX = 28;
/**
 * A tick on a Main axis. `fill`: a year the Main view added where the axis had room; it draws no gridline. `added`: the
 * fill made the tick itself (it was no tick before), so the tick goes when its label does (review n-8).
 */
export type AxisTick = Tick & { fill?: boolean; added?: boolean };
export interface AxisLayout { plates: Plate[]; marks: AxisMark[]; bars: AxisBar[]; labels: AxisTick[] }
/** The words of an open span: "until 539 B.C.E.", "from 30 B.C.E.". */
export interface SpanWords { until(date: string): string; from(date: string): string }

/**
 * A span's dates with the era once: "618–c. 536 B.C.E." rather than "618 B.C.E.–c. 536 B.C.E." (design I-5). An open span
 * reads "until 539 B.C.E." / "from 30 B.C.E." everywhere (design n-5).
 */
export function rangeText(when: When | null, locale: Locale): string {
   if (when && isSpan(when) && !when.from && when.to) return translate(locale, 'timeline.main.until', { date: formatDated(when.to, locale) });
   if (when && isSpan(when) && when.from && !when.to) return translate(locale, 'timeline.main.from', { date: formatDated(when.from, locale) });
   if (!when || !isSpan(when) || !when.from || !when.to) return formatDated(when, locale);
   const from = formatDated(when.from, locale), to = formatDated(when.to, locale);
   for (const key of [ 'timeline.year.bce', 'timeline.year.ce' ] as const) {
      const era = ' ' + translate(locale, key, { year: '' }).trim();
      if (from.endsWith(era) && to.endsWith(era)) return from.slice(0, -era.length) + '–' + to;
   }
   return from + '–' + to;
}
/** Box of a plate: the label's box with its anchor, widened by the plate's padding. */
export function plateBox(plate: Pick<Plate, 'x' | 'anchor' | 'text'>): [ number, number ] {
   const [ lo, hi ] = labelBox({ x: plate.x, anchor: plate.anchor, label: plate.text }, AXIS_FONT);
   return [ lo - PLATE_PAD, hi + PLATE_PAD ];
}
/** The span's label pieces, anchored at its landing (design I-5). */
function spanPieces(when: When, scale: TimeScale, locale: Locale, words: SpanWords): Array<Pick<Plate, 'x' | 'anchor' | 'text'>> {
   const { lo, hi } = whenBounds(when);
   const at = (year: number | null) => year !== null && scale.visible(year, year) ? scale.x(year) : null;
   const x1 = at(lo), x2 = at(hi);
   // An open end is anchored at its known end: "until 539 B.C.E." ends at 539, "from 30 B.C.E." starts at 30.
   if (lo === null || hi === null) {
      if (lo === null && x2 !== null && isSpan(when) && when.to) return [ { x: x2 - 6, anchor: 'end', text: words.until(formatDated(when.to, locale)) } ];
      if (hi === null && x1 !== null && isSpan(when) && when.from) return [ { x: x1 + 6, anchor: 'start', text: words.from(formatDated(when.from, locale)) } ];
      return [];
   }
   const text = rangeText(when, locale);
   if (x1 !== null && x2 !== null) {
      const from = isSpan(when) && when.from ? formatDated(when.from, locale) : formatYear(lo, locale);
      const to = isSpan(when) && when.to ? formatDated(when.to, locale) : formatYear(hi, locale);
      // Its two ends at its two ends only when both plates fit with a gap between them (code n-1).
      const room = textWidth(from, AXIS_FONT) + textWidth(to, AXIS_FONT) + 12 + 4 * PLATE_PAD + PLATE_GAP;
      if (x2 - x1 <= SPAN_ENDS_PX || x2 - x1 < room) return [ { x: (x1 + x2) / 2, anchor: 'middle', text } ];
      return [ { x: x1 + 6, anchor: 'start', text: from }, { x: x2 - 6, anchor: 'end', text: to } ];
   }
   // One end outside the window: one label at the end in view, with an arrow to the other.
   if (x1 !== null) return [ { x: x1 + 6, anchor: 'start', text: text + ' →' } ];
   if (x2 !== null) return [ { x: x2 - 6, anchor: 'end', text: '← ' + text } ];
   const bar = pixels(when, scale);
   return bar ? [ { x: (bar.x1 + bar.x2) / 2, anchor: 'middle', text: '← ' + text + ' →' } ] : [];
}
/** A span bar wider than this prints its two ends at its two ends instead of one centred label. */
export const SPAN_ENDS_PX = 140;
const overlaps = (a: [ number, number ], b: [ number, number ], gap = 2) => a[1] + gap > b[0] && a[0] < b[1] + gap;
/**
 * One axis's selected labels (M-4, owner rule 2026-12-09, design I-2/I-3/I-5). The single years are the axis's selected
 * ticks, on the rows `ticks()` gave them. Spans and place labels then take the lowest of the same `SELECTED_ROWS` rows
 * where they print over nothing; a single year of the same chapter inside a span gives its text up to the span (its
 * mark stays). A label with no free row is left out. Every label sits on a plate. The ordinary tick labels a row-0 plate
 * covers, and a round label on a span's end year, are blanked; the era passes to the next B.C.E. label if needed.
 */
export function layoutAxis({ ticks, items, scale, locale, words, fill }: {
   ticks: readonly Tick[]; items: readonly AxisItem[]; scale: TimeScale; locale: Locale; words: SpanWords;
   /**
    * More years where the axis has room (owner 2026-12-10), from `axisFill` (once per zoom, not per hover); `every`:
    * scroll mode, the era every ERA_EVERY_PX.
    */
   fill?: AxisFill & { every: boolean };
}): AxisLayout {
   const rows: Array<Array<{ box: [ number, number ]; plate: Plate }>> =
      Array.from({ length: SELECTED_ROWS }, () => []);
   const marks: AxisMark[] = [], bars: AxisBar[] = [];
   const selectedTick = new Map(ticks.filter(tick => tick.kind === 'selected').map(tick => [ tick.year, tick ]));
   const seen = new Set<number>();
   // Single years in the items' order (focus first), each on the lowest row where its plate keeps PLATE_GAP to the others.
   for (const item of items) {
      if (item.year === undefined || seen.has(item.year)) continue;
      const tick = selectedTick.get(item.year);
      if (!tick) continue;
      seen.add(item.year);
      marks.push({ key: 'y' + tick.year, x: tick.x, color: item.color });
      if (!tick.label) continue;
      // Scroll mode: a selected year always names its era ("625 B.C.E."); the plate may be the only label in view.
      const text = fill?.every && tick.label === tickLabel(tick.year, locale, false) ? tickLabel(tick.year, locale, true) : tick.label;
      const plate: Plate = { key: 'y' + tick.year, x: tick.x, anchor: tick.anchor ?? 'middle', text, row: 0,
         color: item.color, weight: item.weight, year: tick.year, chapter: item.chapter };
      const box = plateBox(plate);
      const row = rows.findIndex(r => !r.some(other => overlaps(box, other.box, PLATE_GAP)));
      if (row < 0) continue;
      rows[row].push({ box, plate: { ...plate, row } });
   }
   const spanEnds = new Set<number>();
   for (const item of items) {
      if (item.year !== undefined) continue;
      let pieces: Array<Pick<Plate, 'x' | 'anchor' | 'text'>> = [];
      let inside: (year: number) => boolean = () => false;
      if (item.when) {
         const bar = pixels(item.when, scale);
         if (!bar) continue;
         const { lo, hi } = whenBounds(item.when);
         const known = (year: number | null) => year !== null && scale.visible(year, year) ? scale.x(year) : null;
         const end = lo === null ? known(hi) : null, start = hi === null ? known(lo) : null;
         if (end !== null && end !== undefined) bars.push({ key: item.key, x1: Math.max(bar.x1, end - OPEN_BAR_PX), x2: end, color: item.color, fade: 'left' });
         else if (start !== null && start !== undefined) bars.push({ key: item.key, x1: start, x2: Math.min(bar.x2, start + OPEN_BAR_PX), color: item.color, fade: 'right' });
         else if (lo !== null && hi !== null) bars.push({ key: item.key, x1: bar.x1, x2: bar.x2, color: item.color });
         for (const year of [ lo, hi ]) if (year !== null && scale.visible(year, year)) {
            marks.push({ key: item.key + '@' + year, x: scale.x(year)!, color: item.color });
            spanEnds.add(Math.round(year));
         }
         pieces = spanPieces(item.when, scale, locale, words);
         inside = year => (lo === null || year >= Math.round(lo)) && (hi === null || year <= Math.round(hi));
      } else if (item.x !== undefined && item.text) {
         marks.push({ key: item.key, x: item.x, color: item.color });
         pieces = [ { x: item.x, anchor: 'middle', text: item.text } ];
      }
      if (!pieces.length) continue;
      // The same range at the same place (a reference and a fulfilment of one chapter) prints once.
      const printed = rows.flat();
      if (pieces.every(piece => printed.some(r => r.plate.text === piece.text && Math.abs(r.plate.x - piece.x) < 0.5))) continue;
      const boxes = pieces.map(plateBox);
      // A single year of the same chapter inside the span, under its label, gives its text up (its mark stays).
      for (let row = 0; row < SELECTED_ROWS; row++) rows[row] = rows[row].filter(r => !(r.plate.chapter === item.chapter
         && r.plate.year !== undefined && inside(r.plate.year) && boxes.some(b => overlaps(b, r.box))));
      for (let row = 0; row < SELECTED_ROWS; row++) {
         if (rows[row].some(r => boxes.some(b => overlaps(b, r.box, PLATE_GAP)))) continue;
         pieces.forEach((piece, i) => rows[row].push({ box: boxes[i], plate: { ...piece, key: 's' + item.key + '/' + i, row,
            color: item.color, weight: item.weight, chapter: item.chapter } }));
         break;
      }
   }
   const plates = rows.flatMap(row => row.map(r => r.plate));
   const row0 = rows[0].map(r => r.box);
   const labels = backdropLabels(ticks, row0, spanEnds, locale);
   if (!fill) return { plates, marks, bars, labels };
   const skip = new Set([ ...spanEnds, ...selectedTick.keys() ]);
   // C.E. labels and plates: a plate counts where its text names C.E. ("2 B.C.E.–33 C.E."), from its left edge.
   const bceWord = tickLabel(0, locale, true).replace(/^1\s*/, ''), ceWord = tickLabel(1, locale, true).replace(/^1\s*/, '');
   const ce = [ ...labels.filter(t => t.zone === 'main' && t.year > 0 && t.label).map(t => t.x),
      ...plates.filter(p => p.text.split(bceWord).join('').includes(ceWord)).map(p => plateBox(p)[0]) ];
   // The zoom's fill and the busy years left over, then the era (it may drop a label next to the change of era), then
   // round years in the holes the plates and the era opened, with the era where a label there must name it.
   const filled = placeFill(labels, [ ...fill.years, ...fill.spare.filter(y => y.kind === 'notable') ], { boxes: row0, skip });
   const bcePlates = plates.filter(p => p.text.includes(bceWord)).map(p => p.x);
   const dressed = placeEra(filled, { every: fill.every, locale, boxes: row0, ce, bcePlates });
   const carriers = dressed.filter(t => t.zone === 'main' && t.year <= 0 && t.label === tickLabel(t.year, locale, true)).map(t => t.x);
   const firstCe = Math.min(...ce), lastBce = Math.max(-Infinity, ...dressed.filter(t => t.zone === 'main' && t.year <= 0 && t.label).map(t => t.x));
   const era = (x: number) => x < Math.min(...carriers) || ce.some(c => Math.abs(c - x) < ERA_EVERY_PX) || (ce.length > 0 && x > lastBce && x < firstCe);
   return { plates, marks, bars, labels: placeFill(dressed, [ ...fill.years, ...fill.spare.filter(y => y.kind === 'round') ],
      { boxes: row0, skip, hole: fill.bounds, era, locale }) };
}
/**
 * The ordinary tick labels of an axis under its selected labels: the selected ticks are drawn by the selected layer, a
 * label a row-0 plate covers or on a span's end year is blanked. Only the first B.C.E. label carries the era (bare
 * numbers follow it); when that one is blanked the next B.C.E. label takes the era, if it fits.
 */
export function backdropLabels(ticks: readonly Tick[], boxes: ReadonlyArray<[ number, number ]>, spanEnds: ReadonlySet<number>,
   locale: Locale, gap = 4): Tick[] {
   const plain = ticks.filter(tick => tick.kind !== 'selected');
   const blanked = new Set(plain.filter(tick => tick.label && (spanEnds.has(tick.year)
      || boxes.some(b => overlaps(labelBox(tick, AXIS_FONT), b, gap)))).map(tick => tick.year));
   const out = plain.map(tick => blanked.has(tick.year) && tick.label ? { ...tick, label: '', anchor: undefined } : tick);
   const carrier = plain.find(tick => tick.zone === 'main' && tick.year <= 0 && tick.label === formatYear(tick.year, locale));
   if (!carrier || !blanked.has(carrier.year)) return out;
   const next = out.findIndex(tick => tick.zone === 'main' && tick.year <= 0 && tick.label && tick.x > carrier.x);
   if (next < 0) return out;
   const candidate = { ...out[next], label: formatYear(out[next].year, locale) };
   const box = labelBox(candidate, AXIS_FONT);
   const others = [ ...out.filter((tick, i) => i !== next && tick.label).map(tick => labelBox(tick, AXIS_FONT)), ...boxes ];
   if (others.every(b => !overlaps(box, b, gap))) out[next] = candidate;
   return out;
}
/** Fill labels sit at least this far apart, centre to centre, so the axis does not turn into a ruler. */
export const FILL_PITCH = 32;
/** No stretch of the main zone wider than this between two labels, where a round year fits (design m-4 follow-up). */
export const HOLE_PX = 44;
/** Scroll mode (phone): the era is printed again on the first label this far from the last one that has it. */
export const ERA_EVERY_PX = 180;
const FILL_GAP = 8, FILL_STEPS = [ 1000, 500, 250, 200, 100, 50, 25, 20, 10, 5, 2, 1 ];
/** A year `axisFill` adds to an axis: a busy year, or a round one in a hole. */
export interface FillYear { year: number; x: number; label: string; kind: 'notable' | 'round' }
/**
 * An axis's fill for one zoom: `years` placed on the ticks without a selection; `spare`, the busy and round years left
 * over (busy first, then round years coarse to fine), for the holes a selection's plates open; `bounds`, the main zone.
 */
export interface AxisFill { years: FillYear[]; spare: FillYear[]; bounds: [ number, number ] }
/**
 * More years on the main zone of an axis (owner 2026-12-10: "più anni nella linea del tempo"), worked out once per zoom
 * and data on the axis's ordinary ticks: the busy years go in by weight wherever their label has room (FILL_GAP from
 * every other label, FILL_PITCH from every other label's year), then a round year fills any stretch wider than HOLE_PX.
 * Labels are bare numbers; `placeEra` dresses them. `layoutAxis` then keeps those the plates leave room for (`placeFill`).
 */
export function axisFill(ticks: readonly Tick[], { busy, scale, locale }: {
   busy: readonly NotableYear[]; scale: TimeScale; locale: Locale;
}): AxisFill {
   const inMain = (x: number | null): x is number => x !== null && x >= scale.mainStart && x <= scale.mainEnd;
   const taken = ticks.filter(t => t.label && t.kind !== 'selected').map(t => ({ x: t.x, box: labelBox(t, AXIS_FONT) }));
   const has = new Set(ticks.filter(t => t.label).map(t => t.year));
   const out: FillYear[] = [];
   function tryAdd(year: number, kind: FillYear['kind']): boolean {
      if (has.has(year)) return false;
      const x = scale.x(year);
      if (!inMain(x) || !scale.visible(year, year)) return false;
      const label = tickLabel(year, locale, false), width = textWidth(label, AXIS_FONT);
      if (x - width / 2 < scale.mainStart || x + width / 2 > scale.mainEnd) return false;
      const box = labelBox({ x, label, anchor: 'middle' }, AXIS_FONT);
      if (!taken.every(t => !overlaps(box, t.box, FILL_GAP) && Math.abs(t.x - x) >= FILL_PITCH)) return false;
      out.push({ year, x, label, kind });
      taken.push({ x, box });
      has.add(year);
      return true;
   }
   for (const { year } of busy) tryAdd(year, 'notable');
   // Holes: the widest stretch first, one round year near its middle, until none is wider than HOLE_PX or none fits.
   // A hole that took nothing is not tried again (review n-3), and each step tries only the years nearest its middle.
   const failed = new Set<string>();
   for (let guard = 0; guard < 60; guard++) {
      const xs = [ scale.mainStart, ...taken.flatMap(t => t.box).filter(x => x > scale.mainStart && x < scale.mainEnd), scale.mainEnd ].sort((a, b) => a - b);
      const holes = xs.slice(1).map((x, i) => [ xs[i], x ] as const)
         .filter(([ a, b ]) => b - a > HOLE_PX && !failed.has(a + ':' + b)).sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]));
      if (!holes.length) break;
      const [ a, b ] = holes[0];
      const ya = scale.invert(a), yb = scale.invert(b), middle = (a + b) / 2;
      const added = ya !== null && yb !== null && FILL_STEPS.some(step => roundYears(Math.ceil(ya), Math.floor(yb), step)
         .sort((p, q) => Math.abs(scale.x(p)! - middle) - Math.abs(scale.x(q)! - middle)).slice(0, 3).some(year => tryAdd(year, 'round')));
      if (!added) failed.add(a + ':' + b);
   }
   // Spare years: the busy ones left out, then the round years of the steps at least FILL_PITCH / 2 apart here.
   // A year the ticks label without a selection may lose its label to one (Track A gives way to selected years): it can be spare.
   const spare: FillYear[] = [], used = new Set(out.map(y => y.year));
   const spareAdd = (year: number, kind: FillYear['kind']) => {
      const x = scale.x(year);
      if (used.has(year) || !inMain(x) || !scale.visible(year, year)) return;
      const label = tickLabel(year, locale, false), width = textWidth(label, AXIS_FONT);
      if (x - width / 2 < scale.mainStart || x + width / 2 > scale.mainEnd) return;
      spare.push({ year, x, label, kind });
      used.add(year);
   };
   for (const { year } of busy) spareAdd(year, 'notable');
   const ya = scale.invert(scale.mainStart), yb = scale.invert(scale.mainEnd);
   if (ya !== null && yb !== null) for (const step of FILL_STEPS) {
      const years = roundYears(Math.ceil(ya), Math.floor(yb), step);
      const pitch = years.length > 1 ? Math.min(...years.slice(1).map((year, i) => scale.x(year)! - scale.x(years[i])!)) : Infinity;
      if (pitch < FILL_PITCH / 2) break;
      for (const year of years) spareAdd(year, 'round');
   }
   return { years: out, spare, bounds: [ scale.mainStart, scale.mainEnd ] };
}
/**
 * Fill years on an axis under its selection (no new search per hover, review n-3): each year that is not on a selected
 * year or a span's end, not on a year that already has a label, and clear of the labels and the row-0 plates goes in;
 * with `hole`, only into a stretch wider than HOLE_PX (one the plates opened). `era`: the year must name its era there.
 * A fill year on an unlabelled tick (a minor one) labels that tick, which keeps its mark (review n-5).
 */
export function placeFill(labels: readonly AxisTick[], years: readonly FillYear[], { boxes, skip, hole, era, locale }: {
   boxes: ReadonlyArray<[ number, number ]>; skip: ReadonlySet<number>;
   hole?: readonly [ number, number ]; era?: (x: number) => boolean; locale?: Locale;
}): AxisTick[] {
   const out = [ ...labels ];
   const taken = [ ...labels.filter(t => t.label).map(t => ({ x: t.x, box: labelBox(t, AXIS_FONT) })),
      ...boxes.map(box => ({ x: (box[0] + box[1]) / 2, box })) ];
   const inHole = (box: [ number, number ]) => {
      let left = hole![0], right = hole![1];
      for (const t of taken) {
         if (t.box[1] <= box[0]) left = Math.max(left, t.box[1]);
         else if (t.box[0] >= box[1]) right = Math.min(right, t.box[0]);
      }
      return right - left > HOLE_PX;
   };
   // In a hole a label may also start or end at its year, 4px from its neighbours, where centred it has no room
   // (design r5-1: "250 B.C.E." between the "607–537 B.C.E." plate and "100 C.E.").
   const anchors: Array<[ TickAnchor, number ]> = hole ? [ [ 'middle', FILL_GAP ], [ 'start', 4 ], [ 'end', 4 ] ] : [ [ 'middle', FILL_GAP ] ];
   for (const year of years) {
      if (skip.has(year.year)) continue;
      const at = out.findIndex(t => t.year === year.year);
      if (at >= 0 && out[at].label) continue;
      const label = era?.(year.x) && locale ? tickLabel(year.year, locale, true) : year.label;
      for (const [ anchor, gap ] of anchors) {
         const tick: AxisTick = at >= 0 ? { ...out[at], label, anchor, kind: year.kind, fill: true }
            : { x: year.x, year: year.year, label, zone: 'main', anchor, kind: year.kind, fill: true, added: true };
         const box = labelBox(tick, AXIS_FONT);
         if (box[0] < (hole?.[0] ?? -Infinity) || box[1] > (hole?.[1] ?? Infinity)) continue;
         if (!taken.every(t => !overlaps(box, t.box, gap) && Math.abs(t.x - year.x) >= FILL_PITCH)) continue;
         if (hole && !inHole(box)) continue;
         if (at >= 0) out[at] = tick; else out.push(tick);
         taken.push({ x: year.x, box });
         break;
      }
   }
   return out.sort((a, b) => a.x - b.x);
}
/**
 * The era on an axis's B.C.E. labels (C.E. labels always carry it): on the first one, and in scroll mode (`every`) again
 * on the first label ERA_EVERY_PX or more past the last one that has it; the others are bare numbers. Next to the change
 * of era (design r4-1) the last B.C.E. label before the first C.E. one, and any within ERA_EVERY_PX of a C.E. label or
 * plate (`ce`), carry it too. A plate is not the carrier for the plain labels. Fill years in the way of an era are left
 * out; a label that must carry the era and still has no room for it is left out, and the next one takes it.
 */
export function placeEra(sorted: readonly AxisTick[], { every, locale, boxes, ce, bcePlates = [] }: {
   every: boolean; locale: Locale; boxes: ReadonlyArray<[ number, number ]>; ce: readonly number[];
   /** Where plates name B.C.E.: one between the last label and the first C.E. one already says it. */
   bcePlates?: readonly number[];
}): AxisTick[] {
   const out: Array<AxisTick | null> = [ ...sorted ];
   const bce = (t: AxisTick | null): t is AxisTick => !!t && t.zone === 'main' && t.year <= 0 && !!t.label
      && (t.label === tickLabel(t.year, locale, false) || t.label === tickLabel(t.year, locale, true));
   // A label that gives way: a tick the fill made goes with it (review n-8); any other keeps its mark, unlabelled.
   const unlabel = (i: number) => {
      const t = out[i]!;
      out[i] = t.added ? null : { ...t, label: '', anchor: undefined, fill: undefined };
   };
   /** The era on label i, if it fits once the fill years in its way give their place (refilled after). */
   const dress = (i: number) => {
      const dressed = { ...out[i]!, label: tickLabel(out[i]!.year, locale, true) }, box = labelBox(dressed, AXIS_FONT);
      const blocking = out.flatMap((o, j) => j !== i && o?.label && overlaps(box, labelBox(o, AXIS_FONT), 4) ? [ j ] : []);
      if (!boxes.every(b => !overlaps(box, b, 4)) || !blocking.every(j => out[j]!.fill)) return false;
      for (const j of blocking) unlabel(j);
      out[i] = dressed;
      return true;
   };
   const firstCe = Math.min(...ce);
   const lastBefore = () => {
      for (let i = out.length - 1; ce.length && i >= 0; i--) if (bce(out[i]) && out[i]!.x < firstCe) return i;
      return -1;
   };
   const last = lastBefore();
   let lastEra = -Infinity;
   out.forEach((tick, i) => {
      if (!bce(tick)) return;
      const bare = tickLabel(tick.year, locale, false), full = tickLabel(tick.year, locale, true);
      const first = lastEra === -Infinity, forced = i === last || ce.some(x => Math.abs(x - tick.x) < ERA_EVERY_PX);
      if (!first && !forced && !(every && tick.x - lastEra >= ERA_EVERY_PX)) {
         if (tick.label !== bare) out[i] = { ...tick, label: bare };
         return;
      }
      if (tick.label === full || dress(i)) lastEra = tick.x;
      else if (first || forced) unlabel(i);
   });
   // The B.C.E. label nearest the first C.E. one names its era: when the one that had to was left out, the next one
   // back takes it (review n-7: "986 · [460] · 61 C.E." read as if 460 could be C.E.).
   for (let i = lastBefore(), guard = 0; i >= 0 && guard < 8; i = lastBefore(), guard++) {
      if (bcePlates.some(x => x > out[i]!.x && x < firstCe)) break;
      if (out[i]!.label === tickLabel(out[i]!.year, locale, true) || dress(i)) break;
      unlabel(i);
   }
   return out.filter((t): t is AxisTick => t !== null);
}
/**
 * The selected years of one axis for `ticks({ selected })`, focus first, and the colour and weight of each (the first
 * chapter that has the year wins).
 */
export function axisSelection(items: readonly AxisItem[]): { years: number[]; style: Map<number, { color: string; weight: number }> } {
   const style = new Map<number, { color: string; weight: number }>();
   for (const item of items) if (item.year !== undefined && !style.has(item.year)) style.set(item.year, { color: item.color, weight: item.weight });
   return { years: [ ...style.keys() ], style };
}
function landing(when: When | null, scale: TimeScale, base: Omit<AxisItem, 'year' | 'when' | 'x' | 'text'>, locale: Locale): AxisItem | null {
   if (!when) return null;
   if (isSpan(when)) return pixels(when, scale) ? { ...base, when } : null;
   const mid = whenMid(when), x = mid !== null && scale.visible(mid, mid) ? scale.x(mid) : null;
   if (x === null || mid === null) return null;
   // Only an exact or circa year is a selected tick; "before 607", "between 1512 and 459" keep their own words.
   return when.q === 'exact' || when.q === 'circa' ? { ...base, year: Math.round(mid) } : { ...base, x, text: formatDated(when, locale) };
}
/**
 * The selected chapters' years (M-4): on the upper axis the writing year under each lit mark (a single year, or the
 * writing window as text), and on the lower axis every reference (also those the Prophecies lane draws) and every
 * fulfilment of the focus chapter's prophecies. A year in a closed zone or outside the window is not printed (the
 * curve's edge label says where it went).
 */
export function selectedAxisYears({ lit, scale, locale, hideLow, fulfilments, futureLabel }: {
   lit: ReadonlyArray<{ chapter: Chapter; mark: { x: number } | null; color: string; focus: boolean }>; scale: TimeScale; locale: Locale;
   hideLow: boolean; fulfilments(prophecy: string): readonly Fulfilment[]; futureLabel: string;
}): { writing: AxisItem[]; referred: AxisItem[] } {
   const writing: AxisItem[] = [], referred: AxisItem[] = [];
   const low = (c: string) => hideLow && (c === 'low' || c === 'unverified');
   for (const { chapter, mark, color, focus } of lit) {
      const base = { chapter: chapter.id, weight: focus ? 700 : 600, color };
      if (mark && chapter.written) {
         const single = !isSpan(chapter.written) && (chapter.written.q === 'exact' || chapter.written.q === 'circa') ? whenMid(chapter.written) : null;
         writing.push(single !== null ? { ...base, key: chapter.id, year: Math.round(single) }
            : { ...base, key: chapter.id, x: mark.x, text: rangeText(chapter.written, locale) });
      }
      const future = (key: string, order: number | null) => {
         if (scale.zoneOpen('future')) referred.push({ ...base, key, x: scale.future(order), text: futureLabel });
      };
      (chapter.refersTo ?? []).forEach((item, i) => {
         if (low(item.confidence)) return;
         const key = chapter.id + '/r' + i;
         if (item.target === 'future') return future(key, null);
         const year = landing(item.at, scale, { ...base, key }, locale);
         if (year) referred.push(year);
      });
      if (!focus) continue;
      for (const id of chapter.prophecies) for (const f of fulfilments(id)) {
         if (low(f.confidence) || !scale.zoneOpen(f.zoneEnd ?? f.zone)) continue;
         const key = chapter.id + '/' + f.id;
         if (f.future) { future(key, f.order); continue; }
         const year = landing(f.when, scale, { ...base, key }, locale);
         if (year) referred.push(year);
      }
   }
   return { writing, referred };
}
