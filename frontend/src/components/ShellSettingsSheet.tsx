import { ArrowUpRight, CircleHelp, PenLine } from 'lucide-react';

import type { ThemeState } from '../hooks/useTheme';
import { useLocale, useT } from '../i18n';
import { cx } from '../lib/cx';
import { AppLink } from '../routing/AppLink';
import { datasetDescriptionKey } from '../routing/datasetNames';
import { SOURCE_REPO_URL } from '../routing/externalLinks';
import type { DatasetRegistryEntry } from '../types/generated';
import { datasetDisplayName } from './DatasetBadge';
import { LanguageSwitcher } from './LanguageSwitcher';
import { Sheet } from './ui/Sheet';
import { ThemeToggle } from './ui/ThemeToggle';

export interface ShellSettingsSheetProps {
   open: boolean;
   onClose: () => void;
   datasets: readonly DatasetRegistryEntry[];
   selectedDatasetId: string;
   onDatasetChange: (datasetId: string) => void;
   theme: ThemeState;
   aboutHref: string;
   /** The Contribute page: it has no phone tab, so this sheet is its way in from every page. */
   contributeHref: string;
}

/** Phone replacement for the inline edition, language and theme controls of the top bar. */
export function ShellSettingsSheet({
   open,
   onClose,
   datasets,
   selectedDatasetId,
   onDatasetChange,
   theme,
   aboutHref,
   contributeHref,
}: ShellSettingsSheetProps): React.ReactElement {
   const t = useT();
   const locale = useLocale();

   return (
      <Sheet open={open} onClose={onClose} side="bottom" title={t('shell.settings.open')} className="shell-settings">
         <section className="shell-settings__group" aria-labelledby="shell-settings-edition">
            <h3 id="shell-settings-edition" className="shell-settings__heading">
               {t('shell.settings.edition')}
            </h3>
            <div className="shell-settings__editions" role="radiogroup" aria-labelledby="shell-settings-edition">
               {datasets.map((dataset) => {
                  const selected = dataset.datasetId === selectedDatasetId;
                  const description = datasetDescriptionKey(dataset.datasetId);

                  return (
                     <label key={dataset.datasetId} className={cx('shell-settings__edition', selected && 'is-selected')}>
                        <input
                           type="radio"
                           name="shell-settings-edition"
                           value={dataset.datasetId}
                           checked={selected}
                           onChange={() => onDatasetChange(dataset.datasetId)}
                        />
                        <span className="shell-settings__edition-body">
                           <span className="shell-settings__edition-name">{datasetDisplayName(dataset, locale)}</span>
                           <span className="shell-settings__edition-description">
                              {description ? t(description) : dataset.publicationTitle}
                           </span>
                        </span>
                     </label>
                  );
               })}
            </div>
         </section>

         <section className="shell-settings__group" aria-labelledby="shell-settings-language">
            <h3 id="shell-settings-language" className="shell-settings__heading">
               {t('shell.settings.language')}
            </h3>
            <LanguageSwitcher className="shell-settings__language" />
         </section>

         <section className="shell-settings__row" aria-labelledby="shell-settings-theme">
            <h3 id="shell-settings-theme" className="shell-settings__heading">
               {t('shell.settings.theme')}
            </h3>
            <ThemeToggle theme={theme} showLabel />
         </section>

         <nav className="shell-settings__links" aria-label={t('shell.settings.open')}>
            <AppLink href={aboutHref} onClick={onClose}>
               <CircleHelp size={16} aria-hidden="true" />
               {t('shell.nav.about')}
            </AppLink>
            <AppLink href={contributeHref} onClick={onClose}>
               <PenLine size={16} aria-hidden="true" />
               {t('contribute.nav')}
            </AppLink>
            <a href={SOURCE_REPO_URL} target="_blank" rel="noreferrer">
               {t('shell.credit.source')}
               <ArrowUpRight size={14} aria-hidden="true" />
            </a>
         </nav>
      </Sheet>
   );
}
