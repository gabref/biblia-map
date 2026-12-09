import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { LOCALE_STORAGE_KEY } from '../i18n';
import { resetLocaleForTests } from '../i18n/locale';
import type { DatasetRegistryEntry } from '../types/generated';
import { DatasetBadge, datasetDisplayName } from './DatasetBadge';
import { ErrorState } from './ErrorState';
import { LanguageSwitcher } from './LanguageSwitcher';
import { LoadingShimmer } from './LoadingShimmer';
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
      const italian = screen.getByRole('button', { name: 'Italiano' });

      expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true');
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
   it('shows plain edition names without trailing spaces', () => {
      expect(datasetDisplayName(datasets[0], 'en')).toBe('Study Bible (English, 2026)');
      expect(datasetDisplayName(datasets[1], 'it')).toBe('Edizione per lo studio (Italiano, 2026)');
      expect(datasetDisplayName(datasets[2], 'en')).toBe('Xyz (English)');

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
      expect(screen.getByRole('button', { name: 'Switch to light theme' })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'About' })).toHaveAttribute('href', '/about');
      expect(screen.getByRole('link', { name: 'Contribute' })).toHaveAttribute('href', '/contribute');
      expect(screen.getByRole('link', { name: /Source code/ })).toHaveAttribute('target', '_blank');
   });
});
