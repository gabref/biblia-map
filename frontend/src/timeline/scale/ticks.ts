import type { Locale } from '../../i18n';
import type { ZoneId } from '../contract';
import { formatYear } from '../format/dates';
import { textWidth } from './packing';

/** `textAnchor` of a tick label: `start` / `end` keep the first and last label inside the chart (X-2). */
export type TickAnchor = 'start' | 'middle' | 'end';
/**
 * A year tick. `label` is '' for a minor tick (drawn 3 px tall, no label) and for a label blanked by a collision.
 * `anchor` is set on every labelled tick; `minor` only on minor ticks (asked for with `{ minor: true }`).
 */
export interface Tick { x: number; year: number; label: string; zone: ZoneId; minor?: boolean; anchor?: TickAnchor }
export interface TickOptions { minor?: boolean }

export const TICK_FONT = 11;
/** Room between two tick labels. */
export const TICK_LABEL_GAP = 8;
/** A zoomed zone shows at most about this many labels, so a wide axis does not turn into a ruler. */
export const MAX_LABELS = 16;
/** Minor ticks closer than this are not drawn. */
export const MINOR_MIN_PX = 6;
export const MAIN_STEPS: readonly number[] = [ 1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000 ];
export const MODERN_STEPS: readonly number[] = [ 5, 10, 20, 25, 50 ];

/**
 * Round years in [a, b] on a step, counted as people read them: a B.C.E. year is 1 − n·step ("600 B.C.E." is −599),
 * a C.E. year is n·step, and year 1 stands in for 0 (there is no year 0). A C.E. multiple closer than step / 2 to
 * year 1 is left out, so 1 C.E. and 2 C.E. never sit side by side.
 */
export function roundYears(a: number, b: number, step: number): number[] {
   const years: number[] = [];
   for (let n = Math.max(1, Math.ceil((1 - b) / step)); 1 - n * step >= a; n++) years.push(1 - n * step);
   years.reverse();
   if (a <= 1 && b >= 1) years.push(1);
   for (let n = Math.max(1, Math.ceil(a / step)); n * step <= b; n++) {
      if (n * step - 1 > step / 2) years.push(n * step);
   }
   return years;
}

/** The first B.C.E. label carries the era ("600 B.C.E."), the next ones are the bare number; C.E. always has it. */
export function tickLabel(year: number, locale: Locale, era: boolean): string {
   return year <= 0 && !era ? String(1 - Math.round(year)) : formatYear(year, locale);
}

export function tickAnchor(x: number, width: number, start: number, end: number): TickAnchor {
   if (x - width / 2 < start) return 'start';
   if (x + width / 2 > end) return 'end';
   return 'middle';
}

/** Horizontal extent of a tick label as drawn with its anchor. */
export function labelBox(tick: Pick<Tick, 'x' | 'label' | 'anchor'>, font = TICK_FONT): [ number, number ] {
   const width = textWidth(tick.label, font);
   if (tick.anchor === 'start') return [ tick.x, tick.x + width ];
   if (tick.anchor === 'end') return [ tick.x - width, tick.x ];
   return [ tick.x - width / 2, tick.x + width / 2 ];
}

/** The number people read: 600 for 600 B.C.E. (−599), 100 for 100 C.E. */
function displayNumber(year: number): number { return Math.abs(Math.round(year <= 0 ? 1 - year : year)); }
function roundness(year: number): number {
   let n = 0;
   for (let y = displayNumber(year); y && y % 10 === 0 && n < 9; y /= 10) n++;
   if (n === 0 && displayNumber(year) % 5 === 0) return 0.5;
   return n;
}

/**
 * Blank tick labels that would collide (boxes with their anchor, `gap` px apart), rounder years first (1000 before
 * 500 before 100), `notable` years before all of them. The label that carries the B.C.E. era is kept first, so the
 * bare numbers after it stay readable. Tick marks are all kept.
 */
export function spaceTickLabels(ticks: readonly Tick[], notable: ReadonlySet<number> = new Set(), font = TICK_FONT, gap = 4): Tick[] {
   const labelled = ticks.map((tick, i) => i).filter(i => ticks[i].label);
   const era = labelled.filter(i => ticks[i].year <= 0).sort((a, b) => ticks[a].x - ticks[b].x)[0];
   const rank = (i: number) => i === era ? 12 : notable.has(ticks[i].year) ? 11 : roundness(ticks[i].year);
   const order = labelled.sort((a, b) => rank(b) - rank(a) || ticks[a].x - ticks[b].x);
   const kept: Array<[ number, number ]> = [], keep = new Set<number>();
   for (const i of order) {
      const [ a, b ] = labelBox(ticks[i], font);
      if (kept.every(([ lo, hi ]) => b + gap <= lo || a >= hi + gap)) { kept.push([ a, b ]); keep.add(i); }
   }
   return ticks.map((tick, i) => keep.has(i) || !tick.label ? tick : { ...tick, label: '' });
}

/** A zone of the axis to put ticks on: years [a, b], labels kept inside [start, end] px. */
export interface TickZone {
   zone: ZoneId; a: number; b: number; start: number; end: number; steps: readonly number[];
   /** Era-weighted full view: ticks start from these years (era boundaries and the two ends of the axis). */
   anchors?: readonly number[];
}

/** Labels `TICK_LABEL_GAP` apart; `room` also wants the marks `minPx` apart. */
function clear(left: Tick, right: Tick): boolean { return labelBox(right)[0] - labelBox(left)[1] >= TICK_LABEL_GAP; }
function room(left: Tick, right: Tick, minPx: number): boolean { return right.x - left.x >= minPx && clear(left, right); }
function allRoom(ticks: readonly Tick[], minPx: number): boolean {
   return ticks.every((tick, i) => !i || room(ticks[i - 1], tick, minPx));
}
function blank(tick: Tick): Tick { return { ...tick, label: '', anchor: undefined }; }

export function buildTicks(zones: readonly TickZone[], x: (year: number) => number | null, minPx: number, locale: Locale,
   options: TickOptions = {}): Tick[] {
   const result: Tick[] = [];
   let eraShown = false;
   /** The one label that carries the B.C.E. era. It is wider: its neighbour gives way rather than the whole step. */
   const eraTicks = new WeakSet<Tick>();
   function make(year: number, spec: TickZone, era: boolean): Tick | null {
      const pixel = x(year);
      if (pixel === null) return null;
      const label = tickLabel(year, locale, era);
      const tick: Tick = { x: pixel, year, zone: spec.zone, label,
         anchor: tickAnchor(pixel, textWidth(label, TICK_FONT), spec.start, spec.end) };
      if (era && year <= 0) eraTicks.add(tick);
      return tick;
   }
   function fits(ticks: readonly Tick[], pitch: number): boolean {
      return ticks.every((tick, i) => !i || (tick.x - ticks[i - 1].x >= pitch && (eraTicks.has(ticks[i - 1]) || clear(ticks[i - 1], tick))));
   }
   function settle(ticks: readonly Tick[]): Tick[] {
      const era = ticks.find(tick => eraTicks.has(tick));
      return era ? ticks.map(tick => tick !== era && tick.label && tick.x > era.x && !clear(era, tick) ? blank(tick) : tick) : [ ...ticks ];
   }
   /** Round ticks on one step, the first B.C.E. one with its era unless a label already has it. */
   function onStep(spec: TickZone, a: number, b: number, step: number, era: boolean): Tick[] {
      const ticks: Tick[] = [];
      for (const year of roundYears(a, b, step)) {
         const tick = make(year, spec, era && year <= 0);
         if (!tick) continue;
         if (year <= 0) era = false;
         ticks.push(tick);
      }
      return ticks;
   }
   function minors(spec: TickZone, a: number, b: number, step: number, majors: readonly Tick[]): Tick[] {
      if (!options.minor) return [];
      const xa = x(a), xb = x(b);
      if (xa === null || xb === null || b <= a) return [];
      const perYear = (xb - xa) / (b - a);
      const minor = [ step / 5, step / 2 ].find(m => Number.isInteger(m) && m >= 1 && m * perYear >= MINOR_MIN_PX);
      if (!minor) return [];
      const ticks: Tick[] = [];
      for (const year of roundYears(a, b, minor)) {
         if (majors.some(tick => Math.abs(tick.year - year) < minor * 0.75)) continue;
         const pixel = x(year);
         if (pixel !== null) ticks.push({ x: pixel, year, zone: spec.zone, label: '', minor: true });
      }
      return ticks;
   }
   /**
    * The smallest step whose labels all have room (marks `minPx` apart, at most `MAX_LABELS` in the zone); else the
    * coarsest, keeping only the labels with room.
    */
   function ladder(spec: TickZone, a: number, b: number): Tick[] {
      const xa = x(a), xb = x(b);
      const span = xa === null || xb === null ? 0 : Math.abs(xb - xa);
      const pitch = Math.max(minPx, span / MAX_LABELS);
      for (const step of spec.steps) {
         if (span && (b - a) / step > span / Math.max(1, pitch) + 1) continue;
         const ticks = onStep(spec, a, b, step, !eraShown);
         if (fits(ticks, pitch)) return [ ...settle(ticks), ...minors(spec, a, b, step, ticks) ];
      }
      const step = spec.steps.at(-1)!, kept: Tick[] = [];
      let label: Tick | null = null;
      for (const tick of onStep(spec, a, b, step, !eraShown)) {
         if (kept.length && tick.x - kept[kept.length - 1].x < minPx) continue;
         if (label && !clear(label, tick)) kept.push(blank(tick));
         else kept.push(label = tick);
      }
      return [ ...kept, ...minors(spec, a, b, step, kept) ];
   }
   /** Era-weighted full view: the era boundaries first, then round years where a gap of 2 × minPx is left. */
   function weighted(spec: TickZone, anchors: readonly number[]): Tick[] {
      let era = !eraShown;
      const made: Tick[] = [];
      for (const year of anchors) {
         const tick = make(year, spec, era && year <= 0);
         if (!tick) continue;
         if (year <= 0) era = false;
         made.push(tick);
      }
      if (made.length < 2) return made;
      const last = made[made.length - 1], kept = [ made[0] ];
      for (const tick of made.slice(1, -1)) {
         if (room(kept[kept.length - 1], tick, minPx) && room(tick, last, minPx)) kept.push(tick);
      }
      kept.push(last);
      const ticks: Tick[] = [];
      kept.forEach((left, i) => {
         ticks.push(left);
         const right = kept[i + 1];
         if (!right || right.x - left.x < 2 * minPx) return;
         for (const step of spec.steps) {
            const fill = onStep(spec, left.year + 1, right.year - 1, step, false)
               .filter(tick => room(left, tick, minPx) && room(tick, right, minPx));
            if (!fill.length || !allRoom(fill, minPx)) continue;
            ticks.push(...fill, ...minors(spec, left.year, right.year, step, [ left, ...fill, right ]));
            return;
         }
      });
      return ticks;
   }
   for (const spec of zones) {
      if (spec.b < spec.a) continue;
      const ticks = spec.anchors && spec.anchors.length > 2 ? weighted(spec, spec.anchors) : ladder(spec, spec.a, spec.b);
      if (ticks.some(tick => tick.label && tick.year <= 0)) eraShown = true;
      result.push(...ticks);
   }
   // Labels of two zones that meet at a narrow gap: the later one gives way.
   let previous: Tick | null = null;
   return result.sort((p, q) => p.x - q.x).map(tick => {
      if (!tick.label) return tick;
      if (previous && previous.zone !== tick.zone && !clear(previous, tick)) return blank(tick);
      previous = tick;
      return tick;
   });
}
