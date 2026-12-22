import { translate, type Locale } from '../../i18n';
import type { AltDate, Instant, Source, Span, When } from '../contract';

export function isSpan(when: When | AltDate): when is Span { return 'from' in when; }
export function whenBounds(when: When | null): { lo: number | null; hi: number | null } {
   if (!when) return { lo: null, hi: null };
   return isSpan(when) ? { lo: when.from?.lo ?? null, hi: when.to?.hi ?? null } : { lo: when.lo, hi: when.hi };
}
/**
 * The year of a date that names one year (exact or circa), else null: a "between" range, before/after and spans are
 * never shown as one exact year (owner rule 2026-12-09, PM ruling).
 */
export function singleYear(when: When | Instant | null | undefined): number | null {
   if (!when || isSpan(when) || (when.q !== 'exact' && when.q !== 'circa')) return null;
   const year = when.lo ?? when.hi;
   return year !== null && Number.isFinite(year) ? Math.round(year) : null;
}
export function whenMid(when: When | null): number | null {
   const { lo, hi } = whenBounds(when);
   return lo !== null && hi !== null ? (lo + hi) / 2 : lo ?? hi;
}
/**
 * Busy years (owner rule 2026-12-09), the one count of every view: how many of these years fall on each whole year
 * (rounded), unknown ones (null, undefined, not finite) left out. `into`: add to these counts.
 *
 * The caller picks the year each date counts at: most views pass the middle of a date (`whenMid`, so a "between 60 and
 * 65" weighs on 63); a view that labels busy years as exact years passes `singleYear` (Prophecies, the canon band); Main
 * counts a referred span at both ends and the Map an event period at its start.
 */
export function countYears(years: Iterable<number | null | undefined>, into = new Map<number, number>()): Map<number, number> {
   for (const year of years) {
      if (year === null || year === undefined || !Number.isFinite(year)) continue;
      const whole = Math.round(year);
      into.set(whole, (into.get(whole) ?? 0) + 1);
   }
   return into;
}
/** The number people read, without the era: 600 for 600 B.C.E. (astronomical −599), 100 for 100 C.E. */
export function formatYearNumber(year: number): string {
   year = Math.round(year);
   return String(year <= 0 ? 1 - year : year);
}
export function formatYear(year: number, locale: Locale): string {
   return translate(locale, Math.round(year) <= 0 ? 'timeline.year.bce' : 'timeline.year.ce', { year: formatYearNumber(year) });
}
export function formatRange(lo: number | null, hi: number | null, locale: Locale): string {
   const unknown = translate(locale, 'timeline.year.unknown');
   if (lo === hi) return lo === null ? unknown : formatYear(lo, locale);
   const end = hi === null ? unknown : formatYear(hi, locale);
   if (lo === null) return `${unknown}–${end}`;
   const sameEra = hi !== null && (lo <= 0) === (hi <= 0);
   return `${sameEra ? formatYearNumber(lo) : formatYear(lo, locale)}–${end}`;
}
export function formatWhen(when: When | null, locale: Locale): string {
   if (!when) return translate(locale, 'timeline.year.unknown');
   if (isSpan(when)) {
      if ((when.from && when.from.q !== 'exact') || (when.to && when.to.q !== 'exact')) {
         return `${formatWhen(when.from, locale)}–${formatWhen(when.to, locale)}`;
      }
      return formatRange(when.from?.lo ?? null, when.to?.hi ?? null, locale);
   }
   if (when.q === 'between' || when.q === 'exact') return formatRange(when.lo, when.hi, locale);
   const year = when.lo ?? when.hi;
   return translate(locale, `timeline.year.${when.q}`, { date: year === null ? translate(locale, 'timeline.year.unknown') : formatYear(year, locale) });
}
export function formatDated(when: When | AltDate | null, locale: Locale): string {
   if (when?.chronology === 'secular') return `${formatWhen(when, locale)} · ${translate(locale, 'timeline.entry.secular')}`;
   if (when && isSpan(when) && (when.from?.chronology || when.to?.chronology)) {
      return `${formatDated(when.from, locale)}–${formatDated(when.to, locale)}`;
   }
   return formatWhen(when, locale);
}
export function whenAlternatives(when: When | null): AltDate[] {
   const alternatives = [ ...(when?.alt ?? []) ];
   if (when && isSpan(when)) alternatives.push(...(when.from?.alt ?? []), ...(when.to?.alt ?? []));
   return alternatives;
}
/** Every source a date names: its own, those of its two ends and those of its alternatives. */
export function whenSources(when: When | AltDate | null): Source[] {
   if (!when) return [];
   const parts = [ ...(isSpan(when) ? [ when.from, when.to ] : []), ...('alt' in when && when.alt || []) ];
   return [ ...(when.sources ?? []), ...parts.flatMap(whenSources) ];
}
export function edgeKnown(instant: Instant | null): boolean {
   return instant !== null && instant.lo !== null && (instant.q === 'exact' || instant.q === 'circa');
}
