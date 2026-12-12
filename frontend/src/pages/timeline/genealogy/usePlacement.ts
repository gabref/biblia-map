import { useEffect, useMemo, useState } from 'react';
import type { PanZoomView } from '../../../timeline/ui/panZoom';
import type { drawTree } from './treeDrawing';

type Drawing = ReturnType<typeof drawTree>;
/** How long after the last zoom step of a burst the names are placed again (0: at every step, as tests of the drawing
 * at each step need). */
export const placementTiming = { settleMs: 150 };
/**
 * The drawing for the view, kept per zoom step (going back with + or − is instant). Several zoom steps close together
 * (wheel ticks, repeated + or −, a pinch) show the new scale at once with the names already placed; the names are
 * placed again once, `placementTiming.settleMs` after the last step (design round 3 I-1, Codex round 3 #3); `settling`
 * meanwhile. A first step after a pause is placed at once.
 */
export function usePlacement(view: PanZoomView, inputs: readonly unknown[], draw: (view: PanZoomView) => Drawing) {
   // A new tree, size or type: a new set (only the view changes between the drawings kept).
   const cache = useMemo(() => ({ drawings: new Map<string, Drawing>(), view: undefined as PanZoomView | undefined,
      zoomedAt: -Infinity }), inputs);
   const [, settle] = useState(0);
   // (Out and back in again multiplies the scale by 0.8 and 1.25: the same step within rounding.)
   const step = (v: PanZoomView) => v.k.toFixed(5), key = (v: PanZoomView) => `${step(v)}/${Math.round(v.x * 2)}/${Math.round(v.y * 2)}`;
   const now = performance.now(), last = cache.view, zoomed = !!last && step(last) !== step(view);
   // A zoom step soon after another one, not drawn before: the last placement, at the new scale.
   const defer = zoomed && now - cache.zoomedAt < placementTiming.settleMs && !cache.drawings.has(key(view));
   if (zoomed) cache.zoomedAt = now;
   const at = defer ? last! : view, { drawings } = cache;
   let drawing = drawings.get(key(at));
   if (!drawing) {
      drawings.set(key(at), drawing = draw(at));
      if (drawings.size > 16) drawings.delete(drawings.keys().next().value!);
   }
   if (!defer) cache.view = view;
   useEffect(() => {
      if (!defer) return;
      const timer = setTimeout(() => { cache.zoomedAt = -Infinity; settle(n => n + 1); }, placementTiming.settleMs);
      return () => clearTimeout(timer);
   });
   return { drawing, settling: defer };
}
