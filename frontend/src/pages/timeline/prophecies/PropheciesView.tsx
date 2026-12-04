import { TimelineLayout } from '../../../timeline/ui/TimelineLayout';
import { TimelineGate } from '../../../timeline/ui/TimelineGate';
import { useTimeline } from '../../../timeline/data/hooks';
import { FIRST_FILES } from '../../../timeline/views';
import { EmptyState } from '../../../components/ui/EmptyState';
import { useT } from '../../../i18n';
import type { TimelineViewProps } from '../../../timeline/views';

export function PropheciesView(_props: TimelineViewProps): React.ReactElement {
   const t = useT();
   const state = useTimeline(FIRST_FILES.prophecies, { idle: [ 'research/index.json', 'people.json' ] });
   return <TimelineLayout view="prophecies" title={t('timeline.view.prophecies.title')} description={t('timeline.view.prophecies.description')}>
      <TimelineGate state={state} isEmpty={s => s.prophecies().length === 0}>
         {() => <EmptyState title={t('timeline.stub.body')} />}
      </TimelineGate>
   </TimelineLayout>;
}
