import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { clearTimelineCache } from '../../../timeline/data/cache';
import { controlTimelineIdle, mockTimelineFetch } from '../../../timeline/__fixtures__/testing';
import { core, span } from '../../../timeline/__fixtures__/all/core';
import { people } from '../../../timeline/__fixtures__/all/people';
import { setLocale } from '../../../i18n';
import { core as checkedCore } from '../../../timeline/__fixtures__/checked/core';
import { journeys } from '../../../timeline/__fixtures__/all/journeys';
import type { MapLayer } from './mapData';
import { mapFilterCount, MapView } from './MapView';
import { levelChoice } from './PeoplePicker';
import { NavRailProvider } from '../../../hooks/useNavRail';
import landUrl from 'world-atlas/land-50m.json?url';
import overviewUrl from 'world-atlas/land-110m.json?url';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');
const atlas = {
   [new URL(landUrl, location.href).pathname]: JSON.parse(readFileSync('node_modules/world-atlas/land-50m.json', 'utf8')),
   [new URL(overviewUrl, location.href).pathname]: JSON.parse(readFileSync('node_modules/world-atlas/land-110m.json', 'utf8')),
};

beforeEach(() => { clearTimelineCache(); localStorage.clear(); });
afterEach(() => { cleanup(); vi.useRealTimers(); setLocale('en'); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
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
   const stepped = await screen.findByRole('slider', { name: 'Year', value: { now: -595 } });
   await act(async () => { fireEvent.keyDown(stepped, { key: 'PageDown' }); });
   const slider = await screen.findByRole('slider', { name: 'Year', value: { now: -645 } });
   const wheel = new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true });
   await act(async () => { fireEvent(slider, wheel); });
   expect(wheel.defaultPrevented).toBe(true);
   expect(Number(new URLSearchParams(location.search).get('year'))).toBeGreaterThan(-645);
});
it('opens in the middle of the period kept from another view and marks it on the time bar while the year is in it', async () => {
   renderView('?win=-700..-500');
   const band = () => document.querySelector('[data-period]');
   const slider = await screen.findByRole('slider', { name: 'Year', value: { now: -600 } });
   expect(band()).toHaveTextContent('Period: 701–501 B.C.E.');
   await act(async () => { fireEvent.keyDown(slider, { key: 'PageUp' }); });
   expect(location.search).toContain('win=-700..-500');
   expect(band()).not.toBeNull();
   cleanup();
   renderView('?win=-700..-500&year=-300');
   await screen.findByRole('slider', { name: 'Year', value: { now: -300 } });
   expect(band()).toBeNull();
});
it('opens on a place of world history that a link names, and says what the data tells of it in the year', async () => {
   const kyoto = { ...core.places[0], id: 'kyoto', name: { en: 'Kyoto', it: 'Kyoto' }, region: null, lon: 135.76, lat: 35.01,
      when: null, known: [ -489, -489 ], ended: null, today: null, importance: 'minor' };
   const override = { 'all/core.json': { ...core, places: [ ...core.places, kyoto ] } };
   renderView('?pick=place:kyoto&year=-489', override);
   await waitFor(() => expect(document.querySelector('[data-place="kyoto"]')).not.toBeNull());
   expect(screen.getByText('In 490 B.C.E.: exists')).toBeVisible();
   expect(screen.getByText('Events here').nextSibling).toHaveTextContent('490 B.C.E.');
   cleanup();
   // In another year it is marked too, and the card does not say that it was there.
   renderView('?pick=place:kyoto&year=-600', override);
   expect(await screen.findByText('In 601 B.C.E.: no event recorded here')).toBeVisible();
   expect(document.querySelector('[data-place="kyoto"]')).not.toBeNull();
   // Closing the card leaves the map where it is.
   const jerusalem = () => document.querySelector('[data-place="jerusalem"]');
   expect(jerusalem()).toBeNull();
   fireEvent.click(screen.getByRole('button', { name: 'Close' }));
   await waitFor(() => expect(document.querySelector('[data-place="kyoto"]')).toBeNull());
   expect(jerusalem()).toBeNull();
   cleanup();
   // A place on the start view opens the start view.
   renderView('?pick=place:babylon&year=-600', override);
   await waitFor(() => expect(jerusalem()).not.toBeNull());
});
it('selects a person on the scene, opens a journey and shows its legs', async () => {
   const requests = renderView('?year=55');
   fireEvent.click(await screen.findByRole('button', { name: /^Paul/ }));
   expect(await screen.findByText('Route of')).toBeVisible();
   expect(location.search).toContain('sel=paul');
   fireEvent.click(screen.getByRole('button', { name: /^From Caesarea to Ephesus/ }));
   expect(location.search).toContain('journey=paul-to-ephesus');
   fireEvent.click(await screen.findByRole('button', { name: /Jerusalem → Ephesus/ }));
   expect(await screen.findByText('1,022 km', { selector: 'dd' })).toBeVisible();
   await waitFor(() => expect(requests.some(r => r.includes('passages/'))).toBe(true));
});
it.each([
   [ 100, 0, 1 ], [ -100, 1, -1 ], [ 1, -100, -1 ],
])('scrubs with the dominant wheel delta (%i, %i) and stops playback', async (deltaX, deltaY, direction) => {
   renderView('?year=-600');
   const play = await screen.findByRole('button', { name: 'Play' });
   // Test stopping playback, not how far a wall-clock tick happened to advance the year.
   vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
   await act(async () => { fireEvent.click(play); });
   expect(play).toHaveAccessibleName('Pause');
   const slider = screen.getByRole('slider');
   const before = Number(slider.getAttribute('aria-valuenow'));
   const event = new WheelEvent('wheel', { deltaX, deltaY, bubbles: true, cancelable: true });
   await act(async () => { fireEvent(slider, event); });
   expect(event.defaultPrevented).toBe(true);
   expect(Math.sign(Number(slider.getAttribute('aria-valuenow')) - before)).toBe(direction);
   expect(play).toHaveAccessibleName('Play');
});
it.each([
   [ 'low', 'en', 'Jerusalem', 'The position is not certain.' ],
   [ 'unverified', 'it', 'Gerusalemme', 'La posizione non è certa.' ],
] as const)('shows a %s position as uncertain on both maps and in its card', async (confidence, locale, name, notice) => {
   setLocale(locale);
   const place = { ...core.places[0], confidence };
   renderView('', { 'all/core.json': { ...core, places: [place] } });
   const main = await screen.findByRole('img', { name: /601/ });
   const marker = document.querySelector<SVGGElement>('[data-place="jerusalem"]')!;
   expect(main).toContainElement(marker);
   for (const map of [ main, document.querySelector('.map-lens svg')! ]) {
      const circle = within(map as HTMLElement).getByText(name).parentElement!.querySelector('circle');
      expect(circle).toHaveAttribute('fill', 'none');
      expect(circle).toHaveAttribute('stroke', 'var(--ink)');
   }
   fireEvent.click(marker);
   expect(await screen.findByRole('heading', { name })).toBeVisible();
   expect(screen.getByText(notice)).toBeVisible();
});
const ruler = people.people.find(p => p.id === 'nebuchadnezzar')!;
// A "before"/"after" period is on the scene only in its one known year (Astra finding 1): each is shown in that year.
it.each([
   { q: 'between', lo: -624, hi: -581, year: -600, from: '625 B.C.E.', to: '582 B.C.E.' },
   { q: 'before', lo: null, hi: -581, year: -581, chronology: 'secular', from: '?', to: 'before 582 B.C.E. · secular chronology' },
   { q: 'after', lo: -624, hi: null, year: -624, from: 'after 625 B.C.E.', to: '?' },
   { q: 'circa', lo: -600, hi: -600, year: -600, chronology: 'secular', from: 'c. 601 B.C.E. · secular chronology', to: 'c. 601 B.C.E.' },
])('shows the $q instant bounds in the scene table', async ({ from, to, year, ...instant }) => {
   const period = { ...ruler.periods[0], when: { ...instant, p: 'year' } };
   renderView('?year=' + year, { 'all/people.json': { people: [{ ...ruler, periods: [period] }] } });
   fireEvent.click(await screen.findByRole('button', { name: 'On the scene, as a table' }));
   const table = screen.getByRole('table', { name: /On the scene/ });
   const row = within(table).getByRole('row', { name: /Nebuchadnezzar/ });
   expect(within(row).getAllByRole('cell').slice(2).map(cell => cell.textContent)).toEqual([ from, to ]);
});
it.each([
   [ 'en', 'On the scene, as a table', 'B.C.E.', 'secular chronology', 'JW chronology', 'alternative dating' ],
   [ 'it', 'Sulla scena, in tabella', 'a.E.V.', 'cronologia secolare', 'cronologia TdG', 'datazione alternativa' ],
] as const)('labels the reign and its alternative in the selected route and scene table in %s', async (locale, show, era, secular, jw, altLabel) => {
   setLocale(locale);
   const when = { ...span(-624, -581), chronology: 'secular', alt: [span(-625, -582)] };
   renderView('?sel=' + ruler.id, { 'all/people.json': { people: [{ ...ruler, periods: [{ ...ruler.periods[0], when }] }] } });
   const heading = await screen.findByRole('heading', { name: ruler.name[locale] });
   const route = within(heading.closest('section')!).getByRole('listitem');
   expect(route).toHaveTextContent(`625–582 ${era} · ${secular}`);
   expect(route).toHaveTextContent(`${altLabel} · 626–583 ${era} · ${jw}`);
   fireEvent.click(screen.getAllByRole('button', { name: show })[0]);
   const row = within(screen.getByRole('table')).getByRole('row', { name: new RegExp(ruler.name[locale]!) });
   expect(row).toHaveTextContent(`625 ${era} · ${secular}`);
   expect(row).toHaveTextContent(`582 ${era} · ${secular}`);
   expect(row).toHaveTextContent(`626–583 ${era} · ${jw}`);
});
it.each([
   { laterRegions: [], start: -580, moves: 'No recorded moves' },
   { laterRegions: ['judah'], start: -580, moves: 'No recorded moves' },
   { laterRegions: ['benjamin'], start: -580, moves: 'No recorded moves' },
   { laterRegions: ['asia-minor'], start: -600, moves: 'No recorded moves' },
   { laterRegions: ['asia-minor'], start: -580, moves: '1 recorded move' },
])('keeps associated regions together and counts $moves with later regions $laterRegions from $start', async ({ laterRegions, start, moves }) => {
   const period = { ...ruler.periods[0], regions: ['babylonia', 'judah'] };
   const periods = [period];
   if (laterRegions.length) periods.push({ ...period, when: span(start, -550), regions: laterRegions, places: [] });
   renderView('?sel=' + ruler.id, { 'all/people.json': { people: [{ ...ruler, periods }] } });
   const heading = await screen.findByRole('heading', { name: 'Nebuchadnezzar' });
   const panel = within(heading.closest('section')!);
   expect(panel.getAllByRole('listitem')).toHaveLength(periods.length);
   expect(panel.getAllByRole('listitem')[0]).toHaveTextContent('Babylonia, Judah');
   expect(panel.getByText(new RegExp(moves))).toBeVisible();
});
it('counts only journey legs travelled by the selected person', async () => {
   const route = journeys.journeys[0];
   const legs = route.legs.map((leg, i) => i === 0 ? { ...leg, people: ['daniel'] } : leg);
   renderView('?sel=paul', { 'all/journeys.json': { journeys: [{ ...route, people: ['paul', 'daniel'], legs }] } });
   const heading = await screen.findByRole('heading', { name: 'Paul' });
   expect(within(heading.closest('section')!).getByText(/1 recorded move\b/)).toBeVisible();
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
   for (let i = 0; i < 4; i++) await act(async () => { fireEvent.click(zoom); });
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
   expect(await screen.findByRole('heading', { name: 'Jerusalem' })).toBeVisible();
});
it('loads the selected person’s passages immediately and the research index at idle', async () => {
   const idle = controlTimelineIdle();
   const requests = renderView('?sel=jeremias');
   await screen.findByRole('heading', { name: 'Jeremiah' });
   await waitFor(() => expect(requests.some(r => r.includes('passages/'))).toBe(true));
   expect(requests).not.toContain('all/research/index.json');
   await waitFor(() => expect(idle.scheduled).toBe(true));
   await act(async () => { idle.flush(); });
   await waitFor(() => expect(requests).toContain('all/research/index.json'));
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
it('lists the sources of a journey and of its dates', async () => {
   const route = journeys.journeys[0], source = (cite: string) => [ { cite } ];
   renderView('?journey=' + route.id, { 'all/journeys.json': { journeys: [ { ...route, sources: source('The voyage'), when: { ...route.when!, sources: source('Its years') } } ] } });
   fireEvent.click(await screen.findByRole('button', { name: 'Sources' }));
   for (const cite of [ 'The voyage', 'Its years' ]) expect(screen.getByText(cite)).toBeVisible();
});
it('exposes scene and territory data in separate tables', async () => {
   renderView();
   // Two disclosures in a row, each named for its table (final phone audit M-7).
   const people = await screen.findByRole('button', { name: 'On the scene, as a table' });
   const territories = screen.getByRole('button', { name: 'Territories, as a table' });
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

it('mapFilterCount is 0 by default and counts each changed control', () => {
   const layers = new Set<MapLayer>([ 'terr', 'places', 'people' ]);
   const base = { set: 'all' as const, choice: levelChoice(1), layers, pick: null };
   expect(mapFilterCount(base)).toBe(0);
   expect(mapFilterCount({ ...base, set: 'checked' })).toBe(1);
   expect(mapFilterCount({ ...base, choice: levelChoice(0) })).toBe(1);
   expect(mapFilterCount({ ...base, choice: { ...levelChoice(1), extra: new Set([ 'obed' ]), hidden: new Set([ 'paul' ]) } })).toBe(1);
   expect(mapFilterCount({ ...base, layers: new Set<MapLayer>([ 'terr', 'gone', 'mcity' ]) })).toBe(4);
   expect(mapFilterCount({ ...base, pick: { kind: 'place', id: 'jerusalem' } })).toBe(1);
   expect(mapFilterCount({ ...base, pick: { kind: 'territory', id: 'judah-territory' } })).toBe(0);
});

function mockNarrow() {
   vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(width < 900px)', media: query,
      addEventListener: () => undefined, removeEventListener: () => undefined }));
}
it('narrow: the people and layer controls move into the filters sheet, with the count on its button', async () => {
   mockNarrow();
   renderView('?year=-600');
   const button = await screen.findByRole('button', { name: 'Filters' });
   expect(screen.queryByRole('heading', { name: 'People to show' })).toBeNull();
   fireEvent.click(button);
   const sheet = screen.getByRole('dialog', { name: 'Filters' });
   fireEvent.click(within(sheet).getByRole('button', { name: 'Cities that no longer exist' }));
   expect(screen.getByRole('button', { name: 'Filters, 1 active' })).toBeInTheDocument();
   // The time bar's hint moved to "About this view"; its key is in the "Legend" disclosure.
   expect(screen.queryByText(/Scroll or drag below/)).toBeNull();
   expect(screen.getByRole('button', { name: 'Legend' })).toBeInTheDocument();
});
it('narrow: a tap on a person opens the selection sheet with the route summary', async () => {
   mockNarrow();
   renderView('?year=-600');
   fireEvent.click(await screen.findByRole('button', { name: /^Daniel/ }));
   // Daniel has no recorded move: the sheet is a "Person" sheet, not "Route of Daniel" (final phone audit M-8).
   const sheet = screen.getByRole('dialog', { name: 'Person' });
   expect(within(sheet).getByText('No recorded moves', { exact: false })).toBeVisible();
   expect(within(sheet).getByRole('heading', { name: 'Daniel' })).toBeVisible();
   expect(within(sheet).getByText(/^In 601 B\.C\.E\.:/)).toBeVisible();
   expect(location.search).toContain('sel=daniel');
   // A second tap keeps the person selected and reopens the sheet instead of clearing.
   fireEvent.click(within(sheet).getByRole('button', { name: 'Close' }));
   expect(screen.queryByRole('dialog', { name: 'Person' })).toBeNull();
   fireEvent.click(screen.getByRole('button', { name: /^Daniel/ }));
   expect(location.search).toContain('sel=daniel');
   expect(within(screen.getByRole('dialog', { name: 'Person' })).getByRole('heading', { name: 'Daniel' })).toBeVisible();
});
it('narrow: an empty scene says so and offers to show everyone', async () => {
   mockNarrow();
   renderView('?year=-3000');
   expect(await screen.findByText('Nobody is recorded here in this year.')).toBeVisible();
   fireEvent.click(screen.getByRole('button', { name: 'Show all' }));
   expect(JSON.parse(localStorage.getItem('bibliamap-map-people')!).level).toBe(2);
});
it('narrow: with the People layer off, "Show all" turns it back on and the scene fills', async () => {
   mockNarrow();
   localStorage.setItem('bibliamap-map-people', JSON.stringify({ level: 2, extra: [], hidden: [] }));
   renderView('?year=-600');
   expect(await screen.findByRole('button', { name: /^Daniel/ })).toBeVisible();
   fireEvent.click(screen.getByRole('button', { name: /^Filters/ }));
   const filters = screen.getByRole('dialog', { name: 'Filters' });
   fireEvent.click(within(filters).getByRole('button', { name: 'People' }));
   fireEvent.click(within(filters).getByRole('button', { name: 'Done' }));
   expect(screen.getByText('Nobody is recorded here in this year.')).toBeVisible();
   fireEvent.click(screen.getByRole('button', { name: 'Show all' }));
   expect(await screen.findByRole('button', { name: /^Daniel/ })).toBeVisible();
   expect(screen.queryByText('Nobody is recorded here in this year.')).toBeNull();
});
it('narrow on touch: "About this view" uses touch wording, not the mouse wheel and clicks', async () => {
   vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(width < 900px)' || query === '(pointer: coarse)', media: query,
      addEventListener: () => undefined, removeEventListener: () => undefined }));
   renderView('?year=-600');
   fireEvent.click(await screen.findByRole('button', { name: 'About this view' }));
   expect(screen.getByText(/Tap a person to see their route/)).toBeVisible();
   expect(screen.queryByText(/mouse wheel/)).toBeNull();
   vi.unstubAllGlobals();
});
it('folds the left menu to its rail while the map is enlarged, and gives it back on reduce (MAP-2)', async () => {
   const release = vi.fn(), pushRail = vi.fn(() => release);
   window.history.replaceState(null, '', '/timeline/map?year=-600');
   mockTimelineFetch({ override: atlas });
   const { unmount } = render(<NavRailProvider value={{ collapsed: false, setCollapsed: vi.fn(), pushRail }}>
      <MapView datasetId="nwt" params={{}} /></NavRailProvider>);
   fireEvent.click(await screen.findByRole('button', { name: 'Enlarge the map' }));
   expect(pushRail).toHaveBeenCalledTimes(1);
   fireEvent.click(screen.getByRole('button', { name: 'Reduce the map' }));
   expect(release).toHaveBeenCalledTimes(1);
   fireEvent.click(screen.getByRole('button', { name: 'Enlarge the map' }));
   unmount();
   expect(release).toHaveBeenCalledTimes(2);
});
it('says what each people count counts: the filter, and the people in this part of the map (Astra finding 19)', async () => {
   renderView('?year=55');
   const heading = await screen.findByRole('heading', { name: 'On the scene in 55 C.E.' });
   expect(within(heading.closest('section')!).getByText(/^\d+ (person|people) in this part of the map$/)).toBeVisible();
   const total = people.people.length;
   expect(screen.getByText(new RegExp(`^\\d+ of ${total} people included in the filter$`))).toBeVisible();
   expect(screen.queryByText(/ shown$/)).toBeNull();
});
it.each([
   [ 'the default filter', null, 'No people recorded for this year with this filter. Try “All”.' ],
   [ '"All"', { level: 2, extra: [], hidden: [] }, 'Nobody is recorded here in this year.' ],
])('an empty scene says so once, and suggests "All" only when it would help, with %s (design r1 m-4)', async (_, choice, text) => {
   if (choice) localStorage.setItem('bibliamap-map-people', JSON.stringify(choice));
   renderView('?year=-3000');
   const heading = await screen.findByRole('heading', { name: 'On the scene in 3001 B.C.E.' });
   const panel = heading.closest('section')!;
   expect(within(panel).getByText(text)).toBeVisible();
   expect(within(panel).queryByText(/in this part of the map/)).toBeNull();
});
