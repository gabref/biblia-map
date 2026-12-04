import { TimelineLayout } from '../../timeline/ui/TimelineLayout';
import { TimelineGate } from '../../timeline/ui/TimelineGate';
import { useTimeline } from '../../timeline/data/hooks';
import { FIRST_FILES } from '../../timeline/views';
import { EmptyState } from '../../components/ui/EmptyState';
import { useT } from '../../i18n';
import type { ResearchPageProps } from '../../routing/pageRegistry';

export function ResearchPage(_props: ResearchPageProps): React.ReactElement {
   const t = useT();
   const state = useTimeline(FIRST_FILES.research);
   return <TimelineLayout view="research" title={t('research.title')} description="">
      <TimelineGate state={state} isEmpty={s => s.researchIndex()?.articles.length === 0}>
         {() => <EmptyState title={t('timeline.stub.body')} />}
      </TimelineGate>
   </TimelineLayout>;
}
