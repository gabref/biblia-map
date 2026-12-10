/**
 * Shell components kept out of the entry chunk (initial JS budget): the folded menu's Timeline flyout and the
 * phone settings sheet. Both only matter on interaction or in one layout, so App.tsx renders them through
 * `useDeferred`, which starts the download as soon as the control can appear.
 */
import { useEffect, useState, type ComponentType } from 'react';

import { storedRailCollapsed } from '../hooks/useNavRail';

/** The left menu is a column (and can fold to a rail) from this width; below it is a top bar + tab bar. */
export const WIDE_SIDEBAR = '(min-width: 1101px)';

export interface Deferred<P> {
   /** Starts (or reuses) the download. A failed one can be retried. */
   preload: () => Promise<ComponentType<P>>;
   loaded: () => ComponentType<P> | null;
}

export function deferred<P>(load: () => Promise<ComponentType<P>>): Deferred<P> {
   let component: ComponentType<P> | null = null;
   let request: Promise<ComponentType<P>> | null = null;

   return {
      preload: () => {
         request ??= load().then(
            (loaded) => (component = loaded),
            (error: unknown) => {
               request = null;
               throw error;
            },
         );

         return request;
      },
      loaded: () => component,
   };
}

export const railViewsFlyout = deferred(() => import('./RailViewsFlyout').then((m) => m.RailViewsFlyout));
export const shellSettingsSheet = deferred(() => import('./ShellSettingsSheet').then((m) => m.ShellSettingsSheet));

/**
 * The component once its chunk is in, else null. Unlike React.lazy there is no Suspense fallback and, once
 * there, it stays the same element type, so its state and focus survive. `wanted` starts the download: callers
 * ask early (when the control could appear), so people do not see the gap. A failed download is tried again when
 * `retry` changes (e.g. a tap counter on the control that opens it).
 */
export function useDeferred<P>(module: Deferred<P>, wanted: boolean, retry: unknown = null): ComponentType<P> | null {
   const [ component, setComponent ] = useState(() => module.loaded());

   useEffect(() => {
      if (!wanted || component) return undefined;

      let live = true;

      module.preload().then((loaded) => {
         if (live) setComponent(() => loaded);
      }, () => undefined);

      return () => {
         live = false;
      };
   }, [ module, wanted, component, retry ]);

   return component ?? module.loaded();
}

const FLYOUT_WAIT_MS = 2000;

/**
 * Boot (main.tsx awaits it with the core dictionary): a wide screen that starts with the menu folded shows the
 * flyout button on its first paint, so its chunk (under 1 KB) is fetched with the other boot downloads and the
 * first render waits for it, at most FLYOUT_WAIT_MS. Never rejects: without the chunk the button comes later.
 */
export function preloadShellExtras(): Promise<void> {
   if (!storedRailCollapsed() || !window.matchMedia?.(WIDE_SIDEBAR).matches) return Promise.resolve();

   // A stalled request must not hold the first paint: after FLYOUT_WAIT_MS the button just comes later.
   return Promise.race([
      railViewsFlyout.preload().then(() => undefined, () => undefined),
      new Promise<void>((resolve) => setTimeout(resolve, FLYOUT_WAIT_MS)),
   ]);
}
