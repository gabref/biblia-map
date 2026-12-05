import { useT } from '../../i18n';

export function UnverifiedLinksNote({ count }: { count: number }): React.ReactElement | null {
   const t = useT();
   return count > 0 ? <p className="caption">{t('timeline.unverifiedLinks', { count })}</p> : null;
}
