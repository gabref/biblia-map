import { ArrowRight, Info } from 'lucide-react';
import { Fragment, useId, useMemo, useRef, useState } from 'react';
import { PageHeader } from '../../components/PageHeader';
import { IconButton } from '../../components/ui/Button';
import { useLocale, useT } from '../../i18n';
import { AppLink } from '../../routing/AppLink';
import { researchHref, timelineHref, useRoute, type RouteParams } from '../../routing/routes';
import type { SetId } from '../contract';
import { formatRange } from '../format/dates';
import { shownWindow } from '../scale/windows';
import { formatWindow, parseWindow, useViewParam } from '../urlState';
import type { TimelineViewId } from '../views';
import { ManifestSetSwitch } from './SetSwitch';
import { TimelineFiltersContext, useTimelineNarrow } from './TimelineFilters';
import { TimelineViewSwitcher } from './TimelineViewSwitcher';
import './timeline.css';

/**
 * The period kept from another view when this one cannot draw it alone: only Regions and the main chart go on after the
 * Bible's time. The spiral says so itself, when it has no list for those years.
 */
export function PeriodElsewhere({ params }: { params: RouteParams }): React.ReactElement | null {
   const t = useT(), locale = useLocale(), period = parseWindow(useViewParam('win'));
   const now = period && !shownWindow(period) ? formatWindow(period) : null;
   // The line keeps its room once drawn: choosing another period must not move the chart under the finger.
   const [ win, setWin ] = useState(now);
   if (now && now !== win) setWin(now);
   if (!win) return null;
   // The link names the period itself: the view may show other years by now (an era of the spiral, a year of the map).
   return <p role="status" style={now ? undefined : { visibility: 'hidden' }}>
      {t('timeline.period.elsewhere', { range: formatRange(...parseWindow(win)!, locale) })}{' '}
      {([ 'regions', 'main' ] as const).map((view, i) => <Fragment key={view}>{i > 0 && ' · '}
         <AppLink href={timelineHref(view, params, [ [ 'win', win ] ])}>{t(`timeline.view.${view}.title`)}</AppLink></Fragment>)}</p>;
}

/**
 * Frame of every timeline page. From 900px: header with the description, set switch, children.
 * Narrow (design §4.1): the description and the view's hints (`about`) sit behind an "About this
 * view" toggle beside the title; one control row holds the view select and the slot where a
 * view's `TimelineFilters` puts its "Filters" button (the set switch moves into that sheet);
 * a link to the research pages closes the page.
 */
export function TimelineLayout({ view, title, description, about, actions, children }: {
   view: TimelineViewId | 'research'; title: string; description: string;
   /** Hint texts shown with the description in "About this view" when narrow (strings or nodes). */
   about?: React.ReactNode;
   actions?: React.ReactNode; children: React.ReactNode;
}): React.ReactElement {
   const t = useT();
   const { params } = useRoute('shell');
   const narrow = useTimelineNarrow();
   const [ slot, setSlot ] = useState<HTMLElement | null>(null);
   const [ aboutOpen, setAboutOpen ] = useState(false);
   const aboutId = useId();
   const set: SetId = params.set ?? 'all';
   const sheetOpen = useRef(false);
   const frame = useMemo(() => ({ slot: narrow ? slot : null, set, sheetOpen }), [ narrow, slot, set ]);
   const aboutToggle = <IconButton className="tl-about-toggle" label={t('timeline.layout.about')} aria-expanded={aboutOpen}
      aria-controls={aboutId} onClick={() => setAboutOpen(!aboutOpen)}><Info size={20} aria-hidden="true" /></IconButton>;
   return <TimelineFiltersContext.Provider value={frame}>
      <div className="tl-layout">
         <PageHeader eyebrow={t(view === 'research' ? 'research.eyebrow' : 'timeline.eyebrow')} title={title}
            description={narrow ? undefined : description} titleAction={narrow ? aboutToggle : undefined}>{actions}</PageHeader>
         {narrow && <div id={aboutId} className="tl-about" hidden={!aboutOpen}>
            {aboutOpen && <><p>{description}</p>{typeof about === 'string' ? <p>{about}</p> : about}</>}
         </div>}
         {narrow ? <div className="tl-control-row">
            <TimelineViewSwitcher params={params} active={view} />
            <div className="tl-filters-slot" ref={setSlot} />
         </div> : <>
            <ManifestSetSwitch set={set} />
            <TimelineViewSwitcher params={params} active={view} />
         </>}
         {(view === 'map' || view === 'prophecies') && <PeriodElsewhere params={params} />}
         {children}
         {narrow && view !== 'research' && <AppLink className="tl-research-link" href={researchHref(undefined, params)}>
            {t('timeline.layout.researchLink')}<ArrowRight size={16} aria-hidden="true" />
         </AppLink>}
      </div>
   </TimelineFiltersContext.Provider>;
}
