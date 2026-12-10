import { linkVertical } from 'd3-shape';
import type { Axis, Chapter, Fulfilment, FulfilmentKind, Instant, Prophecy, When } from '../../../timeline/contract';
import { countYears, isSpan, singleYear, whenBounds, whenMid } from '../../../timeline/format/dates';
import { textWidth } from '../../../timeline/scale/packing';
import { clampWindow, zoomWindow } from '../../../timeline/scale/windows';
import type { EraSpan, Tick, TimeScale, ZoneWidths } from '../../../timeline/scale/timeScale';
import { boxesOverlap, labelBox, roundYears, SPAN_ENDS_PX, TICK_FONT, tickAnchor, type TickAnchor } from '../../../timeline/scale/ticks';
import { ERA_EVERY_PX, namedEras, placeEraLabels } from '../../../timeline/scale/eraLabels';
import type { Locale } from '../../../i18n';

export const FAN = { W: 1100, X0: 20, AW: 1070, GAP: 40, MODERN: 200, FUTURE: 140,
   FOLDED: 9, FOLDED_ONE: 14, Y_ORIGIN: 74, Y_LAND: 284, CHAIN_TOP: 46, CHAIN_ROW: 18 } as const;
export const BAND = { W: 1100, H: 330, GUTTER: 150, BW: 880, BY: 26, BH: 26, FY: 86, FHT: 226 } as const;
/** The band's width in a drawing `viewWidth` wide (font-aware layout): the book gutter keeps its 150 units. */
export function bandWidth(viewWidth: number): number { return BAND.BW - (BAND.W - viewWidth); }
export type Mode = 'fan' | 'conv';
export type Hit = { prophecy: Prophecy; fulfilment: Fulfilment };
export type ChartWindow = [number, number];

export function fanWidths(modern: number, future: number): ZoneWidths {
   const folded = modern || future ? FAN.FOLDED_ONE : FAN.FOLDED;
   return { gap: modern || future ? FAN.GAP : 0, modern: modern || folded, future: future || folded };
}

/** `rows`: extra label rows under the axis (selected years on rows 2 and 3 push the chain rows down). */
export function fanHeight(mode: Mode, fulfilments: number, rows = 0): number {
   return FAN.Y_LAND + (mode === 'conv' ? 66 : FAN.CHAIN_TOP + rows + 6 + fulfilments * FAN.CHAIN_ROW);
}
/** Room the selected labels' rows need under the axis beyond the two the chain rows already leave (rows 0–1). */
export function axisRowsExtra(ticks: ReadonlyArray<{ row?: number }>, rowPx: number): number {
   return Math.max(0, Math.max(0, ...ticks.map(tick => tick.row ?? 0)) - 1) * rowPx;
}

export function landingYear(f: Fulfilment): number | null {
   const { lo, hi } = whenBounds(f.when);
   if (f.zoneEnd) return hi;
   if (lo !== null || hi !== null) return lo ?? hi;
   // An open period can have a qualified endpoint as its only known year.
   return f.when && 'from' in f.when ? f.when.from?.hi ?? f.when.to?.lo ?? null : null;
}

export function convergenceYears(prophecies: readonly Prophecy[]): number[] {
   const counts = landingCounts(prophecies);
   return [...counts.keys()].filter(y => counts.get(y)! >= 2).sort((a, b) => a - b);
}

const styles = {
   literal: { width: 1.6, dash: 'none', glyph: 'dot' },
   partial: { width: 1.1, dash: 'none', glyph: 'ring' },
   major: { width: 2.2, dash: 'none', glyph: 'big' },
   type: { width: 1.2, dash: '4 3', glyph: 'diamondOpen' },
   antitype: { width: 1.6, dash: 'none', glyph: 'diamond' },
} as const;
export function fulfilmentStyle(kind: FulfilmentKind) { return styles[kind]; }

export function bandPoint(index: number, written: When | null, window: ChartWindow, main: (year: number) => number, bw: number = BAND.BW): [number, number] | null {
   const year = whenMid(written);
   if (year === null) return null;
   return [BAND.GUTTER + (index - window[0]) / (window[1] - window[0]) * bw, BAND.FY + main(year) * BAND.FHT];
}

export function landingX(f: Fulfilment, scale: TimeScale): number | null {
   if (f.future) return scale.future(f.order);
   const year = landingYear(f);
   if (year === null) return null;
   if ((f.zoneEnd ?? f.zone) === 'gap') return (scale.mainEnd + scale.gapEnd) / 2;
   return scale.x(year);
}

const curve = linkVertical();
export function fanMarks(hits: readonly Hit[], mode: Mode, scale: TimeScale, widths: ZoneWidths, rows = 0) {
   const columns = Math.max(1, Math.ceil(hits.length / 3));
   const spacing = Math.min(12, (scale.end - scale.mainStart - 12) / columns);
   return hits.map(({ prophecy, fulfilment }, index) => {
      const zone = fulfilment.zoneEnd ?? fulfilment.zone;
      const folded = (zone === 'modern' || zone === 'future') && widths[zone] === 0;
      const rawX = landingX(fulfilment, scale);
      const visible = zone === 'main' ? rawX !== null && scale.inMain(rawX) : widths[zone] > 0;
      const strip = zone === 'modern' ? (scale.gapEnd + scale.modernEnd) / 2 : (scale.modernEnd + scale.end) / 2;
      const x = folded ? strip : visible ? rawX : null;
      const spokenYear = whenMid(prophecy.spoken);
      const origin = spokenYear === null ? null : scale.x(spokenYear);
      // The curves meet at the chosen year. Each hit has its own mark directly below the axis.
      const gridWidth = (columns - 1) * spacing;
      const gridLeft = Math.max(scale.mainStart + 6, Math.min(scale.end - gridWidth - 6, (x ?? 0) - gridWidth / 2));
      const glyphX = folded ? null : x !== null && mode === 'conv' ? gridLeft + (index % columns) * spacing : x;
      const y = mode === 'conv' ? FAN.Y_LAND + 34 + Math.floor(index / columns) * 12 : FAN.Y_LAND;
      const path = x !== null && origin !== null ? curve({
         source: [Math.min(scale.mainEnd, Math.max(scale.mainStart, origin)), FAN.Y_ORIGIN + 6], target: [x, mode === 'conv' ? FAN.Y_LAND : y - 5],
      }) : null;
      return { prophecy, fulfilment, x, folded, glyphX, y, path, rowY: FAN.Y_LAND + FAN.CHAIN_TOP + rows + index * FAN.CHAIN_ROW };
   });
}

// Split the period at the break even when an endpoint lies outside the visible main window.
export function spanPieces(f: Fulfilment, scale: TimeScale, widths: ZoneWidths) {
   if (!f.when || !('from' in f.when)) return [];
   const { lo, hi } = whenBounds(f.when);
   const endZone = f.zoneEnd ?? f.zone;
   function edge(year: number | null, zone: Fulfilment['zone'], start: boolean) {
      if (zone === 'gap') return (scale.mainEnd + scale.gapEnd) / 2;
      if (zone === 'modern') {
         if (!widths.modern) return scale.gapEnd;
         return year === null ? (start ? scale.gapEnd : scale.modernEnd) : scale.x(year)!;
      }
      const x = year === null ? (start ? scale.mainStart : scale.mainEnd) : scale.x(year)!;
      return Math.max(scale.mainStart, Math.min(scale.mainEnd, x));
   }
   const a = edge(lo, f.zone, true), b = edge(hi, endZone, false);
   return [
      { a, b: Math.min(b, scale.mainEnd), gap: false },
      { a: Math.max(a, scale.mainEnd), b: Math.min(b, scale.gapEnd), gap: true },
      { a: Math.max(a, scale.gapEnd), b, gap: false },
   ].filter(piece => piece.b > piece.a);
}

export function bandDateWindow(visible: readonly Chapter[], eras: readonly EraSpan[], axis: Axis): ChartWindow | null {
   const years = visible.map(ch => whenMid(ch.written)).filter(year => year !== null);
   if (!years.length) return null;
   const first = Math.min(...years), last = Math.max(...years);
   let start = first - 15, end = last + 15;
   for (const era of eras) {
      if (era.lo <= first && first <= era.hi) start = era.lo;
      if (era.lo <= last && last <= era.hi) end = era.hi;
   }
   start = Math.max(axis.start, start);
   end = Math.min(axis.end, end);
   return start < end ? [start, end] : null;
}

export function bandLayout(visible: readonly Chapter[], window: ChartWindow, main: (year: number) => number, bw: number = BAND.BW) {
   const [start, end] = window;
   const span = end - start;
   const step = bw / Math.max(1, span);
   const columns: { ch: Chapter; x: number; width: number }[] = [];
   const marks = visible.map((ch, i) => {
      const x = BAND.GUTTER + (start + i - start) * step;
      const width = step;
      const previous = columns.at(-1);
      if (previous?.ch.book === ch.book) previous.width += width;
      else columns.push({ ch, x, width });
      return { ch, x, width, point: bandPoint(start + i, ch.written, window, main, bw) };
   });
   return { columns, marks };
}

/** Fan axis: ticks at least this far apart (P-1, as the prototype's `TL.ticks(ax, 30)`). */
export const FAN_TICK_MIN_PX = 30;
/** A bold label is a little wider than `textWidth` measures for regular text. */
// Periods in era suffixes are appreciably narrower than a typical letter, even in bold.
function rangeWidth(text: string): number {
   const letters = text.replaceAll('.', '');
   return textWidth(letters, TICK_FONT) * 1.08 + (text.length - letters.length) * TICK_FONT * 0.22;
}
/**
 * A range landing of the selected prophecy, as a bar on the axis between `a` and `b` (main zone only): a period
 * (from/to) or, `uncertain`, a "between" date, which is never shown as one exact year (PM ruling).
 */
export interface AxisSpan { lo: number; hi: number; a: number; b: number; wide: boolean; uncertain?: boolean }
export interface RangeLabel { x: number; text: string; anchor: TickAnchor; row: number; uncertain?: boolean }
/** Label rows under the axis (as Track A's `SELECTED_ROWS`). */
const RANGE_ROWS = 4;
// Leave extra room for the bold range. Its rendered width can exceed the text-width estimate.
const RANGE_GAP = 10;

/** The exact year a fulfilment lands on: its single-year date, a period's single-year start (its end across zones). */
export function exactLanding(f: Fulfilment): number | null {
   if (f.future || !f.when) return null;
   if (isSpan(f.when)) return singleYear(f.zoneEnd ? f.when.to : f.when.from);
   return singleYear(f.when);
}

/**
 * Landings per year over these prophecies: the convergence years; with `exact`, only landings on one exact year (the
 * axis's notable years, which are labelled as exact years).
 */
export function landingCounts(prophecies: readonly Prophecy[], exact = false): Map<number, number> {
   return countYears(prophecies.flatMap(p => p.fulfilments.filter(f => !f.future).map(f => exact ? exactLanding(f) : landingYear(f))));
}

/**
 * The selected prophecy on the fan's axis (P-2, owner rule 2026-12-09): `years` for `ticks({ selected })`, exact years
 * only (exact or circa); its range landings in the main zone as bars: a period wider than `SPAN_ENDS_PX` has its two
 * years, a shorter one and every "between" date one range label from `fanSpanLabels`; `future`, the x of the first
 * shown future landing ("In the future" once, review m-5). Folded zones give nothing.
 */
export function fanAxisSelection(hits: readonly Hit[], scale: TimeScale, shown: { modern: boolean; future: boolean }) {
   const years: number[] = [], spans: AxisSpan[] = [];
   let future: number | null = null;
   const bar = (lo: number, hi: number) => {
      const xa = scale.x(lo), xb = scale.x(hi);
      const a = Math.max(scale.mainStart, Math.min(scale.mainEnd, xa ?? scale.mainStart));
      const b = Math.max(scale.mainStart, Math.min(scale.mainEnd, xb ?? scale.mainEnd));
      return b > a ? { a, b } : null;
   };
   for (const { fulfilment: f } of hits) {
      const zone = f.zoneEnd ?? f.zone;
      if ((zone === 'modern' && !shown.modern) || (zone === 'future' && !shown.future)) continue;
      if (f.future) {
         const x = scale.future(f.order);
         if (x !== null && (future === null || x < future)) future = x;
         continue;
      }
      const when = f.when, { lo, hi } = whenBounds(when);
      const ranged = when && !f.zoneEnd && f.zone === 'main' && lo !== null && hi !== null && lo < hi
         && (isSpan(when) || when.q === 'between') ? bar(lo, hi) : null;
      if (ranged && when) {
         const uncertain = !isSpan(when), wide = !uncertain && ranged.b - ranged.a > SPAN_ENDS_PX;
         spans.push({ lo: lo!, hi: hi!, ...ranged, wide, uncertain });
         if (wide && isSpan(when)) for (const edge of [ when.from, when.to ]) {
            const year = singleYear(edge);
            if (year !== null) years.push(year);
         }
         continue;
      }
      const year = exactLanding(f);
      if (year !== null) years.push(year);
   }
   return { years: [ ...new Set(years) ].sort((x, y) => x - y), spans, future };
}

/**
 * Range labels (item 5, PM ruling): a short period's or a "between" date's range ("624–582 B.C.E.", era once) centred
 * on its bar, on the first label row where it prints over no selected label or other range; on the tick row, ordinary
 * labels it covers give way. With no free row it is left out (the row under the axis names the date).
 */
export function fanSpanLabels(ticks: readonly Tick[], spans: readonly AxisSpan[], range: (lo: number, hi: number) => string,
   start: number, end: number): { ticks: Tick[]; ranges: RangeLabel[] } {
   const ranges: RangeLabel[] = [];
   const covered = new Set<number>();
   const rangeBoxes: Array<[number, number]> = [];
   const boxes: Array<{ row: number; lo: number; hi: number; year?: number }> = [];
   for (const tick of ticks) if (tick.kind === 'selected' && tick.label) {
      const [ lo, hi ] = labelBox(tick);
      // A merged selected label still names other years, not just the range's start.
      boxes.push({ row: tick.row ?? 0, lo, hi, year: tick.label.includes('–') ? undefined : tick.year });
   }
   for (const span of spans) {
      if (span.wide) continue;
      const text = range(span.lo, span.hi), x = (span.a + span.b) / 2;
      const width = rangeWidth(text), anchor = tickAnchor(x, width, start, end);
      const left = anchor === 'start' ? x : anchor === 'end' ? x - width : x - width / 2, right = left + width;
      let row = 0;
      // An exact boundary named by the range need not occupy its own tick label. An uncertain range does not replace
      // an exact selected year, even when it has the same number at its edge.
      const duplicate = (year?: number) => !span.uncertain && (year === span.lo || year === span.hi);
      while (row < RANGE_ROWS && boxes.some(box => box.row === row && !duplicate(box.year)
         && box.hi + RANGE_GAP > left && box.lo < right + RANGE_GAP)) row++;
      if (row === RANGE_ROWS) continue;
      if (!span.uncertain) {
         covered.add(span.lo);
         covered.add(span.hi);
         for (let i = boxes.length - 1; i >= 0; i--) if (duplicate(boxes[i].year)) boxes.splice(i, 1);
      }
      boxes.push({ row, lo: left, hi: right });
      if (row === 0) rangeBoxes.push([left, right]);
      ranges.push({ x, text, anchor, row, ...span.uncertain ? { uncertain: true } : {} });
   }
   const out = ticks.map(tick =>
      (covered.has(tick.year) && !tick.label.includes('–')) || (tick.label && tick.kind !== 'selected' && (tick.row ?? 0) === 0
         && rangeBoxes.some(box => boxesOverlap(labelBox(tick), box, RANGE_GAP))) ? { ...tick, label: '' } : tick);
   return { ticks: out, ranges };
}

/**
 * The era on the fan axis's labels where they do not all carry it (a wide mouse screen, final review I-2): the one rule,
 * `placeEraLabels`, so the B.C.E. label next to C.E. names its era. The range labels of the tick row are in the way; a
 * range that names C.E. counts as a C.E. label (from its left edge), one that names B.C.E. says it for the labels before.
 */
export function fanEraLabels({ ticks, ranges }: { ticks: readonly Tick[]; ranges: readonly RangeLabel[] }, locale: Locale,
   /** Drawing units per screen px (the fan is drawn FAN.W wide and scaled to fit): "near C.E." is ERA_EVERY_PX on screen. */
   unitsPerPx = 1, preserveNotable = false): Tick[] {
   const box = ({ x, text, anchor }: RangeLabel): [ number, number ] => {
      const width = rangeWidth(text), left = anchor === 'start' ? x : anchor === 'end' ? x - width : x - width / 2;
      return [ left, left + width ];
   };
   const bceAt = ranges.filter(r => namedEras(r.text, locale).bce).map(r => r.x);
   return placeEraLabels(ticks, { locale, preserveNotable, preferLate: bceAt.length > 0, nearCe: ERA_EVERY_PX * unitsPerPx, obstacleGap: RANGE_GAP, obstacles: ranges.filter(r => r.row === 0).map(box),
      ceAt: ranges.filter(r => namedEras(r.text, locale).ce).map(r => box(r)[0]),
      bceAt });
}

/**
 * What the selected prophecy covers in the main zone (design review I-6): its origin and its landings, as one year
 * range, and each landing's own range (an exact year is [y, y]) with its label, for the zoom anchor and edge labels.
 */
export function fanFocus(prophecy: Prophecy | null, mainEnd: number) {
   if (!prophecy) return null;
   const landings = prophecy.fulfilments.flatMap(f => {
      if (f.future || (f.zoneEnd ?? f.zone) !== 'main') return [];
      const exact = exactLanding(f);
      if (exact !== null) return [ { lo: exact, hi: exact } ];
      const { lo, hi } = whenBounds(f.when);
      return lo !== null && hi !== null && hi <= mainEnd ? [ { lo, hi } ] : [];
   });
   const spoken = whenMid(prophecy.spoken);
   const years = [ ...landings.flatMap(l => [ l.lo, l.hi ]), ...spoken === null ? [] : [ spoken ] ];
   return years.length ? { lo: Math.min(...years), hi: Math.max(...years), landings } : null;
}
/** Zoom the fan's window around `focus`: kept in place when in view, else the new window is centred on it (I-6). */
export function focusZoom(window: ChartWindow | null, factor: number, focus: number | null, bounds: ChartWindow): ChartWindow | null {
   if (focus === null) return zoomWindow(window, factor, undefined, bounds);
   if (!window || (focus >= window[0] && focus <= window[1])) return zoomWindow(window, factor, focus, bounds);
   const half = (window[1] - window[0]) / (2 * factor);
   return clampWindow(Math.round(focus - half), Math.round(focus + half), bounds);
}
/** Landings outside the window, by side: their labels go at that edge of the axis with an arrow, never hidden (I-6). */
export function offWindow(landings: ReadonlyArray<{ lo: number; hi: number }>, window: ChartWindow | null) {
   if (!window) return { before: [], after: [] };
   return { before: landings.filter(l => l.hi < window[0]), after: landings.filter(l => l.lo > window[1]) };
}

/** How round a year reads: 1000 before 500 before 100 before 50 (the gutter's last priority). */
function roundness(year: number): number {
   let n = Math.abs(year <= 0 ? 1 - year : year), r = 0;
   if (!n) return 0;
   while (n % 10 === 0 && r < 6) { n /= 10; r++; }
   return r + (n % 5 === 0 ? 0.5 : 0);
}
/** Steps whose multiples include every rounder year (500 is a multiple of 100, 50 of 10…). */
const GUTTER_STEPS = [ 1, 5, 10, 50, 100, 500, 1000 ];
export interface GutterLabel {
   year: number; y: number; kind: 'end' | 'selected' | 'range' | 'era' | 'notable' | 'round';
   /** A "between" date (`kind` 'range'): its years, labelled as a range at their middle, never as one year. */
   range?: [ number, number ];
   /** Where the label is printed when it was moved down a line off another selected one (a leader joins it to `y`). */
   labelY?: number;
}
/**
 * The canon band's vertical gutter of years (P-1, item 7): spaced by line height, not label width, so about eight show
 * on its 226 px. Order: the selected chapter's writing years (and "between" ranges), always shown; two less than a line
 * apart are stacked a line down with a leader, never joined with a dash (review n-3, PM); then the domain's ends,
 * years many chapters were written in, era boundaries, and round years only inside `content` (the span that has
 * chapters, review m-12). Each of those kept when `line` px from every kept label. Sorted top to bottom.
 */
export function bandGutterLabels({ lo, hi, y, eras, selected = [], ranges = [], notable = [], content, height = BAND.FHT, line = 26 }: {
   lo: number; hi: number; y: (year: number) => number | null; eras: readonly number[];
   selected?: readonly number[]; ranges?: ReadonlyArray<[ number, number ]>; notable?: ReadonlyArray<{ year: number; weight: number }>;
   content?: [ number, number ]; height?: number; line?: number;
}): GutterLabel[] {
   // Round candidates a few per line, so the greedy pass can fill the gaps the era-weighted scale leaves.
   const [ from, to ] = content ? [ Math.max(lo, content[0]), Math.min(hi, content[1]) ] : [ lo, hi ];
   const rows = Math.max(1, Math.floor(height / line));
   const step = GUTTER_STEPS.find(s => (to - from) / s <= rows * 6) ?? 1000;
   const inside = (year: number) => year >= lo && year <= hi;
   const kept: GutterLabel[] = [];
   const forced = [
      ...selected.filter(inside).map(year => ({ year, range: undefined as [ number, number ] | undefined })),
      ...ranges.filter(([ a, b ]) => inside((a + b) / 2)).map(([ a, b ]) => ({ year: (a + b) / 2, range: [ a, b ] as [ number, number ] })),
   ].sort((a, b) => a.year - b.year);
   for (const { year, range } of forced) {
      const at = y(year);
      if (at === null || kept.some(k => k.year === year)) continue;
      const last = kept.at(-1), lastY = last ? last.labelY ?? last.y : -Infinity;
      const label: GutterLabel = { year, y: at, kind: range ? 'range' : 'selected', ...range ? { range } : {} };
      if (at - lastY < line) label.labelY = lastY + line;
      kept.push(label);
   }
   const printed = (k: GutterLabel) => k.labelY ?? k.y;
   const candidates: Array<{ year: number; kind: GutterLabel['kind'] }> = [
      { year: lo, kind: 'end' }, { year: hi, kind: 'end' },
      ...[ ...notable ].sort((a, b) => b.weight - a.weight).filter(n => inside(n.year)).map(n => ({ year: n.year, kind: 'notable' as const })),
      ...eras.filter(inside).map(year => ({ year, kind: 'era' as const })),
      ...(to > from ? roundYears(from, to, step) : []).sort((a, b) => roundness(b) - roundness(a) || a - b)
         .map(year => ({ year, kind: 'round' as const })),
   ];
   for (const { year, kind } of candidates) {
      const at = y(year);
      if (at === null || kept.some(k => k.year === year || Math.abs(printed(k) - at) < line)) continue;
      kept.push({ year, y: at, kind });
   }
   return kept.sort((a, b) => printed(a) - printed(b));
}
