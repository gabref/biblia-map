import { translate, type Locale } from '../../../i18n';
import { entryName } from '../../../timeline/format/entries';
import { txt } from '../../../timeline/format/text';
import type { RefersTo, Fulfilment, When } from '../../../timeline/contract';
import type { TimelineStore } from '../../../timeline/data/store';
import { whenBounds } from '../../../timeline/format/dates';
import { rangeText } from './mainLayout';

export type Target = { kind: 'event' | 'person' | 'group'; id: string }
   | { kind: 'years'; lo: number; hi: number } | { kind: 'future' };

export function parseTarget(value: string | null, store?: TimelineStore): Target | null {
   if (!value) return null;
   if (value === 'future') return { kind: 'future' };
   if (value.startsWith('year:')) {
      const match = /^year:(-?\d+)\.\.(-?\d+)$/.exec(value);
      if (!match) return null;
      const lo = Number(match[1]), hi = Number(match[2]);
      return Number.isSafeInteger(lo) && Number.isSafeInteger(hi) && lo <= hi ? { kind: 'years', lo, hi } : null;
   }
   const entry = store?.get(value);
   if (entry && (entry.kind === 'event' || entry.kind === 'person' || entry.kind === 'group')) {
      return { kind: entry.kind, id: entry.row.id };
   }
   return { kind: 'event', id: value };
}
export function formatTarget(target: Target | null): string | null {
   if (!target) return null;
   if (target.kind === 'years') return 'year:' + target.lo + '..' + target.hi;
   return target.kind === 'future' ? 'future' : target.id;
}
function overlaps(when: When | null, target: Extract<Target, { kind: 'years' }>) {
   const { lo, hi } = whenBounds(when);
   return (lo !== null || hi !== null) && (lo ?? -Infinity) <= target.hi + 0.5 && (hi ?? Infinity) >= target.lo - 0.5;
}
export function referenceMatches(item: RefersTo, target: Target | null): boolean {
   switch (target?.kind) {
      case 'years': return overlaps(item.at, target);
      case 'event': return item.target === 'event' && item.event === target.id;
      case 'person': return item.target === 'person' && item.person === target.id;
      case 'future': return item.target === 'future';
      default: return false;
   }
}
export function fulfilmentMatches(item: Fulfilment, target: Target | null): boolean {
   switch (target?.kind) {
      case 'years': return overlaps(item.when, target);
      case 'event': return item.event === target.id;
      case 'person': return item.people.includes(target.id);
      case 'future': return item.future;
      default: return false;
   }
}
export function whoSpeaks(store: TimelineStore, target: Target): { chapters: string[]; prophecies: string[] } {
   return {
      chapters: store.chapters().filter(c => c.refersTo?.some(r => referenceMatches(r, target))).map(c => c.id),
      prophecies: store.prophecies().filter(p => p.fulfilments.some(f => fulfilmentMatches(f, target))).map(p => p.id),
   };
}

export function referenceText(item: RefersTo, store: TimelineStore, locale: Locale) {
   const id = item.target === 'event' ? item.event : item.target === 'person' ? item.person : null;
   const entry = id && store.get(id);
   const label = txt(item.label, locale) || (entry ? entryName(entry, store, locale) : id);
   const name = label || translate(locale, item.target === 'future' ? 'timeline.main.stillFuture' : 'timeline.main.period');
   // `named`: false when the target is only a kind ("Period"); a card then prints only the dates (design m-7).
   return { name, named: !!label, date: item.target === 'future' ? translate(locale, 'timeline.year.future') : rangeText(item.at, locale),
      mode: translate(locale, `timeline.mode.${item.mode ?? 'about'}`), direction: item.forward === null ? '' : item.forward ? '→' : '←' };
}
