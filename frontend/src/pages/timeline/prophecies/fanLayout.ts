import { linkVertical } from 'd3-shape';
import type { Axis, Chapter, Fulfilment, FulfilmentKind, Prophecy, When } from '../../../timeline/contract';
import { whenBounds, whenMid } from '../../../timeline/format/dates';
import { textWidth } from '../../../timeline/scale/packing';
import type { EraSpan, Tick, TimeScale, ZoneWidths } from '../../../timeline/scale/timeScale';
import { labelBox, roundYears, TICK_FONT, tickAnchor, type TickAnchor } from '../../../timeline/scale/ticks';

export const FAN = { W: 1100, X0: 20, AW: 1070, GAP: 40, MODERN: 200, FUTURE: 140,
   FOLDED: 9, FOLDED_ONE: 14, Y_ORIGIN: 74, Y_LAND: 284, CHAIN_TOP: 46, CHAIN_ROW: 18 } as const;
export const BAND = { W: 1100, H: 330, GUTTER: 150, BW: 880, BY: 26, BH: 26, FY: 86, FHT: 226 } as const;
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

export function bandPoint(index: number, written: When | null, window: ChartWindow, main: (year: number) => number): [number, number] | null {
   const year = whenMid(written);
   if (year === null) return null;
   return [BAND.GUTTER + (index - window[0]) / (window[1] - window[0]) * BAND.BW, BAND.FY + main(year) * BAND.FHT];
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

export function bandLayout(visible: readonly Chapter[], window: ChartWindow, main: (year: number) => number) {
   const [start, end] = window;
   const span = end - start;
   const step = BAND.BW / Math.max(1, span);
   const columns: { ch: Chapter; x: number; width: number }[] = [];
   const marks = visible.map((ch, i) => {
      const x = BAND.GUTTER + (start + i - start) * step;
      const width = step;
      const previous = columns.at(-1);
      if (previous?.ch.book === ch.book) previous.width += width;
      else columns.push({ ch, x, width });
      return { ch, x, width, point: bandPoint(start + i, ch.written, window, main) };
   });
   return { columns, marks };
}

/** Fan axis: ticks at least this far apart (P-1, as the prototype's `TL.ticks(ax, 30)`). */
export const FAN_TICK_MIN_PX = 30;
/** A span landing's bar wider than this gets its two years at its ends; a shorter one one range label on its middle. */
export const SPAN_ENDS_PX = 140;
/** A bold label is a little wider than `textWidth` measures for regular text. */
const BOLD = 1.08;
/** A span landing of the selected prophecy, as a bar on the axis between `a` and `b` (main zone only). */
export interface AxisSpan { lo: number; hi: number; a: number; b: number; wide: boolean }
export interface RangeLabel { x: number; text: string; anchor: TickAnchor; row: number }

/** Landings per year over these prophecies: the axis's notable years and the convergence years. */
export function landingCounts(prophecies: readonly Prophecy[]): Map<number, number> {
   const counts = new Map<number, number>();
   for (const p of prophecies) for (const f of p.fulfilments) {
      const year = landingYear(f);
      if (year !== null && !f.future) counts.set(year, (counts.get(year) ?? 0) + 1);
   }
   return counts;
}

/**
 * The selected prophecy on the fan's axis (P-2, owner rule 2026-12-09): `years` for `ticks({ selected })`, exact; its
 * span landings in the main zone as bars (item 5: a bar wider than `SPAN_ENDS_PX` has both years, a shorter one only
 * its start, which `fanSpanLabels` turns into a range); `future`, the x of the first shown future landing ("In the
 * future" once, review m-5). Folded zones give nothing.
 */
export function fanAxisSelection(hits: readonly Hit[], scale: TimeScale, shown: { modern: boolean; future: boolean }) {
   const years: number[] = [], spans: AxisSpan[] = [];
   let future: number | null = null;
   for (const { fulfilment: f } of hits) {
      const zone = f.zoneEnd ?? f.zone;
      if ((zone === 'modern' && !shown.modern) || (zone === 'future' && !shown.future)) continue;
      if (f.future) {
         const x = scale.future(f.order);
         if (x !== null && (future === null || x < future)) future = x;
         continue;
      }
      const { lo, hi } = whenBounds(f.when);
      if (f.when && 'from' in f.when && !f.zoneEnd && f.zone === 'main' && lo !== null && hi !== null && lo < hi) {
         const xa = scale.x(lo), xb = scale.x(hi);
         const a = Math.max(scale.mainStart, Math.min(scale.mainEnd, xa ?? scale.mainStart));
         const b = Math.max(scale.mainStart, Math.min(scale.mainEnd, xb ?? scale.mainEnd));
         if (b > a) {
            const wide = b - a > SPAN_ENDS_PX;
            spans.push({ lo, hi, a, b, wide });
            years.push(...wide ? [ lo, hi ] : [ lo ]);
            continue;
         }
      }
      const year = landingYear(f);
      if (year !== null) years.push(year);
   }
   return { years: [ ...new Set(years) ].sort((x, y) => x - y), spans, future };
}

/**
 * A short span's label (item 5): its range ("607–537 B.C.E.") centred on its bar, on the row of its start's selected
 * label, which it replaces (that tick keeps its mark); ordinary labels it covers give way. Wide spans keep their two
 * selected labels from `ticks()`.
 */
export function fanSpanLabels(ticks: readonly Tick[], spans: readonly AxisSpan[], range: (lo: number, hi: number) => string,
   start: number, end: number): { ticks: Tick[]; ranges: RangeLabel[] } {
   const out = [ ...ticks ], ranges: RangeLabel[] = [];
   for (const span of spans) {
      if (span.wide) continue;
      const i = out.findIndex(tick => tick.kind === 'selected' && tick.year === span.lo);
      if (i < 0) continue;
      const row = out[i].row ?? 0, text = range(span.lo, span.hi), x = (span.a + span.b) / 2;
      const width = textWidth(text, TICK_FONT) * BOLD, anchor = tickAnchor(x, width, start, end);
      ranges.push({ x, text, anchor, row });
      out[i] = { ...out[i], label: '' };
      const left = anchor === 'start' ? x : anchor === 'end' ? x - width : x - width / 2;
      out.forEach((tick, j) => {
         if (!tick.label || tick.kind === 'selected' || (tick.row ?? 0) !== row) return;
         const [ p, q ] = labelBox(tick);
         if (q + 4 > left && p < left + width + 4) out[j] = { ...tick, label: '' };
      });
   }
   return { ticks: out, ranges };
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
export interface GutterLabel { year: number; y: number; kind: 'end' | 'selected' | 'era' | 'notable' | 'round' }
/**
 * The canon band's vertical gutter of years (P-1, item 7): spaced by line height, not label width, so about eight show
 * on its 226 px. Candidates in order: the domain's ends, the selected landing years, era boundaries, notable years by
 * weight, then round years (rounder first); each kept when `line` px from every kept one. Sorted top to bottom.
 */
export function bandGutterLabels({ lo, hi, y, eras, selected = [], notable = [], height = BAND.FHT, line = 26 }: {
   lo: number; hi: number; y: (year: number) => number | null; eras: readonly number[];
   selected?: readonly number[]; notable?: ReadonlyArray<{ year: number; weight: number }>; height?: number; line?: number;
}): GutterLabel[] {
   // Round candidates a few per line, so the greedy pass can fill the gaps the era-weighted scale leaves.
   const rows = Math.max(1, Math.floor(height / line));
   const step = GUTTER_STEPS.find(s => (hi - lo) / s <= rows * 6) ?? 1000;
   const inside = (year: number) => year >= lo && year <= hi;
   const candidates: Array<{ year: number; kind: GutterLabel['kind'] }> = [
      { year: lo, kind: 'end' }, { year: hi, kind: 'end' },
      ...selected.filter(inside).map(year => ({ year, kind: 'selected' as const })),
      ...eras.filter(inside).map(year => ({ year, kind: 'era' as const })),
      ...[ ...notable ].sort((a, b) => b.weight - a.weight).filter(n => inside(n.year)).map(n => ({ year: n.year, kind: 'notable' as const })),
      ...roundYears(lo, hi, step).sort((a, b) => roundness(b) - roundness(a) || a - b)
         .map(year => ({ year, kind: 'round' as const })),
   ];
   const kept: GutterLabel[] = [];
   for (const { year, kind } of candidates) {
      const at = y(year);
      if (at === null || kept.some(k => k.year === year)) continue;
      // Selected years are always shown; the rest need a free line.
      if (kind !== 'selected' && kept.some(k => Math.abs(k.y - at) < line)) continue;
      kept.push({ year, y: at, kind });
   }
   return kept.sort((a, b) => a.y - b.y);
}
