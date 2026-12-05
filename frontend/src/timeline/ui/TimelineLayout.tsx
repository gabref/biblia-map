import { PageHeader } from '../../components/PageHeader';
import { useAsyncData } from '../../hooks/useAsyncData';
import { useT } from '../../i18n';
import { useRoute } from '../../routing/routes';
import type { SetId } from '../contract';
import { loadTimelineManifest } from '../data/loader';
import type { TimelinePageId } from '../views';
import { SetSwitch } from './SetSwitch';
import { TimelineViewSwitcher } from './TimelineViewSwitcher';
import './timeline.css';

function LayoutSetSwitch({ set }: { set: SetId }): React.ReactElement | null {
   const { data } = useAsyncData(loadTimelineManifest, []);
   return data ? <SetSwitch manifest={data} set={set} /> : null;
}
export function TimelineLayout({ view, title, description, actions, showSetSwitch = true, children }: {
   view: TimelinePageId | 'research'; title: string; description: string; actions?: React.ReactNode;
   showSetSwitch?: boolean; children: React.ReactNode;
}): React.ReactElement {
   const t = useT();
   const { params } = useRoute();
   return <div className="tl-layout">
      <PageHeader eyebrow={t(view === 'research' ? 'research.eyebrow' : 'timeline.eyebrow')} title={title} description={description}>{actions}</PageHeader>
      {showSetSwitch && <LayoutSetSwitch set={params.set ?? 'all'} />}
      {view !== 'review' && <TimelineViewSwitcher params={params} active={view} />}
      {children}
   </div>;
}
