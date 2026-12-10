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

function deferred<P>(load: () => Promise<ComponentType<P>>): Deferred<P> {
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
 * ask early (when the control could appear), so people do not see the gap.
 */
export function useDeferred<P>(module: Deferred<P>, wanted: boolean): ComponentType<P> | null {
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
   }, [ module, wanted, component ]);

   return component ?? module.loaded();
}

/**
 * Boot (main.tsx): a wide screen that starts with the menu folded shows the flyout button on its first paint,
 * so fetch it together with the other boot downloads.
 */
export function preloadShellExtras(): void {
   if (storedRailCollapsed() && window.matchMedia?.(WIDE_SIDEBAR).matches) void railViewsFlyout.preload().catch(() => undefined);
}
