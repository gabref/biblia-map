import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { clearTimelineCache } from '../../../timeline/data/cache';
import { mockTimelineFetch } from '../../../timeline/__fixtures__/testing';
import { core } from '../../../timeline/__fixtures__/all/core';
import { core as checkedCore } from '../../../timeline/__fixtures__/checked/core';
import { journeys } from '../../../timeline/__fixtures__/all/journeys';
import { MapView } from './MapView';
import landUrl from 'world-atlas/land-50m.json?url';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');
const atlas = { [new URL(landUrl, location.href).pathname]: JSON.parse(readFileSync('node_modules/world-atlas/land-50m.json', 'utf8')) };

beforeEach(() => { clearTimelineCache(); localStorage.clear(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
function renderView(query = '', override?: Record<string, unknown>) {
   window.history.replaceState(null, '', '/timeline/map' + query);
   const { requests } = mockTimelineFetch({ override: { ...atlas, ...override } });
   render(<MapView datasetId="nwt" params={{}} />);
   return requests;
}
it('moves the URL year with the step buttons, keyboard and wheel', async () => {
   renderView('?year=-600');
   fireEvent.click(await screen.findByRole('button', { name: 'Forward 5 years' }));
   expect(location.search).toContain('year=-595');
   const slider = screen.getByRole('slider', { name: 'Year' });
   fireEvent.keyDown(slider, { key: 'PageDown' });
   expect(slider).toHaveAttribute('aria-valuenow', '-645');
   const wheel = new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true });
   fireEvent(slider, wheel);
   expect(wheel.defaultPrevented).toBe(true);
   expect(Number(new URLSearchParams(location.search).get('year'))).toBeGreaterThan(-645);
});
it('selects a person on the scene, opens a journey and shows its legs', async () => {
   const requests = renderView('?year=55');
   fireEvent.click(await screen.findByRole('button', { name: /^Paul/ }));
   expect(screen.getByText('Route of')).toBeVisible();
   expect(location.search).toContain('sel=paul');
   fireEvent.click(screen.getByRole('button', { name: /^From Caesarea to Ephesus/ }));
   expect(location.search).toContain('journey=paul-to-ephesus');
   fireEvent.click(screen.getByRole('button', { name: /Jerusalem → Ephesus/ }));
   expect(screen.getByText('1,022 km', { selector: 'dd' })).toBeVisible();
   await waitFor(() => expect(requests.some(r => r.includes('passages/'))).toBe(true));
});
it('filters the people picker, saves the choice, and closes on Escape', async () => {
   renderView();
   fireEvent.click(await screen.findByRole('button', { name: 'Choose people…' }));
   const dialog = screen.getByRole('dialog', { name: 'Choose the people to show' });
   fireEvent.change(within(dialog).getByRole('searchbox'), { target: { value: 'jerem' } });
   fireEvent.click(within(dialog).getByRole('checkbox', { name: /Jeremiah/ }));
   expect(localStorage.getItem('bibliamap-map-people')).toContain('jeremiah');
   fireEvent.keyDown(dialog, { key: 'Escape' });
   expect(screen.queryByRole('dialog')).toBeNull();
   expect(screen.queryByRole('button', { name: /^Jeremiah/ })).toBeNull();
});
it('loads minor people on All and minor events at the detailed map zoom', async () => {
   const requests = renderView();
   const all = await screen.findByRole('button', { name: 'All' });
   expect(requests).not.toContain('all/people-minor.json');
   fireEvent.click(all);
   await waitFor(() => expect(requests).toContain('all/people-minor.json'));
   const zoom = screen.getByRole('button', { name: 'Zoom in' });
   expect(requests).not.toContain('all/events-minor.json');
   for (let i = 0; i < 4; i++) fireEvent.click(zoom);
   await waitFor(() => expect(requests).toContain('all/events-minor.json'));
});
it('opens deep links, shows only the selected divisions, and restores the map', async () => {
   renderView('?pick=territory:judah-territory&year=-200');
   fireEvent.click(await screen.findByRole('button', { name: 'Show the divisions' }));
   expect(location.search).toContain('year=-976');
   expect(document.querySelectorAll('[data-territory]')).toHaveLength(1);
   fireEvent.click(screen.getByRole('button', { name: /Whole map/ }));
   expect(document.querySelectorAll('[data-territory]')).toHaveLength(2);
});
it('resolves former and minor person ids and reports unknown ids', async () => {
   renderView('?sel=jeremias');
   expect(await screen.findByRole('heading', { name: 'Jeremiah' })).toBeVisible();
   cleanup();
   renderView('?sel=obed');
   expect(await screen.findByRole('heading', { name: 'Obed' })).toBeVisible();
   cleanup();
   renderView('?sel=missing');
   expect(await screen.findByText(/not shown in this view/i)).toBeVisible();
});
it('can pick a minor place visible only in the lens with the keyboard-accessible list', async () => {
   const place = { ...core.places[0], importance: 'minor' as const };
   renderView('', { 'all/core.json': { ...core, places: [place] } });
   fireEvent.click(await screen.findByRole('button', { name: 'Choose a place' }));
   fireEvent.click(screen.getByRole('button', { name: 'Jerusalem' }));
   expect(screen.getByRole('heading', { name: 'Jerusalem' })).toBeVisible();
});
it('loads the selected person’s passages immediately and the research index at idle', async () => {
   const requests = renderView('?sel=jeremias');
   await screen.findByRole('heading', { name: 'Jeremiah' });
   await waitFor(() => expect(requests.some(r => r.includes('passages/'))).toBe(true));
   expect(requests).not.toContain('all/research/index.json');
   await waitFor(() => expect(requests).toContain('all/research/index.json'), { timeout: 3500 });
});
it('restores a linked journey, saves its colour and renders the choice after reopening', async () => {
   renderView('?journey=paul-to-ephesus');
   await screen.findByRole('heading', { name: 'Paul' });
   fireEvent.click(screen.getByRole('button', { name: 'Change colour for From Caesarea to Ephesus' }));
   fireEvent.click(screen.getByRole('button', { name: 'Violet' }));
   expect(JSON.parse(localStorage.getItem('bibliamap-map-journey-colors')!)).toEqual({ 'paul-to-ephesus': 'revelation' });
   cleanup();
   renderView('?journey=paul-to-ephesus');
   await screen.findByRole('heading', { name: 'Paul' });
   expect(document.querySelector('path[marker-end]')).toHaveAttribute('stroke', 'var(--canon-revelation)');
});
it('exposes scene and territory data in separate tables', async () => {
   renderView();
   const [ people, territories ] = await screen.findAllByRole('button', { name: 'Show as a table' });
   fireEvent.click(people); fireEvent.click(territories);
   const personTable = screen.getByRole('table', { name: /On the scene/ });
   expect(within(personTable).getByRole('row', { name: /Daniel Babylon/ })).toHaveTextContent('618 B.C.E.');
   expect(screen.getByRole('table', { name: /Territories this year/ })).toHaveTextContent('Benjamin');
});
it('explains a linked person missing from the checked set', async () => {
   renderView('?sel=daniel&set=checked');
   expect(await screen.findByText('daniel is not verified yet.')).toBeVisible();
});
it('opens a checked journey after its unverified travellers have been removed', async () => {
   const route = journeys.journeys[0];
   renderView('?journey=' + route.id + '&set=checked', {
      'checked/core.json': { ...checkedCore, places: core.places.filter(p => route.stops.includes(p.id)).map(p => ({ ...p, review: 'checked' })) },
      'checked/journeys.json': { journeys: [{ ...route, review: 'checked', people: [], unverifiedLinks: 1,
         legs: route.legs.map(leg => ({ ...leg, people: [] })) }] },
   });
   expect(await screen.findByRole('button', { name: /Jerusalem → Ephesus/ })).toBeVisible();
   expect(document.querySelector('path[marker-end]')).toBeInTheDocument();
});
