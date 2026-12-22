import { useEffect } from 'react';

/** The reader takes over: a page that scrolls by itself stops. */
export const USER_SCROLL = [ 'wheel', 'touchstart', 'keydown', 'pointerdown' ] as const;

/** `#entry` in the address: the page was opened for the entry itself (a row's link in the Research admin). */
export function opensOnEntry(): boolean { return window.location.hash === '#entry'; }

/**
 * Such a page starts at the entry's panel, below the chart, with the focus on its heading (or, in a panel without one,
 * on the open row that names the entry). The chart still grows while its data comes in, so the page stays at the panel
 * until the reader's first input, or for ten seconds. This happens once: the address then loses its `#entry`.
 * `isEntry`: false for a panel that is on the page beside the entry's own.
 */
export function useEntryLanding(card: React.RefObject<HTMLElement | null>, isEntry = true): void {
   useEffect(() => {
      if (!isEntry || !card.current || !opensOnEntry()) return;
      history.replaceState(history.state, '', window.location.pathname + window.location.search);
      const panel = card.current.closest<HTMLElement>('.tl-card-panel') ?? card.current;
      const heading = panel.querySelector<HTMLElement>('h2, h3, [aria-expanded="true"]');
      if (heading) {
         if (heading.tabIndex < 0) heading.tabIndex = -1;
         // No focus ring: the reader pressed nothing on this page yet.
         heading.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
      }
      const stay = () => panel.scrollIntoView({ block: 'start', behavior: 'instant' });
      const size = new ResizeObserver(stay), end = new AbortController();
      const stop = () => { size.disconnect(); end.abort(); };
      for (const type of USER_SCROLL) window.addEventListener(type, stop, { capture: true, passive: true, signal: end.signal });
      setTimeout(stop, 10_000);
      size.observe(document.body);
      stay();
      return stop;
   }, [ card, isEntry ]);
}
