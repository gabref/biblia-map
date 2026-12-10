import { cloneElement, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { cx } from '../../lib/cx';

export type TooltipSide = 'top' | 'bottom' | 'left' | 'right';

export interface TooltipProps {
   /** Tooltip body. Falsy content disables the tooltip. */
   content: React.ReactNode;
   /** Preferred side; flips automatically when there is no room. */
   side?: TooltipSide;
   /** Hover delay in ms. Focus always opens immediately. */
   delay?: number;
   /**
    * label — one short line naming a control.
    * card  — rich preview (e.g. the text of a referenced verse); wider, serif-friendly.
    */
   variant?: 'label' | 'card';
   /** The trigger. Must be a single focusable element (button, link, chip…). */
   children: React.ReactElement;
}

interface Position {
   top: number;
   left: number;
   side: TooltipSide;
}

const GAP = 8;
const EDGE = 8;

function place(anchor: DOMRect, bubble: DOMRect, preferred: TooltipSide): Position {
   const viewportWidth = window.innerWidth;
   const viewportHeight = window.innerHeight;
   const fits: Record<TooltipSide, boolean> = {
      top: anchor.top - bubble.height - GAP >= EDGE,
      bottom: anchor.bottom + bubble.height + GAP <= viewportHeight - EDGE,
      left: anchor.left - bubble.width - GAP >= EDGE,
      right: anchor.right + bubble.width + GAP <= viewportWidth - EDGE,
   };
   const opposite: Record<TooltipSide, TooltipSide> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };
   const side = fits[preferred] || !fits[opposite[preferred]] ? preferred : opposite[preferred];
   let top: number;
   let left: number;

   if (side === 'top' || side === 'bottom') {
      top = side === 'top' ? anchor.top - bubble.height - GAP : anchor.bottom + GAP;
      left = anchor.left + anchor.width / 2 - bubble.width / 2;
   } else {
      top = anchor.top + anchor.height / 2 - bubble.height / 2;
      left = side === 'left' ? anchor.left - bubble.width - GAP : anchor.right + GAP;
   }

   return {
      side,
      top: Math.max(EDGE, Math.min(top, viewportHeight - bubble.height - EDGE)),
      left: Math.max(EDGE, Math.min(left, viewportWidth - bubble.width - EDGE)),
   };
}

/** A card stays open this long after the pointer leaves its trigger: time to cross the gap onto the card. */
export const CARD_CLOSE_DELAY = 150;

/**
 * Hover/focus tooltip. Opens after a short delay on hover, immediately on keyboard
 * focus, closes on Escape, scroll or pointer leave. Never opens from touch — anything
 * shown here must also be reachable another way.
 *
 * A `card` can be hovered (WCAG 1.4.13): it stays open while the pointer is over the
 * trigger or the card, closes a moment after it leaves both, and Escape dismisses it.
 * A `label` lets the pointer pass through and closes as soon as it leaves the trigger.
 */
export function Tooltip({
   content,
   side = 'top',
   delay = 350,
   variant = 'label',
   children,
}: TooltipProps): React.ReactElement {
   const id = useId();
   const anchorRef = useRef<HTMLSpanElement | null>(null);
   const bubbleRef = useRef<HTMLDivElement | null>(null);
   const timerRef = useRef<number | undefined>(undefined);
   /** The pointer is over the card: a blur of the trigger (a click to select its text) keeps it open. */
   const overBubbleRef = useRef(false);
   const [ open, setOpen ] = useState(false);
   const [ position, setPosition ] = useState<Position | null>(null);
   const hoverable = variant === 'card';

   const close = useCallback((): void => {
      window.clearTimeout(timerRef.current);
      overBubbleRef.current = false;
      setOpen(false);
      setPosition(null);
   }, []);

   const openAfter = (ms: number): void => {
      window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setOpen(true), ms);
   };

   /** The pointer left the trigger or the card: a card waits a moment, in case it is on its way to the other. */
   const closeSoon = (): void => {
      if (!hoverable) {
         close();
         return;
      }

      window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(close, CARD_CLOSE_DELAY);
   };

   const inBubble = (target: EventTarget | null): boolean => target instanceof Node && !!bubbleRef.current?.contains(target);

   useEffect(() => () => window.clearTimeout(timerRef.current), []);

   useLayoutEffect(() => {
      const anchor = anchorRef.current?.firstElementChild ?? anchorRef.current;
      const bubble = bubbleRef.current;

      if (!open || !anchor || !bubble) {
         return undefined;
      }

      const update = (): void => setPosition(place(anchor.getBoundingClientRect(), bubble.getBoundingClientRect(), side));

      update();

      // Content that loads after opening (a verse preview) changes the bubble's size: place it again.
      if (typeof ResizeObserver === 'undefined') {
         return undefined;
      }

      const observer = new ResizeObserver(update);

      observer.observe(bubble);

      return () => observer.disconnect();
      // Not keyed on `content`: callers rebuild it every render, and the observer handles size changes.
   }, [ open, side ]);

   useEffect(() => {
      if (!open) {
         return undefined;
      }

      const handleKeyDown = (event: KeyboardEvent): void => {
         if (event.key === 'Escape') {
            close();
         }
      };

      // The page scrolled: the card would float away from its trigger. Scrolling inside the card is reading it.
      const handleScroll = (event: Event): void => {
         if (!(event.target instanceof Node && bubbleRef.current?.contains(event.target))) {
            close();
         }
      };

      window.addEventListener('keydown', handleKeyDown);
      window.addEventListener('scroll', handleScroll, { capture: true, passive: true });

      return () => {
         window.removeEventListener('keydown', handleKeyDown);
         window.removeEventListener('scroll', handleScroll, { capture: true });
      };
   }, [ close, open ]);

   if (!content) {
      return children;
   }

   return (
      <span
         ref={anchorRef}
         className="ui-tooltip-anchor"
         // React passes the card's events (a portal) through this span too: entering the card cancels a pending close.
         onPointerEnter={(event) => {
            if (event.pointerType === 'touch') {
               return;
            }

            if (open) {
               window.clearTimeout(timerRef.current);
            } else {
               openAfter(delay);
            }
         }}
         onPointerLeave={closeSoon}
         onPointerDown={(event) => {
            // A press in the card (to select its text) keeps it; a press on the trigger closes it.
            if (!inBubble(event.target)) {
               close();
            }
         }}
         onFocus={(event) => {
            if (event.target instanceof Element && event.target.matches(':focus-visible')) {
               openAfter(0);
            }
         }}
         onBlur={() => {
            if (!(hoverable && overBubbleRef.current)) {
               close();
            }
         }}
      >
         {cloneElement(children as React.ReactElement<{ 'aria-describedby'?: string }>, {
            'aria-describedby': open ? id : undefined,
         })}
         {open
            ? createPortal(
                 <div
                    ref={bubbleRef}
                    id={id}
                    role="tooltip"
                    className={cx('ui-tooltip', `ui-tooltip--${variant}`, position && 'is-placed')}
                    data-side={position?.side ?? side}
                    style={position ? { top: position.top, left: position.left } : { top: 0, left: 0 }}
                    onPointerEnter={hoverable ? () => {
                       overBubbleRef.current = true;
                       window.clearTimeout(timerRef.current);
                    } : undefined}
                    onPointerLeave={hoverable ? () => {
                       overBubbleRef.current = false;
                    } : undefined}
                 >
                    {content}
                 </div>,
                 document.body,
              )
            : null}
      </span>
   );
}
