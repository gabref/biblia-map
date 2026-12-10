import { Database } from 'lucide-react';
import { useEffect } from 'react';

import { hasMessage, normalizeLocale, setDatasetLocaleHint, translate, useLocale, type Locale } from '../i18n';
import type { DatasetRegistryEntry } from '../types/generated';

interface DatasetBadgeProps {
   datasets: DatasetRegistryEntry[];
   selectedDatasetId: string;
   onChange: (datasetId: string) => void;
}

/** "Italian" in the registry → "IT"; a language we do not know keeps its registry name. */
function languageCode(language: string): string {
   return normalizeLocale(language)?.toUpperCase() ?? language;
}

/**
 * Short edition name, e.g. "Study Bible (EN) 2026", as Home and the settings sheet show it, so
 * it fits the sidebar and the tablet bar. Unknown editions fall back to their publication symbol.
 */
export function datasetDisplayName(dataset: DatasetRegistryEntry, locale: Locale): string {
   const key = `shell.dataset.name.${dataset.publicationSymbol.toLowerCase()}`;
   const name = hasMessage(key) ? translate(locale, key) : dataset.publicationSymbol;
   const code = languageCode(dataset.language);

   return dataset.publicationYear
      ? translate(locale, 'shell.dataset.option', { name, code, year: dataset.publicationYear })
      : translate(locale, 'shell.dataset.optionNoYear', { name, code });
}

/**
 * Edition switcher. The full publication title is exposed as the control's tooltip. It also
 * tells i18n which edition is selected (see `setDatasetLocaleHint`).
 */
export function DatasetBadge({
   datasets,
   selectedDatasetId,
   onChange,
}: DatasetBadgeProps): React.ReactElement {
   const locale = useLocale();
   const selected = datasets.find((dataset) => dataset.datasetId === selectedDatasetId);

   // The selected edition is a language signal for i18n (used only while the user has not
   // picked a language): the Italian edition shows the Italian UI.
   useEffect(() => {
      if (selected) {
         setDatasetLocaleHint(selected);
      }
   }, [ selected ]);

   return (
      <div className="dataset-badge">
         <Database size={18} aria-hidden="true" />
         <label>
            <span>{translate(locale, 'shell.dataset.label')}</span>
            <select
               value={selectedDatasetId}
               title={selected?.publicationTitle}
               onChange={(event) => onChange(event.target.value)}
            >
               {datasets.map((dataset) => (
                  <option key={dataset.datasetId} value={dataset.datasetId}>
                     {datasetDisplayName(dataset, locale)}
                  </option>
               ))}
            </select>
         </label>
      </div>
   );
}
