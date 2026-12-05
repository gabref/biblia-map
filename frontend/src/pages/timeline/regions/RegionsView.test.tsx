import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { clearTimelineCache } from '../../../timeline/data/loader';
import { span, verified } from '../../../timeline/__fixtures__/all/core';
import { events } from '../../../timeline/__fixtures__/all/events';
import { core as checkedCore } from '../../../timeline/__fixtures__/checked/core';
import { minorPeople, people } from '../../../timeline/__fixtures__/all/people';
import { mockTimelineFetch } from '../../../timeline/__fixtures__/testing';
import { RegionsView } from './RegionsView';

beforeEach(clearTimelineCache);
afterEach(() => vi.restoreAllMocks());

function renderView(query = '', fail?: string[], override?: Record<string, unknown>) {
   const { requests } = mockTimelineFetch({ fail, override });
   window.history.replaceState(null, '', '/timeline/regions' + query);
   render(<RegionsView datasetId="nwt" params={{}} />);
   return requests;
}

it('moves the year with the ten-year buttons and writes it to the URL', async () => {
   renderView('?year=-600');
   fireEvent.click(await screen.findByRole('button', { name: 'Back 10 years' }));
   expect(window.location.search).toContain('year=-610');
   fireEvent.click(screen.getByRole('button', { name: 'Forward 10 years' }));
   expect(window.location.search).toContain('year=-600');
});

it('collapses and expands a lane', async () => {
   renderView();
   fireEvent.click(await screen.findByRole('button', { name: 'Collapse Judah' }));
   expect(screen.getByRole('button', { name: 'Expand Judah' })).toHaveAttribute('aria-expanded', 'false');
   fireEvent.click(screen.getByRole('button', { name: 'Expand all' }));
   expect(screen.getByRole('button', { name: 'Collapse Judah' })).toHaveAttribute('aria-expanded', 'true');
});

it('selects a person from the list and shows their passages and writings link', async () => {
   const requests = renderView();
   fireEvent.click(await screen.findByRole('button', { name: /^Jeremiah/ }));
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
   } finally { vi.unstubAllGlobals(); }
});

it.each([ 'core.json', 'research/index.json' ])('recovers the Regions chart after retrying %s', async file => {
   const path = 'all/' + file, fail = [path];
   const requests = renderView('', fail);
   expect(await screen.findByRole('alert', {}, { timeout: 5000 })).toHaveTextContent(path);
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

it('shows a chapter’s writer on hover, selects them on click, and dismisses the card', async () => {
   renderView('?win=-642..-606');
   const lane = await screen.findByRole('img', { name: /^Judah/ });
   const dot = within(lane).getByText('25', { selector: 'text' });
   fireEvent.pointerEnter(dot);
   const card = screen.getByRole('tooltip');
   expect(card).toHaveTextContent('Jeremiah 25');
   expect(card).toHaveTextContent('625 B.C.E.');
   fireEvent.pointerLeave(dot);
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
   const end = screen.getByRole('slider', { name: 'End of the window' });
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
   renderView();
   await screen.findByRole('img', { name: /^Judah/ });
   const wheel = (opts: WheelEventInit) => {
      const event = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: -120, ...opts });
      const lane = screen.getAllByRole('img')[0];
      act(() => { lane.dispatchEvent(event); });
      return event;
   };
   expect(wheel({}).defaultPrevented).toBe(false);
   expect(location.search).toBe('');
   expect(wheel({ ctrlKey: true }).defaultPrevented).toBe(true);
   const getSpan = () => {
      const [lo, hi] = new URLSearchParams(location.search).get('win')!.split('..').map(Number);
      return hi - lo;
   };
   expect(getSpan()).toBe(2750);
   expect(wheel({ metaKey: true }).defaultPrevented).toBe(true);
   expect(getSpan()).toBeCloseTo(2750 / 1.5, 0);
});

it('names the succession row for the kingdom a person reigned over, including in child lanes', async () => {
   const king = people.people.find(p => p.id === 'nebuchadnezzar')!;
   const period = { ...king.periods[0], regions: [ 'benjamin' ], of: 'kingdom-of-judah' };
   renderView('', undefined, { 'all/people.json': { people: [ { ...king, scope: 'bible', periods: [period] } ] } });
   expect(await screen.findByText('Kings of Judah')).toBeInTheDocument();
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
   expect(screen.getByRole('heading', { name: 'Contemporaries in 100 C.E.' })).toBeVisible();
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
   renderView('', undefined, {
      'all/people.json': { people: [{ ...daniel, unverifiedLinks: 2 }] },
      'all/events.json': { events: [{ ...event, unverifiedLinks: 1 }] },
   });
   const list = await screen.findByRole('list', { name: /All people/ });
   const row = within(list).getByRole('listitem');
   expect(row).toHaveTextContent('to be verified');
   expect(row).toHaveTextContent('2 links not yet verified');
   const marker = screen.getByRole('button', { name: 'Fall of Babylon' });
   act(() => marker.focus());
   const detail = screen.getByRole('tooltip');
   expect(detail).toHaveTextContent('539 B.C.E.');
   expect(detail).toHaveTextContent('to be verified');
   expect(detail).toHaveTextContent('1 link not yet verified');
   expect(marker).toHaveAccessibleDescription(/1 link not yet verified/);
});
