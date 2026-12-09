import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const RAIL_KEY = 'biblia-map:navRail';

/** What a page can ask of the left menu (desktop only: below 1101 px the menu is a tab bar and this has no effect). */
export interface NavRailApi {
   /** True while the menu is folded to a rail of icons. */
   collapsed: boolean;
   setCollapsed: (collapsed: boolean) => void;
}

const NavRailContext = createContext<NavRailApi>({ collapsed: false, setCollapsed: () => undefined });

function readRail(): boolean {
   try {
      return localStorage.getItem(RAIL_KEY) === '1';
   } catch {
      return false;
   }
}

/** Owns the rail state and remembers it. Call once, in the shell, and hand the result to `NavRailProvider`. */
export function useNavRailState(): NavRailApi {
   const [ collapsed, setState ] = useState(readRail);
   const setCollapsed = useCallback((next: boolean) => {
      setState(next);

      try {
         localStorage.setItem(RAIL_KEY, next ? '1' : '0');
      } catch { /* The choice still holds for this session. */ }
   }, []);

   // Another tab changed it.
   useEffect(() => {
      const onStorage = (event: StorageEvent): void => {
         if (event.key === RAIL_KEY) setState(event.newValue === '1');
      };

      window.addEventListener('storage', onStorage);

      return () => window.removeEventListener('storage', onStorage);
   }, []);

   return useMemo(() => ({ collapsed, setCollapsed }), [ collapsed, setCollapsed ]);
}

export const NavRailProvider = NavRailContext.Provider;

/** For pages: `const { setCollapsed } = useNavRail();` e.g. "Enlarge the map" calls `setCollapsed(true)`. */
export function useNavRail(): NavRailApi {
   return useContext(NavRailContext);
}
