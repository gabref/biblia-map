import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { core, year } from '../../../timeline/__fixtures__/all/core';
import { people } from '../../../timeline/__fixtures__/all/people';
import { mockTimelineFetch, waitForNativeListener, watchNativeListeners } from '../../../timeline/__fixtures__/testing';
import { clearTimelineCache } from '../../../timeline/data/loader';
import { GenealogyView } from './GenealogyView';
import { TreeCanvas } from './TreeCanvas';
import { openView, treeLayout } from './treeLayout';

// openView passes through, counted: the opening view must not be worked out again on every render (review I-1).
vi.mock('./treeLayout', async importOriginal => {
   const actual = await importOriginal<typeof import('./treeLayout')>();
   return { ...actual, openView: vi.fn(actual.openView) };
});

beforeEach(clearTimelineCache);
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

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

it('centres a last-generation person at the edge of the tree (limitOffset margin, design §5.11)', async () => {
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
      const chart = await screen.findByRole('img', { name: new RegExp(`Family tree for Sibling ${id.slice(1)}\\b`) });
      const { x, y } = drawnSelection(chart);
      expect(x).toBeGreaterThanOrEqual(321 / 3);
      expect(x).toBeLessThanOrEqual(321 * 2 / 3);
      expect(y).toBeGreaterThanOrEqual(468 / 3);
      expect(y).toBeLessThanOrEqual(468 * 2 / 3);
      cleanup();
   }
});

it('shows a message instead of a blank well when the selected person has no node in the tree', () => {
   const map = new Map(people.people.map(p => [ p.id, p ]));
   const layout = treeLayout(map, { selected: 'ghost', level: 1, highlight: 'anc', open: new Set(), line: null });
   render(<TreeCanvas layout={layout} selected="ghost" name="Ghost" summary="" select={() => undefined} toggleRun={() => undefined} />);
   expect(screen.getByText('Ghost is not in the tree shown.')).toBeVisible();
   expect(screen.queryByRole('img')).toBeNull();
});

it('phone: a tap on a person opens the selection sheet, which closes the generations opened above them', async () => {
   mockPhone();
   const [ abraham, isaac ] = people.people;
   const together = { ...abraham, id: 'later', importance: 'major', name: { en: 'Later' },
      parents: [ { ...abraham.parents[0], person: 'isaac' } ], children: [], descendants: [] };
   mockTimelineFetch({ override: { 'all/people.json': { people: [ abraham, isaac, together ] } } });
   renderView('sel=later');
   // The filters live in the sheet; the tools sit inside the viewport.
   expect(await screen.findByRole('button', { name: 'Whole tree' })).toBeVisible();
   expect(screen.queryByRole('button', { name: 'Main only' })).toBeNull();
   fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
   const filters = screen.getByRole('dialog', { name: 'Filters' });
   fireEvent.click(within(filters).getByRole('button', { name: 'Main only' }));
   expect(within(filters).getByRole('button', { name: 'Hidden generations (1)' })).toBeVisible();
   fireEvent.click(within(filters).getByRole('button', { name: 'Done' }));
   expect(screen.getByRole('button', { name: 'Filters, 1 active' })).toBeVisible();

   const chart = screen.getByRole('img', { name: /Family tree for Later/ });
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
   const root = { ...plain, id: 'root', name: { en: 'Root' } };
   const hidden = Array.from({ length: 13 }, (_, i) => ({ ...plain, id: 'h' + i, importance: 'normal', name: { en: 'Hidden ' + i },
      parents: [ link('root') ] }));
   const heirs = Array.from({ length: 13 }, (_, i) => ({ ...plain, id: 'c' + i, name: { en: 'Heir ' + i }, parents: [ link('h' + i) ] }));
   mockTimelineFetch({ override: { 'all/people.json': { people: [ root, ...hidden, ...heirs ] }, 'all/people-minor.json': { people: [] } } });
   renderView('sel=root');
   fireEvent.click(await screen.findByRole('button', { name: 'Filters' }));
   const filters = screen.getByRole('dialog', { name: 'Filters' });
   fireEvent.click(within(filters).getByRole('button', { name: 'Main only' }));
   fireEvent.click(within(filters).getByRole('button', { name: 'Hidden generations (13)' }));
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
   expect(await screen.findByRole('img', { name: /Mahlon/ })).toBeVisible();
});

it('zooms with the buttons and plain wheel and restores the whole tree', async () => {
   mockTimelineFetch();
   renderView('sel=paul');
   fireEvent.click(await screen.findByRole('button', { name: 'Zoom in' }));
   expect(screen.getByText('125%')).toBeVisible();
   const svg = screen.getByRole('img', { name: /Paul/ });
   expect(fireEvent.wheel(svg, { deltaY: 100, cancelable: true })).toBe(false);
   expect(screen.getByText('100%')).toBeVisible();
   fireEvent.click(screen.getByRole('button', { name: 'Zoom out' }));
   expect(screen.getByText('80%')).toBeVisible();
   fireEvent.click(screen.getByRole('button', { name: 'Whole tree' }));
   expect(screen.getByText('100%')).toBeVisible();
});

it('lights a named line from the cases and includes unrecorded descent in the table', async () => {
   mockTimelineFetch();
   renderView('sel=paul');
   fireEvent.click(await screen.findByRole('button', { name: 'Cases to check' }));
   fireEvent.click(screen.getByRole('button', { name: /Abraham to Paul/ }));
   expect(window.location.search).toContain('line=abraham-to-paul');
   fireEvent.click(screen.getByRole('button', { name: 'Show as a table' }));
   const row = within(screen.getByRole('table')).getByRole('row', { name: /Paul.*Abraham/ });
   expect(row).toHaveTextContent(/generations.*not recorded/i);
});

it('resolves a former person id', async () => {
   mockTimelineFetch();
   renderView('sel=jeremias');
   expect(await screen.findByRole('img', { name: /Jeremiah/ })).toBeVisible();
});

it.each(['sel=missing', 'line=missing', 'line=', 'set=checked&line=abraham-to-paul&sel=jeremiah'])('shows %s as unavailable before mounting any person panel', async query => {
   const { requests } = mockTimelineFetch();
   renderView(query);
   expect(await screen.findByText(/not shown in this view/i)).toBeVisible();
   expect(screen.queryByRole('complementary')).toBeNull();
   expect(requests.some(p => p.includes('passages/'))).toBe(false);
});

it('shows the active lineage’s pending review and unverified links alongside its title', async () => {
   const line = { ...core.lineages[0], unverifiedLinks: 2 };
   mockTimelineFetch({ override: { 'all/core.json': { ...core, lineages: [line] } } });
   renderView('line=abraham-to-paul');
   const strip = (await screen.findByText('Highlighted line · Abraham to Paul')).closest<HTMLElement>('.gen-strip')!;
   expect(within(strip).getByText('to be verified')).toBeVisible();
   expect(within(strip).getByText('2 links not yet verified')).toBeVisible();
});

it('retries the minor file and shows the requested tree', async () => {
   const fail = ['all/people-minor.json'];
   const { requests } = mockTimelineFetch({ fail });
   renderView('sel=obed');
   await screen.findByRole('alert');
   fail.pop();
   fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
   expect(await screen.findByRole('img', { name: /Obed/ })).toBeVisible();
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
   const chart = await screen.findByRole('img', { name: /Family tree for Person 0/ });
   expect(chart.querySelectorAll('.gen-person').length).toBeLessThan(60);
   expect(within(chart).queryByText('Person 239')).toBeNull();
   const canvas = screen.getByRole('region', { name: 'Family tree' });
   await waitForNativeListener(listeners, canvas, 'keydown');
   act(() => { for (let i = 0; i < 145; i++) fireEvent.keyDown(canvas, { key: 'ArrowUp' }); });
   expect(within(chart).getByText('Person 239', { selector: 'text' })).toBeVisible();
   expect(within(chart).queryByText('Person 0')).toBeNull();
});

it('opens a filtered run from the chart and closes it from the name below', async () => {
   const [abraham, isaac] = people.people;
   const together = { ...abraham, id: 'later', importance: 'major', name: { en: 'Later' },
      parents: [{ ...abraham.parents[0], person: 'isaac' }], children: [], descendants: [] };
   mockTimelineFetch({ override: { 'all/people.json': { people: [abraham, isaac, together] } } });
   renderView('sel=later');
   fireEvent.click(await screen.findByRole('button', { name: 'Main only' }));
   const chart = screen.getByRole('img', { name: /Family tree for Later/ });
   fireEvent.click(within(chart).getByText('+1', { selector: 'text' }));
   expect(within(chart).getByText('Isaac', { selector: 'text' })).toBeVisible();
   expect(within(chart).getByText('−1', { selector: 'text' })).toBeVisible();
   fireEvent.doubleClick(within(chart).getByText('Later', { selector: 'text' }));
   expect(within(chart).queryByText('Isaac', { selector: 'text' })).toBeNull();
   expect(within(chart).getByText('+1', { selector: 'text' })).toBeVisible();
});

it('desktop: the hidden generations wait in a closed group under the level chips (G-1)', async () => {
   const [abraham, isaac] = people.people;
   const together = { ...abraham, id: 'later', importance: 'major', name: { en: 'Later' },
      parents: [{ ...abraham.parents[0], person: 'isaac' }], children: [], descendants: [] };
   mockTimelineFetch({ override: { 'all/people.json': { people: [abraham, isaac, together] } } });
   renderView('sel=later');
   fireEvent.click(await screen.findByRole('button', { name: 'Main only' }));
   const group = screen.getByRole('button', { name: 'Hidden generations (1)' });
   expect(group).toHaveAttribute('aria-expanded', 'false');
   expect(screen.queryByRole('button', { name: 'Abraham → Later · 1 hidden generation' })).toBeNull();
   fireEvent.click(group);
   const run = screen.getByRole('button', { name: 'Abraham → Later · 1 hidden generation' });
   run.focus();
   fireEvent.click(run);
   const chart = screen.getByRole('img', { name: /Family tree for Later/ });
   expect(within(chart).getByText('Isaac', { selector: 'text' })).toBeVisible();
   // The opened run stays in the group as its "−1" entry, which keeps the keyboard: the group never empties under the
   // focus (final review m-10, checked).
   expect(screen.getByRole('button', { name: 'Hidden generations (1)' })).toBeInTheDocument();
   expect(screen.getByRole('button', { name: 'Abraham → Later · −1' })).toHaveFocus();
});

it('keeps the gap marker clear of the hidden-generations pill when zooming a mixed run', async () => {
   const [abraham, isaac] = people.people;
   const paul = people.people.find(p => p.id === 'paul')!;
   const descendant = { ...paul, ancestors: [{ ...paul.ancestors[0], person: isaac.id }] };
   mockTimelineFetch({ override: { 'all/people.json': { people: [abraham, isaac, descendant] }, 'all/people-minor.json': { people: [] } } });
   renderView('sel=paul');
   fireEvent.click(await screen.findByRole('button', { name: 'Main only' }));
   const chart = screen.getByRole('img', { name: /Family tree for Paul/ });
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
      expect(hidden.right).toBeLessThan(gap.left);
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
   expect(screen.getByText('4%')).toBeVisible();
   fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
   expect(screen.getByText('8%')).toBeVisible();
   const chart = screen.getByRole('img', { name: /Abraham/ });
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
   await screen.findByRole('img', { name: /Paul/ });
   expect(container.querySelector('.gen-tools')).not.toBeNull();
   expect(container.querySelector('.gen-viewbar')).toBeNull();
});

it('phone: every drawn name and pill label is 11px on screen at any zoom; an overview leaves them out', async () => {
   mockPhone();
   mockTimelineFetch();
   renderView('sel=paul');
   const svg = await screen.findByRole('img', { name: /Paul/ });
   const k = () => Number(/scale\((\S+)\)/.exec(svg.querySelector('g')!.getAttribute('transform')!)![1]);
   const sizes = () => [ ...svg.querySelectorAll('text') ].map(text => Number(text.getAttribute('font-size')) * k());
   const zoomOut = screen.getByRole('button', { name: 'Zoom out' });
   let overview = false;
   for (let i = 0; i < 12; i++) {
      const drawn = sizes();
      for (const size of drawn) expect(size).toBeCloseTo(11, 6);
      if (!drawn.length) overview = true;
      if ((zoomOut as HTMLButtonElement).disabled) break;
      fireEvent.click(zoomOut);
   }
   // Far enough out, the labels are left out rather than drawn under 11px or on top of each other.
   expect(overview).toBe(true);
});

it('draws the live transform and mounts newly exposed nodes before the drag ends', () => {
   vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      return this.classList.contains('gen-viewport') ? new DOMRect(0, 0, 320, 240) : new DOMRect();
   });
   const nodes = [600, 1350].map((x, i) => ({
      id: 'preview-' + i, person: { ...people.people[0], name: { en: 'Preview ' + i } },
      row: 0, lane: i, x, y: 650, onTimeline: true, lit: false,
   }));
   const { container } = render(<TreeCanvas layout={{ width: 2000, height: 1600, colW: 220, rowH: 100,
      nodes, links: [], pills: [], spouses: [] }} selected="preview-0" name="Preview 0" summary="Preview tree"
      select={vi.fn()} toggleRun={vi.fn()} />);
   const viewport = container.querySelector('.gen-viewport')!, layer = viewport.querySelector('[data-tree-drawing]')!;
   const start = layer.getAttribute('transform');
   expect(within(layer as unknown as HTMLElement).queryByText('Preview 1', { selector: 'title' })).toBeNull();
   fireEvent.pointerDown(viewport, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 160, clientY: 120 });
   fireEvent.pointerMove(window, { pointerId: 1, clientX: 130, clientY: 120 });
   expect(layer.getAttribute('transform')).not.toBe(start);
   fireEvent.pointerMove(window, { pointerId: 1, clientX: -590, clientY: 120 });
   expect(within(layer as unknown as HTMLElement).getByText('Preview 1', { selector: 'title' })).toBeInTheDocument();
   const preview = layer.getAttribute('transform');
   fireEvent.pointerUp(window, { pointerId: 1, clientX: -590, clientY: 120 });
   expect(layer.getAttribute('transform')).toBe(preview);
});

it('works out the opening view once, not again on a re-render (review I-1)', () => {
   vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      return this.classList.contains('gen-viewport') ? new DOMRect(0, 0, 320, 240) : new DOMRect();
   });
   const nodes = [ 100, 400 ].map((x, i) => ({
      id: 'once-' + i, person: { ...people.people[0], name: { en: 'Once ' + i } }, row: i, lane: i, x, y: 26 + i * 30, onTimeline: true, lit: true,
   }));
   const layout = { width: 800, height: 120, colW: 150, rowH: 30, nodes, links: [], pills: [], spouses: [] };
   const props = { layout, selected: 'once-1', name: 'Once 1', summary: 'Once', toggleRun: vi.fn() };
   const { rerender } = render(<TreeCanvas {...props} select={vi.fn()} />);
   const calls = vi.mocked(openView).mock.calls.length;
   rerender(<TreeCanvas {...props} select={vi.fn()} />);
   rerender(<TreeCanvas {...props} select={vi.fn()} />);
   expect(vi.mocked(openView).mock.calls.length).toBe(calls);
});

it('the overview names the selected person, the line\'s ends and only the highlighted names that do not collide (design re-review m-9)', () => {
   vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      return this.classList.contains('gen-viewport') ? new DOMRect(0, 0, 700, 500) : new DOMRect();
   });
   const node = (id: string, row: number, y: number) => ({ id, person: { ...people.people[0], name: { en: 'Name ' + id } }, row, lane: 0,
      x: 100, y, onTimeline: true, lit: true });
   const nodes = [ node('a', 0, 26), node('b', 1, 29), node('c', 2, 32), node('d', 3, 600) ];
   render(<TreeCanvas layout={{ width: 800, height: 2000, colW: 150, rowH: 30, nodes, links: [], pills: [], spouses: [] }}
      selected="d" name="Name d" summary="Overview" select={vi.fn()} toggleRun={vi.fn()} />);
   for (let i = 0; i < 4; i++) fireEvent.click(screen.getByRole('button', { name: 'Zoom out' }));
   expect(parseInt(document.querySelector('.gen-zoom')!.textContent!)).toBeLessThan(60);
   const names = [ ...document.querySelectorAll('.gen-person text') ].map(text => text.textContent);
   expect(names).toEqual([ 'Name a', 'Name d' ]);
});

it('keeps clear of a forced overview name even when it overlaps another forced one (round 5 re-review m-r5-2)', () => {
   vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      return this.classList.contains('gen-viewport') ? new DOMRect(0, 0, 700, 500) : new DOMRect();
   });
   const node = (id: string, row: number, y: number) => ({ id, person: { ...people.people[0], name: { en: 'Name ' + id } }, row, lane: 0,
      x: 100, y, onTimeline: true, lit: true });
   // D is selected and last, A first: both forced, overlapping. B overlaps only A.
   const nodes = [ node('a', 0, 610), node('b', 1, 625), node('d', 3, 600) ];
   render(<TreeCanvas layout={{ width: 800, height: 2000, colW: 150, rowH: 30, nodes, links: [], pills: [], spouses: [] }}
      selected="d" name="Name d" summary="Overview" select={vi.fn()} toggleRun={vi.fn()} />);
   for (let i = 0; i < 4; i++) fireEvent.click(screen.getByRole('button', { name: 'Zoom out' }));
   expect(parseInt(document.querySelector('.gen-zoom')!.textContent!)).toBeLessThan(60);
   const names = [ ...document.querySelectorAll('.gen-person text') ].map(text => text.textContent);
   expect(names).toEqual([ 'Name a', 'Name d' ]);
});
