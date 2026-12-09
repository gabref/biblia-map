import { useEffect, useState, useSyncExternalStore } from 'react';
import { useAsyncData, type AsyncState } from '../../hooks/useAsyncData';
import { useQueryParam } from '../../routing/routes';
import type { Passage, SetId } from '../contract';
import type { SetFile } from '../views';
import { loadPassages, loadTimelineManifest, TimelineManifestLoadError, TimelineOutOfDateError } from './loader';
import { parseSet } from './sets';
import { getTimelineStore, type TimelineStore, type EntryRef } from './store';

export type TimelineState =
   | { status: 'loading' }
   | { status: 'error'; error: Error; outOfDate: boolean; retry?: () => void }
   | { status: 'ready'; store: TimelineStore; set: SetId; version: number };

export function useTimelineSet(): SetId { return parseSet(useQueryParam('set')); }
const noopSubscribe = () => () => {};
function useVersion(store: TimelineStore | null) {
   return useSyncExternalStore(store?.subscribe ?? noopSubscribe, () => store?.version ?? 0);
}

function useRetryableData<T>(load: () => Promise<T>, dependencies: React.DependencyList) {
   const [attempt, setAttempt] = useState(0);
   const state = useAsyncData(load, [ ...dependencies, attempt ]);
   return { ...state, retry: () => setAttempt(n => n + 1) };
}

export function useTimeline(first: readonly SetFile[], options?: { idle?: readonly SetFile[]; set?: SetId }): TimelineState {
   const selectedSet = useTimelineSet();
   const set = options?.set ?? selectedSet;
   const { data: store, error, retry } = useRetryableData(async () => {
      const store = getTimelineStore(set, await loadTimelineManifest());
      await store.load(first);
      return store;
   }, [ set, first.join('|') ]);
   const version = useVersion(store);
   const idle = options?.idle;
   const idleKey = idle?.join('|');
   const [scheduled, setScheduled] = useState<{ store: TimelineStore; key: string } | null>(null);
   useEffect(() => {
      if (!store || !idleKey) return;
      const load = () => setScheduled({ store, key: idleKey });
      if (typeof window.requestIdleCallback === 'function') {
         const handle = window.requestIdleCallback(load, { timeout: 4000 });
         return () => window.cancelIdleCallback(handle);
      }
      const timer = window.setTimeout(load, 2000);
      return () => window.clearTimeout(timer);
   }, [ store, idleKey ]);
   const idleDue = scheduled?.store === store && scheduled?.key === idleKey;
   const idleState = useRetryableData(async () => {
      if (idleDue && store && idle) await store.load(idle);
   }, [ store, idleKey, idleDue ]);
   if (error instanceof TimelineManifestLoadError) return { status: 'error', error, outOfDate: false };
   if (error) return { status: 'error', error, outOfDate: error instanceof TimelineOutOfDateError, retry };
   if (idleState.error) return { status: 'error', error: idleState.error, outOfDate: false, retry: idleState.retry };
   return store ? { status: 'ready', store, set, version } : { status: 'loading' };
}

type FileState =
   | { status: 'idle' | 'loading' | 'ready' }
   | { status: 'error'; error: Error; retry(): void };

function useStoreFile(store: TimelineStore | null, file: SetFile, when: boolean): FileState {
   useVersion(store);
   const state = useRetryableData(async () => {
      if (store && when) await store.load([ file ]);
   }, [ store, file, when ]);
   if (store?.has(file)) return { status: 'ready' };
   if (!store || !when) return { status: 'idle' };
   if (state.error) return { status: 'error', error: state.error, retry: state.retry };
   return { status: 'loading' };
}

export function useEnsureMinor(store: TimelineStore | null, kind: 'people' | 'events', when: boolean): FileState {
   return useStoreFile(store, `${kind}-minor.json`, when);
}

export function usePassages(store: TimelineStore | null, id: string | null): AsyncState<Passage[]> {
   return useAsyncData(() => store && id ? loadPassages(store.set, id) : Promise.resolve([]), [ store, id ]);
}
type ResolvedEntry =
   | { status: 'found'; entry: EntryRef }
   | { status: 'idle' | 'loading' | 'notShown'; entry: null }
   | { status: 'error'; entry: null; error: Error; retry(): void };

export function useResolvedEntry(store: TimelineStore | null, id: string | null): ResolvedEntry {
   useVersion(store);
   const state = useRetryableData(() => store && id ? store.resolve(id) : Promise.resolve(null), [ store, id ]);
   if (!store || !id) return { status: 'idle', entry: null };
   const entry = store.get(id) ?? state.data;
   if (entry) return { status: 'found', entry };
   if (state.error) return { status: 'error', entry: null, error: state.error, retry: state.retry };
   return { status: state.isLoading ? 'loading' : 'notShown', entry: null };
}

export function useResearchIndex(store: TimelineStore | null) {
   const state = useStoreFile(store, 'research/index.json', true);
   return { ...state, index: store?.researchIndex() ?? null };
}
