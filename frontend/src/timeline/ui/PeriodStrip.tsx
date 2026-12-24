import { useLayoutEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type PointerEvent } from 'react';
import { flushSync } from 'react-dom';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useLocale, useT } from '../../i18n';
import { prefersReducedMotion } from '../../lib/motion';
import { formatRange, formatYear } from '../format/dates';
import { layoutSegments, segmentWindow, type PeriodSegment } from '../scale/periods';
import { MAIN_BOUNDS } from '../scale/timeScale';
import { clampWindow, MIN_WINDOW, panWindow, WINDOW_BOUNDS, windowLabel } from '../scale/windows';
import type { LiveWindow } from './liveWindow';
import './periodStrip.css';

type WindowRange = [ number, number ];
type Part = 'start' | 'end' | 'window';
export interface PeriodStripProps {
   segments: readonly PeriodSegment[]; window: WindowRange | null;
   liveWindow?: LiveWindow;
   onWindow(window: WindowRange | null): void; yearMark?: number | null; label?: string;
   /** The part of the window the chart shows (ChartScroll's visible range); drawn as a band when narrower than the window. */
   visible?: WindowRange | null;
   /** The range the window box covers in the "All" state; default: every segment. Regions keeps later segments outside it (R2-14). */
   allRange?: WindowRange;
}

/** The window box's CSS min-width (periodStrip.css `.tl-period-window`). */
const WINDOW_MIN_PX = 14;

/** Past the end of the Bible's time the charts change: a drag goes there once it is pulled this far beyond. */
const HOLD_PX = 24;

/** How far a grip's touch hit area reaches into the window: 27px, cut so the middle 16px always moves the window. */
export function gripReach(windowPx: number): number {
   return Math.max(0, Math.min(27, (windowPx - 16) / 2));
}

const noPreview = () => undefined;
const noSubscription = () => () => {};

export function PeriodStrip({ segments, window: committed, liveWindow, onWindow, yearMark, label, visible, allRange }: PeriodStripProps): React.ReactElement {
   const preview = useSyncExternalStore(liveWindow?.subscribe ?? noSubscription, liveWindow?.getSnapshot ?? noPreview, noPreview);
   const selected = preview === undefined ? committed : preview;
   const t = useT(), locale = useLocale();
   const coarse = useMediaQuery('(pointer: coarse)');
   const box = useRef<HTMLDivElement>(null);
   const trackRef = useRef<HTMLDivElement>(null);
   const [ boxWidth, resize ] = useState(0);
   const [ scroll, setScroll ] = useState(0);
   const scrollPosition = useRef(0);
   useLayoutEffect(() => {
      const el = box.current;
      if (!el) return;
      if (typeof ResizeObserver === 'undefined') {
         // Let the browser lay out the initial strip before the legacy read.
         let frame = requestAnimationFrame(() => {
            frame = requestAnimationFrame(() => resize(el.clientWidth));
         });
         return () => cancelAnimationFrame(frame);
      }
      // The box has a border but no inline padding. Round like clientWidth,
      // without querying layout while the chart is mounting.
      let measured = false;
      const observer = new ResizeObserver(([ entry ]) => {
         const width = Math.round(entry.contentRect.width);
         if (measured) resize(width);
         else if (width > 0) {
            // Commit the initial usable width before the observer's paint.
            measured = true;
            flushSync(() => resize(width));
         }
      });
      observer.observe(el);
      return () => observer.disconnect();
   }, []);
   const { spans, track } = layoutSegments(segments, boxWidth);
   const first = segments[0]?.lo ?? WINDOW_BOUNDS[0], last = segments.at(-1)?.hi ?? WINDOW_BOUNDS[1];
   const range: WindowRange = selected ?? allRange ?? [ first, last ];
   const span = range[1] - range[0];
   const bounds: WindowRange = [ Math.min(first, WINDOW_BOUNDS[0]), Math.max(last, WINDOW_BOUNDS[1]) ];

   function fraction(year: number): number {
      if (!segments.length || year <= first) return 0;
      if (year >= last) return 1;
      const i = segments.findIndex(s => year <= s.hi);
      const { lo, hi } = segments[i], { a, b } = spans[i];
      return a + Math.max(0, (year - lo) / (hi - lo || 1)) * (b - a);
   }
   function indexAt(f: number) {
      const i = spans.findIndex(s => f <= s.b);
      return i < 0 ? segments.length - 1 : i;
   }
   function yearAt(f: number): number {
      f = Math.max(0, Math.min(1, f));
      const i = indexAt(f);
      if (i < 0) return first;
      const { a, b } = spans[i], { lo, hi } = segments[i];
      return lo + (f - a) * (hi - lo) / (b - a);
   }
   const a = fraction(range[0]), b = fraction(range[1]);
   const movedEdge = useRef<'start' | 'end' | null>(null), measured = useRef(0);
   function scrollBox(left: number, smooth = false) {
      const el = box.current;
      if (!el) return;
      const target = Math.max(0, Math.min(left, track - boxWidth));
      // Reading or writing scrollLeft can itself flush layout. The native
      // scroll event keeps our position current, and we skip no-op writes.
      if (target === scrollPosition.current) return;
      if (smooth && !prefersReducedMotion() && typeof el.scrollTo === 'function') el.scrollTo({ left: target, behavior: 'smooth' });
      else {
         scrollPosition.current = target;
         el.scrollLeft = target;
      }
   }
   useLayoutEffect(() => {
      if (!boxWidth) return;
      // The box is drawn at least WINDOW_MIN_PX wide (CSS min-width), so a short window far along the track (300-400 C.E.)
      // is kept in view by its drawn right edge, not cut by the box's edge.
      const left = a * track, right = Math.max(b * track, left + WINDOW_MIN_PX);
      const edge = movedEdge.current, resized = measured.current !== boxWidth;
      movedEdge.current = null;
      measured.current = boxWidth;
      // In a box that has grown (a wider page) the strip starts at its beginning again when that shows the window.
      if ((!selected && !edge) || (resized && right <= boxWidth)) scrollBox(0);
      else if (right - left >= boxWidth) scrollBox(edge === 'end' ? right - boxWidth : left);
      else if (left < scrollPosition.current) scrollBox(left);
      else if (right > scrollPosition.current + boxWidth) scrollBox(right - boxWidth);
   }, [ a, b, track, boxWidth, !!selected ]);

   // The chart's visible part, inside the window. Kept in view as the chart scrolls.
   const band = visible ? [ Math.max(a, fraction(visible[0])) * track, Math.min(b, fraction(visible[1])) * track ] as const : null;
   const showBand = !!band && segments.length > 0 && band[1] > band[0] && band[1] - band[0] < (b - a) * track - 1;
   const bandKey = showBand ? Math.round(band[0]) + ':' + Math.round(band[1]) : '';
   useLayoutEffect(() => {
      if (!boxWidth || !band || !showBand) return;
      const [ left, right ] = band;
      let target: number | null = null;
      if (right - left >= boxWidth || left < scrollPosition.current) target = left - 8;
      else if (right > scrollPosition.current + boxWidth) target = right - boxWidth + 8;
      if (target !== null) scrollBox(target, true);
   }, [ bandKey, boxWidth ]);

   function selectRange(next: WindowRange | null) {
      onWindow(next ?? bounds);
   }
   function edge(part: 'start' | 'end', value: number, [ lo, hi ]: WindowRange) {
      movedEdge.current = part;
      const year = Math.round(value);
      selectRange(part === 'start'
         ? clampWindow(Math.max(bounds[0], Math.min(hi - MIN_WINDOW, year)), hi, bounds)
         : clampWindow(lo, Math.min(bounds[1], Math.max(lo + MIN_WINDOW, year)), bounds));
   }
   const drag = useRef<{ part: Part; x: number; range: WindowRange; moved: boolean } | null>(null);
   const skipClick = useRef(false);
   function down(e: PointerEvent<HTMLElement>, part: Part) {
      if (e.button !== 0) return;
      skipClick.current = false;
      drag.current = { part, x: e.clientX, range, moved: false };
      e.currentTarget.setPointerCapture(e.pointerId);
   }
   function move(e: PointerEvent<HTMLElement>) {
      const start = drag.current;
      if (!start || !track) return;
      const dx = e.clientX - start.x;
      if (!start.moved && Math.abs(dx) < 3) return;
      skipClick.current = start.moved = true;
      const [ lo, hi ] = start.range;
      const centre = (lo + hi) / 2, end = Math.max(MAIN_BOUNDS[1], hi);
      const held = (to: number) => last > WINDOW_BOUNDS[1] && hi <= WINDOW_BOUNDS[1] && to > end && (fraction(to) - fraction(end)) * track < HOLD_PX ? end : to;
      if (start.part === 'window') {
         if (!selected) return;
         const to = held(hi + yearAt(fraction(centre) + dx / track) - centre);
         selectRange(clampWindow(to - hi + lo, to, bounds));
      } else if (start.part === 'start') edge('start', yearAt(fraction(lo) + dx / track), start.range);
      else edge('end', held(yearAt(fraction(hi) + dx / track)), start.range);
   }
   function key(e: KeyboardEvent, part: Part) {
      // A step stops at the end of the Bible's time; the next one goes on.
      const reach: WindowRange = range[1] < WINDOW_BOUNDS[1] ? [ bounds[0], WINDOW_BOUNDS[1] ] : bounds;
      if (part === 'window') {
         if (e.key === 'Home') selectRange(clampWindow(bounds[0], bounds[0] + span, bounds));
         else if (e.key === 'End') selectRange(clampWindow(reach[1] - span, reach[1], reach));
         else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') onWindow(panWindow(range, e.key === 'ArrowLeft' ? -0.1 : 0.1, reach));
         else return;
      } else {
         const step = Math.max(1, Math.round(span * 0.05));
         const deltas: Record<string, number> = { ArrowLeft: -step, ArrowDown: -step, ArrowRight: step, ArrowUp: step, PageDown: -10 * step, PageUp: 10 * step };
         if (!(e.key in deltas)) return;
         edge(part, Math.min(reach[1], range[part === 'start' ? 0 : 1] + deltas[e.key]), range);
      }
      e.preventDefault();
   }
   function handlers(part: Part) {
      return { onPointerDown: (e: PointerEvent<HTMLElement>) => down(e, part), onPointerMove: move,
         onLostPointerCapture: () => { drag.current = null; }, onKeyDown: (e: KeyboardEvent) => key(e, part) };
   }
   const scrollStep = Math.max(86, 2 * track / (segments.length || 1));
   // The window is drawn at least 14px wide (CSS); the touch hit areas follow the drawn window.
   const px = (n: number) => Math.round(n * 100) / 100 + 'px';
   const shown = Math.max(14, (b - a) * track), reach = px(gripReach(shown)), shift = px(shown - (b - a) * track);
   let aria = t('timeline.period.aria', { window: windowLabel(selected, locale).replace(/\.$/, '') }); // the template adds its own full stop ("B.C.E." would double it)
   if (showBand) aria += ' ' + t('timeline.period.visible', { range: formatRange(Math.round(visible![0]), Math.round(visible![1]), locale) });
   return <div className="tl-period" role="group" aria-label={aria}>
      <span className="eyebrow">{label ?? t('timeline.period.label')}</span>
      {!coarse && <button type="button" disabled={scroll <= 0} aria-label={t('timeline.period.prev')}
         onClick={() => { box.current!.scrollLeft -= scrollStep; }}>‹</button>}
      <div className="tl-period-box" ref={box} onScroll={e => {
         scrollPosition.current = e.currentTarget.scrollLeft;
         setScroll(scrollPosition.current);
      }}>
         <div ref={trackRef} className="tl-period-track" style={{ width: track }}>
            {segments.map((s, i) => <button type="button" key={s.lo + ':' + i} className="tl-period-segment"
               data-visible={s.hi > range[0] && s.lo < range[1]} style={{ width: (spans[i].b - spans[i].a) * track }}
               title={t(coarse ? 'timeline.period.snapTouch' : 'timeline.period.snap', { name: s.title, range: formatRange(s.lo, s.hi, locale) })}
               onClick={() => selectRange(segmentWindow(s, bounds))}>{s.label}<small>{formatYear(s.lo, locale)}</small></button>)}
            {segments.length > 0 && <>
               <button type="button" className="tl-period-window" style={{ left: a * track, width: (b - a) * track }}
                  data-all={!selected} aria-label={t('timeline.period.window')} {...handlers('window')} onClick={e => {
                     if (skipClick.current && e.detail) return;
                     const f = e.detail ? (e.clientX - trackRef.current!.getBoundingClientRect().left) / track : (a + b) / 2;
                     selectRange(segmentWindow(segments[indexAt(f)], bounds));
                  }} />
               {([ 'start', 'end' ] as const).map(part => {
                  const left = part === 'start';
                  const value = range[left ? 0 : 1];
                  return <span key={part} className="tl-period-grip" data-edge={part} role="slider" tabIndex={0}
                     aria-label={t(`timeline.period.${part}`)} aria-valuemin={left ? bounds[0] : range[0] + MIN_WINDOW}
                     aria-valuemax={left ? range[1] - MIN_WINDOW : bounds[1]} aria-valuenow={value}
                     aria-valuetext={formatYear(value, locale)} style={{ left: (left ? a : b) * track - (left ? 0 : 10), '--grip-reach': reach, ...(left ? {} : { '--grip-shift': shift }) } as React.CSSProperties}
                     {...handlers(part)} />;
               })}
               {showBand && <i className="tl-period-visible" aria-hidden="true" style={{ left: band![0], width: band![1] - band![0] }} />}
               {yearMark != null && yearMark >= first && yearMark <= last && <i className="tl-period-year" style={{ left: fraction(yearMark) * track }} />}
            </>}
         </div>
      </div>
      {!coarse && <button type="button" disabled={scroll + boxWidth >= track - 1} aria-label={t('timeline.period.next')}
         onClick={() => { box.current!.scrollLeft += scrollStep; }}>›</button>}
      <button type="button" className="tl-period-all" aria-pressed={!selected} onClick={() => {
         movedEdge.current = null;
         scrollPosition.current = 0;
         box.current!.scrollLeft = 0;
         onWindow(null);
      }}>{t('timeline.period.all')}</button>
   </div>;
}
