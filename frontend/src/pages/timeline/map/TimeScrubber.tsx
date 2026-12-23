import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { useFormat, useLocale, useT } from '../../../i18n';
import type { Axis, Group, Person, TimelineEvent, When } from '../../../timeline/contract';
import { knownBounds } from '../../../timeline/format/bounds';
import { formatRange, formatYear, whenBounds } from '../../../timeline/format/dates';
import { paletteVar } from '../../../timeline/format/colors';
import { txt } from '../../../timeline/format/text';
import { createTimeScale, MAIN_BOUNDS, TICK_ROW_PX, type NotableYear } from '../../../timeline/scale/timeScale';
import { createRowPacker, textWidth } from '../../../timeline/scale/packing';
import { placeEraLabels } from '../../../timeline/scale/eraLabels';
import { useTimelineNarrow } from '../../../timeline/ui/TimelineFilters';
import { MAP_PHONE } from './MapCanvas';
import { barSelectedYears, covers, clearOfCursor } from './mapData';
import { usePlayback, type Speed } from './usePlayback';

/** A touch on the bar scrubs only after this much horizontal movement; less is a tap (or a page scroll). */
const TOUCH_SLOP = 6;
/** Vertical layout in SVG units. Desktop: today's 900x96 bar, scaled. Phone: drawn at 1:1, 64px high. */
const ROWS = {
   wide: { h: 96, flag: [ 1, 17, 13 ], era: [ 20, 58, 32 ], king: [ 39, 8, 6 ], world: [ 56, 8 ], life: [ 68, 4 ], axis: 78,
      tick: [ 75, 6, 93 ], cursor: [ 18, 64 ] },
   phone: { h: 64, flag: [ 0, 16, 12 ], era: [ 17, 35, 0 ], king: [ 20, 7, 5 ], world: [ 34, 6 ], life: [ 44, 4 ], axis: 52,
      tick: [ 50, 5, 64 ], cursor: [ 16, 38 ] },
} as const;

/** Year ticks at least this far apart (prototype `TL.ticks(sax, 40)`). */
const TICK_MIN_PX = 40;
/** The desktop bar's width: playback runs at its pace on every screen. */
const REFERENCE_W = 900;
function barScale(axis: Axis, eras: TimelineEvent[], width: number) {
   return createTimeScale({ axis, x0: 16, width: width - 32, widths: { gap: 0, modern: 0, future: 0 }, window: null,
      eras: eras.flatMap(e => knownBounds(e.when) ?? []) });
}
export function boundYear(year: number): number {
   return Math.max(MAIN_BOUNDS[0], Math.min(MAIN_BOUNDS[1], Math.round(year)));
}
/** The bar's width in CSS pixels while `on` (phones), so it can be drawn at 1:1; 900 otherwise. */
function useBarWidth(ref: React.RefObject<SVGSVGElement | null>, on: boolean): number {
   const [ width, setWidth ] = useState<number>();
   useLayoutEffect(() => {
      const element = ref.current;
      if (!on || !element) return;
      function measure() {
         const w = Math.round(element!.getBoundingClientRect().width);
         if (w > 0) setWidth(w);
      }
      measure();
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(measure);
      observer.observe(element);
      return () => observer.disconnect();
   }, [ ref, on ]);
   return on && width ? width : REFERENCE_W;
}
export function TimeScrubber({ year, onYear, powers, selected, eras, axis, notable, period }: {
   year: number; onYear(y: number): void; powers: Group[]; selected: Person | null; eras: TimelineEvent[]; axis: Axis;
   /** Years many entries share (memoised): labelled before round years. */
   notable?: readonly NotableYear[];
   /** The period kept from the other views (owner 2026-12-23): a band on the bar while the year is in it. */
   period?: readonly [ number, number ] | null;
}): React.ReactElement {
   const t = useT(), locale = useLocale(), { formatNumber } = useFormat();
   const [ speed, setSpeed ] = useState<Speed>(1);
   const slider = useRef<SVGSVGElement>(null);
   // The 1:1 bar on phones (the map's MAP_PHONE, so a phone held sideways too) and whenever the timeline is narrow:
   // a 900-wide bar scaled to a tablet would draw its labels under 11px (1.3).
   const narrow = useTimelineNarrow(), phone = useMediaQuery(MAP_PHONE) || narrow, coarse = useMediaQuery('(pointer: coarse)');
   // Drawn at its measured width on every screen, so the labels are 11px on screen (review I-2), not 10 units scaled down.
   const W = useBarWidth(slider, true), Y = phone ? ROWS.phone : ROWS.wide;
   // A touch waits for a horizontal move (then scrubs) or a lift (a tap); a vertical drag is left to the page.
   const touch = useRef<{ id: number; x: number; scrubbing: boolean } | null>(null);
   // Fingers down on the bar. A second one cancels the pending touch, and nothing scrubs again until all have lifted.
   const fingers = useRef(new Set<number>());
   const blocked = useRef(false);
   const scale = useMemo(() => barScale(axis, eras, W), [ axis, eras, W ]);
   // Playback keeps the desktop bar's pace on every screen: years per tick do not depend on the bar's width.
   const reference = useMemo(() => W === REFERENCE_W ? scale : barScale(axis, eras, REFERENCE_W), [ axis, eras, W, scale ]);
   function atX(x: number, s = scale) { return boundYear(s.invert(Math.max(s.mainStart, Math.min(s.mainEnd, x)))!); }
   function step(y: number, pixels: number, s = scale) {
      const next = atX(s.x(y)! + pixels, s);
      return next === y ? boundYear(y + Math.sign(pixels)) : next;
   }
   const playback = usePlayback({ year, setYear: onYear, speed, yearsPer2px: y => step(y, 2, reference) - y });
   function change(y: number) { playback.stop(); onYear(boundYear(y)); }
   useEffect(() => {
      const node = slider.current!;
      function wheel(event: WheelEvent) {
         event.preventDefault();
         const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
         if (delta) change(step(year, 4 * Math.sign(delta)));
      }
      node.addEventListener('wheel', wheel, { passive: false });
      return () => node.removeEventListener('wheel', wheel);
   }, [ year, scale, onYear, playback.stop ]);
   function lift(id: number) {
      fingers.current.delete(id);
      if (!fingers.current.size) blocked.current = false;
   }
   function scrub(event: React.PointerEvent<SVGSVGElement>) {
      const rect = event.currentTarget.getBoundingClientRect();
      change(atX((event.clientX - rect.left) * W / (rect.width || W)));
   }
   function range(when: When | null) {
      const { lo, hi } = whenBounds(when);
      return bar(lo, hi);
   }
   function bar(lo: number | null, hi: number | null) {
      if (!scale.visible(lo, hi)) return null;
      const left = scale.x(boundYear(lo ?? axis.start))!, right = scale.x(boundYear(hi ?? axis.end))!;
      return { x: left, width: Math.max(1, right - left) };
   }
   const band = period && period[0] <= year && year <= period[1] ? bar(...period) : null;
   // An era with no known end ("after 443 B.C.E.") goes as far as the year that is known, not on to ours.
   const eraYears = useMemo(() => eras.flatMap(era => { const years = knownBounds(era.when); return years ? [ { era, ...years } ] : []; }), [ eras ]);
   const activeEra = eraYears.filter(({ lo, hi }) => lo <= year && year <= hi).at(-1)?.era;
   const life = selected?.born?.lo != null && selected.died?.hi != null && range({ from: selected.born, to: selected.died });
   // The axis (owner rule 2026-12-09): the selected person's birth and death exact when each is one year, on rows when
   // they collide (the flag shows the current year); years many entries share next; round years fill the gaps. Every
   // label has its era in scroll mode.
   const selectedYears = useMemo(() => barSelectedYears(selected), [ selected ]);
   // Otherwise the one era rule places it: the first label, and the B.C.E. label next to C.E. (final review I-2).
   const axisTicks = useMemo(() => {
      const every = phone || coarse, ticks = scale.ticks(TICK_MIN_PX, locale, { selected: selectedYears, notable, eraOnEvery: every });
      return every ? ticks : placeEraLabels(ticks, { locale });
   }, [ scale, locale, selectedYears, notable, phone, coarse ]);
   const extra = Math.max(0, ...axisTicks.map(tick => tick.row ?? 0)) * TICK_ROW_PX;
   const rows = createRowPacker(), x = scale.x(year)!;
   // The flag is the year at the cursor: an ordinary label beside the cursor line would read as another (N-5).
   const ticks = clearOfCursor(axisTicks, x);
   const flagW = 76, flagX = Math.max(0, Math.min(W - flagW, x - flagW / 2));
   const yearText = formatYear(year, locale);
   const yearRow = <><strong className="map-year">{yearText}</strong>{activeEra && <span>{txt(activeEra.title, locale)}</span>}</>;
   const play = <button className="map-primary" onClick={playback.toggle}>{playback.playing ? <Pause size={15} /> : <Play size={15} />}
      <span className="map-play-label">{t(playback.playing ? 'timeline.map.pause' : 'timeline.map.play')}</span></button>;
   const speeds = playback.playing && <div role="group" aria-label={t('timeline.map.speed')} className="tl-seg">
      {([ 0.5, 1, 2, 4 ] as const).map(s => <button key={s} onClick={() => setSpeed(s)} aria-pressed={speed === s}>{formatNumber(s)}×</button>)}</div>;
   const steps = (deltas: readonly number[]) => deltas.map(delta => {
      const label = `${delta < 0 ? 'back' : 'forward'}${Math.abs(delta)}` as 'back50' | 'back5' | 'forward5' | 'forward50';
      return <button key={label} aria-label={t(`timeline.map.${label}`)} onClick={() => change(year + delta)}>{delta < 0 ? '−' : '+'}{Math.abs(delta)}</button>;
   });
   return <>
      {/* Phones: the year, Play and the 5-year steps in one strip right under the map (Astra finding 18), its own block
          so it can stay above the tab bar while the map is on screen (map.css); the bar, the 50-year steps and the
          speeds follow in the panel. */}
      {phone && <div className="map-time-strip">{play}<div className="map-year-row">{yearRow}</div>{steps([ -5, 5 ])}</div>}
      <section className="map-panel map-time">
      {!phone && <div className="map-controls">{play}{speeds}{steps([ -50, -5, 5, 50 ])}{yearRow}</div>}
      {/* When narrow the hint is in "About this view". */}
      {!narrow && <p className="caption">{t('timeline.map.timeHint')}</p>}
      <svg ref={slider} viewBox={`0 0 ${W} ${Y.h + extra}`} style={extra && phone ? { height: Y.h + extra } : undefined} className="map-slider" role="slider" tabIndex={0} aria-label={t('timeline.map.year')}
         aria-valuemin={axis.start} aria-valuemax={axis.end} aria-valuenow={year} aria-valuetext={yearText}
         onKeyDown={event => {
            const deltas: Record<string, number> = { ArrowLeft: -5, ArrowRight: 5, PageUp: 50, PageDown: -50 };
            if (!(event.key in deltas) && event.key !== 'Home' && event.key !== 'End') return;
            event.preventDefault();
            change(event.key === 'Home' ? axis.start : event.key === 'End' ? axis.end : year + deltas[event.key]);
         }}
         onPointerDown={event => {
            if (event.pointerType === 'touch') {
               fingers.current.add(event.pointerId);
               if (fingers.current.size > 1) blocked.current = true;
               // A second finger: neither finger is a tap or a scrub.
               touch.current = blocked.current ? null : { id: event.pointerId, x: event.clientX, scrubbing: false };
               return;
            }
            event.currentTarget.setPointerCapture?.(event.pointerId); scrub(event);
         }}
         onPointerMove={event => {
            const pending = touch.current;
            if (pending?.id === event.pointerId) {
               if (!pending.scrubbing) {
                  if (Math.abs(event.clientX - pending.x) <= TOUCH_SLOP) return;
                  pending.scrubbing = true;
                  event.currentTarget.setPointerCapture?.(event.pointerId);
               }
               scrub(event);
            } else if (event.pointerType !== 'touch' && event.buttons & 1) scrub(event);
         }}
         onPointerUp={event => {
            lift(event.pointerId);
            const pending = touch.current;
            if (pending?.id !== event.pointerId) return;
            touch.current = null;
            if (!pending.scrubbing) scrub(event);
         }}
         onPointerCancel={event => { lift(event.pointerId); touch.current = null; }}>
         {eraYears.map(({ era, lo, hi }, i) => {
            const years = bar(lo, hi), name = txt(era.short ?? era.title, locale);
            return years && <g key={era.id}><rect {...years} y={Y.era[0]} height={Y.era[1]} fill="var(--viz-grid)" opacity={i % 2 ? 0.35 : 0.7} />
               {!phone && textWidth(name, 11) < years.width && <text x={years.x + 2} y={Y.era[2]} fill={activeEra?.id === era.id ? 'var(--ink)' : 'var(--ink-2)'}>{name}</text>}</g>;
         })}
         {band && <rect {...band} data-period="" y={Y.era[0]} height={Y.era[1]} fill="var(--select)" fillOpacity={0.16} stroke="var(--select)" strokeOpacity={0.7}>
            <title>{t('timeline.period.label') + ': ' + formatRange(...period!, locale)}</title></rect>}
         {powers.map(power => {
            if (power.scope === 'bible' ? power.kind !== 'kingdom' : power.importance !== 'major') return null;
            const bar = range(power.when);
            if (!bar) return null;
            const world = power.scope === 'world', active = covers(power.when, year);
            const row = world ? 0 : rows.place(bar.x, bar.x + bar.width, 2);
            return <rect key={power.id} {...bar} y={world ? Y.world[0] : Y.king[0] + Math.max(0, row) * Y.king[1]} height={world ? Y.world[1] : Y.king[2]}
               fill={paletteVar(power.color)} opacity={active ? 1 : 0.55} stroke={active ? 'var(--ink)' : 'none'}><title>{txt(power.name, locale)}</title></rect>;
         })}
         {life && selected && <g fill="var(--select)"><rect {...life} y={Y.life[0]} height={Y.life[1]} />
            {!phone && <text x={life.x} y={Y.life[0]}>{txt(selected.name, locale)}</text>}</g>}
         <path d={`M16 ${Y.axis}H${W - 16}`} stroke="var(--ink-2)" />
         {/* Round years from the period boundaries (MAP-3); the end labels are anchored inside the bar. */}
         {ticks.map(tick => <g key={tick.year} data-tick={tick.year} data-kind={tick.kind}>
            <path d={`M${tick.x} ${Y.tick[0]}v${Y.tick[1]}`} stroke={tick.kind === 'selected' ? 'var(--select)' : 'var(--ink-2)'} />
            {tick.label && <text x={tick.x} y={Y.tick[2] + (tick.row ?? 0) * TICK_ROW_PX} textAnchor={tick.anchor ?? 'middle'}
               fill={tick.kind === 'selected' ? 'var(--ink)' : 'var(--ink-2)'} fontWeight={tick.kind === 'selected' ? 700 : undefined}>{tick.label}</text>}</g>)}
         {/* The current year is a year the user set: a selection (design 1.5). */}
         <path d={`M${x} ${Y.cursor[0]}v${Y.cursor[1]}`} stroke="var(--select)" strokeWidth={2} />
         <rect x={flagX} y={Y.flag[0]} width={flagW} height={Y.flag[1]} rx={4} fill="var(--select)" />
         <text className="map-flag-text" x={flagX + flagW / 2} y={Y.flag[2]} textAnchor="middle" fill="var(--on-select)">{yearText}</text>
      </svg>
      {phone && <div className="map-controls">{steps([ -50, 50 ])}{speeds}</div>}
      {!narrow && <p className="caption">{t('timeline.map.scrubberCaption')}</p>}
      </section>
   </>;
}
