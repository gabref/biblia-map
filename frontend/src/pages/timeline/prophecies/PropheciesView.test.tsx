import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { year } from '../../../timeline/__fixtures__/all/core';
import { chapters } from '../../../timeline/__fixtures__/all/chapters';
import { prophecies } from '../../../timeline/__fixtures__/all/prophecies';
import { mockTimelineFetch, readyStore, waitForNativeListener, watchNativeListeners } from '../../../timeline/__fixtures__/testing';
import { clearTimelineCache } from '../../../timeline/data/loader';
import { FanChart } from './FanChart';
import { PropheciesView } from './PropheciesView';
import { DEFAULT_FILTERS, filterCount } from './prophecyFilters';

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
   // A link to one fulfilment picks that one out.
   expect(screen.getByRole('button', { name: /major.*Modern fulfilment/i })).toHaveAttribute('aria-pressed', String(id === 'statue-1914'));
});

it('names the sources of the prophecy and of each fulfilment', async () => {
   const p = prophecies.prophecies[1], [ first, second ] = p.fulfilments, source = (cite: string) => ({ cite });
   renderView('', { 'all/prophecies.json': { prophecies: [ { ...p, sources: [ source('Whole prophecy') ], fulfilments: [
      { ...first, sources: [ source('In Babylon') ], when: { ...first.when, sources: [ source('Its date') ] } }, { ...second, sources: [] } ] } ] } });
   const chain = await screen.findByRole('region', { name: 'Chain of fulfilments' });
   const lists = () => [ ...chain.querySelectorAll('.tl-sources') ].map(list => [ list.previousElementSibling?.textContent,
      ...[ ...list.children ].map(item => item.textContent) ]);
   // Those of the fulfilments are folded: open, their length would move what is below with each prophecy picked.
   expect(lists()).toEqual([ [ undefined, 'Whole prophecy' ] ]);
   fireEvent.click(within(chain).getByRole('button', { name: '2 fulfilments' }));
   expect(lists()).toEqual([ [ undefined, 'Whole prophecy' ], [ 'Babylon', 'In Babylon', 'Its date' ] ]);
});

it('shows hits for the chosen convergence year and opens their prophecy', async () => {
   renderView();
   fireEvent.click(await screen.findByRole('button', { name: 'Convergence on a year' }));
   fireEvent.click(await screen.findByRole('button', { name: '607 B.C.E.' }));
   expect(location.search).toContain('mode=conv');
   expect(location.search).toContain('year=-606');
   const results = await screen.findByRole('region', { name: /Converge on 607 B.C.E./ });
   await waitFor(() => expect(within(results).getAllByRole('button')).toHaveLength(2));
   fireEvent.click(within(results).getByRole('button', { name: /Earlier pattern/ }));
   expect(location.search).toContain('sel=statue-dream');
   expect(location.search).not.toContain('mode=conv');
});

it('opens the convergence on the year brought from another view only when a fulfilment lands on it', async () => {
   renderView('?win=-700..-500&year=-606');
   fireEvent.click(await screen.findByRole('button', { name: 'Convergence on a year' }));
   expect(location.search).toContain('year=-606');
   fireEvent.click(screen.getByRole('button', { name: 'Fan of one prophecy' }));
   expect(location.search).not.toContain('year=');
   cleanup();
   renderView('?win=-700..-500&year=-650');
   // A prophecy picked on the fan keeps the year for the next view.
   fireEvent.click((await screen.findAllByRole('button', { name: /^Seventy years/ }))[0]);
   expect(location.search).toContain('year=-650');
   fireEvent.click(screen.getByRole('button', { name: 'Convergence on a year' }));
   expect(location.search).toContain('mode=conv');
   expect(location.search).not.toContain('year=-650');
});

it('labels round years on the fan axis with gridlines and puts the selected landing years on it in bold (P-1, P-2)', async () => {
   renderView('?sel=seventy-years');
   const chart = await screen.findByRole('img', { name: /Seventy years/ });
   const labels = [ ...chart.querySelectorAll('[data-tick] text') ].sort((a, b) => Number(a.getAttribute('x')) - Number(b.getAttribute('x')));
   const years = labels.map(text => text.textContent!);
   expect(years.length).toBeGreaterThan(6);
   expect(years.filter(text => /\d01( |$)/.test(text))).toEqual([]);
   expect(labels[0]).toHaveAttribute('text-anchor', 'start');
   // The era on the first B.C.E. label and on the last one before C.E. (design r4-1, final review I-2), the others bare.
   const firstCe = years.findIndex(text => text.endsWith(' C.E.') && !text.endsWith('B.C.E.'));
   expect(years.flatMap((text, i) => text.endsWith('B.C.E.') ? [ i ] : [])).toEqual([ 0, firstCe - 1 ]);
   // A gridline for each labelled tick, behind the curves.
   expect(chart.querySelectorAll('path[stroke="var(--line)"][opacity="0.5"]').length).toBeGreaterThanOrEqual(years.length);
   const landing = [ ...chart.querySelectorAll('[data-landing-year] text') ];
   // Exact years (owner rule 2026-12-09), never blanked; the era stays on the first B.C.E. label only.
   expect(landing.map(text => text.textContent!.replace(' B.C.E.', ''))).toEqual(expect.arrayContaining([ '607', '539' ]));
   for (const text of landing) expect(text).toHaveAttribute('font-weight', '700');
   expect(chart.querySelector('[data-landing-year] path')).toHaveAttribute('stroke', 'var(--select)');
});

it('labels the canon band\'s writing years, the selected chapter\'s in bold, landings as unlabelled gilt lines (I-5)', async () => {
   renderView('?sel=seventy-years');
   const band = await screen.findByRole('img', { name: /chapters/i });
   const dates = [ ...band.querySelectorAll('.pf-band-date') ];
   expect(dates.length).toBeGreaterThanOrEqual(6);
   const bold = dates.filter(text => text.getAttribute('font-weight') === '700').map(text => text.textContent);
   // The band's axis is when chapters were written: Jeremiah 25 in 625, never the landings 607 or 539.
   expect(bold).toEqual([ '625 B.C.E.' ]);
   expect(band.querySelectorAll('.pf-band-landing').length).toBeGreaterThanOrEqual(2);
   expect(screen.getByText(/Gold lines: the years it was fulfilled/)).toBeInTheDocument();
   expect(dates.some(text => /–/.test(text.textContent ?? '') && /607|539/.test(text.textContent ?? ''))).toBe(false);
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
   expect(screen.queryByRole('dialog')).toBeNull();
   fireEvent.click(mark);
   expect(screen.queryByRole('dialog')).toBeNull();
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
      expect(screen.queryByRole('dialog')).toBeNull();
      await waitFor(() => expect(runIdle).toBeTypeOf('function'));
      act(() => runIdle({ didTimeout: false, timeRemaining: () => 10 }));
      fireEvent.click(mark);
      expect(location.search).toContain('sel=seventy-years');
      const card = screen.getByRole('dialog', { name: 'Jeremiah 25' });
      await waitFor(() => expect(within(card).getByText('Jeremiah', { exact: true })).toBeVisible());
      fireEvent.click(within(card).getByRole('button', { name: 'Close' }));
      expect(card).not.toBeInTheDocument();
      expect(location.search).toContain('sel=seventy-years');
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

it('the band\'s "+" zooms around the selected prophecy\'s chapter and keeps the selection (W2 follow-up, as final audit I-1)', async () => {
   renderView('?sel=seventy-years');
   const band = await screen.findByRole('region', { name: 'When each chapter was written' });
   const count = chapters.chapters.length;
   // Two taps around the middle of the band would leave Jeremiah 25 (the third chapter of seven) out.
   for (let tap = 0; tap < 2; tap++) {
      await act(async () => { fireEvent.click(within(band).getByRole('button', { name: 'Zoom in' })); });
      expect(band.querySelector('[data-chapter="jeremiah-25"]')).not.toBeNull();
      expect(band.querySelectorAll('[data-chapter]').length).toBeLessThan(count);
   }
   expect(location.search).toContain('sel=seventy-years');
   expect(screen.getByRole('heading', { name: 'Seventy years' })).toBeVisible();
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
   const panel = await screen.findByRole('region', { name: 'Converge on 1914 C.E.' });
   await waitFor(() => expect(within(panel).getAllByRole('button')).toHaveLength(1));
});

it('restores the selected prophecy when switching from verified only to the complete set', async () => {
   renderView('?sel=statue-dream&set=checked');
   fireEvent.click(await screen.findByRole('button', { name: 'Show the complete data' }));
   expect(location.search).toBe('?sel=statue-dream');
   expect(await screen.findByRole('heading', { name: 'The statue dream' })).toBeVisible();
   expect(screen.getByRole('button', { name: /Complete/ })).toHaveAttribute('aria-pressed', 'true');
});

it('a fan landing isolates the fulfilment without repeating the heading in a card', async () => {
   const p = prophecies.prophecies[0];
   const requests = renderView('', { 'all/prophecies.json': { prophecies: [
      { ...p, fulfilments: [{ ...p.fulfilments[0], event: 'jehoiachin-released' }] },
   ] } });
   const chart = await screen.findByRole('img', { name: /Seventy years/ });
   const mark = chart.querySelector('[data-landing="seventy-years-desolation"]')!;
   fireEvent.pointerEnter(mark);
   expect(screen.queryByRole('dialog')).toBeNull();
   expect(requests).not.toContain('all/events-minor.json');
   fireEvent.click(mark);
   expect(screen.queryByRole('dialog')).toBeNull();
   expect(document.querySelector('[data-landing="seventy-years-desolation"]')?.closest('g[opacity]')).toHaveAttribute('opacity', '1');
});

it('does not open a fan card when the landing label already names the prophecy', async () => {
   const p = prophecies.prophecies[0];
   renderView('', { 'all/prophecies.json': { prophecies: [
      { ...p, fulfilments: [{ ...p.fulfilments[0], label: p.title }] },
   ] } });
   const chart = await screen.findByRole('img', { name: /Seventy years/ });
   fireEvent.click(chart.querySelector('[data-landing="seventy-years-desolation"]')!);
   expect(screen.queryByRole('dialog')).toBeNull();
});

it('does not open a canon card for a chapter without writers or prophecies', async () => {
   renderView();
   const band = await screen.findByRole('region', { name: 'When each chapter was written' });
   const mark = band.querySelector('[data-chapter="matthew-24"]')!;
   fireEvent.pointerEnter(mark);
   fireEvent.click(mark);
   expect(screen.queryByRole('dialog')).toBeNull();
});

it('resolves all minor writers on activation and reuses their file when reopened', async () => {
   const requests = renderView('', { 'all/chapters.json': { chapters: chapters.chapters.map(ch =>
      ch.id === 'jeremiah-25' ? { ...ch, writers: ['terah', 'boaz'] } : ch) } });
   const band = await screen.findByRole('region', { name: 'When each chapter was written' });
   const mark = band.querySelector('[data-chapter="jeremiah-25"]')!;
   expect(requests).not.toContain('all/people-minor.json');
   for (let i = 0; i < 2; i++) {
      fireEvent.pointerEnter(mark);
      expect(screen.queryByRole('dialog')).toBeNull();
      fireEvent.click(mark);
      const card = screen.getByRole('dialog', { name: 'Jeremiah 25' });
      expect(await within(card).findByText('Terah, Boaz')).toBeVisible();
      fireEvent.keyDown(mark, { key: 'Escape' });
      expect(card).not.toBeInTheDocument();
      fireEvent.click(mark);
      expect(screen.queryByRole('dialog')).toBeNull();
      fireEvent.click(band.querySelector('[data-chapter="matthew-24"]')!);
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

   fireEvent.click(band.querySelector('[data-chapter="jeremiah-25"]')!);
   const card = within(screen.getByRole('dialog', { name: 'Jeremiah 25' }));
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
   const listeners = watchNativeListeners();
   renderView('?sel=statue-dream&win=-650..-550');
   const chart = await screen.findByRole('img', { name: /The statue dream/ });
   vi.spyOn(chart.parentElement!, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 1100, 400));
   await waitForNativeListener(listeners, chart.parentElement!, 'pointerdown');
   const mark = chart.querySelector('[data-landing="statue-1914"]')!;
   // The click that ends a drag is dropped however long the release's rerender takes.
   fireEvent.pointerDown(mark, { button: 0, pointerId: 1, clientX: 450 });
   fireEvent.pointerMove(mark, { pointerId: 1, clientX: 519 });
   fireEvent.pointerUp(mark, { pointerId: 1, clientX: 519 });
   fireEvent.click(mark, { detail: 1 });
   expect(new URLSearchParams(location.search).get('win')).toBe('-660..-560');
   expect(screen.getByRole('button', { name: /major.*Modern fulfilment/i })).toHaveAttribute('aria-pressed', 'false');
});

it('fits the writing-date axis to the eras of the visible chapters on zoom', async () => {
   // Daniel 2 (the statue dream) is the fifth of seven chapters: "+" around it shows the third to the sixth.
   renderView('?sel=statue-dream', { 'all/chapters.json': { chapters: chapters.chapters.map((ch, index) =>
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

function mockNarrow(): void {
   vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(width < 900px)', media: query,
      addEventListener: () => undefined, removeEventListener: () => undefined,
   }));
}

it('counts each filter that differs from its default, and "Verified only"', () => {
   expect(filterCount(DEFAULT_FILTERS)).toBe(0);
   expect(filterCount(DEFAULT_FILTERS, 'checked')).toBe(1);
   expect(filterCount({ ...DEFAULT_FILTERS, modern: 0 })).toBe(1);
   expect(filterCount({ ...DEFAULT_FILTERS, modern: 0, future: 0 })).toBe(2);
   expect(filterCount({ ...DEFAULT_FILTERS, kinds: ['literal', 'major'] })).toBe(3);
   expect(filterCount({ ...DEFAULT_FILTERS, zones: ['bible'] }, 'checked')).toBe(3);
});

it('switches the fan measurement from SVG to scroller and back across the narrow breakpoint', async () => {
   const narrow = Object.assign(new EventTarget(), { matches: false });
   vi.stubGlobal('matchMedia', (query: string) => query === '(width < 900px)' ? narrow : Object.assign(new EventTarget(), { matches: false }));
   vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => narrow.matches ? 390 : 1000);
   vi.spyOn(SVGSVGElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 951.75, 400));
   try {
      renderView('?sel=statue-dream');
      const chart = await screen.findByRole('img', { name: /The statue dream/ });
      expect(chart.getAttribute('viewBox')).toMatch(/^0 0 944 /);
      act(() => { narrow.matches = true; narrow.dispatchEvent(new Event('change')); });
      expect(chart.getAttribute('viewBox')).toMatch(/^0 0 390 /);
      act(() => { narrow.matches = false; narrow.dispatchEvent(new Event('change')); });
      expect(chart.getAttribute('viewBox')).toMatch(/^0 0 944 /);
   } finally { vi.unstubAllGlobals(); }
});

it('fits the whole fan at All, keeps the full-size zoomed drawing and restores the overview', async () => {
   mockNarrow();
   vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(390);
   try {
      renderView('?sel=statue-dream');
      const chart = await screen.findByRole('img', { name: /The statue dream/ });
      const well = within(screen.getByRole('region', { name: 'Fan of one prophecy' }));
      expect(chart.getAttribute('viewBox')).toMatch(/^0 0 390 /);
      expect(chart.querySelector('[data-tick="1914"]')).toHaveTextContent('1914 C.E.');
      expect(well.getByText(/Modern fulfilment · major · 1914 C.E./)).toBeVisible();
      fireEvent.click(well.getByRole('button', { name: 'Zoom in' }));
      await waitFor(() => expect(chart.getAttribute('viewBox')).toMatch(/^0 0 1100 /));
      fireEvent.click(well.getByRole('button', { name: 'All' }));
      await waitFor(() => expect(chart.getAttribute('viewBox')).toMatch(/^0 0 390 /));
   } finally { vi.unstubAllGlobals(); }
});

it('narrow: moves the filters into the sheet and renders each zoom bar under its chart', async () => {
   mockNarrow();
   try {
      renderView('?sel=statue-dream');
      await screen.findByRole('heading', { name: 'The statue dream' });
      expect(screen.queryByRole('group', { name: 'Show' })).toBeNull();
      expect(screen.queryByRole('group', { name: 'Kind' })).toBeNull();
      expect(document.querySelector('.pf-stat')).toHaveTextContent(/prophecies · .* fulfilments/);
      for (const name of ['Fan of one prophecy', 'When each chapter was written']) {
         const well = screen.getByRole('region', { name });
         const scroller = well.querySelector('.tl-chart-scroll')!;
         const bar = within(well).getByRole('button', { name: 'Zoom in' }).closest('.tl-zoombar')!;
         expect(scroller).toHaveAttribute('role', 'region');
         expect(scroller.compareDocumentPosition(bar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      }
      // The canon band has no period strip, so its bar keeps "All".
      expect(within(screen.getByRole('region', { name: 'When each chapter was written' })).getByRole('button', { name: 'All' })).toBeVisible();

      fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
      const sheet = screen.getByRole('dialog', { name: 'Filters' });
      fireEvent.click(within(within(sheet).getByRole('group', { name: 'Show' })).getByRole('button', { name: 'Future' }));
      fireEvent.click(within(within(sheet).getByRole('group', { name: 'Kind' })).getByRole('button', { name: 'literal' }));
      fireEvent.click(within(sheet).getByRole('button', { name: 'Done' }));
      expect(screen.getByRole('button', { name: 'Filters, 2 active' })).toBeVisible();
      expect(screen.getByRole('separator', { name: /Future closed/ })).toHaveAttribute('aria-valuenow', '0');
   } finally { vi.unstubAllGlobals(); }
});

it('narrow: a mouse click on a fulfilment isolates it and opens the selection sheet with its chapter link', async () => {
   mockNarrow();
   try {
      renderView('?sel=statue-dream');
      const chart = await screen.findByRole('img', { name: /The statue dream/ });
      const landing = chart.querySelector('[data-landing="statue-1914"]')!;
      const current = () => document.querySelectorAll('.pf-landing-labels li[aria-current="true"]');
      expect(current()).toHaveLength(0);
      fireEvent.pointerDown(landing, { pointerType: 'mouse' });
      fireEvent.click(landing);
      const sheet = await screen.findByRole('dialog', { name: 'The statue dream' });
      expect(current()).toHaveLength(1);
      expect(current()[0]).toHaveTextContent('Modern fulfilment');
      expect(await within(sheet).findByText('Fulfilment', { selector: '.eyebrow' })).toBeVisible();
      expect(within(sheet).getByRole('link', { name: /in BibliaMap/ })).toBeVisible();
      expect(screen.getByRole('button', { name: /major.*Modern fulfilment/i })).toHaveAttribute('aria-pressed', 'true');
      // Closing and tapping again keeps it selected rather than releasing it.
      fireEvent.click(within(sheet).getByRole('button', { name: /Close/ }));
      fireEvent(chart.querySelector('[data-landing="statue-1914"]')!, new PointerEvent('click', { bubbles: true, pointerType: 'touch' }));
      expect(screen.getByRole('button', { name: /major.*Modern fulfilment/i })).toHaveAttribute('aria-pressed', 'true');
   } finally { vi.unstubAllGlobals(); }
});

it('puts the two desktop fan hints in About and keeps the band hint at its chart', async () => {
   renderView();
   expect(await screen.findByText(/^Click a chapter to see its writers/)).toBeVisible();
   const hints = [ /^Use the period strip/, /^Click a mark to select it/ ];
   for (const hint of hints) expect(screen.queryByText(hint)).toBeNull();
   const about = screen.getByRole('button', { name: 'About this view' });
   fireEvent.click(about);
   const help = document.getElementById(about.getAttribute('aria-controls')!)!;
   for (const hint of hints) expect(within(help).getByText(hint)).toBeVisible();
   fireEvent.click(about);
   expect(help).not.toBeVisible();
});

it('on a wide touch screen, the band and fan notes use touch wording', async () => {
   vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: coarse)', media: query,
      addEventListener: () => undefined, removeEventListener: () => undefined }));
   try {
      renderView();
      expect(await screen.findByText('Tap a chapter with a gold ring to open its first prophecy; tap again for the next.')).toBeVisible();
      expect(screen.queryByText('Tap a mark to select it.')).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'About this view' }));
      expect(screen.getByText(/^Pinch the chart to zoom/)).toBeVisible();
      expect(screen.getByText('Tap a mark to select it.')).toBeVisible();
      expect(screen.getByText('Pinch to zoom. Drag to move through the chapters.')).toBeVisible();
      expect(screen.queryByText(/Hover over/)).toBeNull();
   } finally { vi.unstubAllGlobals(); }
});

it('band pinch: a pinch out at all chapters stores nothing, so the next pinch in zooms at once', async () => {
   const listeners = watchNativeListeners();
   renderView();
   const band = await screen.findByRole('region', { name: 'When each chapter was written' });
   const host = band.querySelector<HTMLElement>('.pf-band')!;
   await waitForNativeListener(listeners, host, 'touchmove');
   const shown = () => band.querySelectorAll('[data-chapter]').length;
   const all = shown();
   function touch(type: string, xs: number[]) {
      const e = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(e, 'touches', { value: xs.map(clientX => ({ clientX, clientY: 0 })) });
      host.dispatchEvent(e);
      if (type === 'touchmove') expect(e.defaultPrevented).toBe(true);
   }
   // Pinch out hard while every chapter is already shown.
   await act(async () => {
      touch('touchstart', [400, 600]);
      for (const d of [150, 100, 60, 30]) touch('touchmove', [500 - d, 500 + d]);
      touch('touchend', []);
   });
   expect(shown()).toBe(all);
   // A modest pinch in is enough.
   await act(async () => {
      touch('touchstart', [400, 600]);
      touch('touchmove', [370, 630]);
      touch('touchend', []);
   });
   expect(shown()).toBeLessThan(all);
});

it.each([1, 0.5])('narrow: landings within 22 screen px open a list (host scale %s)', async scale => {
   mockNarrow();
   try {
      renderView('?mode=conv&year=-606');
      const chart = await screen.findByRole('img', { name: /Converge on/ });
      const [, , width, height] = chart.getAttribute('viewBox')!.split(' ').map(Number);
      const left = 77, top = 53;
      vi.spyOn(chart.closest('.pf-drawing')!, 'getBoundingClientRect')
         .mockReturnValue({ width: width * scale, height: height * scale, left, top } as DOMRect);
      const glyphs = [...chart.querySelectorAll('[data-landing]')].map(g => {
         const circle = g.querySelector('circle')!;
         return { id: g.getAttribute('data-landing')!, x: Number(circle.getAttribute('cx')), y: Number(circle.getAttribute('cy')) };
      });
      expect(glyphs.length).toBeGreaterThan(1);
      const [ a, b ] = glyphs;
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThanOrEqual(22);
      // Tapping the earlier glyph's centre: both are within 22px, so the list asks.
      const target = chart.querySelector(`[data-landing="${b.id}"]`)!;
      fireEvent.pointerDown(target, { pointerType: 'touch' });
      fireEvent.click(target, { detail: 1, clientX: left + a.x * scale, clientY: top + a.y * scale });
      const count = glyphs.filter(g => Math.hypot(g.x - a.x, g.y - a.y) * scale <= 22).length;
      const list = await screen.findByRole('dialog', { name: `${count} entries here` });
      fireEvent.click(within(list).getAllByRole('button').find(el => el.closest('.tl-selection-list'))!);
      expect(await within(screen.getByRole('dialog')).findByText('Fulfilment', { selector: '.eyebrow' })).toBeVisible();
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Back to the list' }));
      expect(await screen.findByRole('dialog', { name: /entries here/ })).toBeVisible();
   } finally { vi.unstubAllGlobals(); }
});

it('names a selected landing outside the window at the axis edge, outside the layer a drag moves (code re-review m-5)', async () => {
   renderView('?sel=seventy-years&win=-1500..-1000');
   const chart = await screen.findByRole('img', { name: /Seventy years/ });
   const edge = await waitFor(() => { const el = chart.querySelector('.pf-axis-edge'); expect(el).not.toBeNull(); return el!; });
   expect(edge.textContent).toMatch(/607.*539.*→|→/);
   expect(edge.closest('[data-window-track]')).toBeNull();
});

it('changes Fan zone filters in natural units below the natural drawing width', async () => {
   vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(1000);
   const store = await readyStore('all', ['core.json', 'chapters.json', 'prophecies.json']);
   const onFilters = vi.fn();
   const props = { store, params: {}, prophecy: null, mode: 'fan' as const, year: null, years: [], hits: [],
      isolated: null, onHit: vi.fn(), onSelect: vi.fn(), onFilters };
   const { container, rerender } = render(<FanChart {...props} filters={DEFAULT_FILTERS} />);
   expect(container.querySelector('.pf-drawing svg')?.getAttribute('viewBox')).toMatch(/^0 0 1000 /);
   const modern = screen.getByRole('separator', { name: /narrow or close: Modern/i });
   expect(modern).toHaveAttribute('aria-valuenow', '182');
   expect(modern).toHaveAttribute('aria-valuemax', '309');
   fireEvent.keyDown(modern, { key: 'ArrowLeft' });
   expect(onFilters).toHaveBeenLastCalledWith({ ...DEFAULT_FILTERS, modern: 209 });
   fireEvent.keyDown(modern, { key: 'ArrowRight' });
   expect(onFilters).toHaveBeenLastCalledWith({ ...DEFAULT_FILTERS, modern: 191 });
   fireEvent.keyDown(modern, { key: 'Enter' });
   expect(onFilters).toHaveBeenLastCalledWith({ ...DEFAULT_FILTERS, modern: 0 });
   rerender(<FanChart {...props} filters={{ ...DEFAULT_FILTERS, modern: 0 }} />);
   fireEvent.keyDown(screen.getByRole('separator', { name: /Modern.*closed/i }), { key: 'Enter' });
   expect(onFilters).toHaveBeenLastCalledWith(DEFAULT_FILTERS);
});

it('convergence origin and landing select the Fan without opening a card', async () => {
   for (const mark of ['[data-origin]', '[data-landing]']) {
      renderView('?mode=conv&year=1914');
      const chart = await screen.findByRole('img', { name: /Converge on/ });
      fireEvent.click(chart.querySelector(mark)!);
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(location.search).not.toContain('mode=conv');
      cleanup();
   }
});

it('the narrow canon band still selects in place, showing a card for mouse but not touch', async () => {
   mockNarrow();
   try {
      renderView();
      const band = await screen.findByRole('region', { name: 'When each chapter was written' });
      const daniel = band.querySelector('[data-chapter="daniel-2"]')!;
      fireEvent.pointerDown(daniel, { pointerType: 'touch' });
      fireEvent.click(daniel);
      expect(location.search).toContain('sel=statue-dream');
      expect(screen.queryByRole('dialog')).toBeNull();
      const jeremiah = band.querySelector('[data-chapter="jeremiah-25"]')!;
      fireEvent.pointerDown(jeremiah, { pointerType: 'mouse' });
      fireEvent.click(jeremiah);
      expect(location.search).toContain('sel=seventy-years');
      expect(within(screen.getByRole('dialog', { name: 'Jeremiah 25' })).getByRole('link', { name: 'Details above ↑' })).toBeVisible();
   } finally { cleanup(); vi.unstubAllGlobals(); }
});
