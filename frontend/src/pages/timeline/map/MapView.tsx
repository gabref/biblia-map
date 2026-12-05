import { TimelineLayout } from '../../../timeline/ui/TimelineLayout';
import { TimelineGate } from '../../../timeline/ui/TimelineGate';
import { useTimeline } from '../../../timeline/data/hooks';
import { FIRST_FILES } from '../../../timeline/views';
import { EmptyState } from '../../../components/ui/EmptyState';
import { useT } from '../../../i18n';
import type { TimelineViewProps } from '../../../timeline/views';

export function MapView(_props: TimelineViewProps): React.ReactElement {
   const t = useT();
   const state = useTimeline(FIRST_FILES.map, { idle: [ 'research/index.json' ] });
   return <TimelineLayout view="map" title={t('timeline.view.map.title')} description={t('timeline.view.map.description')}>
      <TimelineGate state={state} isEmpty={s => s.core().places.length === 0 && s.territories().length === 0 && s.journeys().length === 0 && s.people().length === 0 && s.events().length === 0}>
         {() => <EmptyState title={t('timeline.stub.body')} />}
      </TimelineGate>
   </TimelineLayout>;
}
