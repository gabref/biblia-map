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

export interface DragOptions {
   /** false: ignore touch pointers (the native scroll pans there). Read on every pointerdown. */
   touch?: boolean;
}
/**
 * Report incremental movement after crossing the threshold, including the first three pixels.
 * A second pointer going down ends the drag, so a pinch never pans as well.
 */
export function bindDrag(el: HTMLElement, move: (dx: number, dy: number, firstMove: boolean) => void, end: (interrupted: boolean) => void,
   options: DragOptions = {}): () => void {
   let start: { x: number; y: number; id: number } | null = null;
   let moving = false;
   function down(e: PointerEvent) {
      if (start) {
         if (e.pointerId === start.id) return;
         if (moving) end(true);
         start = null;
         return;
      }
      if (e.button !== 0 || (options.touch === false && e.pointerType === 'touch')) return;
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
      if (moving) end(false);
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
const CLICK_GUARD_EXPIRY = 1000;
/**
 * Swallows exactly the click the browser fires after a drag or pinch is released. Armed on release, it stays
 * armed through that click's dispatch (so `active()` is true for every handler of it) and then lets go. A fresh
 * pointerdown or a 1 s expiry disarms it, so a later, real click is never dropped, however slow the release's
 * rerender was.
 */
export function useClickGuard(): { arm(): void; active(): boolean } {
   const guard = useRef<{ arm(): void; active(): boolean; stop(): void } | null>(null);
   if (!guard.current) {
      let armed = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const stop = () => {
         armed = false;
         clearTimeout(timer);
         window.removeEventListener('click', onClick, true);
         window.removeEventListener('pointerdown', stop, true);
      };
      // Capture phase, before the handlers read active(); the guard lets go once the dispatch is over.
      function onClick() {
         window.removeEventListener('click', onClick, true);
         clearTimeout(timer);
         timer = setTimeout(stop, 0);
      }
      guard.current = {
         arm() {
            stop();
            armed = true;
            window.addEventListener('click', onClick, true);
            window.addEventListener('pointerdown', stop, true);
            timer = setTimeout(stop, CLICK_GUARD_EXPIRY);
         },
         active: () => armed,
         stop,
      };
   }
   useEffect(() => guard.current!.stop, []);
   return guard.current;
}
/** Mouse drag pans the window. `touch: false` leaves touch to the native scroll (time charts when narrow). */
export function useDragPan(ref: RefObject<HTMLElement | null>, options: { enabled: boolean; touch?: boolean; onPan(dxFraction: number, firstMove: boolean): void; onEnd?(): void }) {
   const guard = useClickGuard();
   const pan = useEffectEvent(options.onPan);
   const end = useEffectEvent(() => options.onEnd?.());
   const touch = useRef(options.touch);
   useEffect(() => { touch.current = options.touch; });
   useElementBinding(ref, options.enabled, el => {
      let width = 1;
      return bindDrag(el,
         (dx, _dy, firstMove) => {
            if (firstMove) width = el.getBoundingClientRect().width || 1;
            pan(dx / width, firstMove);
         },
         () => { guard.arm(); end(); },
         { get touch() { return touch.current; } },
      );
   });
   return { dragged: guard.active };
}

export interface PinchHandlers {
   /** A second finger went down: the midpoint in client coordinates. */
   onStart(midClientX: number, midClientY: number): void;
   /** Distance ratio since the last report (> 1: fingers apart, zoom in). Reported past a 2% change. */
   onZoom(factor: number): void;
   onEnd(): void;
}
/**
 * Two-finger pinch from touch events on the element (time charts: the inner host of ChartScroll).
 * The page keeps one-finger scrolling: preventDefault only while two touches are down and only when the
 * event is cancelable. A pinch the browser already owns (not cancelable) is ignored until every finger lifts.
 */
export function usePinchZoom(ref: RefObject<HTMLElement | null>, handlers: PinchHandlers, enabled = true): { pinched(): boolean } {
   const start = useEffectEvent(handlers.onStart);
   const zoom = useEffectEvent(handlers.onZoom);
   const stop = useEffectEvent(handlers.onEnd);
   const active = useRef(false);
   const guard = useClickGuard();
   useElementBinding(ref, enabled, el => {
      let distance = 0;
      let ignored = false;
      function pair(e: TouchEvent) {
         const [ a, b ] = [ e.touches[0], e.touches[1] ];
         return { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2, d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) };
      }
      function finish() {
         active.current = false;
         guard.arm();
         stop();
      }
      function touchstart(e: TouchEvent) {
         if (e.touches.length !== 2 || active.current || ignored) return;
         const p = pair(e);
         distance = p.d;
         active.current = true;
         start(p.x, p.y);
      }
      function touchmove(e: TouchEvent) {
         if (!active.current || e.touches.length < 2) return;
         if (!e.cancelable) {
            ignored = true;
            finish();
            return;
         }
         e.preventDefault();
         const p = pair(e);
         if (!distance) { distance = p.d; return; }
         const factor = p.d / distance;
         if (Math.abs(factor - 1) <= 0.02) return;
         distance = p.d;
         zoom(factor);
      }
      function touchend(e: TouchEvent) {
         if (active.current && e.touches.length < 2) finish();
         if (!e.touches.length) ignored = false;
      }
      const opts = { passive: false } as const;
      el.addEventListener('touchstart', touchstart, opts);
      el.addEventListener('touchmove', touchmove, opts);
      el.addEventListener('touchend', touchend, opts);
      el.addEventListener('touchcancel', touchend, opts);
      return () => {
         active.current = false;
         el.removeEventListener('touchstart', touchstart);
         el.removeEventListener('touchmove', touchmove);
         el.removeEventListener('touchend', touchend);
         el.removeEventListener('touchcancel', touchend);
      };
   });
   return { pinched: () => active.current || guard.active() };
}
