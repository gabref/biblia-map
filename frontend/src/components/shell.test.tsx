import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { LOCALE_STORAGE_KEY, setLocale } from '../i18n';
import { resetLocaleForTests } from '../i18n/locale';
import type { DatasetRegistryEntry } from '../types/generated';
import { DatasetBadge, datasetDisplayName } from './DatasetBadge';
import { ErrorState } from './ErrorState';
import { LanguageSwitcher } from './LanguageSwitcher';
import { LoadingShimmer } from './LoadingShimmer';
import { orderNavItems, type NavOrderId } from './navOrder';
import { ShellSettingsSheet } from './ShellSettingsSheet';

afterEach(() => {
   vi.restoreAllMocks();
   vi.unstubAllGlobals();
   window.localStorage.clear();
   window.history.replaceState({}, '', '/');
   act(() => resetLocaleForTests());
});

const datasets: DatasetRegistryEntry[] = [
   { datasetId: 'nwtsty', publicationSymbol: 'nwtsty', publicationTitle: 'Study', publicationYear: 2026, language: 'English', hasVerseText: true },
   { datasetId: 'nwtsty-i', publicationSymbol: 'nwtsty', publicationTitle: 'Studio', publicationYear: 2026, language: 'Italian', hasVerseText: true },
   { datasetId: 'x', publicationSymbol: 'Xyz', publicationTitle: 'X', language: 'English', hasVerseText: false },
];

describe('LanguageSwitcher', () => {
   it('is a labelled group of pressed toggles that switches and persists the language', () => {
      render(<LanguageSwitcher />);

      expect(screen.getByRole('group', { name: 'Language' })).toBeInTheDocument();
      const italian = screen.getByRole('button', { name: 'IT, Italiano' });

      expect(screen.getByRole('button', { name: 'EN, English' })).toHaveAttribute('aria-pressed', 'true');
      expect(italian).toHaveAttribute('aria-pressed', 'false');
      expect(italian).toHaveAttribute('lang', 'it');

      fireEvent.click(italian);
      expect(italian).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByRole('group', { name: 'Lingua' })).toBeInTheDocument();
      expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('it');
      expect(document.documentElement.lang).toBe('it');
   });
});

describe('DatasetBadge', () => {
   it('shows short edition names that fit the sidebar, without trailing spaces', () => {
      expect(datasetDisplayName(datasets[0], 'en')).toBe('Study Bible (EN) 2026');
      expect(datasetDisplayName(datasets[1], 'it')).toBe('Bibbia per lo studio (IT) 2026');
      expect(datasetDisplayName(datasets[2], 'en')).toBe('Xyz (EN)');
      expect(datasetDisplayName({ ...datasets[2], language: 'Klingon' }, 'en')).toBe('Xyz (Klingon)');
      const nwt = { datasetId: 'nwt', publicationSymbol: 'nwt', publicationTitle: 'NWT', publicationYear: 2013, language: 'English', hasVerseText: true };

      expect(datasetDisplayName(nwt, 'en')).toBe('NWT (EN) 2013');
      expect(datasetDisplayName(nwt, 'it')).toBe('TNM (EN) 2013');

      render(<DatasetBadge datasets={datasets} selectedDatasetId="nwtsty" onChange={() => undefined} />);
      expect(screen.getByLabelText('Bible edition')).toHaveValue('nwtsty');
      for (const option of screen.getAllByRole('option')) {
         expect(option.textContent).toBe(option.textContent?.trim());
      }
   });
});

describe('DatasetBadge locale hint', () => {
   it('switches the UI to Italian for the Italian edition until a language is chosen', () => {
      vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue([ 'en-US' ]);
      act(() => resetLocaleForTests());
      render(<DatasetBadge datasets={datasets} selectedDatasetId="nwtsty-i" onChange={() => undefined} />);
      expect(document.documentElement.lang).toBe('it');
      expect(screen.getByLabelText('Edizione della Bibbia')).toBeInTheDocument();
   });
});

describe('LoadingShimmer / ErrorState', () => {
   it('announces loading with text, not a div aria-label', () => {
      render(<LoadingShimmer rows={2} />);
      expect(screen.getByRole('status')).toHaveTextContent('Loading…');
   });

   it('retries with the handler, else offers a reload', () => {
      const onRetry = vi.fn();
      const { rerender } = render(<ErrorState title="Oops" error={new Error('boom')} onRetry={onRetry} />);

      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
      expect(onRetry).toHaveBeenCalledOnce();
      rerender(<ErrorState title="Oops" error={new Error('boom')} />);
      expect(screen.getByRole('button', { name: 'Reload page' })).toBeInTheDocument();
   });
});

describe('ShellSettingsSheet', () => {
   const theme = { preference: 'dark', resolved: 'dark', setPreference: () => undefined, toggle: () => undefined, cycle: () => undefined } as const;

   it('lists the editions as radios, changes the edition and closes with a link to About', () => {
      const onDatasetChange = vi.fn();
      const onClose = vi.fn();

      render(
         <ShellSettingsSheet
            open
            onClose={onClose}
            datasets={datasets}
            selectedDatasetId="nwtsty"
            onDatasetChange={onDatasetChange}
            theme={theme}
            aboutHref="/about"
            contributeHref="/contribute"
         />,
      );

      const group = screen.getByRole('radiogroup', { name: 'Edition' });
      const radios = within(group).getAllByRole('radio');

      expect(radios).toHaveLength(3);
      expect(radios[0]).toBeChecked();
      fireEvent.click(radios[1]);
      expect(onDatasetChange).toHaveBeenCalledWith('nwtsty-i');
      expect(screen.getByRole('group', { name: 'Language' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Dark, Switch to light theme' })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'About' })).toHaveAttribute('href', '/about');
      expect(screen.getByRole('link', { name: 'Contribute' })).toHaveAttribute('href', '/contribute');
      expect(screen.getByRole('link', { name: /Source code/ })).toHaveAttribute('target', '_blank');
   });
});

describe('ShellSettingsSheet edition names', () => {
   const theme = { preference: 'dark', resolved: 'dark', setPreference: () => undefined, toggle: () => undefined, cycle: () => undefined } as const;

   it('names the editions as the sidebar does, in the UI language', () => {
      act(() => setLocale('it'));
      render(
         <ShellSettingsSheet open onClose={() => undefined} datasets={datasets} selectedDatasetId="nwtsty-i"
            onDatasetChange={() => undefined} theme={theme} aboutHref="/about" contributeHref="/contribute" />,
      );

      expect(screen.getByText('Bibbia per lo studio (IT) 2026')).toBeInTheDocument();
      expect(screen.getByText('Bibbia per lo studio (EN) 2026')).toBeInTheDocument();
   });
});

describe('orderNavItems', () => {
   const items = ([ 'home', 'verse', 'read', 'insights', 'timeline', 'research', 'contribute', 'study' ] as NavOrderId[]).map((id) => ({ id }));
   const ids = (layout: Parameters<typeof orderNavItems>[1]): string[] => orderNavItems(items, layout).map((item) => item.id);

   it('puts the study pages first in the sidebar, then the Timeline section', () => {
      expect(ids('sidebar')).toEqual([ 'home', 'verse', 'read', 'insights', 'study', 'timeline', 'research', 'contribute' ]);
   });

   it('keeps the bar order on tablets and drops Research and Contribute on phones', () => {
      expect(ids('tablet')).toEqual([ 'home', 'verse', 'read', 'insights', 'timeline', 'research', 'contribute', 'study' ]);
      expect(ids('phone')).toEqual([ 'home', 'verse', 'read', 'insights', 'timeline', 'study' ]);
   });
});
