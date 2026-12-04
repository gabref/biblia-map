import { EmptyState } from '../../../components/ui/EmptyState';
import { useT } from '../../../i18n';
import type { TimelineViewProps } from '../../../timeline/views';

export function MainView(_props: TimelineViewProps): React.ReactElement {
   const t = useT();
   return (
      <>
         <h1>{t('timeline.view.main.title')}</h1>
         <EmptyState title={t('timeline.stub.body')} />
      </>
   );
}
