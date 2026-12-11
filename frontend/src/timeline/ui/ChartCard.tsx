import { X } from 'lucide-react';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { useT } from '../../i18n';
import { useCommittedRef } from './useCommittedRef';

export type CardAnchor = { element: Element; rect(): DOMRect; trigger: Element };

export function markAnchor(element: Element, trigger = element): CardAnchor {
   return { element, trigger, rect: () => element.getBoundingClientRect() };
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

export function ChartDetailsLink({ panelId, above, onJump }: { panelId: string; above?: boolean; onJump?(): void }) {
   const t = useT();
   return <a className="tl-pop-details" href={'#' + panelId} onClick={e => {
      const panel = document.getElementById(panelId);
      const heading = panel?.querySelector<HTMLElement>('h2');
      if (!heading || !panel) return;
      e.preventDefault();
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
      panel.scrollIntoView?.({ block: 'start' });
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
      const x = Math.max(gap, Math.min(mark.left, maxX)), y = Math.max(minY, Math.min(mark.top, maxY));
      const candidates = [
         [Math.max(gap, mark.right + gap), y],
         [Math.min(maxX, mark.left - gap - width), y],
         [x, Math.max(minY, mark.bottom + gap)],
         [x, Math.min(maxY, mark.top - gap - height)],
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
