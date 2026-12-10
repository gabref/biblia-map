import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { clearGeneratedDataCache } from '../data/generated';
import { manifest, setFiles } from '../timeline/__fixtures__/manifest';
import { clearTimelineCache, loadSetFile } from '../timeline/data/loader';
import { preloadTimelineView } from '../timeline/viewLoaders';
import { FIRST_FILES } from '../timeline/views';
import { pageLoaders, preloadInitialPage, preloadPageHref } from './pageRegistry';

vi.mock('../timeline/viewLoaders', () => ({ preloadTimelineView: vi.fn() }));

describe('destination preloading', () => {
   const base = '/generated/timeline/';
   const fetch = vi.fn<(url: string) => Promise<Response>>();

   beforeEach(() => {
      clearTimelineCache();
      fetch.mockReset().mockImplementation(async (url) => {
         if (url === base + 'manifest.json') return Response.json(manifest);
         return Response.json(setFiles[url.slice(base.length).split('?')[0]] ?? {});
      });
      vi.stubGlobal('fetch', fetch);
      for (const name of [ 'timeline', 'research', 'insights' ] as const) {
         vi.spyOn(pageLoaders, name).mockResolvedValue({ default: () => null });
      }
   });

   afterEach(() => {
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
      vi.clearAllMocks();
      clearGeneratedDataCache();
      clearTimelineCache();
   });

   it('starts the requested view and manifest together, then reuses versioned checked files', async () => {
      preloadPageHref('/timeline/genealogy?set=checked');
      expect(pageLoaders.timeline).toHaveBeenCalledOnce();
      expect(preloadTimelineView).toHaveBeenCalledExactlyOnceWith('genealogy');
      expect(fetch.mock.calls.map(([ url ]) => url)).toEqual([ base + 'manifest.json' ]);

      // Another intent and then the mounted view must reuse the same requests.
      preloadPageHref('/timeline/genealogy?set=checked');
      await Promise.all(FIRST_FILES.genealogy.map(file => loadSetFile('checked', file)));
      expect(fetch.mock.calls.map(([ url ]) => url)).toEqual([
         base + 'manifest.json',
         ...FIRST_FILES.genealogy.map(file => `${base}checked/${file}?v=${manifest.sets.checked.files[file].hash}`),
      ]);
   });

   it('warms the main view for the old review URL', async () => {
      preloadPageHref('/timeline/review?set=checked');
      expect(preloadTimelineView).toHaveBeenCalledExactlyOnceWith('main');
      await vi.waitFor(() => expect(fetch.mock.calls.map(([ url ]) => url)).toEqual([
         base + 'manifest.json',
         ...FIRST_FILES.main.map(file => `${base}checked/${file}?v=${manifest.sets.checked.files[file].hash}`),
      ]));
   });

   it('uses the destination edition and tab for Bible data', () => {
      preloadPageHref('/insights?tab=chord&ds=nwtsty-i', 'nwtsty');
      expect(fetch.mock.calls.map(([ url ]) => url)).toEqual([
         '/generated/nwtsty-i/manifest.json',
         '/generated/nwtsty-i/books.json',
         '/generated/nwtsty-i/matrices/book.combined.json',
      ]);
   });

   it.each([
      [ 'nwtsty-i', 'nwtsty', 'nwtsty-i' ],
      [ 'stale-url', 'nwtsty-i', 'nwtsty-i' ],
      [ 'stale-url', 'stale-storage', 'nwtsty' ],
   ])('starts code before validating boot edition %s (stored: %s)', async (urlId, storedId, expectedId) => {
      let releaseRegistry!: (response: Response) => void;
      fetch.mockImplementationOnce(() => new Promise(resolve => { releaseRegistry = resolve; }));

      preloadInitialPage(`/insights?tab=chord&ds=${urlId}`, storedId);

      expect(pageLoaders.insights).toHaveBeenCalledOnce();
      expect(fetch.mock.calls.map(([ url ]) => url)).toEqual([ '/generated/datasets.json' ]);
      releaseRegistry(Response.json([ { datasetId: 'nwtsty' }, { datasetId: 'nwtsty-i' } ]));
      await vi.waitFor(() => expect(fetch.mock.calls.map(([ url ]) => url)).toEqual([
         '/generated/datasets.json',
         `/generated/${expectedId}/manifest.json`,
         `/generated/${expectedId}/books.json`,
         `/generated/${expectedId}/matrices/book.combined.json`,
      ]));
   });

   it('respects Save-Data for data prefetch without delaying the view chunk', () => {
      vi.stubGlobal('navigator', { connection: { saveData: true } });
      preloadPageHref('/timeline/map');
      expect(preloadTimelineView).toHaveBeenCalledExactlyOnceWith('map');
      expect(fetch).not.toHaveBeenCalled();
   });
});
