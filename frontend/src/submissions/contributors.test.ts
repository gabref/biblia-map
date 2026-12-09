import { afterEach, expect, it, vi } from 'vitest';

import { loadContributorNames, resetContributorCache } from './contributors';

afterEach(() => {
   resetContributorCache();
   vi.useRealTimers();
   vi.unstubAllGlobals();
});

it('merges contributor lookups into one request and caches them', async () => {
   const fetchMock = vi.fn(async () => Response.json({ c_aaaaaaaaaa: 'Anna' }));
   vi.stubGlobal('fetch', fetchMock);

   const a = loadContributorNames([ 'c_bbbbbbbbbb', 'c_aaaaaaaaaa' ]);
   const b = loadContributorNames([ 'c_aaaaaaaaaa', 'bad' ]);
   expect(await a).toEqual({ c_aaaaaaaaaa: 'Anna' });
   expect(await b).toEqual({ c_aaaaaaaaaa: 'Anna' });
   expect(await loadContributorNames([ 'c_bbbbbbbbbb', 'bad' ])).toEqual({});
   expect(fetchMock).toHaveBeenCalledTimes(1);
   expect(fetchMock).toHaveBeenCalledWith('/api/contributors?ids=c_aaaaaaaaaa,c_bbbbbbbbbb', { credentials: 'omit', signal: expect.any(AbortSignal) });
});

it('resolves {} on HTTP and network failures without caching the failure', async () => {
   const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(Response.json({ c_aaaaaaaaaa: 'Anna' }));
   vi.stubGlobal('fetch', fetchMock);
   const ids = [ 'c_aaaaaaaaaa' ];

   await expect(loadContributorNames(ids)).resolves.toEqual({});
   await expect(loadContributorNames(ids)).resolves.toEqual({});
   await expect(loadContributorNames(ids)).resolves.toEqual({ c_aaaaaaaaaa: 'Anna' });
});

it('sorts the union in chunks of 100 and returns only the names each caller asked for', async () => {
   const ids = Array.from({ length: 101 }, (_, i) => `c_${String(i).padStart(10, '0')}`);
   const fetchMock = vi.fn(async (url: string) => {
      const requested = url.split('=')[1].split(',');
      return Response.json(Object.fromEntries(requested.map((id) => [ id, 'Anna' ])));
   });
   vi.stubGlobal('fetch', fetchMock);

   const a = loadContributorNames([ ...ids ].reverse());
   const b = loadContributorNames([ ids[100] ]);
   expect(Object.keys(await a).sort()).toEqual(ids);
   expect(await b).toEqual({ [ids[100]]: 'Anna' });
   expect(fetchMock.mock.calls.map(([ url ]) => url)).toEqual([
      `/api/contributors?ids=${ids.slice(0, 100).join(',')}`,
      `/api/contributors?ids=${ids[100]}`,
   ]);
});

it('expires known and absent names after 600 seconds', async () => {
   vi.useFakeTimers();
   vi.setSystemTime(0);
   const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ c_aaaaaaaaaa: 'Anna' }))
      .mockResolvedValueOnce(Response.json({ c_bbbbbbbbbb: 'Bruno' }));
   vi.stubGlobal('fetch', fetchMock);
   const ids = [ 'c_aaaaaaaaaa', 'c_bbbbbbbbbb' ];

   const first = loadContributorNames(ids);
   await vi.runAllTimersAsync();
   expect(await first).toEqual({ c_aaaaaaaaaa: 'Anna' });
   vi.setSystemTime(Date.now() + 599_999);
   expect(await loadContributorNames(ids)).toEqual({ c_aaaaaaaaaa: 'Anna' });
   expect(fetchMock).toHaveBeenCalledTimes(1);
   vi.setSystemTime(Date.now() + 1);
   const refreshed = loadContributorNames(ids);
   await vi.runAllTimersAsync();
   expect(await refreshed).toEqual({ c_bbbbbbbbbb: 'Bruno' });
});

it('does not fetch an id that is already being fetched', async () => {
   let release!: (response: Response) => void;
   const fetchMock = vi.fn()
      .mockImplementationOnce(() => new Promise<Response>(resolve => { release = resolve; }))
      .mockImplementation(async (url: string) => Response.json(
         Object.fromEntries(url.split('=')[1].split(',').map(id => [ id, 'Bruno' ]))));
   vi.stubGlobal('fetch', fetchMock);

   const a = loadContributorNames([ 'c_aaaaaaaaaa' ]);
   await new Promise(resolve => setTimeout(resolve, 5));
   const b = loadContributorNames([ 'c_aaaaaaaaaa', 'c_bbbbbbbbbb' ]);
   await new Promise(resolve => setTimeout(resolve, 5));
   expect(fetchMock).toHaveBeenCalledTimes(2);
   expect(fetchMock.mock.calls[1][0]).toBe('/api/contributors?ids=c_bbbbbbbbbb');

   release(Response.json({ c_aaaaaaaaaa: 'Anna' }));
   expect(await a).toEqual({ c_aaaaaaaaaa: 'Anna' });
   expect(await b).toEqual({ c_aaaaaaaaaa: 'Anna', c_bbbbbbbbbb: 'Bruno' });
});

it('times out a stalled shared request after 10 seconds, resolving every waiter with {} and retrying next time', async () => {
   vi.useFakeTimers();
   const fetchMock = vi.fn()
      .mockImplementationOnce((_url: string, init: RequestInit) => new Promise((_, reject) => {
         init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
      }))
      .mockResolvedValue(Response.json({ c_aaaaaaaaaa: 'Anna' }));
   vi.stubGlobal('fetch', fetchMock);

   const a = loadContributorNames([ 'c_aaaaaaaaaa' ]);
   await vi.advanceTimersByTimeAsync(1);
   const b = loadContributorNames([ 'c_aaaaaaaaaa' ]);
   await vi.advanceTimersByTimeAsync(1);
   expect(fetchMock).toHaveBeenCalledTimes(1);
   await vi.advanceTimersByTimeAsync(10_000);
   await expect(a).resolves.toEqual({});
   await expect(b).resolves.toEqual({});

   const c = loadContributorNames([ 'c_aaaaaaaaaa' ]);
   await vi.advanceTimersByTimeAsync(1);
   await expect(c).resolves.toEqual({ c_aaaaaaaaaa: 'Anna' });
   expect(fetchMock).toHaveBeenCalledTimes(2);
});

it('caches nothing from a flush when one of its chunks fails', async () => {
   const ids = Array.from({ length: 101 }, (_, i) => `c_${String(i).padStart(10, '0')}`);
   const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json(Object.fromEntries(ids.slice(0, 100).map(id => [ id, 'Anna' ]))))
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValue(Response.json({ [ids[0]]: 'Anna' }));
   vi.stubGlobal('fetch', fetchMock);

   await expect(loadContributorNames(ids)).resolves.toEqual({});
   expect(fetchMock).toHaveBeenCalledTimes(2);
   await expect(loadContributorNames([ ids[0] ])).resolves.toEqual({ [ids[0]]: 'Anna' });
   expect(fetchMock).toHaveBeenCalledTimes(3);
});

it('does not let an older flush overwrite a newer cached name', async () => {
   const ids = Array.from({ length: 101 }, (_, i) => `c_${String(i).padStart(10, '0')}`);
   let slow!: (response: Response) => void;
   const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ [ids[0]]: 'Old' }))
      .mockImplementationOnce(() => new Promise<Response>(resolve => { slow = resolve; }))
      .mockResolvedValueOnce(Response.json({ [ids[0]]: 'New' }));
   vi.stubGlobal('fetch', fetchMock);

   const older = loadContributorNames(ids);
   await new Promise(resolve => setTimeout(resolve, 5));
   // The first chunk has finished and left the in-flight map; the second is still pending.
   const newer = loadContributorNames([ ids[0] ]);
   expect(await newer).toEqual({ [ids[0]]: 'New' });

   slow(Response.json({}));
   await older;
   expect(await loadContributorNames([ ids[0] ])).toEqual({ [ids[0]]: 'New' });
   expect(fetchMock).toHaveBeenCalledTimes(3);
});
