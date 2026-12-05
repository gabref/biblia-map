import { bookName, translate, type Locale, type MessageKey } from '../../i18n';
import { timelineHref, type RouteParams } from '../../routing/routes';
import type { Chapter, EntryKind, Section, SetId } from '../contract';
import type { EntryRef, TimelineStore } from '../data/store';
import { txt } from './text';

export function entryName(entry: EntryRef, _store: TimelineStore, locale: Locale): string {
   if (entry.kind === 'chapter') return `${bookName(entry.row.book, locale)} ${entry.row.chapter}`;
   if (entry.kind === 'fulfilment') return txt(entry.row.label, locale) || translate(locale, `timeline.fulfilment.${entry.row.kind}`);
   return txt('name' in entry.row ? entry.row.name : entry.row.title, locale);
}
export function chapterName(chapterId: string, store: TimelineStore, locale: Locale): string {
   const entry = store.get(chapterId);
   return entry?.kind === 'chapter' ? entryName(entry, store, locale) : chapterId;
}
export function entryKindKey(kind: EntryKind | 'article'): MessageKey { return `timeline.kind.${kind}`; }
export function entryHref(id: string, kind: EntryKind, params: RouteParams, store?: TimelineStore): string {
   switch (kind) {
      case 'chapter': return timelineHref('main', params, [ [ 'pin', id ] ]);
      case 'event': case 'group': return timelineHref('main', params, [ [ 'sel', id ] ]);
      case 'person': return timelineHref('regions', params, [ [ 'sel', id ] ]);
      case 'fulfilment': case 'prophecy': {
         const entry = store?.get(id);
         return timelineHref('prophecies', params, [ [ 'sel', entry?.kind === 'fulfilment' ? entry.prophecy.id : id ] ]);
      }
      case 'journey': return timelineHref('map', params, [ [ 'journey', id ] ]);
      case 'lineage': return timelineHref('genealogy', params, [ [ 'line', id ] ]);
      default: return timelineHref('map', params, [ [ 'pick', `${kind}:${id}` ] ]);
   }
}
export function refersState(chapter: Chapter, set: SetId, unverifiedLinks: number, section?: Section) {
   const refersTo = section?.refersTo === undefined ? chapter.refersTo : section.refersTo;
   if (refersTo?.length) return 'items';
   if (set === 'checked' && unverifiedLinks > 0) return 'notVerified';
   return refersTo ? 'selfAnchored' : 'notResearched';
}
