import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

/**
 * `enter` takes the event's `pointerType` as a fourth argument: a touch "hover" would leave the card stuck open
 * (design 1.6 and 4.5), so touch pointers are ignored and a tap selects the mark instead.
 */
export function useHoverCard<T>() {
   const [ card, setCard ] = useState<{ item: T; x: number; y: number } | null>(null);
   const close = () => setCard(null);
   return {
      card, leave: close, click: close,
      enter: (item: T, x: number, y: number, pointerType?: string) => {
         if (pointerType === 'touch') return;
         setCard({ item, x, y });
      },
   };
}

/**
 * x and y are relative to the host (the nearest positioned ancestor). The card is `position: fixed`, placed from the
 * host's viewport rect, so a scroll container around the chart (ChartScroll) cannot clip it.
 */
export function HoverCard({ x, y, viewWidth, viewHeight, above, children }: {
   x: number; y: number; viewWidth: number; viewHeight: number; above?: boolean; children: React.ReactNode;
}): React.ReactElement {
   const anchor = useRef<HTMLSpanElement>(null);
   const tip = useRef<HTMLDivElement>(null);
   const [ origin, setOrigin ] = useState({ left: 0, top: 0, floor: 0, height: 0 });
   const measure = useCallback(() => {
      const host = anchor.current?.offsetParent?.getBoundingClientRect();
      if (!host) return;
      const floor = above ? parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--topbar-h')) || 0 : 0;
      const height = above ? tip.current?.offsetHeight ?? 0 : 0;
      const { left, top } = host;
      setOrigin(o => o.left === left && o.top === top && o.floor === floor && o.height === height ? o : { left, top, floor, height });
   }, [above]);
   useLayoutEffect(measure);
   // A card opened from the keyboard stays while the page or a scroller moves: follow the host (capture catches scrollers).
   useEffect(() => {
      window.addEventListener('scroll', measure, { capture: true, passive: true });
      window.addEventListener('resize', measure, { passive: true });
      return () => {
         window.removeEventListener('scroll', measure, { capture: true });
         window.removeEventListener('resize', measure);
      };
   }, [ measure ]);
   const viewport = document.documentElement.clientWidth;
   const pointer = Math.min(Math.max(origin.left + x, 0), viewport);
   const flip = pointer > 0.72 * viewport;
   // A flipped card is anchored by its right edge: anchored by `left` and translated, its shrink-to-fit width would be
   // the strip between the pointer and the viewport's edge, one word per line near the edge.
   let top = origin.top + Math.min(y + 8, viewHeight);
   if (above) {
      const preferred = origin.top + Math.min(y - 8, viewHeight) - origin.height;
      // If above is blocked, keep the card beside the pointer rather than over the axis below it.
      top = preferred >= origin.floor ? preferred : Math.max(origin.floor,
         Math.min(origin.top + y - origin.height / 2, window.innerHeight - origin.height));
   }
   return <>
      <span ref={anchor} className="tl-pop-anchor" aria-hidden="true" />
      <div ref={tip} role="tooltip" className="tl-pop" style={{
         ...flip ? { right: viewport - pointer + 8 } : { left: pointer + 8 },
         top,
      }}>{children}</div>
   </>;
}
