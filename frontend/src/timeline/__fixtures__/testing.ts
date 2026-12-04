import { vi } from 'vitest';
import type { SetId } from '../contract';
import { loadTimelineManifest } from '../data/loader';
import { getTimelineStore, type TimelineStore } from '../data/store';
import type { SetFile } from '../views';
import { fixtureFiles } from './index';

export function mockTimelineFetch(options: { fail?: string[]; override?: Record<string, unknown> } = {}): {
   requests: string[]; restore(): void;
} {
   const requests: string[] = [];
   const files = { ...fixtureFiles, ...options.override };
   const prefix = '/generated/timeline/';
   const mock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = new URL(input instanceof Request ? input.url : String(input), 'https://fixture.invalid');
      const path = url.pathname.startsWith(prefix) ? url.pathname.slice(prefix.length) : url.pathname;
      requests.push(path);
      if (options.fail?.includes(path) || !Object.hasOwn(files, path)) return new Response(null, { status: 404 });
      return Response.json(files[path]);
   });
   return { requests, restore: () => mock.mockRestore() };
}

export async function readyStore(set: SetId, files: readonly SetFile[]): Promise<TimelineStore> {
   mockTimelineFetch();
   const store = getTimelineStore(set, await loadTimelineManifest());
   await store.load(files);
   return store;
}
