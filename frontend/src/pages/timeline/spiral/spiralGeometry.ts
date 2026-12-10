import type { Chapter, Person, TimelineEvent } from '../../../timeline/contract';
import type { TimelineStore } from '../../../timeline/data/store';
import { chapterColor } from '../../../timeline/format/colors';
import { edgeKnown, whenBounds, whenMid } from '../../../timeline/format/dates';
import { beeswarm, createLabelBoxes, createRowPacker } from '../../../timeline/scale/packing';
import { createTimeScale } from '../../../timeline/scale/timeScale';
import { notableFromCounts, tickLabel } from '../../../timeline/scale/ticks';
import type { Locale } from '../../../i18n';

export const SPIRAL = { W: 860, H: 800, CX: 430, CY: 420, R0: 50, R1: 310, TURNS: 2.5, SLOTS: 7 } as const;

export function spiralT(year: number | null, main: (year: number) => number): number | null {
   if (year === null) return null;
   if (year <= 100) return main(year);
   if (year < 1870) return 1 + 0.03 * (year - 100) / 1770;
   return 1.03 + 0.08 * (Math.min(2050, year) - 1870) / 180;
}

export function spiralFutureT(order: number | null, slots = Math.max(SPIRAL.SLOTS, order ?? 0)): number {
   const slot = order === null ? slots : order - 1;
   return 1.11 + 0.06 * (slot + 0.7) / (slots + 1.4);
}

export function spiralPoint(t: number, offset = 0): [ number, number ] {
   const radius = SPIRAL.R0 + (SPIRAL.R1 - SPIRAL.R0) * t + offset;
   const angle = -Math.PI / 2 + 2 * Math.PI * SPIRAL.TURNS * (t - 1);
   return [ SPIRAL.CX + radius * Math.cos(angle), SPIRAL.CY + radius * Math.sin(angle) ];
}

export function spiralArc(t1: number, t2: number, offset = 0): string {
   const steps = Math.max(2, Math.ceil((t2 - t1) * SPIRAL.TURNS * 90));
   const points: string[] = [];
   for (let i = 0; i <= steps; i++) {
      const [x, y] = spiralPoint(t1 + (t2 - t1) * i / steps, offset);
      points.push((i === 0 ? 'M' : 'L') + x.toFixed(2) + ' ' + y.toFixed(2));
   }
   return points.join(' ');
}

export function createHitGrid<T>(cell: number) {
   const buckets = new Map<string, Array<{ x: number; y: number; item: T }>>();
   return {
      add(x: number, y: number, item: T): void {
         const key = [ Math.floor(x / cell), Math.floor(y / cell) ].join(',');
         const bucket = buckets.get(key);
         const point = { x, y, item };
         if (bucket) bucket.push(point);
         else buckets.set(key, [point]);
      },
      nearest(x: number, y: number, radius: number): T | null {
         let best = radius * radius, hit: T | null = null;
         for (let col = Math.floor((x - radius) / cell); col <= Math.floor((x + radius) / cell); col++) {
            for (let row = Math.floor((y - radius) / cell); row <= Math.floor((y + radius) / cell); row++) {
               for (const point of buckets.get([col, row].join(',')) ?? []) {
                  const distance = (x - point.x) ** 2 + (y - point.y) ** 2;
                  if (distance <= best) { best = distance; hit = point.item; }
               }
            }
         }
         return hit;
      },
   };
}

/** Modern years labelled on the spiral besides the ticks of the main axis (prototype). */
export const SPIRAL_MODERN_YEARS = [ 1914, 2000 ] as const;
/**
 * Year labels on the spine, in order (`spiralTickYears`: round tick years, S-1, then 1914 and 2000). `place` draws a label if it has room
 * and says whether it did. The era rule of the time axes (X-1, final review I-2): the first B.C.E. label that is drawn
 * carries the era ("3000 B.C.E."), and so does the B.C.E. label nearest C.E. (design r4-1, review n-7: "986 · 460 · 61 C.E."
 * read as if 460 could be C.E.); the B.C.E. ones between are the bare number; C.E. labels always carry it. The label
 * nearest C.E. is placed first: when it has no room with its era it is left out and the one before it takes the era.
 * Along the spine "near" C.E. is not a screen distance, so only that one label is dressed for it.
 */
export function spiralYearLabels(years: readonly number[], locale: Locale, place: (year: number, text: string) => boolean): void {
   // The years tried for the label nearest C.E.: the one drawn with its era, and the ones after it left out.
   const done = new Set<number>();
   if (years.some(year => year > 0)) {
      for (const year of years.filter(year => year <= 0).sort((a, b) => b - a).slice(0, 8)) {
         done.add(year);
         if (place(year, tickLabel(year, locale, true))) break;
      }
   }
   let era = true;
   for (const year of years) {
      if (done.has(year)) continue;
      // A one-digit B.C.E. year keeps its era: a bare "2" reads as a chord number (review m-7).
      if (place(year, tickLabel(year, locale, era || (year <= 0 && 1 - year < 10))) && year <= 0) era = false;
   }
}
/** Chapters written and events per year (rounded): the spiral's notable years (owner rule 2026-12-09). */
export function spiralYearCounts(years: Iterable<number>): Map<number, number> {
   const counts = new Map<number, number>();
   for (const year of years) {
      const y = Math.round(year);
      counts.set(y, (counts.get(y) ?? 0) + 1);
   }
   return counts;
}

/** Short ticks across the spine (prototype `seg(t, −4, 4)`), one per year label, as one path. */
export function spineTicks(times: readonly number[], half = 4): string {
   const f = (n: number) => n.toFixed(1);
   return times.map(t => {
      const [ x1, y1 ] = spiralPoint(t, -half), [ x2, y2 ] = spiralPoint(t, half);
      return `M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}`;
   }).join('');
}
/** The year ticks of the spiral: the labelled ticks of the main axis, then 1914 and 2000. */
export function spiralTickYears(ticks: ReadonlyArray<{ year: number; label: string }>): number[] {
   return [ ...ticks.filter(tick => tick.label).map(tick => tick.year), ...SPIRAL_MODERN_YEARS ];
}

export interface SpiralEra {
   event: TimelineEvent; lo: number; hi: number; chapters: Chapter[]; books: Map<number, number>;
}

const turnAngle = Math.PI * 2 * SPIRAL.TURNS;
const radialGrowth = SPIRAL.R1 - SPIRAL.R0;
// Pack neighbours by distance along the spine so adjacent turns use the same dot spacing.
function lengthAt(t: number): number {
   return turnAngle * (SPIRAL.R0 * t + radialGrowth * t * t / 2);
}
function tAtLength(length: number): number {
   return (Math.sqrt(SPIRAL.R0 ** 2 + 2 * radialGrowth * Math.max(0, length) / turnAngle) - SPIRAL.R0) / radialGrowth;
}

function markPath(chapter: Chapter, point: [number, number]): string {
   const [x, y] = point.map(n => Number(n.toFixed(2)));
   if (chapter.writtenFrom === 'book') return `M${x - 1.8},${y}a1.8,1.8 0 1,0 3.6,0a1.8,1.8 0 1,0 -3.6,0z`;
   const square = `M${x - 2.4},${y - 2.4}h4.8v4.8h-4.8z`;
   return chapter.writtenFrom === 'composed' ? square + `M${x - 1.3},${y - 1.3}v2.6h2.6v-2.6z` : square;
}

function activityBounds(person: Person) {
   const years = [person.born, person.died, ...person.periods.map(p => p.when)]
      .flatMap(when => Object.values(whenBounds(when))).filter((y): y is number => y !== null);
   if (!years.length) return null;
   return { lo: person.born?.lo ?? Math.min(...years), hi: person.died?.hi ?? Math.max(...years) };
}

export function layoutSpiral(store: TimelineStore) {
   const eras: SpiralEra[] = store.eras().filter(e => e.importance !== 'minor').flatMap(event => {
      const { lo, hi } = whenBounds(event.when);
      return lo === null || hi === null ? [] : [{ event, lo, hi, chapters: [], books: new Map() }];
   });
   const scale = createTimeScale({ axis: store.core().axis, x0: 0, width: lengthAt(1), widths: { gap: 0, modern: 0, future: 0 }, window: null, eras });
   const time = (year: number) => spiralT(year, y => Math.max(0, Math.min(1, scale.x(y)! / scale.mainEnd)))!;
   const eraByChapter = new Map<string, SpiralEra>();
   const chapters = store.chapters().flatMap(chapter => {
      const year = whenMid(chapter.written);
      if (year === null) return [];
      const era = eras.find(e => e.lo <= year && year <= e.hi);
      if (era) {
         eraByChapter.set(chapter.id, era);
         era.chapters.push(chapter);
         era.books.set(chapter.book, (era.books.get(chapter.book) ?? 0) + 1);
      }
      return [{ chapter, length: lengthAt(time(year)) }];
   });

   const swarm = beeswarm(chapters.map(c => c.length), 5, 5);
   const grid = createHitGrid<Chapter>(8);
   const positions = new Map<string, [number, number]>();
   const paths = new Map<string, string>();
   const bookTimes = new Map<number, number[]>(), bookRims = new Map<number, number>();
   chapters.forEach(({ chapter }, i) => {
      const t = tAtLength(swarm[i].x);
      const point = spiralPoint(t, 8 + swarm[i].row * 5.2);
      bookRims.set(chapter.book, Math.max(bookRims.get(chapter.book) ?? 0, 8 + swarm[i].row * 5.2));
      grid.add(...point, chapter);
      positions.set(chapter.id, point);
      const color = chapterColor(chapter.book);
      paths.set(color, (paths.get(color) ?? '') + markPath(chapter, point));
      const times = bookTimes.get(chapter.book);
      if (times) times.push(t);
      else bookTimes.set(chapter.book, [t]);
   });
   const books = Array.from(bookTimes, ([book, times]) => ({
      book, count: times.length, t: times.sort((a, b) => a - b)[Math.floor(times.length / 2)],
      /** How far out from the spine the book's dots reach: its name goes beyond them (design re-review m-10). */
      rim: bookRims.get(book) ?? 8,
   })).sort((a, b) => b.count - a.count);
   const events = store.events().filter(e => e.kind === 'event' && e.importance !== 'minor').flatMap(event => {
      const year = whenMid(event.when);
      return year === null ? [] : [{ event, year, point: spiralPoint(time(year)) }];
   }).sort((a, b) => a.year - b.year);

   const people = store.people().filter(p => p.importance !== 'minor').flatMap(person => {
      const bounds = activityBounds(person);
      return bounds ? [{ person, ...bounds }] : [];
   }).sort((a, b) => Number(b.person.importance === 'major') - Number(a.person.importance === 'major') || a.lo - b.lo);
   const packer = createRowPacker();
   const arcs = people.flatMap(({ person, lo, hi }) => {
      const start = lengthAt(time(lo)), end = Math.max(start + 4, lengthAt(time(hi)));
      const row = packer.place(start - 6, end + 6, 3, 4);
      if (row === -1) return [];
      const offset = 33 + row * 5;
      const t1 = tAtLength(start), t2 = tAtLength(end);
      const edges = [ { length: start, sign: -1, known: edgeKnown(person.born) }, { length: end, sign: 1, known: edgeKnown(person.died) } ]
         .flatMap(({ length, sign, known }) => {
            const t = tAtLength(length);
            if (known) return [{ d: `M${spiralPoint(t, offset - 2.5)}L${spiralPoint(t, offset + 2.5)}`, opacity: 1 }];
            return [0, 1, 2].map(i => {
               const a = tAtLength(length + sign * i * 3), b = tAtLength(length + sign * (i + 1) * 3);
               return { d: spiralArc(Math.min(a, b), Math.max(a, b), offset), opacity: 0.6 - 0.2 * i };
            });
         });
      return [{ person, d: spiralArc(t1, t2, offset), edges }];
   });
   let futureSlots: number = SPIRAL.SLOTS;
   for (const prophecy of store.prophecies()) {
      for (const fulfilment of prophecy.fulfilments) {
         if (fulfilment.future && fulfilment.order !== null) futureSlots = Math.max(futureSlots, fulfilment.order);
      }
   }
   const future = (order: number | null) => spiralFutureT(order, futureSlots);
   // Years with many chapters written or events: labelled before round years on the spine.
   const notable = notableFromCounts(spiralYearCounts([ ...chapters.map(({ chapter }) => whenMid(chapter.written)!), ...events.map(e => e.year) ]));
   return { eras, eraByChapter, scale, time, future, positions, paths, books, grid, events, people, arcs, notable };
}

export type SpiralLayout = ReturnType<typeof layoutSpiral>;

export function chapterFulfilments(layout: SpiralLayout, store: TimelineStore, chapter?: Chapter) {
   const times = new Set<number>();
   if (!chapter?.prophecies.length) return times;
   // Tagged chapter references are available even before the prophecy file is cached.
   for (const ref of chapter.refersTo ?? []) {
      const year = whenMid(ref.at);
      if (ref.prophecy && chapter.prophecies.includes(ref.prophecy) && year !== null) times.add(layout.time(year));
   }
   for (const id of chapter.prophecies) {
      const entry = store.get(id);
      if (entry?.kind !== 'prophecy') continue;
      for (const fulfilment of entry.row.fulfilments) {
         const year = whenMid(fulfilment.when);
         if (fulfilment.future) times.add(layout.future(fulfilment.order));
         else if (year !== null) times.add(layout.time(year));
      }
   }
   return times;
}

export function referenceChords(layout: SpiralLayout, chapter: Chapter | undefined) {
   const start = chapter && layout.positions.get(chapter.id);
   if (!start || !chapter?.refersTo) return [];
   const boxes = createLabelBoxes();
   return chapter.refersTo.flatMap((ref, i) => {
      const year = whenMid(ref.at);
      if (ref.target !== 'future' && year === null) return [];
      const t = year === null ? layout.future(null) : layout.time(year);
      const end = spiralPoint(t);
      let label = end;
      // Keep every chord anchored to its date. Stagger only the numbered badges.
      for (let step = 1; !boxes.fits(label[0] - 8, label[1] - 8, 16, 16, 1); step++) {
         const offset = Math.ceil(step / 2) * 18 * (step % 2 ? 1 : -1);
         label = spiralPoint(t, offset);
      }
      const cx = (start[0] + end[0]) * 0.225 + SPIRAL.CX * 0.55;
      const cy = (start[1] + end[1]) * 0.225 + SPIRAL.CY * 0.55;
      return [{ n: i + 1, path: `M${start}Q${cx},${cy} ${end}`, end, label, forward: ref.forward }];
   });
}
