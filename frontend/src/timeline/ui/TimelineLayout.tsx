import { ArrowRight, Info } from 'lucide-react';
import { useId, useMemo, useRef, useState } from 'react';
import { PageHeader } from '../../components/PageHeader';
import { IconButton } from '../../components/ui/Button';
import { useT } from '../../i18n';
import { AppLink } from '../../routing/AppLink';
import { researchHref, useRoute } from '../../routing/routes';
import type { SetId } from '../contract';
import type { TimelinePageId } from '../views';
import { ManifestSetSwitch } from './SetSwitch';
import { TimelineFiltersContext, useTimelineNarrow } from './TimelineFilters';
import { TimelineViewSwitcher } from './TimelineViewSwitcher';
import './timeline.css';

/**
 * Frame of every timeline page. From 900px: header with the description, set switch, children.
 * Narrow (design §4.1): the description and the view's hints (`about`) sit behind an "About this
 * view" toggle beside the title; one control row holds the view select and the slot where a
 * view's `TimelineFilters` puts its "Filters" button (the set switch moves into that sheet);
 * a link to the research pages closes the page.
 */
export function TimelineLayout({ view, title, description, about, actions, showSetSwitch = true, children }: {
   view: TimelinePageId | 'research'; title: string; description: string;
   /** Hint texts shown with the description in "About this view" when narrow (strings or nodes). */
   about?: React.ReactNode;
   actions?: React.ReactNode; showSetSwitch?: boolean; children: React.ReactNode;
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
         {narrow ? view !== 'review' && <div className="tl-control-row">
            <TimelineViewSwitcher params={params} active={view} />
            <div className="tl-filters-slot" ref={setSlot} />
         </div> : <>
            {showSetSwitch && <ManifestSetSwitch set={set} />}
            {view !== 'review' && <TimelineViewSwitcher params={params} active={view} />}
         </>}
         {children}
         {narrow && view !== 'research' && <AppLink className="tl-research-link" href={researchHref(undefined, params)}>
            {t('timeline.layout.researchLink')}<ArrowRight size={16} aria-hidden="true" />
         </AppLink>}
      </div>
   </TimelineFiltersContext.Provider>;
}
