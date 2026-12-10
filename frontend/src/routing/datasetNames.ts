/**
 * One-line edition explanations (owner: E-A), for the Home edition picker and the settings
 * sheet. Kept apart from `datasets.ts` so the shell's initial bundle does not carry them.
 * Edition names come from `datasetDisplayName` (components/DatasetBadge), the same everywhere.
 */
import type { MessageKey } from '../i18n';

const DESCRIPTIONS: Record<string, MessageKey> = {
   nwtsty: 'home.dataset.nwtsty',
   'nwtsty-i': 'home.dataset.nwtsty-i',
   nwt: 'home.dataset.nwt',
   rbi8: 'home.dataset.rbi8',
};

/** i18n key of the one-line explanation, when we have one. */
export function datasetDescriptionKey(datasetId: string): MessageKey | undefined {
   return DESCRIPTIONS[datasetId];
}
