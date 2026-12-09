import { useRef, type CSSProperties } from 'react';
import { Pin } from 'lucide-react';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useLocale, useT } from '../../i18n';
import { formatYear } from '../format/dates';
import { textWidth } from '../scale/packing';
import { yearMarkColors } from './yearLine';

/** The caption beside the year flag. A coarse pointer has nothing to follow and taps rather than clicks (1.6). */
export function useYearFlagCaption(pinned: boolean): string {
   const t = useT();
   const coarse = useMediaQuery('(pointer: coarse)');
   return t(coarse ? (pinned ? 'timeline.yearLine.pinnedTouch' : 'timeline.yearLine.followTouch')
      : pinned ? 'timeline.yearLine.pinned' : 'timeline.yearLine.follow');
}

/** Class of the flag's drag handle: a host that pans on drag leaves pointers that start on it alone. */
export const YEAR_FLAG_HIT_CLASS = 'tl-year-flag-hit';
/** Side of the flag's touch target (mobile design: 44 px). */
export const YEAR_FLAG_HIT = 44;

/**
 * The year line with its flag. With `onDrag` the flag gets a 44 px handle (`touch-action: none`) and a drag reports
 * the pointer's clientX, so a phone can move the year without hovering (X-3).
 */
export function YearFlag({ x, year, pinned, viewWidth, height, onDrag }: {
   x: number; year: number; pinned: boolean; viewWidth: number; height: number; onDrag?(clientX: number): void;
}): React.ReactElement {
   const label = formatYear(year, useLocale());
   const caption = useYearFlagCaption(pinned);
   const dragging = useRef(false);
   const width = textWidth(label, 12) + (pinned ? 27 : 14);
   const left = Math.max(0, Math.min(viewWidth - width, x - width / 2));
   const right = left + width + 5;
   const fits = right + textWidth(caption) < viewWidth;
   const { mark, on } = yearMarkColors(pinned);
   const hitWidth = Math.max(YEAR_FLAG_HIT, width);
   return <g className="tl-year-flag" pointerEvents="none">
      <line x1={x} x2={x} y1={0} y2={height} stroke={mark} strokeWidth={pinned ? 1.8 : 1.2} strokeDasharray={pinned ? undefined : '4 3'} />
      <rect x={left} y={0} width={width} height={18} rx={4} fill={mark} />
      {pinned && <Pin x={left + 4} y={3} size={12} color={on} />}
      <text x={left + (pinned ? 19 : 6)} y={13} fontSize={12} fontWeight={700} fill={on}>{label}</text>
      <text x={fits ? right : left - 5} y={13} textAnchor={fits ? 'start' : 'end'} className="tl-chart-label">{caption}</text>
      {onDrag && <rect className={YEAR_FLAG_HIT_CLASS} x={left + width / 2 - hitWidth / 2} y={0}
         width={hitWidth} height={YEAR_FLAG_HIT} fill="transparent" pointerEvents="all" style={{ touchAction: 'none', cursor: 'ew-resize' }}
         onPointerDown={e => {
            if (e.button !== 0) return;
            e.stopPropagation();
            e.currentTarget.setPointerCapture?.(e.pointerId);
            dragging.current = true;
         }}
         onPointerMove={e => { if (dragging.current) onDrag(e.clientX); }}
         onPointerUp={() => { dragging.current = false; }}
         onPointerCancel={() => { dragging.current = false; }}
         onLostPointerCapture={() => { dragging.current = false; }}
         // The click that ends a drag (or a tap on the flag) is not a click on the chart.
         onClick={e => e.stopPropagation()} />}
   </g>;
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
