import { translate, type Locale } from '../../../i18n';
import type { When } from '../../../timeline/contract';
import { formatDated, whenAlternatives } from '../../../timeline/format/dates';

export function alternativeDates(when: When | null, locale: Locale): string {
   return whenAlternatives(when).map(alt => {
      const date = formatDated(alt, locale);
      return alt.chronology === 'secular' ? date : date + ' · ' + translate(locale, 'timeline.entry.jwChronology');
   }).join(', ');
}

export function regionDate(when: When | null, locale: Locale): string {
   const main = formatDated(when, locale);
   const alternatives = alternativeDates(when, locale);
   return alternatives ? [main, translate(locale, 'timeline.entry.altDating'), alternatives].join(' · ') : main;
}
