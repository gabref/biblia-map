import { useEffect, useState } from 'react';
import { ErrorState } from '../../../components/ErrorState';
import { LoadingShimmer } from '../../../components/LoadingShimmer';
import { Sheet } from '../../../components/ui/Sheet';
import { useAsyncData } from '../../../hooks/useAsyncData';
import { useLocale, useT, type Locale } from '../../../i18n';
import { AppLink } from '../../../routing/AppLink';
import { researchHref, type RouteParams } from '../../../routing/routes';
import type { ChecklistItem, EntryKind } from '../../../timeline/contract';
import { loadArticleBody, loadChecklists, loadTimelineManifest, TimelineManifestLoadError, TimelineOutOfDateError } from '../../../timeline/data/loader';
import { getTimelineStore, type TimelineStore } from '../../../timeline/data/store';
import { txt } from '../../../timeline/format/text';
import { EntryCard } from '../../../timeline/ui/EntryCard';
import { ReviewMark } from '../../../timeline/ui/ReviewMark';
import { TimelineLayout } from '../../../timeline/ui/TimelineLayout';
import { UnverifiedLinksNote } from '../../../timeline/ui/UnverifiedLinksNote';
import type { SetFile, TimelineViewProps } from '../../../timeline/views';
import { MarksBar } from './ExportDialog';
import { loadMarks, saveMarks, toggleMark, type Marks } from './marks';
import { ReviewTable } from './ReviewTable';
import './review.css';

const kindFiles: Record<EntryKind, SetFile> = {
   region: 'core.json', place: 'core.json', group: 'core.json', lineage: 'core.json',
   person: 'people.json', event: 'events.json', chapter: 'chapters.json', prophecy: 'prophecies.json',
   fulfilment: 'prophecies.json', territory: 'territories.json', journey: 'journeys.json',
};

async function loadDetail(item: ChecklistItem, store: TimelineStore, locale: Locale) {
   if (!item.entry || !item.entryKind) return null;
   if (item.entryKind === 'article') {
      await store.load([ 'research/index.json' ]);
      const article = store.researchIndex()?.articles.find(article => article.id === item.entry);
      if (!article) return null;
      const lang = ([ locale, 'it', 'en', 'pt' ] as const).find(lang => article.bodies[lang]);
      if (lang) await loadArticleBody('all', article, lang);
      return { kind: 'article', article } as const;
   }
   const file = kindFiles[item.entryKind];
   // The core index supplies redirects, minor ids and the regions named by entry cards.
   await store.load(file === 'core.json' ? [ file ] : [ 'core.json', file ]);
   const entry = await store.resolve(item.entry);
   return entry ? { kind: 'entry', entry } as const : null;
}

function EntrySheet({ item, store, params, onClose }: {
   item: ChecklistItem; store: TimelineStore; params: RouteParams; onClose(): void;
}): React.ReactElement {
   const t = useT(), locale = useLocale();
   const [ attempt, setAttempt ] = useState(0);
   const { data, isLoading, error } = useAsyncData(() => loadDetail(item, store, locale), [ item, store, locale, attempt ]);
   return <Sheet open side="right" title={txt(item.name, locale)} onClose={onClose}>
      {isLoading ? <LoadingShimmer rows={3} label={t('timeline.loading')} />
         : error ? <ErrorState title={t('timeline.error.title')} error={error} onRetry={() => setAttempt(n => n + 1)} />
         : !data ? <p>{t('timeline.notShown')}</p>
         : data.kind === 'entry' ? <EntryCard entry={data.entry} store={store} params={params} headingLevel={3} />
         : <article>
            <h3>{txt(data.article.title, locale)}</h3>
            <ReviewMark review={data.article.review} />
            <p>{txt(data.article.summary, locale)}</p>
            <UnverifiedLinksNote count={data.article.unverifiedLinks} />
            <AppLink href={researchHref(data.article.id, params)}>{t('timeline.review.articleLink')}</AppLink>
         </article>}
   </Sheet>;
}

async function loadReview() {
   const manifest = await loadTimelineManifest();
   return { store: getTimelineStore('all', manifest), file: await loadChecklists() };
}

export function ReviewPage({ params }: TimelineViewProps): React.ReactElement {
   const t = useT();
   const [ attempt, setAttempt ] = useState(0);
   const { data, error } = useAsyncData(loadReview, [ attempt ]);
   const [ saved, setSaved ] = useState(loadMarks);
   const [ opened, setOpened ] = useState<ChecklistItem | null>(null);
   const allParams = { ...params, set: undefined };

   useEffect(() => {
      const robots = document.createElement('meta');
      robots.name = 'robots';
      robots.content = 'noindex';
      document.head.append(robots);
      return () => robots.remove();
   }, []);

   function update(marks: Marks) {
      const persistent = saveMarks(marks);
      setSaved({ marks, persistent });
   }
   const incompatible = error instanceof TimelineOutOfDateError;
   const reload = incompatible || error instanceof TimelineManifestLoadError;
   return <TimelineLayout view="review" title={t('timeline.review.title')} description={t('timeline.review.description')} showSetSwitch={false}>
      {error ? <ErrorState title={t(incompatible ? 'timeline.error.outOfDate' : 'timeline.error.title')}
         error={error} onRetry={reload ? undefined : () => setAttempt(n => n + 1)} />
         : data ? <ReviewTable file={data.file} marks={saved.marks} params={allParams} onOpen={setOpened}
            onToggle={item => update(toggleMark(saved.marks, item))} />
         : <LoadingShimmer rows={6} label={t('timeline.loading')} />}
      <MarksBar marks={saved.marks} persistent={saved.persistent} onClear={() => update({ checked: [], unchecked: [] })} />
      {opened && data && <EntrySheet item={opened} store={data.store} params={allParams} onClose={() => setOpened(null)} />}
   </TimelineLayout>;
}
