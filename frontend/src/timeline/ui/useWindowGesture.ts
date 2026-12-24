import { startTransition, useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { MIN_WINDOW, panWindow, zoomAnchor, zoomWindow, zoomWindowAt, type AnchorScale } from '../scale/windows';
import { useDragPan, usePinchZoom } from './wheel';
import type { ChartScrollApi, ChartScrollScale } from './ChartScroll';
import type { LiveWindow } from './liveWindow';

type Range = [number, number];

const sameRange = (a: Range | null, b: Range | null) => a?.[0] === b?.[0] && a?.[1] === b?.[1];

const MIN_REDRAW_GAP_MS = 100;
const MAX_REDRAW_GAP_MS = 300;

/** Keep only the newest sample, and give input a full gap after the preceding redraw paints. */
export function usePinchWindow(committed: Range | null) {
   const [preview, setPreview] = useState<{ from: Range | null; next: Range | null }>();
   const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
   const frame = useRef<number | null>(null);
   const nextRedrawAt = useRef(-Infinity);
   const submitted = useRef<typeof preview>(undefined);
   const redrawStartedAt = useRef(0);
   const queued = useRef<typeof preview>(undefined);
   const busy = useRef(false);

   const schedule = useCallback(function schedule() {
      if (busy.current || timer.current !== null || !queued.current) return;
      const wait = nextRedrawAt.current - performance.now();
      if (wait > 0) {
         timer.current = setTimeout(() => { timer.current = null; schedule(); }, wait);
         return;
      }
      const sample = queued.current;
      queued.current = undefined;
      if (submitted.current && sameRange(submitted.current.from, sample.from) &&
         sameRange(submitted.current.next, sample.next)) return;
      busy.current = true;
      submitted.current = sample;
      redrawStartedAt.current = performance.now();
      startTransition(() => setPreview(sample));
   }, []);

   useLayoutEffect(() => {
      if (!preview || preview !== submitted.current) return;
      // Do not schedule from the request timestamp. Layout and paint can outlast the nominal gap.
      frame.current = requestAnimationFrame(() => {
         frame.current = null;
         busy.current = false;
         const now = performance.now();
         // Leave more room for preview-only frames on charts/devices with expensive commits.
         nextRedrawAt.current = now + Math.max(MIN_REDRAW_GAP_MS, Math.min(MAX_REDRAW_GAP_MS,
            2 * (now - redrawStartedAt.current)));
         schedule();
      });
      return () => { if (frame.current !== null) cancelAnimationFrame(frame.current); frame.current = null; };
   }, [preview, schedule]);

   const show = useCallback((from: Range | null, next: Range | null) => {
      queued.current = { from, next };
      schedule();
   }, [schedule]);

   const reset = useCallback(() => {
      if (timer.current !== null) clearTimeout(timer.current);
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      timer.current = null;
      frame.current = null;
      nextRedrawAt.current = -Infinity;
      queued.current = undefined;
      submitted.current = undefined;
      busy.current = false;
   }, []);
   const clear = useCallback(() => {
      reset();
      setPreview(undefined);
   }, [reset]);
   useEffect(() => reset, [reset]);
   return { window: preview && sameRange(preview.from, committed) ? preview.next : committed, show, clear };
}

function copyFixedEdges(host: HTMLElement, freezeConnectors = false) {
   for (const edge of host.querySelectorAll<SVGGElement>('[data-window-fixed-edge]')) {
      const source = edge.previousElementSibling?.querySelector('[data-window-fixed-source]');
      if (!source) continue;
      if (freezeConnectors && source.querySelector('[data-window-connector]')) {
         // The inverse transforms on live connectors must not move the fixed half.
         const snapshot = source.cloneNode(true) as SVGGElement;
         snapshot.removeAttribute('id');
         edge.append(snapshot);
         continue;
      }
      const copy = document.createElementNS('http://www.w3.org/2000/svg', 'use');
      copy.setAttribute('href', '#' + source.id);
      edge.append(copy);
   }
}

function clearDrawing(host: HTMLElement, localMatrix: boolean) {
   host.style.removeProperty('--window-shift');
   if (host.hasAttribute('data-window-pinch')) {
      for (const node of host.querySelectorAll<SVGElement>('[data-window-track]')) {
         node.style.removeProperty('transform');
         if (localMatrix) node.removeAttribute('transform');
      }
      for (const node of host.querySelectorAll<SVGElement>('[data-window-connector]')) {
         node.style.removeProperty('transform');
         if (localMatrix) node.removeAttribute('transform');
      }
   }
   if (host.hasAttribute('data-window-drag') || host.hasAttribute('data-window-pinch')) {
      host.removeAttribute('data-window-drag');
      host.removeAttribute('data-window-pinch');
      for (const edge of host.querySelectorAll('[data-window-fixed-edge]')) edge.replaceChildren();
   }
}

export function useWindowGesture(
   chart: { api: RefObject<ChartScrollApi | null>; host: RefObject<HTMLElement | null> },
   { scale, width, window, bounds, liveWindow, pinchPreview, onPinchFrame, onPinchEnd, onWindow, canPan, onStart, fullWindow, zoomFromFull = true, zoomRange, panRange, minSpan = MIN_WINDOW }: {
      scale: ChartScrollScale; width: number; window: Range | null; bounds: readonly [number, number];
      liveWindow?: LiveWindow;
      /** Omit sampled redraws for an affine preview that commits only on release. */
      pinchPreview?: Pick<ReturnType<typeof usePinchWindow>, 'show' | 'clear'>;
      onPinchFrame?(ratio: number, shift: number): void;
      onPinchEnd?(): void;
      /** A new window: by a drag ('pan'), or by a pinch or `zoomTo` ('zoom'). */
      onWindow(next: Range | null, kind: 'pan' | 'zoom'): void;
      canPan?(): boolean;
      onStart?(): void;
      /** Every year there is, where that is an explicit window rather than null: Regions, and Main with the later years open. */
      fullWindow?: Range;
      zoomFromFull?: boolean;
      minSpan?: number;
      panRange?(from: Range, fraction: number): Range;
      zoomRange?(from: Range | null, factor: number, value: number): Range | null;
   },
   nativeTouch: boolean,
) {
   const drawn: Range = [scale.invert(scale.mainStart!)!, scale.invert(scale.mainEnd!)!];
   const pending = useRef<Range | null | undefined>(undefined);
   const pinchState = useRef<{ value: number; offset: number; factor: number; span: number; from: Range | null; initialRange: Range } | null>(null);
   const anchor = useRef<{ value: number; offset: number; window: Range | null } | null>(null);
   const fraction = useRef(0);
   const pinchNodes = useRef<{ tracks: SVGElement[]; connectors: SVGElement[] } | null>(null);
   const previewFrame = useRef<number | null>(null);
   const cancelPreviewFrame = () => {
      if (previewFrame.current !== null) cancelAnimationFrame(previewFrame.current);
      previewFrame.current = null;
   };
   useEffect(() => () => {
      cancelPreviewFrame();
      liveWindow?.set(undefined);
   }, [liveWindow]);

   function drawPinch() {
      const host = chart.host.current, at = pinchState.current;
      if (!host || !at || pending.current === undefined) return;
      const next = pending.current ?? (!zoomFromFull && !at.from ? at.initialRange : bounds);
      const ratio = (drawn[1] - drawn[0]) / (next[1] - next[0]);
      const x = scale.x(at.value);
      if (x === null || !Number.isFinite(ratio) || ratio <= 0) return;
      if (!host.hasAttribute('data-window-pinch')) {
         copyFixedEdges(host, !!onPinchFrame);
         host.setAttribute('data-window-pinch', '');
      }
      // Refresh references only after React swaps in a sampled drawing, not on every touch sample.
      const { tracks, connectors } = pinchNodes.current ??= {
         tracks: Array.from(host.querySelectorAll<SVGElement>('[data-window-track]')),
         connectors: Array.from(host.querySelectorAll<SVGElement>('[data-window-track] [data-window-connector]')),
      };
      const shift = (1 - ratio) * x / width * 100;
      const transform = `translateX(${shift}%) scaleX(${ratio})`;
      const inverse = `translateX(${-shift / ratio}%) scaleX(${1 / ratio})`;
      if (onPinchFrame) {
         // SVG-local transforms avoid invalidating inherited styles in the full drawing and its fixed-zone copies.
         const offset = (1 - ratio) * x;
         for (const track of tracks) track.setAttribute('transform', `matrix(${ratio} 0 0 1 ${offset} 0)`);
         for (const connector of connectors) connector.setAttribute('transform', `matrix(${1 / ratio} 0 0 1 ${-offset / ratio} 0)`);
         onPinchFrame(ratio, offset);
      } else {
         for (const track of tracks) if (track.style.transform !== transform) track.style.transform = transform;
         for (const connector of connectors) if (connector.style.transform !== inverse) connector.style.transform = inverse;
      }
      liveWindow?.set(pending.current);
   }

   function draw(next: Range) {
      pending.current = next;
      const host = chart.host.current;
      if (!host) return;
      const delta = (drawn[0] - next[0]) * (scale.mainEnd! - scale.mainStart!) / (drawn[1] - drawn[0]);
      if (!host.hasAttribute('data-window-drag')) {
         copyFixedEdges(host);
         host.setAttribute('data-window-drag', '');
      }
      host.style.setProperty('--window-shift', `${delta / width * 100}%`);
      if (liveWindow && previewFrame.current === null) previewFrame.current = requestAnimationFrame(() => {
         previewFrame.current = null;
         liveWindow.set(pending.current);
      });
   }
   function finish(at?: { value: number; offset: number }) {
      const next = pending.current;
      pending.current = undefined;
      const host = chart.host.current;
      if (host) clearDrawing(host, !!onPinchFrame);
      cancelPreviewFrame();
      pinchNodes.current = null;
      if (next !== undefined && !sameRange(next, window)) {
         anchor.current = at ? { ...at, window: next } : null;
         onWindow(next, at ? 'zoom' : 'pan');
      }
      liveWindow?.set(undefined);
   }
   /**
    * A zoom button (final audit I-1): commit `next` and, on a phone, scroll so `at.value` stays `at.offset` px from the
    * scroller's left edge once the new window has rendered.
    */
   function zoomTo(next: Range | null, at: { value: number; offset: number } | null) {
      if (sameRange(next, window)) return;
      anchor.current = at ? { ...at, window: next } : null;
      onWindow(next, 'zoom');
   }
   /**
    * A zoom button: `factor` times in (out under 1) around the first year of `prefer` on screen, else the middle of
    * what is on screen, which keeps its place (`zoomAnchor`, final audit I-1).
    */
   function zoomButton(factor: number, prefer: ReadonlyArray<number | null>) {
      if (!window && !zoomFromFull && factor < 1) return;
      const api = chart.api.current;
      const at = zoomAnchor(scale as AnchorScale, api?.view() ?? [ 0, width ], prefer, api?.unitPx() ?? 1);
      if (at) zoomTo(zoomWindowAt(drawn, factor, at, bounds) ?? fullWindow ?? null, at);
   }
   useLayoutEffect(() => {
      const requested = anchor.current;
      const at = pinchState.current ?? (requested && sameRange(requested.window, window) ? requested : null);
      if (at) chart.api.current?.anchor(at.value, at.offset);
      if (pinchState.current) {
         cancelPreviewFrame();
         pinchNodes.current = null;
         drawPinch();
      }
      // Do not carry a rejected/clamped commit over to an unrelated later zoom.
      anchor.current = null;
   }, [chart.api, scale, window?.[0], window?.[1]]);

   const pan = useDragPan(chart.host, { enabled: !!window, touch: !nativeTouch, onPan(dx, firstMove) {
      if (!window || canPan?.() === false) return;
      if (firstMove) {
         fraction.current = 0;
         onStart?.();
      }
      fraction.current -= dx * width / (scale.mainEnd! - scale.mainStart!);
      draw(panRange ? panRange(window, fraction.current) : panWindow(window, fraction.current, bounds));
   }, onEnd: () => finish() });
   const pinch = usePinchZoom(chart.host, {
      onStart(x) {
         const at = chart.api.current?.anchorAt(x);
         pinchState.current = at ? { ...at, factor: 1, span: drawn[1] - drawn[0], from: window, initialRange: drawn } : null;
         onStart?.();
      },
      onZoom(factor) {
         const at = pinchState.current;
         if (!at || at.span <= 0 || bounds[1] <= bounds[0]) return;
         const { span, from } = at;
         const min = !from && !zoomFromFull ? 1 : span / (bounds[1] - bounds[0]);
         // Discard overshoot at the limits so reversing direction immediately changes the preview.
         at.factor = Math.max(min, Math.min(span / minSpan, at.factor * factor));
         const next = !from && !zoomFromFull && at.factor === 1 ? null :
            (zoomRange ? zoomRange(from, at.factor, at.value) : zoomWindow(from, at.factor, at.value, bounds)) ?? fullWindow ?? null;
         pending.current = next;
         if (previewFrame.current === null) previewFrame.current = requestAnimationFrame(() => {
            previewFrame.current = null;
            drawPinch();
         });
         pinchPreview?.show(from, next);
      },
      onEnd() {
         finish(pinchState.current ?? undefined);
         pinchState.current = null;
         pinchPreview?.clear();
         onPinchEnd?.();
      },
   });
   return { dragged: () => pan.dragged() || pinch.pinched(), dragging: () => pan.dragging() || pinch.pinched(), zoomTo, zoomButton };
}
