import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { getTimelineStore } from '../../../timeline/data/store';
import { clearTimelineCache, loadTimelineManifest } from '../../../timeline/data/loader';
import { mockTimelineFetch } from '../../../timeline/__fixtures__/testing';
import { chapters } from '../../../timeline/__fixtures__/all/chapters';
import { year } from '../../../timeline/__fixtures__/all/core';
import { SpiralView } from './SpiralView';

beforeEach(clearTimelineCache);
afterEach(() => vi.restoreAllMocks());

function renderView(query = '', override?: Record<string, unknown>) {
   const { requests } = mockTimelineFetch({ override });
   window.history.replaceState(null, '', '/timeline/spiral' + query);
   render(<SpiralView datasetId="nwt" params={query.includes('set=checked') ? { set: 'checked' } : {}} />);
   return requests;
}

it('selects an era from the list and links its summary to the same window', async () => {
   renderView();
   fireEvent.click(await screen.findByRole('button', { name: /^Exile/ }));
   expect(window.location.search).toContain('era=era-exile');
   expect(screen.getByRole('heading', { name: 'Exile' })).toBeVisible();
   expect(screen.getByRole('link', { name: /Open the era in Regions/ })).toHaveAttribute('href', '/timeline/regions?win=-606..-536');
   expect(screen.getByRole('heading', { name: 'Jeremiah 52' })).toBeVisible();
   fireEvent.click(screen.getByRole('button', { name: 'Next chapter' }));
   expect(screen.getByRole('heading', { name: 'Daniel 2' })).toBeVisible();
   expect(window.location.search).toContain('pin=daniel-2');
   fireEvent.click(screen.getByRole('button', { name: /^Patriarchs/ }));
   expect(screen.getByRole('heading', { name: 'Daniel 2' })).toBeVisible();
});

it('shows a person’s name and dated activity on hover and toggles their pin on click', async () => {
   renderView();
   const chip = await screen.findByRole('button', { name: 'People' });
   expect(chip).toHaveAttribute('aria-pressed', 'false');
   fireEvent.click(chip);
   const person = screen.getByRole('img').querySelector('[data-person="daniel"]')!;
   expect(screen.queryByRole('tooltip')).toBeNull();
   fireEvent.pointerEnter(person);
   expect(screen.getByRole('tooltip')).toHaveTextContent('Daniel');
   expect(screen.getByRole('tooltip')).toHaveTextContent('618–537 B.C.E.');
   fireEvent.click(person);
   expect(screen.queryByRole('tooltip')).toBeNull();
   expect(person).toHaveAttribute('data-pinned', 'true');
   fireEvent.click(person);
   expect(person).toHaveAttribute('data-pinned', 'false');
});

it('requests only the first files, even for an unavailable minor pin', async () => {
   const requests = renderView('?pin=obed');
   await screen.findByRole('img');
   expect(await screen.findByText('Not shown in this view.')).toBeVisible();
   expect([...requests].sort()).toEqual([ 'manifest.json', ...[ 'core','chapters','people','events' ].map(f => 'all/' + f + '.json') ].sort());
});

it('shows the dated chapter and each alternative with its chronology in the panel and table', async () => {
   const written = { ...year(-624), chronology: 'secular', alt: [year(-623), { ...year(-622), chronology: 'secular' }] };
   renderView('?pin=jeremiah-25', { 'all/chapters.json': { chapters: chapters.chapters.map(c =>
      c.id === 'jeremiah-25' ? { ...c, written } : c) } });
   await screen.findByRole('heading', { name: 'Jeremiah 25' });
   expect(screen.getByText(/written 625 B.C.E./i)).toHaveTextContent(/625 B.C.E. · secular chronology.*624 B.C.E. · JW chronology.*623 B.C.E. · secular chronology/);
   fireEvent.click(screen.getByRole('button', { name: 'Show as a table' }));
   expect(within(screen.getByRole('table')).getByRole('row', { name: /Jeremiah 25/ })).toHaveTextContent(/624 B.C.E. · JW chronology/);
   expect(screen.getByRole('link', { name: /Prophecy 1/ })).toHaveAttribute('href', '/timeline/prophecies?sel=seventy-years');
});

it('keeps checked chapters in the table when their dates or eras are missing', async () => {
   renderView('?set=checked&pin=jeremiah-25');
   expect(await screen.findByText('References not yet verified.')).toBeVisible();
   fireEvent.click(screen.getByRole('button', { name: 'Show as a table' }));
   expect(within(screen.getByRole('table')).getByRole('row', { name: /Genesis 12/ })).toHaveTextContent(/date not verified/i);
});

it('hits batched chapter marks in a scaled SVG and keeps a pinned chapter ahead of hover', async () => {
   renderView('?pin=matthew-24');
   const svg = await screen.findByRole('img');
   vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue(new DOMRect(80, 120, 430, 400));
   // The focus ring gives the precise position of a mark in the 860 × 800 viewBox.
   const ring = svg.querySelector('circle[stroke="var(--select)"]')!;
   const clientX = 80 + Number(ring.getAttribute('cx')) / 2;
   const clientY = 120 + Number(ring.getAttribute('cy')) / 2;
   fireEvent.click(screen.getByRole('button', { name: /Unpin Matthew 24/ }));
   expect(window.location.search).not.toContain('pin=');
   fireEvent.pointerMove(svg, { clientX, clientY });
   expect(screen.getByRole('tooltip')).toHaveTextContent('Matthew 24');
   expect(screen.getByRole('heading', { name: 'Matthew 24' })).toBeVisible();
   fireEvent.click(svg, { clientX, clientY });
   expect(window.location.search).toContain('pin=matthew-24');
   expect(screen.queryByRole('tooltip')).toBeNull();
   fireEvent.pointerMove(svg, { clientX, clientY });
   expect(screen.queryByRole('tooltip')).toBeNull();
   fireEvent.pointerLeave(svg);
   fireEvent.click(screen.getByRole('button', { name: 'Previous chapter' }));
   fireEvent.pointerMove(svg, { clientX, clientY });
   expect(screen.getByRole('tooltip')).toHaveTextContent('Matthew 24');
   expect(screen.getByRole('heading', { name: 'Daniel 2' })).toBeVisible();
   fireEvent.pointerLeave(svg);
   expect(screen.queryByRole('tooltip')).toBeNull();
});

it('batches a dense book into one path and chooses the era containing the most chapters', async () => {
   const sample = chapters.chapters.find(c => c.id === 'daniel-2')!;
   const dense = Array.from({ length: 1189 }, (_, i) => ({ ...sample, id: 'dense-' + i, chapter: i + 1 }));
   renderView('', { 'all/chapters.json': { chapters: dense } });
   const svg = await screen.findByRole('img');
   expect(svg.querySelectorAll('[data-chapter-marks]')).toHaveLength(1);
   expect(svg.querySelector('[data-chapter-marks]')!.getAttribute('d')?.match(/M/g)).toHaveLength(1189);
   expect(screen.getByRole('button', { name: /^Exile/ })).toHaveAttribute('aria-pressed', 'true');
   expect(svg.querySelector('[tabindex]')).toBeNull();
});

it('shows cached prophecy titles and their dated and future fulfilments without loading another file', async () => {
   const { requests } = mockTimelineFetch();
   const store = getTimelineStore('all', await loadTimelineManifest());
   await store.load(['prophecies.json']);
   const alreadyLoaded = requests.length;
   window.history.replaceState(null, '', '/timeline/spiral?pin=daniel-2');
   render(<SpiralView datasetId="nwt" params={{}} />);
   const svg = await screen.findByRole('img');
   expect(screen.getByRole('link', { name: 'The statue dream' })).toHaveAttribute('href', '/timeline/prophecies?sel=statue-dream');
   expect(svg.querySelectorAll('[data-fulfilment-mark]').length).toBeGreaterThanOrEqual(5);
   expect(requests.slice(alreadyLoaded).sort()).toEqual(['all/core.json', 'all/chapters.json', 'all/events.json', 'all/people.json'].sort());
});

it('keeps reference numbers distinct when several rows land on the same future slot', async () => {
   const sample = chapters.chapters.find(c => c.id === 'daniel-2')!;
   const target = sample.refersTo![0];
   renderView('?pin=daniel-2', { 'all/chapters.json': { chapters: [{ ...sample, refersTo: [target, target] }] } });
   const svg = await screen.findByRole('img');
   const points = ['1', '2'].map(n => {
      const label = within(svg).getByText(n);
      return [label.getAttribute('x'), label.getAttribute('y')];
   });
   expect(points[0]).not.toEqual(points[1]);
   expect(svg.querySelectorAll('path[stroke-dasharray="5 3"]')).toHaveLength(2);
});

it('leaves plain wheel scrolling to the page and zooms only with a modifier', async () => {
   renderView();
   const svg = await screen.findByRole('img');
   const group = svg.firstElementChild!;
   const initial = group.getAttribute('transform');
   expect(fireEvent.wheel(svg, { cancelable: true, deltaY: 100 })).toBe(true);
   expect(group.getAttribute('transform')).toBe(initial);
   expect(fireEvent.wheel(svg, { cancelable: true, deltaY: 100, ctrlKey: true })).toBe(false);
   expect(group.getAttribute('transform')).not.toBe(initial);
   expect(svg).toHaveAttribute('viewBox', '0 0 860 800');
});
