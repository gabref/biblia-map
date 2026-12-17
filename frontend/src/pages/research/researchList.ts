import type { Locale } from '../../i18n';
import type { ArticleSummary, Lang, ResearchIndex } from '../../timeline/contract';
import { txt } from '../../timeline/format/text';

export type ResearchKindFilter = 'all' | 'chapter' | 'event' | 'person' | 'prophecy' | 'other';
export const bodyLanguages: readonly Lang[] = ['it', 'en', 'pt'];

export function articleKind(summary: ArticleSummary, index: ResearchIndex): Exclude<ResearchKindFilter, 'all'> {
   const kind = index.entries[summary.about[0]]?.kind;
   switch (kind) {
      case 'chapter': case 'event': case 'person': case 'prophecy': return kind;
      case 'fulfilment': return 'prophecy';
      default: return 'other';
   }
}

/** An article can link to an event and a prophecy with the same translated title. */
export function ambiguousEntries(article: ArticleSummary, index: ResearchIndex, lang: Lang): Set<string> {
   const name = (id: string) => index.entries[id].name[lang] ?? index.entries[id].name.en;
   return new Set(article.about.filter(id => article.about.some(other => other !== id && name(other) === name(id))));
}

function fold(text: string): string {
   return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

export function filterArticles(index: ResearchIndex, query: string, kind: ResearchKindFilter, locale: Locale): ArticleSummary[] {
   const needle = fold(query.trim());
   return index.articles.filter(article => {
      if (kind !== 'all' && articleKind(article, index) !== kind) return false;
      return !needle || [article.title, article.summary].some(field =>
         fold(txt(field, locale)).includes(needle) || fold(field.en).includes(needle));
   });
}

export function relatedArticles(index: ResearchIndex, id: string): ArticleSummary[] {
   const article = index.articles.find(candidate => candidate.id === id);
   if (!article) return [];
   const related = new Set(article.about.flatMap(entry => index.byEntry[entry] ?? []));
   return index.articles.filter(candidate => candidate.id !== id && related.has(candidate.id));
}

export function pickBodyLang(summary: ArticleSummary, locale: Locale, requested: Lang | null): { lang: Lang; fallback: boolean } {
   if (requested && summary.bodies[requested]) return { lang: requested, fallback: false };
   if (summary.bodies[locale]) return { lang: locale, fallback: false };
   // Contract §7 guarantees at least one body.
   return { lang: bodyLanguages.find(lang => summary.bodies[lang])!, fallback: true };
}
