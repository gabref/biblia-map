import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { TimelineOutOfDateError, clearTimelineCache } from '../data/loader';
import { controlTimelineIdle, mockTimelineFetch, readyStore } from '../__fixtures__/testing';
import { RegionsView } from '../../pages/timeline/regions/RegionsView';
import { GenealogyView } from '../../pages/timeline/genealogy/GenealogyView';
import { PropheciesView } from '../../pages/timeline/prophecies/PropheciesView';
import { manifest } from '../__fixtures__';
import { SetSwitch } from './SetSwitch';
import { TimelineGate } from './TimelineGate';
import { TimelineLayout } from './TimelineLayout';

beforeEach(clearTimelineCache);
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

function mockNarrow(narrow: boolean): void {
   vi.stubGlobal('matchMedia', (query: string) => ({
      matches: narrow && query === '(width < 900px)', media: query,
      addEventListener: () => undefined, removeEventListener: () => undefined,
   }));
}

it('narrow: renders one copy of the description, behind the "About this view" toggle', () => {
   mockNarrow(true);
   mockTimelineFetch();
   window.history.replaceState(null, '', '/timeline/regions');
   render(<TimelineLayout view="regions" title="Regions" description="What this view shows" about="Pinch to zoom.">x</TimelineLayout>);
   const toggle = screen.getByRole('button', { name: 'About this view' });
   expect(toggle).toHaveAttribute('aria-expanded', 'false');
   expect(screen.queryByText('What this view shows')).toBeNull();
   fireEvent.click(toggle);
   expect(toggle).toHaveAttribute('aria-expanded', 'true');
   const block = document.getElementById(toggle.getAttribute('aria-controls')!)!;
   expect(screen.getAllByText('What this view shows')).toHaveLength(1);
   expect(block).toHaveTextContent('What this view showsPinch to zoom.');
   expect(screen.getByRole('combobox', { name: 'Timeline views' })).toHaveValue('regions');
   expect(screen.getByRole('link', { name: 'Research behind the timeline' })).toHaveAttribute('href', '/research');
});

it('wide: shows the description in the header and no "About this view" toggle', async () => {
   mockNarrow(false);
   mockTimelineFetch();
   window.history.replaceState(null, '', '/timeline/regions');
   render(<TimelineLayout view="regions" title="Regions" description="What this view shows" about="Pinch to zoom.">x</TimelineLayout>);
   expect(screen.getAllByText('What this view shows')).toHaveLength(1);
   expect(screen.queryByText('Pinch to zoom.')).toBeNull();
   expect(screen.queryByRole('button', { name: 'About this view' })).toBeNull();
   expect(screen.queryByRole('link', { name: 'Research behind the timeline' })).toBeNull();
   expect(await screen.findByRole('button', { name: /Verified only/ })).toBeInTheDocument();
});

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

it('restores the selected prophecy when returning to the complete view', async () => {
   window.history.replaceState(null, '', '/timeline/prophecies?sel=statue-dream&set=checked');
   mockTimelineFetch();
   render(<PropheciesView datasetId="nwt" params={{ set: 'checked' }} />);
   expect(await screen.findByText('Nothing verified here yet')).toBeVisible();
   fireEvent.click(screen.getByRole('button', { name: 'Show the complete data' }));
   expect(window.location.search).toBe('?sel=statue-dream');
   expect(await screen.findByRole('heading', { name: 'The statue dream' })).toBeVisible();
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
   const idle = controlTimelineIdle();
   window.history.replaceState(null, '', '/timeline/' + (View === GenealogyView ? 'genealogy' : 'regions'));
   const path = 'all/' + file;
   const fail = [ path ];
   const { requests } = mockTimelineFetch({ fail });
   render(<View datasetId="nwt" params={{}} />);
   if (file === 'research/index.json') {
      await screen.findByRole('group', { name: /^Judah/ });
      await waitFor(() => expect(idle.scheduled).toBe(true));
      await act(async () => { idle.flush(); });
   }
   expect(await screen.findByRole('alert')).toHaveTextContent(path);
   fail.pop();
   fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
   await waitFor(() => expect(requests.filter(request => request === path)).toHaveLength(2));
   await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
});
