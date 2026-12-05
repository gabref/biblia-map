import { useMemo, useState } from 'react';
import { ErrorState } from '../../components/ErrorState';
import { EmptyState } from '../../components/ui/EmptyState';
import { Skeleton } from '../../components/ui/Skeleton';
import { useAsyncData } from '../../hooks/useAsyncData';
import { useLocale, useT } from '../../i18n';
import { AppLink } from '../../routing/AppLink';
import type { ResearchPageProps } from '../../routing/pageRegistry';
import { bookNumberFromSlug, navigate, researchHref, type RouteParams } from '../../routing/routes';
import type { ArticleSummary, ResearchIndex, SetId } from '../../timeline/contract';
import { useTimeline } from '../../timeline/data/hooks';
import { loadArticleBody } from '../../timeline/data/loader';
import { chapterColor } from '../../timeline/format/colors';
import { entryHref, entryKindKey } from '../../timeline/format/entries';
import { txt } from '../../timeline/format/text';
import { ReviewMark } from '../../timeline/ui/ReviewMark';
import { SourceList } from '../../timeline/ui/SourceList';
import { TimelineGate } from '../../timeline/ui/TimelineGate';
import { TimelineLayout } from '../../timeline/ui/TimelineLayout';
import { UnverifiedLinksNote } from '../../timeline/ui/UnverifiedLinksNote';
import { VirtualList } from '../../timeline/ui/VirtualList';
import { setViewParams, useViewParam } from '../../timeline/urlState';
import { FIRST_FILES } from '../../timeline/views';
import { ArticleBody } from './ArticleBody';
import { articleKind, bodyLanguages, filterArticles, pickBodyLang, relatedArticles, type ResearchKindFilter } from './researchList';
import './research.css';

interface ArticleProps {
   article: ArticleSummary;
   params: RouteParams;
}

const kinds: readonly ResearchKindFilter[] = ['all', 'chapter', 'event', 'person', 'prophecy', 'other'];

function ArticleList({ index, article, params }: ArticleProps & { index: ResearchIndex }): React.ReactElement {
   const t = useT(), locale = useLocale();
   const [query, setQuery] = useState('');
   const [kind, setKind] = useState<ResearchKindFilter>('all');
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
      return <button key={summary.id} type="button" className="research-row" aria-pressed={article.id === summary.id}
         onClick={() => navigate(researchHref(summary.id, params))}>
         <span className="research-bar" style={{ background: book ? chapterColor(book) : 'var(--ink-3)' }} />
         <span className="research-row-text">
            <strong>{txt(summary.title, locale)}</strong>
            <small>{t(entry ? entryKindKey(entry.kind) : 'research.kind.other')} · <time dateTime={summary.updated}>{summary.updated}</time></small>
            <ReviewMark review={summary.review} />
         </span>
      </button>;
   }

   return <section className="panel research-list" aria-label={t('research.list')}>
      <input type="search" aria-label={t('research.search')} placeholder={t('research.search')}
         value={query} onChange={event => setQuery(event.target.value)} />
      <div className="research-controls">
         {kinds.map(k => <button key={k} type="button" aria-pressed={k === kind} onClick={() => setKind(k)}>
            {t(`research.kind.${k}`)} <span>{counts[k]}</span>
         </button>)}
      </div>
      {shown.length > 200 ? <VirtualList items={shown} rowHeight={80} maxHeight={820} renderRow={renderRow} label={t('research.results')} />
         : <div className="research-rows">{shown.map(renderRow)}</div>}
      {!shown.length && <p>{t('research.empty')}</p>}
      <p className="caption" aria-live="polite">{t('research.listNote', { shown: shown.length, total: counts.all })}</p>
   </section>;
}

function ResearchArticle({ article, params, set }: ArticleProps & { set: SetId }): React.ReactElement {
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
            {available.map(language => <button type="button" key={language} aria-pressed={lang === language}
               onClick={() => setViewParams({ body: language })}>{t(`research.lang.${language}`)}</button>)}
         </div>}
      </div>
      {fallback && <p className="research-notice">{t('research.notInYourLanguage', {
         wanted: t(`research.lang.${locale}`), shown: t(`research.lang.${lang}`),
      })}</p>}
      <h2>{txt(article.title, locale)}</h2>
      <p className="research-summary">{txt(article.summary, locale)}</p>
      {body.error && <ErrorState title={t('timeline.error.title')} error={body.error} onRetry={() => setAttempt(n => n + 1)} />}
      {body.isLoading && <div aria-busy="true"><Skeleton lines={4} /></div>}
      {body.data && <ArticleBody blocks={body.data.blocks} lang={body.data.lang} params={params} />}
      <UnverifiedLinksNote count={article.unverifiedLinks} />
   </article>;
}

function ArticleAside({ index, article, params }: ArticleProps & { index: ResearchIndex }): React.ReactElement {
   const t = useT(), locale = useLocale();
   const related = relatedArticles(index, article.id);
   return <aside className="research-aside">
      <section className="panel">
         <h2 className="eyebrow">{t('research.details')}</h2>
         <dl>
            <dt>{t('research.id')}</dt><dd className="mono">{article.id}</dd>
            <dt>{t('research.updated')}</dt><dd><time dateTime={article.updated}>{article.updated}</time></dd>
            <dt>{t('research.review')}</dt><dd>{article.review === 'pending' ? <ReviewMark review={article.review} />
               : article.reviewedBy ? t('timeline.entry.reviewedBy', { name: article.reviewedBy }) : t('research.verified')}</dd>
            <dt>{t('timeline.entry.sources')}</dt><dd><SourceList sources={article.sources} params={params} /></dd>
         </dl>
      </section>
      {article.about.length > 0 && <section className="panel" aria-label={t('research.open')}>
         <h2 className="eyebrow">{t('research.open')}</h2>
         {article.about.map(id => {
            const entry = index.entries[id];
            return <AppLink key={id} href={entryHref(id, entry.kind, params)}>{txt(entry.name, locale)}</AppLink>;
         })}
      </section>}
      <section className="panel">
         <h2 className="eyebrow">{t('research.related')}</h2>
         {related.length ? related.map(other => <button key={other.id} type="button"
            onClick={() => navigate(researchHref(other.id, params))}>{txt(other.title, locale)}</button>)
            : <p className="caption">{t('research.noRelated')}</p>}
      </section>
   </aside>;
}

export function ResearchPage({ articleId, params }: ResearchPageProps): React.ReactElement {
   const t = useT();
   const state = useTimeline(FIRST_FILES.research);
   return <TimelineLayout view="research" title={t('research.heroTitle')} description={t('research.description')}>
      <TimelineGate state={state} isEmpty={store => !articleId && store.researchIndex()?.articles.length === 0}>
         {store => {
            const index = store.researchIndex()!;
            const article = articleId ? index.articles.find(a => a.id === articleId) : index.articles[0];
            if (!article) return articleId ? <EmptyState title={t('research.notFound')}
               description={store.set === 'checked' ? t('timeline.set.notInSet', { name: articleId }) : undefined}
               action={<AppLink href={researchHref(undefined, params)}>{t('research.backToList')}</AppLink>} />
               : <EmptyState title={t('research.empty')} />;
            return <>
               <ol className="research-steps">
                  {([1, 2, 3] as const).map(step => <li className="panel" key={step}>
                     <span className="eyebrow">{t(`research.step${step}.title`)}</span>
                     <strong>{t(`research.step${step}.text`)}</strong>
                  </li>)}
               </ol>
               <div className="research-columns">
                  <ArticleList index={index} article={article} params={params} />
                  <ResearchArticle article={article} params={params} set={store.set} />
                  <ArticleAside index={index} article={article} params={params} />
               </div>
            </>;
         }}
      </TimelineGate>
   </TimelineLayout>;
}
