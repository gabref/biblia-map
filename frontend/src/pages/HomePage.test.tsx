import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setLocale } from '../i18n';
import { resetLocaleForTests } from '../i18n/locale';
import type { DatasetRegistryEntry } from '../types/generated';
import { HomePage } from './HomePage';

const datasets = [
   { datasetId: 'nwt', publicationSymbol: 'nwt', publicationTitle: 'NWT', publicationYear: 2013, language: 'English', hasVerseText: true },
   { datasetId: 'nwtsty', publicationSymbol: 'nwtsty', publicationTitle: 'NWT study', publicationYear: 2026, language: 'English', hasVerseText: true },
   { datasetId: 'nwtsty-i', publicationSymbol: 'nwtsty', publicationTitle: 'TNM studio', publicationYear: 2026, language: 'Italian', hasVerseText: true },
   { datasetId: 'rbi8', publicationSymbol: 'Rbi8', publicationTitle: 'NWT references', publicationYear: 1984, language: 'English', hasVerseText: true },
] as DatasetRegistryEntry[];

function editionNames(): string[] {
   return Array.from(document.querySelectorAll('.home-edition__name'), (node) => node.textContent ?? '');
}

describe('HomePage edition picker', () => {
   beforeEach(() => {
      vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))));
   });

   afterEach(() => {
      vi.unstubAllGlobals();
      act(() => resetLocaleForTests());
   });

   it('names the editions as the sidebar does, in English', () => {
      act(() => setLocale('en'));
      render(<HomePage datasetId="nwtsty" datasets={datasets} onDatasetChange={() => undefined} params={{}} />);

      expect(editionNames()).toEqual([ 'NWT (EN) 2013', 'Study Bible (EN) 2026', 'Study Bible (IT) 2026', 'Reference Bible (EN) 1984' ]);
      expect(screen.getByRole('radio', { name: /Study Bible \(EN\) 2026/ })).toBeChecked();
   });

   it('names the editions as the sidebar does, in Italian (TNM, not NWT)', () => {
      act(() => setLocale('it'));
      render(<HomePage datasetId="nwtsty-i" datasets={datasets} onDatasetChange={() => undefined} params={{}} />);

      expect(editionNames()).toEqual([
         'TNM (EN) 2013',
         'Bibbia per lo studio (EN) 2026',
         'Bibbia per lo studio (IT) 2026',
         'Bibbia con riferimenti (EN) 1984',
      ]);
      expect(document.body.textContent).not.toMatch(/\bNWT\b/);
   });
});
