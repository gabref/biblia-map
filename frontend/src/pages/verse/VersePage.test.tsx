import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

import { ToastProvider } from '../../components/ui';
import { abbreviateBookNames, buildFirstHop } from '../../graph/neighborhood';
import type { AdjacentEdge, Book, VerseRef } from '../../types/generated';
import { buildVerseCatalog } from './catalog';
import type { Neighborhood, VerseBase } from './useNeighborhood';
import { VersePage } from './VersePage';

const data = vi.hoisted(() => ({ base: null as unknown, neighborhood: null as unknown }));

vi.mock('./useNeighborhood', () => {
   const texts = { get: () => null, request: () => undefined };

   return {
      useVerseBase: () => ({ data: data.base, error: null, isLoading: false, showLoading: false, isStale: false }),
      useNeighborhood: () => data.neighborhood,
      useVerseTexts: () => texts,
   };
});

function book(bookNumber: number, name: string, slug: string, testament: Book['testament']): Book {
   return { bookNumber, name, shortName: name, slug, testament, chapters: 50 };
}

function verse(jwpubVerseId: number, { bookNumber, name }: Book, chapterNumber: number, verseNumber: number): VerseRef {
   return {
      jwpubVerseId,
      canonicalVerseId: bookNumber * 1_000_000 + chapterNumber * 1000 + verseNumber,
      bookNumber,
      chapterNumber,
      verseNumber,
      label: `${name} ${chapterNumber}:${verseNumber}`,
   };
}

const genesis = book(1, 'Genesis', 'genesis', 'OT');
const john = book(43, 'John', 'john', 'NT');
const romans = book(45, 'Romans', 'romans', 'NT');
const edge = (source: number, target: number): AdjacentEdge => ({ source, targetStart: target, targetEnd: target, kind: 0, commentaryId: null });

const base: VerseBase = {
   manifest: {
      datasetId: 'nwtsty', publicationSymbol: 'nwtsty', publicationTitle: 'Study Bible', language: 'English',
      generatedAt: '', schemaVersion: 1, availableEdgeKinds: [], hasVerseText: false,
   },
   books: [ genesis, john, romans ],
   bookMap: new Map([ genesis, john, romans ].map((item) => [ item.bookNumber, item ])),
   catalog: buildVerseCatalog({ 1: verse(1, genesis, 22, 2), 2: verse(2, john, 3, 16), 3: verse(3, romans, 5, 8) }),
   abbreviations: abbreviateBookNames([ genesis, john, romans ]),
   summary: null,
};
const empty: Neighborhood = {
   centerId: null, isLoading: true, isStale: false, error: null, firstHop: [], counts: { all: 0, outgoing: 0, incoming: 0 },
   secondHop: [], extended: null, loadDeferred: () => undefined, retry: () => undefined,
};
const loaded: Neighborhood = {
   ...empty,
   centerId: 2,
   isLoading: false,
   firstHop: buildFirstHop({ centerId: 2, outgoing: [ edge(2, 1) ], incoming: [ edge(3, 2) ], direction: 'all', edgeKind: 'combined' }),
   counts: { all: 2, outgoing: 1, incoming: 1 },
};
const page = <ToastProvider><VersePage datasetId="nwtsty" /></ToastProvider>;

beforeEach(() => {
   window.history.pushState({}, '', '/verse/john/3/16');
   vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
});

afterEach(() => {
   vi.unstubAllGlobals();
   window.history.pushState({}, '', '/');
});

it('says how each passage is tied to the verse as soon as the map is drawn', async () => {
   // The map's chunk is here before the verse's connections, so both reach the page in the same render.
   await import('./VerseMap');
   data.base = base;
   data.neighborhood = empty;

   const { rerender } = render(page);

   data.neighborhood = loaded;
   rerender(<ToastProvider><VersePage datasetId="nwtsty" /></ToastProvider>);

   const names = Array.from(document.querySelectorAll('.vs-node'), (node) => node.getAttribute('aria-label'));

   expect(names.sort()).toEqual([
      'Gen. 22:2, Genesis, cited by this verse',
      'John 3:16, the verse being studied',
      'Rom. 5:8, Romans, cites this verse',
   ]);
   expect(screen.getAllByRole('button', { name: /the verse being studied/ })).toHaveLength(1);
});
