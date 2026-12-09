import { useT } from '../../i18n';
import { preloadPageHref } from '../../routing/pageRegistry';
import { navigate, researchHref, timelineHref, type RouteParams } from '../../routing/routes';
import { TIMELINE_VIEWS, type TimelineViewId } from '../views';

/** The view select of the narrow control row (hidden from 900px, where the navigation lists the views). */
export function TimelineViewSwitcher({ params, active }: { params: RouteParams; active: TimelineViewId | 'research' }): React.ReactElement {
   const t = useT();
   return <select className="tl-view-switch" aria-label={t('timeline.nav.views')} value={active}
      onChange={e => {
         const href = e.target.value === 'research'
            ? researchHref(undefined, params) : timelineHref(e.target.value as TimelineViewId, params);
         preloadPageHref(href);
         navigate(href);
      }}>
      {TIMELINE_VIEWS.map(view => <option key={view} value={view}>{t(`timeline.view.${view}.title`)}</option>)}
      <option value="research">{t('research.title')}</option>
   </select>;
}
