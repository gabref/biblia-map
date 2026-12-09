import { useT } from '../../i18n';
import type { ReceiptPageProps } from '../../routing/pageRegistry';

export function ReceiptPage(_props: ReceiptPageProps): React.ReactElement {
   const t = useT();

   return <header className="page-header"><h1>{t('receipt.title')}</h1></header>;
}
