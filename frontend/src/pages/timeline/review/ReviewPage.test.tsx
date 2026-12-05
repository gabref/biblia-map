import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { checklists } from '../../../timeline/__fixtures__';
import { events } from '../../../timeline/__fixtures__/all/events';
import { year } from '../../../timeline/__fixtures__/all/core';
import { mockTimelineFetch } from '../../../timeline/__fixtures__/testing';
import { clearTimelineCache } from '../../../timeline/data/loader';
import { ReviewPage } from './ReviewPage';
import { BY_KEY, MARKS_KEY } from './marks';

function renderPage(search = '') {
   window.history.replaceState(null, '', '/timeline/review' + search);
   return render(<ReviewPage params={search.includes('set=checked') ? { set: 'checked' } : {}} datasetId="nwt" />);
}
function openRow(name: string) {
   fireEvent.click(within(screen.getByRole('row', { name: new RegExp(name) })).getByRole('button', { name: 'Open' }));
}
beforeEach(() => {
   clearTimelineCache();
   localStorage.clear();
});
afterEach(() => {
   vi.restoreAllMocks();
   vi.unstubAllGlobals();
});

it('loads only the manifest and checklists, with progress for each list', async () => {
   const { requests } = mockTimelineFetch();
   renderPage('?set=checked');
   await screen.findByRole('tab', { name: /People/ });
   expect(screen.getAllByRole('tab')).toHaveLength(checklists.lists.length);
   const prayers = screen.getByRole('tab', { name: /Prayers/ });
   expect(within(prayers).getByRole('progressbar')).toHaveAttribute('aria-valuemax', '2');
   expect(requests).toEqual([ 'manifest.json', 'checklists.json' ]);
});

it('sets noindex while open', async () => {
   mockTimelineFetch();
   const { unmount } = renderPage();
   await screen.findByRole('tab', { name: /People/ });
   expect(document.head.querySelector('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
   unmount();
   expect(document.head.querySelector('meta[name="robots"]')).toBeNull();
});

it('disables todo ticks, persists changes and confirms clearing them', async () => {
   mockTimelineFetch();
   renderPage('?list=people');
   expect(await screen.findByRole('checkbox', { name: 'Verified: Eve' })).toBeDisabled();
   fireEvent.click(screen.getByRole('checkbox', { name: 'Verified: Abraham' }));
   expect(screen.getByText('1 mark not exported')).toBeVisible();
   expect(JSON.parse(localStorage.getItem(MARKS_KEY)!)).toEqual({ checked: [ 'abraham' ], unchecked: [] });
   expect(screen.getByText('Checked (not exported)')).toBeVisible();
   fireEvent.click(screen.getByRole('checkbox', { name: 'Verified: Jeremiah' }));
   expect(screen.getByText('Unchecked (not exported)')).toBeVisible();
   const clear = screen.getByRole('button', { name: 'Clear marks' });
   fireEvent.click(clear);
   fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
   expect(screen.getByText('2 marks not exported')).toBeVisible();
   fireEvent.click(clear);
   fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Clear marks' }));
   expect(screen.getByRole('button', { name: 'Export' })).toBeDisabled();
   expect(screen.getByRole('checkbox', { name: 'Verified: Jeremiah' })).toBeChecked();
});

it('keeps filters in the URL and respects combined filters', async () => {
   mockTimelineFetch();
   renderPage('?list=people&status=todo&check=1&q=sat&lang=en');
   expect(await screen.findByRole('checkbox', { name: 'Verified: Satan' })).toBeDisabled();
   expect(screen.getAllByRole('checkbox')).toHaveLength(1);
   fireEvent.change(screen.getByRole('searchbox'), { target: { value: '' } });
   fireEvent.click(screen.getByRole('button', { name: 'Needs check' }));
   expect(screen.getAllByRole('checkbox')).toHaveLength(2);
   fireEvent.click(screen.getByRole('tab', { name: /Prayers/ }));
   expect(new URLSearchParams(location.search)).toEqual(new URLSearchParams('list=prayers&status=todo&lang=en'));
   expect(screen.getByText('2 of 2')).toBeVisible();
});

it.each([ false, true ])('asks once and exports retained marks, storage full = %s', async full => {
   mockTimelineFetch();
   const blobs: Blob[] = [];
   vi.stubGlobal('URL', class extends URL {
      static createObjectURL(blob: Blob) { blobs.push(blob); return 'blob:review'; }
      static revokeObjectURL() {}
   });
   const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
   if (full) vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full'); });
   renderPage('?list=people');
   fireEvent.click(await screen.findByRole('checkbox', { name: 'Verified: Abraham' }));
   if (full) expect(screen.getByText(/export before you close/i)).toBeVisible();
   const exportButton = screen.getByRole('button', { name: 'Export' });
   fireEvent.click(exportButton);
   fireEvent.change(screen.getByRole('textbox', { name: 'Your name, written as reviewedBy' }), { target: { value: ' owner ' } });
   fireEvent.click(screen.getByRole('button', { name: 'Save and export' }));
   expect(click.mock.instances[0]).toHaveProperty('download', 'review-marks.json');
   expect(blobs[0].type).toBe('application/json');
   const raw = await blobs[0].text();
   const file = JSON.parse(raw);
   expect(file).toMatchObject({ format: 'bibliamap-review-marks', version: 1, by: 'owner', checked: [ 'abraham' ], unchecked: [] });
   expect(raw).toBe(JSON.stringify(file, null, 2) + '\n');
   if (!full) expect(localStorage.getItem(BY_KEY)).toBe('owner');
   fireEvent.click(exportButton);
   expect(blobs).toHaveLength(2);
   expect(screen.getByText('1 mark not exported')).toBeVisible();
   fireEvent.click(screen.getByRole('button', { name: 'Change name' }));
   expect(screen.getByRole('textbox')).toHaveValue('owner');
});

it('opens a place with only the all-set core', async () => {
   const { requests } = mockTimelineFetch();
   renderPage('?list=places&set=checked');
   await screen.findByRole('tab', { name: /Places/ });
   openRow('Jerusalem');
   expect(await within(screen.getByRole('dialog')).findByText('Sources')).toBeVisible();
   expect(screen.getByRole('dialog')).toHaveTextContent('Jerusalem');
   expect(requests).toEqual([ 'manifest.json', 'checklists.json', 'all/core.json' ]);
});

it('resolves a minor person when their row opens', async () => {
   const { requests } = mockTimelineFetch();
   renderPage('?list=people');
   await screen.findByRole('tab', { name: /People/ });
   openRow('Obed');
   expect(await within(screen.getByRole('dialog')).findByText('to be verified')).toBeVisible();
   expect(requests).toContain('all/people-minor.json');
});

it('labels secular dates and gives the chronology of each alternative in the open card', async () => {
   const when = { ...year(-586), chronology: 'secular', alt: [ year(-606), { ...year(-587), chronology: 'secular' } ] };
   mockTimelineFetch({ override: { 'all/events.json': { events: events.events.map(row =>
      row.id === 'fall-of-jerusalem' ? { ...row, when } : row) } } });
   renderPage('?list=events');
   await screen.findByRole('tab', { name: /Events/ });
   openRow('Fall of Jerusalem');
   const dialog = within(screen.getByRole('dialog'));
   expect(await dialog.findByText('587 B.C.E. · secular chronology')).toBeVisible();
   expect(dialog.getByText('alternative dating · 607 B.C.E. · JW chronology')).toBeVisible();
   expect(dialog.getByText('alternative dating · 588 B.C.E. · secular chronology')).toBeVisible();
});

it('links the first chapter reference and reports an unresolved entry without fetching unrelated files', async () => {
   const base = checklists.lists[0];
   const item = { ...base.items[0], entry: 'missing', firstRef: [ [ 24025000, 24025000 ] ], kind: 'city', what: 'exile' };
   const { requests } = mockTimelineFetch({ override: { 'checklists.json': {
      ...checklists, lists: [ { ...base, items: [ item ] } ],
   } } });
   renderPage('?q=exile');
   expect(await screen.findByRole('link', { name: 'Jeremiah 25' })).toHaveAttribute('href', '/read/jeremiah/25');
   expect(screen.getByText('city · exile')).toBeVisible();
   openRow('Fall of Jerusalem');
   expect(await within(screen.getByRole('dialog')).findByText(/not shown/i)).toBeVisible();
   expect(requests).toEqual([ 'manifest.json', 'checklists.json', 'all/core.json', 'all/events.json' ]);
});

it('loads an article body and links to the all-set research page', async () => {
   const { requests } = mockTimelineFetch();
   renderPage('?list=events&set=checked');
   await screen.findByRole('tab', { name: /Events/ });
   openRow('Why 607');
   const dialog = within(screen.getByRole('dialog'));
   expect(await dialog.findByText('Reading Jeremiah 25')).toBeVisible();
   expect(dialog.getByRole('link', { name: 'Open the research' })).toHaveAttribute('href', '/research/seventy-years');
   expect(requests).toEqual([ 'manifest.json', 'checklists.json', 'all/research/index.json', 'all/research/seventy-years.en.json' ]);
});

it('offers reload for a manifest error and retries a checklist error in place', async () => {
   const fail = [ 'manifest.json' ];
   mockTimelineFetch({ fail });
   const { unmount } = renderPage();
   expect(await screen.findByRole('button', { name: 'Reload page' })).toBeVisible();
   unmount();
   fail[0] = 'checklists.json';
   renderPage();
   const retry = await screen.findByRole('button', { name: 'Try again' });
   fail.pop();
   fireEvent.click(retry);
   await screen.findByRole('tab', { name: /Places/ });
});

it('renders a window of a large list and scrolls to later rows', async () => {
   const row = checklists.lists[0].items[0];
   const items = Array.from({ length: 3000 }, (_, i) => ({ ...row, id: 'item-' + i, name: { en: 'Item ' + i } }));
   const counts = { total: items.length, pending: items.length, checked: 0, todo: 0 };
   mockTimelineFetch({ override: { 'checklists.json': { counts, lists: [ { list: 'letters', items, counts } ] } } });
   renderPage();
   await screen.findByRole('tab', { name: /Letters/ });
   const table = screen.getByRole('table');
   expect(within(table).getAllByRole('row').length).toBeLessThan(40);
   fireEvent.scroll(table.closest('[tabindex="0"]')!, { target: { scrollTop: 40000 } });
   await waitFor(() => expect(within(table).getByText('Item 1000')).toBeVisible());
});
