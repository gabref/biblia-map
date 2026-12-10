import { render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

// The chord tab's chunk fails to download: the page and its tabs stay, a Retry takes the panel's place.
vi.mock('./ChordPanel', () => {
   throw new Error('Failed to fetch dynamically imported module: ChordPanel.js');
});
vi.mock('../../data/generated', async (importOriginal) => ({
   ...(await importOriginal<typeof import('../../data/generated')>()),
   loadManifest: () => Promise.resolve({ availableEdgeKinds: [ 'cross_reference' ], datasetId: 'nwtsty', publicationSymbol: 'nwtsty',
      publicationTitle: 'Study', publicationYear: 2026, language: 'English', hasVerseText: true }),
   loadBooks: () => Promise.resolve([]),
}));

const { InsightsPage } = await import('./InsightsPage');

afterEach(() => {
   vi.restoreAllMocks();
   window.history.replaceState({}, '', '/');
});

it('keeps the page and its tabs when a tab’s chunk fails, with a retry in the panel', async () => {
   vi.spyOn(console, 'error').mockImplementation(() => undefined);
   window.history.replaceState({}, '', '/insights?tab=chord');
   render(<InsightsPage datasetId="nwtsty" />);
   const alert = await screen.findByRole('alert');
   expect(alert).toHaveTextContent('Couldn’t load this part.');
   expect(within(alert).getByRole('button', { name: 'Try again' })).toBeInTheDocument();
   expect(screen.getAllByRole('tab').length).toBeGreaterThan(3);
});
