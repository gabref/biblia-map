import { useEffect, useState } from 'react';

/** Once enabled, wait for an idle slot before starting noncritical work. */
export function useIdleReady(enabled: boolean): boolean {
   const [ ready, setReady ] = useState(false);

   useEffect(() => {
      if (!enabled || ready) return;
      const start = () => setReady(true);

      if (typeof window.requestIdleCallback === 'function') {
         const handle = window.requestIdleCallback(start, { timeout: 4000 });
         return () => window.cancelIdleCallback(handle);
      }

      const timer = window.setTimeout(start, 2000);
      return () => window.clearTimeout(timer);
   }, [ enabled, ready ]);

   return enabled && ready;
}
