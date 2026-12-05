import { Pin } from 'lucide-react';
import { useLocale, useT } from '../../i18n';
import { formatYear } from '../format/dates';
import { textWidth } from '../scale/packing';

export function YearFlag({ x, year, pinned, viewWidth, height }: {
   x: number; year: number; pinned: boolean; viewWidth: number; height: number;
}): React.ReactElement {
   const t = useT();
   const label = formatYear(year, useLocale());
   const caption = t(pinned ? 'timeline.yearLine.pinned' : 'timeline.yearLine.follow');
   const width = textWidth(label, 12) + (pinned ? 27 : 14);
   const left = Math.max(0, Math.min(viewWidth - width, x - width / 2));
   const right = left + width + 5;
   const fits = right + textWidth(caption) < viewWidth;
   return <g className="tl-year-flag" pointerEvents="none">
      <line x1={x} x2={x} y1={0} y2={height} stroke="var(--accent)" strokeWidth={pinned ? 1.8 : 1.2} strokeDasharray={pinned ? undefined : '4 3'} />
      <rect x={left} y={0} width={width} height={18} rx={4} fill="var(--accent)" />
      {pinned && <Pin x={left + 4} y={3} size={12} color="var(--on-accent)" />}
      <text x={left + (pinned ? 19 : 6)} y={13} fontSize={12} fontWeight={700} fill="var(--on-accent)">{label}</text>
      <text x={fits ? right : left - 5} y={13} textAnchor={fits ? 'start' : 'end'} className="tl-chart-label">{caption}</text>
   </g>;
}
