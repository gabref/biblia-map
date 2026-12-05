import { useState } from 'react';
export function useHoverCard<T>() {
   const [ card, setCard ] = useState<{ item: T; x: number; y: number } | null>(null);
   const close = () => setCard(null);
   return { card, enter: (item: T, x: number, y: number) => setCard({ item, x, y }), leave: close, click: close };
}
export function HoverCard({ x, y, viewWidth, viewHeight, children }: {
   x: number; y: number; viewWidth: number; viewHeight: number; children: React.ReactNode;
}): React.ReactElement {
   const flip = x > 0.72 * viewWidth;
   return <div role="tooltip" className="tl-pop" style={{
      left: flip ? undefined : x + 8, right: flip ? viewWidth - x + 8 : undefined, top: Math.min(y + 8, viewHeight),
   }}>{children}</div>;
}
