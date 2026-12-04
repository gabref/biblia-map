import { useT } from '../../i18n';
import { navigate, researchHref, timelineHref, type RouteParams } from '../../routing/routes';
import { TIMELINE_VIEWS, type TimelineViewId } from '../views';

export function TimelineViewSwitcher({ params, active }: { params: RouteParams; active: TimelineViewId | 'research' }): React.ReactElement {
   const t = useT();
   return <label className="tl-view-switch">{t('timeline.nav.views')}
      <select value={active} onChange={e => navigate(e.target.value === 'research'
         ? researchHref(undefined, params) : timelineHref(e.target.value as TimelineViewId, params))}>
         {TIMELINE_VIEWS.map(view => <option key={view} value={view}>{t(`timeline.view.${view}.title`)}</option>)}
         <option value="research">{t('research.title')}</option>
      </select>
   </label>;
}
