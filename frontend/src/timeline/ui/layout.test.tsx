import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { TimelineOutOfDateError, clearTimelineCache } from '../data/loader';
import { mockTimelineFetch, readyStore } from '../__fixtures__/testing';
import { RegionsView } from '../../pages/timeline/regions/RegionsView';
import { GenealogyView } from '../../pages/timeline/genealogy/GenealogyView';
import { PropheciesView } from '../../pages/timeline/prophecies/PropheciesView';
import { manifest } from '../__fixtures__';
import { SetSwitch } from './SetSwitch';
import { TimelineGate } from './TimelineGate';

beforeEach(clearTimelineCache);
afterEach(() => vi.restoreAllMocks());

it('switches set and keeps the other params', async () => {
   window.history.replaceState(null, '', '/timeline/regions?sel=jeremiah&ds=nwt');
   render(<SetSwitch set="all" manifest={manifest} />);
   fireEvent.click(screen.getByRole('button', { name: /Verified only/ }));
   expect(window.location.search).toBe('?sel=jeremiah&ds=nwt&set=checked');
});
it('TimelineGate shows the out-of-date message', () => {
   render(<TimelineGate state={{ status: 'error', error: new TimelineOutOfDateError(''), outOfDate: true }}>{() => 'x'}</TimelineGate>);
   expect(screen.getByText('Timeline data out of date, reload')).toBeInTheDocument();
});
it('shows the empty state in the checked set', async () => {
   const store = await readyStore('checked', [ 'core.json', 'prophecies.json' ]);
   render(<TimelineGate state={{ status: 'ready', store, set: 'checked', version: 1 }} isEmpty={(s) => s.prophecies().length === 0}>{() => 'x'}</TimelineGate>);
   expect(screen.getByText('Nothing verified here yet')).toBeInTheDocument();
});

it('opens the checked Prophecies stub and restores the complete view with its pin', async () => {
   window.history.replaceState(null, '', '/timeline/prophecies?sel=statue-dream&set=checked');
   mockTimelineFetch();
   render(<PropheciesView datasetId="nwt" params={{ set: 'checked' }} />);
   expect(await screen.findByText('Nothing verified here yet')).toBeVisible();
   fireEvent.click(screen.getByRole('button', { name: 'Show the complete data' }));
   expect(window.location.search).toBe('?sel=statue-dream');
   expect(await screen.findByText('This view is being built.')).toBeVisible();
   expect(screen.getByRole('button', { name: /Complete/ })).toHaveAttribute('aria-pressed', 'true');
});

it.each([ 'network', 'HTTP' ])('offers Reload after a manifest %s failure', async failure => {
   mockTimelineFetch({ fail: [ 'manifest.json' ] });
   if (failure === 'network') vi.mocked(fetch).mockRejectedValueOnce(new TypeError('Failed to fetch'));
   render(<RegionsView datasetId="nwt" params={{}} />);
   expect(await screen.findByRole('alert')).toHaveTextContent(failure === 'network' ? 'Failed to fetch' : '404 manifest.json');
   expect(screen.getByRole('button', { name: 'Reload page' })).toBeVisible();
});

it.each([
   [ 'core.json', RegionsView ],
   [ 'people-minor.json', GenealogyView ],
   [ 'research/index.json', RegionsView ],
] as const)('retries a failed %s on the mounted timeline view', async (file, View) => {
   const path = 'all/' + file;
   const fail = [ path ];
   const { requests } = mockTimelineFetch({ fail });
   render(<View datasetId="nwt" params={{}} />);
   expect(await screen.findByRole('alert', {}, { timeout: 3500 })).toHaveTextContent(path);
   fail.pop();
   fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
   await screen.findByText('This view is being built.');
   await waitFor(() => expect(requests.filter(request => request === path)).toHaveLength(2), { timeout: 3500 });
   expect(screen.queryByRole('alert')).toBeNull();
});
