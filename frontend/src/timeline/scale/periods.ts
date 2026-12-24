import { translate, type Locale } from '../../i18n';
import type { Axis, TimelineEvent } from '../contract';
import { knownBounds } from '../format/bounds';
import { formatRange } from '../format/dates';
import { txt } from '../format/text';
import { MAIN_BOUNDS } from './timeScale';
import { clampWindow, WINDOW_BOUNDS } from './windows';

export interface PeriodSegment { lo: number; hi: number; label: string; title: string; gap: boolean }
export function buildPeriodSegments(eras: TimelineEvent[], locale: Locale, bounds: readonly [ number, number ] = MAIN_BOUNDS): PeriodSegment[] {
   const segments: PeriodSegment[] = [];
   const sorted = eras.flatMap(era => { const years = knownBounds(era.when); return years ? [ { era, ...years } ] : []; }).sort((a, b) => a.lo - b.lo);
   for (const { era, lo, hi } of sorted) {
      if (hi <= bounds[0] || lo >= bounds[1]) continue;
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
/** Where the strip cuts the centuries after the Bible's time: the last ones are short enough to show the minor events too. */
const LATER_PERIODS = [ 500, 1000, 1300, 1500, 1700 ];
/**
 * The centuries after the Bible's time, for the charts that can give them their full length (Regions, Main): always on the
 * strip, so it keeps its layout when the window leaves "All" (R2-14).
 */
export function laterSegments(axis: Axis, locale: Locale): PeriodSegment[] {
   return axis.zones.flatMap(({ id, from, to }) => {
      if ((id !== 'gap' && id !== 'modern') || from === null || to === null) return [];
      const cuts = [ from, ...id === 'gap' ? LATER_PERIODS.filter(year => year > from && year < to) : [], to ];
      return cuts.slice(1).map((hi, i) => {
         // The era is under the name, with the year it begins in.
         const lo = cuts[i], name = id === 'modern' && translate(locale, 'timeline.zone.modern');
         return { lo, hi, label: name || `${lo}–${hi}`, title: name || formatRange(lo, hi, locale), gap: id === 'gap' };
      });
   });
}
/** What a segment takes at least, and what it can do with when that keeps the Bible's time whole on a small laptop. */
const SEGMENT_PX = 86, TIGHT_PX = 78;
/** The strip shows every segment when they fit, else the Bible's time when that fits: the later centuries go on past its edge. */
export function layoutSegments(segments: readonly PeriodSegment[], boxWidth: number) {
   const early = segments.filter(s => s.lo < MAIN_BOUNDS[1]).length;
   const fitting = segments.length * SEGMENT_PX <= boxWidth ? segments.length : early * TIGHT_PX <= boxWidth ? early : 0;
   const least = fitting ? Math.min(SEGMENT_PX, boxWidth / fitting) : SEGMENT_PX;
   const weights = segments.map(s => Math.max(3 + Math.max(0, s.hi - s.lo) ** 0.3, 7.4, s.label.length * 0.75));
   const rest = weights.slice(fitting), min = Math.min(...rest), max = Math.max(...rest);
   const sum = weights.slice(0, fitting).reduce((s, w) => s + w, 0);
   const widths = weights.map((w, i) => i < fitting ? least + (boxWidth - fitting * least) * w / sum : SEGMENT_PX + 34 * (w - min) / (max - min || 1));
   const track = widths.reduce((s, w) => s + w, 0);
   let used = 0;
   const spans = widths.map(w => {
      const a = used / track;
      used += w;
      return { a, b: used / track };
   });
   return { track, spans };
}
/** What a segment shows: its years and a little on both sides, never past the end of the Bible's time, where the charts change. */
export function segmentWindow({ lo, hi, gap }: PeriodSegment, bounds: readonly [ number, number ] = WINDOW_BOUNDS): [ number, number ] | null {
   const pad = Math.max(gap ? 4 : 12, (hi - lo) * 0.06), later = lo >= MAIN_BOUNDS[1];
   return clampWindow(Math.max(later ? MAIN_BOUNDS[1] : bounds[0], lo - pad), Math.min(later ? bounds[1] : WINDOW_BOUNDS[1], hi + pad), bounds);
}
