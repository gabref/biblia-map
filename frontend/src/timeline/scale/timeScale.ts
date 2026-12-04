import type { Locale } from '../../i18n';
import type { Axis, ZoneId } from '../contract';
import { formatYear } from '../format/dates';

export const MAIN_BOUNDS = [ -4025, 100 ] as const;
export interface ZoneWidths { gap: number; modern: number; future: number }
export interface EraSpan { lo: number; hi: number }
export interface TimeScaleOptions {
   axis: Axis; x0: number; width: number; widths: ZoneWidths; window: [ number, number ] | null;
   eras: readonly EraSpan[]; futureSlots?: number; extended?: boolean;
}
export interface Tick { x: number; year: number; label: string; zone: ZoneId }
export interface TimeScale {
   readonly mainStart: number; readonly mainEnd: number; readonly gapEnd: number; readonly modernEnd: number; readonly end: number;
   x(year: number): number | null;
   future(order: number | null): number;
   invert(x: number): number | null;
   inMain(x: number): boolean;
   visible(lo: number | null, hi: number | null): boolean;
   zoneOpen(zone: ZoneId): boolean;
   ticks(minPx: number, locale: Locale): Tick[];
}

export function createTimeScale({ axis, x0, width, widths, window, eras, extended, futureSlots = 7 }: TimeScaleOptions): TimeScale {
   const end = x0 + width;
   const modernEnd = end - (extended ? 0 : widths.future);
   const gapEnd = modernEnd - (extended ? 0 : widths.modern);
   const mainEnd = gapEnd - (extended ? 0 : widths.gap);
   const [ lo, hi ] = window ?? [ axis.start, axis.end ];
   const modern = axis.zones.find(zone => zone.id === 'modern')!;
   const modernLo = modern.from!, modernHi = modern.to!;
   const cuts = new Set([ lo, hi ]);
   if (!window && !extended) {
      for (const era of eras) {
         for (const year of [ era.lo, era.hi ]) if (year > lo && year < hi) cuts.add(year);
      }
   }
   const years = Array.from(cuts).sort((a, b) => a - b);
   const weights = years.slice(1).map((year, i) => Math.sqrt(year - years[i]));
   const total = weights.reduce((sum, w) => sum + w, 0);
   let cumulative = 0;
   const pixels = [ x0, ...weights.map(w => x0 + (mainEnd - x0) * (cumulative += w) / total) ];
   pixels[pixels.length - 1] = mainEnd;

   // Both arrays are strictly increasing. Extend the first and last pieces when zoomed.
   function interpolate(value: number, from: number[], to: number[]): number {
      let i = 1;
      while (i < from.length - 1 && from[i] < value) i++;
      const fraction = (value - from[i - 1]) / (from[i] - from[i - 1]);
      return to[i - 1] + fraction * (to[i] - to[i - 1]);
   }
   function x(year: number): number | null {
      if (extended || year <= axis.end) return interpolate(year, years, pixels);
      if (year < modernLo) return widths.gap ? (mainEnd + gapEnd) / 2 : null;
      return widths.modern ? gapEnd + widths.modern * (Math.min(year, modernHi) - modernLo) / (modernHi - modernLo) : null;
   }
   function invert(pixel: number): number | null {
      if (pixel >= x0 && pixel <= mainEnd) return interpolate(pixel, pixels, years);
      if (!extended && widths.modern && pixel >= gapEnd && pixel <= modernEnd) {
         return modernLo + (pixel - gapEnd) * (modernHi - modernLo) / widths.modern;
      }
      return null;
   }
   function visible(start: number | null, finish: number | null): boolean {
      if (start === null && finish === null) return false;
      const a = start ?? -Infinity, b = finish ?? Infinity;
      return (a <= (extended ? hi : Math.min(hi, axis.end)) && b >= lo) || (!extended && (
         (widths.gap > 0 && b > axis.end && a < modernLo) || (widths.modern > 0 && b >= modernLo)
      ));
   }
   function ticks(minPx: number, locale: Locale): Tick[] {
      const result: Tick[] = [];
      function add(zone: ZoneId, a: number, b: number, steps: number[]) {
         const capacity = Math.max(1, Math.ceil(width / Math.max(1, minPx)));
         for (const baseStep of steps) {
            const estimatedCount = Math.floor((b - a) / baseStep);
            const coarsest = baseStep === steps.at(-1);
            if (estimatedCount > capacity + 1 && !coarsest) continue;
            const step = baseStep * Math.max(1, Math.ceil(estimatedCount / (capacity + 1)));
            const candidates: Tick[] = [];
            for (let year = Math.ceil(a / step) * step; year <= b; year += step) {
               const pixel = x(year);
               if (pixel !== null) candidates.push({ x: pixel, year, zone, label: formatYear(year, locale) });
            }
            if (candidates.every((tick, i) => !i || tick.x - candidates[i - 1].x >= minPx)) {
               result.push(...candidates);
               return;
            }
            // Even the coarsest grid can crowd a narrow zone. Keep only labels with room.
            if (coarsest) {
               let previous = -Infinity;
               for (const tick of candidates) {
                  if (tick.x - previous < minPx) continue;
                  result.push(tick);
                  previous = tick.x;
               }
            }
         }
      }
      add('main', lo, extended ? hi : Math.min(axis.end, hi), [ 100, 200, 500, 1000 ]);
      if (!extended && widths.modern) add('modern', modernLo, modernHi, [ 10, 20, 50 ]);
      return result;
   }
   return { mainStart: x0, mainEnd, gapEnd, modernEnd, end, x, invert, visible, ticks,
      inMain: pixel => pixel >= x0 && pixel <= mainEnd,
      zoneOpen: zone => zone === 'main' || (!extended && widths[zone] > 0),
      future: order => modernEnd + (end - modernEnd) * ((order === null ? futureSlots : order - 1) + 0.7) / (futureSlots + 1.4),
   };
}
