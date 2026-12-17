import { useEffect, useEffectEvent, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type HTMLAttributes, type ReactNode, type Ref, type RefObject } from 'react';
import { useT } from '../../i18n';
import { prefersReducedMotion } from '../../lib/motion';
import { useTimelineScroll } from './TimelineFilters';
import './chartScroll.css';

/** The part of a time chart's scale ChartScroll needs: viewBox x for a window value (a year, or a chapter index). */
export interface ChartScrollScale {
   x(value: number): number | null;
   invert(x: number): number | null;
   /** viewBox x where the main zone starts and ends (main, regions, fan); used for edges that `invert` cannot place. */
   readonly mainStart?: number; readonly mainEnd?: number;
}
export interface ChartScrollApi {
   /** The inner host: bind wheel, pinch, drag and hover here, never on the scroller. */
   readonly host: HTMLDivElement | null;
   readonly scroller: HTMLDivElement | null;
   /** Centre viewBox x in the scroller (show this mark). Call it after the window change has rendered. */
   reveal(x: number): void;
   /**
    * Put `value` at `offset` screen px from the scroller's left edge (4.2 c). Call it after the new window has rendered.
    * Does nothing from 900px, where nothing scrolls.
    */
   anchor(value: number, offset: number): void;
   /** The pinch anchor for a client x: the value under it (nearest main-zone edge where `invert` is null) and its offset. */
   anchorAt(clientX: number): { value: number; offset: number } | null;
   /** The viewBox x range on screen: the scrolled-to part when narrow, the whole drawing from 900px. */
   view(): [ number, number ];
   /** Screen px per viewBox unit: 1 when the drawing scrolls at its natural width, its stretch or shrink factor from 900px. */
   unitPx(): number;
}
export interface ChartScrollProps {
   /** Natural width of the drawing in CSS px when narrow: the SVG's viewBox width. */
   width: number;
   /** The chart's title; the scroll region is named after it. */
   label: string;
   scale: ChartScrollScale;
   /** The window the chart draws. A change resets the scroll to the start (4.2 b). */
   window: readonly [ number, number ];
   /** The values at the scroller's edges, clamped to the window; null when nothing scrolls (from 900px). */
   onVisible?(range: [ number, number ] | null): void;
   className?: string;
   /** Class and handlers for the inner host (the drawing). */
   hostProps?: HTMLAttributes<HTMLDivElement>;
   children: ReactNode;
   ref?: Ref<ChartScrollApi>;
}

/**
 * Scroll mode for time charts (design 4.2). Under 900px, and on a touch screen up to a tablet held sideways
 * (`useTimelineScroll`, final audit I-5), the drawing is laid out at its natural width inside a native horizontal
 * scroller; otherwise the same two elements render, but nothing scrolls.
 */
export function ChartScroll({ width, label, scale, window: range, onVisible, className, hostProps, children, ref }: ChartScrollProps): React.ReactElement {
   const t = useT();
   const narrow = useTimelineScroll();
   const scroller = useRef<HTMLDivElement>(null);
   const host = useRef<HTMLDivElement>(null);
   const latest = useRef({ scale, range, width, narrow });
   useLayoutEffect(() => { latest.current = { scale, range, width, narrow }; });

   // Host px per viewBox unit: 1 when narrow (the host is `width` px wide), the stretch factor from 900px.
   const ratio = () => (host.current?.getBoundingClientRect().width || latest.current.width) / latest.current.width;
   const maxScroll = (el: HTMLElement) => Math.max(0, el.scrollWidth - el.clientWidth);
   function valueAt(x: number, side: 'start' | 'end'): number {
      const { scale: s, range: [ lo, hi ] } = latest.current;
      const value = s.invert(x);
      if (value !== null) return Math.max(lo, Math.min(hi, value));
      // Inside the left gutter: the start. Inside the gap, modern or future zone: the end.
      if (s.mainEnd !== undefined && x >= s.mainEnd) return hi;
      if (s.mainStart !== undefined && x <= s.mainStart) return lo;
      return side === 'start' ? lo : hi;
   }
   function visible(): [ number, number ] | null {
      const el = scroller.current;
      if (!el || !latest.current.narrow) return null;
      const r = ratio();
      return [ valueAt(el.scrollLeft / r, 'start'), valueAt((el.scrollLeft + el.clientWidth) / r, 'end') ];
   }

   const reported = useRef<[ number, number ] | null | undefined>(undefined);
   const report = useEffectEvent(() => {
      const el = scroller.current;
      if (!el) return;
      if (narrow) {
         el.dataset.overflowStart = String(el.scrollLeft > 1);
         el.dataset.overflowEnd = String(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
      } else {
         delete el.dataset.overflowStart;
         delete el.dataset.overflowEnd;
      }
      const next = visible();
      const last = reported.current;
      if (last !== undefined && (last === next || (last && next && last[0] === next[0] && last[1] === next[1]))) return;
      reported.current = next;
      onVisible?.(next);
   });
   const frame = useRef(0);
   const schedule = useEffectEvent(() => {
      if (frame.current) return;
      frame.current = requestAnimationFrame(() => { frame.current = 0; report(); });
   });
   useEffect(() => {
      const el = scroller.current!;
      const onScroll = () => schedule();
      el.addEventListener('scroll', onScroll, { passive: true });
      const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(onScroll);
      observer?.observe(el);
      return () => {
         el.removeEventListener('scroll', onScroll);
         observer?.disconnect();
         cancelAnimationFrame(frame.current);
         frame.current = 0;
      };
   }, []);

   // (b) A new window starts at the left edge. Pinch and reveal re-position after this, from the view's effects.
   const shown = useRef(range);
   useLayoutEffect(() => {
      const [ lo, hi ] = shown.current;
      shown.current = range;
      if ((lo !== range[0] || hi !== range[1]) && scroller.current) scroller.current.scrollLeft = 0;
   }, [ range[0], range[1] ]);
   useLayoutEffect(() => { schedule(); }, [ narrow, scale, range[0], range[1], width ]);

   useImperativeHandle(ref, () => ({
      get host() { return host.current; },
      get scroller() { return scroller.current; },
      reveal(x) {
         const el = scroller.current;
         if (!el || !latest.current.narrow) return;
         const left = Math.max(0, Math.min(maxScroll(el), x * ratio() - el.clientWidth / 2));
         if (typeof el.scrollTo === 'function') el.scrollTo({ left, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
         else el.scrollLeft = left;
      },
      anchor(value, offset) {
         const el = scroller.current;
         const x = latest.current.scale.x(value);
         if (!el || !latest.current.narrow || x === null) return;
         el.scrollLeft = Math.max(0, Math.min(maxScroll(el), x * ratio() - offset));
      },
      anchorAt(clientX) {
         const el = scroller.current, inner = host.current;
         if (!el || !inner) return null;
         const { scale: s, width: w } = latest.current;
         const midX = clientX - inner.getBoundingClientRect().left;
         let x = midX / ratio();
         let value = s.invert(x);
         if (value === null && s.mainStart !== undefined && s.mainEnd !== undefined) {
            x = Math.abs(x - s.mainStart) < Math.abs(x - s.mainEnd) ? s.mainStart : s.mainEnd;
            value = s.invert(Math.max(0, Math.min(w, x)));
         }
         return value === null ? null : { value, offset: midX - el.scrollLeft };
      },
      unitPx: ratio,
      view() {
         const el = scroller.current, w = latest.current.width;
         if (!el || !latest.current.narrow) return [ 0, w ];
         const r = ratio();
         return [ Math.max(0, el.scrollLeft / r), Math.min(w, (el.scrollLeft + el.clientWidth) / r) ];
      },
   }), []);

   const { className: hostClass, style: hostStyle, ...hostRest } = hostProps ?? {};
   return <div ref={scroller} className={'tl-chart-scroll' + (className ? ' ' + className : '')} data-scroll={narrow || undefined}
      tabIndex={narrow ? 0 : undefined} role={narrow ? 'region' : undefined}
      aria-label={narrow ? t('timeline.chart.scrollRegion', { title: label }) : undefined}>
      <div ref={host} {...hostRest} className={'tl-chart-host' + (hostClass ? ' ' + hostClass : '')}
         style={narrow ? { ...hostStyle, width } : hostStyle}>
         {children}
         {narrow && <div className="tl-chart-fades" aria-hidden="true"><span data-side="start" /><span data-side="end" /></div>}
      </div>
   </div>;
}

/** A ref for the inner host that the wheel, drag and pinch hooks can bind to. */
export function useChartScroll(): { api: RefObject<ChartScrollApi | null>; host: RefObject<HTMLDivElement | null> } {
   const api = useRef<ChartScrollApi | null>(null);
   const host = useMemo<RefObject<HTMLDivElement | null>>(() => ({
      get current() { return api.current?.host ?? null; },
      set current(_: HTMLDivElement | null) { /* owned by ChartScroll */ },
   }), []);
   return { api, host };
}

/** The drawing is laid out again only when its box changes by this many px (a window resize, the side rail). */
export const DRAWN_STEP = 8;
const DRAWN_SETTLE_MS = 150;
/**
 * The width a time chart's drawing is laid out at, in viewBox units (font-aware layout): `natural` in scroll mode and
 * wherever the box is at least that wide (the drawing is then scaled up); otherwise the box's own width, rounded down to
 * `DRAWN_STEP` (with a floor for fixed gutters). At supported chart widths one viewBox unit is one screen px or a little
 * more, so text set at 11 units prints at 11 px or more
 * and every label box the layout packs is the size it is drawn at. Measured on the box (`measure`) before paint, and
 * again when it is resized; `natural` while there is nothing to measure (tests, the first render).
 */
export function drawnWidth(box: number, natural: number, scroll: boolean): number {
   if (scroll || !(box > 0) || box >= natural) return natural;
   // Fixed gutters still need space in a very small embedded box.
   return Math.max(Math.ceil(natural * 0.6 / DRAWN_STEP), Math.floor(box / DRAWN_STEP)) * DRAWN_STEP;
}
export function useDrawnWidth(measure: (scroll: boolean) => Element | null, natural: number, exact = false) {
   const scroll = useTimelineScroll();
   const [ box, setBox ] = useState(0);
   const latest = useRef(measure);
   useLayoutEffect(() => { latest.current = measure; });
   useLayoutEffect(() => {
      const el = latest.current(scroll);
      if (!el) return;
      // The fan needs the exact box even in scroll mode, where the available width is clientWidth.
      const read = () => (exact && !scroll && el.getBoundingClientRect().width) || el.clientWidth;
      const measureBox = () => setBox(read());
      measureBox();
      if (scroll && !exact) return;
      if (typeof ResizeObserver === 'undefined') {
         window.addEventListener('resize', measureBox);
         return () => window.removeEventListener('resize', measureBox);
      }
      let frame = 0, settle = 0;
      const observer = new ResizeObserver(() => {
         if (scroll) return measureBox();
         clearTimeout(settle);
         settle = window.setTimeout(measureBox, DRAWN_SETTLE_MS);
         if (frame) return;
         frame = requestAnimationFrame(() => {
            frame = 0;
            const next = read();
            setBox(prev => Math.abs(prev - next) < DRAWN_STEP ? prev : next);
         });
      });
      observer.observe(el);
      return () => { observer.disconnect(); cancelAnimationFrame(frame); clearTimeout(settle); };
   }, [ scroll, exact ]);
   return { width: drawnWidth(box, natural, scroll), box: box || natural };
}

function chartViewport(el: Element) {
   const top = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--topbar-h')) || 0;
   const nav = el.closest('.app-shell')?.querySelector('.nav-list');
   const tabTop = nav && getComputedStyle(nav).position === 'fixed' && nav.getBoundingClientRect().top;
   const bottom = tabTop || window.innerHeight;
   return { top, bottom };
}

/** Room for the drawing with its preceding strip aligned just below the shell's sticky top bar. */
export function useChartRoom(chart: RefObject<ChartScrollApi | null>, enabled: boolean, width: number, fitThrough: number) {
   const [viewport, setViewport] = useState({ room: 0, height: 0 });
   useLayoutEffect(() => {
      const el = chart.current?.scroller;
      const strip = el?.previousElementSibling?.querySelector('.tl-period');
      if (!el || !strip || !enabled) return;
      const read = () => {
         const { top, bottom } = chartViewport(el);
         const overhead = el.getBoundingClientRect().top - strip.getBoundingClientRect().top;
         // Leave half a CSS pixel for the rounding of the page scroll when the strip is aligned to the top.
         const height = window.innerHeight;
         const room = Math.floor((bottom - Math.max(0, height - fitThrough) - top - overhead - 0.5) / (chart.current?.unitPx() || 1));
         setViewport(prev => prev.room === room && prev.height === height ? prev : { room, height });
      };
      read();
      let frame = 0;
      const schedule = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; read(); }); };
      const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
      observer?.observe(strip);
      // Observe the bars as well: a wrapped top bar or expanded tab list can change without a window resize.
      const shell = el.closest('.app-shell');
      for (const bar of shell?.querySelectorAll('.sidebar, .nav-list') ?? []) observer?.observe(bar);
      window.addEventListener('resize', schedule);
      return () => { observer?.disconnect(); window.removeEventListener('resize', schedule); cancelAnimationFrame(frame); };
   }, [chart, enabled, width, fitThrough]);
   return viewport;
}

/** A change of vertical geometry should not send a previously visible selected mark outside the screen. */
export function useKeepChartMark(host: RefObject<HTMLElement | null>, selector: string, compact: boolean, position: unknown) {
   const prior = useRef<{ selector: string; compact: boolean; y: number } | null>(null);
   useLayoutEffect(() => {
      const el = host.current, mark = el?.querySelector(selector);
      const old = prior.current;
      if (!el || !mark) { prior.current = null; return; }
      const y = mark.getBoundingClientRect().top, origin = el.getBoundingClientRect().top;
      prior.current = { selector, compact, y: y - origin };
      if (old?.selector !== selector || old.compact === compact) return;
      const { top, bottom } = chartViewport(el);
      if (old.y + origin >= top && old.y + origin < bottom && (y < top || y >= bottom)) {
         window.scrollBy({ top: y - Math.max(top + 12, Math.min(bottom - 24, y)), behavior: 'instant' });
      }
   }, [host, selector, compact, position]);
}

/** The counted lane text and the extra context an image's accessible name needs. */
export function useChartLaneLabel() {
   const t = useT();
   return (name: string, shown = 0, total = shown) => {
      if (shown >= total) return { text: name, description: '' };
      const text = t('timeline.main.trimmedLane', { name, shown, total });
      return { text, description: t('timeline.main.hiddenLane', { lane: text }) };
   };
}

/**
 * Style for a sticky lane label (`.tl-lane-label` inside `.tl-lane-labels`) at viewBox y. A percentage margin
 * resolves against the host's width, so the label follows the drawing's scale without measuring it.
 */
export function laneLabelStyle(y: number, width: number): CSSProperties {
   return { marginTop: `${y / width * 100}%` };
}
