import { X } from 'lucide-react';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { useT } from '../../i18n';
import { useCommittedRef } from './useCommittedRef';

export type CardAnchor = { element: Element; rect(): DOMRect; trigger: Element; clickFraction?: number };

export function markAnchor(element: Element, trigger = element, clientX?: number): CardAnchor {
   const anchor: CardAnchor = { element, trigger, rect: () => element.getBoundingClientRect() };
   if (clientX === undefined) return anchor;
   const box = anchor.rect();
   // Keep the click's position along the mark even when the viewport moves or resizes.
   if (box.width) anchor.clickFraction = Math.max(0, Math.min(1, (clientX - box.left) / box.width));
   return anchor;
}

/** A batched SVG path draws many marks. Project only this mark's local bounds. */
export function batchedMarkAnchor(element: SVGGElement, position: () => readonly [number, number] | undefined, radius: number): CardAnchor {
   return { ...markAnchor(element), rect() {
      const point = position(), matrix = element.getScreenCTM?.();
      if (!point || !matrix) return new DOMRect();
      const [x, y] = point;
      const cx = matrix.a * x + matrix.c * y + matrix.e, cy = matrix.b * x + matrix.d * y + matrix.f;
      const rx = radius * (Math.abs(matrix.a) + Math.abs(matrix.c));
      const ry = radius * (Math.abs(matrix.b) + Math.abs(matrix.d));
      return new DOMRect(cx - rx, cy - ry, 2 * rx, 2 * ry);
   } };
}

/** A click can be a plain MouseEvent even after a touch press. Track the press on the drawing. */
export function useChartPointer() {
   const pressed = useRef<EventTarget | null>(null);
   const lastClick = useRef<{ event: Event; touch: boolean } | null>(null);
   return {
      onPointerDownCapture(e: React.PointerEvent) { pressed.current = e.pointerType === 'touch' ? e.target : null; },
      onPointerCancelCapture() { pressed.current = null; },
      onKeyDownCapture() { pressed.current = null; },
      isTouchClick(e: React.MouseEvent) {
         if (lastClick.current?.event === e.nativeEvent) return lastClick.current.touch;
         const target = pressed.current;
         pressed.current = null;
         const touch = target instanceof Node && e.target instanceof Node && (target.contains(e.target) || e.target.contains(target));
         lastClick.current = { event: e.nativeEvent, touch };
         return touch;
      },
   };
}

export function useChartCard<T>(view: unknown, isCurrent: (item: T) => boolean) {
   const [pending, setCard] = useState<{ item: T; anchor: CardAnchor; view: unknown } | null>(null);
   const dialog = useRef<HTMLDivElement>(null);
   const currentView = useCommittedRef(view);
   const close = useCallback(() => setCard(null), []);
   const open = useCallback((item: T, anchor: CardAnchor) => setCard({ item, anchor, view: currentView.current }), [currentView]);
   const card = pending && pending.view === view && isCurrent(pending.item) ? pending : null;
   // Discard stale cards so they cannot return if the old selection or view returns.
   useLayoutEffect(() => {
      if (pending && !card) setCard(value => value === pending ? null : value);
   }, [pending, card]);
   return { card, dialog, open, close };
}

let cancelDetailsScroll: (() => void) | undefined;
const USER_SCROLL = [ 'wheel', 'touchstart', 'keydown', 'pointerdown' ] as const;

function settleDetailsScroll(panel: HTMLElement) {
   cancelDetailsScroll?.();
   let timer: ReturnType<typeof setTimeout>;
   const nativeEnd = 'onscrollend' in document;
   function cleanup() {
      clearTimeout(timer);
      document.removeEventListener('scrollend', settle);
      document.removeEventListener('scroll', waitForStill);
      for (const type of USER_SCROLL) window.removeEventListener(type, cleanup, true);
      cancelDetailsScroll = undefined;
   }
   function settle() {
      cleanup();
      const scroller = document.scrollingElement;
      if (!panel.isConnected || !scroller) return;
      const margin = parseFloat(getComputedStyle(panel).scrollMarginTop) || 0;
      const padding = parseFloat(getComputedStyle(scroller).scrollPaddingTop) || 0;
      const top = window.scrollY;
      const target = Math.max(0, Math.min(scroller.scrollHeight - scroller.clientHeight,
         top + panel.getBoundingClientRect().top - margin - padding));
      if (Math.abs(target - top) > 1) panel.scrollIntoView?.({ block: 'start' });
   }
   function waitForStill() {
      clearTimeout(timer);
      timer = setTimeout(settle, 120);
   }
   // A card closes immediately after the jump, so the one-shot check outlives the link.
   cancelDetailsScroll = cleanup;
   // The reader taking over the scroll ends the check: their scroll must never snap back to the panel.
   for (const type of USER_SCROLL) window.addEventListener(type, cleanup, { capture: true, passive: true });
   if (nativeEnd) {
      document.addEventListener('scrollend', settle);
      // No scrollend fires if the page didn't move.
      timer = setTimeout(cleanup, 1000);
   } else {
      document.addEventListener('scroll', waitForStill);
      waitForStill();
   }
   panel.scrollIntoView?.({ block: 'start' });
}

export function ChartDetailsLink({ panelId, above, onJump }: { panelId: string; above?: boolean; onJump?(): void }) {
   const t = useT();
   return <a className="tl-pop-details" href={'#' + panelId} onClick={e => {
      const panel = document.getElementById(panelId);
      const heading = panel?.querySelector<HTMLElement>('h2');
      if (!heading || !panel) return;
      e.preventDefault();
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
      settleDetailsScroll(panel);
      onJump?.();
   }}>{t(above ? 'timeline.card.detailsAbove' : 'timeline.card.details')}</a>;
}

export function ChartCard({ anchor, name, dialog, onClose, details, detailsAbove, children }: {
   anchor: CardAnchor; name: string; dialog: React.RefObject<HTMLDivElement | null>; onClose(): void;
   details?: string; detailsAbove?: boolean; children?: React.ReactNode;
}): React.ReactElement {
   const t = useT();
   const dismiss = useCallback(() => {
      const trigger = anchor.trigger;
      const focusable = trigger.matches('button:not(:disabled), a[href], [tabindex]');
      const chart = anchor.element.closest('svg[role="img"]') ?? trigger.closest('.tl-chart-scroll');
      const target = (focusable && trigger.isConnected ? trigger : chart) as HTMLElement | SVGElement | null;
      if (target?.isConnected) {
         if (!target.hasAttribute('tabindex') && target === chart) target.setAttribute('tabindex', '-1');
         target.focus({ preventScroll: true });
      }
      onClose();
   }, [anchor, onClose]);
   const measure = useCallback(() => {
      const tip = dialog.current;
      if (!tip) return;
      if (!anchor.element.isConnected) { onClose(); return; }
      // A detached/offscreen drawing must not pull the card to a viewport edge.
      const mark = anchor.rect(), width = tip.offsetWidth, height = tip.offsetHeight;
      const viewport = document.documentElement.clientWidth, bottom = window.innerHeight;
      const floor = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--topbar-h')) || 0;
      if (!viewport) return; // No layout (e.g. jsdom).
      const clips = [anchor.element.closest('svg[role="img"]'), anchor.element.closest('.tl-chart-scroll[data-scroll]')];
      const visible = clips.reduce((box, clip) => {
         if (!clip) return box;
         const rect = clip.getBoundingClientRect();
         return { left: Math.max(box.left, rect.left), right: Math.min(box.right, rect.right),
            top: Math.max(box.top, rect.top), bottom: Math.min(box.bottom, rect.bottom) };
      }, { left: 0, right: viewport, top: floor, bottom });
      if (mark.right <= visible.left || mark.left >= visible.right || mark.bottom <= visible.top || mark.top >= visible.bottom) {
         onClose();
         return;
      }
      const gap = 8, minY = floor + gap, maxY = bottom - height - gap, maxX = viewport - width - gap;
      const clickX = mark.width > 200 && anchor.clickFraction !== undefined
         ? Math.max(visible.left, Math.min(mark.left + mark.width * anchor.clickFraction, visible.right)) : null;
      const x = Math.max(gap, Math.min(clickX === null ? mark.left : clickX - width / 2, maxX));
      const y = Math.max(minY, Math.min(mark.top, maxY));
      const sides = [[Math.max(gap, mark.right + gap), y], [Math.min(maxX, mark.left - gap - width), y]];
      const candidates = [
         ...(clickX === null ? sides : []),
         [x, Math.max(minY, mark.bottom + gap)],
         [x, Math.min(maxY, mark.top - gap - height)],
         ...(clickX === null ? [] : sides),
      ];
      const position = candidates.find(([left, top]) => left >= gap && left <= maxX && top >= minY && top <= maxY);
      if (!position) { onClose(); return; }
      tip.style.left = position[0] + 'px';
      tip.style.top = position[1] + 'px';
   }, [anchor, dialog, onClose]);

   useLayoutEffect(measure);
   useLayoutEffect(() => {
      function outside(e: MouseEvent) {
         if (e.target instanceof Node && !dialog.current?.contains(e.target)) onClose();
      }
      function escape(e: KeyboardEvent) {
         if (e.key !== 'Escape' || e.defaultPrevented) return;
         e.preventDefault();
         dismiss();
      }
      function scroll(e: Event) {
         if (e.target instanceof Element && e.target.matches('.tl-chart-scroll') && e.target.contains(anchor.element)) onClose();
         else measure();
      }
      const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
      observer?.observe(anchor.element);
      if (dialog.current) observer?.observe(dialog.current);
      // A virtualised lane can unmount without a resize or scroll event on the same frame.
      const removal = new MutationObserver(() => { if (!anchor.element.isConnected) onClose(); });
      removal.observe(document.body, { childList: true, subtree: true });
      document.addEventListener('click', outside, true);
      document.addEventListener('keydown', escape);
      window.addEventListener('scroll', scroll, true);
      window.addEventListener('resize', measure);
      window.addEventListener('popstate', onClose);
      return () => {
         removal.disconnect();
         observer?.disconnect();
         document.removeEventListener('click', outside, true);
         document.removeEventListener('keydown', escape);
         window.removeEventListener('scroll', scroll, true);
         window.removeEventListener('resize', measure);
         window.removeEventListener('popstate', onClose);
      };
   }, [anchor, dialog, dismiss, measure, onClose]);
   return <div ref={dialog} role="dialog" aria-label={name} className="tl-pop" onClick={e => e.stopPropagation()}>
      <button type="button" className="tl-pop-close" aria-label={t('timeline.card.close')} onClick={dismiss}><span><X size={16} aria-hidden="true" /></span></button>
      {children}
      {details && <ChartDetailsLink panelId={details} above={detailsAbove} onJump={onClose} />}
   </div>;
}
