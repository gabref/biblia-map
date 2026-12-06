import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { year } from '../../../timeline/__fixtures__/all/core';
import { chapters } from '../../../timeline/__fixtures__/all/chapters';
import { prophecies } from '../../../timeline/__fixtures__/all/prophecies';
import { mockTimelineFetch, readyStore } from '../../../timeline/__fixtures__/testing';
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
   // The non-passive wheel listener is attached in an effect; on a slow runner it may not be there yet.
   await waitFor(() => expect(fireEvent.wheel(chart, { deltaY: -120, cancelable: true, ctrlKey: true })).toBe(false));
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

it('resolves a minor event on hover and reuses its file on later hovers', async () => {
   const p = prophecies.prophecies[0];
   const requests = renderView('', { 'all/prophecies.json': { prophecies: [
      { ...p, fulfilments: [{ ...p.fulfilments[0], event: 'jehoiachin-released' }] },
   ] } });
   const chart = await screen.findByRole('img', { name: /Seventy years/ });
   const mark = chart.querySelector('[data-landing="seventy-years-desolation"]')!;
   expect(requests).not.toContain('all/events-minor.json');
   for (let i = 0; i < 2; i++) {
      fireEvent.pointerEnter(mark);
      expect(await within(screen.getByRole('tooltip')).findByText('Jehoiachin released')).toBeVisible();
      fireEvent.pointerLeave(mark);
   }
   expect(requests.filter(path => path === 'all/events-minor.json')).toHaveLength(1);
});

it('resolves all minor writers on hover and reuses their file on later hovers', async () => {
   const requests = renderView('', { 'all/chapters.json': { chapters: chapters.chapters.map(ch =>
      ch.id === 'jeremiah-25' ? { ...ch, writers: ['terah', 'boaz'] } : ch) } });
   const band = await screen.findByRole('region', { name: 'When each chapter was written' });
   const mark = band.querySelector('[data-chapter="jeremiah-25"]')!;
   expect(requests).not.toContain('all/people-minor.json');
   for (let i = 0; i < 2; i++) {
      fireEvent.pointerEnter(mark);
      expect(await within(screen.getByRole('tooltip')).findByText('Terah, Boaz')).toBeVisible();
      fireEvent.pointerLeave(mark);
   }
   expect(requests.filter(path => path === 'all/people-minor.json')).toHaveLength(1);
});

it('keeps the cached writer visible while a minor co-writer loads and after the request fails', async () => {
   await readyStore('all', ['people.json']);
   renderView('', { 'all/chapters.json': { chapters: chapters.chapters.map(ch =>
      ch.id === 'jeremiah-25' ? { ...ch, writers: ['jeremiah', 'terah'] } : ch) } });
   const band = await screen.findByRole('region', { name: 'When each chapter was written' });
   let rejectMinor!: (error: Error) => void;
   vi.mocked(fetch).mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectMinor = reject; }));

   fireEvent.pointerEnter(band.querySelector('[data-chapter="jeremiah-25"]')!);
   const card = within(screen.getByRole('tooltip'));
   expect.soft(card.queryByText('Jeremiah, terah')).toBeVisible();
   await waitFor(() => expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/all/people-minor.json'), undefined));
   await act(async () => rejectMinor(new Error('Minor writers unavailable')));
   expect(card.getByText('Jeremiah, terah')).toBeVisible();
});

it('explains an excluded selection when another prophecy remains verified', async () => {
   renderView('?sel=statue-dream', { 'checked/prophecies.json': { prophecies: [prophecies.prophecies[0]] } });
   await screen.findByRole('heading', { name: 'The statue dream' });
   fireEvent.click(screen.getByRole('button', { name: /Verified only/ }));
   expect(await screen.findByRole('list', { name: /Prophecies/ })).toHaveTextContent('Seventy years');
   expect(screen.getByRole('status')).toHaveTextContent('statue-dream is not verified yet.');
});

it.each([
   ['?sel=statue-dream', 'Future', 'statue-kingdom'],
   ['?mode=conv&year=1914', 'Modern era', 'statue-1914'],
])('keeps the curve at the folded strip and counts its hits for %s', async (query, zone, id) => {
   renderView(query);
   const toggles = await screen.findByRole('group', { name: 'Show' });
   const chart = screen.getByRole('region', { name: 'Fan of one prophecy' }).querySelector('svg[role="img"]')!;
   const group = chart.querySelector(`[data-landing="${id}"]`)!.parentElement!;
   fireEvent.click(within(toggles).getByRole('button', { name: zone }));
   const handle = screen.getByRole('separator', { name: new RegExp(zone + ' closed', 'i') });
   const stripStart = Number(handle.querySelector('rect')!.getAttribute('x')) + 7;
   const curve = group.querySelector(':scope > path');
   expect(curve?.getAttribute('d')).toMatch(new RegExp(`,${stripStart + 7},[\\d.]+$`));
   expect(chart).toHaveTextContent(`${zone} · 1 hidden fulfilment`);
   expect(chart.querySelector(`[data-landing="${id}"]`)).toBeNull();
   fireEvent.click(within(toggles).getByRole('button', { name: zone }));
   expect(chart.querySelector(`[data-landing="${id}"]`)).toBeInTheDocument();
   expect(chart).not.toHaveTextContent('hidden fulfilment');
});

it('pans a zoomed fan without selecting the dragged fulfilment', async () => {
   renderView('?sel=statue-dream&win=-650..-550');
   const chart = await screen.findByRole('img', { name: /The statue dream/ });
   vi.spyOn(chart.parentElement!, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 1100, 400));
   const mark = chart.querySelector('[data-landing="statue-1914"]')!;
   fireEvent.pointerDown(mark, { button: 0, pointerId: 1, clientX: 450 });
   fireEvent.pointerMove(mark, { pointerId: 1, clientX: 519 });
   fireEvent.pointerUp(mark, { pointerId: 1, clientX: 519 });
   fireEvent.click(mark);
   expect(new URLSearchParams(location.search).get('win')).toBe('-660..-560');
   expect(screen.getByRole('button', { name: /major.*Modern fulfilment/i })).toHaveAttribute('aria-pressed', 'false');
});

it('fits the writing-date axis to the eras of the visible chapters on zoom', async () => {
   renderView('', { 'all/chapters.json': { chapters: chapters.chapters.map((ch, index) =>
      index >= 2 && index < 6 ? { ...ch, written: year(-606 + (index - 2) * 20) } : ch) } });
   const band = await screen.findByRole('region', { name: 'When each chapter was written' });
   const y = (id: string) => Number(band.querySelector(`[data-chapter="${id}"] g[transform]`)!
      .getAttribute('transform')!.split(' ')[1].replace(')', ''));
   const original = y('matthew-24');
   fireEvent.click(within(band).getByRole('button', { name: 'Zoom in' }));
   expect(y('matthew-24')).toBeCloseTo(86 + 226 * 60 / 70);
   fireEvent.click(within(band).getByRole('button', { name: 'All' }));
   expect(y('matthew-24')).toBeCloseTo(original);
});
