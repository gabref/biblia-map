import { useQueryParam, navigate } from '../routing/routes';

export type ViewParam = 'pin' | 'sel' | 'win' | 'year' | 'era' | 'line' | 'mode' | 'body' | 'pick' | 'journey';
export function useViewParam(name: ViewParam): string | null {
   return useQueryParam(name);
}
export function setViewParams(patch: Partial<Record<ViewParam, string | null>>): void {
   const url = new URL(window.location.href);
   for (const [ key, value ] of Object.entries(patch)) {
      if (value == null) url.searchParams.delete(key);
      else url.searchParams.set(key, value);
   }
   // Unchanged (a scrub or a drag within one year): no history call. Safari throws after 100 replaceState calls in
   // 10s (final review, pre-existing note on the Map time bar).
   if (url.href === window.location.href) return;
   navigate(url.pathname + url.search + url.hash, { replace: true });
}
export function parseWindow(value: string | null): [ number, number ] | null {
   const match = /^(-?\d+)\.\.(-?\d+)$/.exec(value ?? '');
   if (!match) return null;
   const lo = Number(match[1]), hi = Number(match[2]);
   return Number.isSafeInteger(lo) && Number.isSafeInteger(hi) && lo < hi ? [ lo, hi ] : null;
}
export function formatWindow(window: [ number, number ] | null): string | null { return window?.join('..') ?? null; }
export function parseYear(value: string | null): number | null {
   if (!value || !/^-?\d+$/.test(value)) return null;
   const year = Number(value);
   return year >= -4100 && year <= 2100 ? year : null;
}
