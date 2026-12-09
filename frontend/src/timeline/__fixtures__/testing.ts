import { waitFor } from '@testing-library/react';
import { expect, vi } from 'vitest';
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

/** Keep optional prefetch off the real clock. Tests that exercise it can run the queued idle turn. */
export function controlTimelineIdle() {
   let next = 0;
   const pending = new Map<number, IdleRequestCallback>();
   vi.stubGlobal('requestIdleCallback', (callback: IdleRequestCallback) => {
      pending.set(++next, callback);
      return next;
   });
   vi.stubGlobal('cancelIdleCallback', (id: number) => { pending.delete(id); });
   return {
      get scheduled() { return pending.size > 0; },
      flush() {
         const callbacks = [...pending.values()];
         pending.clear();
         for (const callback of callbacks) callback({ didTimeout: false, timeRemaining: () => 10 });
      },
   };
}

/** Record native listener registrations. Start it before rendering. */
export function watchNativeListeners() {
   return vi.spyOn(HTMLElement.prototype, 'addEventListener');
}

/**
 * Wait until `host` has a native `type` listener. Charts bind gestures in passive effects. A findBy can return
 * after the commit but before those effects run: it drains with a timer, while React runs them in a later
 * scheduler task, and on a busy machine the timer is due first.
 */
export function waitForNativeListener(listeners: ReturnType<typeof watchNativeListeners>, host: Element, type: string) {
   return waitFor(() => expect(listeners.mock.calls.some(([event], index) =>
      event === type && listeners.mock.contexts[index] === host)).toBe(true));
}

export async function readyStore(set: SetId, files: readonly SetFile[]): Promise<TimelineStore> {
   mockTimelineFetch();
   const store = getTimelineStore(set, await loadTimelineManifest());
   await store.load(files);
   return store;
}
