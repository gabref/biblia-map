import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { getTimelineStore } from './store';
import { manifest } from '../__fixtures__';
import { mockTimelineFetch } from '../__fixtures__/testing';
import { clearTimelineCache, loadPassages } from './loader';

beforeEach(clearTimelineCache);
afterEach(() => vi.restoreAllMocks());

it('resolves a former id and a minor id, then stops', async () => {
   const { requests } = mockTimelineFetch();
   const store = getTimelineStore('all', manifest);
   await store.load([ 'core.json', 'people.json' ]);
   expect((await store.resolve('jeremias'))?.row).toMatchObject({ id: 'jeremiah' });
   expect(store.get('obed')).toBeNull();
   expect((await store.resolve('obed'))?.kind).toBe('person');
   expect(requests.filter((r) => r === 'all/people-minor.json')).toHaveLength(1);
   expect(await store.resolve('no-such-id')).toBeNull();
   expect(requests).not.toContain('all/events-minor.json');
});
it('indexes fulfilments with their prophecy', async () => {
   mockTimelineFetch();
   const store = getTimelineStore('all', manifest);
   await store.load([ 'core.json', 'prophecies.json' ]);
   expect(store.get('statue-1914')).toMatchObject({ kind: 'fulfilment', prophecy: { id: 'statue-dream' } });
});
it('keeps the two sets apart', async () => {
   mockTimelineFetch();
   expect(getTimelineStore('all', manifest)).not.toBe(getTimelineStore('checked', manifest));
   expect(getTimelineStore('all', manifest)).toBe(getTimelineStore('all', manifest));
});

it.each([ 'fall-of-babylon', 'babylonian-empire' ])('loads the reverse fulfilment passage for %s', async (id) => {
   mockTimelineFetch();
   expect(await loadPassages('all', id)).toContainEqual(expect.objectContaining({
      from: 'prophecy', mode: 'foretells', refs: [ [ 24025011, 24025012 ] ],
      prophecy: 'seventy-years', fulfilment: 'seventy-years-babylon',
   }));
   expect(await loadPassages('checked', id)).toEqual([]);
});

it('starts a new page lifetime with fresh tables and file requests for the same hash', async () => {
   const { requests } = mockTimelineFetch();
   const first = getTimelineStore('all', manifest);
   await first.load([ 'core.json' ]);
   clearTimelineCache();
   const next = getTimelineStore('all', manifest);
   expect(next.has('core.json')).toBe(false);
   await next.load([ 'core.json' ]);
   expect(requests.filter(path => path === 'all/core.json')).toHaveLength(2);
});
