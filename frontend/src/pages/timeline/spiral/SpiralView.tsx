import { TimelineLayout } from '../../../timeline/ui/TimelineLayout';
import { TimelineGate } from '../../../timeline/ui/TimelineGate';
import { useTimeline } from '../../../timeline/data/hooks';
import { FIRST_FILES } from '../../../timeline/views';
import { EmptyState } from '../../../components/ui/EmptyState';
import { useT } from '../../../i18n';
import type { TimelineViewProps } from '../../../timeline/views';

export function SpiralView(_props: TimelineViewProps): React.ReactElement {
   const t = useT();
   const state = useTimeline(FIRST_FILES.spiral);
   return <TimelineLayout view="spiral" title={t('timeline.view.spiral.title')} description={t('timeline.view.spiral.description')}>
      <TimelineGate state={state} isEmpty={s => !s.chapters().some(c => c.written) && s.events().length === 0}>
         {() => <EmptyState title={t('timeline.stub.body')} />}
      </TimelineGate>
   </TimelineLayout>;
}
