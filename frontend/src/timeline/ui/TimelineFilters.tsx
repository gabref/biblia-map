import { SlidersHorizontal } from 'lucide-react';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '../../components/ui/Button';
import { Sheet } from '../../components/ui/Sheet';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useT } from '../../i18n';
import type { SetId } from '../contract';
import { ManifestSetSwitch } from './SetSwitch';

/** The timeline's phone and tablet frame (design §4.1): under 900px the page is "narrow". */
export const TIMELINE_NARROW = '(width < 900px)';
export function useTimelineNarrow(): boolean {
   return useMediaQuery(TIMELINE_NARROW);
}
/**
 * Scroll mode for the time charts (design 4.2): narrow, and also a touch screen up to a tablet held sideways. There
 * a chart scaled to fit would print its text under 11px and its flag's handle under 44px (final audit I-5), so it is
 * drawn at its natural width and scrolls sideways, in the wide page frame.
 */
export const TIMELINE_TOUCH_SCROLL = '(pointer: coarse) and (width < 1130px)';
export function useTimelineScroll(): boolean {
   const narrow = useTimelineNarrow(), tablet = useMediaQuery(TIMELINE_TOUCH_SCROLL);
   return narrow || tablet;
}

/**
 * Provided by `TimelineLayout`: the element its control row keeps for the "Filters" button
 * (null until it has mounted, and when the page is not narrow), the current set, and whether the
 * sheet is open. The layout outlives the view's contents, which a set switch remounts (they are
 * keyed by the set, with a loading state in between): the sheet reopens after that reload.
 */
export interface TimelineFiltersSlot { slot: HTMLElement | null; set: SetId; sheetOpen?: { current: boolean } }
export const TimelineFiltersContext = createContext<TimelineFiltersSlot | null>(null);

/**
 * A view's filter controls. From 900px they render in place, as before. When narrow they move
 * into a bottom sheet, opened by a "Filters" button that is portalled into the layout's control
 * row; the sheet shows the set switch first. Filters apply as they change ("Done" only closes).
 * The sheet mounts its content only while open, so state must live in the view, not in `children`.
 */
export function TimelineFilters({ count = 0, children }: { count?: number; children?: React.ReactNode }): React.ReactElement | null {
   const t = useT();
   const frame = useContext(TimelineFiltersContext);
   const narrow = useTimelineNarrow();
   const [ open, setOpenState ] = useState(() => !!frame?.sheetOpen?.current);
   // A set switch remounts the view, so the button that opened the sheet may be gone by the time it closes (the native
   // dialog then has nowhere to return focus). On every close, focus goes to the button that is there now.
   const trigger = useRef<HTMLButtonElement>(null);
   const wasOpen = useRef(open);
   useEffect(() => {
      if (wasOpen.current && !open) trigger.current?.focus({ preventScroll: true });
      wasOpen.current = open;
   }, [ open ]);
   function setOpen(value: boolean) {
      if (frame?.sheetOpen) frame.sheetOpen.current = value;
      setOpenState(value);
   }
   if (!narrow || !frame) return <>{children}</>;
   const close = () => setOpen(false);
   return <>
      {frame.slot && createPortal(<Button ref={trigger} className="tl-filters-button" aria-haspopup="dialog"
         aria-label={count > 0 ? t('timeline.filters.openActive', { count }) : undefined}
         leading={<SlidersHorizontal size={16} aria-hidden="true" />} onClick={() => setOpen(true)}>
         {t('timeline.filters.title')}{count > 0 && <span className="tl-filters-count" aria-hidden="true">{' '}{count}</span>}
      </Button>, frame.slot)}
      <Sheet open={open} onClose={close} side="bottom" size="lg" title={t('timeline.filters.title')} className="tl-filters-sheet"
         footer={<Button variant="primary" onClick={close}>{t('timeline.filters.done')}</Button>}>
         <div className="tl-filters-body">
            <ManifestSetSwitch set={frame.set} />
            {children}
         </div>
      </Sheet>
   </>;
}
