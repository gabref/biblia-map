import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { navigate } from '../../routing/routes';
import { useEnsureMinor, useResolvedEntry, useTimeline } from './hooks';
import { FIRST_FILES } from '../views';
import { controlTimelineIdle, mockTimelineFetch, readyStore } from '../__fixtures__/testing';
import { clearTimelineCache } from './loader';

beforeEach(clearTimelineCache);
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it('is ready only after the first files, then loads the idle ones', async () => {
   const idle = controlTimelineIdle();
   const { requests } = mockTimelineFetch();
   const { result } = renderHook(() => useTimeline(FIRST_FILES.regions, { idle: [ 'research/index.json' ] }));
   await waitFor(() => expect(result.current.status).toBe('ready'));
   expect(requests).toEqual(expect.arrayContaining([ 'all/core.json', 'all/people.json', 'all/events.json', 'all/chapters.json' ]));
   expect(requests).not.toContain('all/prophecies.json');
   expect(requests).not.toContain('all/research/index.json');
   await waitFor(() => expect(idle.scheduled).toBe(true));
   await act(async () => { idle.flush(); });
   await waitFor(() => expect(requests).toContain('all/research/index.json'));
});
it('reports an out-of-date manifest', async () => {
   mockTimelineFetch({ override: { 'manifest.json': { format: 'other' } } });
   const { result } = renderHook(() => useTimeline([ 'core.json' ]));
   await waitFor(() => expect(result.current).toMatchObject({ status: 'error', outOfDate: true }));
});

it('resolves a selection again when navigation switches the set', async () => {
   const { requests } = mockTimelineFetch();
   window.history.replaceState(null, '', '/timeline/genealogy?sel=obed');
   const { result } = renderHook(() => {
      const timeline = useTimeline([ 'core.json', 'people.json' ]);
      return useResolvedEntry(timeline.status === 'ready' ? timeline.store : null, 'obed');
   });
   await waitFor(() => expect(result.current.entry?.row.id).toBe('obed'));
   act(() => navigate('/timeline/genealogy?sel=obed&set=checked'));
   expect(result.current.entry).toBeNull();
   await waitFor(() => expect(result.current.status).toBe('notShown'));
   expect(requests).toContain('all/people-minor.json');
   expect(requests).not.toContain('checked/people-minor.json');
});

it('exposes a failed minor file and retries it on the mounted hook', async () => {
   const store = await readyStore('all', [ 'core.json' ]);
   const fail = [ 'all/events-minor.json' ];
   const { requests } = mockTimelineFetch({ fail });
   const { result } = renderHook(() => useEnsureMinor(store, 'events', true));
   await waitFor(() => expect(result.current.status).toBe('error'));
   if (result.current.status !== 'error') throw new Error('Expected the failed minor request');
   expect(result.current.error.message).toContain('all/events-minor.json');
   fail.pop();
   act(result.current.retry);
   await waitFor(() => expect(result.current.status).toBe('ready'));
   expect(store.get('jehoiachin-released')?.kind).toBe('event');
   expect(requests.filter(path => path === 'all/events-minor.json')).toHaveLength(2);
});
