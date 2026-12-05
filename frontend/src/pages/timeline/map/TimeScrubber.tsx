import { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { useFormat, useLocale, useT } from '../../../i18n';
import type { Axis, Group, Person, TimelineEvent, When } from '../../../timeline/contract';
import { formatYear, whenBounds } from '../../../timeline/format/dates';
import { paletteVar } from '../../../timeline/format/colors';
import { txt } from '../../../timeline/format/text';
import { createTimeScale, MAIN_BOUNDS } from '../../../timeline/scale/timeScale';
import { createRowPacker, textWidth } from '../../../timeline/scale/packing';
import { covers } from './mapData';
import { usePlayback, type Speed } from './usePlayback';

export function boundYear(year: number): number {
   return Math.max(MAIN_BOUNDS[0], Math.min(MAIN_BOUNDS[1], Math.round(year)));
}
export function TimeScrubber({ year, onYear, powers, selected, eras, axis }: {
   year: number; onYear(y: number): void; powers: Group[]; selected: Person | null; eras: TimelineEvent[]; axis: Axis;
}): React.ReactElement {
   const t = useT(), locale = useLocale(), { formatNumber } = useFormat();
   const [ speed, setSpeed ] = useState<Speed>(1);
   const slider = useRef<SVGSVGElement>(null);
   const scale = useMemo(() => createTimeScale({ axis, x0: 16, width: 868, widths: { gap: 0, modern: 0, future: 0 },
      window: null, eras: eras.map(e => whenBounds(e.when)).map(({ lo, hi }) => ({ lo: lo ?? axis.start, hi: hi ?? axis.end })) }), [ axis, eras ]);
   function atX(x: number) { return boundYear(scale.invert(Math.max(scale.mainStart, Math.min(scale.mainEnd, x)))!); }
   function step(y: number, pixels: number) {
      const next = atX(scale.x(y)! + pixels);
      return next === y ? boundYear(y + Math.sign(pixels)) : next;
   }
   const playback = usePlayback({ year, setYear: onYear, speed, yearsPer2px: y => step(y, 2) - y });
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
   function scrub(event: React.PointerEvent<SVGSVGElement>) {
      const rect = event.currentTarget.getBoundingClientRect();
      change(atX((event.clientX - rect.left) * 900 / (rect.width || 900)));
   }
   function range(when: When | null) {
      const { lo, hi } = whenBounds(when);
      if (!scale.visible(lo, hi)) return null;
      const left = scale.x(boundYear(lo ?? axis.start))!, right = scale.x(boundYear(hi ?? axis.end))!;
      return { x: left, width: Math.max(1, right - left) };
   }
   const activeEra = eras.filter(era => covers(era.when, year)).at(-1);
   const life = selected?.born?.lo != null && selected.died?.hi != null && range({ from: selected.born, to: selected.died });
   const rows = createRowPacker(), x = scale.x(year)!;
   const flagX = Math.max(0, Math.min(824, x - 38));
   const yearText = formatYear(year, locale);
   return <section className="map-panel map-time">
      <div className="map-controls">
         <button className="map-primary" onClick={playback.toggle}>{playback.playing ? <Pause size={15} /> : <Play size={15} />}
            {t(playback.playing ? 'timeline.map.pause' : 'timeline.map.play')}</button>
         {playback.playing && <div role="group" aria-label={t('timeline.map.speed')} className="tl-seg">
            {([ 0.5, 1, 2, 4 ] as const).map(s => <button key={s} onClick={() => setSpeed(s)} aria-pressed={speed === s}>{formatNumber(s)}×</button>)}</div>}
         {([ [ -50, 'back50' ], [ -5, 'back5' ], [ 5, 'forward5' ], [ 50, 'forward50' ] ] as const).map(([ delta, label ]) =>
            <button key={label} aria-label={t(`timeline.map.${label}`)} onClick={() => change(year + delta)}>{delta < 0 ? '−' : '+'}{Math.abs(delta)}</button>)}
         <strong className="map-year">{yearText}</strong>{activeEra && <span>{txt(activeEra.title, locale)}</span>}
      </div>
      <p className="caption">{t('timeline.map.timeHint')}</p>
      <svg ref={slider} viewBox="0 0 900 96" className="map-slider" role="slider" tabIndex={0} aria-label={t('timeline.map.year')}
         aria-valuemin={axis.start} aria-valuemax={axis.end} aria-valuenow={year} aria-valuetext={yearText}
         onKeyDown={event => {
            const deltas: Record<string, number> = { ArrowLeft: -5, ArrowRight: 5, PageUp: 50, PageDown: -50 };
            if (!(event.key in deltas) && event.key !== 'Home' && event.key !== 'End') return;
            event.preventDefault();
            change(event.key === 'Home' ? axis.start : event.key === 'End' ? axis.end : year + deltas[event.key]);
         }}
         onPointerDown={event => { event.currentTarget.setPointerCapture?.(event.pointerId); scrub(event); }}
         onPointerMove={event => { if (event.buttons & 1) scrub(event); }}>
         {eras.map((era, i) => {
            const band = range(era.when), name = txt(era.short ?? era.title, locale);
            return band && <g key={era.id}><rect {...band} y={20} height={58} fill="var(--viz-grid)" opacity={i % 2 ? 0.35 : 0.7} />
               {textWidth(name, 10) < band.width && <text x={band.x + 2} y={32} fill={activeEra?.id === era.id ? 'var(--ink)' : 'var(--ink-2)'}>{name}</text>}</g>;
         })}
         {powers.map(power => {
            if (power.scope === 'bible' ? power.kind !== 'kingdom' : !['kingdom', 'empire'].includes(power.kind)) return null;
            const bar = range(power.when);
            if (!bar) return null;
            const world = power.scope === 'world', active = covers(power.when, year);
            const row = world ? 0 : rows.place(bar.x, bar.x + bar.width, 2);
            return <rect key={power.id} {...bar} y={world ? 56 : 39 + Math.max(0, row) * 8} height={world ? 8 : 6}
               fill={paletteVar(power.color)} opacity={active ? 1 : 0.55} stroke={active ? 'var(--ink)' : 'none'}><title>{txt(power.name, locale)}</title></rect>;
         })}
         {life && selected && <g fill="var(--select)"><rect {...life} y={68} height={4} /><text x={life.x} y={68}>{txt(selected.name, locale)}</text></g>}
         <path d="M16 78H884" stroke="var(--ink-2)" />
         {scale.ticks(40, locale).map(tick => <g key={tick.year}><path d={`M${tick.x} 75v6`} stroke="var(--ink-2)" />
            <text x={tick.x} y={93} textAnchor="middle" fill="var(--ink-2)">{tick.label}</text></g>)}
         <path d={`M${x} 18v64`} stroke="var(--accent)" strokeWidth={2} /><rect x={flagX} y={1} width={76} height={17} rx={4} fill="var(--accent)" />
         <text x={flagX + 38} y={13} textAnchor="middle" fill="var(--on-accent)">{yearText}</text>
      </svg>
      <p className="caption">{t('timeline.map.scrubberCaption')}</p>
   </section>;
}
