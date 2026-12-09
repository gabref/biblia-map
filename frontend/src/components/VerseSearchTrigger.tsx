import { Search } from 'lucide-react';

import { useMediaQuery } from '../hooks/useMediaQuery';
import { useT } from '../i18n';
import { cx } from '../lib/cx';
import { Kbd } from './ui/Kbd';
import './VerseSearchTrigger.css';

export interface VerseSearchTriggerProps {
   onOpen: () => void;
   /** Hover/focus: a good moment to fetch the palette chunk. */
   onIntent?: () => void;
   className?: string;
   /** Tooltip, for the icon-only rail. */
   title?: string;
}

/** Shell button that opens the verse search palette; looks like a search field on wide screens. */
export function VerseSearchTrigger({ onOpen, onIntent, className, title }: VerseSearchTriggerProps): React.ReactElement {
   const t = useT();
   const phone = useMediaQuery('(max-width: 760px)');

   return (
      <button
         type="button"
         className={cx('search-trigger', className)}
         onClick={onOpen}
         title={title}
         onPointerEnter={onIntent}
         onFocus={onIntent}
         // The long label is hidden on narrow screens (icon only on tablets, a short label on phones):
         // the accessible name always contains what is visible.
         aria-label={phone ? t('shell.search.short') : t('home.search.trigger')}
         aria-haspopup="dialog"
         aria-keyshortcuts="/ Control+K Meta+K"
      >
         <Search size={16} aria-hidden="true" />
         <span className="search-trigger__label">{t('home.search.trigger')}</span>
         <span className="search-trigger__short" aria-hidden="true">
            {t('shell.search.short')}
         </span>
         <span className="search-trigger__keys" aria-hidden="true">
            <Kbd>/</Kbd>
         </span>
      </button>
   );
}
