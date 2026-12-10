import type { TimeScale } from './timeScale';
import type { Locale } from '../../i18n';
import type { ZoneId } from '../contract';
import { formatRange, formatYear, formatYearNumber } from '../format/dates';
import { textWidth } from './packing';

/** `textAnchor` of a tick label: `start` / `end` keep the first and last label inside the chart (X-2). */
export type TickAnchor = 'start' | 'middle' | 'end';
/** Why a major tick is there: a selected item's year, a year many entries share, a round year, an era boundary. */
export type TickKind = 'selected' | 'notable' | 'round' | 'era';
/** Rows for selected labels that would print over each other (as the prototype's `landLabel`). */
export const SELECTED_ROWS = 4;
/** Distance between two label rows: a view draws row n `n × TICK_ROW_PX` further from the axis. */
export const TICK_ROW_PX = 14;
/** A span bar on an axis wider than this prints its two years at its two ends instead of one range label on its middle. */
export const SPAN_ENDS_PX = 140;
/**
 * A year tick. `label` is '' for a minor tick (drawn 3 px tall, no label) and for a label blanked by a collision.
 * `anchor` is set on every labelled tick; `minor` only on minor ticks (asked for with `{ minor: true }`).
 */
export interface Tick {
   x: number; year: number; label: string; zone: ZoneId; minor?: boolean; anchor?: TickAnchor;
   /** Set on every major tick `ticks()` returns; minor ticks have none. */
   kind?: TickKind;
   /**
    * Label row, 0 (default, the ordinary tick labels) to `SELECTED_ROWS − 1`. Only selected labels move up a row, when
    * they would print over another selected label; draw row n `n × TICK_ROW_PX` further from the axis. Past the last
    * row the years are merged into one range label ("539–537") on the earlier tick, and the later tick keeps its mark.
    */
   row?: number;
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
    * blanked, and round labels that collide with it give way (their mark stays). Cached by content.
    */
   selected?: readonly number[];
   /**
    * Data-driven years, placed after the selected ones in descending weight while their labels keep the spacing rule at
    * this zoom (zooming in shows more of them). A notable year within half a step of a round tick replaces it.
    * The cache key is the content, computed once per array: pass a new array instead of changing one in place.
    * See `notableFromCounts`.
    */
   notable?: readonly NotableYear[];
   /** A compact full-view axis packs bare B.C.E. years before its host places the era suffixes. */
   deferEra?: boolean;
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
const MAX_LABELS = 16;
/** Minor ticks closer than this are not drawn. */
const MINOR_MIN_PX = 6;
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

const tickWeight = (kind?: TickKind) => kind === 'selected' ? 700 : 400;

/** Horizontal extent of a tick label as drawn with its anchor. */
export function labelBox(tick: Pick<Tick, 'x' | 'label' | 'anchor'> & Partial<Pick<Tick, 'kind'>>,
   font = TICK_FONT, weight = tickWeight(tick.kind)): [ number, number ] {
   const width = textWidth(tick.label, font, weight);
   if (tick.anchor === 'start') return [ tick.x, tick.x + width ];
   if (tick.anchor === 'end') return [ tick.x - width, tick.x ];
   return [ tick.x - width / 2, tick.x + width / 2 ];
}

/**
 * Two label boxes closer than `gap` (or overlapping): the one overlap test of the time axes (ticks, the era, the Main
 * view's plates and fill years), each with its own room between labels.
 */
export function boxesOverlap([ a, b ]: readonly [ number, number ], [ lo, hi ]: readonly [ number, number ], gap: number): boolean {
   return !(b + gap <= lo || a >= hi + gap);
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
         anchor: tickAnchor(pixel, textWidth(label, TICK_FONT, tickWeight(kind)), spec.start, spec.end) };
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
    * ones that collide are blanked, keeping their marks. On compact axes, defer the suffix and let the interior era
    * boundaries compete with notable years before filling the remaining gaps.
    */
   function overlay(spec: TickZone, base: readonly Tick[]): Tick[] {
      const inZone = (year: number) => year >= spec.a && year <= spec.b;
      const selectedYears = [ ...new Set((options.selected ?? []).filter(inZone)) ];
      // A zone without steps (the gap) takes selected years only: every year there sits at the same x.
      const defer = options.deferEra && !every && spec.zone === 'main';
      // Interior era boundaries are exact years too. On the compact axis they compete after busy years, before fill.
      const boundaries = defer ? new Set(spec.anchors?.slice(1, -1)) : new Set<number>();
      const candidates = new Map([...boundaries].map(year => [year, 0]));
      if (spec.steps.length) for (const { year, weight } of options.notable ?? []) {
         if (inZone(year)) candidates.set(year, Math.max(candidates.get(year) ?? -Infinity, weight));
      }
      for (const year of selectedYears) candidates.delete(year);
      const notableYears = [...candidates].sort(([a, wa], [b, wb]) => wb - wa || a - b);
      if (!selectedYears.length && !notableYears.length) return [ ...base ];
      const pitch = zonePitch(spec);
      const majors = base.filter(tick => !tick.minor);
      const selected = selectedYears.map(year => make(year, spec, false, 'selected')).filter((t): t is Tick => t !== null);
      const eras = majors.filter(tick => tick.kind === 'era' && !boundaries.has(tick.year) && !selectedYears.includes(tick.year));
      const placed: Tick[] = [ ...selected, ...eras ];
      const notable: Tick[] = [], weight = new Map<number, number>();
      for (const [year, w] of notableYears) {
         if (eras.some(tick => tick.year === year)) continue;
         const tick = make(year, spec, false, boundaries.has(year) ? 'era' : 'notable');
         // Beside a selected year only minPx and clear labels are asked: the zone's pitch would drop 607 next to a selected
         // 625 that it does not overlap (round 5 re-review m-r5-3).
         if (!tick || !placed.every(p => Math.abs(p.x - tick.x) >= (p.kind === 'selected' ? minPx : pitch)
            && (p.x < tick.x ? clear(p, tick) : clear(tick, p)))) continue;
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
      const rank = (tick: Tick) => tick.kind === 'selected' ? 4 : eras.includes(tick) ? 3 : weight.has(tick.year) ? 2 : 1;
      const order = all.slice().sort((a, b) => rank(b) - rank(a) || ((weight.get(b.year) ?? 0) - (weight.get(a.year) ?? 0))
         || roundness(b.year) - roundness(a.year) || a.x - b.x);
      const selectedInX = all.filter(tick => tick.kind === 'selected');
      const others = order.filter(tick => tick.kind !== 'selected');
      /** Place every label: selected years first on the free row, then the era label, then the rest on row 0. */
      function place(carrier: Tick | undefined): Map<Tick, Tick> {
         const labelOf = (tick: Tick) => tickLabel(tick.year, locale, every || tick === carrier);
         const dress = (tick: Tick, label: string) => ({ ...tick, label,
            anchor: tickAnchor(tick.x, textWidth(label, TICK_FONT, tickWeight(tick.kind)), spec.start, spec.end) });
         const rows: Array<Array<{ tick: Tick; box: [ number, number ]; lo: number; hi: number }>> =
            Array.from({ length: SELECTED_ROWS }, () => []);
         const labelled = new Map<Tick, Tick>();
         const free = (box: [ number, number ], row: number) => rows[row].every(({ box: [ lo, hi ] }) => !boxesOverlap(box, [ lo, hi ], TICK_LABEL_GAP));
         for (const tick of selectedInX) {
            const next = dress(tick, labelOf(tick)), box = labelBox(next);
            const row = rows.findIndex((_, r) => free(box, r));
            if (row >= 0) {
               rows[row].push({ tick, box, lo: tick.year, hi: tick.year });
               labelled.set(tick, { ...next, row });
               continue;
            }
            // Every row is taken: the years join the nearest label of the last row as a range.
            const last = rows[SELECTED_ROWS - 1], into = last[last.length - 1];
            into.lo = Math.min(into.lo, tick.year); into.hi = Math.max(into.hi, tick.year);
            const merged = dress(into.tick, rangeLabel(into.lo, into.hi, every || into.tick === carrier));
            into.box = labelBox(merged);
            labelled.set(into.tick, { ...merged, row: SELECTED_ROWS - 1 });
            labelled.set(tick, { ...blank(tick), row: SELECTED_ROWS - 1 });
         }
         for (const tick of carrier && carrier.kind !== 'selected' ? [ carrier, ...others.filter(t => t !== carrier) ] : others) {
            if (excluded.has(tick)) continue;
            const next = dress(tick, labelOf(tick)), box = labelBox(next);
            if (!free(box, 0)) continue;
            rows[0].push({ tick, box, lo: tick.year, hi: tick.year });
            labelled.set(tick, next);
         }
         return labelled;
      }
      const excluded = new Set<Tick>();
      const finish = (labelled: Map<Tick, Tick>) => [ ...all.map(tick => labelled.get(tick) ?? blank(tick)), ...minorTicks ];
      for (let attempt = 0; attempt < 4; attempt++) {
         // The era goes on the first B.C.E. label; when that label gives way to a selected year, the next one takes it.
         const carrier = defer || every || eraShown ? undefined : all.find(tick => tick.year <= 0 && !excluded.has(tick));
         const labelled = place(carrier);
         if (!carrier || labelled.get(carrier)?.label) return finish(labelled);
         excluded.add(carrier);
      }
      // No era label found room: keep every label as placed, without the era (selected years are never blanked).
      excluded.clear();
      return finish(place(undefined));
   }
   function rangeLabel(lo: number, hi: number, era: boolean): string {
      if (lo === hi) return tickLabel(lo, locale, era);
      return era || hi > 0 ? formatRange(lo, hi, locale) : `${formatYearNumber(lo)}–${formatYearNumber(hi)}`;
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
      let era = !eraShown && !(options.deferEra && !every && spec.zone === 'main');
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
      const base = !spec.steps.length ? [] : spec.anchors && spec.anchors.length > 2 ? weighted(spec, spec.anchors) : ladder(spec, spec.a, spec.b);
      const ticks = overlay(spec, base);
      if (ticks.some(tick => tick.label && tick.year <= 0)) eraShown = true;
      result.push(...ticks);
   }
   // Labels of two zones that meet at a narrow gap. Every label already on a row counts, whatever its zone: a label that
   // is not selected gives way to one placed before it; a selected one takes the first row where no selected label is in
   // the way (ordinary labels there give way to it), and past the last row joins its neighbour as a range.
   const out = result.sort((p, q) => p.x - q.x);
   const rows: number[][] = Array.from({ length: SELECTED_ROWS }, () => []);
   const ranges = new Map<number, [ number, number ]>();
   const hits = (i: number, row: number) => rows[row].filter(k => out[k].label && boxesOverlap(labelBox(out[k]), labelBox(out[i]), TICK_LABEL_GAP));
   out.forEach((tick, i) => {
      if (!tick.label) return;
      const own = tick.row ?? 0;
      if (tick.kind !== 'selected') {
         if (hits(i, own).length) out[i] = blank(tick);
         else rows[own].push(i);
         return;
      }
      const row = [ own, ...rows.keys() ].find(r => hits(i, r).every(k => out[k].kind !== 'selected'));
      if (row !== undefined) {
         for (const k of hits(i, row)) out[k] = blank(out[k]);
         if (row !== own) out[i] = { ...tick, row };
         rows[row].push(i);
         return;
      }
      const last = SELECTED_ROWS - 1, into = hits(i, last).filter(k => out[k].kind === 'selected').pop()!;
      const [ lo, hi ] = ranges.get(into) ?? [ out[into].year, out[into].year ];
      const range: [ number, number ] = [ Math.min(lo, tick.year), Math.max(hi, tick.year) ];
      ranges.set(into, range);
      out[into] = { ...out[into], label: rangeLabel(range[0], range[1], every || !/^[\d–]+$/.test(out[into].label)) };
      out[i] = { ...blank(tick), row: last };
   });
   return out;
}

/** Fill labels sit at least this far apart, centre to centre, so the axis does not turn into a ruler. */
export const FILL_PITCH = 32;
/** No stretch of the main zone wider than this between two labels, where a round year fits (design m-4 follow-up). */
export const HOLE_PX = 44;
export const FILL_GAP = 8;
const FILL_STEPS = [ 1000, 500, 250, 200, 100, 50, 25, 20, 10, 5, 2, 1 ];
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
   const taken = ticks.filter(t => t.label && t.kind !== 'selected').map(t => ({ x: t.x, box: labelBox(t, TICK_FONT) }));
   const has = new Set(ticks.filter(t => t.label).map(t => t.year));
   const out: FillYear[] = [];
   function tryAdd(year: number, kind: FillYear['kind']): boolean {
      if (has.has(year)) return false;
      const x = scale.x(year);
      if (!inMain(x) || !scale.visible(year, year)) return false;
      const label = tickLabel(year, locale, false), width = textWidth(label, TICK_FONT);
      if (x - width / 2 < scale.mainStart || x + width / 2 > scale.mainEnd) return false;
      const box = labelBox({ x, label, anchor: 'middle' }, TICK_FONT);
      if (!taken.every(t => !boxesOverlap(box, t.box, FILL_GAP) && Math.abs(t.x - x) >= FILL_PITCH)) return false;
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
      const label = tickLabel(year, locale, false), width = textWidth(label, TICK_FONT);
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
