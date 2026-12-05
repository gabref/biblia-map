import { useEffect, useEffectEvent, useRef, type RefObject } from 'react';

// A gate or a disclosure can mount or replace the node while the ref object stays the same.
function useElementBinding(ref: RefObject<HTMLElement | null>, enabled: boolean, bind: (el: HTMLElement) => () => void): void {
   const binding = useRef<{ el: HTMLElement; detach(): void } | null>(null);
   useEffect(() => {
      const el = enabled ? ref.current : null;
      if (el === binding.current?.el) return;
      binding.current?.detach();
      binding.current = el ? { el, detach: bind(el) } : null;
   });
   useEffect(() => () => {
      binding.current?.detach();
      binding.current = null;
   }, []);
}

export function useTimeChartWheel(ref: RefObject<HTMLElement | null>, onZoom: (factor: number, xFraction: number) => void): void {
   const zoom = useEffectEvent(onZoom);
   useElementBinding(ref, true, el => {
      function wheel(e: WheelEvent) {
         if ((!e.ctrlKey && !e.metaKey) || e.deltaY === 0) return;
         e.preventDefault();
         const rect = el.getBoundingClientRect();
         zoom(e.deltaY < 0 ? 1.5 : 1 / 1.5, Math.max(0, Math.min(1, (e.clientX - rect.left) / (rect.width || 1))));
      }
      el.addEventListener('wheel', wheel, { passive: false });
      return () => el.removeEventListener('wheel', wheel);
   });
}

/** Report incremental movement after crossing the threshold, including the first three pixels. */
export function bindDrag(el: HTMLElement, move: (dx: number, dy: number, firstMove: boolean) => void, end: () => void): () => void {
   let start: { x: number; y: number; id: number } | null = null;
   let moving = false;
   function down(e: PointerEvent) {
      if (e.button !== 0 || start) return;
      start = { x: e.clientX, y: e.clientY, id: e.pointerId };
      moving = false;
   }
   function drag(e: PointerEvent) {
      if (!start || e.pointerId !== start.id) return;
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (!moving && Math.hypot(dx, dy) < 3) return;
      const firstMove = !moving;
      moving = true;
      start.x = e.clientX; start.y = e.clientY;
      move(dx, dy, firstMove);
   }
   function up(e: PointerEvent) {
      if (start?.id !== e.pointerId) return;
      if (moving) end();
      start = null;
   }
   el.addEventListener('pointerdown', down);
   window.addEventListener('pointermove', drag);
   window.addEventListener('pointerup', up);
   window.addEventListener('pointercancel', up);
   return () => {
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', drag);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
   };
}
export function useDragPan(ref: RefObject<HTMLElement | null>, options: { enabled: boolean; onPan(dxFraction: number, firstMove: boolean): void }) {
   const until = useRef(0);
   const pan = useEffectEvent(options.onPan);
   useElementBinding(ref, options.enabled, el => bindDrag(el,
      (dx, _dy, firstMove) => pan(dx / (el.getBoundingClientRect().width || 1), firstMove),
      () => { until.current = Date.now() + 250; },
   ));
   return { dragged: () => Date.now() < until.current };
}
