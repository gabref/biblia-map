import { linkVertical } from 'd3-shape';
import type { Axis, Chapter, Fulfilment, FulfilmentKind, Prophecy, When } from '../../../timeline/contract';
import { whenBounds, whenMid } from '../../../timeline/format/dates';
import { createRowPacker, textWidth } from '../../../timeline/scale/packing';
import type { EraSpan, Tick, TimeScale, ZoneWidths } from '../../../timeline/scale/timeScale';
import { labelBox, TICK_FONT, tickAnchor, type TickAnchor } from '../../../timeline/scale/ticks';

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

export function fanHeight(mode: Mode, fulfilments: number): number {
   return FAN.Y_LAND + (mode === 'conv' ? 66 : FAN.CHAIN_TOP + 6 + fulfilments * FAN.CHAIN_ROW);
}

export function landingYear(f: Fulfilment): number | null {
   const { lo, hi } = whenBounds(f.when);
   if (f.zoneEnd) return hi;
   if (lo !== null || hi !== null) return lo ?? hi;
   // An open period can have a qualified endpoint as its only known year.
   return f.when && 'from' in f.when ? f.when.from?.hi ?? f.when.to?.lo ?? null : null;
}

export function convergenceYears(prophecies: readonly Prophecy[]): number[] {
   const counts = new Map<number, number>();
   for (const p of prophecies) for (const f of p.fulfilments) {
      const year = landingYear(f);
      if (year !== null) counts.set(year, (counts.get(year) ?? 0) + 1);
   }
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
export function fanMarks(hits: readonly Hit[], mode: Mode, scale: TimeScale, widths: ZoneWidths) {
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
      return { prophecy, fulfilment, x, folded, glyphX, y, path, rowY: FAN.Y_LAND + FAN.CHAIN_TOP + index * FAN.CHAIN_ROW };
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
/** Selected landing years on the axis (P-2): rows below the axis, this far apart. */
export const LANDING_ROWS = 2, LANDING_ROW_H = 14;
/** A bold label is a little wider than `textWidth` measures for regular text. */
const BOLD = 1.08;
export interface LandingLabel { x: number; text: string; anchor: TickAnchor; row: number }

/**
 * The selected prophecy's landing years on the axis (P-2): one bold label per landing, in the tick labels' row; a label
 * that collides goes one row down (`LANDING_ROWS` rows), else it is left out (the row text under the axis still says it).
 * `landings` come first-wins (the isolated fulfilment first). Ordinary tick labels that collide with a landing label in
 * the first row are blanked: the selected year wins. Labels stay inside `[start, end]`.
 */
export function fanAxisLabels(ticks: readonly Tick[], landings: ReadonlyArray<{ x: number; text: string }>, start: number, end: number) {
   const rows = createRowPacker(), labels: LandingLabel[] = [], seen = new Set<string>();
   for (const { x, text } of landings) {
      const key = Math.round(x) + '|' + text;
      if (seen.has(key)) continue;
      seen.add(key);
      const width = textWidth(text, TICK_FONT) * BOLD, anchor = tickAnchor(x, width, start, end);
      const left = anchor === 'start' ? x : anchor === 'end' ? x - width : x - width / 2;
      const row = rows.place(left, left + width, LANDING_ROWS, 4);
      if (row !== -1) labels.push({ x, text, anchor, row });
   }
   const taken = labels.filter(label => label.row === 0).map(label => {
      const width = textWidth(label.text, TICK_FONT) * BOLD;
      const left = label.anchor === 'start' ? label.x : label.anchor === 'end' ? label.x - width : label.x - width / 2;
      return [ left, left + width ] as const;
   });
   return {
      ticks: ticks.map(tick => {
         if (!tick.label) return tick;
         const [ a, b ] = labelBox(tick);
         return taken.some(([ lo, hi ]) => b + 4 > lo && a < hi + 4) ? { ...tick, label: '' } : tick;
      }),
      labels,
   };
}
