import { useEffect, useState } from 'react';
import { ErrorState } from '../../../components/ErrorState';
import { LoadingShimmer } from '../../../components/LoadingShimmer';
import { Sheet } from '../../../components/ui/Sheet';
import { useAsyncData } from '../../../hooks/useAsyncData';
import { useLocale, useT } from '../../../i18n';
import { AppLink } from '../../../routing/AppLink';
import { researchHref, type RouteParams } from '../../../routing/routes';
import type { ArticleSummary, ChecklistItem, EntryKind } from '../../../timeline/contract';
import { loadArticleBody, loadChecklists, loadTimelineManifest, TimelineManifestLoadError, TimelineOutOfDateError } from '../../../timeline/data/loader';
import { getTimelineStore, type TimelineStore } from '../../../timeline/data/store';
import { txt } from '../../../timeline/format/text';
import { EntryCard } from '../../../timeline/ui/EntryCard';
import { ReviewMark } from '../../../timeline/ui/ReviewMark';
import { TimelineLayout } from '../../../timeline/ui/TimelineLayout';
import { UnverifiedLinksNote } from '../../../timeline/ui/UnverifiedLinksNote';
import type { SetFile, TimelineViewProps } from '../../../timeline/views';
import { MarksBar } from './ExportDialog';
import { applyMarksEdit, effectiveStatus, loadMarks, MARKS_KEY, saveMarks, toggleMark, type Marks } from './marks';
import { ReviewTable } from './ReviewTable';
import './review.css';

const kindFiles: Record<EntryKind, SetFile> = {
   region: 'core.json', place: 'core.json', group: 'core.json', lineage: 'core.json',
   person: 'people.json', event: 'events.json', chapter: 'chapters.json', prophecy: 'prophecies.json',
   fulfilment: 'prophecies.json', territory: 'territories.json', journey: 'journeys.json',
};

async function loadDetail(item: ChecklistItem, store: TimelineStore) {
   if (!item.entry || !item.entryKind) return null;
   if (item.entryKind === 'article') {
      await store.load([ 'research/index.json' ]);
      const article = store.researchIndex()?.articles.find(article => article.id === item.entry);
      if (!article) return null;
      return { kind: 'article', article } as const;
   }
   const file = kindFiles[item.entryKind];
   // The core index supplies redirects, minor ids and the regions named by entry cards.
   await store.load(file === 'core.json' ? [ file ] : [ 'core.json', file ]);
   const entry = await store.resolve(item.entry);
   return entry ? { kind: 'entry', entry } as const : null;
}

function ArticleDetail({ article, params }: { article: ArticleSummary; params: RouteParams }): React.ReactElement {
   const t = useT(), locale = useLocale();
   const lang = ([ locale, 'it', 'en', 'pt' ] as const).find(lang => article.bodies[lang]);
   const [ attempt, setAttempt ] = useState(0);
   const { error } = useAsyncData(async () => lang ? loadArticleBody('all', article, lang) : null, [ article, lang, attempt ]);
   return <article>
      <h3>{txt(article.title, locale)}</h3>
      <ReviewMark review={article.review} />
      <p>{txt(article.summary, locale)}</p>
      <UnverifiedLinksNote count={article.unverifiedLinks} />
      <AppLink href={researchHref(article.id, params)}>{t('timeline.review.articleLink')}</AppLink>
      {error && <ErrorState title={t('timeline.review.bodyError')} error={error} onRetry={() => setAttempt(n => n + 1)} />}
   </article>;
}

function EntrySheet({ item, store, params, onClose }: {
   item: ChecklistItem; store: TimelineStore; params: RouteParams; onClose(): void;
}): React.ReactElement {
   const t = useT(), locale = useLocale();
   const [ attempt, setAttempt ] = useState(0);
   const { data, isLoading, error } = useAsyncData(() => loadDetail(item, store), [ item, store, attempt ]);
   return <Sheet open side="responsive" title={txt(item.name, locale)} onClose={onClose}>
      {isLoading ? <LoadingShimmer rows={3} label={t('timeline.loading')} />
         : error ? <ErrorState title={t('timeline.error.title')} error={error} onRetry={() => setAttempt(n => n + 1)} />
         : !data ? <p>{t('timeline.notShown')}</p>
         : data.kind === 'entry' ? <EntryCard entry={data.entry} store={store} params={params} headingLevel={3} suggest={false} />
         : <ArticleDetail article={data.article} params={params} />}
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
   const [ pending, setPending ] = useState<((current: Marks) => Marks)[]>([]);
   const marks = pending.reduce((current, edit) => edit(current), saved.marks);
   const [ opened, setOpened ] = useState<ChecklistItem | null>(null);
   const allParams = { ...params, set: undefined };

   useEffect(() => {
      const robots = document.createElement('meta');
      robots.name = 'robots';
      robots.content = 'noindex';
      document.head.append(robots);
      return () => robots.remove();
   }, []);

   useEffect(() => {
      function sync(event: StorageEvent) {
         if ((event.key === MARKS_KEY || event.key === null) && event.storageArea === localStorage) setSaved(loadMarks());
      }
      window.addEventListener('storage', sync);
      setSaved(loadMarks());
      return () => window.removeEventListener('storage', sync);
   }, []);

   function update(edit: (current: Marks) => Marks) {
      setPending(edits => [...edits, edit]);
      applyMarksEdit(() => {
         const current = loadMarks();
         const marks = edit(current.marks);
         setSaved(marks === current.marks ? current : { marks, persistent: saveMarks(marks) });
         setPending(edits => edits.filter(queued => queued !== edit));
      });
   }
   function toggle(item: ChecklistItem) {
      const shown = effectiveStatus(item, marks);
      update(current => effectiveStatus(item, current) === shown ? toggleMark(current, item) : current);
   }
   const incompatible = error instanceof TimelineOutOfDateError;
   const reload = incompatible || error instanceof TimelineManifestLoadError;
   return <TimelineLayout view="review" title={t('timeline.review.title')} description={t('timeline.review.description')} showSetSwitch={false}>
      {error ? <ErrorState title={t(incompatible ? 'timeline.error.outOfDate' : 'timeline.error.title')}
         error={error} onRetry={reload ? undefined : () => setAttempt(n => n + 1)} />
         : data ? <ReviewTable file={data.file} marks={marks} params={allParams} onOpen={setOpened}
            onToggle={toggle} />
         : <LoadingShimmer rows={6} label={t('timeline.loading')} />}
      <MarksBar marks={marks} persistent={saved.persistent} onClear={() => update(() => ({ checked: [], unchecked: [] }))} />
      {opened && data && <EntrySheet item={opened} store={data.store} params={allParams} onClose={() => setOpened(null)} />}
   </TimelineLayout>;
}
