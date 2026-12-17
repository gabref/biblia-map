import { ChevronLeft } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ErrorState } from '../../components/ErrorState';
import { Button, buttonClassName } from '../../components/ui/Button';
import { Chip } from '../../components/ui/Chip';
import { EmptyState } from '../../components/ui/EmptyState';
import { Skeleton } from '../../components/ui/Skeleton';
import { useAsyncData } from '../../hooks/useAsyncData';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { formatDateIn, useLocale, useT, type Locale } from '../../i18n';
import { AppLink } from '../../routing/AppLink';
import type { ResearchPageProps } from '../../routing/pageRegistry';
import { bookNumberFromSlug, contributeHref, navigate, researchHref, researchSubmitHref, useRoute, type RouteParams } from '../../routing/routes';
import type { ArticleSummary, ResearchIndex, SetId } from '../../timeline/contract';
import { useTimeline } from '../../timeline/data/hooks';
import { loadArticleBody } from '../../timeline/data/loader';
import { chapterColor } from '../../timeline/format/colors';
import { entryHref, entryKindKey } from '../../timeline/format/entries';
import { txt } from '../../timeline/format/text';
import { ContributedBy } from '../../timeline/ui/ContributedBy';
import { ReviewMark } from '../../timeline/ui/ReviewMark';
import { TimelineGate } from '../../timeline/ui/TimelineGate';
import { TimelineFilters } from '../../timeline/ui/TimelineFilters';
import { TimelineLayout } from '../../timeline/ui/TimelineLayout';
import { UnverifiedLinksNote } from '../../timeline/ui/UnverifiedLinksNote';
import { VirtualList } from '../../timeline/ui/VirtualList';
import { setViewParams, useViewParam } from '../../timeline/urlState';
import { FIRST_FILES } from '../../timeline/views';
import { ArticleBody } from './ArticleBody';
import { ResearchSources } from './ResearchSources';
import { ambiguousEntries, articleKind, bodyLanguages, filterArticles, pickBodyLang, relatedArticles, type ResearchKindFilter } from './researchList';
import './research.css';

interface ArticleProps {
   index: ResearchIndex;
   article: ArticleSummary;
   params: RouteParams;
}

const kinds: readonly ResearchKindFilter[] = ['all', 'chapter', 'event', 'person', 'prophecy', 'other'];

/** The list's search text and kind filter live in the URL (`q`, `kind`), so Back restores them. */
/** An article's "YYYY-MM-DD" in the reader's language ("Dec 5, 2026", "5 dic 2026"); the date itself, in UTC. */
function articleDate(iso: string, locale: Locale): string {
   return formatDateIn(locale, iso, { dateStyle: 'medium', timeZone: 'UTC' }) || iso;
}

function useListState(): { query: string; kind: ResearchKindFilter } {
   useRoute();
   const search = new URLSearchParams(window.location.search);
   const kind = search.get('kind');
   return { query: search.get('q') ?? '', kind: kinds.find(k => k === kind) ?? 'all' };
}
function withListState(href: string, query: string, kind: ResearchKindFilter): string {
   const url = new URL(href, window.location.origin);
   if (query) url.searchParams.set('q', query); else url.searchParams.delete('q');
   if (kind !== 'all') url.searchParams.set('kind', kind); else url.searchParams.delete('kind');
   return url.pathname + url.search + url.hash;
}

function ArticleList({ index, article, params }: { index: ResearchIndex; article?: ArticleSummary; params: RouteParams }): React.ReactElement {
   const t = useT(), locale = useLocale();
   const { query, kind } = useListState();
   const setListState = (nextQuery: string, nextKind: ResearchKindFilter) =>
      navigate(withListState(window.location.pathname + window.location.search, nextQuery, nextKind), { replace: true });
   const setQuery = (value: string) => setListState(value, kind);
   const setKind = (value: ResearchKindFilter) => setListState(query, value);
   const shown = useMemo(() => filterArticles(index, query, kind, locale), [index, query, kind, locale]);
   const counts = useMemo(() => {
      const counts = { all: index.articles.length, chapter: 0, event: 0, person: 0, prophecy: 0, other: 0 };
      for (const summary of index.articles) counts[articleKind(summary, index)]++;
      return counts;
   }, [index]);

   function renderRow(summary: ArticleSummary): React.ReactElement {
      const entryId = summary.about[0];
      const entry = index.entries[entryId];
      // A chapter id is <book slug>-<chapter> (contract §5).
      const book = entry?.kind === 'chapter' ? bookNumberFromSlug(entryId.slice(0, entryId.lastIndexOf('-'))) : null;
      return <button key={summary.id} type="button" className="research-row" aria-pressed={article?.id === summary.id}
         onClick={() => navigate(withListState(researchHref(summary.id, params), query, kind))}>
         <span className="research-bar" style={{ background: book ? chapterColor(book) : 'var(--ink-3)' }} />
         <span className="research-row-text">
            <strong>{txt(summary.title, locale)}</strong>
            <small>{t(entry ? entryKindKey(entry.kind) : 'research.kind.other')} · <time dateTime={summary.updated}>{articleDate(summary.updated, locale)}</time></small>
            <ReviewMark review={summary.review} />
         </span>
      </button>;
   }

   return <section className="panel research-list" aria-label={t('research.list')}>
      <input type="search" aria-label={t('research.search')} placeholder={t('research.search')}
         value={query} onChange={event => setQuery(event.target.value)} />
      <div className="research-controls">
         {kinds.map(k => <Chip key={k} tone="select" selected={k === kind} count={counts[k]} onClick={() => setKind(k)}>
            {t(`research.kind.${k}`)}
         </Chip>)}
      </div>
      {shown.length > 200 ? <VirtualList items={shown} rowHeight={80} maxHeight={820} renderRow={renderRow} label={t('research.results')} />
         : <div className="research-rows">{shown.map(renderRow)}</div>}
      {!shown.length && <EmptyState className="research-empty" title={t('research.noResults')}
         action={<Button onClick={() => setListState('', 'all')}>{t('research.clear')}</Button>} />}
      <p className="caption" aria-live="polite">{t('research.listNote', { shown: shown.length, total: counts.all })}</p>
   </section>;
}

function ResearchArticle({ article, index, params, set }: ArticleProps & { set: SetId }): React.ReactElement {
   const t = useT(), locale = useLocale();
   const requested = useViewParam('body');
   const { lang, fallback } = pickBodyLang(article, locale, bodyLanguages.find(lang => lang === requested) ?? null);
   const available = bodyLanguages.filter(lang => article.bodies[lang]);
   const [attempt, setAttempt] = useState(0);
   const body = useAsyncData(() => loadArticleBody(set, article, lang), [set, article, lang, attempt]);

   return <article className="panel research-article">
      <div className="research-language">
         <span className="caption">{t('research.bodyIn', { lang: t(`research.lang.${lang}`) })}</span>
         {available.length > 1 && <div className="research-controls">
            {available.map(language => <Chip key={language} tone="select" selected={lang === language}
               onClick={() => setViewParams({ body: language })}>{t(`research.lang.${language}`)}</Chip>)}
         </div>}
      </div>
      {fallback && <p className="research-notice">{t('research.notInYourLanguage', {
         wanted: t(`research.lang.${locale}`), shown: t(`research.lang.${lang}`),
      })}</p>}
      <h2>{txt(article.title, locale)}</h2>
      <div className="research-meta">
         {article.review === 'pending' ? <ReviewMark review={article.review} />
            : article.reviewedBy ? t('timeline.entry.reviewedBy', { name: article.reviewedBy }) : t('research.verified')}
         <span>{t('research.updated')} <time dateTime={article.updated}>{articleDate(article.updated, locale)}</time></span>
      </div>
      <p className="research-summary">{txt(article.summary, locale)}</p>
      <ContributedBy ids={article.contributedBy} />
      {body.error && <ErrorState title={t('timeline.error.title')} error={body.error} onRetry={() => setAttempt(n => n + 1)} />}
      {body.isLoading && <div aria-busy="true"><Skeleton lines={4} /></div>}
      {body.data && <ArticleBody blocks={body.data.blocks} lang={body.data.lang} params={params}
         ambiguous={ambiguousEntries(article, index, body.data.lang)} />}
      <UnverifiedLinksNote count={article.unverifiedLinks} />
   </article>;
}

function BackLink({ params }: { params: RouteParams }): React.ReactElement {
   const t = useT();
   const { query, kind } = useListState();
   return <AppLink className="research-back" href={withListState(researchHref(undefined, params), query, kind)}>
      <ChevronLeft size={18} aria-hidden="true" />{t('research.back')}
   </AppLink>;
}

function ArticleAside({ index, article, params }: ArticleProps): React.ReactElement {
   const t = useT(), locale = useLocale();
   const ambiguous = ambiguousEntries(article, index, locale);
   const related = relatedArticles(index, article.id);
   return <aside className="research-aside">
      <section className="panel">
         <h2 className="eyebrow">{t('research.references')}</h2>
         <ResearchSources key={article.id} sources={article.sources} params={params} />
         <details className="research-id">
            <summary>{t('research.details')}</summary>
            {t('research.id')} · {article.id}
         </details>
      </section>
      {article.about.length > 0 && <section className="panel" aria-label={t('research.open')}>
         <h2 className="eyebrow">{t('research.open')}</h2>
         {article.about.map(id => {
            const entry = index.entries[id];
            return <AppLink key={id} href={entryHref(id, entry.kind, params)}>
               {txt(entry.name, locale)}{ambiguous.has(id) && ` (${t(entryKindKey(entry.kind))})`}
            </AppLink>;
         })}
      </section>}
      <section className="panel">
         <h2 className="eyebrow">{t('research.related')}</h2>
         {related.length ? related.map(other => <Button key={other.id} variant="ghost" className="research-related"
            onClick={() => navigate(researchHref(other.id, params))}>{txt(other.title, locale)}</Button>)
            : <p className="caption">{t('research.noRelated')}</p>}
      </section>
   </aside>;
}

/** Names the open article in the tab title. Runs after the shell's own title effect, which would otherwise overwrite it. */
function useArticleTitle(title: string | null): void {
   const t = useT();
   const page = t('research.title');
   // A new location object on every href change (language chip, `?set=`, filters): the shell resets the title each time.
   const location = useRoute();
   useEffect(() => {
      if (!title) return undefined;
      let live = true;
      queueMicrotask(() => { if (live) document.title = t('shell.title.page', { page: `${title} · ${page}` }); });
      return () => { live = false; };
   }, [ title, page, t, location ]);
}

export function ResearchPage({ articleId, params }: ResearchPageProps): React.ReactElement {
   const t = useT();
   // Design 5.7: under 761px the list and the article are two states of the page, not two columns.
   const phone = useMediaQuery('(max-width: 760px)');
   const locale = useLocale();
   const state = useTimeline(FIRST_FILES.research);
   const openArticle = articleId && state.status === 'ready' ? state.store.researchIndex()?.articles.find(a => a.id === articleId) : undefined;
   useArticleTitle(openArticle ? txt(openArticle.title, locale) : null);
   // Load a fresh document for the analytics-free submission flow.
   return <TimelineLayout view="research" title={t('research.heroTitle')} description={t('research.description')}
      actions={!articleId && <>
         <AppLink className={buttonClassName('ghost')} href={contributeHref(params)}>{t('contribute.howLink')}</AppLink>
         <a className={buttonClassName()} href={researchSubmitHref(params)}>{t('submit.title')}</a>
      </>}>
      <TimelineFilters count={params.set === 'checked' ? 1 : 0} />
      <TimelineGate state={state} isEmpty={store => !articleId && store.researchIndex()?.articles.length === 0}>
         {store => {
            const index = store.researchIndex()!;
            if (phone && !articleId) return <div className="research-columns"><ArticleList index={index} params={params} /></div>;
            const article = articleId ? index.articles.find(a => a.id === articleId) : index.articles[0];
            if (!article) return articleId ? <EmptyState title={t('research.notFound')}
               description={store.set === 'checked' ? t('timeline.set.notInSet', { name: articleId }) : undefined}
               action={<AppLink href={researchHref(undefined, params)}>{t('research.backToList')}</AppLink>} />
               : <EmptyState title={t('research.empty')} />;
            if (phone) return <>
               <BackLink params={params} />
               <div className="research-columns">
                  <ResearchArticle index={index} article={article} params={params} set={store.set} />
                  <ArticleAside index={index} article={article} params={params} />
               </div>
            </>;
            return <>
               {!articleId && <ol className="research-steps">
                  {([1, 2, 3] as const).map(step => <li className="panel" key={step}>
                     <span className="eyebrow">{t(`research.step${step}.title`)}</span>
                     <strong>{t(`research.step${step}.text`)}</strong>
                  </li>)}
               </ol>}
               <div className="research-columns">
                  <ArticleList index={index} article={article} params={params} />
                  <ResearchArticle index={index} article={article} params={params} set={store.set} />
                  <ArticleAside index={index} article={article} params={params} />
               </div>
            </>;
         }}
      </TimelineGate>
   </TimelineLayout>;
}
