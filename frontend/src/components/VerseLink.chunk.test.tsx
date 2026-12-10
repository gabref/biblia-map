import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { Suspense } from 'react';

import { ChunkBoundary } from './ChunkBoundary';
import { VerseLink } from './VerseLink';

// The preview's code download fails until `chunk.ok` is set (offline, or a deploy removed the file).
const chunk = vi.hoisted(() => ({ ok: false, tries: 0 }));

vi.mock('./VerseLinkPreview', async (importOriginal) => {
   chunk.tries++;
   if (!chunk.ok) {
      throw new Error('Failed to fetch dynamically imported module: /assets/VerseLinkPreview-abc123.js');
   }

   return importOriginal();
});

const loadVerseTextBook = vi.hoisted(() => vi.fn());

vi.mock('../data/generated', async (importOriginal) => ({ ...(await importOriginal<object>()), loadVerseTextBook }));

const john316 = { bookNumber: 43, chapterNumber: 3, verseNumber: 16 };

beforeEach(() => {
   vi.spyOn(console, 'error').mockImplementation(() => undefined);
   vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(hover: hover)', media: query,
      addEventListener: () => undefined, removeEventListener: () => undefined,
   }));
});

afterEach(() => {
   vi.restoreAllMocks();
   vi.unstubAllGlobals();
});

it('a preview whose code fails to download says so in the card and keeps the page; the next hover tries again (I-1)', async () => {
   loadVerseTextBook.mockResolvedValue({ 26304: { label: 'John 3:16', text: 'For God loved the world so much.' } });
   render(
      <ChunkBoundary>
         <Suspense fallback={null}>
            <main>
               <h1>Study</h1>
               <VerseLink verse={john316} preview={{ datasetId: 'nwtsty' }} />
            </main>
         </Suspense>
      </ChunkBoundary>,
   );
   const anchor = screen.getByRole('link').parentElement!;

   fireEvent.pointerEnter(anchor, { pointerType: 'mouse' });
   expect(await screen.findByText('The verse text could not be loaded. Try again later.', {}, { timeout: 3_000 })).toBeInTheDocument();
   expect(screen.getByRole('tooltip')).toHaveTextContent('John 3:16');
   // The page is still there: no route-wide "Couldn't load this part".
   expect(screen.getByRole('heading', { name: 'Study' })).toBeInTheDocument();
   expect(screen.queryByRole('alert')).toBeNull();

   // Back online: closing the card and hovering again loads the preview.
   act(() => fireEvent.keyDown(window, { key: 'Escape' }));
   expect(screen.queryByRole('tooltip')).toBeNull();
   chunk.ok = true;
   fireEvent.pointerLeave(anchor, { pointerType: 'mouse' });
   fireEvent.pointerEnter(anchor, { pointerType: 'mouse' });
   expect(await screen.findByText('For God loved the world so much.', {}, { timeout: 3_000 })).toBeInTheDocument();
   expect(chunk.tries).toBeGreaterThanOrEqual(2);
});
