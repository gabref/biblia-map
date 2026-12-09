import { useT } from '../../i18n';
import type { BasePageProps } from '../../routing/pageRegistry';

export function PrivacyPage(_props: BasePageProps): React.ReactElement {
   const t = useT();

   return <header className="page-header"><h1>{t('privacy.title')}</h1></header>;
}
