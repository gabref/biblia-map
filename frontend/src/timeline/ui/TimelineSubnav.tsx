import { useT } from '../../i18n';
import { AppLink } from '../../routing/AppLink';
import { timelineHref, type RouteParams } from '../../routing/routes';
import { TIMELINE_VIEWS, type TimelineViewId } from '../views';

export function TimelineSubnav({ active, params }: { active: TimelineViewId | null; params: RouteParams }): React.ReactElement {
   const t = useT();
   return <details className="nav-sublist" open>
      <summary title={t('timeline.nav.toggle')}>{t('timeline.nav.views')}</summary>
      {TIMELINE_VIEWS.map(view => <AppLink key={view} href={timelineHref(view, params)} aria-current={view === active ? 'page' : undefined}>
         {t(view === 'prophecies' ? 'timeline.view.prophecies.nav' : `timeline.view.${view}.title`)}
      </AppLink>)}
   </details>;
}
