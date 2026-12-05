import { ErrorState } from '../../components/ErrorState';
import { Skeleton } from '../../components/ui/Skeleton';
import { useLocale, useT } from '../../i18n';
import { AppLink } from '../../routing/AppLink';
import { researchHref, type RouteParams } from '../../routing/routes';
import { useResearchIndex } from '../data/hooks';
import type { TimelineStore } from '../data/store';
import { txt } from '../format/text';
import { UnverifiedLinksNote } from './UnverifiedLinksNote';
import { ReviewMark } from './ReviewMark';

export function ResearchCards({ store, id, params }: { store: TimelineStore; id: string; params: RouteParams }): React.ReactElement {
   const state = useResearchIndex(store);
   const t = useT(), locale = useLocale();
   if (state.status === 'error') return <ErrorState title={t('timeline.error.title')} error={state.error} onRetry={state.retry} />;
   const { index } = state;
   if (!index) return <Skeleton lines={1} />;
   const ids = index.byEntry[id] ?? [];
   if (!ids.length) return <p className="tl-no-research">{t('timeline.research.none')}</p>;
   const single = ids.length === 1;
   const byId = new Map(index.articles.map(article => [ article.id, article ]));
   return <section className="tl-research">
      <h3>{single ? t('timeline.research.one') : t('timeline.research.many', { count: ids.length })}</h3>
      {ids.map(articleId => {
         const article = byId.get(articleId);
         if (!article) return null;
         const href = researchHref(articleId, params);
         const title = txt(article.title, locale);
         return <article className="tl-research-card" key={articleId}>
            <h4>{single ? title : <AppLink href={href}>{title}</AppLink>}</h4>
            <p>{txt(article.summary, locale)}</p>
            <time dateTime={article.updated}>{article.updated}</time> <ReviewMark review={article.review} />
            <UnverifiedLinksNote count={article.unverifiedLinks} />
            {single && <AppLink className="tl-read" href={href}>{t('timeline.research.read')}</AppLink>}
         </article>;
      })}
      {!single && <p className="caption">{t('timeline.research.openFull')}</p>}
   </section>;
}
