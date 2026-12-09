import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { bindDrag } from './wheel';

export interface PanZoomView { x: number; y: number; k: number }
export function usePanZoom({ min, max, initial, clamp, draw, programmaticMin = min }: {
   min: number; max: number; initial: PanZoomView; clamp?(view: PanZoomView): PanZoomView;
   /** Whole-tree fit can be below the floor used by wheel, buttons and pinch. */
   programmaticMin?: number;
   /** Paint the live transform; React only gets the view when the gesture ends. */
   draw?(view: PanZoomView): void;
}) {
   const [ view, update ] = useState(initial);
   const live = useRef(view);
   const pending = useRef(false);
   const [ el, bind ] = useState<HTMLElement | null>(null);
   const until = useRef(0);
   const constrain = (v: PanZoomView) => clamp?.(v) ?? v;
   function apply(v: PanZoomView, preview = false) {
      live.current = constrain(v);
      pending.current = preview;
      if (preview && draw) draw(live.current);
      else update(live.current);
   }
   function commit() {
      if (!pending.current) return;
      pending.current = false;
      update(live.current);
   }
   function setView(v: PanZoomView) { apply({ ...v, k: Math.max(programmaticMin, Math.min(max, v.k)) }); }
   function zoomBy(factor: number, at?: [ number, number ]) {
      const rect = el?.getBoundingClientRect();
      const [ x, y ] = at ?? [ (rect?.width ?? 0) / 2, (rect?.height ?? 0) / 2 ];
      const v = live.current, k = Math.max(min, Math.min(max, v.k * factor));
      apply({ k, x: x - (x - v.x) * k / v.k, y: y - (y - v.y) * k / v.k });
   }
   const zoom = useEffectEvent(zoomBy);
   const pan = useEffectEvent((dx: number, dy: number, preview = false) => {
      const v = live.current;
      apply({ ...v, x: v.x + dx, y: v.y + dy }, preview);
   });
   // Translate and zoom about the midpoint in one step, then clamp once.
   const pinchBy = useEffectEvent((dx: number, dy: number, factor: number, [ x, y ]: [ number, number ]) => {
      const v = live.current, k = factor === 1 ? v.k : Math.max(min, Math.min(max, v.k * factor));
      apply({ k, x: x - (x - v.x - dx) * k / v.k, y: y - (y - v.y - dy) * k / v.k }, true);
   });
   useEffect(() => {
      if (!el) return;
      function wheel(e: WheelEvent) {
         e.preventDefault();
         if (!e.deltaY) return;
         const rect = el!.getBoundingClientRect();
         zoom(e.deltaY < 0 ? 1.25 : 0.8, [ e.clientX - rect.left, e.clientY - rect.top ]);
      }
      function key(e: KeyboardEvent) {
         if (e.target !== el) return;
         switch (e.key) {
            case 'ArrowLeft': pan(-40, 0); break;
            case 'ArrowRight': pan(40, 0); break;
            case 'ArrowUp': pan(0, -40); break;
            case 'ArrowDown': pan(0, 40); break;
            case '+': case '=': zoom(1.25); break;
            case '-': case '−': zoom(0.8); break;
            default: return;
         }
         e.preventDefault();
      }
      // Two pointers pinch: zoom by their distance ratio around the midpoint and pan by its movement.
      // One pointer pans through bindDrag, which lets go as soon as the second pointer goes down.
      const pointers = new Map<number, [ number, number ]>();
      let pinch: { x: number; y: number; d: number } | null = null;
      function measure() {
         const [ a, b ] = [ ...pointers.values() ];
         return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, d: Math.hypot(a[0] - b[0], a[1] - b[1]) };
      }
      function down(e: PointerEvent) {
         if (e.button !== 0 || pointers.size >= 2) return;
         pointers.set(e.pointerId, [ e.clientX, e.clientY ]);
         if (pointers.size === 2) pinch = measure();
      }
      function move(e: PointerEvent) {
         if (!pointers.has(e.pointerId)) return;
         pointers.set(e.pointerId, [ e.clientX, e.clientY ]);
         if (!pinch) return;
         const next = measure(), rect = el!.getBoundingClientRect();
         pinchBy(next.x - pinch.x, next.y - pinch.y, pinch.d > 0 && next.d > 0 ? next.d / pinch.d : 1, [ next.x - rect.left, next.y - rect.top ]);
         pinch = next;
         until.current = Date.now() + 250;
      }
      function up(e: PointerEvent) {
         if (!pointers.delete(e.pointerId)) return;
         if (pinch || (pending.current && pointers.size === 0)) {
            until.current = Date.now() + 250;
            commit();
         }
         pinch = null;
      }
      const unbind = bindDrag(el, (dx, dy) => pan(dx, dy, true), (interrupted) => {
         until.current = Date.now() + 250;
         // The second pointer extends the same gesture into a pinch.
         if (!interrupted) commit();
      });
      el.addEventListener('pointerdown', down);
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
      el.addEventListener('wheel', wheel, { passive: false });
      el.addEventListener('keydown', key);
      return () => {
         unbind();
         el.removeEventListener('pointerdown', down);
         window.removeEventListener('pointermove', move);
         window.removeEventListener('pointerup', up);
         window.removeEventListener('pointercancel', up);
         el.removeEventListener('wheel', wheel);
         el.removeEventListener('keydown', key);
      };
   }, [ el ]);
   return { view, live, setView, zoomBy, bind, dragged: () => pending.current || Date.now() < until.current };
}
