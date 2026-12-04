import { TimelineLayout } from '../../../timeline/ui/TimelineLayout';
import { TimelineGate } from '../../../timeline/ui/TimelineGate';
import { useTimeline } from '../../../timeline/data/hooks';
import { FIRST_FILES } from '../../../timeline/views';
import { EmptyState } from '../../../components/ui/EmptyState';
import { useT } from '../../../i18n';
import type { TimelineViewProps } from '../../../timeline/views';

export function MainView(_props: TimelineViewProps): React.ReactElement {
   const t = useT();
   const state = useTimeline(FIRST_FILES.main, { idle: [ 'research/index.json' ] });
   return <TimelineLayout view="main" title={t('timeline.view.main.title')} description={t('timeline.view.main.description')}>
      <TimelineGate state={state} isEmpty={s => !s.chapters().some(c => c.written)}>
         {() => <EmptyState title={t('timeline.stub.body')} />}
      </TimelineGate>
   </TimelineLayout>;
}
