import { render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import type { Book } from '../../types/generated';
import { QuotationFlows } from './QuotationFlows';
import { TOUCH_QUERY, type InsightsLocation } from './shared';

vi.mock('../../data/generated', async (importOriginal) => ({
   ...(await importOriginal<typeof import('../../data/generated')>()),
   // Exodus cites Genesis 5 times.
   loadBookMatrix: () => Promise.resolve([ [ 0, 0 ], [ 5, 0 ] ]),
}));

const books = [
   { bookNumber: 1, name: 'Genesis', shortName: 'Gen.', slug: 'genesis', testament: 'OT', chapters: 50 },
   { bookNumber: 2, name: 'Exodus', shortName: 'Ex.', slug: 'exodus', testament: 'OT', chapters: 40 },
] as Book[];
const location: InsightsLocation = { tab: 'flows', kind: 'combined', carry: {}, pair: null, book: null, flow: 'all' };

function mockMedia(touch: boolean): void {
   vi.stubGlobal('matchMedia', (query: string) => ({
      matches: touch && query === TOUCH_QUERY, media: query, addEventListener: () => undefined, removeEventListener: () => undefined,
   }));
}

afterEach(() => vi.unstubAllGlobals());

async function flowLink(): Promise<Element> {
   render(<QuotationFlows datasetId="nwtsty" books={books} kind="combined" hasStudyNotes location={location} />);
   await screen.findByText('The 1 strongest links');

   return document.querySelector('a.ins-flow__link')!;
}

it('with a mouse the flow lines are links in the tab order', async () => {
   mockMedia(false);

   const link = await flowLink();

   expect(link).not.toHaveAttribute('tabindex');
   expect(document.querySelector('.ins-flow-scroll')).not.toHaveAttribute('aria-hidden');
});

it('on touch the flow lines leave the tab order and the a11y tree; the list is the control', async () => {
   mockMedia(true);

   const link = await flowLink();

   expect(link).toHaveAttribute('tabindex', '-1');
   expect(document.querySelector('.ins-flow-scroll')).toHaveAttribute('aria-hidden', 'true');
   expect(screen.getByRole('link', { name: 'Exodus → Genesis' })).toHaveAttribute('href', expect.stringContaining('pair=2-1'));
});
