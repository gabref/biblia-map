import { translate, type Locale } from '../../i18n';
import { formatRange } from '../format/dates';

export const MIN_WINDOW = 20;
/** Where the charts that go on after the Bible's time end: the modern zone's own end (`core.axis`). */
export const LAST_YEAR = 2050;
export const WINDOW_BOUNDS = [ -4025, 104 ] as const;
/** The same for a chart that can give the years after the Bible's time their full length (Regions, Main). */
export const ALL_YEARS = [ -4025, LAST_YEAR ] as const;
/** The years a chart that ends with the Bible's time leaves out. */
export const SKIPPED_YEARS = [ 100, 1870 ] as const;
/** The years after the Bible's time: what opening the break shows. On the spiral they are picked like an era, by this name. */
export const LATER_YEARS = [ 100, LAST_YEAR ] as const, LATER_ERA = 'later';
type Bounds = readonly [ number, number ];
type Window = [ number, number ];

/** A window past the Bible's time: the chart gives the later years their full length, instead of the break. */
export const goesLater = (window: Window | null): window is Window => !!window && window[1] > WINDOW_BOUNDS[1];

/** How far a chart with a break pans and zooms from here: past the Bible's time only once the later years are open. */
export const boundsFrom = (window: Window | null): Bounds => goesLater(window) ? ALL_YEARS : WINDOW_BOUNDS;

export function clampWindow(lo: number, hi: number, bounds: Bounds = WINDOW_BOUNDS): Window | null {
   const span = Math.max(MIN_WINDOW, Math.round(hi - lo));
   if (span >= bounds[1] - bounds[0]) return null;
   const start = Math.max(bounds[0], Math.min(bounds[1] - span, Math.round((lo + hi - span) / 2)));
   return [ start, start + span ];
}
/** What a view draws of the period in the address: the part inside its years, or null (all of them) when most of it lies outside. */
export function shownWindow(period: Window | null, bounds: Bounds = WINDOW_BOUNDS): Window | null {
   if (!period) return null;
   const lo = Math.max(period[0], bounds[0]), hi = Math.min(period[1], bounds[1]);
   return (hi - lo) * 2 < period[1] - period[0] ? null : clampWindow(lo, hi, bounds) ?? [ ...bounds ];
}
export function zoomWindow(window: Window | null, factor: number, centre?: number, bounds: Bounds = WINDOW_BOUNDS): Window | null {
   if (!(factor > 0)) return window;
   const [ lo, hi ] = window ?? bounds;
   const anchor = centre ?? (lo + hi) / 2;
   const middle = window ? anchor + ((lo + hi) / 2 - anchor) / factor : anchor;
   const half = (hi - lo) / (2 * factor);
   return clampWindow(Math.round(middle - half), Math.round(middle + half), bounds);
}
/** Slide a zoomed range just enough to retain a selected year when leaving the overview. */
export function includeWindowYear(window: Window | null, year: number | null, bounds: Bounds = WINDOW_BOUNDS): Window | null {
   if (!window || year === null || (year >= window[0] && year <= window[1])) return window;
   return panWindow(window, (year - Math.max(window[0], Math.min(window[1], year))) / (window[1] - window[0]), bounds);
}
export function panWindow([ lo, hi ]: Window, fraction: number, bounds: Bounds = WINDOW_BOUNDS): Window {
   const dx = Math.round((hi - lo) * fraction);
   return clampWindow(lo + dx, hi + dx, bounds) ?? [ ...bounds ];
}
/** The year a view with a year of its own opens on: the middle of the period, else 601 B.C.E. */
export const openingYear = (period: Window | null) => period ? (period[0] + period[1]) / 2 : -600;
export function windowLabel(window: Window | null, locale: Locale): string {
   return window ? formatRange(...window, locale) : translate(locale, 'timeline.period.all');
}

/** The part of a time scale a zoom button needs: viewBox x of a year and back, and the main zone's edges. */
export interface AnchorScale { x(year: number): number | null; invert(x: number): number | null; readonly mainStart: number; readonly mainEnd: number }
/**
 * The year a zoom button keeps in place: where it is in the drawing (`fraction` of the main zone) and on screen
 * (`offset`, screen px from the left edge of what is on screen, as `ChartScrollApi.anchor` takes it).
 */
export interface ZoomAnchor { value: number; fraction: number; offset: number }
/**
 * Where a zoom button zooms (final audit I-1): the first year of `prefer` that is on screen (the year line, then the
 * selected chapter), else the year in the middle of what is on screen. `view` is the viewBox x range on screen (the
 * scrolled-to part of a phone's drawing), `unitPx` the screen px per viewBox unit (`ChartScrollApi.unitPx`); `offset`
 * is the anchor's distance from the left edge of `view`, in screen px. Null when no year can be read there.
 */
export function zoomAnchor(scale: AnchorScale, view: readonly [ number, number ], prefer: ReadonlyArray<number | null>, unitPx = 1): ZoomAnchor | null {
   const span = scale.mainEnd - scale.mainStart;
   if (!(span > 0)) return null;
   let lo = Math.max(view[0], scale.mainStart), hi = Math.min(view[1], scale.mainEnd);
   if (!(hi > lo)) [ lo, hi ] = [ scale.mainStart, scale.mainEnd ];
   let x: number | null = null, value: number | null = null;
   for (const year of prefer) {
      const at = year === null ? null : scale.x(year);
      if (at !== null && at >= lo && at <= hi) { x = at; value = year; break; }
   }
   if (value === null) {
      x = (lo + hi) / 2;
      value = scale.invert(x);
   }
   if (value === null || x === null) return null;
   return { value, fraction: (x - scale.mainStart) / span, offset: (x - view[0]) * unitPx };
}
/**
 * The window `factor` times narrower (wider under 1) than `from` that keeps the anchor where it is in the drawing,
 * clamped to `bounds`: a zoom button never throws away what is on screen (final audit I-1). Null when it covers `bounds`.
 */
export function zoomWindowAt(from: Window, factor: number, anchor: Pick<ZoomAnchor, 'value' | 'fraction'>, bounds: Bounds = WINDOW_BOUNDS): Window | null {
   if (!(factor > 0)) return from;
   const span = (from[1] - from[0]) / factor;
   const lo = anchor.value - anchor.fraction * span;
   return clampWindow(lo, lo + span, bounds);
}
