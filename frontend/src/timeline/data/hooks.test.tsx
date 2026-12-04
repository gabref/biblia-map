import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { navigate } from '../../routing/routes';
import { useResolvedEntry, useTimeline } from './hooks';
import { FIRST_FILES } from '../views';
import { mockTimelineFetch } from '../__fixtures__/testing';
import { clearTimelineCache } from './loader';

beforeEach(clearTimelineCache);
afterEach(() => vi.restoreAllMocks());

it('is ready only after the first files, then loads the idle ones', async () => {
   const { requests } = mockTimelineFetch();
   const { result } = renderHook(() => useTimeline(FIRST_FILES.regions, { idle: [ 'research/index.json' ] }));
   await waitFor(() => expect(result.current.status).toBe('ready'));
   expect(requests).toEqual(expect.arrayContaining([ 'all/core.json', 'all/people.json', 'all/events.json', 'all/chapters.json' ]));
   expect(requests).not.toContain('all/prophecies.json');
   await waitFor(() => expect(requests).toContain('all/research/index.json'), { timeout: 3500 });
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
