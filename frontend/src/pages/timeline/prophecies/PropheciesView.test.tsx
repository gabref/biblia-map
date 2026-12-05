import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { year } from '../../../timeline/__fixtures__/all/core';
import { chapters } from '../../../timeline/__fixtures__/all/chapters';
import { prophecies } from '../../../timeline/__fixtures__/all/prophecies';
import { mockTimelineFetch } from '../../../timeline/__fixtures__/testing';
import { clearTimelineCache } from '../../../timeline/data/loader';
import { PropheciesView } from './PropheciesView';

beforeEach(clearTimelineCache);
afterEach(() => vi.restoreAllMocks());

function renderView(query = '', override?: Record<string, unknown>) {
   const fetch = mockTimelineFetch({ override });
   window.history.replaceState(null, '', '/timeline/prophecies' + query);
   render(<PropheciesView datasetId="nwt" params={{}} />);
   return fetch.requests;
}

it.each(['statue-dream', 'statue-1914'])('opens the owning prophecy from sel=%s', async id => {
   renderView('?sel=' + id);
   expect(await screen.findByRole('heading', { name: 'The statue dream' })).toBeVisible();
   expect(screen.getAllByRole('button', { pressed: false, name: /antitype/i }).length).toBeGreaterThan(0);
});

it('shows hits for the chosen convergence year and opens their prophecy', async () => {
   renderView();
   fireEvent.click(await screen.findByRole('button', { name: 'Convergence on a year' }));
   fireEvent.click(screen.getByRole('button', { name: '607 B.C.E.' }));
   expect(location.search).toContain('mode=conv');
   expect(location.search).toContain('year=-606');
   const results = screen.getByRole('region', { name: /Converge on 607 B.C.E./ });
   expect(within(results).getAllByRole('button')).toHaveLength(2);
   fireEvent.click(within(results).getByRole('button', { name: /Earlier pattern/ }));
   expect(location.search).toContain('sel=statue-dream');
   expect(location.search).not.toContain('mode=conv');
});

it('folds the future zone without changing the list filter', async () => {
   renderView('?sel=statue-dream');
   const toggles = await screen.findByRole('group', { name: 'Show' });
   fireEvent.click(within(toggles).getByRole('button', { name: 'Future' }));
   expect(screen.getByRole('separator', { name: /Future closed/ })).toHaveAttribute('aria-valuenow', '0');
   fireEvent.keyDown(screen.getByRole('separator', { name: /Future closed/ }), { key: 'Enter' });
   expect(within(toggles).getByRole('button', { name: 'Future' })).toHaveAttribute('aria-pressed', 'true');
});

it('shows the empty state in the checked set', async () => {
   renderView('?set=checked');
   expect(await screen.findByText('Nothing verified here yet')).toBeVisible();
});

it('isolates and releases a fulfilment from either the chain or the fan', async () => {
   renderView('?sel=statue-dream');
   const card = await screen.findByRole('button', { name: /major.*Modern fulfilment/i });
   fireEvent.click(card);
   expect(card).toHaveAttribute('aria-pressed', 'true');
   const chart = screen.getByRole('img', { name: /The statue dream/ });
   const mark = chart.querySelector('[data-landing="statue-1914"]')!;
   fireEvent.pointerEnter(mark);
   expect(screen.getByRole('tooltip')).toHaveTextContent('1914 C.E.');
   fireEvent.click(mark);
   expect(screen.queryByRole('tooltip')).toBeNull();
   expect(card).toHaveAttribute('aria-pressed', 'false');
});

it('shows secular spoken, fulfilment and writing dates and names each alternative chronology', async () => {
   const when = { ...year(30), chronology: 'secular', alt: [year(29), { ...year(28), chronology: 'secular' }] };
   const p = prophecies.prophecies[0];
   renderView('', {
      'all/prophecies.json': { prophecies: [{ ...p, spoken: when, fulfilments: [{ ...p.fulfilments[0], when }] }] },
      'all/chapters.json': { chapters: chapters.chapters.map(c => ({ ...c, written: when })) },
   });
   const card = await screen.findByRole('button', { name: /literal.*Desolation/i });
   expect(card).toHaveTextContent(/30 C.E. · secular chronology.*29 C.E. · JW chronology.*28 C.E. · secular chronology/);
   fireEvent.click(screen.getAllByRole('button', { name: 'Show as a table' })[1]);
   expect(screen.getByRole('row', { name: /Jeremiah 25/ })).toHaveTextContent(/30 C.E. · secular chronology.*29 C.E. · JW chronology/);
});

it('keeps landings for an unverified origin and omits the origin diamond', async () => {
   const p = prophecies.prophecies[0];
   renderView('?set=checked', { 'checked/prophecies.json': { prophecies: [{ ...p, spoken: null, spokenFrom: null }] } });
   expect(await screen.findByText('Date spoken not yet verified')).toBeVisible();
   expect(document.querySelector('[data-origin]')).toBeNull();
   expect(document.querySelectorAll('[data-landing]')).toHaveLength(2);
});

it('loads writer names and research at idle, and cycles the prophecies of a band chapter', async () => {
   let runIdle!: IdleRequestCallback;
   vi.stubGlobal('requestIdleCallback', (callback: IdleRequestCallback) => { runIdle = callback; return 1; });
   vi.stubGlobal('cancelIdleCallback', () => {});
   try {
      const jeremiah = prophecies.prophecies[0];
      const requests = renderView('?sel=statue-dream', {
         'all/prophecies.json': { prophecies: [...prophecies.prophecies, { ...jeremiah, id: 'second', fulfilments: [] }] },
         'all/chapters.json': { chapters: chapters.chapters.map(c => c.id === 'jeremiah-25' ? { ...c, prophecies: ['seventy-years', 'second'] } : c) },
      });
      await screen.findByRole('heading', { name: 'The statue dream' });
      expect(requests).not.toContain('all/people.json');
      expect(requests).not.toContain('all/research/index.json');
      const mark = document.querySelector('[data-chapter="jeremiah-25"]')!;
      fireEvent.pointerEnter(mark);
      act(() => runIdle({ didTimeout: false, timeRemaining: () => 10 }));
      await waitFor(() => expect(within(screen.getByRole('tooltip')).getByText('Jeremiah', { exact: true })).toBeVisible());
      fireEvent.click(mark);
      expect(location.search).toContain('sel=seventy-years');
      expect(screen.queryByRole('tooltip')).toBeNull();
      fireEvent.click(mark);
      expect(location.search).toContain('sel=second');
   } finally { cleanup(); vi.unstubAllGlobals(); }
});

it('filters the virtual list by kind and landing zone without changing the open fan', async () => {
   renderView('?sel=seventy-years');
   const kinds = await screen.findByRole('group', { name: 'Kind' });
   for (const kind of ['literal', 'partial', 'major', 'type']) {
      fireEvent.click(within(kinds).getByRole('button', { name: kind }));
   }
   const list = screen.getByRole('list', { name: /Prophecies/ });
   expect(within(list).getAllByRole('button')).toHaveLength(1);
   expect(list).toHaveTextContent('The statue dream');
   expect(screen.getByRole('heading', { name: 'Seventy years' })).toBeVisible();
   fireEvent.click(within(screen.getByRole('group', { name: 'Fulfilled in' })).getByRole('button', { name: /Future/ }));
   expect(within(list).queryByRole('button')).toBeNull();
});

it('keeps undated chapters in the table and culls dates outside the band window', async () => {
   renderView('', { 'all/chapters.json': { chapters: chapters.chapters.map((c, i) => i ? c : { ...c, written: null }) } });
   const band = await screen.findByRole('region', { name: 'When each chapter was written' });
   expect(band.querySelector('[data-chapter="genesis-12"]')).toBeNull();
   fireEvent.click(within(band).getByRole('button', { name: 'Show as a table' }));
   expect(within(band).getByRole('row', { name: /Genesis 12/ })).toHaveTextContent('Date not verified');
   fireEvent.click(within(band).getByRole('button', { name: 'Zoom in' }));
   expect(band.querySelectorAll('[data-chapter]').length).toBeLessThan(6);
   expect(within(band).queryByRole('row', { name: /Genesis 12/ })).toBeNull();
});

it('preserves the full window on plain wheel and writes a new fan window on Ctrl + wheel', async () => {
   renderView();
   const chart = await screen.findByRole('img', { name: /Seventy years/ });
   expect(fireEvent.wheel(chart, { deltaY: -120, cancelable: true })).toBe(true);
   expect(location.search).not.toContain('win');
   expect(fireEvent.wheel(chart, { deltaY: -120, cancelable: true, ctrlKey: true })).toBe(false);
   expect(location.search).toContain('win=');
});

it('offers a lone 1914 landing and an empty convergence result for a year with no hits', async () => {
   renderView('?mode=conv&year=10');
   expect(await screen.findByText('No fulfilments land in this year.')).toBeVisible();
   fireEvent.click(screen.getByRole('button', { name: '1914 C.E.' }));
   const panel = screen.getByRole('region', { name: 'Converge on 1914 C.E.' });
   expect(within(panel).getAllByRole('button')).toHaveLength(1);
});

it('restores the selected prophecy when switching from verified only to the complete set', async () => {
   renderView('?sel=statue-dream&set=checked');
   fireEvent.click(await screen.findByRole('button', { name: 'Show the complete data' }));
   expect(location.search).toBe('?sel=statue-dream');
   expect(await screen.findByRole('heading', { name: 'The statue dream' })).toBeVisible();
   expect(screen.getByRole('button', { name: /Complete/ })).toHaveAttribute('aria-pressed', 'true');
});
