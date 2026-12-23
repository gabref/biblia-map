import { linkVertical } from 'd3-shape';
import { BOOK_ALIASES } from '../../../data/bookAliases';
import type { Chapter, Fulfilment, Person, RefersToMode, RefersTo, TimelineEvent, When } from '../../../timeline/contract';
import type { TimelineStore } from '../../../timeline/data/store';
import { knownBounds } from '../../../timeline/format/bounds';
import { countYears, edgeKnown, formatDated, formatYear, isSpan, singleYear, whenBounds, whenMid } from '../../../timeline/format/dates';
import { beeswarm, createLabelBoxes, createRowPacker, groupedBeeswarm, markFaceRatio, textWidth } from '../../../timeline/scale/packing';
import { ERA_EVERY_PX, eraNeeded, namedEras, placeEraLabels, type EraHost } from '../../../timeline/scale/eraLabels';
import { boxesOverlap, FILL_GAP, FILL_PITCH, HOLE_PX, labelBox, SELECTED_ROWS, SPAN_ENDS_PX, tickLabel, type AxisFill, type FillYear, type TickAnchor } from '../../../timeline/scale/ticks';
import { createTimeScale, type Tick, type TimeScale, type ZoneWidths } from '../../../timeline/scale/timeScale';
import { goesLater, LAST_YEAR } from '../../../timeline/scale/windows';
import { elsewhere, isText } from '../../../timeline/weight';
import { yearFlagGeometry } from '../../../timeline/ui/YearFlag';
import { txt } from '../../../timeline/format/text';
import { translate, type Locale } from '../../../i18n';

export const mainLanes = [ 'writing', 'texts', 'events', 'people', 'world', 'prophecies' ] as const;
export type MainLane = typeof mainLanes[number];
export type MainWindow = [number, number] | null;
export const defaultWidths = { gap: 52, modern: 160, future: 140 };
export const pinColors = ['var(--accent)', 'var(--both)', 'var(--canon-revelation)', 'var(--gilt)'];
export interface LaneOffsets {
   writingAxis: number; referredAxis: number; names: number; events: number | null;
   people: number | null; world: number | null; fulfilments: number | null; height: number;
}
const MIN_FIELD = 80, NATURAL_FIELD = 132;
const EVENT_PITCH = 15, PEOPLE_PITCH = 23, WORLD_PITCH = 13;
/** Rows of world events: beside the world powers, and where they have the room of the people too. */
export const WORLD_ROWS = 3, LATER_WORLD_ROWS = 9;
/** The texts' rows stand on the writing axis, as the chapters' squares do; the sixteenth century needs them all. */
const TEXT_PITCH = 13, TEXT_FOOT = 15, LATER_TEXT_ROWS = 12, LATER_FIND_ROWS = 9;
const writingPlateY = 15, landingPlateY = -6;
/** The same baselines drive the plate rectangles and the space reserved for their deepest rows. */
export function axisPlateY(axis: number, y: number, row: number): number {
   return axis === 0 ? y + writingPlateY + row * PLATE_ROW_PX : y + landingPlateY - row * PLATE_ROW_PX;
}

/** World history is 84px: its third row stays clear of the Fulfilments lane name below (design n-8). */
export const COMPACT_HEIGHT = 800;
const TALL_HEIGHT = 900;
export function laneOffsets(lanes: ReadonlySet<MainLane>, detailFulfilments: number, viewport?: { room: number; height: number }, nameLine = 0) {
   const top = lanes.has('writing') || lanes.has('prophecies') || lanes.has('texts');
   const compactPlateRows = 3;
   // Reserve both full stacks even with no pins. Keep the 80-unit chapter field and the 4-unit plate clearance.
   const links = (rows: number) => axisPlateY(0, 0, rows - 1) - axisPlateY(1, 0, rows - 1) + PLATE_HEIGHT + PLATE_GAP;
   const minLanding = top ? 76 + MIN_FIELD + links(compactPlateRows) : 64;
   const world = lanes.has('world') ? 84 : 0;
   const prophecies = lanes.has('prophecies');
   const detail = 26 + Math.max(1, detailFulfilments) * 15;
   const pitch = (lanes.has('events') ? EVENT_PITCH : 0) + (lanes.has('people') ? PEOPLE_PITCH : 0);
   // The final fulfilment centre is at 22 + (rows - 1) * 15. Compact leaves 12 units after it,
   // enough for a glyph or text descender and the bottom inset, without reserving blank lane space.
   const detailTrim = prophecies ? 19 : 0;
   const base = 54 + world + (prophecies ? detail : 0) + 12
      + (lanes.has('events') ? 22 : 0) + (lanes.has('people') ? 28 : 0);
   const tallLanding = top ? 430 : 64;
   const tall = tallLanding + base + 6 * pitch;
   const min = minLanding + base + 3 * pitch - detailTrim;
   // Blend from the geometry at 800px, not from the growing room in the current window.
   const shortFit = viewport ? Math.min(1, Math.max(0, (viewport.room - min) / (tall - min))) : 1;
   const blend = viewport ? Math.max(0, (viewport.height - COMPACT_HEIGHT) / (TALL_HEIGHT - COMPACT_HEIGHT)) : 1;
   const fit = blend >= 1 ? 1 : shortFit + (1 - shortFit) * blend;
   const compact = fit < 1;
   const interpolate = (short: number, full: number) => short + (full - short) * fit;
   // Reserve fractional tracks so promoting a row never shrinks the chapter field or jumps the chart height.
   const tracks = interpolate(3, 6), rows = Math.floor(tracks);
   const field = interpolate(MIN_FIELD, NATURAL_FIELD);
   const writingAxis = top ? interpolate(76 + MIN_FIELD, 236) : 30;
   const referredAxis = interpolate(minLanding, tallLanding);
   let y = referredAxis + 54;
   function lane(id: MainLane, height: number, line = nameLine) {
      if (!lanes.has(id)) return null;
      const start = y + line;
      y = start + height;
      return start;
   }
   const plateRows = !top || referredAxis - writingAxis >= links(SELECTED_ROWS) ? SELECTED_ROWS : compactPlateRows;
   return { compact, plateRows, field, rows, offsets: { writingAxis, referredAxis, names: referredAxis + 17,
      events: lane('events', 22 + EVENT_PITCH * tracks),
      people: lane('people', 28 + PEOPLE_PITCH * tracks), world: lane('world', 84),
      fulfilments: lane('prophecies', interpolate(detail - detailTrim, detail), 0),
      height: Math.max(Math.round(y + 12), 480) } };
}
/**
 * The rows the later years need for their texts and for their finds, a few at a time: moving the window a little does not
 * move the axes, and a century with four texts has no empty field over them.
 */
export function laterRows(events: readonly TimelineEvent[], lanes: ReadonlySet<MainLane>, scale: TimeScale, locale: Locale) {
   const of = (lane: 'texts' | 'events') => events.filter(event => drawnLane(event, lanes) === lane);
   const steps = (rows: readonly EventRow[], step: number) => Math.ceil(rows.reduce((most, { row }) => Math.max(most, row + 1), 0) / step) * step;
   return { texts: steps(textRows(of('texts'), scale, locale, { writingAxis: 0, rows: LATER_TEXT_ROWS, taken: createLabelBoxes() }), 4),
      finds: steps(eventRows(of('events'), scale, locale, LATER_FIND_ROWS), 3) };
}
/**
 * The lanes of the years after the Bible's time (the opened break): no people and no chapters there, so the names of the
 * texts fill the upper field, the finds have the lane of the Bible's events, and what happened in the world gets the rest.
 */
export function laterOffsets(lanes: ReadonlySet<MainLane>, need: ReturnType<typeof laterRows>, nameLine = 0) {
   const field = 2 + TEXT_PITCH * Math.max(4, need.texts), rows = need.finds;
   const writingAxis = lanes.has('texts') || lanes.has('writing') ? 60 + field : 30, referredAxis = writingAxis + 104;
   let y = referredAxis + 44 + nameLine;
   const events = rows ? y : null;
   if (rows) y += 26 + EVENT_PITCH * rows + nameLine;
   const world = lanes.has('world') ? y : null;
   if (world !== null) y += 44 + WORLD_PITCH * LATER_WORLD_ROWS;
   return { compact: false, plateRows: SELECTED_ROWS, field, rows, offsets: { writingAxis, referredAxis, names: referredAxis + 17, events, people: null,
      world, fulfilments: null, height: y + 12 } as LaneOffsets };
}
/** What opening the break shows. */
export const LATER_YEARS = [ 100, LAST_YEAR ] as const;
/** The years after the Bible's time have the chart to themselves; a sliver of it on the left changes nothing. */
export function isLater(window: MainWindow): boolean {
   return goesLater(window) && (100 - window[0]) * 8 < window[1] - window[0];
}
/**
 * Rows the Prophecies lane keeps for the focus chapter's fulfilments: the most any chapter needs, so the chart's height
 * never depends on the chapter under the pointer (design I-1).
 */
export function reservedDetailRows(chapters: readonly Chapter[], fulfilments: (id: string) => number): number {
   return chapters.reduce((most, c) => Math.max(most, (c.prophecies ?? []).reduce((n, id) => n + fulfilments(id), 0)), 0);
}
/** The drawing's natural width (viewBox units): phones scroll it at this width, wide screens scale it up. */
export const MAIN_WIDTH = 1128;
export function mainZoneFactor(viewWidth: number): number { return viewWidth / MAIN_WIDTH; }
/**
 * The time scale of a drawing `viewWidth` wide (font-aware layout: a box narrower than MAIN_WIDTH lays the drawing out
 * at its own width, `useDrawnWidth`). `widths` are the zones' widths in that drawing (`drawnZoneWidths`).
 */
export function mainScale(store: TimelineStore, window: MainWindow, widths: ZoneWidths, viewWidth = MAIN_WIDTH): TimeScale {
   const eras = store.eras().flatMap(era => knownBounds(era.when) ?? []);
   return createTimeScale({ axis: store.core().axis, window, widths, x0: 24, width: viewWidth - 36, eras, extended: goesLater(window) });
}
/** An era's band: as far as its last known year. */
export function eraPixels(era: TimelineEvent, scale: TimeScale) {
   const years = knownBounds(era.when);
   if (!years || !scale.visible(years.lo, years.hi)) return null;
   return { x1: clippedX(years.lo, scale) ?? scale.gapEnd, x2: clippedX(years.hi, scale) ?? scale.mainEnd };
}
/**
 * The zones' widths in a drawing `viewWidth` wide: the reader's widths are kept in MAIN_WIDTH units (the URL, the
 * filters), so a narrower drawing keeps each zone's share of it.
 */
export function drawnZoneWidths(widths: ZoneWidths, viewWidth: number): ZoneWidths {
   if (viewWidth === MAIN_WIDTH) return widths;
   const r = mainZoneFactor(viewWidth);
   return { gap: widths.gap * r, modern: widths.modern * r, future: widths.future * r };
}
/** Chapter square sizes when zoomed (prototype), largest first; numbers from 13px. */
const CELL_LADDER = [24, 20, 16, 13, 10, 8, 6.5];
export const BASE_CELL = 5;
/** Space between the squares of two groups, and between the book blocks of one numbered group. */
export const GROUP_GAP = 4, BLOCK_GAP = 6;
/** How far a square may sit from its year: 5 cells (design m-6), at most 72px for the large cells (3 cells of 24px). */
function maxShift(cell: number): number { return Math.min(5 * cell, Math.max(3 * cell, 72)); }
/**
 * The largest cell whose layout fits the reserved height, keeps every mark within `maxShift` of its year and inside `room`
 * (`[left, right]` edges the squares may not cross). Not zoomed, or when nothing fits: the 5px overview cell, whose
 * layout ignores `room` (the caller merges it with its neighbour when it crosses one).
 */
export function chapterCell(xs: readonly number[], zoomed: boolean, minX: number, room: readonly [number, number] = [-Infinity, Infinity],
   books: readonly number[] = xs.map(() => 0), field = 132) {
   if (zoomed) for (const cell of CELL_LADDER) {
      const maxRows = Math.floor(field / cell);
      const rows = cell < 13 ? beeswarm(xs, cell, maxRows) : groupedBeeswarm(xs, books, cell, maxRows, BLOCK_GAP);
      if (rows.every(({ x }, i) => Math.abs(x - xs[i]) <= maxShift(cell) && x >= minX + cell / 2 - 1
         && x - cell / 2 >= room[0] && x + cell / 2 <= room[1])) {
         return { cell, numbered: cell >= 13, rows };
      }
   }
   return { cell: BASE_CELL, numbered: false, rows: beeswarm(xs, BASE_CELL, Math.min(24, Math.floor(field / BASE_CELL))) };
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
   return x !== null && year <= scale.mainLast ? Math.max(scale.mainStart, Math.min(scale.mainEnd, x)) : x;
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
      const outside = future || landing! > scale.mainLast || raw === null || visible(item.at, scale) ? null
         : raw < scale.mainStart ? 'left' : 'right';
      return [{ chapter: chapter.id, x1, x2: x2 ?? options.edgeX, mode: item.mode, forward: item.forward,
         width: item.mode === 'narrates' ? 1.7 : item.mode === 'recalls' ? 0.9 : 1.2, dash: item.forward ? '5 3' : '',
         lowConfidence, hiddenZone: x2 === null, item, outside } satisfies Curve];
   });
}
/** An entry of a lane with rows: `left` to `right` is the room its mark and name take, `nameX` where the name is. */
export interface LaneItem {
   id: string; lane: 'texts' | 'events' | 'people' | 'world'; name: string; x1: number; x2: number; left: number; right: number; nameX: number;
   /** Below 0: the line beside the lane's own name, where the resting layout has nothing (`addLit`). */
   row: number;
   /** False: only the mark had room. */
   label: boolean;
}
export interface PeopleRow extends LaneItem { person: Person; bornKnown: boolean; diedKnown: boolean }
export interface EventRow extends LaneItem {
   event: TimelineEvent;
   /** The name is on the left of the mark, where the drawing ends on its right. */
   before?: boolean;
   /** The name is on its own bar, which is longer: where the bar goes on after it. */
   barFrom?: number;
}
export function lifeExtent(person: Person) {
   const years = [person.born, ...person.periods.map(p => p.when), person.died].flatMap(when => {
      const { lo, hi } = whenBounds(when);
      return [lo, hi].filter((v): v is number => v !== null);
   });
   return years.length ? { lo: Math.min(...years), hi: Math.max(...years) } : null;
}
/** A person in view, before they have a row (empty when out of view). */
export function personItem(person: Person, scale: TimeScale, locale: Locale) {
   const life = lifeExtent(person);
   if (!life || !scale.visible(life.lo, life.hi)) return [];
   const x1 = clippedX(life.lo, scale), x2 = clippedX(life.hi, scale);
   if (x1 === null || x2 === null) return [];
   const bornKnown = edgeKnown(person.born), diedKnown = edgeKnown(person.died), name = txt(person.name, locale);
   return [{ id: person.id, lane: 'people' as const, person, name, x1, x2, bornKnown, diedKnown, birth: life.lo,
      left: x1 - (bornKnown ? 0 : 20), nameX: x1, row: 0, label: true,
      right: Math.max(x1 + textWidth(name, 11, 700) + 2, Math.max(x1 + 3, x2) + (diedKnown ? 0 : 20)) }];
}
/** The importance of an entry orders the resting rows; what is selected never does (owner 2026-12-22). */
const majorFirst = (a: { importance: string }, b: { importance: string }) => Number(b.importance === 'major') - Number(a.importance === 'major');
export function packPeople(people: readonly Person[], scale: TimeScale, options: { maxRows: number; locale?: Locale; compact?: boolean }): PeopleRow[] {
   const first = createRowPacker(), second = createRowPacker();
   const ordered = people.flatMap(person => person.scope === 'world' ? [] : personItem(person, scale, options.locale ?? 'en'))
      .sort((a, b) => majorFirst(a.person, b.person) || a.birth - b.birth)
      .filter(p => first.place(p.left, p.right, options.maxRows, 7) >= 0);
   // A chronological repack can need spare rows. Short screens keep the priority order in the reserved lanes.
   if (!options.compact) ordered.sort((a, b) => a.birth - b.birth);
   return ordered.flatMap(p => {
      const row = second.place(p.left, p.right, options.compact ? options.maxRows : Math.min(8, options.maxRows + 2), 7);
      return row < 0 ? [] : [{ ...p, row }];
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
export function chapterMarks(chapters: Chapter[], scale: TimeScale, zoomed: boolean, field?: number): { marks: ChapterMark[]; numbered: boolean; enlarged: boolean } {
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
            indices.map(i => drawn[i].book), field);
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

/** The lane an event is drawn in, null when the reader has switched it off. What was found is with what happened. */
export function drawnLane(event: TimelineEvent, lanes: ReadonlySet<MainLane>): 'texts' | 'events' | 'world' | null {
   if (event.textKind) return !lanes.has('texts') ? null : isText(event) ? 'texts' : 'events';
   const lane = event.scope === 'bible' ? 'events' : 'world';
   return lanes.has(lane) ? lane : null;
}
/** An event in view, before it has a row (empty when out of view). */
export function eventItem(event: TimelineEvent, scale: TimeScale, locale: Locale): EventRow[] {
   // Only its known years: "after 1467 B.C.E." is 1467, not every later window (the rule of the Map and of Regions).
   const known = knownBounds(event.when);
   if (!known || !scale.visible(known.lo, known.hi)) return [];
   const { lo, hi } = known;
   // An uncertain instant still has a single mark. Only a span has two ends.
   const point = isSpan(event.when) ? null : clippedX((lo + hi) / 2, scale);
   const x1 = point ?? clippedX(lo, scale) ?? scale.gapEnd, x2 = point ?? clippedX(hi, scale) ?? scale.mainEnd;
   const name = txt(event.short ?? event.title, locale), width = textWidth(name, 11, 700);
   const item: EventRow = { id: event.id, lane: isText(event) ? 'texts' : event.scope === 'bible' || event.textKind ? 'events' : 'world', event, name,
      x1, x2, row: 0, label: true, left: x1 - 5, right: x2 + width + 10, nameX: x2 + 8 };
   if (scale.mainLast !== Infinity) return [item];
   // The later centuries have long spans: the name goes on its bar when that is longer, to be read where the bar begins.
   if (x2 - x1 > width + 24) return [{ ...item, right: x2 + 5, nameX: x1 + 9, barFrom: x1 + width + 12 }];
   // The years run to the end of the drawing: the last names go before their marks.
   return [item.right > scale.end + 12 && x1 - width - 10 > scale.mainStart
      ? { ...item, left: x1 - width - 10, right: x2 + 5, nameX: x1 - 8, before: true } : item];
}
const byImportance = (a: EventRow, b: EventRow) => majorFirst(a.event, b.event)
   || Number(elsewhere(a.event)) - Number(elsewhere(b.event)) || a.x1 - b.x1;
/** `named`: only those whose name has room, where a row of bare marks would say nothing. */
export function eventRows(events: readonly TimelineEvent[], scale: TimeScale, locale: Locale, maxRows: number, named = false): EventRow[] {
   const packer = createRowPacker();
   return events.flatMap(event => eventItem(event, scale, locale)).sort(byImportance).flatMap(item => {
      // A name the drawing's edge would cut (12px after the scale's end) is left out: the mark alone, and its card.
      let row = item.right <= scale.end + 12 ? packer.place(item.left, item.right, maxRows, 4) : -1;
      const label = row >= 0, left = label ? item.left : item.x1 - 5, right = label ? item.right : item.x2 + 5;
      if (!label && !named) row = packer.place(left, right, maxRows, 4);
      return row >= 0 ? [{ ...item, left, right, row, label }] : [];
   });
}
export const textY = (writingAxis: number, row: number) => writingAxis - TEXT_FOOT - row * TEXT_PITCH;
/** The row whose line is at `y`, not a whole one. */
export const textRowAt = (writingAxis: number, y: number) => (writingAxis - TEXT_FOOT - y) / TEXT_PITCH;
/** How many of them there are below `top`. */
export const textRowCount = (writingAxis: number, top: number) => Math.max(0, Math.floor((writingAxis - TEXT_FOOT - 7 - top) / TEXT_PITCH) + 1);
/**
 * The texts above the writing axis, the ones everyone knows first, each on the lowest row where neither a chapter's square nor
 * a book's name (`taken`) is in the way. Where its bar meets them only its beginning is drawn, with the name after it or before
 * it; where the name has no room either, the mark alone, whose card says what it is.
 */
export function textRows(texts: readonly TimelineEvent[], scale: TimeScale, locale: Locale, { writingAxis, rows, taken, named }: {
   writingAxis: number; rows: number; taken: LabelBoxes;
   /** Only those whose name has room: among all the chapters of the Bible a mark alone would pass for one of them. */
   named?: boolean;
}): EventRow[] {
   return texts.flatMap(event => eventItem(event, scale, locale)).sort(byImportance).flatMap(item => {
      const { x1 } = item, width = textWidth(item.name, 11, 700), mark: EventRow = { ...item, x2: x1, right: x1 + 5, barFrom: undefined, before: undefined };
      const forms: EventRow[] = [ item, { ...mark, right: x1 + width + 10, nameX: x1 + 8 }, { ...mark, left: x1 - width - 10, nameX: x1 - 8, before: true } ];
      for (const form of named ? forms : [ ...forms, { ...mark, label: false } ]) {
         // The drawing's edges cut no name.
         if (form.left < scale.mainStart - 5 || form.right > scale.end + 12) continue;
         const row = Array.from({ length: rows }, (_, i) => i).find(i =>
            taken.fits(form.left - 1, textY(writingAxis, i) - 6, form.right - form.left + 2, TEXT_PITCH - 1, 1));
         if (row !== undefined) return [{ ...form, row }];
      }
      return [];
   });
}
/**
 * A lane with what the selection lights in it. The resting rows stay as they are (owner 2026-12-22: selecting moves nothing), so a
 * lit entry that has its name there needs nothing. One with a mark only gets its name beside it; one with no place goes on
 * the line of the lane's name (`line`, a row above the first, free from x = `from`), else in the row where it hides the
 * fewest others. What it hides is left out as long as it lasts, and it never hides another lit entry.
 *
 * `lit`: in the order they choose, so an entry never depends on the ones after it. `last`: what was drawn before; an entry
 * that is still lit stays there, whatever else is selected, pinned or let go, and one newly lit under it goes elsewhere.
 */
export function addLit<T extends LaneItem>(rest: readonly T[], lit: readonly T[], rows: number, line: number, from: number, last: readonly LaneItem[] = []): T[] {
   const stay = (last as readonly T[]).filter(k => !rest.includes(k) && lit.some(l => l.id === k.id));
   return [...stay, ...lit].reduce((drawn, item, i) => {
      const old = drawn.find(r => r.id === item.id);
      if (old?.label && !stay[i]) return drawn;
      let best = drawn, least = 99;
      for (const row of stay[i] ? [item.row] : old ? [old.row] : [line, ...Array(rows).keys()]) {
         const spot = { ...item, row };
         if (row === line && item.left < from) {
            // A life that reaches past the lane's name keeps its bar under it, with the person's name after it.
            if (item.lane !== 'people' || item.x2 + 4 < from) continue;
            spot.left = spot.nameX = from;
            spot.right = Math.max(spot.right, from + textWidth(item.name, 11, 700) + 2);
         }
         const met = drawn.filter(r => r.row === row && r !== old && r.left < spot.right + 4 && spot.left < r.right + 4);
         if (met.length < least && (stay[i] || !met.some(r => lit.some(l => l.id === r.id)))) {
            least = met.length;
            best = [...drawn.filter(r => r !== old && !met.includes(r)), spot];
         }
      }
      return best;
   }, [...rest]);
}

/** "Jer 25" / "Ger 25": the short book name of the locale and the chapter number. */
export function chapterShortName(chapter: Pick<Chapter, 'book' | 'chapter'>, locale: Locale): string {
   const names = BOOK_ALIASES[chapter.book - 1]?.[locale];
   return (names?.[1] ?? names?.[0] ?? String(chapter.book)) + ' ' + chapter.chapter;
}
export function markRadius({ chapter, cell }: ChapterMark, widerSquares: boolean): number {
   return cell * markFaceRatio(cell, widerSquares && chapter.writtenFrom !== 'book') / 2;
}
export const CHAPTER_LABEL_FONT = 12;
export type LabelBoxes = ReturnType<typeof createLabelBoxes>;
export interface ChapterLabel { id: string; label: string; x: number; y: number; line: number; anchor: 'start' | 'end'; width: number }
/**
 * The short name beside every lit mark, in the order given (the pins, then the focus): 12px at `x + r + 5`, baseline
 * `y + 4`, on a plate. On the left when the mark is within 80px of the right edge, when an earlier lit mark is within 60px
 * on its right (design m-2), or when the right side is taken; a line higher or lower when both are. An earlier name never
 * depends on a later one, so hovering a chapter leaves the pinned names where they are; `last`, what this gave before,
 * keeps them there when an earlier one goes.
 */
export function chapterLabels(lit: readonly ChapterMark[], writingAxis: number,
   viewWidth: number, locale: Locale, boxes: LabelBoxes = createLabelBoxes(), all: readonly ChapterMark[] = [], widerSquares = false,
   last: readonly ChapterLabel[] = []): ChapterLabel[] {
   return lit.flatMap((mark, i) => {
      const { id } = mark.chapter, label = chapterShortName(mark.chapter, locale), width = textWidth(label, CHAPTER_LABEL_FONT, 650);
      const y = markY(mark, writingAxis), r = markRadius(mark, widerSquares);
      const crowded = lit.slice(0, i).some(o => o.x > mark.x && o.x - mark.x <= 60 && Math.abs(markY(o, writingAxis) - y) < 20);
      const preferred = mark.x > viewWidth - 80 || crowded ? ['end', 'start'] as const : ['start', 'end'] as const;
      // Any other square under the label's plate (not only a lit one) sends it to the other side first (design n-3).
      const covers = (anchor: 'start' | 'end') => {
         const x0 = anchor === 'start' ? mark.x + r + 2 : mark.x - r - 8 - width, x1 = x0 + width + 6;
         return all.some(o => o.chapter.id !== id && o.x + o.cell / 2 > x0 && o.x - o.cell / 2 < x1
            && Math.abs(markY(o, writingAxis) - y) < (o.cell + 16) / 2);
      };
      const sides = [...preferred].sort((a, b) => Number(covers(a)) - Number(covers(b)));
      return [...last.filter(l => l.id === id), ...[0, -17, 17].flatMap(line => sides.map(anchor => ({ line, anchor })))].map(({ line, anchor }) =>
         ({ id, label, x: anchor === 'start' ? mark.x + r + 5 : mark.x - r - 5, y: y + 4 + line, line, anchor, width }))
         .find(({ x, anchor, line }) => boxes.fits(anchor === 'start' ? x - 3 : x - width - 3, y - 8 + line, width + 6, 16, 1)) ?? [];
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
   const names = createLabelBoxes();
   return clusters.sort((a, b) => b.count - a.count).flatMap(c => {
      if (!zoomed && c.count < 2) return [];
      const name = txt(store.book(c.book)?.name, locale), x = (c.left + c.right) / 2;
      for (const label of new Set([name, BOOK_ALIASES[c.book - 1]?.[locale][1] ?? name])) for (const lift of [0, 14]) {
         const width = textWidth(label);
         // Above every square under the name's whole width, not only under its own cluster (m-1).
         const top = marks.reduce((t, m) => m.x + m.cell / 2 > x - width / 2 - 2 && m.x - m.cell / 2 < x + width / 2 + 2
            ? Math.min(t, writingAxis - 10 - (m.row + 1) * m.cell) : t, c.top);
         const left = x - width / 2, y = top - 12 - lift;
         // Reserve four units on each side for other book names, without widening the keep-out around marks.
         if (names.free(left - 4, y - 1, width + 8, 15) && placed.fits(left, y, width, 13, 3)) {
            names.fits(left - 4, y - 1, width + 8, 15);
            return [{ book: c.book, label, x, y: top - 2 - lift, box: [left, y, width, 13] as const }];
         }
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
   return x === null ? null : yearFlagGeometry(x, label, caption, pinned, viewWidth).extent;
}
/** Names under the year flag are dropped (the flag sits on the same row). Joined keys, so a memo sees a string. */
export function namesUnderFlag(names: readonly BandName[], flag: [number, number] | null): string {
   if (!flag) return '';
   return names.filter(n => {
      const half = textWidth(n.label) / 2;
      return n.x + half + 8 > flag[0] && n.x - half - 8 < flag[1];
   }).map(n => n.key).join(',');
}

// ---------- Curves ----------
const braid = linkVertical();
/** The curve from a place on the upper axis to one on the lower. */
export function braidCurve(x1: number, y1: number, x2: number, y2: number): string {
   return braid({ source: [x1, y1], target: [x2, y2] }) ?? '';
}
// Those that land outside the window (M-7).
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
 * Busy years (`countYears`): on the writing axis the chapters written that year, on the referred axis the references and
 * fulfilments landing that year (a span counts at both ends), counting only what the view draws (code m-4): the chapters
 * after the book filter, their references without the low ones when `hideLow`, and without the prophecy ones when the
 * Prophecies lane draws those (its fulfilments are passed instead, already filtered to the drawn prophecies).
 */
export function axisCounts(chapters: readonly Chapter[], fulfilments: readonly Fulfilment[], options: { prophecyLane?: boolean; hideLow?: boolean } = {}):
   { writing: Map<number, number>; referred: Map<number, number> } {
   const low = (confidence: string | null | undefined) => !!options.hideLow && (confidence === 'low' || confidence === 'unverified');
   const writing = new Map<number, number>(), referred = new Map<number, number>();
   const add = (map: Map<number, number>, year: number | null) => countYears([ year ], map);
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
// A little headroom over the six visible units, including the heavier round labels.
export const AXIS_TICK_GAP = 7;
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
/** What a plate says and where: a selected year (from the axis ticks) or a span's or a place's own text. */
interface PlateText { x: number; anchor: TickAnchor; text: string }
/** A label on a plate. */
export interface Plate extends PlateText {
   key: string; box: [ number, number ]; row: number; color: string; weight: number;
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
/** Box of a plate: the label's box with its anchor, widened by the plate's padding; as wide as the focus's, which is bolder. */
export function plateBox({ x, anchor, text }: PlateText): [ number, number ] {
   const [ lo, hi ] = labelBox({ x, anchor, label: text }, AXIS_FONT, 700);
   return [ lo - PLATE_PAD, hi + PLATE_PAD ];
}
/** The span's label pieces, anchored at its landing (design I-5). */
function spanPieces(when: When, scale: TimeScale, locale: Locale, words: SpanWords): PlateText[] {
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
      const room = textWidth(from + to, AXIS_FONT, 700) + 12 + 4 * PLATE_PAD + PLATE_GAP;
      if (x2 - x1 <= SPAN_ENDS_PX || x2 - x1 < room) return [ { x: (x1 + x2) / 2, anchor: 'middle', text } ];
      return [ { x: x1 + 6, anchor: 'start', text: from }, { x: x2 - 6, anchor: 'end', text: to } ];
   }
   // One end outside the window: one label at the end in view, with an arrow to the other.
   if (x1 !== null) return [ { x: x1 + 6, anchor: 'start', text: text + ' →' } ];
   if (x2 !== null) return [ { x: x2 - 6, anchor: 'end', text: '← ' + text } ];
   const bar = pixels(when, scale);
   return bar ? [ { x: (bar.x1 + bar.x2) / 2, anchor: 'middle', text: '← ' + text + ' →' } ] : [];
}
/**
 * One axis's selected labels (M-4, owner rule 2026-12-09, design I-2/I-3/I-5), chapter by chapter in the items' order, so
 * the plates of a chapter never depend on the ones after it. Its single years are selected ticks of the axis; its spans
 * and place labels then take the lowest of the same reserved rows where they print over nothing; a single year inside a
 * span gives its text up to the span (its mark stays). A label with no free row is left out. Every label sits on a plate.
 *
 * The ordinary labels are the ones at rest (`rest`, from `restingLabels`), less those a row-0 plate covers and those on a
 * selected year or a span's end: a selection changes no other year (owner 2026-12-22). `last`: the plates this gave before;
 * one that is still there keeps its row. `every`: scroll mode.
 */
export function layoutAxis({ ticks, items, rest = ticks, scale, locale, words, every, plateRows = SELECTED_ROWS, last = [] }: {
   ticks: readonly Tick[]; items: readonly AxisItem[]; rest?: readonly AxisTick[]; scale: TimeScale; locale: Locale; words: SpanWords;
   every?: boolean; plateRows?: number; last?: readonly Plate[];
}): AxisLayout {
   const marks: AxisMark[] = [], bars: AxisBar[] = [], plates: Plate[] = [];
   const firstCe = rest.find(tick => tick.zone === 'main' && tick.year > 0 && tick.label)?.x;
   /** The labels at rest that name B.C.E.: a plate over one names the era in its place (review n-7). */
   const named = rest.filter(tick => tick.year <= 0 && tick.label === tickLabel(tick.year, locale, true)).map(tick => labelBox(tick, AXIS_FONT));
   const selectedTick = new Map(ticks.filter(tick => tick.kind === 'selected').map(tick => [ tick.year, tick ]));
   const spanEnds = new Set<number>();
   /** What each item prints; `inside`: the years of a span. */
   const prints: Array<{ item: AxisItem; pieces: PlateText[]; inside?: (year: number) => boolean }> = [];
   for (const item of items) if (item.year !== undefined) {
      const tick = selectedTick.get(item.year);
      if (!tick) continue;
      marks.push({ key: 'y' + tick.year, x: tick.x, color: item.color });
      if (!tick.label) continue;
      // A selected year needs its era in scroll mode or near the change of era, where a bare plate is ambiguous.
      const nearBoundary = tick.year > -100 && tick.year <= 0 && firstCe !== undefined && firstCe - tick.x < ERA_EVERY_PX;
      const piece: PlateText = { x: tick.x, anchor: tick.anchor ?? 'middle', text: tick.label };
      const needsEra = every || nearBoundary || named.some(box => boxesOverlap(plateBox(piece), box, 4));
      if (needsEra && tick.label === tickLabel(tick.year, locale, false)) piece.text = tickLabel(tick.year, locale, true);
      prints.push({ item, pieces: [ piece ] });
   } else if (item.when) {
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
      prints.push({ item, pieces: spanPieces(item.when, scale, locale, words),
         inside: year => (lo === null || year >= Math.round(lo)) && (hi === null || year <= Math.round(hi)) });
   } else if (item.x !== undefined && item.text) {
      marks.push({ key: item.key, x: item.x, color: item.color });
      prints.push({ item, pieces: [ { x: item.x, anchor: 'middle', text: item.text } ] });
   }
   for (const { item, pieces } of prints) {
      const { key, year, chapter, color, weight } = item, boxes = pieces.map(plateBox);
      const printed = (list: readonly Plate[], piece: PlateText) => list.find(p => p.text === piece.text && p.x === piece.x);
      // The same label at the same place prints once, with the look of the last chapter that has it: the focus.
      const same = pieces.flatMap(piece => printed(plates, piece) ?? []);
      if (same.length === pieces.length) {
         for (const plate of same) Object.assign(plate, { color, weight });
         continue;
      }
      // A single year of the same chapter inside a span, under its label, gives its text up (its mark stays).
      if (year !== undefined && prints.some(p => p.item.chapter === chapter && p.inside?.(year)
         && p.pieces.some(piece => boxesOverlap(plateBox(piece), boxes[0], 2)))) continue;
      // The row it had last, else the lowest, where it keeps PLATE_GAP to the others.
      const row = [ printed(last, pieces[0])?.row ?? 0, ...Array(plateRows).keys() ].find(row => row < plateRows
         && !plates.some(p => p.row === row && boxes.some(box => boxesOverlap(box, p.box, PLATE_GAP))));
      if (row !== undefined) plates.push(...pieces.map((piece, i) => ({ ...piece, key: key + '/' + i, box: boxes[i], row, color, weight, year, chapter })));
   }
   const labels = backdropLabels(rest, plates.filter(p => !p.row).map(p => p.box), new Set([ ...spanEnds, ...selectedTick.keys() ]));
   // A plate that names B.C.E. says it for the label after it (CT n-1), except in scroll mode, where it can be off-screen.
   const said = plates.filter(p => !every && !p.row && namedEras(p.text, locale).bce).map(p => labels.find(t => t.label && t.x > p.x));
   return { plates, marks, bars, labels: labels.map(t => t.year <= 0 && said.includes(t) ? { ...t, label: tickLabel(t.year, locale, false) } : t) };
}
/**
 * One axis's year labels at rest, worked out once per zoom and data (review n-3): the ticks, more years where the axis has
 * room (owner 2026-12-10, from `axisFill`), and the era where a reader needs it. A selection only covers some of them
 * (`layoutAxis`; owner 2026-12-22). `every`: scroll mode, the era every ERA_EVERY_PX.
 */
export function restingLabels(ticks: readonly Tick[], locale: Locale, fill: AxisFill & { every: boolean; preserveNotable?: boolean }): AxisTick[] {
   const { every, preserveNotable } = fill;
   const ce = ticks.filter(t => t.zone === 'main' && t.year > 0 && t.label).map(t => t.x);
   // The zoom's fill and the busy years left over, then the era (it may drop a label next to the change of era), then
   // round years in the holes the era opened, with the era where a label there must name it.
   const busy = [...fill.years, ...fill.spare.filter(y => y.kind === 'notable')];
   const yieldsToBusy = (t: Tick) => t.zone === 'main' && t.kind === 'round' && t.year <= 0 && t.label;
   // At compact widths, give every busy year a chance before ordinary round ticks claim their space.
   const backdrop = preserveNotable ? ticks.map(t => yieldsToBusy(t) ? { ...t, label: '' } : t) : ticks;
   const filled = placeFill(backdrop, preserveNotable ? busy.filter(y => y.kind === 'notable') : busy);
   const dressed = placeEra(filled, { every, preserveNotable, locale, ce });
   const era = eraNeeded(dressed.filter(t => t.zone === 'main'), { locale, ce });
   return placeFill(dressed, [...fill.years, ...fill.spare.filter(y => y.kind === 'round')], { hole: fill.bounds, era, locale });
}
/**
 * The ordinary tick labels of an axis under its selected labels: the selected ticks are drawn by the selected layer, a
 * label a row-0 plate covers or on a span's end year is blanked (a tick the fill made goes with it, review n-8).
 */
export function backdropLabels(ticks: readonly AxisTick[], boxes: ReadonlyArray<[ number, number ]>, spanEnds: ReadonlySet<number>,
   gap = 4): AxisTick[] {
   return ticks.filter(tick => tick.kind !== 'selected').flatMap(tick => tick.label && (spanEnds.has(tick.year)
      || boxes.some(b => boxesOverlap(labelBox(tick, AXIS_FONT), b, gap))) ? MAIN_ERA_HOST.giveWay!(tick) ?? [] : tick);
}
/**
 * Fill years on an axis (review n-3): each year that has no label yet and is clear of the other labels goes in; with
 * `hole`, only into a stretch wider than HOLE_PX. `era`: the year must name its era there. A fill year on an unlabelled
 * tick (a minor one) labels that tick, which keeps its mark (review n-5).
 */
export function placeFill(labels: readonly AxisTick[], years: readonly FillYear[], { hole, era, locale }: {
   hole?: readonly [ number, number ]; era?: (x: number) => boolean; locale?: Locale;
} = {}): AxisTick[] {
   const out = [ ...labels ];
   const taken = labels.filter(t => t.label).map(t => ({ x: t.x, box: labelBox(t, AXIS_FONT) }));
   const inHole = (box: [ number, number ]) => {
      let left = hole![0], right = hole![1];
      for (const t of taken) {
         if (t.box[1] <= box[0]) left = Math.max(left, t.box[1]);
         else if (t.box[0] >= box[1]) right = Math.min(right, t.box[0]);
      }
      return right - left > HOLE_PX;
   };
   // In a hole a label may also start or end at its year, 4px from its neighbours, where centred it has no room
   // (design r5-1: "250 B.C.E." before "100 C.E.").
   const anchors: Array<[ TickAnchor, number ]> = hole ? [ [ 'middle', FILL_GAP ], [ 'start', AXIS_TICK_GAP ], [ 'end', AXIS_TICK_GAP ] ] : [ [ 'middle', FILL_GAP ] ];
   for (const year of years) {
      const at = out.findIndex(t => t.year === year.year);
      if (at >= 0 && out[at].label) continue;
      const label = era?.(year.x) && locale ? tickLabel(year.year, locale, true) : year.label;
      for (const [ anchor, gap ] of anchors) {
         const tick: AxisTick = at >= 0 ? { ...out[at], label, anchor, kind: year.kind, fill: true }
            : { x: year.x, year: year.year, label, zone: 'main', anchor, kind: year.kind, fill: true, added: true };
         const box = labelBox(tick, AXIS_FONT);
         if (box[0] < (hole?.[0] ?? -Infinity) || box[1] > (hole?.[1] ?? Infinity)) continue;
         if (!taken.every(t => !boxesOverlap(box, t.box, gap) && Math.abs(t.x - year.x) >= FILL_PITCH)) continue;
         if (hole && !inHole(box)) continue;
         if (at >= 0) out[at] = tick; else out.push(tick);
         taken.push({ x: year.x, box });
         break;
      }
   }
   return out.sort((a, b) => a.x - b.x);
}
/**
 * The era on a Main axis's labels: the one rule, `placeEraLabels`, on the main zone. On the first B.C.E. label, in
 * scroll mode (`every`) again ERA_EVERY_PX past the last one that has it, and next to a C.E. label (`ce`). Only the years
 * the fill added give way to an era.
 */
export function placeEra(sorted: readonly AxisTick[], { every, locale, ce, preserveNotable }: {
   every: boolean; preserveNotable?: boolean; locale: Locale; ce: readonly number[];
}): AxisTick[] {
   return placeEraLabels(sorted, { locale, preserveNotable, preferLate: preserveNotable, font: AXIS_FONT, gap: AXIS_TICK_GAP, repeat: every ? ERA_EVERY_PX : undefined,
      ceAt: ce, host: MAIN_ERA_HOST });
}
/** Main's hooks on the shared era rule: only main-zone ticks, only the years the fill added give way, ticks() kept the era. */
const MAIN_ERA_HOST: EraHost<AxisTick> = {
   keepNamed: true,
   scope: tick => tick.zone === 'main' && !(tick.fill && tick.year > 0),
   yields: tick => !!tick.fill,
   // A label that gives way: a tick the fill made goes with it (review n-8); any other keeps its mark, unlabelled.
   giveWay: tick => tick.added ? null : { ...tick, label: '', anchor: undefined, fill: undefined },
};
/** The single years of one axis's selected items, for `ticks({ selected })`. */
export function axisSelection(items: readonly AxisItem[]): { years: number[] } {
   return { years: [ ...new Set(items.flatMap(item => item.year ?? [])) ] };
}
function landing(when: When | null, scale: TimeScale, base: Omit<AxisItem, 'year' | 'when' | 'x' | 'text'>, locale: Locale): AxisItem | null {
   if (!when) return null;
   if (isSpan(when)) return pixels(when, scale) ? { ...base, when } : null;
   const mid = whenMid(when), x = mid !== null && scale.visible(mid, mid) ? scale.x(mid) : null;
   if (x === null || mid === null) return null;
   // Only an exact or circa year is a selected tick; "before 607", "between 1512 and 459" keep their own words.
   const year = singleYear(when);
   return year !== null ? { ...base, year } : { ...base, x, text: formatDated(when, locale) };
}
/** The years of a picked event or text on its axis, written like a chapter's. */
export function eventYears(event: TimelineEvent, scale: TimeScale, locale: Locale): AxisItem[] {
   const item = landing(event.when, scale, { key: 'event/' + event.id, chapter: event.id, color: 'var(--gilt)', weight: 700 }, locale);
   return item ? [ item ] : [];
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
   const spans: AxisItem[] = [];
   const low = (c: string) => hideLow && (c === 'low' || c === 'unverified');
   const add = (item: AxisItem | null) => { if (item) (item.year === undefined ? spans : referred).push(item); };
   for (const { chapter, mark, color, focus } of lit) {
      const base = { chapter: chapter.id, weight: focus ? 700 : 600, color };
      if (mark && chapter.written) {
         const single = singleYear(chapter.written);
         writing.push(single !== null ? { ...base, key: chapter.id, year: single }
            : { ...base, key: chapter.id, x: mark.x, text: rangeText(chapter.written, locale) });
      }
      const future = (key: string, order: number | null) => {
         if (scale.zoneOpen('future')) add({ ...base, key, x: scale.future(order), text: futureLabel });
      };
      (chapter.refersTo ?? []).forEach((item, i) => {
         if (low(item.confidence)) return;
         const key = chapter.id + '/r' + i;
         if (item.target === 'future') return future(key, null);
         add(landing(item.at, scale, { ...base, key }, locale));
      });
      if (focus) for (const id of chapter.prophecies) for (const f of fulfilments(id)) {
         if (low(f.confidence) || !scale.zoneOpen(f.zoneEnd ?? f.zone)) continue;
         const key = chapter.id + '/' + f.id;
         if (f.future) { future(key, f.order); continue; }
         add(landing(f.when, scale, { ...base, key }, locale));
      }
      referred.push(...spans.splice(0));
   }
   return { writing, referred };
}
