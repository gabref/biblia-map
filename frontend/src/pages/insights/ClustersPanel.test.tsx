import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { ClusterSummary } from '../../graph/relationshipComponents';
import type { Book } from '../../types/generated';
import { ClustersPanel } from './ClustersPanel';
import type { InsightsLocation } from './shared';

// Verse ids 1..3 are Genesis 1:1-3 (one small cluster); 4 is Genesis 1:4 (isolated).
const verses: Record<number, { bookNumber: number; chapterNumber: number; verseNumber: number }> = {
   1: { bookNumber: 1, chapterNumber: 1, verseNumber: 1 },
   2: { bookNumber: 1, chapterNumber: 1, verseNumber: 2 },
   3: { bookNumber: 1, chapterNumber: 1, verseNumber: 3 },
   4: { bookNumber: 1, chapterNumber: 1, verseNumber: 4 },
};
const locator = {
   locate: (id: number) => verses[id] ?? null,
   labelOf: (verse: { chapterNumber: number; verseNumber: number }) => `Genesis ${verse.chapterNumber}:${verse.verseNumber}`,
};
const summary = {
   totalVerses: 4,
   totalEdges: 2,
   componentCount: 2,
   giant: null,
   smallClusters: [ { id: 1, size: 3, edgeCount: 2, verseIds: [ 1, 2, 3 ], books: [ { bookNumber: 1, count: 3 } ] } ],
   smallClusterVerses: 3,
   isolatedCount: 1,
   isolatedByBook: [ { bookNumber: 1, verseIds: [ 4 ] } ],
   sizeBuckets: [],
} as unknown as ClusterSummary;

vi.mock('./data', async (importOriginal) => ({
   ...(await importOriginal<typeof import('./data')>()),
   loadClusterSummary: () => Promise.resolve(summary),
   loadVerseLocator: () => Promise.resolve(locator),
   loadClusterHeadline: () => Promise.resolve(null),
}));

vi.mock('../../data/generated', async (importOriginal) => ({
   ...(await importOriginal<typeof import('../../data/generated')>()),
   loadVerseTextBook: () => Promise.resolve({ 1: { label: 'Genesis 1:1', text: 'In the beginning God created the heavens and the earth.' } }),
}));

const books = [ { bookNumber: 1, name: 'Genesis', shortName: 'Gen.', slug: 'genesis', testament: 'OT', chapters: 50 } ] as Book[];
const location: InsightsLocation = { tab: 'clusters', kind: 'combined', carry: {}, pair: null, book: null, flow: 'all' };

beforeEach(() => {
   vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(hover: hover)', media: query, addEventListener: () => undefined, removeEventListener: () => undefined,
   }));
});

afterEach(() => vi.unstubAllGlobals());

const isPreviewed = (name: string): boolean => screen.getByRole('link', { name }).parentElement!.classList.contains('ui-tooltip-anchor');

it('previews collapsed cluster chips and isolated verses, not expanded rows that print the text', async () => {
   render(<ClustersPanel datasetId="nwtsty" books={books} kind="combined" hasStudyNotes location={location} />);

   await screen.findByRole('link', { name: 'Genesis 1:1' });
   expect(isPreviewed('Genesis 1:1')).toBe(true);

   fireEvent.click(screen.getByRole('button', { name: 'Show verse text' }));
   expect(isPreviewed('Genesis 1:1')).toBe(false);

   fireEvent.click(screen.getByRole('tab', { name: /Verses with no references/ }));
   await screen.findByRole('link', { name: 'Genesis 1:4' });
   expect(isPreviewed('Genesis 1:4')).toBe(true);
});
