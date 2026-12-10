import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import type { Book } from '../../types/generated';
import { ChapterHeatmap } from './ChapterHeatmap';
import type { InsightsLocation } from './shared';

vi.mock('./data', () => ({
   loadChapterStats: () => Promise.resolve([
      { bookNumber: 1, chapterNumber: 1, label: 'Genesis 1', incoming: 30, outgoing: 10 },
      { bookNumber: 1, chapterNumber: 2, label: 'Genesis 2', incoming: 5, outgoing: 4 },
      { bookNumber: 1, chapterNumber: 3, label: 'Genesis 3', incoming: 110, outgoing: 49 },
   ]),
   loadVerseLocator: () => Promise.resolve(null),
}));

const books = [
   { bookNumber: 1, name: 'Genesis', shortName: 'Gen.', slug: 'genesis', testament: 'OT', chapters: 3 },
] as Book[];
const location: InsightsLocation = { tab: 'heatmap', kind: 'combined', carry: {}, pair: null, book: null, flow: null };

function mockMedia(matches: boolean): void {
   vi.stubGlobal('matchMedia', (query: string) => ({
      matches, media: query, addEventListener: () => undefined, removeEventListener: () => undefined,
   }));
}

afterEach(() => {
   vi.unstubAllGlobals();
   window.history.replaceState(null, '', '/');
});

function renderHeatmap(): void {
   render(<ChapterHeatmap datasetId="nwtsty" books={books} kind="combined" hasStudyNotes location={location} />);
}

it('desktop: a cell is a plain link to the chapter, in the tab order', async () => {
   mockMedia(false);
   renderHeatmap();

   const cell = await screen.findByRole('link', { name: /^Genesis 3: 159 references/ });

   expect(cell).toHaveAttribute('href', '/read/genesis/3');
   expect(cell).not.toHaveAttribute('tabindex');
   expect(cell).toHaveAttribute('data-tip');
   expect(screen.getByText(/Select a square to read the chapter/)).toBeInTheDocument();
});

it('touch: a tap selects the cell and shows its count with a 44px link, without navigating', async () => {
   mockMedia(true);
   renderHeatmap();

   const cell = await screen.findByRole('link', { name: /^Genesis 3: 159 references/ });

   expect(cell).toHaveAttribute('tabindex', '-1');
   expect(cell).not.toHaveAttribute('data-tip');
   expect(screen.getByText(/Tap a square to see its references/)).toBeInTheDocument();

   fireEvent.click(cell);

   expect(window.location.pathname).toBe('/');
   expect(cell).toHaveClass('is-selected');
   expect(cell).toHaveAttribute('aria-current', 'true');
   expect(screen.getByRole('status')).toHaveTextContent('Genesis 3: 159 references (cited 110, cites 49)');

   const readout = document.querySelector<HTMLElement>('.ins-hm__readout');

   expect(readout).not.toBeNull();
   expect(within(readout!).getByRole('link', { name: 'Read Genesis 3' })).toHaveAttribute('href', '/read/genesis/3');

   // A second tap on the same cell clears the selection.
   fireEvent.click(cell);
   expect(cell).not.toHaveClass('is-selected');
   expect(document.querySelector('.ins-hm__readout')).toBeNull();
});
