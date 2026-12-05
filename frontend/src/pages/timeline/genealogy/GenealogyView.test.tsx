import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { core, year } from '../../../timeline/__fixtures__/all/core';
import { people } from '../../../timeline/__fixtures__/all/people';
import { mockTimelineFetch } from '../../../timeline/__fixtures__/testing';
import { clearTimelineCache } from '../../../timeline/data/loader';
import { GenealogyView } from './GenealogyView';

beforeEach(clearTimelineCache);
afterEach(() => vi.restoreAllMocks());

function renderView(query: string) {
   window.history.replaceState(null, '', '/timeline/genealogy?' + query);
   render(<GenealogyView datasetId="nwt" params={{}} />);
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
   renderView('sel=p0');
   const chart = await screen.findByRole('img', { name: /Family tree for Person 0/ });
   expect(chart.querySelectorAll('.gen-person').length).toBeLessThan(45);
   expect(within(chart).queryByText('Person 239')).toBeNull();
   const canvas = screen.getByRole('region', { name: 'Family tree' });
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
   fireEvent.click(within(chart).getByText('1 hidden generation', { selector: 'text' }));
   expect(within(chart).getByText('Isaac', { selector: 'text' })).toBeVisible();
   expect(within(chart).getByText('−1', { selector: 'text' })).toBeVisible();
   fireEvent.doubleClick(within(chart).getByText('Later', { selector: 'text' }));
   expect(within(chart).queryByText('Isaac', { selector: 'text' })).toBeNull();
   expect(within(chart).getByText('1 hidden generation', { selector: 'text' })).toBeVisible();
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
      const hidden = bounds('1 hidden generation'), gap = bounds('⋯');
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
