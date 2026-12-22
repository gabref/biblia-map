import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, onTestFinished, vi } from 'vitest';
import { setLocale } from '../../../i18n';
import { core, year } from '../../../timeline/__fixtures__/all/core';
import { people } from '../../../timeline/__fixtures__/all/people';
import { mockTimelineFetch, waitForNativeListener, watchNativeListeners } from '../../../timeline/__fixtures__/testing';
import { clearTimelineCache } from '../../../timeline/data/loader';
import { GenealogyView } from './GenealogyView';
import { TreeCanvas } from './TreeCanvas';
import { openView, treeLayout } from './treeLayout';
import { placementTiming } from './usePlacement';

// openView passes through, counted: the opening view must not be worked out again on every render (review I-1).
vi.mock('./treeLayout', async importOriginal => {
   const actual = await importOriginal<typeof import('./treeLayout')>();
   return { ...actual, openView: vi.fn(actual.openView) };
});

beforeEach(clearTimelineCache);
// The tests of the drawing at each zoom step place the names at every step; one test below covers the deferred burst.
beforeEach(() => { placementTiming.settleMs = 0; });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); placementTiming.settleMs = 150; });

/** Phone: the timeline's narrow frame and the phone band both match. */
function mockPhone(): void {
   const matching = new Set([ '(width < 900px)', '(max-width: 760px)', '(max-width: 760px), (pointer: coarse)' ]);
   vi.stubGlobal('matchMedia', (query: string) => ({
      matches: matching.has(query), media: query, addEventListener: () => undefined, removeEventListener: () => undefined,
   }));
}

/** Where the selected person's halo is drawn inside the viewport. */
function drawnSelection(chart: HTMLElement): { x: number; y: number } {
   const [ , tx, ty, k ] = /translate\((\S+) (\S+)\) scale\((\S+)\)/.exec(chart.querySelector('g')!.getAttribute('transform')!)!.map(Number);
   const halo = chart.querySelector('.gen-halo')!;
   return { x: tx + Number(halo.getAttribute('cx')) * k, y: ty + Number(halo.getAttribute('cy')) * k };
}

it('keeps a last-generation person in view when the long trunk fills the tree', async () => {
   const base = people.people[0];
   const parent = base.parents[0];
   const link = (id: string) => ({ ...parent, person: id });
   const chain = Array.from({ length: 30 }, (_, i) => ({
      ...base, id: 'p' + i, name: { en: 'Person ' + i }, parents: i ? [ link('p' + (i - 1)) ] : [],
      children: i < 29 ? [ link('p' + (i + 1)) ] : [], descendants: [], ancestors: [],
   }));
   const last = Array.from({ length: 40 }, (_, i) => ({
      ...base, id: 's' + i, name: { en: 'Sibling ' + i }, parents: [ link('p29') ], children: [], descendants: [], ancestors: [],
   }));
   chain[29] = { ...chain[29], children: last.map(s => link(s.id)) };
   vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const [ width, height ] = this.classList.contains('gen-viewport') ? [ 321, 468 ] : [ 0, 0 ];
      return { width, height, x: 0, y: 0, top: 0, left: 0, right: width, bottom: height, toJSON: () => ({}) } as DOMRect;
   });
   mockTimelineFetch({ override: { 'all/people.json': { people: [ ...chain, ...last ] }, 'all/people-minor.json': { people: [] } } });
   for (const id of [ 's39', 's0' ]) {
      clearTimelineCache();
      renderView('sel=' + id);
      const chart = await screen.findByRole('group', { name: new RegExp(`Family tree for Sibling ${id.slice(1)}\\b`) });
      const { x, y } = drawnSelection(chart);
      expect(x).toBeGreaterThanOrEqual(321 / 3);
      expect(x).toBeLessThanOrEqual(321 * 2 / 3);
      expect(y).toBeGreaterThanOrEqual(468 / 3);
      expect(y).toBeLessThanOrEqual(468 - 48);
      cleanup();
   }
});

it('shows a message instead of a blank well when the selected person has no node in the tree', () => {
   const map = new Map(people.people.map(p => [ p.id, p ]));
   const layout = treeLayout(map, { selected: 'ghost', level: 1, highlight: 'anc', open: new Set(), line: null });
   render(<TreeCanvas layout={layout} selected="ghost" name="Ghost" summary="" select={() => undefined} toggleRun={() => undefined} />);
   expect(screen.getByText('Ghost is not in the tree shown.')).toBeVisible();
   expect(screen.queryByRole('group')).toBeNull();
});

it('phone: a tap on a person opens the selection sheet, which closes the generations opened above them', async () => {
   mockPhone();
   const [ abraham, isaac ] = people.people;
   // A remote ancestor, not a parent: the selected person's own parents are always shown (review #3).
   const together = { ...abraham, id: 'later', importance: 'major', name: { en: 'Later' },
      parents: [], ancestors: [ { ...abraham.parents[0], person: 'isaac' } ], children: [], descendants: [] };
   mockTimelineFetch({ override: { 'all/people.json': { people: [ abraham, isaac, together ] } } });
   renderView('sel=later');
   // The filters live in the sheet; the tools sit inside the viewport.
   expect(await screen.findByRole('button', { name: 'Whole tree' })).toBeVisible();
   expect(screen.queryByRole('button', { name: 'Main only' })).toBeNull();
   fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
   const filters = screen.getByRole('dialog', { name: 'Filters' });
   fireEvent.click(within(filters).getByRole('button', { name: 'Main only' }));
   expect(within(filters).getByRole('button', { name: 'Hidden generations (1 person)' })).toBeVisible();
   fireEvent.click(within(filters).getByRole('button', { name: 'Done' }));
   expect(screen.getByRole('button', { name: 'Filters, 1 active' })).toBeVisible();

   const chart = screen.getByRole('group', { name: /Family tree for Later/ });
   fireEvent.click(within(chart).getByText('+1', { selector: 'text' }));
   expect(within(chart).getByText('Isaac', { selector: 'text' })).toBeVisible();
   expect(screen.getByRole('button', { name: 'Filters, 2 active' })).toBeVisible();
   fireEvent.click(within(chart).getByText('Later', { selector: 'text' }));
   const sheet = screen.getByRole('dialog', { name: 'Later' });
   fireEvent.click(within(sheet).getByRole('button', { name: 'Close generations' }));
   expect(within(chart).queryByText('Isaac', { selector: 'text' })).toBeNull();
   expect(within(sheet).queryByRole('button', { name: 'Close generations' })).toBeNull();
});

it('phone: the hidden generations in the filters sheet have a search field when there are more than 12', async () => {
   mockPhone();
   const [ abraham ] = people.people;
   const link = (id: string) => ({ ...abraham.parents[0], person: id });
   const plain = { ...abraham, parents: [], children: [], descendants: [], ancestors: [] };
   // Selected above Root: Root's children would be its own family, always shown (review #3).
   const top = { ...plain, id: 'top', name: { en: 'Top' } };
   const root = { ...plain, id: 'root', name: { en: 'Root' }, parents: [ link('top') ] };
   const hidden = Array.from({ length: 13 }, (_, i) => ({ ...plain, id: 'h' + i, importance: 'normal', name: { en: 'Hidden ' + i },
      parents: [ link('root') ] }));
   const heirs = Array.from({ length: 13 }, (_, i) => ({ ...plain, id: 'c' + i, name: { en: 'Heir ' + i }, parents: [ link('h' + i) ] }));
   mockTimelineFetch({ override: { 'all/people.json': { people: [ top, root, ...hidden, ...heirs ] }, 'all/people-minor.json': { people: [] } } });
   renderView('sel=top');
   fireEvent.click(await screen.findByRole('button', { name: 'Filters' }));
   const filters = screen.getByRole('dialog', { name: 'Filters' });
   fireEvent.click(within(filters).getByRole('button', { name: 'Main only' }));
   fireEvent.click(within(filters).getByRole('button', { name: 'Hidden generations (13 people)' }));
   const search = within(filters).getByRole('searchbox', { name: 'Search a name' });
   fireEvent.change(search, { target: { value: 'heir 12' } });
   expect(within(filters).getByRole('button', { name: 'Root → Heir 12 · 1 hidden generation' })).toBeVisible();
   expect(within(filters).queryByRole('button', { name: /Heir 1 ·/ })).toBeNull();
   // The count is announced; the status region is always there (review m-8).
   expect(within(filters).getByRole('status')).toHaveTextContent('1 name matches');
   fireEvent.change(search, { target: { value: 'nobody' } });
   expect(within(filters).getByText('No name matches.')).toBeVisible();
   // Showing a run keeps the keyboard in the list: on the next run.
   fireEvent.change(search, { target: { value: 'heir 1' } });
   const runs = within(filters).getAllByRole('button', { name: /^Root → Heir 1/ });
   expect(runs.length).toBeGreaterThan(1);
   fireEvent.click(runs[0]);
   expect(document.activeElement).toHaveAccessibleName(/^Root → Heir 1/);
});

function renderView(query: string) {
   window.history.replaceState(null, '', '/timeline/genealogy?' + query);
   return render(<GenealogyView datasetId="nwt" params={{}} />);
}

it('opens a minor person and updates sel when a parent is chosen', async () => {
   const { requests } = mockTimelineFetch();
   renderView('sel=obed&ds=nwt');
   expect(await screen.findByText('Child or descendant of')).toBeVisible();
   expect(requests).toContain('all/people-minor.json');
   expect(requests).not.toContain('all/research/index.json');
   fireEvent.click(screen.getByRole('button', { name: /Mahlon.*by law/i }));
   expect(window.location.search).toContain('sel=mahlon');
   expect(window.location.search).toContain('ds=nwt');
   expect(await screen.findByRole('group', { name: /Mahlon/ })).toBeVisible();
});

it('zooms with the buttons and plain wheel and restores the whole tree', async () => {
   mockTimelineFetch();
   renderView('sel=paul');
   fireEvent.click(await screen.findByRole('button', { name: 'Zoom in' }));
   expect(screen.getByText('125%')).toBeVisible();
   const svg = screen.getByRole('group', { name: /Paul/ });
   expect(fireEvent.wheel(svg, { deltaY: 100, cancelable: true })).toBe(false);
   expect(screen.getByText('100%')).toBeVisible();
   fireEvent.click(screen.getByRole('button', { name: 'Zoom out' }));
   expect(screen.getByText('80%')).toBeVisible();
   fireEvent.click(screen.getByRole('button', { name: 'Whole tree' }));
   expect(screen.getByText('100%')).toBeVisible();
});

it('a burst of zoom steps keeps the names placed until it settles, then places them once; a step back is instant', async () => {
   placementTiming.settleMs = 150;
   vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
   onTestFinished(() => { vi.useRealTimers(); });
   // (On a phone the names keep 12px on screen: their size in the drawing changes at every placement.)
   mockPhone();
   mockTimelineFetch();
   renderView('sel=paul');
   await vi.waitFor(() => expect(screen.getByRole('group', { name: /Paul/ })).toBeVisible());
   const viewport = document.querySelector('.gen-viewport')!, svg = screen.getByRole('group', { name: /Paul/ });
   const font = () => Number(svg.querySelector('.gen-person text')!.getAttribute('font-size'));
   const zoomOut = screen.getByRole('button', { name: 'Zoom out' }), zoomIn = screen.getByRole('button', { name: 'Zoom in' });
   const atOpening = font();
   // A first step after a pause is placed at once.
   fireEvent.click(zoomOut);
   expect(viewport).not.toHaveAttribute('data-settling');
   const at80 = font();
   expect(at80).not.toBe(atOpening);
   // The next one soon after shows the new scale with the names as they were.
   act(() => { vi.advanceTimersByTime(20); });
   fireEvent.click(zoomOut);
   expect(screen.getByText('64%')).toBeVisible();
   expect(viewport).toHaveAttribute('data-settling');
   expect(font()).toBe(at80);
   act(() => { vi.advanceTimersByTime(150); });
   expect(viewport).not.toHaveAttribute('data-settling');
   expect(font()).not.toBe(at80);
   // Back to 80% within the burst window: drawn before, so placed at once.
   fireEvent.click(zoomIn);
   expect(viewport).not.toHaveAttribute('data-settling');
   expect(font()).toBe(at80);
});

it('lights a named line from the cases and includes unrecorded descent in the table', async () => {
   mockTimelineFetch();
   renderView('sel=paul');
   fireEvent.click(await screen.findByRole('button', { name: /^More filters/ }));
   fireEvent.click(screen.getByRole('button', { name: /Abraham to Paul/ }));
   expect(window.location.search).toContain('line=abraham-to-paul');
   fireEvent.click(screen.getByRole('button', { name: 'Show as a table' }));
   const row = within(screen.getByRole('table')).getByRole('row', { name: /Paul.*Abraham/ });
   expect(row).toHaveTextContent(/generations.*not recorded/i);
});

it('tells relatives of one name apart in the side panel', async () => {
   const base = people.people[0], link = (id: string) => ({ ...base.parents[0], person: id });
   const someone = (id: string, name: string, more: Partial<typeof base>) => ({ ...base, id, name: { en: name }, short: null, born: null, died: null,
      parents: [], ancestors: [], children: [], descendants: [], spouses: [], ...more });
   mockTimelineFetch({ override: { 'all/people-minor.json': { people: [] }, 'all/people.json': { people: [
      someone('esau', 'Esau', { spouses: [ 'basemath-1', 'basemath-2', 'adah' ] }), someone('adah', 'Adah', { sex: 'female', spouses: [ 'esau' ] }),
      ...[ 'Elon', 'Ishmael' ].flatMap((father, i) => [ someone(father, father, { children: [ link(`basemath-${i + 1}`) ] }),
         someone(`basemath-${i + 1}`, 'Basemath', { sex: 'female', parents: [ link(father) ], spouses: [ 'esau' ] }) ]),
   ] } } });
   renderView('sel=esau');
   const wives = (await screen.findByRole('heading', { name: 'Spouse' })).parentElement!;
   expect(within(wives).getAllByRole('button').map(button => button.textContent)).toEqual(
      [ 'Basemath (daughter of Elon)', 'Basemath (daughter of Ishmael)', 'Adah' ]);
});

it('resolves a former person id', async () => {
   mockTimelineFetch();
   renderView('sel=jeremias');
   expect(await screen.findByRole('group', { name: /Jeremiah/ })).toBeVisible();
});

it.each(['sel=missing', 'line=missing', 'line=', 'set=checked&line=abraham-to-paul&sel=jeremiah'])('shows %s as unavailable before mounting any person panel', async query => {
   const { requests } = mockTimelineFetch();
   renderView(query);
   expect(await screen.findByText(/not shown in this view/i)).toBeVisible();
   expect(screen.queryByRole('complementary')).toBeNull();
   expect(requests.some(p => p.includes('passages/'))).toBe(false);
});

it('shows the active lineage’s pending review and unverified links alongside its title', async () => {
   const line = { ...core.lineages[0], unverifiedLinks: 2, sources: [ { cite: 'Temple register' } ] };
   mockTimelineFetch({ override: { 'all/core.json': { ...core, lineages: [line] } } });
   renderView('line=abraham-to-paul');
   const strip = (await screen.findByText('Highlighted line · Abraham to Paul')).closest<HTMLElement>('.gen-strip')!;
   const stripParts = strip.childElementCount;
   const card = screen.getByRole('heading', { name: 'Abraham to Paul' }).closest<HTMLElement>('.gen-side > .gen-card')!;
   expect(within(card).getByText('to be verified')).toBeVisible();
   expect(within(card).getByText('2 links not yet verified')).toBeVisible();
   expect(within(card).getByText('Temple register')).toBeVisible();
   // Nothing of it in the strip above the tree: that would move the tree each time a line is lit or put out.
   fireEvent.click(screen.getByRole('button', { name: 'Ancestors' }));
   expect(screen.queryByRole('heading', { name: 'Abraham to Paul' })).toBeNull();
   expect(strip.childElementCount).toBe(stripParts);
});

it('retries the minor file and shows the requested tree', async () => {
   const fail = ['all/people-minor.json'];
   const { requests } = mockTimelineFetch({ fail });
   renderView('sel=obed');
   await screen.findByRole('alert');
   fail.pop();
   fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
   expect(await screen.findByRole('group', { name: /Obed/ })).toBeVisible();
   expect(requests.filter(p => p === 'all/people-minor.json')).toHaveLength(2);
});

it('culls distant generations at normal zoom and draws them after panning', async () => {
   const base = people.people[0];
   const parent = base.parents[0];
   const chain = Array.from({ length: 240 }, (_, i) => ({
      ...base, id: 'p' + i, name: { en: 'Person ' + i }, parents: i ? [{ ...parent, person: 'p' + (i - 1) }] : [],
      children: i < 239 ? [{ ...parent, person: 'p' + (i + 1) }] : [], descendants: [],
   }));
   mockTimelineFetch({ override: { 'all/people.json': { people: chain }, 'all/people-minor.json': { people: [] } } });
   const listeners = watchNativeListeners();
   renderView('sel=p0');
   const chart = await screen.findByRole('group', { name: /Family tree for Person 0/ });
   expect(chart.querySelectorAll('.gen-person').length).toBeLessThan(60);
   expect(within(chart).queryByText('Person 239')).toBeNull();
   const canvas = screen.getByRole('region', { name: 'Family tree' });
   await waitForNativeListener(listeners, canvas, 'keydown');
   const travel = () => -Number(/translate\(\S+ (\S+)\)/.exec(chart.querySelector('g')!.getAttribute('transform')!)![1]);
   const start = travel();
   fireEvent.keyDown(canvas, { key: 'ArrowUp' });
   const step = travel() - start;
   expect(step).toBeGreaterThan(0);
   const distance = (chain.length - 1) * treeLayout(new Map(chain.map(p => [p.id, p])),
      { selected: 'p0', level: 2, highlight: 'anc', open: new Set(), line: null }).rowH;
   act(() => { for (let i = 1; i < Math.ceil(distance / step); i++) fireEvent.keyDown(canvas, { key: 'ArrowUp' }); });
   expect(within(chart).getByText('Person 239', { selector: 'text' })).toBeVisible();
   expect(within(chart).queryByText('Person 0')).toBeNull();
});

it('opens a filtered run from the chart and closes it from the name below', async () => {
   const [abraham, isaac] = people.people;
   // A remote ancestor, not a parent: the selected person's own parents are always shown (review #3).
   const together = { ...abraham, id: 'later', importance: 'major', name: { en: 'Later' },
      parents: [], ancestors: [{ ...abraham.parents[0], person: 'isaac' }], children: [], descendants: [] };
   mockTimelineFetch({ override: { 'all/people.json': { people: [abraham, isaac, together] } } });
   renderView('sel=later');
   fireEvent.click(await screen.findByRole('button', { name: /^More filters/ }));
   fireEvent.click(screen.getByRole('button', { name: 'Main only' }));
   const chart = screen.getByRole('group', { name: /Family tree for Later/ });
   fireEvent.click(within(chart).getByText('+1', { selector: 'text' }));
   expect(within(chart).getByText('Isaac', { selector: 'text' })).toBeVisible();
   expect(within(chart).getByText('−1', { selector: 'text' })).toBeVisible();
   fireEvent.doubleClick(within(chart).getByText('Later', { selector: 'text' }));
   expect(within(chart).queryByText('Isaac', { selector: 'text' })).toBeNull();
   expect(within(chart).getByText('+1', { selector: 'text' })).toBeVisible();
});

it('desktop: the hidden generations wait in a closed group under the level chips (G-1)', async () => {
   const [abraham, isaac] = people.people;
   // A remote ancestor, not a parent: the selected person's own parents are always shown (review #3).
   const together = { ...abraham, id: 'later', importance: 'major', name: { en: 'Later' },
      parents: [], ancestors: [{ ...abraham.parents[0], person: 'isaac' }], children: [], descendants: [] };
   mockTimelineFetch({ override: { 'all/people.json': { people: [abraham, isaac, together] } } });
   renderView('sel=later');
   fireEvent.click(await screen.findByRole('button', { name: /^More filters/ }));
   fireEvent.click(screen.getByRole('button', { name: 'Main only' }));
   const group = screen.getByRole('button', { name: 'Hidden generations (1 person)' });
   expect(group).toHaveAttribute('aria-expanded', 'false');
   expect(document.querySelector('.gen-run-list')).toBeNull();
   fireEvent.click(group);
   const list = within(document.querySelector<HTMLElement>('.gen-run-list')!);
   const run = list.getByRole('button', { name: 'Abraham → Later · 1 hidden generation' });
   run.focus();
   fireEvent.click(run);
   const chart = screen.getByRole('group', { name: /Family tree for Later/ });
   expect(within(chart).getByText('Isaac', { selector: 'text' })).toBeVisible();
   // The opened run stays in the group as its "−1" entry, which keeps the keyboard: the group never empties under the
   // focus (final review m-10, checked). Its person is no longer hidden, so the count drops.
   expect(screen.getByRole('button', { name: 'Hidden generations (0 people)' })).toBeInTheDocument();
   expect(list.getByRole('button', { name: 'Abraham → Later · −1' })).toHaveFocus();
});

it('keeps the gap marker clear of the hidden-generations pill when zooming a mixed run', async () => {
   const [abraham, isaac] = people.people;
   const paul = people.people.find(p => p.id === 'paul')!;
   const descendant = { ...paul, ancestors: [{ ...paul.ancestors[0], person: isaac.id }] };
   mockTimelineFetch({ override: { 'all/people.json': { people: [abraham, isaac, descendant] }, 'all/people-minor.json': { people: [] } } });
   renderView('sel=paul');
   fireEvent.click(await screen.findByRole('button', { name: /^More filters/ }));
   fireEvent.click(screen.getByRole('button', { name: 'Main only' }));
   const chart = screen.getByRole('group', { name: /Family tree for Paul/ });
   function bounds(label: string) {
      const text = within(chart).getByText(label, { selector: 'text' });
      expect(text).toBeVisible();
      const rect = text.parentElement!.querySelector('rect')!;
      const left = Number(rect.getAttribute('x'));
      return { left, right: left + Number(rect.getAttribute('width')) };
   }
   function checkPills() {
      // Under 60% the tree is an overview without pills (review m-9).
      if (parseInt(document.querySelector('.gen-zoom')!.textContent!) < 60) {
         expect(within(chart).queryByText('+1', { selector: 'text' })).toBeNull();
         return;
      }
      const hidden = bounds('+1'), gap = bounds('⋯');
      expect(gap.right).toBeLessThan(hidden.left);
   }
   checkPills();
   for (const [button, steps, limit] of [['Zoom out', 5, '35%'], ['Zoom in', 10, '300%']] as const) {
      const zoom = screen.getByRole('button', { name: button });
      for (let i = 0; i < steps; i++) {
         fireEvent.click(zoom);
         checkPills();
      }
      expect(screen.getByText(limit)).toBeVisible();
   }
});

it('labels secular dates in the summary and renders each date with its chronology once in Sources', async () => {
   const p = people.people[0];
   const born = { ...p.born!, chronology: 'secular', alt: [year(-2015), { ...year(-2014), chronology: 'secular' }] };
   const periods = [{ ...p.periods[0], when: { from: year(-1950), to: year(-1942), chronology: 'secular' } }];
   mockTimelineFetch({ override: { 'all/people.json': { people: [{ ...p, born, periods }] } } });
   renderView('sel=abraham');
   expect(await screen.findByText(/2018 B.C.E. · secular chronology/i)).toBeVisible();
   fireEvent.click(screen.getByRole('button', { name: 'Sources' }));
   const card = screen.getByRole('article');
   expect(card).toHaveTextContent('2018 B.C.E. · secular chronology–1843 B.C.E.');
   expect(card).toHaveTextContent('alternative dating · 2016 B.C.E. · JW chronology');
   expect(card).toHaveTextContent('alternative dating · 2015 B.C.E. · secular chronology');
   expect(card).toHaveTextContent('1951–1943 B.C.E. · secular chronology');
   for (const date of ['2018 B.C.E.', '1843 B.C.E.', '2016 B.C.E.', '2015 B.C.E.', '1951–1943 B.C.E.']) {
      expect(card.textContent!.split(date)).toHaveLength(2);
   }
});

it('fits a wide tree below the ordinary zoom floor and resumes at the floor on zoom in', async () => {
   const [parent, child] = people.people;
   const siblings = Array.from({ length: 190 }, (_, i) => ({ ...child, id: 's' + i }));
   mockTimelineFetch({ override: { 'all/people.json': { people: [parent, ...siblings] } } });
   renderView('sel=abraham');
   fireEvent.click(await screen.findByRole('button', { name: 'Whole tree' }));
   expect(parseInt(screen.getByLabelText('Zoom level').textContent!)).toBeLessThan(8);
   fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
   expect(screen.getByText('8%')).toBeVisible();
   const chart = screen.getByRole('group', { name: /Abraham/ });
   fireEvent.wheel(chart, { deltaY: 100 });
   expect(screen.getByText('8%')).toBeVisible();
});

it('names the zoom level output, on desktop and in the floating phone tools', async () => {
   mockTimelineFetch();
   renderView('sel=paul');
   expect(await screen.findByRole('status', { name: 'Zoom level' })).toHaveTextContent('100%');
   cleanup();
   mockPhone();
   renderView('sel=paul');
   expect(await screen.findByRole('status', { name: 'Zoom level' })).toHaveTextContent('100%');
});

it('a tablet or touch laptop (coarse pointer, wider than a phone) gets the phone tree tools, not the desktop bar', async () => {
   const matching = new Set([ '(width < 900px)', '(max-width: 760px), (pointer: coarse)' ]);
   vi.stubGlobal('matchMedia', (query: string) => ({
      matches: matching.has(query), media: query, addEventListener: () => undefined, removeEventListener: () => undefined,
   }));
   mockTimelineFetch();
   const { container } = renderView('sel=paul');
   await screen.findByRole('group', { name: /Paul/ });
   expect(container.querySelector('.gen-tools')).not.toBeNull();
   expect(container.querySelector('.gen-viewbar')).toBeNull();
});

it('phone: every drawn name and pill count is 12px on screen, 11px below 75%; the overview declutters pill counts', async () => {
   mockPhone();
   mockTimelineFetch();
   renderView('sel=paul');
   const svg = await screen.findByRole('group', { name: /Paul/ });
   const k = () => Number(/scale\((\S+)\)/.exec(svg.querySelector('g')!.getAttribute('transform')!)![1]);
   const sizes = (selector: string) => [ ...svg.querySelectorAll(selector) ].map(text => Number(text.getAttribute('font-size')) * k());
   const zoomOut = screen.getByRole('button', { name: 'Zoom out' });
   let overview = false;
   for (let i = 0; i < 12; i++) {
      // Below 75% the rows are under 21px apart: names 11px there (design I3, an overview choice); stubs stay 11px at
      // every zoom (Codex round 2 #4: not 10px).
      for (const size of sizes('.gen-person text, .gen-pill text')) expect(size).toBeCloseTo(k() < 0.75 ? 11 : 12, 6);
      for (const size of sizes('.gen-stub text')) expect(size).toBeCloseTo(11, 6);
      if (28 * k() < 13.2) {
         expect(svg.querySelectorAll('.gen-pill text')).toHaveLength(0);
         expect(svg.querySelectorAll('.gen-person.gen-lit text').length).toBeGreaterThan(1);
         overview = true;
      }
      if ((zoomOut as HTMLButtonElement).disabled) break;
      fireEvent.click(zoomOut);
   }
   // Far enough out, the other labels yield rather than going under 11px or overlapping.
   expect(overview).toBe(true);
});

it('phone: an overview pill stays on its child row when its count text is hidden', () => {
   mockPhone();
   const person = people.people[0];
   const nodes = [{ id: person.id, person, x: 400, y: 600, row: 20, lane: 0, onTimeline: true, lit: true }];
   const pill = { id: 'hidden', x: 360, y: 586, w: 60, label: '+1', kind: 'hidden', run: ['other'],
      title: 'Side run', child: person.id, parent: 'root', dash: 'none', side: true } as const;
   const { container } = render(<TreeCanvas layout={{ width: 800, height: 900, colW: 104, rowH: 28, nodes, links: [],
      pills: [{ ...pill, run: [...pill.run] }], runs: [], spouses: [] }}
      selected={person.id} name="Selected" summary="Phone overview" select={vi.fn()} toggleRun={vi.fn()} />);
   for (let i = 0; i < 5; i++) fireEvent.click(screen.getByRole('button', { name: 'Zoom out' }));
   expect(container.querySelector('.gen-pill text')).toBeNull();
   const rect = container.querySelector('.gen-pill rect')!;
   expect(rect).not.toBeNull();
   expect(Number(rect.getAttribute('y')) + Number(rect.getAttribute('height')) / 2).toBe(586);
});

it('updates the live transform without rerouting and refreshes the coverage on release', () => {
   vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      return this.classList.contains('gen-viewport') ? new DOMRect(0, 0, 320, 240) : new DOMRect();
   });
   const nodes = [600, 1350].map((x, i) => ({
      id: 'preview-' + i, person: { ...people.people[0], name: { en: 'Preview ' + i } },
      row: 0, lane: i, x, y: 650, onTimeline: true, lit: false,
   }));
   const { container } = render(<TreeCanvas layout={{ width: 2000, height: 1600, colW: 220, rowH: 100,
      nodes, links: [], pills: [], runs: [], spouses: [] }} selected="preview-0" name="Preview 0" summary="Preview tree"
      select={vi.fn()} toggleRun={vi.fn()} />);
   const viewport = container.querySelector('.gen-viewport')!, layer = viewport.querySelector('[data-tree-drawing]')!;
   const start = layer.getAttribute('transform');
   expect(within(layer as unknown as HTMLElement).queryByText('Preview 1', { selector: 'title' })).toBeNull();
   fireEvent.pointerDown(viewport, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 160, clientY: 120 });
   fireEvent.pointerMove(window, { pointerId: 1, clientX: 130, clientY: 120 });
   expect(layer.getAttribute('transform')).not.toBe(start);
   fireEvent.pointerMove(window, { pointerId: 1, clientX: -590, clientY: 120 });
   expect(within(layer as unknown as HTMLElement).queryByText('Preview 1', { selector: 'title' })).toBeNull();
   const preview = layer.getAttribute('transform');
   fireEvent.pointerUp(window, { pointerId: 1, clientX: -590, clientY: 120 });
   expect(layer.getAttribute('transform')).toBe(preview);
   expect(within(layer as unknown as HTMLElement).getByText('Preview 1', { selector: 'title' })).toBeInTheDocument();
});

it('works out the opening view once, not again on a re-render (review I-1)', () => {
   vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      return this.classList.contains('gen-viewport') ? new DOMRect(0, 0, 320, 240) : new DOMRect();
   });
   const nodes = [ 100, 400 ].map((x, i) => ({
      id: 'once-' + i, person: { ...people.people[0], name: { en: 'Once ' + i } }, row: i, lane: i, x, y: 26 + i * 30, onTimeline: true, lit: true,
   }));
   const layout = { width: 800, height: 120, colW: 150, rowH: 30, nodes, links: [], pills: [], runs: [], spouses: [] };
   const props = { layout, selected: 'once-1', name: 'Once 1', summary: 'Once', toggleRun: vi.fn() };
   const { rerender } = render(<TreeCanvas {...props} select={vi.fn()} />);
   const calls = vi.mocked(openView).mock.calls.length;
   rerender(<TreeCanvas {...props} select={vi.fn()} />);
   rerender(<TreeCanvas {...props} select={vi.fn()} />);
   expect(vi.mocked(openView).mock.calls.length).toBe(calls);
});

it('the overview keeps the selected and highlighted names, not side figures', () => {
   vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      return this.classList.contains('gen-viewport') ? new DOMRect(0, 0, 700, 500) : new DOMRect();
   });
   const node = (id: string, row: number, y: number) => ({ id, person: { ...people.people[0], name: { en: 'Name ' + id } }, row, lane: 0,
      x: 100, y, onTimeline: true, lit: true });
   const nodes = [ node('a', 0, 26), node('b', 1, 29), node('c', 2, 32), node('d', 3, 600), { ...node('off', 4, 630), lit: false } ];
   render(<TreeCanvas layout={{ width: 800, height: 2000, colW: 150, rowH: 30, nodes, links: [], pills: [], runs: [], spouses: [] }}
      selected="d" name="Name d" summary="Overview" select={vi.fn()} toggleRun={vi.fn()} />);
   for (let i = 0; i < 4; i++) fireEvent.click(screen.getByRole('button', { name: 'Zoom out' }));
   expect(parseInt(document.querySelector('.gen-zoom')!.textContent!)).toBeLessThan(60);
   const names = [ ...document.querySelectorAll('.gen-person text') ].map(text => text.textContent);
   expect(names).toEqual(expect.arrayContaining([ 'Name a', 'Name c', 'Name d' ]));
   expect(names).not.toContain('Name off');
});

it('flips an endpoint label to clear the selected label without overlapping', () => {
   vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      return this.classList.contains('gen-viewport') ? new DOMRect(0, 0, 700, 500) : new DOMRect();
   });
   const node = (id: string, row: number, y: number) => ({ id, person: { ...people.people[0], name: { en: 'Name ' + id } }, row, lane: 0,
      x: 100, y, onTimeline: true, lit: true });
   // D is selected and last, A first. The default right-hand label for A would overlap D.
   const nodes = [ node('a', 0, 625), node('b', 1, 660), node('d', 3, 600) ];
   render(<TreeCanvas layout={{ width: 800, height: 2000, colW: 150, rowH: 30, nodes, links: [], pills: [], runs: [], spouses: [] }}
      selected="d" name="Name d" summary="Overview" select={vi.fn()} toggleRun={vi.fn()} />);
   for (let i = 0; i < 4; i++) fireEvent.click(screen.getByRole('button', { name: 'Zoom out' }));
   expect(parseInt(document.querySelector('.gen-zoom')!.textContent!)).toBeLessThan(60);
   const names = [ ...document.querySelectorAll('.gen-person text') ].map(text => text.textContent);
   expect(names).toEqual([ 'Name a', 'Name b', 'Name d' ]);
   expect(screen.getByText('Name d', { selector: 'text' })).toHaveAttribute('text-anchor', 'start');
   expect(screen.getByText('Name a', { selector: 'text' })).toHaveAttribute('text-anchor', 'end');
});

it('tries short names for unhighlighted dots and flips to the left when needed', () => {
   const node = (id: string, x: number, y: number, lit: boolean) => ({
      id, x, y, row: y / 28, lane: x / 104, lit, onTimeline: true,
      person: { ...people.people[0], name: { en: 'Alexander (with a long name)' }, short: { en: id } },
   });
   const nodes = [node('Alex', 100, 28, false), node('a-dot', 170, 28, false),
      node('Lex', 100, 56, true), node('b-dot', 125, 56, false), node('selected', 100, 84, true)];
   render(<TreeCanvas layout={{ width: 800, height: 140, colW: 104, rowH: 28, nodes, links: [], pills: [], runs: [], spouses: [] }}
      selected="selected" name="Selected" summary="Short names" select={vi.fn()} toggleRun={vi.fn()} />);
   expect(screen.getByText('Alex', { selector: 'text' })).toHaveAttribute('text-anchor', 'start');
   expect(screen.getByText('Lex', { selector: 'text' })).toHaveAttribute('text-anchor', 'end');
});

it('closes only the union of the merged pill activated from the canvas', async () => {
   const base = { ...people.people[0], parents: [], ancestors: [], children: [], descendants: [], spouses: [] };
   const p = (id: string, parents: string[], importance: 'major' | 'minor' = 'major') => ({
      ...base, id, name: { en: id }, importance, parents: parents.map(person => ({ ...people.people[0].parents[0], person })),
   });
   const family = [p('Root', []), p('First', ['Root'], 'minor'), p('Second', ['Root'], 'minor'),
      p('OtherRun', ['Root'], 'minor'), p('Child', ['First', 'Second']), p('Cousin', ['OtherRun']), p('Grand', ['Child'])];
   mockTimelineFetch({ override: { 'all/people.json': { people: family }, 'all/people-minor.json': { people: [] } } });
   // Selected below Child: Child's parents are hidden (the selected person's own would always show, review #3).
   renderView('sel=Grand');
   fireEvent.click(await screen.findByRole('button', { name: /^More filters/ }));
   fireEvent.click(screen.getByRole('button', { name: 'Main only' }));
   const chart = within(screen.getByRole('group', { name: /Family tree for Grand/ }));
   const merged = chart.getByRole('button', { name: /Root → Child.*via First.*via Second/ });
   expect(merged.querySelector('title')?.textContent).toBe(merged.getAttribute('aria-label'));
   // One number, the people hidden (review #5); the runs are named in its card, which opens on Enter.
   expect(merged.querySelector('text')).toHaveTextContent(/^\+2$/);
   fireEvent.keyDown(merged, { key: 'Enter' });
   let card = screen.getByRole('dialog', { name: 'Hidden generations above Child' });
   expect(within(card).getAllByRole('listitem').map(li => li.textContent)).toEqual([
      expect.stringMatching(/^Root → Child · 1 hidden generation · via First/), expect.stringMatching(/^Root → Child · 1 hidden generation · via Second/)]);
   // Each action names its run (Codex review 6).
   expect(within(card).getByRole('button', { name: /^Show Root → Child · 1 hidden generation · via First/ })).toHaveFocus();
   fireEvent.keyDown(document, { key: 'Escape' });
   expect(screen.queryByRole('dialog')).toBeNull();
   expect(merged).toHaveFocus();
   fireEvent.click(merged);
   fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Show all · 2 people' }));
   expect(screen.queryByRole('dialog')).toBeNull();
   // Once the new tree is drawn, focus is on the marker now above Child (its "−1"), not lost with the old one.
   expect(chart.getByRole('button', { name: /Root → Child.*−1.*via First.*via Second/ })).toHaveFocus();
   fireEvent.click(chart.getByRole('button', { name: /Root → Cousin.*hidden generation/ }));
   for (const id of ['First', 'Second', 'OtherRun']) expect(chart.getByText(id, { selector: 'title' })).toBeInTheDocument();
   fireEvent.click(chart.getByRole('button', { name: /Root → Child.*−1.*via First.*via Second/ }));
   card = screen.getByRole('dialog', { name: 'Opened generations above Child' });
   fireEvent.click(within(card).getByRole('button', { name: 'Close all · 2 people' }));
   for (const id of ['First', 'Second']) expect(chart.queryByText(id, { selector: 'title' })).toBeNull();
   expect(chart.getByText('OtherRun', { selector: 'title' })).toBeInTheDocument();
});

it('the card gives focus back to the marker of the same run and kind after each action (Codex round 2 #6)', async () => {
   const base = { ...people.people[0], parents: [], ancestors: [], children: [], descendants: [], spouses: [] };
   const p = (id: string, parents: string[], importance: 'major' | 'minor' = 'major') => ({
      ...base, id, name: { en: id }, importance, parents: parents.map(person => ({ ...people.people[0].parents[0], person })),
   });
   const family = [p('Root', []), p('First', ['Root'], 'minor'), p('Second', ['Root'], 'minor'),
      p('Child', ['First', 'Second']), p('Grand', ['Child'])];
   mockTimelineFetch({ override: { 'all/people.json': { people: family }, 'all/people-minor.json': { people: [] } } });
   renderView('sel=Grand');
   fireEvent.click(await screen.findByRole('button', { name: /^More filters/ }));
   fireEvent.click(screen.getByRole('button', { name: 'Main only' }));
   const chart = within(screen.getByRole('group', { name: /Family tree for Grand/ }));
   const focusedName = () => (document.activeElement as Element | null)?.getAttribute('aria-label') ?? '';
   // One run opened from the card: focus on its "−1", not on the other run's marker.
   fireEvent.keyDown(chart.getByRole('button', { name: /Root → Child.*via First.*via Second/ }), { key: 'Enter' });
   let card = screen.getByRole('dialog', { name: 'Hidden generations above Child' });
   fireEvent.click(within(card).getByRole('button', { name: /^Show Root → Child · 1 hidden generation · via First/ }));
   expect(screen.queryByRole('dialog')).toBeNull();
   expect(focusedName()).toMatch(/−1.*via First/);
   expect(focusedName()).not.toMatch(/via Second/);
   // The second run opened from its own marker; both close from the card of the "−1" that now stands for both.
   fireEvent.click(chart.getByRole('button', { name: /^(?!.*−1).*Root → Child.*via Second/ }));
   fireEvent.click(chart.getByRole('button', { name: /Root → Child.*−1.*via First.*via Second/ }));
   card = screen.getByRole('dialog', { name: 'Opened generations above Child' });
   expect(within(card).getByRole('button', { name: /^Close Root → Child .*via First/ })).toHaveFocus();
   // A click outside closes it and leaves the focus alone; Escape closes it and gives the focus back to its marker.
   fireEvent.pointerDown(document.body);
   expect(screen.queryByRole('dialog')).toBeNull();
   const both = chart.getByRole('button', { name: /Root → Child.*−1.*via First.*via Second/ });
   fireEvent.keyDown(both, { key: 'Enter' });
   fireEvent.keyDown(document, { key: 'Escape' });
   expect(screen.queryByRole('dialog')).toBeNull();
   expect(both).toHaveFocus();
   // One run closed from the card: focus on the marker that hides it again.
   fireEvent.keyDown(both, { key: 'Enter' });
   card = screen.getByRole('dialog', { name: 'Opened generations above Child' });
   fireEvent.click(within(card).getByRole('button', { name: /^Close Root → Child .*via Second/ }));
   expect(focusedName()).toMatch(/via Second/);
   expect(focusedName()).not.toMatch(/−1|via First/);
   // Both bulk actions: focus on the marker of the other kind for the same runs.
   fireEvent.click(chart.getByRole('button', { name: /^(?!.*−1).*Root → Child.*via Second/ }));
   fireEvent.keyDown(chart.getByRole('button', { name: /Root → Child.*−1.*via First.*via Second/ }), { key: 'Enter' });
   fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close all · 2 people' }));
   expect(focusedName()).toMatch(/^(?!.*−1).*Root → Child.*via First.*via Second/);
   fireEvent.keyDown(document.activeElement!, { key: 'Enter' });
   fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Show all · 2 people' }));
   expect(focusedName()).toMatch(/Root → Child.*−1.*via First.*via Second/);
});

function stubNode(id: string, lane: number, x: number, row: number, italian = id) {
   return {
      id, x, row, lane, y: 26 + row * 28, onTimeline: true, lit: true,
      person: { ...people.people[0], name: { en: id, it: italian }, short: { en: id, it: italian },
         sex: id === 'Rahab' ? 'female' as const : 'male' as const },
   };
}

// A short bend gets a stroke unless it crosses the highlighted trunk.
// Keep the original obstruction and put the trunk between the same ends.
const trunk = [stubNode('Ancestor', 1, 260, 0), stubNode('Descendant', 1, 260, 2)];
const obstructingDot = { ...stubNode('Bystander', 2, 350, 0), y: 40, lit: false };

it('draws reciprocal named stubs for a highlighted long link and uses the person selection action', () => {
   const nodes = [stubNode('Rahab', 4, 570, 0), stubNode('Boaz', 0, 130, 1), obstructingDot, ...trunk];
   const select = vi.fn();
   const { container } = render(<TreeCanvas layout={{ width: 800, height: 140, colW: 110, rowH: 28, nodes,
      links: [{ from: 'Rahab', to: 'Boaz', kind: 'blood', via: 'parent', hiddenCount: 0, dash: 'none', lit: true }],
      pills: [], runs: [], spouses: [] }} selected="Boaz" name="Boaz" summary="Named stubs" select={select} toggleRun={vi.fn()} />);
   const paths = [...container.querySelectorAll('.gen-stub.gen-lit path')];
   expect(paths).toHaveLength(2);
   expect(container.querySelector('.gen-link.gen-faint[data-preview-link]')?.getAttribute('d')).toContain('C');
   for (const p of paths) {
      // A stub's own stem (review #7): solid, never the legal dash, with an open ring at its end.
      expect(p).not.toHaveAttribute('stroke-dasharray');
      expect(p).toHaveClass('gen-stub-stem');
      const tip = p.parentElement!.querySelector('circle.gen-stub-tip')!;
      const d = p.getAttribute('d')!;
      expect(d).toContain('C');
      const coordinates = d.match(/-?[\d.]+/g)!.map(Number);
      const [x, y] = coordinates, [a, b] = coordinates.slice(-2);
      expect(Math.hypot(a - x, b - y)).toBeCloseTo(24);
      // The ring sits on the curve's end, not on its last control point (Codex review 2).
      expect(Number(tip.getAttribute('cx'))).toBeCloseTo(a, 6);
      expect(Number(tip.getAttribute('cy'))).toBeCloseTo(b, 6);
   }
   fireEvent.keyDown(screen.getByRole('button', { name: 'Mother of Boaz: Rahab' }), { key: 'Enter' });
   fireEvent.click(screen.getByRole('button', { name: 'Child of Rahab: Boaz' }));
   expect(select.mock.calls).toEqual([['Rahab', 'stub'], ['Boaz', 'stub']]);
   expect(screen.getByRole('region', { name: /^Family tree$/ })).toHaveFocus();
   for (const stub of container.querySelectorAll('.gen-stub')) {
      expect(stub).toHaveAttribute('tabindex', '-1');
      expect(stub.querySelector('title')?.textContent).toBe(stub.getAttribute('aria-label'));
      expect(stub.querySelector('text')?.textContent).toMatch(/^[↗↖↙↘] (Rahab|Boaz)$/);
   }
});

it.each([
   ['en', 'Terah', 'Reuben', 4, 'blood', ['Ancestor of Reuben: Terah', 'Descendant of Terah: Reuben']],
   ['en', 'Joseph', 'Jesus', 0, 'legal', ['Legal father of Jesus: Joseph', 'Child of Joseph: Jesus · By law']],
   ['it', 'Joseph', 'Jesus', 0, 'legal', ['Padre legale di Gesù: Giuseppe', 'Figlio o figlia di Giuseppe: Gesù · Per legge']],
] as const)('uses %s wording for the relationship between %s and %s', (locale, from, to, hiddenCount, kind, titles) => {
   const nodes = [stubNode(from, 4, 570, 0, from === 'Joseph' ? 'Giuseppe' : from),
      stubNode(to, 0, 130, 1, to === 'Jesus' ? 'Gesù' : to), obstructingDot, ...trunk];
   setLocale(locale);
   try {
      render(<TreeCanvas layout={{ width: 800, height: 140, colW: 110, rowH: 28, nodes,
         links: [{ from, to, kind, via: 'parent', hiddenCount, dash: 'none', lit: true }],
         pills: [], runs: [], spouses: [] }} selected={to} name={to} summary="Named stubs" select={vi.fn()} toggleRun={vi.fn()} />);
      for (const title of titles) {
         const stub = screen.getByRole('button', { name: title });
         expect(stub.querySelector('title')?.textContent).toBe(title);
      }
   } finally {
      cleanup();
      setLocale('en');
   }
});

it('starts on descendants for a person with no recorded ancestors and keeps a direction the student chose (review #3)', async () => {
   const base = { ...people.people[0], parents: [], ancestors: [], children: [], descendants: [], spouses: [] };
   const link = (person: string) => ({ ...people.people[0].parents[0], person });
   const family = [
      { ...base, id: 'root', name: { en: 'Root' }, children: [ link('kid') ] },
      { ...base, id: 'kid', name: { en: 'Kid' }, parents: [ link('root') ], children: [ link('grandkid') ] },
      { ...base, id: 'grandkid', name: { en: 'Grandkid' }, parents: [ link('kid') ] },
   ];
   mockTimelineFetch({ override: { 'all/people.json': { people: family }, 'all/people-minor.json': { people: [] } } });
   renderView('sel=root');
   expect(await screen.findByText('All recorded descendants are highlighted.')).toBeVisible();
   expect(screen.getByRole('button', { name: 'Descendants' })).toHaveAttribute('aria-pressed', 'true');
   fireEvent.change(screen.getByRole('combobox', { name: 'Selected' }), { target: { value: 'grandkid' } });
   expect(await screen.findByText('All recorded ancestors are highlighted.')).toBeVisible();
   fireEvent.click(screen.getByRole('button', { name: 'Both' }));
   fireEvent.change(screen.getByRole('combobox', { name: 'Selected' }), { target: { value: 'root' } });
   expect(await screen.findByText('Recorded ancestors and descendants are highlighted.')).toBeVisible();
});

it('lists the family before the research line, with no importance grade and readable unknown dates (review #13, #15)', async () => {
   mockTimelineFetch();
   renderView('sel=obed');
   const panel = await screen.findByRole('region', { name: 'Selected' });
   expect(within(panel).getByText('Dates not known')).toBeVisible();
   expect(within(panel).queryByText(/^\?/)).toBeNull();
   expect(within(panel).queryByText(/Secondary|Minor|Main/)).toBeNull();
   const research = await within(panel).findByText('Our research: nothing on Obed yet.');
   const parents = within(panel).getByText('Child or descendant of');
   const children = within(panel).getByText('Children and descendants');
   expect(parents.compareDocumentPosition(research) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
   expect(children.compareDocumentPosition(research) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it('lists everyone in the person select and finds a person filtered out of the tree (review #14)', async () => {
   mockTimelineFetch();
   renderView('sel=paul');
   const select = await screen.findByRole('combobox', { name: 'Selected' });
   fireEvent.click(screen.getByRole('button', { name: /^More filters/ }));
   fireEvent.click(screen.getByRole('button', { name: 'Main only' }));
   // Every person loaded, whatever the level, in name order.
   const names = within(select).getAllByRole('option').map(o => o.textContent);
   expect(names).toHaveLength(people.people.length + 4);
   expect(names).toEqual([ ...names ].sort((a, b) => a!.localeCompare(b!)));
   // The site search's combobox (VerseSearch): a list while the field has focus and text, arrows, Enter, Escape.
   const search = screen.getByRole('combobox', { name: 'Find a person' });
   expect(search).toHaveAttribute('aria-expanded', 'false');
   search.focus();
   fireEvent.change(search, { target: { value: 'mahl' } });
   expect(search).toHaveAttribute('aria-expanded', 'true');
   const listbox = screen.getByRole('listbox', { name: 'Find a person' });
   expect(search).toHaveAttribute('aria-activedescendant', within(listbox).getByRole('option', { name: 'Mahlon' }).id);
   fireEvent.click(within(listbox).getByRole('option', { name: 'Mahlon' }));
   expect(window.location.search).toContain('sel=mahlon');
   expect(search).toHaveValue('');
   expect(search).toHaveFocus();
   fireEvent.change(search, { target: { value: 'obe' } });
   fireEvent.keyDown(search, { key: 'Enter' });
   expect(window.location.search).toContain('sel=obed');
   // Arrow keys move the active option and wrap; Escape clears the field and closes the list.
   fireEvent.change(search, { target: { value: 'a' } });
   const options = within(screen.getByRole('listbox', { name: 'Find a person' })).getAllByRole('option');
   expect(options.length).toBeGreaterThan(1);
   fireEvent.keyDown(search, { key: 'ArrowDown' });
   expect(search).toHaveAttribute('aria-activedescendant', options[1].id);
   fireEvent.keyDown(search, { key: 'ArrowUp' });
   fireEvent.keyDown(search, { key: 'ArrowUp' });
   expect(search).toHaveAttribute('aria-activedescendant', options.at(-1)!.id);
   fireEvent.keyDown(search, { key: 'Escape' });
   expect(search).toHaveValue('');
   expect(search).toHaveAttribute('aria-expanded', 'false');
   // Focus leaving the field closes the list and keeps the text.
   fireEvent.change(search, { target: { value: 'zzz' } });
   expect(screen.getAllByText('No name matches.').length).toBeGreaterThan(0);
   fireEvent.blur(search);
   expect(search).toHaveAttribute('aria-expanded', 'false');
   expect(search).toHaveValue('zzz');
});

it('tells apart people the search finds with the same name and passage, and keeps the active one in view', async () => {
   const base = { ...people.people[0], parents: [], ancestors: [], children: [], descendants: [], spouses: [], roles: [],
      born: undefined, died: undefined, importance: 'minor' as const, refs: [[13012019, 13012020]] };
   const twins = [{ ...base, id: 'twin-a', name: { en: 'Twin (head of a thousand)' } }, { ...base, id: 'twin-b', name: { en: 'Twin (head of a thousand)' } }];
   mockTimelineFetch({ override: { 'all/people-minor.json': { people: twins } } });
   const scrolled = vi.fn(), original = Element.prototype.scrollIntoView;
   Element.prototype.scrollIntoView = scrolled;
   onTestFinished(() => { Element.prototype.scrollIntoView = original; });
   renderView('sel=paul');
   const search = await screen.findByRole('combobox', { name: 'Find a person' });
   search.focus();
   fireEvent.change(search, { target: { value: 'twin' } });
   const labels = within(screen.getByRole('listbox', { name: 'Find a person' })).getAllByRole('option').map(o => o.textContent);
   // The passage once, then which of them (Codex round 2: the two Jozabads of 1 Chronicles 12:20).
   expect(labels).toHaveLength(2);
   expect(new Set(labels).size).toBe(2);
   for (const label of labels) expect(label!.match(/12:19/g)).toHaveLength(1);
   expect(labels.map(label => label!.replace(/.* · /, ''))).toEqual(['no. 1', 'no. 2']);
   scrolled.mockClear();
   fireEvent.keyDown(search, { key: 'ArrowDown' });
   expect(scrolled).toHaveBeenCalledWith({ block: 'nearest' });
});

it('tells two Marys apart in the search as in the tree: by the husband, not by a probable father', async () => {
   const [father, husband] = people.people;
   const base = { ...father, name: { en: 'Mary' }, sex: 'female' as const, parents: [], ancestors: [], children: [], descendants: [], spouses: [],
      born: undefined, died: undefined, importance: 'minor' as const };
   const link = { person: father.id, kind: 'blood' as const, confidence: 'low' as const, label: { en: 'probable father' } };
   const two = [{ ...base, id: 'mary-a', parents: [link], spouses: [husband.id] }, { ...base, id: 'mary-b', roles: [] }];
   mockTimelineFetch({ override: { 'all/people-minor.json': { people: two } } });
   renderView('sel=paul');
   const search = await screen.findByRole('combobox', { name: 'Find a person' });
   search.focus();
   fireEvent.change(search, { target: { value: 'mary' } });
   const labels = within(screen.getByRole('listbox', { name: 'Find a person' })).getAllByRole('option').map(o => o.textContent);
   expect(labels).toContain('Mary · wife of ' + husband.name.en);
   expect(labels.join()).not.toContain('daughter of');
});

it('keys every mark the tree draws, each with a drawn sample (review #4), and says a row is a step (review #6)', async () => {
   mockTimelineFetch();
   renderView('sel=paul');
   await screen.findByRole('group', { name: /Paul/ });
   const legend = document.querySelector<HTMLElement>('.gen-legend')!;
   for (const text of ['Selected person', 'Highlighted line (Light up)', 'Child by blood', 'Child by law', 'Thin line', 'Marriage',
      'Man, or sex not recorded', 'Woman (hollow dot)', 'Relative outside the box', 'Number on a line: people hidden in that stretch']) {
      expect(within(legend).getByText(new RegExp('^' + text.replace(/[()]/g, '\\$&')))).toBeVisible();
   }
   const entries = legend.querySelectorAll(':scope > span');
   expect(entries).toHaveLength(12);
   for (const entry of entries) expect(entry.querySelector('svg')?.childElementCount).toBeGreaterThan(0);
   expect(screen.getByText(/^One row per step, from top to bottom/)).toBeVisible();
});

it.each(['en', 'it'] as const)('counts only hidden spouses and selects the first hidden one in %s', locale => {
   const select = vi.fn();
   const target = stubNode('A', 1, 500, 3);
   const peers = ['X', 'Second spouse', 'Third spouse name'].map((id, i) =>
      ({ ...stubNode(id, 12 + i, 1800 + 104 * i, 3, ['X', 'Seconda', 'Terza'][i]), lit: false }));
   target.person = { ...target.person, spouses: peers.map(p => p.id) };
   const nodes = [target, ...peers, ...[2, 3, 4].map(row => stubNode('Neighbour' + row, 2, 574, row))];
   const spouses = peers.map(p => ({ a: target.id, b: p.id }));
   setLocale(locale);
   try {
      const { container } = render(<TreeCanvas layout={{ width: 2400, height: 300, colW: 104, rowH: 28, nodes,
         links: [], pills: [], runs: [], spouses }} selected="A" name="A" summary="Spouses" select={select} toggleRun={vi.fn()} />);
      const stub = container.querySelector('.gen-stub')!;
      expect(stub.querySelector('text')).toHaveTextContent('= X +2 →');
      // The relation, then the drawn name and count, then the two not drawn.
      const named = locale === 'en' ? 'Spouses of A: X +2 (Second spouse, Third spouse name)' : 'Coniugi di A: X +2 (Seconda, Terza)';
      expect(stub.querySelector('title')?.textContent).toBe(named);
      expect(stub).toHaveAttribute('aria-label', named);
      fireEvent.click(within(stub.querySelector('text') as unknown as HTMLElement).getByText(/\+2/));
      expect(select).toHaveBeenCalledWith('Second spouse', 'stub');
   } finally {
      cleanup();
      setLocale('en');
   }
});

it.each([
   // Plural, after both parents, although one name is drawn and one is in brackets.
   ['en', ['Adam', 'Eve the mother of all living'], '↗ Adam, 1 more', 'Parents of Abel: Adam, 1 more (Eve the mother of all living)'],
   ['it', ['Adamo', 'Eva la madre di tutti i viventi'], '↗ Adamo, altro 1', 'Genitori di Abele: Adamo, altro 1 (Eva la madre di tutti i viventi)'],
   // Both are drawn, but a full name breaks the drawn text up: that comes first as it is (WCAG 2.5.3).
   ['en', ['Adam (the first man)', 'Eve'], '↗ Adam, Eve', 'Parents of Abel: Adam, Eve (Adam (the first man), Eve)'],
   ['it', ['Adamo (il primo uomo)', 'Eva'], '↗ Adamo, Eva', 'Genitori di Abele: Adamo, Eva (Adamo (il primo uomo), Eva)'],
] as const)('names a two-parent stub in %s by relation and drawn text, then the others or the full names: %s', (locale, names, drawn, named) => {
   const target = stubNode('Abel', 1, 500, 3, 'Abele');
   const peers = names.map((id, i) => {
      const node = stubNode(id, 12 + i, 1800 + 104 * i, 1);
      return { ...node, lit: false, person: { ...node.person, short: null } };
   });
   const nodes = [target, ...peers, ...[2, 3, 4].map(row => stubNode('Neighbour' + row, 2, 574, row)),
      ...[1, 2, 3, 4].map(row => stubNode('Left' + row, 0, 420, row))];
   const links = peers.map(p => ({ from: p.id, to: target.id, kind: 'blood' as const, via: 'parent' as const,
      hiddenCount: 0, dash: 'none', lit: false }));
   setLocale(locale);
   try {
      const { container } = render(<TreeCanvas layout={{ width: 2400, height: 300, colW: 104, rowH: 28, nodes, links,
         pills: [], runs: [], spouses: [] }} selected="Abel" name="Abel" summary="Parents" select={vi.fn()} toggleRun={vi.fn()} />);
      const stub = container.querySelector('.gen-stub')!;
      expect(stub.querySelector('text')).toHaveTextContent(drawn);
      expect(stub.querySelector('title')?.textContent).toBe(named);
      expect(stub).toHaveAttribute('aria-label', named);
   } finally {
      cleanup();
      setLocale('en');
   }
});

it('says in tooltips, labels and the table which of two Adams it is, and draws it', () => {
   const target = stubNode('Abel', 1, 500, 3), near = { ...stubNode('Adam', 1, 500, 0), lit: false };
   const far = { ...stubNode('Adam', 12, 1800, 0), id: 'father', lit: false };
   const names = new Map([['Adam', 'Adam (son of Enosh)'], ['father', 'Adam (the first man)']]);
   const { container } = render(<TreeCanvas layout={{ width: 2400, height: 300, colW: 104, rowH: 28, nodes: [target, near, far], names,
      links: [{ from: 'father', to: 'Abel', kind: 'blood', via: 'parent', hiddenCount: 0, dash: 'none', lit: false }],
      pills: [], runs: [], spouses: [] }} selected="Abel" name="Abel" summary="Parents" select={vi.fn()} toggleRun={vi.fn()} />);
   const stub = container.querySelector('.gen-stub')!;
   expect(stub).toHaveAttribute('aria-label', 'Father of Abel: Adam (the first man)');
   expect([...stub.querySelectorAll('text')].map(text => text.textContent).join('')).toMatch(/Adam \(the first man\)$/);
   expect(container.querySelector('[data-person="Adam"] title')?.textContent).toBe('Adam (son of Enosh)');
   fireEvent.click(screen.getByRole('button', { name: 'Show as a table' }));
   expect(screen.getByRole('table')).toHaveTextContent('Adam (the first man)');
});

it('draws the line that tells two Adams apart no larger than their name when zoomed out', () => {
   // The name on the left leaves the first Adam no room for one long line.
   const nodes = [stubNode('Abel', 1, 500, 3), ...[['Mahalalel', 410], ['Adam', 500], ['Adam', 590]].map(([name, x], i) =>
      ({ ...stubNode(String(name), i, Number(x), 0), id: `${name} ${i}`, lit: false }))];
   const names = new Map([['Adam 1', 'Adam (son of Enosh)'], ['Adam 2', 'Adam (the first man)']]);
   const { container } = render(<TreeCanvas layout={{ width: 2400, height: 300, colW: 104, rowH: 28, nodes, names, links: [],
      pills: [], runs: [], spouses: [] }} selected="Abel" name="Abel" summary="Parents" select={vi.fn()} toggleRun={vi.fn()} />);
   fireEvent.click(screen.getByRole('button', { name: 'Zoom out' }));
   const [name, note] = [...container.querySelectorAll('[data-person="Adam 1"] text')];
   expect(note).toHaveTextContent('(son of Enosh)');
   expect(Number(note.getAttribute('font-size'))).toBeLessThanOrEqual(Number(name.getAttribute('font-size')));
});
