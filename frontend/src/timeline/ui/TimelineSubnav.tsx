import { useEffect, useRef } from 'react';

import { useT } from '../../i18n';
import { AppLink } from '../../routing/AppLink';
import { preloadPageHref } from '../../routing/pageRegistry';
import { timelineHref, type RouteParams } from '../../routing/routes';
import { TIMELINE_VIEWS, type TimelineViewId } from '../views';

const HOVER_INTENT_MS = 120;

export function TimelineSubnav({ active, params }: { active: TimelineViewId | null; params: RouteParams }): React.ReactElement {
   const t = useT();
   const hoverTimer = useRef<number | undefined>(undefined);
   const cancelHover = () => window.clearTimeout(hoverTimer.current);
   useEffect(() => () => window.clearTimeout(hoverTimer.current), []);

   return <details className="nav-sublist" open>
      <summary title={t('timeline.nav.toggle')}>{t('timeline.nav.views')}</summary>
      {TIMELINE_VIEWS.map(view => {
         const href = timelineHref(view, params);
         return <AppLink key={view} href={href} aria-current={view === active ? 'page' : undefined}
            onPointerEnter={event => {
               if (event.pointerType === 'touch') return;
               cancelHover();
               hoverTimer.current = window.setTimeout(() => preloadPageHref(href), HOVER_INTENT_MS);
            }}
            onPointerLeave={cancelHover}
            onFocus={() => {
               cancelHover();
               preloadPageHref(href);
            }}>
            {t(view === 'prophecies' ? 'timeline.view.prophecies.nav' : `timeline.view.${view}.title`)}
         </AppLink>;
      })}
   </details>;
}
