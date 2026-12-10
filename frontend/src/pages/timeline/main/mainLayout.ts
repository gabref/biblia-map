import { BOOK_ALIASES } from '../../../data/bookAliases';
import type { Chapter, Fulfilment, Person, RefersToMode, RefersTo, When } from '../../../timeline/contract';
import type { TimelineStore } from '../../../timeline/data/store';
import { edgeKnown, formatDated, formatYear, isSpan, whenBounds, whenMid } from '../../../timeline/format/dates';
import { beeswarm, createLabelBoxes, createRowPacker, textWidth } from '../../../timeline/scale/packing';
import { labelBox } from '../../../timeline/scale/ticks';
import { createTimeScale, MAIN_BOUNDS, type Tick, type TimeScale, type ZoneWidths } from '../../../timeline/scale/timeScale';
import { txt } from '../../../timeline/format/text';
import type { Locale } from '../../../i18n';

export const mainLanes = [ 'writing', 'events', 'people', 'world', 'prophecies' ] as const;
export type MainLane = typeof mainLanes[number];
export type MainWindow = [number, number] | null;
export const defaultWidths = { gap: 52, modern: 160, future: 140 };
export const pinColors = ['var(--accent)', 'var(--both)', 'var(--canon-revelation)', 'var(--gilt)'];
export interface LaneOffsets {
   writingAxis: number; referredAxis: number; names: number; events: number | null;
   people: number | null; world: number | null; fulfilments: number | null; height: number;
}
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
      people: lane('people', 166), world: lane('world', 72), fulfilments: lane('prophecies', 26 + Math.max(1, detailFulfilments) * 15),
      height: Math.max(Math.round(y + 12), 480) };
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
   viewWidth: number, locale: Locale, boxes: LabelBoxes = createLabelBoxes()) {
   return lit.flatMap(({ mark, focus }) => {
      const label = chapterShortName(mark.chapter, locale), width = textWidth(label, CHAPTER_LABEL_FONT);
      const y = markY(mark, writingAxis), r = mark.cell * 0.41;
      const crowded = lit.some(o => o.mark !== mark && o.mark.x > mark.x && o.mark.x - mark.x <= 60
         && Math.abs(markY(o.mark, writingAxis) - y) < 20);
      const sides = mark.x > viewWidth - 80 || crowded ? ['end', 'start'] as const : ['start', 'end'] as const;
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
      return n.x + half + 4 > flag[0] && n.x - half - 4 < flag[1];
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
export function axisCounts(chapters: readonly Chapter[], fulfilments: readonly Fulfilment[]): { writing: Map<number, number>; referred: Map<number, number> } {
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
      for (const item of chapter.refersTo ?? []) if (item.target !== 'future') landing(item.at);
   }
   for (const f of fulfilments) if (!f.future) landing(f.when);
   return { writing, referred };
}

// ---------- Selected years on the two axes (M-4) ----------
export const AXIS_FONT = 11;
/**
 * A year printed on an axis for the focus or a pinned chapter. `x2` > `x1` for a span; `ends` prints its two ends.
 * `year` is set for a single year (not a span, not the future slot): that one becomes a selected tick of the axis.
 */
export interface AxisYear {
   key: string; x1: number; x2: number; text: string; ends: [ string, string ] | null; weight: number; color: string; year?: number;
}
export interface PlacedAxisYear extends AxisYear { row: number; boxes: Array<[ number, number ]> }
/** A span bar wider than this prints its two ends at its two ends instead of one centred label. */
export const SPAN_ENDS_PX = 140;
function axisBoxes(item: AxisYear): Array<[ number, number ]> {
   if (item.ends) return [ [ item.x1, item.x1 + textWidth(item.ends[0], AXIS_FONT) ], [ item.x2 - textWidth(item.ends[1], AXIS_FONT), item.x2 ] ];
   const x = (item.x1 + item.x2) / 2, half = textWidth(item.text, AXIS_FONT) / 2;
   return [ [ x - half, x + half ] ];
}
/** Stack the selected years in up to 4 rows (14px apart, as the prototype); a year with no free row is left out. */
export function stackAxisYears(items: readonly AxisYear[], rows = 4): PlacedAxisYear[] {
   const packer = createRowPacker(), seen = new Set<string>();
   return items.flatMap(item => {
      const id = item.text + '@' + Math.round(item.x1) + '-' + Math.round(item.x2);
      if (seen.has(id)) return [];
      seen.add(id);
      const boxes = axisBoxes(item);
      const row = packer.place(Math.min(...boxes.map(b => b[0])), Math.max(...boxes.map(b => b[1])), rows, 3);
      return row < 0 ? [] : [ { ...item, row, boxes } ];
   });
}
/** Ordinary tick labels that collide with a selected year on the tick row (row 0): the selected year wins. */
export function blankedTicks(ticks: readonly Tick[], placed: readonly PlacedAxisYear[], gap = 4): Set<number> {
   const boxes = placed.filter(p => p.row === 0).flatMap(p => p.boxes);
   return new Set(ticks.filter(tick => {
      if (!tick.label || tick.kind === 'selected') return false;
      const [ lo, hi ] = labelBox(tick, AXIS_FONT);
      return boxes.some(([ a, b ]) => hi + gap > a && lo - gap < b);
   }).map(tick => tick.year));
}
/**
 * One axis's tick labels with the selected years on it: labels they cover are blanked. Only the first B.C.E. label
 * carries the era (bare numbers follow it); when that one is blanked the next B.C.E. label takes the era, if it fits.
 */
export function axisTickLabels(ticks: readonly Tick[], placed: readonly PlacedAxisYear[], locale: Locale, gap = 4): Tick[] {
   const blanked = blankedTicks(ticks, placed, gap);
   if (!blanked.size) return [ ...ticks ];
   const out = ticks.map(tick => blanked.has(tick.year) && tick.label ? { ...tick, label: '', anchor: undefined } : tick);
   const carrier = ticks.find(tick => tick.zone === 'main' && tick.year <= 0 && tick.label === formatYear(tick.year, locale));
   if (!carrier || !blanked.has(carrier.year)) return out;
   const next = out.findIndex(tick => tick.zone === 'main' && tick.year <= 0 && tick.label && tick.x > carrier.x);
   if (next < 0) return out;
   const label = formatYear(out[next].year, locale), candidate = { ...out[next], label };
   const [ lo, hi ] = labelBox(candidate, AXIS_FONT);
   const others = [ ...out.filter((tick, i) => i !== next && tick.label).map(tick => labelBox(tick, AXIS_FONT)),
      ...placed.filter(p => p.row === 0).flatMap(p => p.boxes) ];
   if (others.every(([ a, b ]) => hi + gap <= a || lo - gap >= b)) out[next] = candidate;
   return out;
}
/**
 * The selected years of one axis for `ticks({ selected })`, focus first, and the colour and weight of each (the first
 * chapter that has the year wins). Spans and the future slot are not years a tick can carry.
 */
export function axisSelection(items: readonly AxisYear[]): { years: number[]; style: Map<number, { color: string; weight: number }> } {
   const style = new Map<number, { color: string; weight: number }>();
   for (const item of items) if (item.year !== undefined && !style.has(item.year)) style.set(item.year, { color: item.color, weight: item.weight });
   return { years: [ ...style.keys() ], style };
}
/**
 * Merge the selected ticks with the selected-years layer (owner rule 2026-12-09): a year the axis already labels as a
 * selected tick is not printed again; spans, the future slot and any year left without a label keep their own text,
 * and the round labels that text covers are blanked.
 */
export function mergeAxisYears(ticks: readonly Tick[], placed: readonly PlacedAxisYear[], locale: Locale): { labels: Tick[]; text: PlacedAxisYear[] } {
   const ticked = new Set(ticks.filter(tick => tick.kind === 'selected' && (tick.label || tick.row !== undefined)).map(tick => tick.year));
   const text = placed.filter(item => item.year === undefined || !ticked.has(item.year));
   return { labels: axisTickLabels(ticks, text, locale), text };
}
function landingYear(when: When | null, scale: TimeScale, base: Pick<AxisYear, 'key' | 'weight' | 'color'>, locale: Locale): AxisYear | null {
   if (!when) return null;
   if (isSpan(when)) {
      const span = pixels(when, scale);
      if (!span) return null;
      const { lo, hi } = whenBounds(when);
      // The two ends print at the two ends only when both are in view (a clipped end is not that year).
      const whole = lo !== null && hi !== null && scale.visible(lo, lo) && scale.visible(hi, hi);
      const ends: [ string, string ] | null = whole && span.x2 - span.x1 > SPAN_ENDS_PX
         ? [ formatDated(when.from, locale), formatDated(when.to, locale) ] : null;
      return { ...base, x1: span.x1, x2: span.x2, text: formatDated(when, locale), ends };
   }
   const mid = whenMid(when);
   const x = mid !== null && scale.visible(mid, mid) ? scale.x(mid) : null;
   return x === null || mid === null ? null : { ...base, x1: x, x2: x, text: formatDated(when, locale), ends: null, year: Math.round(mid) };
}
/**
 * The selected chapters' years (M-4): the writing year under each lit mark on the upper axis, and on the lower axis
 * every reference (also those the Prophecies lane draws) and every fulfilment of the focus chapter's prophecies.
 * A year in a closed zone or outside the window is not printed (the curve's edge label says where it went).
 */
export function selectedAxisYears({ lit, scale, locale, hideLow, fulfilments, futureLabel }: {
   lit: ReadonlyArray<{ chapter: Chapter; mark: { x: number } | null; color: string; focus: boolean }>; scale: TimeScale; locale: Locale;
   hideLow: boolean; fulfilments(prophecy: string): readonly Fulfilment[]; futureLabel: string;
}): { writing: AxisYear[]; referred: AxisYear[] } {
   const writing: AxisYear[] = [], referred: AxisYear[] = [];
   const low = (c: string) => hideLow && (c === 'low' || c === 'unverified');
   for (const { chapter, mark, color, focus } of lit) {
      const base = { weight: focus ? 700 : 600, color };
      const written = chapter.written && !isSpan(chapter.written) ? whenMid(chapter.written) : null;
      if (mark && chapter.written) writing.push({ ...base, key: chapter.id, x1: mark.x, x2: mark.x, text: formatDated(chapter.written, locale), ends: null,
         ...(written === null ? {} : { year: Math.round(written) }) });
      const future = (key: string, order: number | null) => {
         if (!scale.zoneOpen('future')) return;
         const x = scale.future(order);
         referred.push({ ...base, key, x1: x, x2: x, text: futureLabel, ends: null });
      };
      (chapter.refersTo ?? []).forEach((item, i) => {
         if (low(item.confidence)) return;
         const key = chapter.id + '/r' + i;
         if (item.target === 'future') return future(key, null);
         const year = landingYear(item.at, scale, { ...base, key }, locale);
         if (year) referred.push(year);
      });
      if (!focus) continue;
      for (const id of chapter.prophecies) for (const f of fulfilments(id)) {
         if (low(f.confidence) || !scale.zoneOpen(f.zoneEnd ?? f.zone)) continue;
         const key = chapter.id + '/' + f.id;
         if (f.future) { future(key, f.order); continue; }
         const year = landingYear(f.when, scale, { ...base, key }, locale);
         if (year) referred.push(year);
      }
   }
   return { writing, referred };
}
