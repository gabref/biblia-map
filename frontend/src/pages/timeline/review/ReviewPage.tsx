import { TimelineLayout } from '../../../timeline/ui/TimelineLayout';
import { EmptyState } from '../../../components/ui/EmptyState';
import { useT } from '../../../i18n';
import type { TimelineViewProps } from '../../../timeline/views';

export function ReviewPage(_props: TimelineViewProps): React.ReactElement {
   const t = useT();
   return <TimelineLayout view="review" title={t('timeline.view.review.title')} description="" showSetSwitch={false}>
      <EmptyState title={t('timeline.stub.body')} />
   </TimelineLayout>;
}
