import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { Book, StatsSummary } from '../../types/generated';
import { OverviewPanel } from './OverviewPanel';
import type { InsightsLocation } from './shared';

const loadVerseTextBook = vi.hoisted(() => vi.fn());

const summary = {
   totalCombinedReferences: 9,
   totalCrossReferences: 6,
   totalStudyNoteReferences: 3,
   distinctTargetVerses: 2,
   distinctBookToBookLinks: 1,
   extraction: { mappedVerses: 2 },
   // Genesis 1:1 is the most cited (a card with its text); Exodus 3:14 cites the most (a bare reference row).
   topReferencedVerses: [ { verseId: 1, label: 'Genesis 1:1', bookNumber: 1, chapterNumber: 1, count: 5 } ],
   topSourceVerses: [ { verseId: 2, label: 'Exodus 3:14', bookNumber: 2, chapterNumber: 3, count: 4 } ],
   topDenseChapters: [],
} as unknown as StatsSummary;

vi.mock('../../data/generated', async (importOriginal) => ({
   ...(await importOriginal<typeof import('../../data/generated')>()),
   loadStatsSummary: () => Promise.resolve(summary),
   loadBookMatrix: () => Promise.resolve([ [ 0, 0 ], [ 5, 0 ] ]),
   loadVerseTextBook,
}));

vi.mock('./data', async (importOriginal) => ({
   ...(await importOriginal<typeof import('./data')>()),
   loadBookStats: () => Promise.resolve([]),
}));

const books = [
   { bookNumber: 1, name: 'Genesis', shortName: 'Gen.', slug: 'genesis', testament: 'OT', chapters: 50 },
   { bookNumber: 2, name: 'Exodus', shortName: 'Ex.', slug: 'exodus', testament: 'OT', chapters: 40 },
] as Book[];
const location: InsightsLocation = { tab: 'overview', kind: 'combined', carry: {}, pair: null, book: null, flow: 'all' };

beforeEach(() => {
   vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(hover: hover)', media: query, addEventListener: () => undefined, removeEventListener: () => undefined,
   }));
   loadVerseTextBook.mockImplementation((_datasetId: string, book: Book) => Promise.resolve(
      book.bookNumber === 1
         ? { 1: { label: 'Genesis 1:1', text: 'In the beginning God created the heavens and the earth.' } }
         : { 2: { label: 'Exodus 3:14', text: 'God said to Moses: “I Will Become What I Choose to Become.”' } },
   ));
});

afterEach(() => {
   vi.unstubAllGlobals();
   loadVerseTextBook.mockReset();
});

it('previews the text of a verse row that prints only the reference, not of a card that prints it', async () => {
   render(<OverviewPanel datasetId="nwtsty" books={books} kind="combined" hasStudyNotes location={location} lang="en" />);

   const citing = await screen.findByRole('link', { name: 'Exodus 3:14' });

   expect(citing).toHaveClass('ins-link');
   expect(citing.parentElement).toHaveClass('ui-tooltip-anchor');
   // The "Start here" card already prints Genesis 1:1: no hover card around it.
   expect(screen.getByRole('link', { name: /Genesis 1:1/ }).parentElement).not.toHaveClass('ui-tooltip-anchor');

   fireEvent.pointerEnter(citing.parentElement!, { pointerType: 'mouse' });

   const tooltip = await screen.findByRole('tooltip', {}, { timeout: 3_000 });

   expect(await within(tooltip).findByText(/I Will Become What I Choose to Become/)).toBeInTheDocument();
   expect(loadVerseTextBook).toHaveBeenCalledWith('nwtsty', expect.objectContaining({ bookNumber: 2 }));
});
