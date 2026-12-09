import type { Locale } from '../../i18n';
import type { ZoneId } from '../contract';
import { formatYear, formatYearNumber } from '../format/dates';
import { textWidth } from './packing';

/** `textAnchor` of a tick label: `start` / `end` keep the first and last label inside the chart (X-2). */
export type TickAnchor = 'start' | 'middle' | 'end';
/**
 * A year tick. `label` is '' for a minor tick (drawn 3 px tall, no label) and for a label blanked by a collision.
 * `anchor` is set on every labelled tick; `minor` only on minor ticks (asked for with `{ minor: true }`).
 */
/** Why a major tick is there: a selected item's year, a year many entries share, a round year, an era boundary. */
export type TickKind = 'selected' | 'notable' | 'round' | 'era';
export interface Tick {
   x: number; year: number; label: string; zone: ZoneId; minor?: boolean; anchor?: TickAnchor;
   /** Set on every major tick `ticks()` returns; minor ticks have none. */
   kind?: TickKind;
}
/** A year that deserves a label because many entries are there (chapters written, references landing). */
export interface NotableYear { year: number; weight: number }
export interface TickOptions {
   /** Add minor ticks (no label) at step / 5 or step / 2. */
   minor?: boolean;
   /**
    * Every label carries its era ("600 B.C.E.", "550 B.C.E."), not only the first B.C.E. one; the step is chosen for the
    * wider labels. For scroll mode (< 900 px or a coarse pointer), where the first label scrolls out of view.
    */
   eraOnEvery?: boolean;
   /**
    * Years of what is selected (astronomical): each gets a labelled tick with its exact year ("601", not "600"), is never
    * blanked, and round labels that collide with it give way (their mark stays). Memoise the array: it is the cache key.
    */
   selected?: readonly number[];
   /**
    * Data-driven years, placed after the selected ones in descending weight while their labels keep the spacing rule at
    * this zoom (zooming in shows more of them). A notable year within half a step of a round tick replaces it.
    * Memoise the array: it is the cache key. See `notableFromCounts`.
    */
   notable?: readonly NotableYear[];
}

/** Years with at least `minWeight` entries, heaviest first: the `notable` option of `ticks()`. */
export function notableFromCounts(counts: ReadonlyMap<number, number>, minWeight = 2): NotableYear[] {
   return [ ...counts ].filter(([ , weight ]) => weight >= minWeight).map(([ year, weight ]) => ({ year, weight }))
      .sort((a, b) => b.weight - a.weight || a.year - b.year);
}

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
   return year <= 0 && !era ? formatYearNumber(year) : formatYear(year, locale);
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
export function spaceTickLabels(ticks: readonly Tick[], notable: ReadonlySet<number> = new Set(), font = TICK_FONT, gap = TICK_LABEL_GAP): Tick[] {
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
   const every = !!options.eraOnEvery;
   function make(year: number, spec: TickZone, era: boolean, kind: TickKind): Tick | null {
      const pixel = x(year);
      if (pixel === null || !Number.isFinite(pixel)) return null;
      const label = tickLabel(year, locale, era || every);
      const tick: Tick = { x: pixel, year, zone: spec.zone, label, kind,
         anchor: tickAnchor(pixel, textWidth(label, TICK_FONT), spec.start, spec.end) };
      if (era && !every && year <= 0) eraTicks.add(tick);
      return tick;
   }
   function zonePitch(spec: TickZone): number {
      const xa = x(spec.a), xb = x(spec.b);
      const span = xa === null || xb === null || !Number.isFinite(xb - xa) ? 0 : Math.abs(xb - xa);
      return Math.max(minPx, span / MAX_LABELS);
   }
   /**
    * Selected and notable years on top of the round ticks of a zone. Selected years always keep their label; notable years
    * go in by weight while their labels have room at this zoom; a notable year replaces the round tick within half a step
    * of it; then every label is placed again by priority (selected, the era label, era boundaries, notable, round) and the
    * ones that collide are blanked, keeping their marks.
    */
   function overlay(spec: TickZone, base: readonly Tick[]): Tick[] {
      const inZone = (year: number) => year >= spec.a && year <= spec.b;
      const selectedYears = [ ...new Set((options.selected ?? []).filter(inZone)) ];
      const notableYears = (options.notable ?? []).filter(n => inZone(n.year) && !selectedYears.includes(n.year))
         .slice().sort((a, b) => b.weight - a.weight || a.year - b.year);
      if (!selectedYears.length && !notableYears.length) return [ ...base ];
      const pitch = zonePitch(spec);
      const majors = base.filter(tick => !tick.minor);
      const selected = selectedYears.map(year => make(year, spec, false, 'selected')).filter((t): t is Tick => t !== null);
      const eras = majors.filter(tick => tick.kind === 'era' && !selectedYears.includes(tick.year));
      const placed: Tick[] = [ ...selected, ...eras ];
      const notable: Tick[] = [], weight = new Map<number, number>();
      for (const { year, weight: w } of notableYears) {
         if (eras.some(tick => tick.year === year)) continue;
         const tick = make(year, spec, false, 'notable');
         if (!tick || !placed.every(p => Math.abs(p.x - tick.x) >= pitch && (p.x < tick.x ? clear(p, tick) : clear(tick, p)))) continue;
         placed.push(tick); notable.push(tick); weight.set(year, w);
      }
      const rounds = majors.filter(tick => tick.kind === 'round');
      const kept = rounds.filter((tick, i) => {
         const near = [ rounds[i - 1], rounds[i + 1] ].filter(Boolean).map(n => Math.abs(n.year - tick.year));
         const step = near.length ? Math.min(...near) : spec.b - spec.a;
         return !selectedYears.includes(tick.year) && !notable.some(n => Math.abs(n.year - tick.year) < step / 2 || n.year === tick.year);
      });
      const shown = new Set([ ...selected, ...eras, ...notable, ...kept ].map(tick => tick.year));
      const minorTicks = base.filter(tick => tick.minor && !shown.has(tick.year));
      const all = [ ...selected, ...eras, ...notable, ...kept ].sort((a, b) => a.x - b.x);
      const rank = (tick: Tick) => tick.kind === 'selected' ? 4 : tick.kind === 'era' ? 3 : tick.kind === 'notable' ? 2 : 1;
      const order = all.slice().sort((a, b) => rank(b) - rank(a) || (a.kind === 'notable' ? weight.get(b.year)! - weight.get(a.year)! : 0)
         || roundness(b.year) - roundness(a.year) || a.x - b.x);
      const excluded = new Set<Tick>();
      for (let attempt = 0; attempt < 4; attempt++) {
         // The era goes on the first B.C.E. label, which is placed right after the selected years.
         const carrier = every || eraShown ? undefined : all.find(tick => tick.year <= 0 && !excluded.has(tick));
         const labelOf = (tick: Tick) => tickLabel(tick.year, locale, every || tick === carrier);
         const boxes: Array<[ number, number ]> = [], labelled = new Map<Tick, Tick>();
         for (const tick of carrier ? [ ...order.filter(t => t.kind === 'selected' && t !== carrier), carrier, ...order.filter(t => t.kind !== 'selected' && t !== carrier) ] : order) {
            if (excluded.has(tick)) continue;
            const label = labelOf(tick);
            const next = { ...tick, label, anchor: tickAnchor(tick.x, textWidth(label, TICK_FONT), spec.start, spec.end) };
            const [ a, b ] = labelBox(next);
            if (tick.kind !== 'selected' && !boxes.every(([ lo, hi ]) => b + TICK_LABEL_GAP <= lo || a >= hi + TICK_LABEL_GAP)) continue;
            boxes.push([ a, b ]);
            labelled.set(tick, next);
         }
         if (carrier && !labelled.has(carrier)) { excluded.add(carrier); continue; }
         return [ ...all.map(tick => labelled.get(tick) ?? blank(tick)), ...minorTicks ];
      }
      return [ ...all.map(blank), ...minorTicks ];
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
         const tick = make(year, spec, era && year <= 0, 'round');
         if (!tick) continue;
         if (year <= 0) era = false;
         ticks.push(tick);
      }
      return ticks;
   }
   function minors(spec: TickZone, a: number, b: number, step: number, majors: readonly Tick[]): Tick[] {
      if (!options.minor) return [];
      const xa = x(a), xb = x(b);
      if (xa === null || xb === null || b <= a || !Number.isFinite(xb - xa)) return [];
      const perYear = (xb - xa) / (b - a);
      const minor = [ step / 5, step / 2 ].find(m => Number.isInteger(m) && m >= 1 && m * perYear >= MINOR_MIN_PX);
      if (!minor) return [];
      const ticks: Tick[] = [];
      for (const year of roundYears(a, b, minor)) {
         if (majors.some(tick => Math.abs(tick.year - year) < minor * 0.75)) continue;
         const pixel = x(year);
         if (pixel !== null && Number.isFinite(pixel)) ticks.push({ x: pixel, year, zone: spec.zone, label: '', minor: true });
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
   /**
    * Era-weighted full view: the era boundaries first (`minPx` apart), then round years where a gap of 2 × pitch is left;
    * fills keep the `MAX_LABELS` pitch, so a wide scale (the spiral) does not fill up with 20- and 25-year steps.
    */
   function weighted(spec: TickZone, anchors: readonly number[]): Tick[] {
      let era = !eraShown;
      const made: Tick[] = [];
      for (const year of anchors) {
         const tick = make(year, spec, era && year <= 0, 'era');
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
      const pitch = Math.max(minPx, (last.x - made[0].x) / MAX_LABELS);
      const ticks: Tick[] = [];
      kept.forEach((left, i) => {
         ticks.push(left);
         const right = kept[i + 1];
         if (!right || right.x - left.x < 2 * pitch) return;
         for (const step of spec.steps) {
            // Too many years for the room: skip before building a candidate per year.
            if ((right.year - left.year) / step > (right.x - left.x) / pitch + 1) continue;
            const fill = onStep(spec, left.year + 1, right.year - 1, step, false)
               .filter(tick => room(left, tick, pitch) && room(tick, right, pitch));
            if (!fill.length || !allRoom(fill, pitch)) continue;
            ticks.push(...fill, ...minors(spec, left.year, right.year, step, [ left, ...fill, right ]));
            return;
         }
      });
      return ticks;
   }
   for (const spec of zones) {
      if (spec.b < spec.a) continue;
      const ticks = overlay(spec, spec.anchors && spec.anchors.length > 2 ? weighted(spec, spec.anchors) : ladder(spec, spec.a, spec.b));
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
