import type { TimelineStore } from './store';

export const stores = new Map<string, TimelineStore>();
const cache = new Map<string, Promise<unknown>>();

export function cached<T>(url: string, load: () => Promise<T>): Promise<T> {
   const previous = cache.get(url);
   if (previous) return previous as Promise<T>;

   const request = load().catch((error: unknown) => {
      if (cache.get(url) === request) cache.delete(url);
      throw error;
   });
   cache.set(url, request);
   return request;
}

/** Tests use this to start a new page lifetime. */
export function clearTimelineCache(): void {
   cache.clear();
   stores.clear();
}
