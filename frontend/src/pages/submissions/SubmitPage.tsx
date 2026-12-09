import { useT } from '../../i18n';
import type { BasePageProps } from '../../routing/pageRegistry';

export function SubmitPage(_props: BasePageProps): React.ReactElement {
   const t = useT();

   return <header className="page-header"><h1>{t('submit.title')}</h1></header>;
}
