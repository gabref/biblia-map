import { EmptyState } from '../../../components/ui/EmptyState';
import { useT } from '../../../i18n';
import type { TimelineViewProps } from '../../../timeline/views';

export function GenealogyView(_props: TimelineViewProps): React.ReactElement {
   const t = useT();
   return (
      <>
         <h1>{t('timeline.view.genealogy.title')}</h1>
         <EmptyState title={t('timeline.stub.body')} />
      </>
   );
}
