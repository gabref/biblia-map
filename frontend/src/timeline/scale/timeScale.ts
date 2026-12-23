import type { Locale } from '../../i18n';
import type { Axis, ZoneId } from '../contract';
import { buildTicks, MAIN_STEPS, MODERN_STEPS, type NotableYear, type Tick, type TickOptions } from './ticks';

export type { NotableYear, Tick, TickAnchor, TickKind, TickOptions } from './ticks';
export { SELECTED_ROWS, TICK_ROW_PX } from './ticks';

/**
 * Cache key of the `selected` / `notable` options, by content: a new array with the same years hits the cache.
 * `selected` is a few years and is read on every call, so changing it in place is safe. The key of a `notable` array (it
 * can hold hundreds of years) is computed once per array: give a new array rather than changing one in place.
 */
const notableKeys = new WeakMap<readonly NotableYear[], string>();
function yearsKey(options: TickOptions): string {
   const notable = options.notable;
   let key = notable ? notableKeys.get(notable) : '';
   if (key === undefined) notableKeys.set(notable!, key = notable!.map(n => `${n.year}:${n.weight}`).join(','));
   return `${options.selected?.join(',') ?? ''}|${key}`;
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
   /** The last year of the main zone: the end of the Bible's time, or none when the later years have their full length (`extended`). */
   readonly mainLast: number;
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
      const key = `${minPx}|${locale}|${options.minor ? 1 : 0}|${options.eraOnEvery ? 1 : 0}|${options.deferEra ? 1 : 0}|${yearsKey(options)}`;
      let cached = tickCache.get(key);
      if (!cached) {
         const weighted = !window && !extended && years.length > 2;
         cached = buildTicks([
            { zone: 'main', a: lo, b: extended ? hi : Math.min(axis.end, hi), start: x0, end, steps: MAIN_STEPS,
               anchors: weighted ? years : undefined },
            // The gap has no ticks of its own; a selected year there is drawn at its middle while it is open.
            ...(!extended && widths.gap ? [{ zone: 'gap' as const, a: axis.end + 0.5, b: modernLo - 0.5, start: mainEnd, end, steps: [] }] : []),
            ...(!extended && widths.modern ? [{ zone: 'modern' as const, a: modernLo, b: modernHi, start: mainEnd, end, steps: MODERN_STEPS }] : []),
         ], x, minPx, locale, options);
         // Keys change with every new selection: keep the cache small.
         if (tickCache.size >= 32) tickCache.clear();
         tickCache.set(key, cached);
      }
      return cached.slice();
   }
   return { mainStart: x0, mainEnd, gapEnd, modernEnd, end, mainLast: extended ? Infinity : axis.end, x, invert, visible, ticks,
      inMain: pixel => pixel >= x0 && pixel <= mainEnd,
      // Extended, the main zone runs through the years of the break and of our time; only the future is left out.
      zoneOpen: zone => zone === 'main' || (extended ? zone !== 'future' : widths[zone] > 0),
      future: order => modernEnd + (end - modernEnd) * ((order === null ? futureSlots : order - 1) + 0.7) / (futureSlots + 1.4),
   };
}
