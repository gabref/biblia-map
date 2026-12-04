import { useEffect, useSyncExternalStore } from 'react';
import { useAsyncData, type AsyncState } from '../../hooks/useAsyncData';
import { useRoute } from '../../routing/routes';
import type { Passage, ResearchIndex, SetId } from '../contract';
import type { SetFile } from '../views';
import { loadPassages, loadTimelineManifest, TimelineOutOfDateError } from './loader';
import { parseSet } from './sets';
import { getTimelineStore, type TimelineStore, type EntryRef } from './store';

export type TimelineState =
   | { status: 'loading' }
   | { status: 'error'; error: Error; outOfDate: boolean }
   | { status: 'ready'; store: TimelineStore; set: SetId; version: number };

export function useTimelineSet(): SetId { return parseSet(useRoute().params.set); }
const noopSubscribe = () => () => {};
function useVersion(store: TimelineStore | null) {
   return useSyncExternalStore(store?.subscribe ?? noopSubscribe, () => store?.version ?? 0);
}

export function useTimeline(first: readonly SetFile[], options?: { idle?: readonly SetFile[] }): TimelineState {
   const set = useTimelineSet();
   const { data: store, error } = useAsyncData(async () => {
      const store = getTimelineStore(set, await loadTimelineManifest());
      await store.load(first);
      return store;
   }, [ set, first.join('|') ]);
   const version = useVersion(store);
   const idle = options?.idle;
   useEffect(() => {
      if (!store || !idle?.length) return;
      const load = () => { void store.load(idle).catch(() => { /* On-demand reads can retry. */ }); };
      if (typeof window.requestIdleCallback === 'function') {
         const handle = window.requestIdleCallback(load, { timeout: 4000 });
         return () => window.cancelIdleCallback(handle);
      }
      const timer = window.setTimeout(load, 2000);
      return () => window.clearTimeout(timer);
   }, [ store, idle?.join('|') ]);
   if (error) return { status: 'error', error, outOfDate: error instanceof TimelineOutOfDateError };
   return store ? { status: 'ready', store, set, version } : { status: 'loading' };
}

export function useEnsureMinor(store: TimelineStore | null, kind: 'people' | 'events', when: boolean): boolean {
   useVersion(store);
   useEffect(() => {
      if (when) void store?.ensureMinor(kind).catch(() => {});
   }, [ store, kind, when ]);
   return store?.has(`${kind}-minor.json`) ?? false;
}

export function usePassages(store: TimelineStore | null, id: string | null): AsyncState<Passage[]> {
   return useAsyncData(() => store && id ? loadPassages(store.set, id) : Promise.resolve([]), [ store, id ]);
}
export function useResolvedEntry(store: TimelineStore | null, id: string | null): {
   entry: EntryRef | null; status: 'idle' | 'loading' | 'found' | 'notShown';
} {
   useVersion(store);
   const loaded = store && id ? store.get(id) : null;
   const state = useAsyncData(() => store && id ? store.resolve(id) : Promise.resolve(null), [ store, id ]);
   if (!store || !id) return { status: 'idle', entry: null };
   const entry = loaded ?? state.data;
   return { entry, status: entry ? 'found' : state.isLoading ? 'loading' : 'notShown' };
}
export function useResearchIndex(store: TimelineStore | null): ResearchIndex | null {
   useVersion(store);
   useEffect(() => {
      void store?.load([ 'research/index.json' ]).catch(() => {});
   }, [ store ]);
   return store?.researchIndex() ?? null;
}
