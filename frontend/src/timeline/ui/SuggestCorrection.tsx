import { useT } from '../../i18n';
import { AppLink } from '../../routing/AppLink';
import { contributeHref, type RouteParams } from '../../routing/routes';

/**
 * "Suggest a correction": the quiet last line of what is shown about an entry. `EntryCard` ends
 * with it; a view that puts more blocks under the card (passages, research) turns the card's own
 * off (`suggest={false}`) and renders this after its last block.
 */
export function SuggestCorrection({ params }: { params: RouteParams }): React.ReactElement {
   const t = useT();
   return <AppLink className="tl-suggest" href={contributeHref(params)}>{t('contribute.suggest')}</AppLink>;
}
