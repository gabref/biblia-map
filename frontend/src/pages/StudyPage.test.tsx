import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';

import { ToastProvider } from '../components/ui';
import { __resetStudyStoreForTests, addBookmark, getStudyData, recordVisit } from '../study/store';
import { StudyPage } from './StudyPage';

function renderAt(path: string): void {
   window.history.pushState({}, '', path);
   render(<ToastProvider><StudyPage /></ToastProvider>);
}

describe('StudyPage', () => {
   beforeEach(() => {
      window.localStorage.clear();
      __resetStudyStoreForTests();
      vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))));
   });

   afterEach(() => {
      vi.unstubAllGlobals();
      window.history.pushState({}, '', '/');
   });

   it('shows one starting point and compact notes and history counts on a fresh device', () => {
      renderAt('/study');

      expect(screen.getByRole('heading', { level: 1, name: 'My study' })).toBeInTheDocument();
      expect(screen.getByText('Nothing saved yet')).toBeInTheDocument();
      expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(1);
      expect(screen.getByRole('button', { name: 'Explore John 3:16' })).toBeVisible();
      for (const [ name, count ] of [ [ 'Recently studied', '0 verses' ], [ 'Notes', '0 notes' ] ]) {
         const region = screen.getByRole('region', { name });
         const heading = within(region).getByRole('heading', { name: `${name} ${count}` });
         expect(within(heading).getByText('· 0')).toBeVisible();
      }
      expect(screen.queryByRole('button', { name: /^Move Saved/ })).toBeNull();
      expect(screen.queryByTitle('Drag to reorder')).toBeNull();
   });

   it('words the empty collections hint for touch without the B key', () => {
      vi.stubGlobal('matchMedia', (query: string) => ({
         matches: query.includes('pointer: coarse'),
         addEventListener: () => undefined,
         removeEventListener: () => undefined,
      }));
      renderAt('/study');

      expect(screen.getByText(/tap Save to keep it here/)).toBeInTheDocument();
      expect(screen.queryByText(/B key/)).toBeNull();
   });

   it('lists history and creates a collection inline', () => {
      recordVisit({ bookNumber: 43, chapterNumber: 3, verseNumber: 16 }, { datasetId: 'nwtsty' });
      addBookmark('43.3.16');
      renderAt('/study');

      expect(screen.getByRole('link', { name: 'John 3:16' })).toHaveAttribute('href', '/verse/john/3/16?ds=nwtsty');

      expect(screen.queryByRole('button', { name: /^Move Saved/ })).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'New collection' }));
      fireEvent.change(screen.getByLabelText('New collection name'), { target: { value: 'Faith' } });
      fireEvent.click(screen.getByRole('button', { name: 'Create' }));
      expect(screen.getByRole('link', { name: /Faith/ })).toBeInTheDocument();
      expect(getStudyData().collections.map((item) => item.name)).toEqual([ 'Saved', 'Faith' ]);
      expect(screen.getAllByTitle('Drag to reorder')).toHaveLength(2);

      act(() => {
         fireEvent.click(screen.getByRole('button', { name: 'Move Faith up' }));
      });
      expect(getStudyData().collections.map((item) => item.name)).toEqual([ 'Faith', 'Saved' ]);
   });

   it('previews the verse text on hover in history and notes rows (they print only the reference)', async () => {
      vi.stubGlobal('matchMedia', (query: string) => ({
         matches: query === '(hover: hover)',
         addEventListener: () => undefined,
         removeEventListener: () => undefined,
      }));
      const fetchMock = vi.fn((_url: RequestInfo | URL) => Promise.resolve(new Response(JSON.stringify({
         26304: { label: 'John 3:16', text: 'For God loved the world so much that he gave his only-begotten Son.' },
      }), { headers: { 'content-type': 'application/json' } })));

      vi.stubGlobal('fetch', fetchMock);
      recordVisit({ bookNumber: 43, chapterNumber: 3, verseNumber: 16 }, { datasetId: 'nwtsty' });
      renderAt('/study');

      const link = screen.getByRole('link', { name: 'John 3:16' });

      expect(link).toHaveClass('study-history__link');
      expect(link.parentElement).toHaveClass('ui-tooltip-anchor');
      fireEvent.pointerEnter(link.parentElement!, { pointerType: 'mouse' });

      const tooltip = await screen.findByRole('tooltip', {}, { timeout: 3_000 });

      expect(await within(tooltip).findByText(/only-begotten Son/)).toBeInTheDocument();
      // The edition the verse was read in.
      expect(fetchMock.mock.calls.some(([ url ]) => String(url).includes('nwtsty'))).toBe(true);
   });

   it('keeps history rows plain links where the device cannot hover', () => {
      recordVisit({ bookNumber: 43, chapterNumber: 3, verseNumber: 16 }, { datasetId: 'nwtsty' });
      renderAt('/study');

      expect(screen.getByRole('link', { name: 'John 3:16' }).parentElement).not.toHaveClass('ui-tooltip-anchor');
   });

   it('shows a helpful state for an unknown collection', () => {
      renderAt('/study/nope');

      expect(screen.getByText('Collection not found')).toBeInTheDocument();
   });

   it('warns when storage is unavailable', () => {
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
         throw new DOMException('blocked', 'SecurityError');
      });
      renderAt('/study');

      expect(screen.getByRole('alert')).toHaveTextContent('Your study is not being saved');
      vi.restoreAllMocks();
   });
});
