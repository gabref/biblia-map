import type { Locale } from '../../i18n';
import type { Axis, ZoneId } from '../contract';
import { buildTicks, MAIN_STEPS, MODERN_STEPS, type Tick, type TickOptions } from './ticks';

export type { NotableYear, Tick, TickAnchor, TickKind, TickOptions } from './ticks';

/** A small id per array, so memoised `selected` / `notable` arrays make a cheap cache key. */
const arrayIds = new WeakMap<object, number>();
let nextArrayId = 1;
function arrayKey(value: readonly unknown[] | undefined): string {
   if (!value?.length) return '';
   let id = arrayIds.get(value);
   if (!id) arrayIds.set(value, id = nextArrayId++);
   return String(id);
}

export const MAIN_BOUNDS = [ -4025, 100 ] as const;
export interface ZoneWidths { gap: number; modern: number; future: number }
export interface EraSpan { lo: number; hi: number }
export interface TimeScaleOptions {
   axis: Axis; x0: number; width: number; widths: ZoneWidths; window: [ number, number ] | null;
   eras: readonly EraSpan[]; futureSlots?: number; extended?: boolean;
}
export interface TimeScale {
   readonly mainStart: number; readonly mainEnd: number; readonly gapEnd: number; readonly modernEnd: number; readonly end: number;
   x(year: number): number | null;
   future(order: number | null): number;
   invert(x: number): number | null;
   inMain(x: number): boolean;
   visible(lo: number | null, hi: number | null): boolean;
   zoneOpen(zone: ZoneId): boolean;
   /**
    * Year ticks on round years (600, 550… counted in B.C.E. numbers) with room for their labels, at least `minPx`
    * apart. The full era-weighted view starts from the era boundaries. Minor ticks (no label) only with `{ minor: true }`.
    */
   ticks(minPx: number, locale: Locale, options?: TickOptions): Tick[];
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
   const tickCache = new Map<string, Tick[]>();
   function ticks(minPx: number, locale: Locale, options: TickOptions = {}): Tick[] {
      const key = `${minPx}|${locale}|${options.minor ? 1 : 0}|${options.eraOnEvery ? 1 : 0}|${arrayKey(options.selected)}|${arrayKey(options.notable)}`;
      let cached = tickCache.get(key);
      if (!cached) {
         const weighted = !window && !extended && years.length > 2;
         cached = buildTicks([
            { zone: 'main', a: lo, b: extended ? hi : Math.min(axis.end, hi), start: x0, end, steps: MAIN_STEPS,
               anchors: weighted ? years : undefined },
            ...(!extended && widths.modern ? [{ zone: 'modern' as const, a: modernLo, b: modernHi, start: mainEnd, end, steps: MODERN_STEPS }] : []),
         ], x, minPx, locale, options);
         // A view that forgets to memoise its arrays must not grow the cache without end.
         if (tickCache.size >= 32) tickCache.clear();
         tickCache.set(key, cached);
      }
      return cached.slice();
   }
   return { mainStart: x0, mainEnd, gapEnd, modernEnd, end, x, invert, visible, ticks,
      inMain: pixel => pixel >= x0 && pixel <= mainEnd,
      zoneOpen: zone => zone === 'main' || (!extended && widths[zone] > 0),
      future: order => modernEnd + (end - modernEnd) * ((order === null ? futureSlots : order - 1) + 0.7) / (futureSlots + 1.4),
   };
}
