import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { getTimelineStore } from '../../../timeline/data/store';
import { textWidth } from '../../../timeline/scale/packing';
import { chartLabels, chosenLabels } from './SpiralChart';
import { spiralPoint } from './spiralGeometry';
import { clearTimelineCache, loadTimelineManifest } from '../../../timeline/data/loader';
import { mockTimelineFetch, waitForNativeListener, watchNativeListeners } from '../../../timeline/__fixtures__/testing';
import { chapters } from '../../../timeline/__fixtures__/all/chapters';
import { chapters as checkedChapters } from '../../../timeline/__fixtures__/checked/chapters';
import { span, year } from '../../../timeline/__fixtures__/all/core';
import { events } from '../../../timeline/__fixtures__/all/events';
import { people } from '../../../timeline/__fixtures__/all/people';
import { prophecies } from '../../../timeline/__fixtures__/all/prophecies';
import type { Label } from './SpiralChart';
import { DEFAULT_LABELS, SpiralView, filterCount } from './SpiralView';

beforeEach(clearTimelineCache);
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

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
   expect(await screen.findByRole('heading', { name: 'Exile' })).toBeVisible();
   expect(screen.getByRole('link', { name: 'Open in Regions and people' })).toHaveAttribute('href', '/timeline/regions?win=-606..-536');
   expect(screen.getByRole('heading', { name: 'Jeremiah 52' })).toBeVisible();
   fireEvent.click(screen.getByRole('button', { name: 'Next chapter' }));
   expect(await screen.findByRole('heading', { name: 'Daniel 2' })).toBeVisible();
   expect(window.location.search).toContain('pin=daniel-2');
   fireEvent.click(screen.getByRole('button', { name: /^Patriarchs/ }));
   expect(screen.getByRole('heading', { name: 'Daniel 2' })).toBeVisible();
});

it('opens on the era with most of the period kept from another view, and keeps the period', async () => {
   renderView('?win=-1900..-1000');
   expect(await screen.findByRole('heading', { name: 'Patriarchs' })).toBeVisible();
   expect(window.location.search).toBe('?win=-1900..-1000');
   cleanup();
   // Outside every era: the nearest one, and after the Bible's time a line that says where the period can be seen.
   renderView('?win=-500..-400');
   expect(await screen.findByRole('button', { name: /^Exile/, pressed: true })).toBeVisible();
   cleanup();
   renderView('?win=1200..1500');
   expect(await screen.findByRole('button', { name: /^First century/, pressed: true })).toBeVisible();
   const line = screen.getByText(/^The chosen period, 1200–1500 C.E.,/);
   expect(line).toHaveTextContent(/See it in Regions and people · Written → refers to$/);
   // Its links keep to the period it names once an era is picked.
   fireEvent.click(screen.getByRole('button', { name: /^Exile/ }));
   expect(within(line).getAllByRole('link', { hidden: true }).map(link => link.getAttribute('href')))
      .toEqual([ '/timeline/regions?win=1200..1500', '/timeline?win=1200..1500' ]);
});

it('names the highlighted chapter and counts chapters written in each era', async () => {
   renderView('?pin=psalms-90');
   await screen.findByRole('img', { name: /^Time spiral ·/ });
   const focus = document.querySelector<HTMLElement>('.spiral-focus')!;
   expect(focus).toHaveTextContent(/Psalm.*90 · written 1513–460 B.C.E./);
   expect(screen.getByRole('button', { name: /^Patriarchs/ })).toHaveTextContent('No chapter written in this era');
   expect(screen.getByRole('button', { name: /^First century/ })).toHaveTextContent('2 chapters written in this era');
   fireEvent.click(screen.getByRole('button', { name: 'Next chapter' }));
   await waitFor(() => expect(focus).toHaveTextContent('Jeremiah 25 · written 625 B.C.E.'));
   expect(within(focus).getByRole('link', { name: 'Jeremiah 25' })).toHaveAttribute('href', '/read/jeremiah/25');
});

it('distinguishes no chapter selected in the caption from an era with no chapters', async () => {
   renderView('?era=era-patriarchs');
   await screen.findByRole('img', { name: /^Time spiral ·/ });
   const focus = screen.getByText('No chapter selected', { selector: '.spiral-focus' });
   expect(within(focus).queryByRole('link')).toBeNull();
   expect(screen.getByRole('button', { name: /^Patriarchs/ })).toHaveTextContent('No chapter written in this era');
});

it('shows a person’s name and dated activity only after click and keeps their pin on close', async () => {
   renderView();
   const chip = await screen.findByRole('button', { name: 'People' });
   expect(chip).toHaveAttribute('aria-pressed', 'false');
   fireEvent.click(chip);
   const person = screen.getByRole('img', { name: /^Time spiral ·/ }).querySelector('[data-person="daniel"]')!;
   expect(screen.queryByRole('dialog')).toBeNull();
   fireEvent.pointerEnter(person);
   expect(screen.queryByRole('dialog')).toBeNull();
   fireEvent.click(person);
   const card = screen.getByRole('dialog', { name: 'Daniel' });
   expect(card).toHaveTextContent('618–537 B.C.E.');
   fireEvent.click(within(card).getByRole('button', { name: 'Close' }));
   expect(card).not.toBeInTheDocument();
   expect(person).toHaveAttribute('data-pinned', 'true');
   fireEvent.click(person);
   expect(person).toHaveAttribute('data-pinned', 'false');
});

it('narrow: a mouse click on a person arc still shows its card, without a new sheet', async () => {
   phone();
   renderView();
   fireEvent.click(await screen.findByRole('button', { name: 'Filters' }));
   const filters = await screen.findByRole('dialog', { name: 'Filters' });
   fireEvent.click(within(filters).getByRole('button', { name: 'People' }));
   fireEvent.click(within(filters).getByRole('button', { name: 'Close' }));
   const person = screen.getByRole('img', { name: /^Time spiral ·/ }).querySelector('[data-person="daniel"]')!;
   fireEvent.click(person);
   expect(screen.getByRole('dialog', { name: 'Daniel' })).toHaveClass('tl-pop');
});

it('requests only the first files, even for an unavailable minor pin', async () => {
   const requests = renderView('?pin=obed');
   await screen.findByRole('img', { name: /^Time spiral ·/ });
   expect(await screen.findByText('Not shown in this view.')).toBeVisible();
   expect([...requests].sort()).toEqual([ 'manifest.json', ...[ 'core','chapters','people','events' ].map(f => 'all/' + f + '.json') ].sort());
});

it('shows the dated chapter and each alternative with its chronology in the panel and table', async () => {
   const written = { ...year(-624), chronology: 'secular', alt: [year(-623), { ...year(-622), chronology: 'secular' }] };
   renderView('?pin=jeremiah-25', { 'all/chapters.json': { chapters: chapters.chapters.map(c =>
      c.id === 'jeremiah-25' ? { ...c, written } : c) } });
   await screen.findByRole('heading', { name: 'Jeremiah 25' });
   expect(document.querySelector('.spiral-focus')).toHaveTextContent('Jeremiah 25 · written 625 B.C.E. · secular chronology');
   expect(within(document.getElementById('spiral-chapter-details')!).getByText(/written 625 B.C.E./i)).toHaveTextContent(/625 B.C.E. · secular chronology.*624 B.C.E. · JW chronology.*623 B.C.E. · secular chronology/);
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

it('keeps the pinned panel and table beside an empty chart when all checked chapters are undated', async () => {
   renderView('?set=checked&pin=jeremiah-25', {
      'checked/chapters.json': { chapters: checkedChapters.chapters.map(c => ({ ...c, written: null, writtenFrom: null })) },
      'checked/people.json': { people: [] },
   });
   expect(await screen.findByText('Nothing verified here yet')).toBeVisible();
   expect(screen.queryByRole('img', { name: /^Time spiral ·/ })).toBeNull();
   expect(screen.getByRole('heading', { name: 'Jeremiah 25' })).toBeVisible();
   fireEvent.click(screen.getByRole('button', { name: 'Show as a table' }));
   const table = within(screen.getByRole('table'));
   for (const name of [/Jeremiah 25/, /Genesis 12/]) {
      expect(table.getByRole('row', { name })).toHaveTextContent(/date not verified/i);
   }
});

it('includes review status and removed links in the chapter rows and era buttons', async () => {
   const exile = events.events.find(e => e.id === 'era-exile')!;
   renderView('?set=checked', { 'checked/events.json': { events: [{ ...exile, review: 'checked', unverifiedLinks: 2 }] } });
   const button = await screen.findByRole('button', { name: /^Exile/ });
   expect.soft(button).toHaveAccessibleName(/verified.*2 links not yet verified/i);
   fireEvent.click(screen.getByRole('button', { name: 'Show as a table' }));
   const table = within(screen.getByRole('table'));
   expect.soft(table.getByRole('row', { name: /Genesis 12/ })).toHaveTextContent(/to be verified/);
   expect(table.getByRole('row', { name: /Jeremiah 25/ })).toHaveTextContent(/Verified.*1 link not yet verified/);
});

it('hits batched chapter marks in a scaled SVG and keeps a pinned chapter ahead of hover', async () => {
   renderView('?pin=matthew-24');
   const svg = await screen.findByRole('img', { name: /^Time spiral ·/ });
   vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue(new DOMRect(80, 120, 430, 400));
   // The focus ring gives the precise position of a mark in the 860 × 800 viewBox.
   const ring = svg.querySelector('circle[stroke="var(--select)"]')!;
   const clientX = 80 + Number(ring.getAttribute('cx')) / 2;
   const clientY = 120 + Number(ring.getAttribute('cy')) / 2;
   fireEvent.click(screen.getByRole('button', { name: /Unpin Matthew 24/ }));
   expect(window.location.search).not.toContain('pin=');
   fireEvent.pointerMove(svg, { clientX, clientY });
   expect(screen.queryByRole('dialog')).toBeNull();
   expect(screen.getByRole('heading', { name: 'Matthew 24' })).toBeVisible();
   fireEvent.click(svg, { clientX, clientY });
   expect(window.location.search).toContain('pin=matthew-24');
   // This chapter has neither a writer nor prophecies in the fixture.
   expect(screen.queryByRole('dialog')).toBeNull();
   fireEvent.pointerMove(svg, { clientX, clientY });
   expect(screen.queryByRole('dialog')).toBeNull();
   fireEvent.pointerLeave(svg);
   fireEvent.click(screen.getByRole('button', { name: 'Previous chapter' }));
   fireEvent.pointerMove(svg, { clientX, clientY });
   expect(screen.queryByRole('dialog')).toBeNull();
   expect(screen.getByRole('heading', { name: 'Daniel 2' })).toBeVisible();
   fireEvent.pointerLeave(svg);
   expect(screen.queryByRole('dialog')).toBeNull();
});

it('batches a dense book into one path and chooses the era containing the most chapters', async () => {
   const sample = chapters.chapters.find(c => c.id === 'daniel-2')!;
   const dense = Array.from({ length: 1189 }, (_, i) => ({ ...sample, id: 'dense-' + i, chapter: i + 1 }));
   renderView('', { 'all/chapters.json': { chapters: dense } });
   const svg = await screen.findByRole('img', { name: /^Time spiral ·/ });
   expect(svg.querySelectorAll('[data-chapter-marks]')).toHaveLength(1);
   expect(svg.querySelector('[data-chapter-marks]')!.getAttribute('d')?.match(/M/g)).toHaveLength(1189);
   expect(screen.getByRole('button', { name: /^Exile/ })).toHaveAttribute('aria-pressed', 'true');
   expect(svg.querySelectorAll('[tabindex]')).toHaveLength(0);
});

it('clears tagged fulfilment marks on chapter change without a prophecy cache', async () => {
   const requests = renderView('?pin=jeremiah-25');
   const svg = await screen.findByRole('img', { name: /^Time spiral ·/ });
   expect(svg.querySelectorAll('[data-fulfilment-mark]')).toHaveLength(1);
   fireEvent.click(screen.getByRole('button', { name: 'Next chapter' }));
   expect(await screen.findByRole('heading', { name: 'Jeremiah 52' })).toBeVisible();
   expect(svg.querySelectorAll('[data-fulfilment-mark]')).toHaveLength(0);
   expect(requests).not.toContain('all/prophecies.json');
});

it('shows only the highlighted chapter’s cached fulfilments and clears them on chapter change', async () => {
   const { requests } = mockTimelineFetch();
   const store = getTimelineStore('all', await loadTimelineManifest());
   await store.load(['prophecies.json']);
   const alreadyLoaded = requests.length;
   window.history.replaceState(null, '', '/timeline/spiral?pin=daniel-2');
   render(<SpiralView datasetId="nwt" params={{}} />);
   const svg = await screen.findByRole('img', { name: /^Time spiral ·/ });
   expect(screen.getByRole('link', { name: 'The statue dream' })).toHaveAttribute('href', '/timeline/prophecies?sel=statue-dream');
   expect.soft(svg.querySelectorAll('[data-fulfilment-mark]')).toHaveLength(4);
   fireEvent.click(screen.getByRole('button', { name: 'Next chapter' }));
   expect(await screen.findByRole('heading', { name: 'Matthew 24' })).toBeVisible();
   expect(svg.querySelectorAll('[data-fulfilment-mark]')).toHaveLength(0);
   expect(requests.slice(alreadyLoaded).sort()).toEqual(['all/core.json', 'all/chapters.json', 'all/events.json', 'all/people.json'].sort());
});

it('fits orders eight and nine inside the future band and leaves the final slot for unordered marks', async () => {
   const prophecy = prophecies.prophecies.find(p => p.id === 'statue-dream')!;
   const future = prophecy.fulfilments.find(f => f.future)!;
   const fulfilments = [null, 8, 9].map(order => ({ ...future, id: 'future-' + order, order }));
   mockTimelineFetch({ override: { 'all/prophecies.json': { prophecies: [{ ...prophecy, fulfilments }] } } });
   const store = getTimelineStore('all', await loadTimelineManifest());
   await store.load(['prophecies.json']);
   window.history.replaceState(null, '', '/timeline/spiral?pin=daniel-2');
   render(<SpiralView datasetId="nwt" params={{}} />);
   const svg = await screen.findByRole('img', { name: /^Time spiral ·/ });
   const paths = [...svg.querySelectorAll('[data-fulfilment-mark]')].map(mark => mark.getAttribute('d'));
   const expected = [9, 7, 8].map(slot => {
      const t = 1.11 + 0.06 * (slot + 0.7) / (9 + 1.4);
      return `M${spiralPoint(t, -6)}L${spiralPoint(t, 6)}`;
   });
   expect(paths).toEqual(expected);
});

it('places round year labels where the main spiral has room, the era on the first only (S-1)', async () => {
   renderView();
   const svg = await screen.findByRole('img', { name: /^Time spiral ·/ });
   const years = [ ...svg.querySelectorAll('text') ].map(text => text.textContent!).filter(text => /^\d+( B\.C\.E\.| C\.E\.)?$/.test(text));
   // The era on the first B.C.E. label, and on one-digit years ("2 B.C.E.", never a bare "2" by a chord number, m-7).
   expect(years.filter(text => text.endsWith('B.C.E.') && !/^\d B\.C\.E\.$/.test(text))).toHaveLength(1);
   expect(years.filter(text => /^\d$/.test(text))).toEqual([]);
   expect(years.length).toBeGreaterThan(4);
   // Round years (era boundaries and years with many chapters or events first), never the old "1201", "901".
   expect(years).toContain('3000');
   expect(years.filter(text => /^\d+01$/.test(text))).toEqual([]);
   // A tick across the spine at each year label, today in the selection colour with its label, the gap's length.
   // Only where a year label is drawn (review n-2).
   expect(svg.querySelector('.spiral-year-ticks')!.getAttribute('d')!.match(/M/g)!.length).toBe(years.length);
   expect(svg.querySelector('.spiral-today')).toHaveAttribute('stroke', 'var(--select)');
   expect(within(svg).getByText('Today')).toHaveAttribute('fill', 'var(--select)');
   expect(within(svg).getByText('⋯ 1,770 years')).toBeInTheDocument();
});

it('keeps reference numbers distinct when several rows land on the same future slot', async () => {
   const sample = chapters.chapters.find(c => c.id === 'daniel-2')!;
   const target = sample.refersTo![0];
   renderView('?pin=daniel-2', { 'all/chapters.json': { chapters: [{ ...sample, refersTo: [target, target] }] } });
   const svg = await screen.findByRole('img', { name: /^Time spiral ·/ });
   // The chord numbers sit on their circles; a bare year label can read "2" too.
   const numbers = [ ...svg.querySelectorAll('circle[r="7"] + text') ];
   const points = ['1', '2'].map(n => {
      const label = numbers.find(text => text.textContent === n)!;
      return [label.getAttribute('x'), label.getAttribute('y')];
   });
   expect(points[0]).not.toEqual(points[1]);
   expect(svg.querySelectorAll('path[stroke-dasharray="5 3"]')).toHaveLength(2);
});

it('counts each label kind away from the default, a pinned person while people are drawn, and the verified set', () => {
   expect(filterCount(new Set(DEFAULT_LABELS), null)).toBe(0);
   expect(filterCount(new Set(DEFAULT_LABELS), 'daniel')).toBe(0);
   expect(filterCount(new Set<Label>(['books', 'events', 'eras']), null)).toBe(1);
   expect(filterCount(new Set<Label>(['books', 'eras', 'people']), null)).toBe(3);
   expect(filterCount(new Set<Label>([...DEFAULT_LABELS, 'people']), 'daniel')).toBe(2);
   expect(filterCount(new Set(DEFAULT_LABELS), null, 'all')).toBe(0);
   expect(filterCount(new Set(DEFAULT_LABELS), null, 'checked')).toBe(1);
   expect(filterCount(new Set<Label>([...DEFAULT_LABELS, 'people']), 'daniel', 'checked')).toBe(3);
});

/** A 430 × 400 phone viewport at (80, 120): the phone and narrow queries match. */
function phone() {
   vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('(max-width: 760px)') || query.includes('(width < 900px)'), media: query,
      addEventListener: () => undefined, removeEventListener: () => undefined,
   }));
   vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(430);
   vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(400);
   vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(80, 120, 430, 400));
}
function pointer(type: string, target: EventTarget, id: number, x: number, y: number, kind = 'touch') {
   target.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, pointerId: id, pointerType: kind, clientX: x, clientY: y }));
}

it('on a narrow screen, opens the chapter sheet by mouse and can pick the same chapter after touch pan and zoom', async () => {
   phone();
   renderView('?pin=matthew-24');
   const svg = await screen.findByRole('img', { name: /^Time spiral ·/ });
   const layer = svg.querySelector('[data-pan-zoom]')!;
   const ring = svg.querySelector('circle[stroke="var(--select)"]')!;
   const [ cx, cy ] = [ Number(ring.getAttribute('cx')), Number(ring.getAttribute('cy')) ];
   // Where the mark is on screen, from the layer's transform (viewBox units; 430 px show 860 units).
   function onScreen() {
      const [ , tx, ty, k ] = layer.getAttribute('transform')!.match(/translate\((\S+) (\S+)\) scale\((\S+)\)/)!.map(Number);
      return { k, clientX: 80 + (tx + k * cx) / 2, clientY: 120 + (ty + k * cy) / 2 };
   }
   // At 1x only the short set (review I-8): Today, the selected year and era boundary years, never a book name.
   const short = [ ...svg.querySelectorAll('text[data-short]') ].map(text => text.textContent);
   expect(short).toContain('Today');
   expect(short.length).toBeGreaterThanOrEqual(4);
   expect(svg.querySelectorAll('text:not([data-short])')).toHaveLength(0);
   const start = onScreen();
   expect(start.k).toBe(1);
   fireEvent.click(screen.getByRole('button', { name: /Unpin Matthew 24/ }));
   fireEvent.click(svg, start);
   expect(window.location.search).toContain('pin=matthew-24');
   expect(screen.getByRole('dialog', { name: 'Matthew 24' })).toHaveClass('ui-sheet');
   fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }));
   fireEvent.click(screen.getAllByRole('button', { name: /Unpin Matthew 24/ })[0]);
   expect(window.location.search).not.toContain('pin=');
   const drawing = svg.parentElement!;
   expect(drawing).toHaveStyle({ touchAction: 'pan-y' });
   act(() => {
      // Pinch from 100px apart to 200px apart, then drag the drawing 30px left and 20px up.
      pointer('pointerdown', drawing, 1, 250, 300);
      pointer('pointerdown', drawing, 2, 350, 300);
      pointer('pointermove', window, 2, 450, 300);
      pointer('pointerup', window, 1, 250, 300);
      pointer('pointerup', window, 2, 450, 300);
      pointer('pointerdown', drawing, 3, 300, 300);
      pointer('pointermove', window, 3, 270, 280);
      pointer('pointerup', window, 3, 270, 280);
   });
   const zoomed = onScreen();
   expect(zoomed.k).toBe(2);
   expect(drawing).toHaveStyle({ touchAction: 'none' });
   expect(svg.querySelectorAll('text:not([data-short])').length).toBeGreaterThan(0);
   expect(zoomed.clientX).not.toBeCloseTo(start.clientX);
   vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 1000);
   fireEvent.pointerDown(svg, { pointerType: 'mouse' });
   fireEvent.click(svg, zoomed);
   expect(window.location.search).toContain('pin=matthew-24');
   fireEvent.click(screen.getByRole('button', { name: 'Reset the view' }));
   expect(onScreen()).toEqual(start);
});

it('on a phone, merges the era list and panel into an accordion and caps its lists at eight', async () => {
   phone();
   const exiles = Array.from({ length: 11 }, (_, i) => ({ ...people.people.find(p => p.id === 'daniel')!, id: 'exile-' + i }));
   renderView('?era=era-exile', { 'all/people.json': { people: exiles } });
   const row = await screen.findByRole('button', { name: /^Exile/ });
   expect(row).toHaveAttribute('aria-expanded', 'true');
   const body = document.getElementById(row.getAttribute('aria-controls')!)!;
   const alive = within(body).getByRole('heading', { name: 'Who was alive' }).parentElement!;
   expect(within(alive).getAllByRole('listitem')).toHaveLength(8);
   fireEvent.click(within(alive).getByRole('button', { name: 'Show all (11)' }));
   expect(within(alive).getAllByRole('listitem')).toHaveLength(11);
   // One copy of the era panel: none under the table.
   expect(screen.getAllByText(/^Era \d+ of \d+$/)).toHaveLength(1);
   fireEvent.click(screen.getByRole('button', { name: /^Patriarchs/ }));
   expect(screen.getByRole('button', { name: /^Exile/ })).toHaveAttribute('aria-expanded', 'false');
   fireEvent.click(screen.getByRole('button', { name: /^Exile/ }));
   const again = screen.getByRole('heading', { name: 'Who was alive' }).parentElement!;
   expect(within(again).getAllByRole('listitem')).toHaveLength(8);
   fireEvent.click(screen.getByRole('button', { name: /^Exile/ }));
   expect(screen.getByRole('button', { name: /^Exile/ })).toHaveAttribute('aria-expanded', 'false');
   expect(window.location.search).toContain('era=era-exile');
});

it('leaves plain wheel scrolling to the page and zooms only with a modifier', async () => {
   renderView();
   const svg = await screen.findByRole('img', { name: /^Time spiral ·/ });
   const group = svg.querySelector('[data-pan-zoom] > g')!;
   const initial = group.getAttribute('transform');
   expect(fireEvent.wheel(svg, { cancelable: true, deltaY: 100 })).toBe(true);
   expect(group.getAttribute('transform')).toBe(initial);
   // The non-passive wheel listener is attached in an effect; on a slow runner it may not be there yet.
   await waitFor(() => expect(fireEvent.wheel(svg, { cancelable: true, deltaY: 100, ctrlKey: true })).toBe(false));
   expect(group.getAttribute('transform')).not.toBe(initial);
   expect(svg).toHaveAttribute('viewBox', '0 0 860 800');
});

it('on a tablet (narrow, not a phone), caps the era lists and grows the labels so they render at 11px', async () => {
   vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('(width < 900px)'), media: query,
      addEventListener: () => undefined, removeEventListener: () => undefined }));
   vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(710);
   vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(660);
   const exiles = Array.from({ length: 11 }, (_, i) => ({ ...people.people.find(p => p.id === 'daniel')!, id: 'exile-' + i }));
   renderView('?era=era-exile', { 'all/people.json': { people: exiles } });
   const svg = await screen.findByRole('img', { name: /^Time spiral ·/ });
   // 11px on screen at 710 / 860 is 13.3 drawing units: rounded up to 14.
   await waitFor(() => expect(svg.style.getPropertyValue('--spiral-font')).toBe('14px'));
   const alive = (await screen.findByRole('heading', { name: 'Who was alive' })).parentElement!;
   expect(within(alive).getAllByRole('listitem')).toHaveLength(8);
   expect(within(alive).getByRole('button', { name: 'Show all (11)' })).toBeVisible();
   vi.unstubAllGlobals();
});

it('on a touch screen, the labels note and the person legend use touch wording', async () => {
   vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: coarse)', media: query,
      addEventListener: () => undefined, removeEventListener: () => undefined }));
   renderView();
   expect(await screen.findByText('Person · tap to pin')).toBeInTheDocument();
   expect(screen.getByText(/tap an arc to pin the person/)).toBeInTheDocument();
   expect(screen.queryByText(/hover/i)).toBeNull();
   vi.unstubAllGlobals();
});

it('on a phone, a pinch moves with its midpoint from 1x: the content first under the fingers stays under them', async () => {
   phone();
   const listeners = watchNativeListeners();
   renderView();
   const svg = await screen.findByRole('img', { name: /^Time spiral ·/ });
   const layer = svg.querySelector('[data-pan-zoom]')!;
   const drawing = svg.parentElement!;
   await waitForNativeListener(listeners, drawing, 'pointerdown');
   act(() => {
      // One finger stays at 250; the other spreads from 350 to 450: the midpoint moves from 300 to 350 (client px).
      pointer('pointerdown', drawing, 1, 250, 300);
      pointer('pointerdown', drawing, 2, 350, 300);
      pointer('pointermove', window, 2, 450, 300);
      pointer('pointerup', window, 1, 250, 300);
      pointer('pointerup', window, 2, 450, 300);
   });
   // The layer's transform is in viewBox units: 430 element px show 860 units.
   const [ , tx, , k ] = layer.getAttribute('transform')!.match(/translate\((\S+) (\S+)\) scale\((\S+)\)/)!.map(Number);
   expect(k).toBe(2);
   // Element x 220 (client 300) was under the first midpoint; it is now under the second (client 350).
   expect(80 + tx / 2 + 220 * k).toBeCloseTo(350);
});

it('on a landscape phone the labels are sized from the measured drawing: none under 11px, 11px or more by 2.5x', async () => {
   phone();
   // The height cap leaves a 260px-wide drawing.
   vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(260);
   vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(242);
   vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(80, 120, 260, 242));
   renderView();
   const svg = await screen.findByRole('img', { name: /^Time spiral ·/ });
   const font = () => parseFloat(svg.style.getPropertyValue('--spiral-font') || '12');
   const k = () => Number(svg.querySelector('[data-pan-zoom]')!.getAttribute('transform')!.match(/scale\((\S+)\)/)![1]);
   const zoomIn = screen.getByRole('button', { name: 'Zoom in' });
   for (let i = 0; i < 6; i++) {
      const shown = svg.querySelectorAll('text:not([data-short])').length > 0;
      expect(shown).toBe(font() * 260 / 860 * k() >= 11 - 1e-6 && k() >= 2);
      if (k() >= 2.5) expect(shown).toBe(true);
      // Below that, the short set, 11px on screen at this zoom (review I-8).
      const short = [ ...svg.querySelectorAll<SVGTextElement>('text[data-short]') ];
      if (!shown) {
         expect(short.length).toBeGreaterThan(0);
         expect(parseFloat(short[0].style.fontSize) * 260 / 860 * k()).toBeGreaterThanOrEqual(11 - 1e-6);
      }
      fireEvent.click(zoomIn);
   }
   expect(k()).toBe(3);
});

it('on a touch tablet (under 1100px, coarse) the spiral pinches and zooms with its tools; its labels stay at 1x', async () => {
   vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(width < 1100px) and (pointer: coarse)' || query === '(pointer: coarse)',
      media: query, addEventListener: () => undefined, removeEventListener: () => undefined }));
   vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(640);
   vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(595);
   renderView();
   const svg = await screen.findByRole('img', { name: /^Time spiral ·/ });
   expect(svg.parentElement).toHaveStyle({ touchAction: 'pan-y' });
   expect(svg.querySelectorAll('text').length).toBeGreaterThan(0);
   fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
   expect(svg.querySelector('[data-pan-zoom]')!.getAttribute('transform')).toMatch(/scale\(1\.25\)/);
   expect(svg.parentElement).toHaveStyle({ touchAction: 'none' });
});

it('on a tablet, an era’s expanded lists do not follow it to another era and back', async () => {
   vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('(width < 900px)'), media: query,
      addEventListener: () => undefined, removeEventListener: () => undefined }));
   const exiles = Array.from({ length: 11 }, (_, i) => ({ ...people.people.find(p => p.id === 'daniel')!, id: 'exile-' + i }));
   renderView('?era=era-exile', { 'all/people.json': { people: exiles } });
   const alive = () => screen.getByRole('heading', { name: 'Who was alive' }).parentElement!;
   await screen.findByRole('heading', { name: 'Who was alive' });
   fireEvent.click(within(alive()).getByRole('button', { name: 'Show all (11)' }));
   expect(within(alive()).getAllByRole('listitem')).toHaveLength(11);
   fireEvent.click(screen.getByRole('button', { name: /^Patriarchs/ }));
   fireEvent.click(screen.getByRole('button', { name: /^Exile/ }));
   expect(within(alive()).getAllByRole('listitem')).toHaveLength(8);
   vi.unstubAllGlobals();
});

it('keeps alternative dates and sources in the phone era details, out of the accordion heading', async () => {
   phone();
   const when = { ...span(-606, -536), alt: [{ ...span(-585, -537), chronology: 'secular' }] };
   const sources = [{ cite: 'Jer 25:11', verses: [[24025011, 24025011]] }];
   renderView('?era=era-patriarchs', { 'all/events.json': { events: events.events.map(e =>
      e.id === 'era-exile' ? { ...e, when, sources } : e) } });
   const row = await screen.findByRole('button', { name: /^Exile/ });
   expect(row).toHaveTextContent('607–537 B.C.E.');
   expect(row).not.toHaveTextContent('586–538');
   fireEvent.click(row);
   const details = within(document.getElementById(row.getAttribute('aria-controls')!)!);
   expect(details.getByText(/586–538 B.C.E. · secular chronology/)).toBeVisible();
   const toggle = details.getByRole('button', { name: 'Sources' });
   expect(toggle).toHaveAttribute('aria-expanded', 'false');
   fireEvent.click(toggle);
   expect(details.getByRole('link', { name: 'Jeremiah 25:11' })).toBeVisible();
});

it('starts with the era folded on a landscape phone, then shows two rows with access to the rest', async () => {
   vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('(orientation: landscape)') || query.includes('(width < 900px)'),
      media: query, addEventListener: () => undefined, removeEventListener: () => undefined,
   }));
   try {
      const exiles = Array.from({ length: 11 }, (_, i) => ({ ...people.people.find(p => p.id === 'daniel')!, id: 'exile-' + i }));
      renderView('?era=era-exile', { 'all/people.json': { people: exiles } });
      const era = await screen.findByRole('button', { name: /^Exile/ });
      expect(era).toHaveAttribute('aria-expanded', 'false');
      fireEvent.click(era);
      const alive = within(screen.getByRole('heading', { name: 'Who was alive' }).parentElement!);
      expect(alive.getAllByRole('listitem')).toHaveLength(2);
      fireEvent.click(alive.getByRole('button', { name: 'Show all (11)' }));
      expect(alive.getAllByRole('listitem')).toHaveLength(11);
   } finally { vi.unstubAllGlobals(); }
});

it('moves the gap\'s length off the chapter dots, along the gap (PM ruling)', () => {
   const gap = '⋯ 1,770 years';
   const layout = (dots: Array<[ number, number ]>) => ({ positions: new Map(dots.map((d, i) => [ 'c' + i, d ])),
      time: () => 0.5, books: [], events: [], eras: [] }) as never;
   const free = chartLabels(layout([]), new Set(), 'en', [], 12).find(l => l.text === gap)!;
   expect([ free.x, free.y ]).toEqual(spiralPoint(1.015, 28));
   // A dot under the prototype's spot: the label goes elsewhere, clear of it.
   const dot = spiralPoint(1.015, 28);
   const moved = chartLabels(layout([ dot ]), new Set(), 'en', [], 12).find(l => l.text === gap)!;
   expect([ moved.x, moved.y ]).not.toEqual(dot);
   const width = gap.length * 12 * 0.54;
   expect(Math.abs(dot[0] - moved.x) > width / 2 + 4 || dot[1] < moved.y - 15 || dot[1] > moved.y + 8).toBe(true);
});

it('drops an event label that is too long or would cover marks in all its safe positions', () => {
   const t = 0.1;
   const source = events.events.find(e => e.id === 'fall-of-jerusalem')!;
   const eventAt = (en: string) => ({ event: { ...source, short: { en, it: en } }, year: -606, point: spiralPoint(t) });
   const layout = (dots: [number, number][], title: string) => ({
      positions: new Map(dots.map((point, i) => [String(i), point])),
      time: (yr: number) => yr === -606 ? t : 1.1, books: [], events: [eventAt(title)], eras: [],
   }) as never;
   const draw = (dots: [number, number][], label: string) => chartLabels(layout(dots, label), new Set(['events']), 'en', []);
   expect(draw([], 'The Flood').some(l => l.text === 'The Flood')).toBe(true);
   const covered = [-12, -20, -28, -36].map(offset => spiralPoint(t, offset));
   expect(draw(covered, 'The Flood').some(l => l.text === 'The Flood')).toBe(false);
   const long = 'Abraham crosses the Euphrates into Canaan';
   expect(draw([], long).some(l => l.text === long)).toBe(false);
});

it('gives adjacent book names eight units of clearance or staggers them onto separate lines', () => {
   const font = 13;
   const layout = {
      positions: new Map(), time: () => 1.1, events: [], eras: [],
      books: [{ book: 43, t: 0.9985, rim: 29 }, { book: 65, t: 1.0046, rim: 29 }],
   } as never;
   const labels = chartLabels(layout, new Set(['books']), 'en', [], font);
   const john = labels.find(l => l.text === 'John');
   const jude = labels.find(l => l.text === 'Jude');
   expect(john).toBeDefined();
   expect(jude).toBeDefined();
   const gap = Math.abs(john!.x - jude!.x) - (textWidth('John', font) + textWidth('Jude', font)) / 2;
   const separateLines = Math.abs(john!.y - jude!.y) >= 15 * font / 12;
   expect(gap >= 8 || separateLines).toBe(true);
});

/** A point of the spine where it runs across: the labels inside and outside it are above each other. */
function levelSpine(): number {
   const gap = (at: number) => Math.abs(spiralPoint(at, 9)[1] - spiralPoint(at, -9)[1]);
   let best = 0.4;
   for (let t = 0.4; t <= 0.7; t += 0.005) if (gap(t) > gap(best)) best = t;
   return best;
}

const writtenIn = (year: number) => ({ id: 'chosen', written: { lo: year, hi: year, q: 'exact', p: 'year' } }) as never;

it('labels the chosen chapter\'s year exact and bold in the selection colour, in place of its plain label (review I-1)', () => {
   const t0 = levelSpine();
   const layout = { positions: new Map(), time: (year: number) => year > 1900 ? 1.1 : t0, books: [], events: [], eras: [] } as never;
   const tick = { x: 0, year: -606, label: '607', zone: 'main', kind: 'notable', anchor: 'middle' } as const;
   const resting = chartLabels(layout, new Set([ 'years' ]), 'en', [ tick ], 12), plain = resting.find(l => l.year === -606)!;
   expect(plain).toMatchObject({ text: '607 B.C.E.', fill: 'var(--ink-2)' });
   const chosen = chosenLabels(resting, layout, writtenIn(-606), [], 'en', 12).filter(l => l.year === -606);
   expect(chosen).toEqual([ { text: '607 B.C.E.', fill: 'var(--select)', year: -606, bold: true, x: plain.x, y: plain.y } ]);
});

it('moves no label when a chapter is chosen: a covered one is only left out (owner rule 2026-12-22)', () => {
   const t0 = levelSpine(), layout = { positions: new Map(), time: () => t0 } as never, spots = [ -9, 9, 16, 24, -22 ].map(offset => spiralPoint(t0, offset));
   const at = { text: 'Judges', fill: 'x' }, far = { ...at, x: 60, y: 60 };
   // Free: every label stays as it was. Under a numbered period: only that label goes.
   expect(chosenLabels([ far ], layout, undefined, [], 'en')).toEqual([ far ]);
   const under = { ...at, x: 300, y: 300 };
   expect(chosenLabels([ under, far ], layout, undefined, [ { label: [ 300, 296 ] } ] as never, 'en')).toEqual([ far ]);
   // The year goes to its first spot clear of the others; with none, over the label at its own spot.
   const inside = { ...at, x: spots[0][0], y: spots[0][1] };
   const beside = chosenLabels([ inside, far ], layout, writtenIn(-606), [], 'en');
   expect(beside.slice(0, 2)).toEqual([ inside, far ]);
   expect(beside[2]).toMatchObject({ bold: true, x: spots[1][0], y: spots[1][1] });
   const crowded = spots.map(([ x, y ]) => ({ ...at, x, y }));
   const over = chosenLabels([ ...crowded, far ], layout, writtenIn(-606), [], 'en');
   expect(over.at(-1)).toMatchObject({ bold: true, x: spots[0][0], y: spots[0][1] });
   expect(over.slice(0, -1).every(l => l === far || crowded.includes(l))).toBe(true);
   expect(over).not.toContain(crowded[0]);
   // The chapter's own ring at the first spot: the year goes past it.
   const ringed = { positions: new Map([ [ 'chosen', spots[0] ] ]), time: () => t0 } as never;
   expect(chosenLabels([ far ], ringed, writtenIn(-606), [], 'en')[1]).not.toMatchObject({ x: spots[0][0], y: spots[0][1] });
});

it('the phone\'s short label set follows the Years switch (code re-review m-2)', () => {
   const eras = [ { lo: -2369, hi: -1512, event: { id: 'e', title: { en: 'Era' } } } ];
   const layout = { positions: new Map(), time: (year: number) => 0.3 + (year + 4026) / 6000, books: [], events: [], eras } as never;
   const years = chartLabels(layout, new Set([ 'years' ]), 'en', [], 12, true).map(l => l.text);
   expect(years).toEqual(expect.arrayContaining([ '2370 B.C.E.', '1513' ]));
   const none = chartLabels(layout, new Set(), 'en', [], 12, true).map(l => l.text);
   expect(none.filter(text => /\d/.test(text))).toEqual([]);
});

it('puts the chosen year outside the spine when a year label sits under it, so both show (design re-review N-3)', () => {
   const t0 = levelSpine();
   const layout = { positions: new Map(), time: (year: number) => year > 1900 ? 1.1 : t0 + (year + 624) / 200000, books: [], events: [], eras: [] } as never;
   const busy = { x: 0, year: -606, label: '607', zone: 'main', kind: 'notable', anchor: 'middle' } as const;
   const texts = chosenLabels(chartLabels(layout, new Set([ 'years' ]), 'en', [ busy ], 12), layout, writtenIn(-624), [], 'en', 12).map(l => l.text);
   expect(texts).toEqual(expect.arrayContaining([ '625 B.C.E.', expect.stringMatching(/^607/) ]));
});

it('lists the rest of the world apart in the era, what the Bible tells of it with the events', async () => {
   const base = { ...events.events.find(e => e.id === 'fall-of-babylon')!, refs: [ [ 27005030, 27005031 ] ] };
   const world = (id: string, year: number, importance: 'major' | 'normal') => ({ ...base, id, title: { en: id }, importance, refs: [],
      when: { lo: year, hi: year, q: 'exact', p: 'year' } });
   renderView('?era=era-exile', { 'all/events.json': { events: [ ...events.events.filter(e => e.id !== base.id), base, world('Cyrus rises', -558, 'major'), world('Confucius is born', -550, 'normal') ] } });
   const list = (await screen.findByRole('heading', { name: 'World history' })).nextElementSibling as HTMLElement;
   expect([ ...list.querySelectorAll('li') ].map(row => row.textContent)).toEqual([ expect.stringContaining('Cyrus rises'), expect.stringContaining('Confucius is born') ]);
   const own = screen.getByRole('heading', { name: 'Events' }).nextElementSibling as HTMLElement;
   expect(own).toHaveTextContent('Fall of Babylon');
   expect(own).not.toHaveTextContent('Confucius');
});

describe('the years after the Bible’s time', () => {
   const base = { ...events.events.find(e => e.id === 'fall-of-babylon')!, refs: [], importance: 'normal' as const };
   const later = [ { ...base, id: 'codex', title: { en: 'Codex Sinaiticus' }, when: year(330), textKind: 'manuscript' },
      { ...base, id: 'found', title: { en: 'Found at Sinai' }, when: year(1844), textKind: 'find', finds: [ 'codex' ] },
      { ...base, id: 'printing', title: { en: 'Printing with movable type' }, when: year(1455) },
      { ...base, id: 'scrolls', title: { en: 'Scrolls found' }, when: year(1947), textKind: 'find' } ];
   const override = { 'all/events.json': { events: [ ...events.events, ...later ] } };
   const row = () => screen.findByRole('button', { name: /^After the Bible/ });

   it('are picked like an era, in the list and on the drawing, with their texts and the history of the world', async () => {
      renderView('', override);
      expect(await row()).toHaveTextContent('from 100 C.E.1 text, 2 finds, 1 event of world history');
      expect(await row()).toHaveAttribute('aria-pressed', 'false');
      fireEvent.click(document.querySelector('[data-era="later"]')!);
      expect(window.location.search).toBe('?era=later');
      expect(await row()).toHaveAttribute('aria-pressed', 'true');
      expect(screen.queryByText('Not shown in this view.')).toBeNull();
      const panel = (await screen.findByRole('heading', { name: 'After the Bible' })).closest('section')!;
      const listed = (name: string) => [ ...within(panel).getByRole('heading', { name }).nextElementSibling!.querySelectorAll('li') ].map(li => li.textContent);
      expect(listed('The history of the text')).toEqual([ expect.stringContaining('Codex Sinaiticus'), expect.stringContaining('Found at Sinai'), expect.stringContaining('Scrolls found') ]);
      expect(listed('World history')).toEqual([ expect.stringContaining('Printing with movable type') ]);
      expect(within(panel).queryByRole('heading', { name: 'Who was alive' })).toBeNull();
      expect(within(panel).getByRole('link', { name: 'Open in Written → refers to' })).toHaveAttribute('href', '/timeline?win=100..2050');
      // Another era: they are left as any era is.
      fireEvent.click(screen.getByRole('button', { name: /^Exile/ }));
      expect(await row()).toHaveAttribute('aria-pressed', 'false');
   });
   it('are picked for a period of theirs kept from another view, an era for any other', async () => {
      for (const win of [ '1200..1500', '100..1870', '1900..2000' ]) {
         renderView('?win=' + win, override);
         expect(await row()).toHaveAttribute('aria-pressed', 'true');
         // They are what is shown: there is nothing to look for elsewhere.
         expect(screen.queryByText(/^The chosen period/)).toBeNull();
         cleanup();
      }
      renderView('?win=0..150', override);
      expect(await row()).toHaveAttribute('aria-pressed', 'false');
      expect(screen.getByRole('button', { name: /^First century/, pressed: true })).toBeVisible();
   });
   it('are not in the list when nothing is known of them', async () => {
      renderView('?era=later');
      expect(await screen.findByText('Not shown in this view.')).toBeVisible();
      expect(screen.queryByRole('button', { name: /^After the Bible/ })).toBeNull();
      expect(document.querySelector('[data-era="later"]')).toBeNull();
   });
});
