import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { bindDrag } from './wheel';

export interface PanZoomView { x: number; y: number; k: number }
export function usePanZoom({ min, max, initial, clamp }: {
   min: number; max: number; initial: PanZoomView; clamp?(view: PanZoomView): PanZoomView;
}) {
   const [ view, update ] = useState(initial);
   const [ el, bind ] = useState<HTMLElement | null>(null);
   const until = useRef(0);
   const constrain = (v: PanZoomView) => clamp?.(v) ?? v;
   function setView(v: PanZoomView) { update(constrain({ ...v, k: Math.max(min, Math.min(max, v.k)) })); }
   function zoomBy(factor: number, at?: [ number, number ]) {
      const rect = el?.getBoundingClientRect();
      const [ x, y ] = at ?? [ (rect?.width ?? 0) / 2, (rect?.height ?? 0) / 2 ];
      update(v => {
         const k = Math.max(min, Math.min(max, v.k * factor));
         return constrain({ k, x: x - (x - v.x) * k / v.k, y: y - (y - v.y) * k / v.k });
      });
   }
   const zoom = useEffectEvent(zoomBy);
   const pan = useEffectEvent((dx: number, dy: number) => update(v => constrain({ ...v, x: v.x + dx, y: v.y + dy })));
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
      const unbind = bindDrag(el, pan, () => { until.current = Date.now() + 250; });
      el.addEventListener('wheel', wheel, { passive: false });
      el.addEventListener('keydown', key);
      return () => {
         unbind();
         el.removeEventListener('wheel', wheel);
         el.removeEventListener('keydown', key);
      };
   }, [ el ]);
   return { view, setView, zoomBy, bind, dragged: () => Date.now() < until.current };
}
