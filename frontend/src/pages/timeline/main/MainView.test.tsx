import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearTimelineCache } from '../../../timeline/data/loader';
import { controlTimelineIdle, mockTimelineFetch } from '../../../timeline/__fixtures__/testing';
import { chapters } from '../../../timeline/__fixtures__/all/chapters';
import { events } from '../../../timeline/__fixtures__/all/events';
import { prophecies } from '../../../timeline/__fixtures__/all/prophecies';
import { core, year } from '../../../timeline/__fixtures__/all/core';
import { MainView } from './MainView';
import { defaultOptions, filterCount } from './MainControls';
import { defaultWidths, mainLanes } from './mainLayout';

beforeEach(() => {
   clearTimelineCache();
   controlTimelineIdle();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
function mockNarrow(): void {
   vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(width < 900px)', media: query,
      addEventListener: () => undefined, removeEventListener: () => undefined,
   }));
}
function renderView(url: string, override?: Record<string, unknown>) {
   history.replaceState(null, '', url);
   const { requests } = mockTimelineFetch({ override });
   return { ...render(<MainView params={url.includes('set=checked') ? { set: 'checked' } : {}} datasetId="nwt" />), requests };
}
it('restores a pin and target and keeps the chapter and prophecy list closed until requested', async () => {
   const { container } = await act(async () => renderView('/timeline?pin=jeremiah-25&sel=fall-of-jerusalem'));
   const header = () => container.querySelector('.main-chapter-header');
   expect(screen.getByRole('heading', { level: 1, name: 'Written → refers to' })).toBeVisible();
   expect(header()).toHaveTextContent('Jeremiah 25');
   const list = await screen.findByRole('button', { name: /Show the list of chapters and prophecies/ });
   expect(list).toHaveAttribute('aria-expanded', 'false');
   expect(screen.getByText('2 chapters · 1 prophecy')).toBeVisible();
   await act(async () => { fireEvent.click(list); });
   const chapter = await within(list.closest('.main-who')!).findByRole('button', { name: 'Jeremiah 52' });
   await act(async () => { fireEvent.click(chapter); });
   expect(header()).toHaveTextContent('Jeremiah 52');
});
it('loads the selected entry’s passage bucket and opens its chapter in the chart', async () => {
   await act(async () => { renderView('/timeline?sel=fall-of-jerusalem'); });
   expect(await screen.findByText('Passages that speak of it · 3')).toBeVisible();
   const [first] = await screen.findAllByRole('button', { name: 'In the chart' });
   await act(async () => { fireEvent.click(first); });
   expect(screen.getByText('Selected chapter').parentElement).toHaveTextContent('Jeremiah 52');
});

it('shows review status on a pending chapter', async () => {
   renderView('/timeline?pin=jeremiah-52');
   expect(within((await screen.findByText('Selected chapter')).parentElement!).getByText('to be verified')).toBeVisible();
});
it('ends the chapter panel with “Suggest a correction”, linking to the Contribute page', async () => {
   renderView('/timeline?pin=jeremiah-52');
   const panel = (await screen.findByText('Chapter in focus')).parentElement!;
   const link = within(panel).getByRole('link', { name: 'Suggest a correction' });
   expect(link.getAttribute('href')).toMatch(/^\/contribute/);
   expect(panel.lastElementChild).toBe(link);
});
it('describes removed checked references without drawing a self-anchor', async () => {
   renderView('/timeline?pin=jeremiah-25&set=checked');
   expect((await screen.findAllByText('References not yet verified.'))[0]).toBeVisible();
   expect(screen.queryByText(/writing is the event itself/i)).toBeNull();
   expect(screen.getByText('1 link not yet verified')).toBeVisible();
   expect(screen.getByRole('link', { name: 'Open the chapter in BibliaMap' })).toHaveAttribute('href', '/read/jeremiah/25?set=checked');
});
it('moves the window to a chapter whose writing overlaps it but whose middle is outside (no mark there)', async () => {
   renderView('/timeline?pin=jeremiah-25&win=-630..-600');
   await screen.findByRole('img', { name: /written/ });
   fireEvent.click(screen.getByRole('button', { name: 'Previous chapter' }));
   await waitFor(() => expect(new URLSearchParams(location.search).get('pin')).toBe('psalms-90'));
   // Psalm 90 is dated 1512–459 B.C.E.: the span overlaps −630..−600, its middle (about 985 B.C.E.) does not.
   const [lo, hi] = new URLSearchParams(location.search).get('win')!.split('..').map(Number);
   expect(lo).toBeLessThan(-985);
   expect(hi).toBeGreaterThan(-985);
});
it('opens the years after the Bible’s time, with their list and the way to Regions, and “All” closes them', async () => {
   renderView('/timeline?win=1200..1500');
   expect(await screen.findByText('After the Bible')).toBeVisible();
   const list = (await screen.findByRole('heading', { name: 'The history of the text' })).closest('section')!;
   expect(within(list).getByRole('link', { name: 'Regions and people' })).toHaveAttribute('href', '/timeline/regions?win=1200..1500');
   expect(screen.queryByText(/^The chosen period/)).toBeNull();
   expect(screen.queryByRole('button', { name: /^Open the 1,770 years/ })).toBeNull();
   expect(location.search).toBe('?win=1200..1500');
   fireEvent.click(screen.getByRole('button', { name: 'All' }));
   fireEvent.click(await screen.findByRole('button', { name: /^Open the 1,770 years/ }));
   expect(location.search).toBe('?win=100..2050');
});
it('leaves the period as it is when the next chapter needs no other', async () => {
   renderView('/timeline?pin=jeremiah-25&win=-700..-500');
   fireEvent.click(await screen.findByRole('button', { name: 'Next chapter' }));
   const query = new URLSearchParams(location.search);
   expect(query.get('pin')).not.toBe('jeremiah-25');
   expect(query.get('win')).toBe('-700..-500');
});
it.each([ [ '1200..1500', 300 ], [ '80..2050', 1970 ] ])('goes back from %s to the time of the next chapter, as wide as it was', async (win, width) => {
   renderView('/timeline?pin=jeremiah-25&win=' + win);
   fireEvent.click(await screen.findByRole('button', { name: 'Next chapter' }));
   const [ lo, hi ] = new URLSearchParams(location.search).get('win')!.split('..').map(Number);
   expect(hi - lo).toBe(width);
   expect(hi).toBeLessThanOrEqual(104);
});
it('moves a period to the next chapter as wide as it was, even the part after the Bible’s time', async () => {
   renderView('/timeline?pin=jeremiah-25&win=0..200');
   fireEvent.click(await screen.findByRole('button', { name: 'Next chapter' }));
   const [ lo, hi ] = new URLSearchParams(location.search).get('win')!.split('..').map(Number);
   expect(hi - lo).toBe(200);
});
it('writes the visible period to the URL without adding history', async () => {
   renderView('/timeline');
   const n = history.length;
   fireEvent.click(await screen.findByRole('button', { name: /Divided kingdom/ }));
   expect(location.search).toMatch(/win=-1\d{3}\.\.-\d{3}/);
   expect(history.length).toBe(n);
});
const urlWindow = () => new URLSearchParams(location.search).get('win')!.split('..').map(Number);
it('zooms “+” around the selected chapter, not the middle of the range, and keeps it selected (final audit I-1)', async () => {
   const { container } = renderView('/timeline');
   await screen.findByRole('img', { name: /written/ });
   const header = () => container.querySelector('.main-chapter-header');
   expect(header()).toHaveTextContent('Jeremiah 25');
   for (let tap = 0; tap < 3; tap++) {
      await act(async () => { fireEvent.click(screen.getAllByRole('button', { name: 'Zoom in' })[0]); });
      const [ lo, hi ] = urlWindow();
      expect(lo).toBeLessThan(-624);
      expect(hi).toBeGreaterThan(-624);
      expect(header()).toHaveTextContent('Jeremiah 25');
   }
   await act(async () => { fireEvent.click(screen.getAllByRole('button', { name: 'Zoom out' })[0]); });
   expect(header()).toHaveTextContent('Jeremiah 25');
});
it('a zoom keeps the selected chapter even when it leaves the window; a new period moves it (final audit I-1, M-20)', async () => {
   const { container } = renderView('/timeline?win=-700..-500');
   const svg = await screen.findByRole('img', { name: /written/ });
   const header = () => container.querySelector('.main-chapter-header');
   expect(header()).toHaveTextContent('Jeremiah 25');
   // Ctrl + wheel at the left edge: the window closes in on 700 B.C.E., away from 624.
   for (let i = 0; i < 6; i++) await act(async () => { fireEvent.wheel(svg, { cancelable: true, ctrlKey: true, deltaY: -120, clientX: 0 }); });
   const [ , hi ] = urlWindow();
   expect(hi).toBeLessThan(-624);
   expect(header()).toHaveTextContent('Jeremiah 25');
   await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Patriarchs/ })); });
   expect(header()).not.toHaveTextContent('Jeremiah 25');
});
it('a new book filter drops the chapter a zoom kept (W2 review m-2)', async () => {
   const { container } = renderView('/timeline?win=-700..-500');
   const svg = await screen.findByRole('img', { name: /written/ });
   const header = () => container.querySelector('.main-chapter-header');
   for (let i = 0; i < 6; i++) await act(async () => { fireEvent.wheel(svg, { cancelable: true, ctrlKey: true, deltaY: -120, clientX: 0 }); });
   expect(header()).toHaveTextContent('Jeremiah 25');
   const books = await screen.findByRole('combobox', { name: 'Books' });
   await act(async () => { fireEvent.change(books, { target: { value: '27' } }); });
   expect(header()).toHaveTextContent('Daniel 2');
   await act(async () => { fireEvent.change(books, { target: { value: '' } }); });
   expect(header()).not.toHaveTextContent('Jeremiah 25');
});
it('keeps a full-axis grip range selected until All clears it', async () => {
   renderView('/timeline?win=-4025..100');
   const end = await screen.findByRole('slider', { name: 'End of the window' });
   fireEvent.keyDown(end, { key: 'ArrowRight' });
   expect(new URLSearchParams(location.search).get('win')).toBe('-4025..104');
   const updated = await screen.findByRole('slider', { name: 'End of the window', value: { now: 104 } });
   const strip = within(updated.closest<HTMLElement>('[role="group"]')!);
   const all = strip.getByRole('button', { name: 'All', pressed: false });
   fireEvent.click(all);
   expect(new URLSearchParams(location.search).has('win')).toBe(false);
   expect(await strip.findByRole('button', { name: 'All', pressed: true })).toBeVisible();
});
it('drops the oldest of five pins, steps canonically, unpins and clears on a background click', async () => {
   const { container } = renderView('/timeline');
   await screen.findByRole('img', { name: /written/ });
   const chapters = ['genesis-12', 'psalms-90', 'jeremiah-25', 'jeremiah-52', 'daniel-2'];
   const pins = () => new URLSearchParams(location.search).get('pin')?.split(',');
   const chips = () => screen.queryAllByRole('button', { name: /^Remove / });
   for (const [index, chapter] of chapters.entries()) {
      // The URL write is synchronous, but the next click needs the newly committed pin handler.
      await act(async () => { fireEvent.click(container.querySelector(`[data-chapter="${chapter}"]`)!); });
      expect(pins()).toEqual(chapters.slice(Math.max(0, index - 3), index + 1));
      expect(chips()).toHaveLength(Math.min(index + 1, 4));
   }
   fireEvent.click(screen.getByRole('button', { name: 'Next chapter' }));
   const remove = await screen.findByRole('button', { name: 'Remove Matthew 24' });
   expect(pins()?.at(-1)).toBe('matthew-24');
   fireEvent.click(remove);
   await waitFor(() => expect(chips()).toHaveLength(3));
   expect(pins()).toHaveLength(3);
   // The year line is on by default: a background click pins or releases the year and keeps the pins (M-1).
   fireEvent.click(screen.getByRole('img', { name: /written/ }));
   expect(chips()).toHaveLength(3);
   fireEvent.click(screen.getByRole('button', { name: 'Year line' }));
   fireEvent.click(screen.getByRole('img', { name: /written/ }));
   await waitFor(() => expect(chips()).toHaveLength(0));
   expect(pins()).toBeUndefined();
});
it('resolves former and minor URL ids and allows the selection to be closed', async () => {
   const { requests } = renderView('/timeline?pin=jeremias');
   expect(await screen.findByRole('heading', { name: 'Jeremiah' })).toBeVisible();
   fireEvent.click(screen.getByRole('button', { name: 'Close' }));
   expect(location.search).toBe('');
   expect(requests).not.toContain('all/people-minor.json');
});
it('loads a selected minor by id even at full scale', async () => {
   const { requests } = renderView('/timeline?sel=obed');
   expect(await screen.findByRole('heading', { name: 'Obed' })).toBeVisible();
   expect(requests.filter(p => p === 'all/people-minor.json')).toHaveLength(1);
});
it('reports an unknown id without fetching minor files', async () => {
   const { requests } = renderView('/timeline?sel=not-an-id');
   expect(await screen.findByText('Not shown in this view.')).toBeVisible();
   expect(requests.some(p => p.includes('-minor.json'))).toBe(false);
});

it('can pin a chapter in another book using the keyboard picker', async () => {
   renderView('/timeline?pin=jeremiah-25');
   fireEvent.change(await screen.findByRole('combobox', { name: 'Books' }), { target: { value: '27' } });
   fireEvent.click(screen.getByRole('button', { name: 'Select in the chart' }));
   fireEvent.change(await screen.findByRole('combobox', { name: 'Chapter' }), { target: { value: 'genesis-12' } });
   expect((await screen.findByText('Selected chapter')).parentElement).toHaveTextContent('Genesis 12');
});

it('retries a failed minor file on the same zoomed page', async () => {
   history.replaceState(null, '', '/timeline?win=-620..-560');
   const fail = ['all/events-minor.json'];
   const { requests } = mockTimelineFetch({ fail });
   render(<MainView params={{}} datasetId="nwt" />);
   const alert = await screen.findByRole('alert');
   expect(alert).toHaveTextContent('events-minor.json');
   fail.pop();
   fireEvent.click(within(alert).getByRole('button', { name: /Try again/ }));
   expect(await screen.findByText('Jehoiachin released')).toBeVisible();
   expect(requests.filter(path => path === 'all/events-minor.json')).toHaveLength(2);
});
it('keeps one reset in the period strip and the hints in About', async () => {
   renderView('/timeline?win=-640..-600');
   await screen.findByRole('img', { name: /written/ });
   const reset = screen.getByRole('button', { name: 'All' });
   expect(reset.closest('.tl-period')).not.toBeNull();
   expect(screen.getByText(/Each chapter’s writing date/, { selector: '.page-description' })).toBeVisible();
   expect(document.querySelector('.main-controls > small')).toBeNull();
   const hints = [ /^Click an event, a person/, /Ctrl \+ wheel/, /^Move over the chart/, /^The grips at the edges/ ];
   for (const hint of hints) expect(screen.queryByText(hint)).toBeNull();
   const about = screen.getByRole('button', { name: 'About this view' });
   fireEvent.click(about);
   const help = document.getElementById(about.getAttribute('aria-controls')!)!;
   expect(help.querySelectorAll('p')).toHaveLength(4);
   for (const hint of hints) expect(within(help).getByText(hint)).toBeVisible();
   fireEvent.click(about);
   expect(help).not.toBeVisible();
   fireEvent.click(reset);
   await waitFor(() => expect(location.search).toBe(''));
});

it('keeps the lanes closed on entry and loads only first files before idle', async () => {
   const { requests } = renderView('/timeline');
   await screen.findByRole('img', { name: /written/ });
   expect(requests.slice().sort()).toEqual(['manifest.json', 'all/core.json', 'all/chapters.json', 'all/events.json', 'all/people.json', 'all/prophecies.json'].sort());
   expect(screen.getByRole('button', { name: 'Lanes' })).toHaveAttribute('aria-expanded', 'false');
   fireEvent.click(screen.getByRole('button', { name: 'Lanes' }));
   fireEvent.click(screen.getByRole('button', { name: 'Writing' }));
   // Closed again, the row still says that one is off.
   expect(screen.getByRole('button', { name: /^Lanes/ })).toHaveTextContent('5/6');
   expect(document.querySelector('[data-chapter]')).toBeNull();
});

it('labels chapter, reference and fulfilment dates and lists each alternative beside its date', async () => {
   history.replaceState(null, '', '/timeline?pin=jeremiah-25');
   const ch = chapters.chapters.find(c => c.id === 'jeremiah-25')!;
   const p = prophecies.prophecies.find(p => p.id === 'seventy-years')!;
   const secular = (n: number) => ({ ...year(n), chronology: 'secular' as const });
   mockTimelineFetch({ override: {
      'all/chapters.json': { chapters: [{ ...ch, written: { ...secular(-624), alt: [year(-621)] },
         refersTo: [{ ...ch.refersTo![0], at: { from: { ...secular(-606), alt: [secular(-605)] }, to: year(-600) } }] }] },
      'all/prophecies.json': { prophecies: [{ ...p, fulfilments: [{ ...p.fulfilments[0],
         when: { ...secular(-538), alt: [secular(-537)] } }] }] },
   } });
   const { container } = render(<MainView params={{}} datasetId="nwt" />);
   await screen.findByText('Selected chapter');
   const header = container.querySelector('.main-chapter-header');
   expect(header).toHaveTextContent('625 B.C.E. · secular chronology');
   expect(header).toHaveTextContent('607 B.C.E. · secular chronology–601 B.C.E.');
   const written = container.querySelector('.main-detail dd');
   expect(written).toHaveTextContent('625 B.C.E. · secular chronology');
   expect(written).toHaveTextContent('alternative dating · 622 B.C.E. · JW chronology');
   const ref = container.querySelector('.main-detail-ref');
   expect(ref).toHaveTextContent('607 B.C.E. · secular chronology–601 B.C.E.');
   expect(ref).toHaveTextContent('alternative dating · 606 B.C.E. · secular chronology');
   const fulfilment = container.querySelector('.main-fulfilments li');
   expect(fulfilment).toHaveTextContent('539 B.C.E. · secular chronology');
   expect(fulfilment).toHaveTextContent('alternative dating · 538 B.C.E. · secular chronology');
});

it('prints open fulfilment ranges in the prophecies panel as until and from, not with a question mark (design r4-3)', async () => {
   history.replaceState(null, '', '/timeline?pin=jeremiah-25');
   const p = prophecies.prophecies.find(p => p.id === 'seventy-years')!;
   mockTimelineFetch({ override: {
      'all/prophecies.json': { prophecies: [{ ...p, fulfilments: [{ ...p.fulfilments[0], id: 'open-end', when: { from: null, to: year(-538) } },
         { ...p.fulfilments[0], id: 'open-start', when: { from: year(-29), to: null } }] }] },
   } });
   const { container } = render(<MainView params={{}} datasetId="nwt" />);
   await screen.findByText('Selected chapter');
   const rows = [...container.querySelectorAll('.main-fulfilments li')].map(li => li.textContent ?? '');
   expect(rows[0]).toContain('until 539 B.C.E.');
   expect(rows[1]).toContain('from 30 B.C.E.');
   expect(rows.join(' ')).not.toContain('?');
});

it('filterCount is 0 for the default state and counts each changed control', () => {
   const base = { set: 'all', lanes: new Set(mainLanes), widths: defaultWidths, options: defaultOptions, book: null };
   expect(filterCount(base)).toBe(0);
   expect(filterCount({ ...base, set: 'checked' })).toBe(1);
   expect(filterCount({ ...base, lanes: new Set(['writing', 'people'] as const) })).toBe(4);
   expect(filterCount({ ...base, widths: { ...defaultWidths, future: 0 } })).toBe(1);
   expect(filterCount({ ...base, widths: { ...defaultWidths, gap: 0 } })).toBe(1);
   // Closing the modern era closes the gap too: one change.
   expect(filterCount({ ...base, widths: { gap: 0, modern: 0, future: 140 } })).toBe(1);
   // "Bible times only" is one state, not three.
   expect(filterCount({ ...base, widths: { gap: 0, modern: 0, future: 0 } })).toBe(1);
   expect(filterCount({ ...base, options: { allCurves: true, hideLow: true, arrowLabels: false, yearLine: false } })).toBe(4);
   expect(defaultOptions.yearLine).toBe(true);
   expect(filterCount({ ...base, book: 24 })).toBe(1);
});

it('narrow: the controls move to the filters sheet and the zoom bar sits under the chart', async () => {
   mockNarrow();
   const { container } = renderView('/timeline');
   await screen.findByRole('img', { name: /written/ });
   // The header actions and the controls are not in the page; the Filters button is, in the control row.
   expect(screen.queryByRole('combobox', { name: 'Books' })).toBeNull();
   expect(container.querySelector('.main-controls')).toBeNull();
   // The compact strip carries the writing year and the first referred years (M-2).
   expect(container.querySelector('.main-chapter-written')).toHaveTextContent(/^written 625 B\.C\.E\. → \S.*\d/);
   const zoom = container.querySelector('.tl-zoombar')!;
   const chart = container.querySelector('.tl-chart-scroll')!;
   expect(zoom.parentElement).toBe(chart.parentElement);
   expect(chart.compareDocumentPosition(zoom) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
   expect(within(zoom as HTMLElement).queryByRole('button', { name: 'All' })).toBeNull();
   fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
   const sheet = screen.getByRole('dialog', { name: 'Filters' });
   expect(within(sheet).getByRole('combobox', { name: 'Books' })).toBeInTheDocument();
   fireEvent.click(within(sheet).getByRole('button', { name: 'Writing' }));
   fireEvent.click(within(sheet).getByRole('button', { name: 'Done' }));
   expect(screen.getByRole('button', { name: 'Filters, 1 active' })).toBeInTheDocument();
});

it('narrow: a mouse click on a mark opens the selection sheet and closing it returns focus to the chart', async () => {
   mockNarrow();
   renderView('/timeline');
   await screen.findByRole('img', { name: /written/ });
   expect(screen.queryByText(/Click an event/)).toBeNull();
   fireEvent.click(screen.getAllByText('Fall of Jerusalem').find(el => el.closest('.main-hit'))!);
   const sheet = await screen.findByRole('dialog', { name: 'Fall of Jerusalem' });
   expect(await within(sheet).findByText('Passages that speak of it · 3')).toBeVisible();
   fireEvent.click(within(sheet).getByRole('button', { name: 'Close' }));
   expect(screen.queryByRole('dialog', { name: 'Fall of Jerusalem' })).toBeNull();
   expect(document.activeElement).toBe(screen.getByRole('region', { name: /scroll sideways/ }));
   // The selection stays: the inline panel under the chart keeps it.
   expect(new URLSearchParams(location.search).get('sel')).toBe('fall-of-jerusalem');
   // A second tap on the same mark reopens its sheet (as Map does) instead of clearing the selection.
   fireEvent.click(screen.getAllByText('Fall of Jerusalem').find(el => el.closest('.main-hit'))!);
   expect(await screen.findByRole('dialog', { name: 'Fall of Jerusalem' })).toBeVisible();
   expect(new URLSearchParams(location.search).get('sel')).toBe('fall-of-jerusalem');
});

it('narrow: a tap on a pinned chapter reopens its sheet and keeps the pin; the pin chip unpins', async () => {
   mockNarrow();
   const { container } = renderView('/timeline');
   await screen.findByRole('img', { name: /written/ });
   const mark = () => container.querySelector('[data-chapter="genesis-12"]')!;
   const pins = () => new URLSearchParams(location.search).get('pin');
   fireEvent(mark(), new PointerEvent('click', { bubbles: true, pointerType: 'touch' }));
   expect(pins()).toBe('genesis-12');
   const sheet = await screen.findByRole('dialog', { name: 'Genesis 12' });
   fireEvent.click(within(sheet).getByRole('button', { name: 'Close' }));
   expect(screen.queryByRole('dialog', { name: 'Genesis 12' })).toBeNull();
   fireEvent(mark(), new PointerEvent('click', { bubbles: true, pointerType: 'touch' }));
   expect(await screen.findByRole('dialog', { name: 'Genesis 12' })).toBeVisible();
   expect(pins()).toBe('genesis-12');
   fireEvent.click(within(screen.getByRole('dialog', { name: 'Genesis 12' })).getByRole('button', { name: 'Close' }));
   fireEvent.click(screen.getByRole('button', { name: 'Remove Genesis 12' }));
   expect(pins()).toBeNull();
});
it('narrow: a tap among several chapter marks lists them; a pick opens and pins that chapter', async () => {
   mockNarrow();
   const { container } = renderView('/timeline');
   const svg = await screen.findByRole('img', { name: /written/ });
   const centre = (id: string) => {
      const rect = container.querySelector(`[data-chapter="${id}"] > rect`)!, size = Number(rect.getAttribute('width'));
      return [Number(rect.getAttribute('x')) + size / 2, Number(rect.getAttribute('y')) + size / 2];
   };
   const [ax, ay] = centre('jeremiah-25'), [bx, by] = centre('daniel-2');
   fireEvent.click(svg, { detail: 1, clientX: (ax + bx) / 2, clientY: (ay + by) / 2 });
   const sheet = await screen.findByRole('dialog', { name: /entries here/ });
   expect(new URLSearchParams(location.search).get('pin')).toBeNull();
   fireEvent.click(within(sheet).getByRole('button', { name: /Daniel 2/ }));
   expect(await screen.findByRole('dialog', { name: 'Daniel 2' })).toBeVisible();
   expect(new URLSearchParams(location.search).get('pin')).toBe('daniel-2');
   fireEvent.click(screen.getByRole('button', { name: 'Back to the list' }));
   expect(await screen.findByRole('dialog', { name: /entries here/ })).toBeVisible();
});
it('on a touch screen the year line is on and set to the selected chapter until a tap sets it', async () => {
   vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(pointer: coarse)', media: query,
      addEventListener: () => undefined, removeEventListener: () => undefined,
   }));
   renderView('/timeline');
   await screen.findByRole('img', { name: /written/ });
   expect(screen.getByRole('button', { name: 'Year line' })).toHaveAttribute('aria-pressed', 'true');
   expect(document.querySelector('.tl-year-flag')).toHaveTextContent('625 B.C.E.');
   expect(await screen.findByText(/^625 B\.C\.E\.: \d+ (person|people) alive$/)).toBeInTheDocument();
   expect(screen.getByRole('slider', { name: 'Year line' })).toBeEnabled();
});

it('renders one pin chip when an alias and a canonical ID name the same chapter', async () => {
   renderView('/timeline?pin=old-jeremiah-25,jeremiah-25', {
      'all/core.json': { ...core, redirects: { ...core.redirects, 'old-jeremiah-25': 'jeremiah-25' } },
   });
   const pin = await screen.findByRole('button', { name: /Remove Jeremiah 25/ });
   expect(pin).toBeVisible();
   expect(screen.getAllByRole('button', { name: /Remove Jeremiah 25/ })).toHaveLength(1);
});
it('prints only the dates of a reference with no name in the header chip and the panel (design n-4)', async () => {
   const { container } = await act(async () => renderView('/timeline?pin=matthew-24'));
   await waitFor(() => expect(container.querySelector('.main-chapter-header')).toHaveTextContent('Matthew 24'));
   const chips = [...container.querySelectorAll('.main-chapter-header .main-fact-line')].map(el => el.textContent ?? '');
   expect(chips.some(text => /2 B\.C\.E\.–70 C\.E\./.test(text))).toBe(true);
   expect(chips.join(' ')).not.toMatch(/Period/);
   // The panel under the chart too.
   await waitFor(() => expect(container.querySelector('.main-detail-ref')).not.toBeNull());
   const refs = [...container.querySelectorAll('.main-detail-ref')].map(el => el.textContent ?? '');
   expect(refs.some(text => /2 B\.C\.E\.–70 C\.E\./.test(text))).toBe(true);
   expect(refs.join(' ')).not.toMatch(/Period/);
});

it('puts the details link on the pinned header, updating its labels on language change without a remount', async () => {
   const { loadLocale, setLocale } = await import('../../../i18n');
   await loadLocale('it');
   const { container } = renderView('/timeline?pin=jeremiah-25');
   const svg = await screen.findByRole('img', { name: /Jeremiah 25/ });
   const header = container.querySelector<HTMLElement>('.main-chapter-header')!;
   expect(within(header).getByRole('link', { name: 'Details below ↓' })).toBeVisible();
   try {
      act(() => setLocale('it'));
      const link = await within(header).findByRole('link', { name: 'Dettagli sotto ↓' });
      expect(within(header).getByText('Geremia 25', { selector: 'strong' })).toBeVisible();
      expect(screen.getByRole('img', { name: /Geremia 25/ })).toBe(svg);
      fireEvent.click(link);
      expect(container.querySelector('#main-chapter-details h2')).toHaveFocus();
      expect(screen.queryByRole('dialog')).toBeNull();
   } finally { act(() => setLocale('en')); }
});

describe('the history of the text, once the break is open', () => {
   const base = { ...events.events.find(e => e.id === 'fall-of-babylon')!, refs: [], passages: [] };
   const codex = { ...base, id: 'codex', title: { en: 'Codex Sinaiticus' }, short: null, when: { lo: 301, hi: 400, q: 'between', p: 'year' }, textKind: 'manuscript',
      summary: { en: 'The whole Bible in Greek, in capital letters.' }, foundBy: [ 'found' ] };
   const found = { ...base, id: 'found', title: { en: 'The codex is found at Sinai' }, short: { en: 'Found at Sinai' }, when: year(1844), textKind: 'find', finds: [ 'codex' ] };
   const less = { ...base, id: 'less', title: { en: 'A less known copy' }, when: year(350), textKind: 'manuscript', importance: 'normal' };
   const override = { 'all/events.json': { events: [ ...events.events, codex, found, less ] } };
   const search = () => new URLSearchParams(location.search);
   const chart = () => document.querySelector('.main-drawing')!;

   it('shows the texts of the period on the chart and in a list; a name in the list picks its mark, with its card', async () => {
      renderView('/timeline?win=100..2050', override);
      const list = (await screen.findByRole('heading', { name: 'The history of the text' })).closest('section')!;
      expect(within(list).getByText(/^3 entries in 100–2050 C\.E\./)).toBeVisible();
      expect([ ...list.querySelectorAll('li') ].map(row => row.textContent)).toEqual([ '301–400 C.E. · ManuscriptCodex SinaiticusFound again: 1844 C.E.',
         '350 C.E. · ManuscriptA less known copy', '1844 C.E. · FindThe codex is found at Sinai' ]);
      expect(chart().querySelector('[data-event="codex"]')).toHaveTextContent('Codex Sinaiticus');
      expect(chart().querySelector('[data-event="found"]')).toHaveTextContent('Found at Sinai');
      const curve = () => chart().querySelector('[data-found="found"] path')!.getAttribute('opacity');
      const faint = Number(curve());
      fireEvent.click(within(list).getByRole('button', { name: 'Codex Sinaiticus' }));
      expect(search().get('sel')).toBe('codex');
      await waitFor(() => expect(Number(curve())).toBeGreaterThan(faint));
      // Its entry is beside the list, which keeps its place.
      const card = (await screen.findByText('The whole Bible in Greek, in capital letters.')).closest('article')!;
      expect(card.closest('.main-later-pick')).not.toBeNull();
      expect(within(card).getByRole('link', { name: 'The codex is found at Sinai' })).toBeVisible();
      expect(within(card).getByText('Manuscript')).toBeVisible();
   });
   it('says what a text is in a card at its mark, which its name does not say', async () => {
      renderView('/timeline?win=100..2050', override);
      await screen.findByRole('heading', { name: 'The history of the text' });
      fireEvent.click(chart().querySelector('[data-event="codex"]')!);
      const card = screen.getByRole('dialog', { name: 'Codex Sinaiticus' });
      expect(card).toHaveTextContent('301–400 C.E. · Manuscript');
      expect(card).toHaveTextContent('The whole Bible in Greek, in capital letters.');
      fireEvent.click(within(card).getByRole('button', { name: 'Close' }));
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(search().get('sel')).toBe('codex');
      // An event whose name says it all has none.
      fireEvent.click(chart().querySelector('[data-event="found"]')!);
      expect(search().get('sel')).toBe('found');
      expect(screen.queryByRole('dialog')).toBeNull();
   });
   it('lists the first ones on a phone, and the others on request', async () => {
      mockNarrow();
      const many = Array.from({ length: 20 }, (_, i) => ({ ...codex, id: 'copy-' + i, title: { en: 'Copy ' + i }, when: year(200 + i), foundBy: undefined }));
      renderView('/timeline?win=100..500', { 'all/events.json': { events: [ ...events.events, ...many ] } });
      const list = (await screen.findByRole('heading', { name: 'The history of the text' })).closest('section')!;
      expect(list.querySelectorAll('li')).toHaveLength(12);
      fireEvent.click(within(list).getByRole('button', { name: 'Show all (20)' }));
      expect(list.querySelectorAll('li')).toHaveLength(20);
   });
   it('opens around a text that a link names, and stays closed once the reader closes it, also when they come back', async () => {
      renderView('/timeline?sel=codex', override);
      await waitFor(() => expect(search().get('win')).toBe('251..451'));
      fireEvent.click(await screen.findByRole('button', { name: 'All' }));
      // What the closed break hides is let go with its years: the address would open them again.
      expect(location.search).toBe('');
      cleanup();
      renderView(location.pathname + location.search, override);
      expect(await screen.findByRole('button', { name: /^Open the 1,770 years/ })).toBeVisible();
      expect(search().get('win')).toBeNull();
      cleanup();
      // What the closed chart draws stays selected.
      renderView('/timeline?win=100..2050&sel=fall-of-jerusalem', override);
      fireEvent.click(await screen.findByRole('button', { name: 'All' }));
      expect(location.search).toBe('?sel=fall-of-jerusalem');
   });
   it('stays open when the reader zooms out, up to every year there is, and selects no chapter nobody chose', async () => {
      const { container } = renderView('/timeline?win=100..2050', override);
      await screen.findByRole('heading', { name: 'The history of the text' });
      const zoomOut = () => fireEvent.click(screen.getByRole('button', { name: 'Zoom out' }));
      zoomOut();
      expect(search().get('win')).toBe('-875..2050');
      await waitFor(() => expect(container.querySelector('.main-chapter-header')).toHaveTextContent('Jeremiah 25'));
      for (let i = 0; i < 3; i++) zoomOut();
      expect(search().get('win')).toBe('-4025..2050');
      fireEvent.wheel(chart(), { deltaY: 400, ctrlKey: true });
      expect(search().get('win')).toBe('-4025..2050');
      expect(chart().querySelector('[data-event="codex"]')).not.toBeNull();
   });
   it.each([ '100..104', '95..104', '90..104' ])('stays closed for a short period that ends with the Bible’s time (%s)', async win => {
      renderView('/timeline?win=' + win, override);
      expect(await screen.findByRole('button', { name: /^Open the 1,770 years/ })).toBeVisible();
   });
   it('tells what is on the chart, in its description and its table, also with a chapter pinned', async () => {
      const acts = { ...base, id: 'acts', title: { en: 'Paul in Corinth' }, when: year(50), scope: 'bible' }, world = { ...base, id: 'world', title: { en: 'Council of Nicaea' }, when: year(325), scope: 'world' };
      for (const pin of [ '', '&pin=jeremiah-25' ]) {
         renderView('/timeline?win=40..900' + pin, { 'all/events.json': { events: [ ...events.events, codex, found, less, acts, world ] } });
         await screen.findByRole('heading', { name: 'The history of the text' });
         const drawing = chart().querySelector('svg[role="img"]')!;
         expect(drawing.getAttribute('aria-label')).toMatch(/^After the Bible: 2 texts, 0 finds, 1 event of world history\. Bible events: 2\./);
         if (pin) expect(drawing.getAttribute('aria-label')).toContain('Jeremiah 25');
         fireEvent.click(screen.getByRole('button', { name: /table/i }));
         const rows = within(screen.getByRole('table')).getAllByRole('row').map(row => row.textContent);
         expect(rows.find(row => row?.startsWith('Paul in Corinth'))).toMatch(/Bible events$/);
         expect(rows.find(row => row?.startsWith('Council of Nicaea'))).toMatch(/World history$/);
         expect(rows.find(row => row?.startsWith('Codex Sinaiticus'))).toMatch(/Manuscript$/);
         cleanup();
      }
   });
   it('draws no fulfilment over the texts: their lane is not there', async () => {
      const { container } = renderView('/timeline?win=100..2050&pin=daniel-2', override);
      await screen.findByRole('heading', { name: 'The history of the text' });
      await waitFor(() => expect(container.querySelector('.main-chapter-header')).toHaveTextContent('Daniel 2'));
      expect(chart().querySelector('[data-fulfilment-row]')).toBeNull();
   });
   it('goes on from the title of what it opened: the button went with the break', async () => {
      const { container } = renderView('/timeline?win=-700..-400', override);
      const all = await screen.findByRole('button', { name: 'All' });
      fireEvent.click(all);
      // The view answers to the address from just after it is first drawn.
      await waitFor(() => expect(all).toHaveAttribute('aria-pressed', 'true'));
      const button = screen.getByRole('button', { name: /^Open the 1,770 years/ });
      button.focus();
      fireEvent.click(button);
      expect(search().get('win')).toBe('100..2050');
      expect(document.activeElement).toBe(container.querySelector('.main-chapter-header'));
      expect(document.activeElement).toHaveTextContent('After the Bible');
   });
   it('explains in the legend only the kinds of text on the chart', async () => {
      const legend = () => [ ...document.querySelectorAll('.tl-legend') ].find(el => el.textContent?.startsWith('Texts and finds'));
      renderView('/timeline', { 'all/events.json': { events: [ ...events.events, less ] } });
      await screen.findByRole('img', { name: /written/ });
      expect(legend()).toBeUndefined();
      cleanup();
      clearTimelineCache();
      renderView('/timeline?win=100..2050', override);
      await screen.findByRole('heading', { name: 'The history of the text' });
      expect([ ...legend()!.querySelectorAll('span') ].map(el => el.textContent)).toEqual([ 'Manuscript', 'Find' ]);
   });
   const years = (name: string) => within(screen.getByRole('group', { name: 'Years' })).getByRole('button', { name });
   const pressed = () => within(screen.getByRole('group', { name: 'Years' })).getAllByRole('button', { pressed: true }).map(b => b.textContent);
   it('says which years are shown, one choice of three, none of them ever switched off', async () => {
      renderView('/timeline', override);
      await screen.findByRole('img', { name: /written/ });
      expect(pressed()).toEqual([ 'Bible, today and future' ]);
      fireEvent.click(years('Also the 1,770 years between'));
      expect(search().get('win')).toBe('100..2050');
      // The view answers to the address from just after it is first drawn.
      await waitFor(() => expect(pressed()).toEqual([ 'Also the 1,770 years between' ]));
      for (const name of [ 'Bible times only', 'Bible, today and future' ]) expect(years(name)).toBeEnabled();
      fireEvent.click(years('Bible, today and future'));
      expect(search().get('win')).toBeNull();
      expect(pressed()).toEqual([ 'Bible, today and future' ]);
      fireEvent.click(years('Also the 1,770 years between'));
      fireEvent.click(years('Bible times only'));
      expect(search().get('win')).toBeNull();
      expect(pressed()).toEqual([ 'Bible times only' ]);
      expect(screen.queryByRole('button', { name: /^Open the 1,770 years/ })).toBeNull();
      fireEvent.click(years('Bible, today and future'));
      expect(screen.getByRole('button', { name: /^Open the 1,770 years/ })).toBeVisible();
   });
   it('closes on the chart itself, where the reader was before opening it (owner 2026-12-24)', async () => {
      renderView('/timeline?win=-700..-400', override);
      await screen.findByRole('img', { name: /written/ });
      expect(screen.queryByRole('button', { name: 'Close the 1,770 years' })).toBeNull();
      await waitFor(() => { fireEvent.click(years('Also the 1,770 years between')); expect(screen.getByRole('button', { name: 'Close the 1,770 years' })).toBeVisible(); });
      // Whatever the reader looks at meanwhile.
      fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
      expect(search().get('win')).not.toBe('100..2050');
      fireEvent.click(screen.getByRole('button', { name: 'Close the 1,770 years' }));
      expect(search().get('win')).toBe('-700..-400');
      expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Open the 1,770 years/ }));
   });
   it.each([ '100..2050', '-200..600', '1900..2050' ])('has its way back for every period that goes on after the Bible (%s), also from a link', async win => {
      renderView('/timeline?win=' + win + '&sel=codex', override);
      fireEvent.click(await screen.findByRole('button', { name: 'Close the 1,770 years' }));
      // What the closed break hides is let go with it.
      await waitFor(() => expect(location.search).toBe(''));
   });
   it('names the year of the year line alone: nobody of the Bible is shown there to count', async () => {
      renderView('/timeline?win=100..2050', override);
      await screen.findByRole('heading', { name: 'The history of the text' });
      fireEvent.mouseMove(chart().querySelector('svg')!, { clientX: 350 });
      expect((await screen.findByText(/^Year line · /)).textContent).toMatch(/^Year line · \d+ C\.E\.$/);
   });
   it('hides texts and finds together with their switch', async () => {
      renderView('/timeline?win=100..2050', override);
      await screen.findByRole('heading', { name: 'The history of the text' });
      fireEvent.click(screen.getByRole('button', { name: 'Lanes' }));
      fireEvent.click(screen.getByRole('button', { name: 'Texts and finds' }));
      expect(chart().querySelector('[data-event="codex"], [data-event="found"]')).toBeNull();
   });
});
