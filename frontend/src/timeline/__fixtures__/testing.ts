import { vi } from 'vitest';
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
