import { useEffect, useRef, type CSSProperties } from 'react';
import { Pin } from 'lucide-react';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useLocale, useT } from '../../i18n';
import { formatYear } from '../format/dates';
import { textWidth } from '../scale/packing';
import { useCommittedRef } from './useCommittedRef';
import { yearMarkColors } from './yearLine';

/** The caption beside the year flag. A coarse pointer has nothing to follow and taps rather than clicks (1.6). */
export function useYearFlagCaption(pinned: boolean): string {
   const t = useT();
   const coarse = useMediaQuery('(pointer: coarse)');
   return t(coarse ? (pinned ? 'timeline.yearLine.pinnedTouch' : 'timeline.yearLine.followTouch')
      : pinned ? 'timeline.yearLine.pinned' : 'timeline.yearLine.follow');
}

/** Class of the flag's drag handle. Its pointerdown does not reach the host, so the chart does not pan from it. */
export const YEAR_FLAG_HIT_CLASS = 'tl-year-flag-hit';
/** Side of the flag's touch target (mobile design: 44 px). */
export const YEAR_FLAG_HIT = 44;
/** A press on the flag that moves less than this is a tap (it reaches the chart as a click), not a drag. */
export const YEAR_FLAG_SLOP = 4;
const FLAG_FONT = 12;
const flagInset = (pinned: boolean) => pinned ? 19 : 6;
/** Shared by the flag and the reserved extent in Main. */
export function yearFlagGeometry(x: number, label: string, caption: string, pinned: boolean, viewWidth: number) {
   const width = textWidth(label, FLAG_FONT, 700) + flagInset(pinned) + 6;
   const left = Math.max(0, Math.min(viewWidth - width, x - width / 2));
   const right = left + width + 5;
   const captionWidth = textWidth(caption);
   const fits = right + captionWidth < viewWidth;
   return { width, left, captionX: fits ? right : left - 5, fits,
      extent: (fits ? [left, right + captionWidth] : [left - 5 - captionWidth, left + width]) as [number, number] };
}

/**
 * The year line with its flag. With `onDrag` the flag gets a 44 px handle and a drag reports the pointer's clientX, so a
 * phone can move the year without hovering (X-3). Pass `onDrag` for touch or narrow layouts, or when the year is pinned:
 * the handle covers 44 px under the top of the line, which on desktop in follow mode would sit under the cursor.
 */
export function YearFlag({ x, year, pinned, viewWidth, height, top, onDrag }: {
   x: number; year: number; pinned: boolean; viewWidth: number; height: number; top?: number; onDrag?(clientX: number): void;
}): React.ReactElement {
   const label = formatYear(year, useLocale());
   const caption = useYearFlagCaption(pinned);
   const {width, left, captionX, fits} = yearFlagGeometry(x, label, caption, pinned, viewWidth);
   const { mark, on } = yearMarkColors(pinned);
   const hitWidth = Math.max(YEAR_FLAG_HIT, width);
   return <g className="tl-year-flag" pointerEvents="none" transform={top === undefined ? undefined : `translate(0 ${top})`}>
      <line x1={x} x2={x} y1={0} y2={height} stroke={mark} strokeWidth={pinned ? 1.8 : 1.2} strokeDasharray={pinned ? undefined : '4 3'} />
      <rect x={left} y={0} width={width} height={18} rx={4} fill={mark} />
      {pinned && <Pin x={left + 4} y={3} size={12} color={on} />}
      <text x={left + flagInset(pinned)} y={13} style={{ fontSize: FLAG_FONT }} fontWeight={700} fill={on}>{label}</text>
      <text x={captionX} y={13} textAnchor={fits ? 'start' : 'end'} className="tl-chart-label">{caption}</text>
      {onDrag && <FlagHandle x={left + width / 2 - hitWidth / 2} width={hitWidth} onDrag={onDrag} />}
   </g>;
}

/**
 * The drag handle. Native listeners, because React's are attached at the root: the pointerdown must stop before the
 * host's own pan listener, and Chromium ignores `touch-action` on SVG children inside a scroller, so only a non-passive
 * `touchmove` that calls preventDefault keeps a finger drag from scrolling the chart (C-1).
 */
function FlagHandle({ x, width, onDrag }: { x: number; width: number; onDrag(clientX: number): void }): React.ReactElement {
   const ref = useRef<SVGRectElement>(null);
   const drag = useCommittedRef(onDrag);
   useEffect(() => {
      const el = ref.current!;
      let active: { id: number; x: number; moved: boolean } | null = null;
      let swallowClick = false;
      function down(e: PointerEvent) {
         if (e.button !== 0 || active) return;
         e.stopPropagation();
         active = { id: e.pointerId, x: e.clientX, moved: false };
         swallowClick = false;
         try { el.setPointerCapture(e.pointerId); } catch { /* not supported or pointer gone */ }
      }
      function move(e: PointerEvent) {
         if (!active || e.pointerId !== active.id) return;
         if (!active.moved && Math.abs(e.clientX - active.x) < YEAR_FLAG_SLOP) return;
         active.moved = true;
         drag.current(e.clientX);
      }
      function end(e: PointerEvent) {
         if (!active || e.pointerId !== active.id) return;
         swallowClick = active.moved;
         active = null;
      }
      function touchMove(e: TouchEvent) { if (active && e.cancelable) e.preventDefault(); }
      // The click that ends a drag is not a click on the chart; a tap on the flag is.
      function click(e: MouseEvent) {
         if (swallowClick) e.stopPropagation();
         swallowClick = false;
      }
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', end);
      el.addEventListener('lostpointercapture', end);
      el.addEventListener('touchmove', touchMove, { passive: false });
      el.addEventListener('click', click);
      return () => {
         el.removeEventListener('pointerdown', down);
         el.removeEventListener('pointermove', move);
         el.removeEventListener('pointerup', end);
         el.removeEventListener('pointercancel', end);
         el.removeEventListener('lostpointercapture', end);
         el.removeEventListener('touchmove', touchMove);
         el.removeEventListener('click', click);
      };
   }, [ drag ]);
   return <rect ref={ref} className={YEAR_FLAG_HIT_CLASS} x={x} y={0} width={width} height={YEAR_FLAG_HIT} fill="transparent"
      pointerEvents="all" style={{ touchAction: 'none', cursor: 'ew-resize' }} />;
}

/**
 * The current year as a sticky chip for `.tl-lane-labels` (X-3): it stays at the left edge while a phone scrolls the
 * drawing sideways. "Year · 607 B.C.E."; a `--select` border when the year is pinned. Nothing when there is no year.
 */
export function YearReadout({ year, pinned = false, style }: {
   year: number | null; pinned?: boolean; style?: CSSProperties;
}): React.ReactElement | null {
   const t = useT(), locale = useLocale();
   if (year === null) return null;
   return <span className="tl-lane-label tl-year-readout" data-pinned={pinned ? '' : undefined} aria-hidden="true" style={style}>
      {t('timeline.yearLine.readout', { year: formatYear(year, locale) })}
   </span>;
}
