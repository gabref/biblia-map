import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setLocale } from '../i18n';
import { resetLocaleForTests } from '../i18n/locale';
import { __resetStudyStoreForTests, recordVisit } from '../study/store';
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

describe('HomePage continue list', () => {
   beforeEach(() => {
      window.localStorage.clear();
      __resetStudyStoreForTests();
      vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))));
   });

   afterEach(() => {
      vi.unstubAllGlobals();
      act(() => resetLocaleForTests());
   });

   it('previews the verse text on hover in the active edition (the rows print only the reference)', async () => {
      act(() => setLocale('en'));
      vi.stubGlobal('matchMedia', (query: string) => ({
         matches: query === '(hover: hover)', media: query, addEventListener: () => undefined, removeEventListener: () => undefined,
      }));
      const fetchMock = vi.fn((_url: RequestInfo | URL) => Promise.resolve(new Response(JSON.stringify({
         26304: { label: 'John 3:16', text: 'For God loved the world so much that he gave his only-begotten Son.' },
      }), { headers: { 'content-type': 'application/json' } })));

      vi.stubGlobal('fetch', fetchMock);
      // Read in another edition: the link opens (and previews) the active one.
      recordVisit({ bookNumber: 43, chapterNumber: 3, verseNumber: 16 }, { datasetId: 'rbi8' });
      render(<HomePage datasetId="nwtsty" datasets={datasets} onDatasetChange={() => undefined} params={{}} />);

      const link = document.querySelector<HTMLAnchorElement>('a.home-continue__link')!;

      expect(link.parentElement).toHaveClass('ui-tooltip-anchor');
      fireEvent.pointerEnter(link.parentElement!, { pointerType: 'mouse' });

      const tooltip = await screen.findByRole('tooltip', {}, { timeout: 3_000 });

      expect(await within(tooltip).findByText(/only-begotten Son/)).toBeInTheDocument();
      expect(fetchMock.mock.calls.some(([ url ]) => /nwtsty\/verse-text/.test(String(url)))).toBe(true);
   });
});
