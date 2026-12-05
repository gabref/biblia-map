import { translate, type Locale } from '../../../i18n';
import type { AltDate, Fulfilment, When } from '../../../timeline/contract';
import type { TimelineStore } from '../../../timeline/data/store';
import { formatDated, whenAlternatives } from '../../../timeline/format/dates';
import { txt } from '../../../timeline/format/text';

export function axisYear(year: number, locale: Locale): string {
   return formatDated({ lo: year, hi: year, q: 'exact', p: 'year' }, locale);
}

function alternativeText(alt: AltDate, locale: Locale): string {
   if (alt.chronology === 'secular') return formatDated(alt, locale);
   if ('from' in alt && (alt.from?.chronology || alt.to?.chronology)) {
      return [alt.from, alt.to].map(edge => edge ? alternativeText(edge, locale) : formatDated(null, locale)).join('–');
   }
   return formatDated(alt, locale) + ' · ' + translate(locale, 'timeline.entry.jwChronology');
}

export function alternativeDates(when: When | null, locale: Locale): string[] {
   return whenAlternatives(when).map(alt => alternativeText(alt, locale));
}

export function dateText(when: When | null, locale: Locale): string {
   if (!when) return translate(locale, 'timeline.prophecies.undated');
   const alternatives = alternativeDates(when, locale);
   const primary = formatDated(when, locale);
   return alternatives.length ? [primary, translate(locale, 'timeline.entry.altDating'), ...alternatives].join(' · ') : primary;
}

export function fulfilmentDate(f: Fulfilment, locale: Locale): string {
   return f.future ? translate(locale, 'timeline.year.future') : dateText(f.when, locale);
}

export function fulfilmentName(f: Fulfilment, store: TimelineStore, locale: Locale): string {
   const event = f.event && store.get(f.event);
   return txt(f.label, locale) || (event && event.kind === 'event' && txt(event.row.title, locale))
      || translate(locale, `timeline.fulfilment.${f.kind}`);
}

export function zoneName(f: Fulfilment, locale: Locale): string {
   const zone = f.zoneEnd ?? f.zone;
   return zone === 'gap' ? translate(locale, 'timeline.zone.gap')
      : translate(locale, `timeline.prophecies.zone.${zone === 'main' ? 'bible' : zone}`);
}
