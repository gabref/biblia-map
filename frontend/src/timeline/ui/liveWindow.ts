import { useState } from 'react';

type Range = [number, number];
type Preview = Range | null | undefined;

/** A chart's gesture preview. Only the strip subscribes; undefined hands it back to the committed window. */
export function useLiveWindow() {
   const [source] = useState(() => {
      let current: Preview;
      const listeners = new Set<() => void>();
      return {
         getSnapshot: () => current,
         subscribe(listener: () => void) {
            listeners.add(listener);
            return () => { listeners.delete(listener); };
         },
         set(next: Preview) {
            if (next === current || (next && current && next[0] === current[0] && next[1] === current[1])) return;
            current = next;
            listeners.forEach(listener => listener());
         },
      };
   });
   return source;
}

export type LiveWindow = ReturnType<typeof useLiveWindow>;
