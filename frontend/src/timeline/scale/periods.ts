import { translate, type Locale } from '../../i18n';
import type { TimelineEvent } from '../contract';
import { formatRange, whenBounds } from '../format/dates';
import { txt } from '../format/text';
import { MAIN_BOUNDS } from './timeScale';
import { clampWindow, WINDOW_BOUNDS } from './windows';

export interface PeriodSegment { lo: number; hi: number; label: string; title: string; gap: boolean }
export function buildPeriodSegments(eras: TimelineEvent[], locale: Locale, bounds: readonly [ number, number ] = MAIN_BOUNDS): PeriodSegment[] {
   const segments: PeriodSegment[] = [];
   const sorted = eras.map(era => ({ era, ...whenBounds(era.when) })).sort((a, b) => (a.lo ?? 0) - (b.lo ?? 0));
   for (const { era, lo, hi } of sorted) {
      if (lo === null || hi === null || hi <= bounds[0] || lo >= bounds[1]) continue;
      const prev = segments.at(-1);
      const start = Math.max(bounds[0], lo);
      if (prev && start - prev.hi > 60) {
         segments.push({ lo: prev.hi, hi: start, gap: true, label: formatRange(prev.hi, start, locale), title: translate(locale, 'timeline.period.between') });
      }
      segments.push({ lo: prev ? start : bounds[0], hi: Math.min(hi, bounds[1]), gap: false,
         label: txt(era.short ?? era.title, locale), title: txt(era.title, locale) });
   }
   if (segments.length) segments[segments.length - 1].hi = bounds[1];
   return segments;
}
export function layoutSegments(segments: readonly PeriodSegment[], boxWidth: number, minPx = 86) {
   const fits = segments.length * minPx <= boxWidth;
   const weights = segments.map(s => Math.max(3 + Math.max(0, s.hi - s.lo) ** 0.3, 7.4, s.label.length * 0.75));
   const min = Math.min(...weights), max = Math.max(...weights);
   const sum = weights.reduce((s, w) => s + w, 0);
   const widths = weights.map(w => minPx + (fits ? (boxWidth - segments.length * minPx) * w / sum : 34 * (w - min) / (max - min || 1)));
   const track = widths.reduce((s, w) => s + w, 0);
   let used = 0;
   const spans = widths.map(w => {
      const a = used / track;
      used += w;
      return { a, b: used / track };
   });
   return { track, spans, fits };
}
export function segmentWindow({ lo, hi, gap }: PeriodSegment, bounds: readonly [ number, number ] = WINDOW_BOUNDS): [ number, number ] | null {
   const pad = Math.max(gap ? 4 : 12, (hi - lo) * 0.06);
   return clampWindow(Math.max(bounds[0], lo - pad), Math.min(bounds[1], hi + pad), bounds);
}
