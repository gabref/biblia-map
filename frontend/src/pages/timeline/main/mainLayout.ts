import { BOOK_ALIASES } from '../../../data/bookAliases';
import type { Chapter, Person, RefersToMode, RefersTo, When } from '../../../timeline/contract';
import type { TimelineStore } from '../../../timeline/data/store';
import { edgeKnown, isSpan, whenBounds, whenMid } from '../../../timeline/format/dates';
import { beeswarm, createLabelBoxes, createRowPacker, textWidth } from '../../../timeline/scale/packing';
import { createTimeScale, MAIN_BOUNDS, type TimeScale, type ZoneWidths } from '../../../timeline/scale/timeScale';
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
export function chapterCell(xs: readonly number[], zoomed: boolean, minX: number) {
   if (zoomed) for (const cell of [24, 20, 16, 13, 10, 8, 6.5]) {
      const rows = beeswarm(xs, cell, Math.floor(132 / cell));
      if (rows.every(({ x }, i) => Math.abs(x - xs[i]) <= 3 * cell && x >= minX + cell / 2 - 1)) {
         return { cell, numbered: cell >= 13, rows };
      }
   }
   return { cell: 5, numbered: false, rows: beeswarm(xs, 5, 24) };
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
}
export function chapterCurves(chapter: Chapter, scale: TimeScale, options: { prophecyLane: boolean; hideLow: boolean; edgeX: number }): Curve[] {
   const written = whenMid(chapter.written);
   if (written === null) return [];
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
      return [{ chapter: chapter.id, x1, x2: x2 ?? options.edgeX, mode: item.mode, forward: item.forward,
         width: item.mode === 'narrates' ? 1.7 : item.mode === 'recalls' ? 0.9 : 1.2, dash: item.forward ? '5 3' : '',
         lowConfidence, hiddenZone: x2 === null, item }];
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

export function chapterMarks(chapters: Chapter[], scale: TimeScale, zoomed: boolean) {
   const drawn = chapters.flatMap(chapter => {
      const year = whenMid(chapter.written);
      const x = year !== null && visible(chapter.written, scale) ? clippedX(year, scale) : null;
      return x === null ? [] : [{ chapter, x }];
   });
   const { cell, numbered, rows } = chapterCell(drawn.map(d => d.x), zoomed, scale.mainStart);
   if (numbered) {
      const columns = new Map<string, number[]>();
      drawn.forEach(({ chapter, x }, i) => {
         const key = chapter.book + '/' + Math.round(x / cell);
         if (!columns.has(key)) columns.set(key, []);
         columns.get(key)!.push(i);
      });
      for (const indices of columns.values()) {
         const slots = indices.map(i => rows[i]).sort((a, b) => a.x - b.x || b.row - a.row);
         indices.sort((a, b) => drawn[a].chapter.chapter - drawn[b].chapter.chapter)
            .forEach((index, i) => { rows[index] = slots[i]; });
      }
   }
   return { cell, numbered, marks: drawn.map(({ chapter }, i) => ({ chapter, ...rows[i] })) };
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

export function bookLabels(marks: ReturnType<typeof chapterMarks>['marks'], cell: number, zoomed: boolean,
   writingAxis: number, store: TimelineStore, locale: Locale) {
   const clusters: Array<{ book: number; left: number; right: number; top: number; count: number }> = [];
   for (const { chapter, x, row } of [...marks].sort((a, b) => a.chapter.book - b.chapter.book || a.x - b.x)) {
      const top = writingAxis - 10 - (row + 1) * cell;
      const last = clusters.at(-1);
      if (last && last.book === chapter.book && x - last.right <= 36) {
         last.right = x; last.top = Math.min(last.top, top); last.count++;
      } else clusters.push({ book: chapter.book, left: x, right: x, top, count: 1 });
   }
   const placed = createLabelBoxes();
   return clusters.sort((a, b) => b.count - a.count).flatMap(c => {
      if (!zoomed && c.count < 2) return [];
      const name = txt(store.book(c.book)?.name, locale), x = (c.left + c.right) / 2;
      for (const label of [name, BOOK_ALIASES[c.book - 1]?.[locale][1] ?? name]) {
         const width = textWidth(label);
         if (placed.fits(x - width / 2, c.top - 12, width, 13, 3)) return [{ book: c.book, label, x, y: c.top - 2 }];
      }
      return [];
   });
}
