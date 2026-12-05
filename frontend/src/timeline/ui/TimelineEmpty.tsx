import { EmptyState } from '../../components/ui/EmptyState';
import { Button } from '../../components/ui/Button';
import { useT } from '../../i18n';
import { switchSet } from './SetSwitch';

export function TimelineEmpty(): React.ReactElement {
   const t = useT();
   return <EmptyState title={t('timeline.set.emptyTitle')} description={t('timeline.set.emptyBody')}
      action={<Button onClick={() => switchSet('all')}>{t('timeline.set.showAll')}</Button>} />;
}
