import { translate, type Locale } from '../../../i18n';
import type { Group, When } from '../../../timeline/contract';
import { formatDated, formatWhen, isSpan, whenAlternatives } from '../../../timeline/format/dates';
import { MAIN_BOUNDS } from '../../../timeline/scale/timeScale';

export function alternativeDates(when: When | null, locale: Locale): string {
   return whenAlternatives(when).map(alt => {
      const date = formatDated(alt, locale);
      return alt.chronology === 'secular' ? date : date + ' · ' + translate(locale, 'timeline.entry.jwChronology');
   }).join(', ');
}

/** The start of a state of our time with no end: it is still there, and its dates read "from 1946 C.E.". */
const since = (when: When | null) => when && isSpan(when) && !when.to && (when.from?.lo ?? 0) > MAIN_BOUNDS[1] ? when.from : null;
const from = (date: string, locale: Locale) => translate(locale, 'timeline.main.from', { date });

/** The dates printed on a kingdom's band. World history gives its years alone: the card says their chronology and the other dates. */
export function bandDate({ when, scope }: Group, locale: Locale): string {
   const start = since(when);
   return scope === 'bible' ? regionDate(when, locale) : start ? from(formatWhen(start, locale), locale) : formatWhen(when, locale);
}

export function regionDate(when: When | null, locale: Locale): string {
   const start = since(when);
   const main = start ? from(formatDated({ chronology: when!.chronology, ...start }, locale), locale) : formatDated(when, locale);
   const alternatives = alternativeDates(when, locale);
   return alternatives ? [main, translate(locale, 'timeline.entry.altDating'), alternatives].join(' · ') : main;
}
