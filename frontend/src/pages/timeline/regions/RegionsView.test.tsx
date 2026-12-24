import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { formatYear } from '../../../timeline/format/dates';
import { clearTimelineCache } from '../../../timeline/data/loader';
import { core, span, verified } from '../../../timeline/__fixtures__/all/core';
import { events } from '../../../timeline/__fixtures__/all/events';
import { core as checkedCore } from '../../../timeline/__fixtures__/checked/core';
import { minorPeople, people } from '../../../timeline/__fixtures__/all/people';
import { controlTimelineIdle, mockTimelineFetch, waitForNativeListener, watchNativeListeners } from '../../../timeline/__fixtures__/testing';
import { RegionsView } from './RegionsView';
import { filterCount } from './RegionsControls';
import { LANE_TYPES } from './regionsLayout';

// The fixture lanes are short: a test can shrink the phone height budget to see it cut lanes.
const budget = vi.hoisted(() => ({ value: undefined as number | undefined }));
const regionShellRender = vi.hoisted(() => vi.fn());
/** The people whose bars are drawn, one entry per bar and render (a lane asks how each bar starts). */
const drawnBars = vi.hoisted(() => [] as string[]);
vi.mock('./RegionsControls', async importOriginal => {
   const controls = await importOriginal<typeof import('./RegionsControls')>();
   return { ...controls, filterCount: (...args: Parameters<typeof controls.filterCount>) => {
      regionShellRender();
      return controls.filterCount(...args);
   } };
});
vi.mock('./regionsLayout', async importOriginal => {
   const layout = await importOriginal<typeof import('./regionsLayout')>();
   return { ...layout, budgetCollapsed: (...args: Parameters<typeof layout.budgetCollapsed>) => {
      const [ contents, scale, locale, geometry ] = args;
      return layout.budgetCollapsed(contents, scale, locale, { ...geometry, budget: budget.value ?? geometry.budget });
   }, fadesStart: (period: Parameters<typeof layout.fadesStart>[0]) => {
      drawnBars.push(period.person.id);
      return layout.fadesStart(period);
   } };
});

let idle: ReturnType<typeof controlTimelineIdle>;
beforeEach(() => {
   clearTimelineCache();
   regionShellRender.mockClear();
   idle = controlTimelineIdle();
});
afterEach(() => {
   cleanup();
   vi.useRealTimers();
   vi.restoreAllMocks();
   vi.unstubAllGlobals();
   budget.value = undefined;
});

function renderView(query = '', fail?: string[], override?: Record<string, unknown>) {
   const { requests } = mockTimelineFetch({ fail, override });
   window.history.replaceState(null, '', '/timeline/regions' + query);
   render(<RegionsView datasetId="nwt" params={{}} />);
   return requests;
}

it('closes the years after the Bible on the chart itself, back to the period before them (owner 2026-12-24)', async () => {
   renderView('?win=-700..-500');
   const close = () => screen.queryByRole('button', { name: 'Close the 1,770 years' });
   const segment = await screen.findByRole('button', { name: /^1500–1700/ });
   expect(close()).toBeNull();
   await waitFor(() => { fireEvent.click(segment); expect(close()).not.toBeNull(); });
   fireEvent.click(close()!);
   expect(new URLSearchParams(window.location.search).get('win')).toBe('-700..-500');
   await waitFor(() => expect(close()).toBeNull());
});

it('moves the year with the ten-year buttons and writes it to the URL', async () => {
   renderView('?year=-600');
   fireEvent.click(await screen.findByRole('button', { name: 'Back 10 years' }));
   expect(window.location.search).toContain('year=-610');
   fireEvent.click(screen.getByRole('button', { name: 'Forward 10 years' }));
   expect(window.location.search).toContain('year=-600');
});

it('puts the year in the middle of a period that came without one, and leaves it there when the period changes', async () => {
   renderView('?win=-700..-500');
   expect(await screen.findByRole('button', { name: 'Back 10 years' })).toBeVisible();
   expect(document.querySelector('.regions-axis .tl-year-flag')).toHaveTextContent(formatYear(-600, 'en'));
   expect(window.location.search).toBe('?win=-700..-500');
   fireEvent.click(screen.getAllByRole('button', { name: 'Zoom out' })[0]);
   expect(window.location.search).toContain('year=-600');
});

it('collapses and expands a lane', async () => {
   renderView();
   fireEvent.click(await screen.findByRole('button', { name: 'Collapse Judah' }));
   expect(screen.getByRole('button', { name: 'Expand Judah' })).toHaveAttribute('aria-expanded', 'false');
   fireEvent.click(screen.getByRole('button', { name: 'Expand all' }));
   expect(screen.getByRole('button', { name: 'Collapse Judah' })).toHaveAttribute('aria-expanded', 'true');
});

it('"Collapse all" collapses the top-level lanes only: opening one shows its child lanes open (R2-19)', async () => {
   const daniel = people.people.find(p => p.id === 'daniel')!;
   // A period in Benjamin, so the child lane is drawn.
   renderView('?win=-700..-500', undefined, { 'all/people.json': { people: [ ...people.people.filter(p => p !== daniel),
      { ...daniel, periods: [ ...daniel.periods, { ...daniel.periods[0], regions: [ 'benjamin' ] } ] } ] } });
   await screen.findByRole('button', { name: 'Collapse Judah' });
   fireEvent.click(screen.getByRole('button', { name: 'Collapse all' }));
   fireEvent.click(screen.getByRole('button', { name: 'Expand Judah' }));
   expect(screen.getByRole('button', { name: 'Collapse Benjamin' })).toHaveAttribute('aria-expanded', 'true');
});

it('shows a region\'s short name in the gutter, the chips and the contemporaries, the full name in titles and labels (R2-10)', async () => {
   const regions = core.regions.map(r => r.id === 'judah' ? { ...r, short: { en: 'Jud', it: 'Gd' } } : r);
   renderView('?year=-600&win=-700..-500', undefined, { 'all/core.json': { ...core, regions } });
   const container = document.body;
   expect(await screen.findByRole('img', { name: /^Judah ·/ })).toBeInTheDocument();
   const gutter = [ ...container.querySelectorAll('text.regions-lane-name') ].find(node => node.querySelector('title')?.textContent === 'Judah')!;
   expect(gutter.lastChild!.textContent).toBe('Jud');
   const chip = screen.getByRole('button', { name: 'Jud, Judah' });
   expect(chip).toHaveTextContent(/^Jud$/);
   expect(chip).toHaveAttribute('title', 'Judah');
   const heading = [ ...container.querySelectorAll('strong') ].find(node => node.textContent === 'Jud')!;
   expect(heading).toHaveAttribute('title', 'Judah');
   expect(screen.getByRole('button', { name: 'Collapse Judah' })).toBeInTheDocument();
});

it('a new window that leaves the year out moves it to the middle, not onto the edge (R2-20)', async () => {
   renderView('?year=-1000');
   const exile = await screen.findByRole('button', { name: /^Exile/ });
   fireEvent.click(exile);
   const params = new URLSearchParams(window.location.search);
   const [ lo, hi ] = params.get('win')!.split('..').map(Number);
   expect(Number(params.get('year'))).toBe(Math.round((lo + hi) / 2));
});

it('zooms “+” around the year flag, which stays in the window and keeps its year (final audit I-1)', async () => {
   renderView();
   const zoomIn = await screen.findByRole('button', { name: 'Zoom in' });
   for (let tap = 0; tap < 3; tap++) {
      await act(async () => { fireEvent.click(zoomIn); });
      const params = new URLSearchParams(window.location.search);
      const [ lo, hi ] = params.get('win')!.split('..').map(Number);
      expect(lo).toBeLessThan(-1000);
      expect(hi).toBeGreaterThan(-1000);
      expect(params.get('year') ?? '-1000').toBe('-1000');
   }
});

it('selects a person from the list and shows their passages and writings link', async () => {
   const requests = renderView();
   fireEvent.click(within(await screen.findByRole('list', { name: /All people/ })).getByRole('button', { name: /^Jeremiah/ }));
   expect(window.location.search).toContain('sel=jeremiah');
   expect(await screen.findByText('Jeremiah 25:1-14')).toBeVisible();
   const passages = screen.getByRole('region', { name: 'Passages about Jeremiah' });
   expect(within(passages).getAllByRole('heading')).toHaveLength(1);
   expect(within(passages).getByRole('heading')).toHaveTextContent(/Passages.*2$/);
   expect(screen.getByRole('link', { name: 'See their writings' })).toHaveAttribute('href', '/timeline?sel=jeremiah');
   expect(requests.some(p => p.startsWith('all/passages/'))).toBe(true);
});

it('hides empty lanes and offers a table for the visible periods', async () => {
   renderView('?win=-700..-500');
   expect(await screen.findByText(/Hidden because empty in this period: Asia Minor/)).toBeVisible();
   fireEvent.click(screen.getByRole('button', { name: 'Show as a table' }));
   expect(within(screen.getByRole('table')).getByRole('row', { name: /Jeremiah prophesied Judah/ })).toBeVisible();
});

it('loads only the first files before selection or zoom', async () => {
   const requests = renderView();
   await screen.findByRole('img', { name: /^Judah/ });
   expect([...requests].sort()).toEqual([ 'manifest.json', ...[ 'core', 'people', 'events', 'chapters' ].map(f => 'all/' + f + '.json') ].sort());
});

it('retries a failed minor file and restores the lane without reloading the page', async () => {
   const fail = [ 'all/events-minor.json' ];
   const requests = renderView('?win=-700..-500', fail);
   expect(await screen.findByRole('alert')).toHaveTextContent('events-minor.json');
   fail.pop();
   fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
   await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
   expect(await screen.findByText('Jehoiachin released')).toBeInTheDocument();
   expect(requests.filter(f => f === 'all/events-minor.json')).toHaveLength(2);
});

it('keeps only lanes inside the observation margin mounted', async () => {
   const observers = new Map<Element, IntersectionObserverCallback>();
   class Observer {
      constructor(readonly callback: IntersectionObserverCallback, readonly options: IntersectionObserverInit) {}
      observe(el: Element) { if (this.options.rootMargin === '600px 0px') observers.set(el, this.callback); }
      disconnect() {}
   }
   vi.stubGlobal('IntersectionObserver', Observer);
   try {
      renderView();
      await waitFor(() => expect(observers.size).toBeGreaterThan(0));
      const [el, callback] = [...observers][0];
      const intersect = (isIntersecting: boolean) => act(() => callback(
         [ { target: el, isIntersecting } as IntersectionObserverEntry ], {} as IntersectionObserver));
      expect(within(el as HTMLElement).queryByRole('img')).toBeNull();
      intersect(true);
      expect(within(el as HTMLElement).getByRole('img')).toBeInTheDocument();
      intersect(false);
      expect(within(el as HTMLElement).queryByRole('img')).toBeNull();
   } finally { cleanup(); vi.unstubAllGlobals(); }
});

it.each([ 'core.json', 'research/index.json' ])('recovers the Regions chart after retrying %s', async file => {
   const path = 'all/' + file, fail = [path];
   const requests = renderView('', fail);
   if (file === 'research/index.json') {
      await screen.findByRole('img', { name: /^Judah/ });
      await waitFor(() => expect(idle.scheduled).toBe(true));
      await act(async () => { idle.flush(); });
   }
   expect(await screen.findByRole('alert')).toHaveTextContent(path);
   fail.pop();
   fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
   await screen.findByRole('img', { name: /^Judah/ });
   await waitFor(() => expect(requests.filter(p => p === path)).toHaveLength(2));
   expect(screen.queryByRole('alert')).toBeNull();
});

it('keeps one lane type and one top-level region enabled', async () => {
   renderView();
   const filters = await screen.findByRole('group', { name: 'Lanes' });
   for (const name of [ 'World history', 'Writing', 'Events', 'People' ]) {
      fireEvent.click(within(filters).getByRole('button', { name }));
   }
   expect(within(filters).getByRole('button', { name: 'People' })).toHaveAttribute('aria-pressed', 'true');
   const regions = screen.getByRole('group', { name: 'Regions' });
   for (const name of [ 'Babylonia', 'Asia Minor', 'Judah' ]) {
      fireEvent.click(within(regions).getByRole('button', { name }));
   }
   expect(within(regions).getByRole('button', { name: 'Judah' })).toHaveAttribute('aria-pressed', 'true');
});

it('selects a chapter’s writer on click without opening a card', async () => {
   renderView('?win=-642..-606');
   const lane = await screen.findByRole('img', { name: /^Judah/ });
   const dot = within(lane).getByText('25', { selector: 'text' });
   fireEvent.pointerEnter(dot);
   expect(screen.queryByRole('dialog')).toBeNull();
   expect(screen.queryByRole('tooltip')).toBeNull();
   fireEvent.pointerEnter(dot);
   fireEvent.click(dot);
   expect(screen.queryByRole('tooltip')).toBeNull();
   expect(window.location.search).toContain('sel=jeremiah');
   expect(await screen.findByRole('heading', { name: 'Jeremiah' })).toBeVisible();
});

it('resolves former and minor selections, and clears stale details on set changes', async () => {
   renderView('?sel=jeremias');
   expect(await screen.findByRole('heading', { name: 'Jeremiah' })).toBeVisible();
   act(() => {
      window.history.replaceState(null, '', '/timeline/regions?sel=obed');
      window.dispatchEvent(new PopStateEvent('popstate'));
   });
   expect(await screen.findByRole('heading', { name: 'Obed' })).toBeVisible();
   fireEvent.click(screen.getByRole('button', { name: /Verified only/ }));
   expect(await screen.findByText('Not shown in this view.')).toBeVisible();
   expect(screen.queryByRole('heading', { name: 'Obed' })).toBeNull();
});

it('keeps the extended year window adjustable on the period strip in the checked set', async () => {
   renderView('?set=checked');
   fireEvent.click(await screen.findByRole('button', { name: 'After 100 C.E. →' }));
   const end = await screen.findByRole('slider', { name: 'End of the window', value: { now: 2050 } });
   expect(end).toHaveAttribute('aria-valuenow', '2050');
   expect(end).toHaveAttribute('aria-valuemax', '2050');
   fireEvent.keyDown(end, { key: 'ArrowLeft' });
   expect(new URLSearchParams(location.search).get('win')).toBe('80..1951');
});

it('opens a link covering the entire extended axis and retains its modern year', async () => {
   renderView('?year=1914&win=-4025..2050');
   expect(await screen.findByRole('heading', { name: /Contemporaries in 1914 C.E./ })).toBeVisible();
   expect(screen.getByRole('slider', { name: 'End of the window' })).toHaveAttribute('aria-valuenow', '2050');
});

it('allows a plain wheel and zooms at the pointer on Ctrl or Command wheel', async () => {
   const listeners = watchNativeListeners();
   renderView();
   const lane = await screen.findByRole('img', { name: /^Judah/ });
   // Desktop listens on the well. Zoom can replace the lane SVGs, but not this host.
   const well = lane.closest('.regions-well')!.firstElementChild!;
   await waitForNativeListener(listeners, well, 'wheel');
   const wheel = async (opts: WheelEventInit) => {
      const event = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: -120, ...opts });
      await act(async () => { well.dispatchEvent(event); });
      return event;
   };
   expect((await wheel({})).defaultPrevented).toBe(false);
   expect(location.search).toBe('');
   expect((await wheel({ ctrlKey: true })).defaultPrevented).toBe(true);
   const getSpan = () => {
      const [lo, hi] = new URLSearchParams(location.search).get('win')!.split('..').map(Number);
      return hi - lo;
   };
   expect(getSpan()).toBe(2750);
   expect((await wheel({ metaKey: true })).defaultPrevented).toBe(true);
   expect(getSpan()).toBeCloseTo(2750 / 1.5, 0);
});

it('names the succession row for the kingdom a person reigned over, including in child lanes', async () => {
   const king = people.people.find(p => p.id === 'nebuchadnezzar')!;
   const period = { ...king.periods[0], regions: [ 'benjamin' ], of: 'kingdom-of-judah' };
   renderView('', undefined, { 'all/people.json': { people: [ { ...king, scope: 'bible', periods: [period] } ] } });
   expect(await screen.findByText('Kings of Judah')).toBeInTheDocument();
});

it('writes a king’s short name in his kingdom’s row, the full name in the title (design M-11)', async () => {
   const king = people.people.find(p => p.id === 'nebuchadnezzar')!;
   const period = { ...king.periods[0], regions: [ 'judah' ], of: 'kingdom-of-judah' };
   renderView('', undefined, { 'all/people.json': { people: [ { ...king, short: { en: 'Nebby', it: 'Nebby' }, scope: 'bible', periods: [period] } ] } });
   const lane = await screen.findByRole('img', { name: /^Judah ·/ });
   const mark = lane.querySelector('g.regions-king')!;
   expect(mark.querySelector('text')).toHaveTextContent(/^Nebby$/);
   expect(mark.querySelector('title')).toHaveTextContent(/^Nebuchadnezzar/);
});

it('names the united kingdom’s kings row with its own fixed label (design M-8)', async () => {
   const king = people.people.find(p => p.id === 'nebuchadnezzar')!;
   const period = { ...king.periods[0], regions: [ 'judah' ], of: 'united-kingdom-of-israel' };
   const united = { ...core.groups[0], id: 'united-kingdom-of-israel', name: { en: 'United kingdom of Israel', it: 'Regno unito d’Israele' } };
   renderView('', undefined, { 'all/people.json': { people: [ { ...king, scope: 'bible', periods: [period] } ] },
      'all/core.json': { ...core, groups: [ ...core.groups, united ] } });
   expect(await screen.findByText('Kings of United Israel')).toBeInTheDocument();
});

it('labels a secular reign and its alternative in the king tooltip, period list and table', async () => {
   const king = people.people.find(p => p.id === 'nebuchadnezzar')!;
   const when = { ...span(-624, -581), chronology: 'secular', alt: [span(-625, -582)] };
   const reign = { ...king.periods[0], of: 'kingdom-of-judah', regions: ['judah'], when };
   renderView('?sel=nebuchadnezzar', undefined, {
      'all/people.json': { people: [{ ...king, periods: [reign] }] },
   });
   const lane = await screen.findByRole('img', { name: /^Judah/ });
   const title = within(lane).getByText(/^Nebuchadnezzar ·/, { selector: 'title' });
   const period = within(screen.getByRole('article')).getByText('reigned', { selector: 'li span' }).closest('li')!;
   fireEvent.click(screen.getByRole('button', { name: 'Show as a table' }));
   const tableRow = within(screen.getByRole('table')).getByRole('row', { name: /Nebuchadnezzar/ });
   for (const element of [title, period, tableRow]) {
      expect(element).toHaveTextContent(/625.*582 B.C.E./);
      expect(element).toHaveTextContent('secular chronology');
      expect(element).toHaveTextContent(/626–583 B.C.E. · JW chronology/);
   }
});

it('opens a direct checked link when the only person is in the minor index', async () => {
   const person = { ...minorPeople.people[0], ...verified };
   const requests = renderView('?set=checked&sel=' + person.id, undefined, {
      'checked/core.json': { ...checkedCore, minor: { people: [person.id], events: [] } },
      'checked/people.json': { people: [] },
      'checked/chapters.json': { chapters: [] },
      'checked/people-minor.json': { people: [person] },
   });
   expect(await screen.findByRole('heading', { name: person.name.en })).toBeVisible();
   expect(requests).toContain('checked/people-minor.json');
});

it('keeps the modern year when resizing the grip to the full axis until All is pressed', async () => {
   renderView('?win=-4000..2050&year=1914');
   const start = await screen.findByRole('slider', { name: 'Start of the window' });
   fireEvent.keyDown(start, { key: 'ArrowLeft' });
   expect(new URLSearchParams(location.search).get('win')).toBe('-4025..2050');
   expect(screen.getByRole('heading', { name: 'Contemporaries in 1914 C.E.' })).toBeVisible();
   const strip = start.closest('[role="group"]') as HTMLElement;
   fireEvent.click(within(strip).getByRole('button', { name: 'All' }));
   expect(new URLSearchParams(location.search).has('win')).toBe(false);
   // 1914 is outside the biblical overview (4026 B.C.E.–100 C.E.): the year moves to its middle (R2-20).
   expect(await screen.findByRole('heading', { name: 'Contemporaries in 1963 B.C.E.' })).toBeVisible();
});

it('lists every person whatever the window, loading the minor people when idle (R2-12)', async () => {
   const requests = renderView();
   expect(await screen.findByRole('heading', { name: 'All people (6)' })).toBeVisible();
   await waitFor(() => expect(idle.scheduled).toBe(true));
   await act(async () => { idle.flush(); });
   expect(await screen.findByRole('heading', { name: 'All people (10)' })).toBeVisible();
   expect(requests.some(url => url.includes('people-minor.json'))).toBe(true);
   const list = screen.getByRole('list', { name: /All people/ });
   expect(within(list).getByRole('button', { name: /^Boaz/ })).toBeInTheDocument();
   // The contemporaries keep to the main people in a wide window; the chip adds the minor ones.
   const chip = screen.getByRole('button', { name: 'Minor people too' });
   expect(chip).toHaveAttribute('aria-pressed', 'false');
   fireEvent.click(chip);
   expect(chip).toHaveAttribute('aria-pressed', 'true');
});

it('a failed idle load of the minor people shows the inline error above a working chart, with retry', async () => {
   renderView('', [ 'all/people-minor.json' ]);
   expect(await screen.findByRole('img', { name: /^Judah ·/ })).toBeInTheDocument();
   await waitFor(() => expect(idle.scheduled).toBe(true));
   await act(async () => { idle.flush(); });
   expect(await screen.findByRole('button', { name: /retry|try again/i })).toBeVisible();
   // The chart and its controls are still there.
   expect(screen.getByRole('img', { name: /^Judah ·/ })).toBeInTheDocument();
   expect(screen.getByRole('heading', { name: /^All people/ })).toBeVisible();
});

it('writes the contemporaries header on one row, the year apart, the heading named by the whole sentence (R2-21)', async () => {
   renderView('?year=-600&win=-700..-500');
   const heading = await screen.findByRole('heading', { name: 'Contemporaries in 601 B.C.E.' });
   expect(heading).toHaveTextContent('Contemporaries in Year follows the pointer');
   expect(heading.parentElement!.querySelector('.regions-year')).toHaveTextContent('601 B.C.E.');
   // A window of 300 years or less shows the minor people too, by default.
   expect(screen.getByRole('button', { name: 'Minor people too' })).toHaveAttribute('aria-pressed', 'true');
});

it('gives each person row two roles at most, "World history" for a world figure, and regions in period order (R2-22)', async () => {
   renderView();
   const list = await screen.findByRole('list', { name: /All people/ });
   expect(within(list).getByRole('button', { name: /^Nebuchadnezzar/ })).toHaveTextContent('Nebuchadnezzar World history');
   expect(within(list).getByRole('button', { name: /^Paul/ })).toHaveTextContent(/· Judah$/);
});

it('desktop: a click on an event selects it and opens its passages in the first panel, with Close (R2-24)', async () => {
   renderView('?win=-700..-500');
   const marker = await screen.findByRole('button', { name: /^Fall of Babylon/ });
   fireEvent.click(marker);
   expect(window.location.search).toContain('sel=fall-of-babylon');
   expect(await screen.findByRole('heading', { name: /Fall of Babylon/, level: 2 })).toBeVisible();
   fireEvent.click(within(document.getElementById('regions-selection-details')!).getByRole('button', { name: 'Close' }));
   expect(window.location.search).not.toContain('sel=');
});

it('shows unknown and approximate life dates alongside the activity sparkline', async () => {
   renderView();
   const list = await screen.findByRole('list', { name: /All people/ });
   const daniel = within(list).getByRole('button', { name: /^Daniel/ });
   expect(daniel).toHaveTextContent('?');
   expect(daniel).not.toHaveTextContent(/618|537/);
   expect(daniel.querySelector('svg rect')).toBeInTheDocument();
   expect(within(list).getByRole('button', { name: /^Jeremiah/ })).toHaveTextContent('?–c. 581 B.C.E.');
});

it('shows the pending mark and removed-link count in All people and keyboard-accessible event details', async () => {
   const daniel = people.people.find(p => p.id === 'daniel')!;
   const event = events.events.find(e => e.id === 'fall-of-babylon')!;
   renderView('?win=-560..-535', undefined, {
      'all/people.json': { people: [{ ...daniel, unverifiedLinks: 2 }] },
      'all/events.json': { events: [{ ...event, title: { en: 'Fall of Babylon ' + 'with a very long event title '.repeat(24) }, unverifiedLinks: 1 }] },
   });
   const list = await screen.findByRole('list', { name: /All people/ });
   const row = within(list).getByRole('button', { name: /^Daniel/ }).closest('[role=listitem]');
   expect(row).toHaveTextContent('to be verified');
   expect(row).toHaveTextContent('2 links not yet verified');
   const marker = screen.getByRole('button', { name: /^Fall of Babylon/ });
   act(() => marker.focus());
   fireEvent.pointerEnter(marker);
   expect(screen.queryByRole('dialog')).toBeNull();
   fireEvent.click(marker);
   const detail = screen.getByRole('dialog', { name: /^Fall of Babylon/ });
   expect(detail).not.toHaveTextContent('539 B.C.E.');
   expect(detail).toHaveTextContent('to be verified');
   expect(detail).toHaveTextContent('1 link not yet verified');
   fireEvent.keyDown(marker, { key: 'Escape' });
   expect(detail).not.toBeInTheDocument();
   expect(window.location.search).toContain('sel=fall-of-babylon');
});

// ---------- Phones (design 5.9) ----------

function mockMedia(queries: string[]): void {
   vi.stubGlobal('matchMedia', (query: string) => ({
      matches: queries.includes(query), media: query, addEventListener: () => undefined, removeEventListener: () => undefined,
   }));
}
const NARROW = '(width < 900px)';

it('a bar whose name did not fit opens the card on click, without a native title (design M-6)', async () => {
   // Six short reigns in a row: their names cannot all fit under the bars.
   const king = people.people.find(p => p.id === 'nebuchadnezzar')!;
   const kings = [ 0, 1, 2, 3, 4, 5 ].map(i => ({ ...king, id: `king-${i}`, name: { en: `King Number ${i}`, it: `Re numero ${i}` }, scope: 'bible',
      periods: [ { ...king.periods[0], regions: [ 'judah' ], of: 'kingdom-of-judah', when: span(-700 + i * 4, -697 + i * 4) } ] }));
   renderView('', undefined, { 'all/people.json': { people: kings } });
   await screen.findByRole('img', { name: /^Judah ·/ });
   const bars = [ ...document.querySelectorAll('g.regions-period, g.regions-king') ];
   const bare = bars.find(bar => ![...bar.children].some(child => child.matches('text, title')))!;
   expect(bare).toBeTruthy();
   expect(bare.querySelector(':scope > title')).toBeNull();
   fireEvent.pointerEnter(bare, { pointerType: 'mouse' });
   expect(screen.queryByRole('dialog')).toBeNull();
   fireEvent.click(bare);
   expect(window.location.search).toContain('sel=king-');
   const card = screen.getByRole('dialog');
   expect(card.querySelector('strong')!.textContent).not.toBe('');
   expect(card).toHaveTextContent(/B\.C\.E\.|C\.E\./);
   fireEvent.click(within(card).getByRole('button', { name: 'Close' }));
   expect(card).not.toBeInTheDocument();
   expect(window.location.search).toContain('sel=king-');
   fireEvent.click(bare);
   expect(screen.queryByRole('dialog')).toBeNull();
});

it('on touch the contemporaries header says how to set the year, not that it follows the pointer (design M-5)', async () => {
   mockMedia([ '(max-width: 760px), (pointer: coarse)' ]);
   try {
      renderView('?year=-600&win=-700..-500');
      const heading = await screen.findByRole('heading', { name: 'Contemporaries in 601 B.C.E.' });
      expect(heading).toHaveTextContent('Contemporaries in Tap the chart to set the year');
   } finally { cleanup(); vi.unstubAllGlobals(); }
});

it('counts the filters that differ from their defaults', () => {
   const roots = checkedCore.regions.filter(r => !r.parent);
   const lanes = new Set(LANE_TYPES);
   expect(filterCount({ lanes, regions: null, roots, set: 'all' })).toBe(0);
   expect(filterCount({ lanes, regions: new Set(roots.map(r => r.id)), roots, set: 'all' })).toBe(0);
   expect(filterCount({ lanes, regions: null, roots, set: 'checked' })).toBe(1);
   lanes.delete('world');
   lanes.delete('events');
   expect(filterCount({ lanes, regions: null, roots, set: 'all' })).toBe(2);
   expect(filterCount({ lanes, regions: new Set([ roots[0].id ]), roots, set: 'checked' })).toBe(2 + roots.length - 1 + 1);
});

it('narrow: the controls move to the filters sheet and the zoom bar sits under the chart', async () => {
   mockMedia([ NARROW ]);
   try {
      renderView('?win=-700..-500');
      await screen.findByRole('img', { name: /^Judah/ });
      expect(screen.queryByRole('group', { name: 'Lanes' })).toBeNull();
      const zoomIn = screen.getByRole('button', { name: 'Zoom in' });
      const chart = screen.getByRole('region', { name: /^Regions and people: scroll sideways/ });
      expect(chart.compareDocumentPosition(zoomIn) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
      const lanes = await screen.findByRole('group', { name: 'Lanes' });
      fireEvent.click(within(lanes).getByRole('button', { name: 'World history' }));
      expect(screen.getByRole('button', { name: 'Filters, 1 active', hidden: true })).toBeInTheDocument();
   } finally { cleanup(); vi.unstubAllGlobals(); }
});

it('narrow: lanes with people but no event or chapter in the window start collapsed, until a lane is toggled by hand', async () => {
   mockMedia([ NARROW ]);
   try {
      renderView('?win=-625..-610');
      expect(await screen.findByRole('button', { name: 'Expand Babylonia' })).toHaveAttribute('aria-expanded', 'false');
      expect(screen.getByRole('button', { name: 'Collapse Judah' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Expand Babylonia' }));
      fireEvent.click(screen.getByRole('button', { name: 'Collapse Judah' }));
      expect(screen.getByRole('button', { name: 'Collapse Babylonia' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Expand Judah' })).toBeInTheDocument();
      // A new window derives them again.
      fireEvent.click(screen.getByRole('button', { name: 'Move back' }));
      expect(new URLSearchParams(location.search).get('win')).not.toBe('-625..-610');
      expect(screen.getByRole('button', { name: 'Expand Babylonia' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Collapse Judah' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Show all regions' }));
      expect(screen.getByRole('button', { name: 'Collapse Babylonia' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Show all regions' })).toBeNull();
   } finally { cleanup(); vi.unstubAllGlobals(); }
});

it('narrow: opens the busiest lane first within the height budget; a hand toggle wins until the window changes', async () => {
   mockMedia([ NARROW ]);
   budget.value = 1;
   try {
      renderView('?win=-700..-500');
      // Judah has the most events and chapters: it opens even past the budget, Babylonia does not fit.
      expect(await screen.findByRole('button', { name: 'Collapse Judah' })).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getByRole('button', { name: 'Expand Babylonia' })).toHaveAttribute('aria-expanded', 'false');
      fireEvent.click(screen.getByRole('button', { name: 'Expand Babylonia' }));
      expect(screen.getByRole('button', { name: 'Collapse Babylonia' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Move forward' }));
      expect(screen.getByRole('button', { name: 'Expand Babylonia' })).toBeInTheDocument();
      budget.value = undefined;
      fireEvent.click(screen.getByRole('button', { name: 'Move back' }));
      expect(screen.getByRole('button', { name: 'Collapse Judah' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Collapse Babylonia' })).toBeInTheDocument();
   } finally { budget.value = undefined; cleanup(); vi.unstubAllGlobals(); }
});

it('narrow: says so when every lane is collapsed because nothing is in the window', async () => {
   mockMedia([ NARROW ]);
   try {
      renderView('?win=-1000..-700');
      expect(await screen.findByText('No region has entries in this period.')).toBeVisible();
      fireEvent.click(screen.getByRole('button', { name: 'Show all regions' }));
      expect(screen.getByRole('button', { name: 'Collapse Judah' })).toBeInTheDocument();
      expect(screen.queryByText('No region has entries in this period.')).toBeNull();
   } finally { cleanup(); vi.unstubAllGlobals(); }
});

it('desktop keeps every lane open and the zoom bar in the controls', async () => {
   renderView('?win=-625..-610');
   expect(await screen.findByRole('button', { name: 'Collapse Babylonia' })).toBeInTheDocument();
   expect(screen.queryByRole('button', { name: 'Show all regions' })).toBeNull();
   expect(screen.getByRole('button', { name: 'Zoom in' }).closest('.regions-controls')).not.toBeNull();
});

it('lays the chart out at the host width, which is the natural 1110 in scroll mode', async () => {
   const width = Object.getOwnPropertyDescriptor(Element.prototype, 'clientWidth')!;
   Object.defineProperty(Element.prototype, 'clientWidth', { configurable: true,
      get(this: Element) { return this.classList.contains('tl-chart-host') ? 1110 : 313; } });
   try {
      renderView('?win=-700..-500');
      const lane = await screen.findByRole('img', { name: /^Babylonia/ });
      const height = Number(lane.getAttribute('viewBox')!.split(' ')[3]);
      const hit = screen.getByRole('button', { name: 'Fall of Babylon' });
      expect(parseFloat(hit.style.height)).toBeCloseTo(13 / height * 100, 3);
   } finally { Object.defineProperty(Element.prototype, 'clientWidth', width); }
});

it('narrow: a tap on an event opens it in the selection sheet instead of a hover card', async () => {
   mockMedia([ NARROW, '(pointer: coarse)' ]);
   try {
      renderView('?win=-700..-500');
      const marker = await screen.findByRole('button', { name: 'Fall of Babylon' });
      fireEvent.pointerDown(marker, { pointerType: 'touch' });
      act(() => marker.focus());
      fireEvent.click(marker);
      expect(document.querySelector('.tl-pop')).toBeNull();
      const sheet = await screen.findByRole('dialog', { name: 'Event' });
      expect(await within(sheet).findByRole('heading', { name: /Fall of Babylon/ })).toBeVisible();
   } finally { cleanup(); vi.unstubAllGlobals(); }
});

it('narrow: a tap on a chapter dot opens the chapter in the sheet, with a row that selects its writer (R-3)', async () => {
   mockMedia([ NARROW, '(pointer: coarse)' ]);
   try {
      renderView('?win=-642..-606');
      const lane = await screen.findByRole('img', { name: /^Judah/ });
      fireEvent(within(lane).getByText('25', { selector: 'text' }), new PointerEvent('click', { bubbles: true, pointerType: 'touch' }));
      expect(window.location.search).not.toContain('sel=');
      const sheet = await screen.findByRole('dialog', { name: 'Chapter' });
      expect(await within(sheet).findByRole('heading', { name: 'Jeremiah 25' })).toBeVisible();
      fireEvent.click(within(sheet).getByRole('button', { name: 'Writer: Jeremiah' }));
      expect(window.location.search).toContain('sel=jeremiah');
      expect(await screen.findByRole('dialog', { name: 'Person' })).toBeVisible();
   } finally { cleanup(); vi.unstubAllGlobals(); }
});

it('keeps the selected person’s exact years and the flag caption on separate rows', async () => {
   renderView('?win=-660..-560&sel=jeremiah&year=-585');
   const strip = await waitFor(() => {
      const el = document.querySelector('.regions-axis');
      expect(el?.querySelector('text.regions-axis-selected')).toBeTruthy();
      return el!;
   });
   // Death 581 B.C.E., and the exact start of his work as a prophet, 647.
   expect([ ...strip.querySelectorAll('text.regions-axis-selected') ].map(node => node.textContent)).toEqual([ '581', '647' ]);
   const hint = strip.querySelector('.tl-year-flag .tl-chart-label')!;
   expect(hint).toHaveTextContent('follows the mouse');
   for (const label of strip.querySelectorAll('text.regions-axis-selected')) {
      expect(Number(label.getAttribute('y')) - Number(hint.getAttribute('y'))).toBeGreaterThanOrEqual(14);
   }
});

it('draws again only the lanes that hold the selected person', async () => {
   renderView('?win=-700..-500');
   const lane = await screen.findByRole('img', { name: /^Judah ·/ });
   await waitFor(() => expect(drawnBars).toContain('nebuchadnezzar'));
   drawnBars.length = 0;
   fireEvent.click(within(lane).getAllByText(/^Jeremiah ·/, { selector: 'title' })[0].parentElement!);
   await waitFor(() => expect(lane.querySelector('g[data-selected]')).toBeTruthy());
   // His exact years redraw the lines behind every lane, not the marks.
   expect(document.querySelectorAll('.regions-chart line[stroke="var(--select)"]').length).toBeGreaterThan(1);
   expect(new Set(drawnBars)).toContain('jeremiah');
   expect(new Set(drawnBars)).not.toContain('nebuchadnezzar');
});

it('narrow: a mouse click on a person bar selects them and opens the sheet', async () => {
   mockMedia([ NARROW ]);
   try {
      renderView('?win=-700..-500');
      const lane = await screen.findByRole('img', { name: /^Babylonia/ });
      fireEvent.click(within(lane).getByText(/^Daniel ·/, { selector: 'title' }).parentElement!);
      expect(window.location.search).toContain('sel=daniel');
      const sheet = await screen.findByRole('dialog', { name: 'Person' });
      expect(await within(sheet).findByRole('heading', { name: 'Daniel' })).toBeVisible();
   } finally { cleanup(); vi.unstubAllGlobals(); }
});

it('narrow on touch: "About this view" uses touch wording, not the mouse', async () => {
   mockMedia([ NARROW, '(pointer: coarse)' ]);
   try {
      renderView('?win=-700..-500');
      fireEvent.click(await screen.findByRole('button', { name: 'About this view' }));
      expect(screen.getByText(/Tap any bar or name to open the card/)).toBeVisible();
      expect(screen.queryByText(/follows the mouse/)).toBeNull();
   } finally { cleanup(); vi.unstubAllGlobals(); }
});

it('narrow: an open 28px lane caps its toggle at the row boundary', async () => {
   mockMedia([ NARROW, '(pointer: coarse)' ]);
   try {
      // An empty parent still has a row because its child has an event. No off-window marks can make it taller.
      const event = events.events.find(e => e.id === 'fall-of-jerusalem')!;
      const parent = { ...core.regions[0], id: 'empty-parent', top: 'empty-parent', name: { en: 'Empty parent', it: 'Regione vuota' } };
      const regions = [parent, ...core.regions.map(r => r.id === 'benjamin' ? { ...r, parent: parent.id, top: parent.id } : r)];
      renderView('?win=-625..-580', undefined, { 'all/core.json': { ...core, regions, groups: [] },
         'all/people.json': { people: [] }, 'all/events.json': { events: [{ ...event, regions: ['benjamin'] }] } });
      await screen.findByRole('button', { name: 'Collapse Benjamin' });
      const height = /^min\(var\(--tap-min\), (\d+)px\)$/;
      const top = (label: HTMLElement) => parseFloat(label.style.marginTop) / 100 * 1110;
      const shortest: HTMLElement[] = [];
      for (const family of document.querySelectorAll('.tl-lane-labels')) {
         const labels = [...family.querySelectorAll<HTMLElement>('.regions-lane-label')].sort((a, b) => top(a) - top(b));
         for (const [i, label] of labels.entries()) {
            const hit = label.style.getPropertyValue('--lane-hit-h');
            expect(hit).toMatch(height);
            const cap = Number(height.exec(hit)![1]);
            if (cap === 28 && label.querySelector('[aria-expanded="true"]')) shortest.push(label);
            if (labels[i + 1]) expect(top(label) + Math.min(44, cap)).toBeLessThanOrEqual(top(labels[i + 1]) + 0.01);
         }
      }
      expect(shortest.length).toBeGreaterThan(0);
   } finally { cleanup(); vi.unstubAllGlobals(); }
});

it('narrow: a tap resolves by distance to the diamonds; coincident diamonds open the list, a lone one opens itself', async () => {
   mockMedia([ NARROW, '(pointer: coarse)' ]);
   try {
      const first = events.events.find(event => event.id === 'fall-of-babylon')!;
      const second = { ...first, id: 'second-event', title: { en: 'Second event', it: 'Secondo evento' } };
      renderView('?win=-700..-500', undefined, { 'all/events.json': { events: [ ...events.events, second ] } });
      const lane = await screen.findByRole('img', { name: /^Babylonia/ });
      // jsdom lays the lane out at 0×0, so the drawing maps 1:1 to client px.
      const [ x, y ] = /^M([\d.]+) ([\d.]+)/.exec(within(lane).getAllByText('Fall of Babylon')[0].parentElement!.querySelector('path')!.getAttribute('d')!)!
         .slice(1).map(Number);
      const hit = screen.getByRole('button', { name: 'Fall of Babylon' });
      // Unlabelled on touch: centred on its diamond.
      fireEvent.pointerDown(hit, { pointerType: 'touch' });
      fireEvent.click(hit, { detail: 1, clientX: x + 4, clientY: y + 3.4 });
      expect(await screen.findByRole('dialog', { name: '2 entries here' })).toBeVisible();
      fireEvent.click(screen.getByRole('button', { name: 'Close' }));
      // The same button, tapped far from both diamonds: only its own event.
      fireEvent.pointerDown(hit, { pointerType: 'touch' });
      fireEvent.click(hit, { detail: 1, clientX: x + 60, clientY: y + 3.4 });
      expect(await screen.findByRole('dialog', { name: 'Event' })).toBeVisible();
   } finally { cleanup(); vi.unstubAllGlobals(); }
});

it('shows a live pointer year and persists it once on leaving the chart', async () => {
   renderView('?year=-600&win=-800..-400');
   const svg = await screen.findByRole('img', { name: /^Judah/ });
   const host = svg.closest('.regions-chart')!;
   vi.spyOn(host, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 1110, 300));
   fireEvent.pointerMove(host, { pointerType: 'mouse', clientX: 623 });
   expect(window.location.search).toContain('year=-600');
   fireEvent.pointerMove(host, { pointerType: 'mouse', clientX: 860 });
   await waitFor(() => expect(document.querySelector('.regions-axis .tl-year-flag')).toHaveTextContent(formatYear(-500, 'en')));
   expect(window.location.search).toContain('year=-600');
   fireEvent.pointerLeave(host, { pointerType: 'mouse' });
   expect(window.location.search).toContain('year=-500');
});

it('a compressed lane expands on click without showing a card (R2-11)', async () => {
   renderView('?win=-700..-500');
   fireEvent.click(await screen.findByRole('button', { name: 'Collapse Judah' }));
   const lane = await screen.findByRole('img', { name: /^Judah/ });
   vi.spyOn(lane, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 1110, 40));
   const strip = lane.querySelector('g.regions-hit > rect[fill="transparent"]')!;
   fireEvent.pointerMove(strip, { pointerType: 'mouse', clientX: 152, clientY: 20 });
   expect(screen.queryByRole('dialog')).toBeNull();
   fireEvent.click(strip);
   expect(screen.getByRole('button', { name: 'Collapse Judah' })).toBeVisible();
   expect(screen.queryByRole('dialog')).toBeNull();
});

it('narrow: the flag has no caption, the year is read at the left edge, and dragging the flag pins a new year (R2-4)', async () => {
   mockMedia([ NARROW, '(pointer: coarse)' ]);
   const listeners = vi.spyOn(SVGElement.prototype, 'addEventListener');
   try {
      renderView('?year=-600&win=-800..-400');
      const svg = await screen.findByRole('img', { name: /^Judah/ });
      const host = svg.closest('.regions-chart')!;
      vi.spyOn(host, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 1110, 300));
      const axis = document.querySelector('.regions-axis')!;
      expect(axis).toHaveAttribute('data-bare');
      expect(axis.querySelector('.tl-year-readout')).toHaveTextContent(`Year · ${formatYear(-600, 'en')}`);
      const hit = axis.querySelector('.tl-year-flag-hit')!;
      // A rendered handle is not yet a drag target until its native passive effect attaches.
      await waitFor(() => expect(listeners.mock.calls.some(([event], i) =>
         event === 'pointerdown' && listeners.mock.contexts[i] === hit)).toBe(true));
      fireEvent.pointerDown(hit, { clientX: 623, button: 0, pointerId: 1 });
      fireEvent.pointerMove(hit, { clientX: 860, pointerId: 1 });
      fireEvent.pointerUp(hit, { clientX: 860, pointerId: 1 });
      await waitFor(() => expect(axis.querySelector('.tl-year-flag')).toHaveTextContent(formatYear(-500, 'en')), { timeout: 4000 });
      expect(await screen.findByRole('button', { name: 'Release the year' }, { timeout: 4000 })).toBeInTheDocument();
      await waitFor(() => expect(window.location.search).toContain('year=-500'), { timeout: 4000 });
   } finally { cleanup(); vi.unstubAllGlobals(); }
});

function touch(host: Element, type: string, xs: number[]) {
   const event = new Event(type, { bubbles: true, cancelable: true });
   Object.defineProperty(event, 'touches', { value: xs.map(clientX => ({ clientX, clientY: 150 })) });
   host.dispatchEvent(event);
   return event;
}

async function pinchHost(listeners: ReturnType<typeof watchNativeListeners>) {
   const chart = await screen.findByRole('img', { name: /^Judah/ });
   const host = chart.closest('.regions-chart')!;
   vi.spyOn(host, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 1110, 400));
   await waitForNativeListener(listeners, host, 'touchmove');
   return host;
}

async function previewPinch(host: Element) {
   vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
   await act(async () => {
      touch(host, 'touchstart', [270, 370]);
      expect(touch(host, 'touchmove', [220, 420]).defaultPrevented).toBe(true);
      vi.advanceTimersToNextFrame();
   });
}

it('previews a pinch in the drawing without rerendering controls or changing the table window', async () => {
   const listeners = watchNativeListeners();
   renderView('?win=-1050..80');
   const host = await pinchHost(listeners);
   // Flush startup data-hook updates before counting renders caused by the gesture.
   await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Show as a table' })); });
   const rows = () => [...screen.getByRole('table').querySelectorAll('tr')].map(row => row.textContent);
   const originalRows = rows();
   const renders = regionShellRender.mock.calls.length;
   const drawing = () => screen.getByRole('img', { name: /^Judah/ }).querySelector('[data-window-track]')!.innerHTML;
   const before = drawing();

   await previewPinch(host);
   expect(drawing()).not.toBe(before);
   expect(regionShellRender).toHaveBeenCalledTimes(renders);
   expect(rows()).toEqual(originalRows);
   expect(window.location.search).toContain('win=-1050..80');
   await act(async () => { touch(host, 'touchend', []); });
   expect(window.location.search).not.toContain('win=-1050..80');
});

it('keeps collapsed touch lanes 44px tall through a sampled pinch preview', async () => {
   mockMedia([NARROW, '(pointer: coarse)', '(max-width: 760px), (pointer: coarse)']);
   const listeners = watchNativeListeners();
   const initialWindow = 'win=-1050..80';
   renderView('?' + initialWindow);
   const host = await pinchHost(listeners);
   const open = screen.queryByRole('button', { name: 'Collapse Judah' });
   if (open) await act(async () => { fireEvent.click(open); });
   const rowHeight = () => screen.getByRole('button', { name: 'Expand Judah' }).parentElement!.style.getPropertyValue('--lane-hit-h');
   const drawing = () => screen.getByRole('img', { name: /^Judah/ }).querySelector('[data-window-track]')!.innerHTML;
   expect(rowHeight()).toBe('min(var(--tap-min), 44px)');
   const before = drawing();

   await previewPinch(host);
   // A matrix on the old track is not enough. The sampled geometry must have changed.
   expect(drawing()).not.toBe(before);
   expect(window.location.search).toContain(initialWindow);
   expect(rowHeight()).toBe('min(var(--tap-min), 44px)');
   await act(async () => { touch(host, 'touchend', []); });
   expect(window.location.search).not.toContain(initialWindow);
});

it('selects a fully drawn event without a card even when review and unverified links are present', async () => {
   const event = events.events.find(e => e.id === 'fall-of-babylon')!;
   renderView('?win=-560..-535', undefined, {
      'all/events.json': { events: [{ ...event, review: 'pending', unverifiedLinks: 1 }] },
   });
   const mark = await screen.findByRole('button', { name: 'Fall of Babylon' });
   expect(document.querySelector('[data-event-diamond="fall-of-babylon"] + text')).toHaveTextContent('Fall of Babylon');
   expect(mark.tabIndex).toBe(0);
   fireEvent.click(mark);
   expect(screen.queryByRole('dialog')).toBeNull();
   expect(await screen.findByRole('heading', { name: 'Fall of Babylon' })).toBeVisible();
   expect(window.location.search).toContain('sel=fall-of-babylon');
});

it.each([false, true])('shows an unlabelled group card without replacing a selection or adding a tab stop (narrow: %s)', async narrow => {
   if (narrow) mockMedia([NARROW]);
   const group = core.groups.find(g => g.id === 'kingdom-of-judah')!;
   renderView('?sel=daniel&win=-700..-500', undefined, {
      'all/core.json': { ...core, groups: core.groups.map(g => g === group
         ? { ...g, short: null, when: span(-650, -649) } : g) },
   });
   const lane = await screen.findByRole('img', { name: /^Judah ·/ });
   const bar = lane.querySelector('[data-group="kingdom-of-judah"]')!;
   expect(bar).not.toHaveAttribute('tabindex');
   expect(bar.querySelector('text')).toBeNull();
   fireEvent.click(bar);
   const card = screen.getByRole('dialog', { name: 'Kingdom of Judah' });
   expect(card).toHaveTextContent('Kingdom of Judah');
   expect(within(card).queryByRole('link')).toBeNull();
   expect(window.location.search).toContain('sel=daniel');
   fireEvent.click(within(card).getByRole('button', { name: 'Close' }));
   expect(lane).toHaveFocus();
});

it('cuts the centuries after the first one into periods to pick on the strip', async () => {
   renderView();
   fireEvent.click(await screen.findByRole('button', { name: 'After 100 C.E. →' }));
   await screen.findByRole('slider', { name: 'End of the window', value: { now: 2050 } });
   const later = [ ...document.querySelectorAll<HTMLElement>('.tl-period-segment') ].filter(segment => segment.title.startsWith('100') || /^\d+–\d+ C\.E\./.test(segment.title));
   expect(later.map(segment => /^\d+–\d+/.exec(segment.title)?.[0])).toEqual([ '100–500', '500–1000', '1000–1300', '1300–1500', '1500–1700', '1700–1870' ]);
   fireEvent.click(later[3]);
   expect(new URLSearchParams(location.search).get('win')).toBe('1288..1512');
});

it('narrow: the name of a kingdom stays at the start of what is on screen of its band', async () => {
   mockMedia([ NARROW, '(pointer: coarse)' ]);
   try {
      renderView('?win=-700..-500');
      const name = (await screen.findByText(/^Babylon.*539/, { selector: 'text' }));
      const scroller = name.closest('.tl-chart-scroll')!, at = () => Number(/translateX\((.+)px\)/.exec(name.style.transform)?.[1] ?? 0);
      const scroll = (left: number) => { scroller.scrollLeft = left; fireEvent.scroll(scroller); return at(); };
      expect(scroll(0)).toBe(0);
      const some = scroll(400), more = scroll(450), room = Number(name.dataset.room);
      expect(some).toBeGreaterThan(0);
      expect(more - some).toBe(50);
      // It never leaves its band.
      expect(scroll(5000)).toBeCloseTo(room);
      expect(scroll(0)).toBe(0);
   } finally { cleanup(); vi.unstubAllGlobals(); }
});
it('the name of a kingdom goes back to its place when a tablet is turned', async () => {
   let narrow = true;
   const lists = new Set<() => void>();
   vi.stubGlobal('matchMedia', (query: string) => ({ media: query, get matches() { return query === '(pointer: coarse)' || (narrow && query === NARROW); },
      addEventListener: (_: string, changed: () => void) => lists.add(changed), removeEventListener: (_: string, changed: () => void) => lists.delete(changed) }));
   try {
      renderView('?win=-700..-500');
      const name = () => screen.findByText(/^Babylon.*539/, { selector: 'text' });
      const scroller = (await name()).closest('.tl-chart-scroll')!;
      scroller.scrollLeft = 400;
      fireEvent.scroll(scroller);
      expect((await name()).style.transform).toMatch(/^translateX/);
      narrow = false;
      await act(async () => { for (const changed of [ ...lists ]) changed(); });
      expect((await name()).style.transform).toBe('');
   } finally { cleanup(); vi.unstubAllGlobals(); }
});
