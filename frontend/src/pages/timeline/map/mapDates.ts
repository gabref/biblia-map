import { translate, type Locale } from '../../../i18n';
import type { When } from '../../../timeline/contract';
import { formatDated, whenAlternatives } from '../../../timeline/format/dates';

export function formatAlternatives(when: When | null, locale: Locale): string {
   return whenAlternatives(when).map(alt => {
      const date = formatDated(alt, locale);
      return alt.chronology === 'secular' ? date : date + ' · ' + translate(locale, 'timeline.entry.jwChronology');
   }).join(' / ');
}

export function formatMapDate(when: When | null, locale: Locale): string {
   const date = formatDated(when, locale);
   const alternatives = formatAlternatives(when, locale);
   return alternatives ? `${date} (${translate(locale, 'timeline.entry.altDating')} · ${alternatives})` : date;
}
