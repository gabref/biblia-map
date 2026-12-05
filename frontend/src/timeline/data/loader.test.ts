import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { manifest } from '../__fixtures__';
import { mockTimelineFetch } from '../__fixtures__/testing';
import { passageBucket } from './fnv';
import {
   clearTimelineCache, loadArticleBody, loadChecklists, loadPassages, loadSetFile, loadTimelineManifest, TimelineOutOfDateError,
} from './loader';

beforeEach(clearTimelineCache);
afterEach(() => vi.restoreAllMocks());

it('fetches the manifest without cache, once', async () => {
   const { requests } = mockTimelineFetch();
   const first = loadTimelineManifest();
   expect(loadTimelineManifest()).toBe(first);
   await expect(first).resolves.toEqual(manifest);
   expect(requests).toEqual([ 'manifest.json' ]);
   expect(vi.mocked(fetch).mock.calls[0][1]).toEqual({ cache: 'no-cache' });
});

it.each([ { version: 4 }, { format: 'old-format' }, { sets: null } ])('refuses an incompatible manifest and allows a retry', async (override) => {
   const mock = mockTimelineFetch({ override: { 'manifest.json': { ...manifest, ...override } } });
   await expect(loadTimelineManifest()).rejects.toBeInstanceOf(TimelineOutOfDateError);
   mock.restore();
   mockTimelineFetch();
   await expect(loadTimelineManifest()).resolves.toEqual(manifest);
});

it('loads only the chosen set file with its hash and shares in-flight requests', async () => {
   const { requests } = mockTimelineFetch();
   const [ first, second ] = await Promise.all([ loadSetFile('checked', 'people.json'), loadSetFile('checked', 'people.json') ]);
   expect(first).toBe(second);
   expect(first.people.map((p) => p.id)).toEqual([ 'jeremiah' ]);
   expect(requests).toEqual([ 'manifest.json', 'checked/people.json' ]);
   expect(vi.mocked(fetch).mock.calls.at(-1)![0]).toBe(`/generated/timeline/checked/people.json?v=${manifest.sets.checked.files['people.json'].hash}`);
   expect((await loadSetFile('all', 'people.json')).people.length).toBeGreaterThan(1);
});

it('reads passages from the bucket of the id', async () => {
   const { requests } = mockTimelineFetch();
   expect((await loadPassages('all', 'jeremiah')).map((p) => p.mode)).toEqual([ 'speaks', 'wrote' ]);
   expect(requests).toContain(`all/passages/${passageBucket('jeremiah', 32)}.json`);
   expect(await loadPassages('all', 'nobody')).toEqual([]);
});

it('loads only the selected article body with the hash in the research index', async () => {
   const { requests } = mockTimelineFetch();
   const index = await loadSetFile('checked', 'research/index.json');
   const article = index.articles[0];
   expect(article).toMatchObject({ id: 'seventy-years', about: [ 'jeremiah-25' ], unverifiedLinks: 2 });
   const body = await loadArticleBody('checked', article, 'en');
   expect(body).toMatchObject({ id: 'seventy-years', lang: 'en' });
   expect(vi.mocked(fetch).mock.calls.at(-1)![0]).toBe(`/generated/timeline/checked/research/seventy-years.en.json?v=${article.bodies.en!.hash}`);
   expect(await loadArticleBody('checked', article, 'en')).toBe(body);
   expect(requests).toEqual([ 'manifest.json', 'checked/research/index.json', 'checked/research/seventy-years.en.json' ]);
});

it('shares the top-level checklists using the manifest hash', async () => {
   const { requests } = mockTimelineFetch();
   const file = await loadChecklists();
   expect(file.lists).toHaveLength(5);
   expect(await loadChecklists()).toBe(file);
   expect(requests).toEqual([ 'manifest.json', 'checklists.json' ]);
   expect(vi.mocked(fetch).mock.calls.at(-1)![0]).toBe(`/generated/timeline/checklists.json?v=${manifest.checklists.hash}`);
});

it('retries after a failed request', async () => {
   const mock = mockTimelineFetch({ fail: [ 'all/core.json' ] });
   await expect(loadSetFile('all', 'core.json')).rejects.toThrow('timeline: 404 all/core.json');
   mock.restore();
   const { requests } = mockTimelineFetch();
   await expect(loadSetFile('all', 'core.json')).resolves.toHaveProperty('axis');
   expect(requests).toEqual([ 'all/core.json' ]);
});
