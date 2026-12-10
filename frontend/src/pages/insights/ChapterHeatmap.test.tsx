import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import type { Book } from '../../types/generated';
import { ChapterHeatmap } from './ChapterHeatmap';
import { TAP_QUERY, type InsightsLocation } from './shared';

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

/** matchMedia stub whose TAP_QUERY answer can change later (the `change` listener path). */
function mockMedia(tap: boolean): (next: boolean) => void {
   let matches = tap;
   const listeners = new Set<() => void>();

   vi.stubGlobal('matchMedia', (query: string) => ({
      get matches() {
         return query === TAP_QUERY ? matches : false;
      },
      media: query,
      addEventListener: (_: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
   }));

   return (next) => {
      matches = next;
      act(() => listeners.forEach((listener) => listener()));
   };
}

afterEach(() => {
   vi.unstubAllGlobals();
   window.history.replaceState(null, '', '/');
});

function renderHeatmap(): void {
   render(<ChapterHeatmap datasetId="nwtsty" books={books} kind="combined" hasStudyNotes location={location} />);
}

function readout(): HTMLElement | null {
   return document.querySelector<HTMLElement>('.ins-hm__readout');
}

it('with hover: a cell is a plain link to the chapter, in the tab order', async () => {
   mockMedia(false);
   renderHeatmap();

   const cell = await screen.findByRole('link', { name: /^Genesis 3: 159 references/ });

   expect(cell).toHaveAttribute('href', '/read/genesis/3');
   expect(cell).not.toHaveAttribute('tabindex');
   expect(cell).toHaveAttribute('data-tip');
   expect(screen.getByText(/Select a square to read the chapter/)).toBeInTheDocument();
});

it('tap mode: a cell stays in the tab order; a tap selects it and the read-out holds both links', async () => {
   mockMedia(true);
   renderHeatmap();

   const cell = await screen.findByRole('link', { name: /^Genesis 3: 159 references/ });

   // Keyboard users reach the cells too (Enter fires the same click and selects).
   expect(cell).not.toHaveAttribute('tabindex');
   expect(cell).not.toHaveAttribute('data-tip');
   expect(screen.getByText(/Tap a square or a book name/)).toBeInTheDocument();

   expect(fireEvent.click(cell)).toBe(false);
   expect(window.location.pathname).toBe('/');
   expect(cell).toHaveClass('is-selected');
   expect(cell).toHaveAttribute('aria-current', 'true');
   expect(screen.getByRole('status')).toHaveTextContent('Genesis 3: 159 references (cited 110, cites 49)');
   expect(within(readout()!).getByRole('link', { name: 'Read Genesis 3' })).toHaveAttribute('href', '/read/genesis/3');
   expect(within(readout()!).getByRole('link', { name: 'Genesis profile' })).toHaveAttribute('href', '/book/genesis');

   // A second tap on the same cell clears the selection.
   fireEvent.click(cell);
   expect(cell).not.toHaveClass('is-selected');
   expect(readout()).toBeNull();
});

it('tap mode: the book name selects the book alone, with only its profile link', async () => {
   mockMedia(true);
   renderHeatmap();

   const name = await screen.findByRole('link', { name: 'Genesis' });

   expect(fireEvent.click(name)).toBe(false);
   expect(window.location.pathname).toBe('/');
   expect(name).toHaveAttribute('aria-current', 'true');
   expect(screen.getByRole('status')).toHaveTextContent(/^Genesis$/);
   expect(within(readout()!).getAllByRole('link').map((link) => link.textContent)).toEqual([ 'Genesis profile' ]);
});

it('tap mode: a Ctrl-click keeps the link behaviour and selects nothing', async () => {
   mockMedia(true);
   renderHeatmap();

   const cell = await screen.findByRole('link', { name: /^Genesis 3: 159 references/ });

   // Record what the app did, then stop jsdom's own navigation (not implemented there).
   let preventedByApp: boolean | null = null;
   const record = (event: Event): void => {
      preventedByApp = event.defaultPrevented;
      event.preventDefault();
   };

   window.addEventListener('click', record);
   fireEvent.click(cell, { ctrlKey: true });
   window.removeEventListener('click', record);
   expect(preventedByApp).toBe(false);
   expect(cell).not.toHaveClass('is-selected');
   expect(readout()).toBeNull();
});

it('switches between link mode and tap mode when the media query changes', async () => {
   const setTap = mockMedia(false);

   renderHeatmap();

   const cell = await screen.findByRole('link', { name: /^Genesis 3: 159 references/ });

   expect(cell).toHaveAttribute('data-tip');
   setTap(true);
   expect(cell).not.toHaveAttribute('data-tip');
   expect(screen.getByText(/Tap a square or a book name/)).toBeInTheDocument();
});
