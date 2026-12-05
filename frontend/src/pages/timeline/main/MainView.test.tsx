import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { clearTimelineCache } from '../../../timeline/data/loader';
import { mockTimelineFetch } from '../../../timeline/__fixtures__/testing';
import { chapters } from '../../../timeline/__fixtures__/all/chapters';
import { prophecies } from '../../../timeline/__fixtures__/all/prophecies';
import { year } from '../../../timeline/__fixtures__/all/core';
import { MainView } from './MainView';

beforeEach(clearTimelineCache);
afterEach(() => vi.restoreAllMocks());
function renderView(url: string) {
   history.replaceState(null, '', url);
   const { requests } = mockTimelineFetch();
   return { ...render(<MainView params={url.includes('set=checked') ? { set: 'checked' } : {}} datasetId="nwt" />), requests };
}
it('restores a pin and target and keeps the chapter and prophecy list closed until requested', async () => {
   renderView('/timeline?pin=jeremiah-25&sel=fall-of-jerusalem');
   expect(await screen.findByRole('heading', { level: 1, name: 'Written → refers to' })).toBeVisible();
   expect((await screen.findByText('Selected chapter')).parentElement).toHaveTextContent('Jeremiah 25');
   const list = screen.getByRole('button', { name: /Show the list of chapters and prophecies/ });
   expect(list).toHaveAttribute('aria-expanded', 'false');
   expect(screen.getByText('2 chapters · 1 prophecy')).toBeVisible();
   fireEvent.click(list);
   fireEvent.click(screen.getByRole('button', { name: 'Jeremiah 52' }));
   expect(screen.getByText('Selected chapter').parentElement).toHaveTextContent('Jeremiah 52');
});
it('loads the selected entry’s passage bucket and opens its chapter in the chart', async () => {
   renderView('/timeline?sel=fall-of-jerusalem');
   expect(await screen.findByText('Passages that speak of it · 3')).toBeVisible();
   fireEvent.click(screen.getAllByRole('button', { name: 'In the chart' })[0]);
   expect(screen.getByText('Selected chapter').parentElement).toHaveTextContent('Jeremiah 52');
});
it('shows review status on a pending chapter', async () => {
   renderView('/timeline?pin=jeremiah-52');
   expect(within((await screen.findByText('Selected chapter')).parentElement!).getByText('to be verified')).toBeVisible();
});
it('describes removed checked references without drawing a self-anchor', async () => {
   renderView('/timeline?pin=jeremiah-25&set=checked');
   expect((await screen.findAllByText('References not yet verified.'))[0]).toBeVisible();
   expect(screen.queryByText(/writing is the event itself/i)).toBeNull();
   expect(screen.getByText('1 link not yet verified')).toBeVisible();
   expect(screen.getByRole('link', { name: 'Open the chapter in BibliaMap' })).toHaveAttribute('href', '/read/jeremiah/25?set=checked');
});
it('writes the visible period to the URL without adding history', async () => {
   renderView('/timeline');
   const n = history.length;
   fireEvent.click(await screen.findByRole('button', { name: /Divided kingdom/ }));
   expect(location.search).toMatch(/win=-1\d{3}\.\.-\d{3}/);
   expect(history.length).toBe(n);
});
it('keeps a full-axis grip range selected until All clears it', async () => {
   renderView('/timeline?win=-4025..100');
   const end = await screen.findByRole('slider', { name: 'End of the window' });
   fireEvent.keyDown(end, { key: 'ArrowRight' });
   const all = within(end.closest<HTMLElement>('[role="group"]')!).getByRole('button', { name: 'All' });
   expect(new URLSearchParams(location.search).get('win')).toBe('-4025..104');
   expect(end).toHaveAttribute('aria-valuenow', '104');
   expect(all).toHaveAttribute('aria-pressed', 'false');
   fireEvent.click(all);
   expect(new URLSearchParams(location.search).has('win')).toBe(false);
   expect(all).toHaveAttribute('aria-pressed', 'true');
});
it('drops the oldest of five pins, steps canonically, unpins and clears on a background click', async () => {
   const { container } = renderView('/timeline');
   const chart = await screen.findByRole('img', { name: /written/ });
   const marks = [...container.querySelectorAll('[data-chapter]')].slice(0, 5);
   for (const mark of marks) fireEvent.click(mark);
   const pins = () => new URLSearchParams(location.search).get('pin')?.split(',');
   expect(pins()).toEqual(marks.slice(1).map(m => m.getAttribute('data-chapter')));
   fireEvent.click(screen.getByRole('button', { name: 'Next chapter' }));
   expect(pins()?.at(-1)).toBe('matthew-24');
   fireEvent.click(screen.getByRole('button', { name: 'Remove Matthew 24' }));
   expect(pins()).toHaveLength(3);
   fireEvent.click(chart);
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
   fireEvent.change(screen.getByRole('combobox', { name: 'Chapter' }), { target: { value: 'genesis-12' } });
   expect(screen.getByText('Selected chapter').parentElement).toHaveTextContent('Genesis 12');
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
it('keeps filters closed on entry and loads only first files before idle', async () => {
   const { requests } = renderView('/timeline');
   await screen.findByRole('img', { name: /written/ });
   expect(requests.slice().sort()).toEqual(['manifest.json', 'all/core.json', 'all/chapters.json', 'all/events.json', 'all/people.json', 'all/prophecies.json'].sort());
   expect(screen.getByRole('button', { name: /^Filters/ })).toHaveAttribute('aria-expanded', 'false');
   fireEvent.click(screen.getByRole('button', { name: /^Filters/ }));
   fireEvent.click(screen.getByRole('button', { name: 'Writing' }));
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
