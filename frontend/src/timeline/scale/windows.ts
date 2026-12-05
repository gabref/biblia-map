import { translate, type Locale } from '../../i18n';
import { formatRange } from '../format/dates';

export const MIN_WINDOW = 20;
export const WINDOW_BOUNDS = [ -4025, 104 ] as const;
type Bounds = readonly [ number, number ];
type Window = [ number, number ];

export function clampWindow(lo: number, hi: number, bounds: Bounds = WINDOW_BOUNDS): Window | null {
   const span = Math.max(MIN_WINDOW, Math.round(hi - lo));
   if (span >= bounds[1] - bounds[0]) return null;
   const start = Math.max(bounds[0], Math.min(bounds[1] - span, Math.round((lo + hi - span) / 2)));
   return [ start, start + span ];
}
export function zoomWindow(window: Window | null, factor: number, centre?: number, bounds: Bounds = WINDOW_BOUNDS): Window | null {
   if (!(factor > 0)) return window;
   const [ lo, hi ] = window ?? bounds;
   const anchor = centre ?? (lo + hi) / 2;
   const middle = window ? anchor + ((lo + hi) / 2 - anchor) / factor : anchor;
   const half = (hi - lo) / (2 * factor);
   return clampWindow(Math.round(middle - half), Math.round(middle + half), bounds);
}
export function panWindow([ lo, hi ]: Window, fraction: number, bounds: Bounds = WINDOW_BOUNDS): Window {
   const dx = Math.round((hi - lo) * fraction);
   return clampWindow(lo + dx, hi + dx, bounds) ?? [ ...bounds ];
}
export function windowLabel(window: Window | null, locale: Locale): string {
   return window ? formatRange(...window, locale) : translate(locale, 'timeline.period.all');
}
