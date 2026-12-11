import { X } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { useT } from '../../i18n';

export type CardAnchor = { element: Element; rect(): DOMRect };

export function markAnchor(element: Element, point?: readonly [number, number]): CardAnchor {
   return { element, rect() {
      const matrix = point && (element as SVGGraphicsElement).getScreenCTM?.();
      if (!matrix || !point) return element.getBoundingClientRect();
      const [x, y] = point;
      return new DOMRect(matrix.a * x + matrix.c * y + matrix.e, matrix.b * x + matrix.d * y + matrix.f, 0, 0);
   } };
}

export function isTouchClick(e: ReactMouseEvent) {
   const event = e.nativeEvent as PointerEvent & { sourceCapabilities?: { firesTouchEvents: boolean } };
   return event.pointerType === 'touch' || (!event.pointerType && event.sourceCapabilities?.firesTouchEvents === true);
}

/** Give SVG marks the same click path for Enter, without inventing pointer coordinates. */
export function markButton(name: string, onClick: (e: ReactMouseEvent<SVGElement>) => void, tabIndex = 0) {
   return { role: 'button', tabIndex, 'aria-label': name, onClick,
      onKeyDown(e: React.KeyboardEvent<SVGElement>) {
         if (e.key !== 'Enter' || e.repeat) return;
         e.preventDefault();
         e.currentTarget.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      } };
}

export function useChartCard<T>() {
   const [card, setCard] = useState<{ item: T; anchor: CardAnchor } | null>(null);
   const dialog = useRef<HTMLDivElement>(null);
   const close = useCallback(() => setCard(null), []);
   const open = useCallback((item: T, anchor: CardAnchor) => setCard({ item, anchor }), []);
   const dismiss = useCallback(() => {
      if (dialog.current?.contains(document.activeElement) && card?.anchor.element.matches('[tabindex], button')) {
         (card.anchor.element as HTMLElement | SVGElement).focus({ preventScroll: true });
      }
      close();
   }, [card, close]);
   useEffect(() => {
      if (!card) return;
      function outside(e: Event) {
         if (e.target instanceof Node && !dialog.current?.contains(e.target)) close();
      }
      function escape(e: KeyboardEvent) {
         if (e.key !== 'Escape' || e.defaultPrevented) return;
         // An Escape used by the card must not also release the chart's pinned year.
         e.preventDefault();
         dismiss();
      }
      function pan(e: Event) {
         if (e.target instanceof Element && e.target.matches('.tl-chart-scroll') && e.target.contains(card!.anchor.element)) close();
      }
      // Capture also sees clicks on marks that stop propagation while selecting.
      document.addEventListener('click', outside, true);
      document.addEventListener('keydown', escape, true);
      document.addEventListener('scroll', pan, true);
      window.addEventListener('popstate', close);
      return () => {
         document.removeEventListener('click', outside, true);
         document.removeEventListener('keydown', escape, true);
         document.removeEventListener('scroll', pan, true);
         window.removeEventListener('popstate', close);
      };
   }, [card, close, dismiss]);
   return { card, dialog, open, close, dismiss };
}

export function ChartCard({ anchor, name, dialog, onClose, details, lines, children }: {
   anchor: CardAnchor; name: string; dialog: React.RefObject<HTMLDivElement | null>; onClose(): void;
   details?: string; lines?: readonly string[]; children?: React.ReactNode;
}): React.ReactElement {
   const t = useT();
   const measure = useCallback(() => {
      const tip = dialog.current;
      if (!tip) return;
      const mark = anchor.rect(), width = tip.offsetWidth, height = tip.offsetHeight;
      const viewport = document.documentElement.clientWidth;
      const floor = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--topbar-h')) || 0;
      const left = mark.right + 8 + width <= viewport - 8 ? mark.right + 8 : mark.left - 8 - width;
      tip.style.left = Math.max(8, Math.min(left, viewport - width - 8)) + 'px';
      tip.style.top = Math.max(floor + 8, Math.min(mark.top, window.innerHeight - height - 8)) + 'px';
   }, [anchor, dialog]);
   useLayoutEffect(measure);
   // Page scrolling moves the mark but is not a chart pan. Resize also catches names loaded into an open card.
   useEffect(() => {
      const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
      if (dialog.current) observer?.observe(dialog.current);
      window.addEventListener('scroll', measure, true);
      window.addEventListener('resize', measure);
      return () => {
         observer?.disconnect();
         window.removeEventListener('scroll', measure, true);
         window.removeEventListener('resize', measure);
      };
   }, [dialog, measure]);
   return <div ref={dialog} role="dialog" aria-label={name} className="tl-pop" onClick={e => e.stopPropagation()}>
      <button type="button" className="tl-pop-close" aria-label={t('timeline.card.close')} onClick={onClose}><span><X size={16} aria-hidden="true" /></span></button>
      {lines && <><strong>{name}</strong>{lines.map((line, i) => <div key={i}>{line}</div>)}</>}
      {children}
      {details && <a className="tl-pop-details" href={'#' + details} onClick={e => {
         const panel = document.getElementById(details);
         const heading = panel?.querySelector<HTMLElement>('h2');
         if (!heading || !panel) return;
         e.preventDefault();
         heading.tabIndex = -1;
         heading.focus({ preventScroll: true });
         panel.scrollIntoView?.({ block: 'start' });
         onClose();
      }}>{t('timeline.card.details')}</a>}
   </div>;
}
