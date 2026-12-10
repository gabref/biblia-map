import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useRoute } from '../../../routing/routes';
import * as loader from '../../../timeline/data/loader';
import { checklists } from '../../../timeline/__fixtures__';
import { events } from '../../../timeline/__fixtures__/all/events';
import { year } from '../../../timeline/__fixtures__/all/core';
import { mockTimelineFetch } from '../../../timeline/__fixtures__/testing';
import { ReviewPage } from './ReviewPage';
import { BY_KEY, MARKS_KEY, saveMarks } from './marks';

function renderPage(search = '') {
   window.history.replaceState(null, '', '/timeline/review' + search);
   return render(<ReviewPage params={search.includes('set=checked') ? { set: 'checked' } : {}} datasetId="nwt" />);
}
function openRow(name: string) {
   fireEvent.click(within(screen.getByRole('row', { name: new RegExp(name) })).getByRole('button', { name: 'Open' }));
}
function captureDownloads() {
   const blobs: Blob[] = [];
   vi.stubGlobal('URL', class extends URL {
      static createObjectURL(blob: Blob) { blobs.push(blob); return 'blob:review'; }
      static revokeObjectURL() {}
   });
   const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
   return { blobs, click };
}

beforeEach(() => {
   loader.clearTimelineCache();
   localStorage.clear();
});
afterEach(() => {
   vi.restoreAllMocks();
   vi.unstubAllGlobals();
   saveMarks({ checked: [], unchecked: [] });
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
   const { blobs, click } = captureDownloads();
   if (full) vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full'); });
   renderPage('?list=people');
   fireEvent.click(await screen.findByRole('checkbox', { name: 'Verified: Abraham' }));
   if (full) expect(screen.getByText(/export before you close/i)).toBeVisible();
   const exportButton = screen.getByRole('button', { name: 'Export' });
   fireEvent.click(exportButton);
   fireEvent.change(screen.getByRole('textbox', { name: 'Your name, written as reviewedBy' }), { target: { value: ' owner ' } });
   fireEvent.click(screen.getByRole('button', { name: 'Save and export' }));
   await waitFor(() => expect(blobs).toHaveLength(1));
   expect(click.mock.instances[0]).toHaveProperty('download', 'review-marks.json');
   expect(blobs[0].type).toBe('application/json');
   const raw = await blobs[0].text();
   const file = JSON.parse(raw);
   expect(file).toMatchObject({ format: 'bibliamap-review-marks', version: 1, by: 'owner', checked: [ 'abraham' ], unchecked: [] });
   expect(raw).toBe(JSON.stringify(file, null, 2) + '\n');
   if (!full) expect(localStorage.getItem(BY_KEY)).toBe('owner');
   fireEvent.click(exportButton);
   await waitFor(() => expect(blobs).toHaveLength(2));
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
   // The owner corrects here: the card does not send them to the Contribute page.
   expect(screen.queryByRole('link', { name: 'Suggest a correction' })).toBeNull();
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
   await waitFor(() => expect(requests).toEqual([
      'manifest.json', 'checklists.json', 'all/research/index.json', 'all/research/seventy-years.en.json',
   ]));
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

it('exports a session mark after visiting the research article and going back', async () => {
   mockTimelineFetch();
   const { blobs } = captureDownloads();
   localStorage.setItem(BY_KEY, 'owner');
   vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full'); });
   function Routes() {
      const { route, params } = useRoute();
      return route.name === 'timeline' ? <ReviewPage params={params} datasetId="nwt" /> : <p>{route.name}</p>;
   }
   window.history.replaceState(null, '', '/timeline/review?list=events');
   render(<Routes />);
   fireEvent.click(await screen.findByRole('checkbox', { name: 'Verified: Fall of Jerusalem' }));
   openRow('Why 607');
   fireEvent.click(await screen.findByRole('link', { name: 'Open the research' }));
   expect(screen.getByText('research')).toBeVisible();
   window.history.back();
   expect(await screen.findByRole('checkbox', { name: 'Verified: Fall of Jerusalem' })).toBeChecked();
   expect(screen.getByText(/export before you close/i)).toBeVisible();
   fireEvent.click(screen.getByRole('button', { name: 'Export' }));
   await waitFor(() => expect(blobs).toHaveLength(1));
   expect(JSON.parse(await blobs[0].text())).toMatchObject({ checked: [ 'fall-of-jerusalem' ], by: 'owner' });
});

it('merges edits from two open instances and reflects edits and Clear on storage events', async () => {
   mockTimelineFetch();
   const first = within(renderPage('?list=people').container);
   const second = within(renderPage('?list=people').container);
   const abraham = { name: 'Verified: Abraham' }, obed = { name: 'Verified: Obed' };
   const firstAbraham = await first.findByRole('checkbox', abraham);
   const secondObed = await second.findByRole('checkbox', obed);
   fireEvent.click(firstAbraham);
   fireEvent.click(secondObed); // Before the second tab receives the first storage event.
   expect(JSON.parse(localStorage.getItem(MARKS_KEY)!)).toEqual({ checked: [ 'abraham', 'obed' ], unchecked: [] });
   const notify = () => fireEvent(window, new StorageEvent('storage', {
      key: MARKS_KEY, newValue: localStorage.getItem(MARKS_KEY), storageArea: localStorage,
   }));
   notify();
   expect(first.getByRole('checkbox', obed)).toBeChecked();
   expect(second.getByRole('checkbox', abraham)).toBeChecked();
   fireEvent.click(first.getByRole('button', { name: 'Clear marks' }));
   fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Clear marks' }));
   notify();
   expect(secondObed).not.toBeChecked();
   expect(second.getByRole('button', { name: 'Export' })).toBeDisabled();
});

it('ticks immediately and keeps the mark when the queued save fails', async () => {
   mockTimelineFetch();
   let release!: () => void;
   const held = new Promise<void>(resolve => { release = resolve; });
   const request = (_key: string, edit: () => void) => held.then(edit);
   vi.stubGlobal('navigator', Object.create(navigator, { locks: { value: { request } } }));
   const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full'); });
   renderPage('?list=people');
   const checkbox = await screen.findByRole('checkbox', { name: 'Verified: Abraham' });
   try {
      fireEvent.click(checkbox);
      expect(checkbox).toBeChecked();
      expect(screen.getByText('Checked (not exported)')).toBeVisible();
      expect(write).not.toHaveBeenCalled();
   } finally {
      release();
   }
   expect(await screen.findByText(/export before you close/i)).toBeVisible();
   expect(checkbox).toBeChecked();
});

it('waits for an in-flight marks write in another tab before applying an edit', async () => {
   mockTimelineFetch();
   let release!: () => void;
   const pending = new Promise<void>(resolve => { release = resolve; });
   const request = vi.fn(async (_key: string, edit: () => void) => { await pending; edit(); });
   vi.stubGlobal('navigator', Object.create(navigator, { locks: { value: { request } } }));
   renderPage('?list=people');
   fireEvent.click(await screen.findByRole('checkbox', { name: 'Verified: Abraham' }));
   localStorage.setItem(MARKS_KEY, JSON.stringify({ checked: [ 'obed' ], unchecked: [] }));
   release();
   await waitFor(() => expect(screen.getByText('2 marks not exported')).toBeVisible());
   expect(request).toHaveBeenCalledWith(MARKS_KEY, expect.any(Function));
   expect(JSON.parse(localStorage.getItem(MARKS_KEY)!)).toEqual({ checked: [ 'obed', 'abraham' ], unchecked: [] });
});

it('waits for a queued edit before downloading the resulting marks', async () => {
   mockTimelineFetch();
   localStorage.setItem(BY_KEY, 'owner');
   localStorage.setItem(MARKS_KEY, JSON.stringify({ checked: [ 'abraham' ], unchecked: [] }));
   const { blobs } = captureDownloads();
   let release!: () => void;
   const held = new Promise<void>(resolve => { release = resolve; });
   const request = (_key: string, edit: () => void) => held.then(edit);
   vi.stubGlobal('navigator', Object.create(navigator, { locks: { value: { request } } }));
   renderPage('?list=people');
   fireEvent.click(await screen.findByRole('checkbox', { name: 'Verified: Obed' }));
   fireEvent.click(screen.getByRole('button', { name: 'Export' }));
   expect(blobs).toHaveLength(0);
   release();
   await waitFor(() => expect(blobs).toHaveLength(1));
   expect(JSON.parse(await blobs[0].text())).toMatchObject({ checked: [ 'abraham', 'obed' ], unchecked: [] });
});

it('keeps the requested checkbox state when two instances tick the same item before synchronizing', async () => {
   mockTimelineFetch();
   const first = within(renderPage('?list=people').container);
   const second = within(renderPage('?list=people').container);
   const abraham = { name: 'Verified: Abraham' };
   fireEvent.click(await first.findByRole('checkbox', abraham));
   fireEvent.click(await second.findByRole('checkbox', abraham));
   expect(JSON.parse(localStorage.getItem(MARKS_KEY)!)).toEqual({ checked: [ 'abraham' ], unchecked: [] });
});

it('combines a failed write with later edits from another tab when storage recovers', async () => {
   mockTimelineFetch();
   renderPage('?list=people');
   const abraham = await screen.findByRole('checkbox', { name: 'Verified: Abraham' });
   vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => { throw new Error('full'); });
   fireEvent.click(abraham);
   localStorage.setItem(MARKS_KEY, JSON.stringify({ checked: [ 'obed' ], unchecked: [] }));
   fireEvent.click(screen.getByRole('checkbox', { name: 'Verified: Jeremiah' }));
   const marks = JSON.parse(localStorage.getItem(MARKS_KEY)!);
   expect(marks.checked.sort()).toEqual([ 'abraham', 'obed' ]);
   expect(marks.unchecked).toEqual([ 'jeremiah' ]);
});

it('clears the storage warning once another tab has saved the outstanding edit', async () => {
   mockTimelineFetch();
   renderPage('?list=people');
   const abraham = await screen.findByRole('checkbox', { name: 'Verified: Abraham' });
   vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => { throw new Error('full'); });
   fireEvent.click(abraham);
   expect(screen.getByText(/export before you close/i)).toBeVisible();
   localStorage.setItem(MARKS_KEY, JSON.stringify({ checked: [ 'abraham', 'obed' ], unchecked: [] }));
   fireEvent(window, new StorageEvent('storage', { key: MARKS_KEY, storageArea: localStorage }));
   expect(screen.getByText('2 marks not exported')).toBeVisible();
   expect(screen.queryByText(/export before you close/i)).toBeNull();
});

it('saves a changed name with zero marks and downloads only on Export', async () => {
   mockTimelineFetch();
   localStorage.setItem(BY_KEY, 'old');
   const { blobs } = captureDownloads();
   renderPage('?list=people');
   const abraham = await screen.findByRole('checkbox', { name: 'Verified: Abraham' });
   const change = screen.getByRole('button', { name: 'Change name' });
   expect(change).toBeEnabled();
   fireEvent.click(change);
   fireEvent.change(screen.getByRole('textbox'), { target: { value: ' new ' } });
   fireEvent.click(screen.getByRole('button', { name: 'Save' }));
   expect(localStorage.getItem(BY_KEY)).toBe('new');
   expect(blobs).toHaveLength(0);
   fireEvent.click(abraham);
   fireEvent.click(screen.getByRole('button', { name: 'Export' }));
   await waitFor(() => expect(blobs).toHaveLength(1));
   expect(JSON.parse(await blobs[0].text())).toMatchObject({ checked: [ 'abraham' ], by: 'new' });
});

it('shows the index summary and research link while the body is pending and after a body error', async () => {
   mockTimelineFetch();
   let fail!: (error: Error) => void;
   const body = vi.spyOn(loader, 'loadArticleBody').mockImplementationOnce(() => new Promise((_, reject) => { fail = reject; }));
   renderPage('?list=events');
   await screen.findByRole('tab', { name: /Events/ });
   openRow('Why 607');
   const dialog = within(screen.getByRole('dialog'));
   expect(await dialog.findByText('Reading Jeremiah 25')).toBeVisible();
   const link = dialog.getByRole('link', { name: 'Open the research' });
   expect(link).toHaveAttribute('href', '/research/seventy-years');
   // The summary commits before the effect that requests the body runs.
   await waitFor(() => expect(body).toHaveBeenCalledTimes(1));
   fail(new Error('body unavailable'));
   const retry = await dialog.findByRole('button', { name: 'Try again' });
   expect(dialog.getByText('Reading Jeremiah 25')).toBeVisible();
   expect(link).toBeVisible();
   fireEvent.click(retry);
   await waitFor(() => expect(body).toHaveBeenCalledTimes(2));
   expect(dialog.queryByRole('alert')).toBeNull();
});

it('clears the storage warning after undoing the only edit while writes keep failing', async () => {
   mockTimelineFetch();
   renderPage('?list=people');
   const obed = await screen.findByRole('checkbox', { name: 'Verified: Obed' });
   vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full'); });
   fireEvent.click(obed);
   expect(screen.getByText(/export before you close/i)).toBeVisible();
   fireEvent.click(obed);
   expect(obed).not.toBeChecked();
   expect(screen.queryByText(/export before you close/i)).toBeNull();
});

it('keeps the warning when another tab removes a mark and storage becomes inaccessible', async () => {
   mockTimelineFetch();
   localStorage.setItem(MARKS_KEY, JSON.stringify({ checked: [ 'obed' ], unchecked: [] }));
   renderPage('?list=people');
   const obed = await screen.findByRole('checkbox', { name: 'Verified: Obed' });
   expect(obed).toBeChecked();
   localStorage.removeItem(MARKS_KEY); // Another tab clears the mark before its storage event arrives.
   vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied'); });
   vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied'); });
   fireEvent.click(obed);
   expect(obed).not.toBeChecked();
   expect(screen.getByText(/export before you close/i)).toBeVisible();
   fireEvent.click(obed);
   expect(obed).toBeChecked();
   expect(screen.getByText(/export before you close/i)).toBeVisible();
});
