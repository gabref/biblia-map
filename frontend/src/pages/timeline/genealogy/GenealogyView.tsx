import { TimelineLayout } from '../../../timeline/ui/TimelineLayout';
import { TimelineGate } from '../../../timeline/ui/TimelineGate';
import { useTimeline } from '../../../timeline/data/hooks';
import { FIRST_FILES } from '../../../timeline/views';
import { EmptyState } from '../../../components/ui/EmptyState';
import { useT } from '../../../i18n';
import type { TimelineViewProps } from '../../../timeline/views';

export function GenealogyView(_props: TimelineViewProps): React.ReactElement {
   const t = useT();
   const state = useTimeline(FIRST_FILES.genealogy, { idle: [ 'research/index.json' ] });
   return <TimelineLayout view="genealogy" title={t('timeline.view.genealogy.title')} description={t('timeline.view.genealogy.description')}>
      <TimelineGate state={state} isEmpty={s => s.people().length === 0}>
         {() => <EmptyState title={t('timeline.stub.body')} />}
      </TimelineGate>
   </TimelineLayout>;
}
