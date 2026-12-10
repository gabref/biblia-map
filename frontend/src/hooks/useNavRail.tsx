import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const RAIL_KEY = 'biblia-map:navRail';

/** What a page can ask of the left menu (desktop only: below 1101 px the menu is a tab bar and this has no effect). */
export interface NavRailApi {
   /** True while the menu is folded to a rail of icons: the user's choice, or a page's temporary request. */
   collapsed: boolean;
   /**
    * The user's own choice (the toggle button). Saved in localStorage, and it cancels any page request:
    * the user's last word wins. Pages should use `pushRail` instead.
    */
   setCollapsed: (collapsed: boolean) => void;
   /**
    * A page asks for the rail (e.g. "Enlarge the map"). Never touches localStorage. Returns a release function
    * (safe to call twice) that gives the menu back to the user's stored choice. Several requests can stack.
    */
   pushRail: () => () => void;
}

const NavRailContext = createContext<NavRailApi>({ collapsed: false, setCollapsed: () => undefined, pushRail: () => () => undefined });

/** The user's stored choice: the menu starts folded (readable before React renders, for boot preloads). */
export function storedRailCollapsed(): boolean {
   try {
      return localStorage.getItem(RAIL_KEY) === '1';
   } catch {
      return false;
   }
}

/** Owns the rail state and remembers the user's choice. Call once, in the shell, and hand the result to `NavRailProvider`. */
export function useNavRailState(): NavRailApi {
   const [ stored, setStored ] = useState(storedRailCollapsed);
   const [ requests, setRequests ] = useState<ReadonlySet<symbol>>(() => new Set());
   const collapsed = stored || requests.size > 0;

   const setCollapsed = useCallback((next: boolean) => {
      setStored(next);
      setRequests(new Set());

      try {
         localStorage.setItem(RAIL_KEY, next ? '1' : '0');
      } catch { /* The choice still holds for this session. */ }
   }, []);

   const pushRail = useCallback(() => {
      const token = Symbol('rail');

      setRequests((current) => new Set(current).add(token));

      return () => setRequests((current) => {
         if (!current.has(token)) return current;
         const next = new Set(current);

         next.delete(token);

         return next;
      });
   }, []);

   // Another tab changed it (a cleared storage has `key === null`).
   useEffect(() => {
      const onStorage = (event: StorageEvent): void => {
         if (event.key === null || event.key === RAIL_KEY) setStored(event.newValue === '1');
      };

      window.addEventListener('storage', onStorage);

      return () => window.removeEventListener('storage', onStorage);
   }, []);

   return useMemo(() => ({ collapsed, setCollapsed, pushRail }), [ collapsed, setCollapsed, pushRail ]);
}

export const NavRailProvider = NavRailContext.Provider;

/**
 * For pages. "Enlarge the map": `const { pushRail } = useNavRail();` then keep the release in a ref and
 * call `release.current = pushRail()` on enlarge, `release.current?.()` on reduce and on unmount.
 */
export function useNavRail(): NavRailApi {
   return useContext(NavRailContext);
}
