import { useSyncExternalStore } from 'react';

/** Pointer samples are delivered only to the cursor, period-strip mark and contemporaries panel. */
export function createRegionYearSource() {
   let value: { key: string; year: number } | null = null;
   const listeners = new Set<() => void>();
   return {
      get: (key: string) => value?.key === key ? value.year : undefined,
      publish(next: typeof value) {
         value = next;
         listeners.forEach(listener => listener());
      },
      subscribe(listener: () => void) {
         listeners.add(listener);
         return () => { listeners.delete(listener); };
      },
   };
}
export type RegionYearSource = ReturnType<typeof createRegionYearSource>;
export function useRegionYear(source: RegionYearSource, key: string, fallback: number) {
   const read = () => source.get(key) ?? fallback;
   return useSyncExternalStore(source.subscribe, read, read);
}
