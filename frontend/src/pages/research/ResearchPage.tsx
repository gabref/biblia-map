import { EmptyState } from '../../components/ui/EmptyState';
import { useT } from '../../i18n';
import type { ResearchPageProps } from '../../routing/pageRegistry';

export function ResearchPage(_props: ResearchPageProps): React.ReactElement {
   const t = useT();
   return (
      <>
         <h1>{t('research.title')}</h1>
         <EmptyState title={t('timeline.stub.body')} />
      </>
   );
}
