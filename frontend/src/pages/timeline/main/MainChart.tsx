import { Fragment, memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { linkVertical } from 'd3-shape';
import { ErrorState } from '../../../components/ErrorState';
import { useLocale, useT, type Locale } from '../../../i18n';
import type { Chapter, Fulfilment, Prophecy } from '../../../timeline/contract';
import type { TimelineStore } from '../../../timeline/data/store';
import { useEnsureMinor } from '../../../timeline/data/hooks';
import { chapterColor, paletteVar } from '../../../timeline/format/colors';
import { formatDated, formatYear, isSpan, whenBounds, whenMid } from '../../../timeline/format/dates';
import { chapterName, entryName, refersState } from '../../../timeline/format/entries';
import { txt } from '../../../timeline/format/text';
import { createRowPacker, textWidth } from '../../../timeline/scale/packing';
import { buildPeriodSegments } from '../../../timeline/scale/periods';
import type { Tick, TimeScale, ZoneWidths } from '../../../timeline/scale/timeScale';
import { WINDOW_BOUNDS, windowLabel, zoomWindow } from '../../../timeline/scale/windows';
import { ChartScroll, laneLabelStyle, useChartScroll } from '../../../timeline/ui/ChartScroll';
import { ChartTable } from '../../../timeline/ui/ChartTable';
import { DotLegend, LegendDisclosure, landLegend, sectionLegend } from '../../../timeline/ui/DotLegend';
import { HoverCard, useHoverCard } from '../../../timeline/ui/HoverCard';
import { LifeBar } from '../../../timeline/ui/LifeBar';
import { PeriodStrip, type PeriodStripProps } from '../../../timeline/ui/PeriodStrip';
import { useTimelineNarrow } from '../../../timeline/ui/TimelineFilters';
import { YearFlag } from '../../../timeline/ui/YearFlag';
import { ZoneHandles } from '../../../timeline/ui/ZoneHandles';
import { useCommittedRef } from '../../../timeline/ui/useCommittedRef';
import { WindowTrack } from '../../../timeline/ui/WindowTrack';
import { useWindowGesture } from '../../../timeline/ui/useWindowGesture';
import { useTimeChartWheel } from '../../../timeline/ui/wheel';
import { snapYear, useYearLine } from '../../../timeline/ui/yearLine';
import { bookLabels, chapterCurves, chapterMarks, clippedX, eventRows, laneOffsets, lifeExtent, mainScale,
   packPeople, pinColors, pixels, visible, type MainLane, type MainWindow, type LaneOffsets } from './mainLayout';
import type { MainOptions } from './MainControls';
import { formatTarget, fulfilmentMatches, referenceMatches, referenceText, type Target } from './whoSpeaks';
import { mainPinchDrawing } from './mainPinch';
import './main.css';

export interface MainChartProps {
   store: TimelineStore; lanes: ReadonlySet<MainLane>; window: MainWindow; widths: ZoneWidths; options: MainOptions;
   pins: readonly string[]; focus: string; target: Target | null; book?: number | null;
   onHover(chapterId: string | null): void; onPin(chapterId: string): void; onTarget(target: Target | null): void;
   onWindow(window: MainWindow): void; onZone(zone: keyof ZoneWidths, width: number): void;
   onClear?(): void; onYearNote?(note: string): void;
   /** A tap on the entry that is already the target (narrow: reopen its sheet). Without it the tap clears the target. */
   onReselect?(id: string): void;
   /**
    * Narrow: a tap in the writing lane resolves to the chapter marks within `TAP_RADIUS` screen px of the finger,
    * nearest first. One mark is a pick; several open a list. Without it a tap pins the mark it lands on.
    */
   onChapters?(ids: string[]): void;
   /** Rendered right under the chart (the zoom bar when narrow, design 4.6). */
   below?: React.ReactNode;
   /** Set to the chart's scroll region, where focus returns when a selection sheet closes (1.9). */
   regionRef?: RefObject<HTMLElement | null>;
}

const W = 1128;
/** Screen px around a tap that count as touching a chapter mark (design 1.2: half of a 44px target). */
export const TAP_RADIUS = 22;
/** Most marks a tap list offers (the nearest ones); a denser cluster asks for zoom. */
const TAP_LIST_MAX = 12;
/** Chapter numbers draw at 11px or more (design 1.3), only where they fit inside the mark. */
export function chapterNumberFont(cell: number, chapter: number, book: boolean): number | null {
   const size = Math.max(11, Math.min(12, cell * 0.58)), inner = cell * 0.82 * (book ? 0.84 : 1);
   return size <= inner && textWidth(String(chapter), size) + 2 <= inner ? size : null;
}
const braid = linkVertical();
function curve(x1: number, y1: number, x2: number, y2: number) {
   return braid({ source: [x1, y1], target: [x2, y2] }) ?? '';
}
function diamond(x: number, y: number, r: number) {
   return `M${x} ${y-r}l${r} ${r}l${-r} ${r}l${-r} ${-r}Z`;
}
/** Axis labels are 11px (design 1.3); a label is kept only where its box clears the boxes already kept. */
const TICK_FONT = 11, TICK_GAP = 4;
function roundness(year: number, notable: boolean) {
   if (notable) return 10;
   let n = 0;
   for (let y = Math.abs(Math.round(year)); y && y % 10 === 0 && n < 9; y /= 10) n++;
   return n;
}
/**
 * The tick marks stay as dense as before (a 30px minimum); labels that would collide at 11px are blanked, rounder
 * years first (1000 before 500 before 100), so the axis keeps the base density wherever the labels fit.
 */
export function spaceTickLabels(ticks: readonly Tick[], notable: ReadonlySet<number> = new Set()): Tick[] {
   const order = ticks.map((tick, i) => i).filter(i => ticks[i].label)
      .sort((a, b) => roundness(ticks[b].year, notable.has(ticks[b].year)) - roundness(ticks[a].year, notable.has(ticks[a].year)) || ticks[a].x - ticks[b].x);
   const kept: Array<[number, number]> = [], keep = new Set<number>();
   for (const i of order) {
      const half = textWidth(ticks[i].label, TICK_FONT) / 2, a = ticks[i].x - half, b = ticks[i].x + half;
      if (kept.every(([lo, hi]) => b + TICK_GAP <= lo || a >= hi + TICK_GAP)) { kept.push([a, b]); keep.add(i); }
   }
   return ticks.map((tick, i) => keep.has(i) || !tick.label ? tick : { ...tick, label: '' });
}
const MODERN = [1914, 1945, 2000];
function ticksFor(scale: TimeScale, locale: Locale): Tick[] {
   const ticks = scale.ticks(30, locale);
   if (!scale.zoneOpen('modern')) return spaceTickLabels(ticks);
   const modern: Tick[] = MODERN.map(year => ({ x: scale.x(year)!, year, zone: 'modern', label: formatYear(year, locale) }));
   return spaceTickLabels([...ticks.filter(tick => tick.zone !== 'modern' || modern.every(m => Math.abs(m.x - tick.x) >= 30)), ...modern],
      new Set(MODERN));
}
function axisTarget(x: number, scale: TimeScale, notable: number[]): Target | null {
   if (x > scale.modernEnd && scale.zoneOpen('future')) return { kind: 'future' };
   const at = scale.invert(x);
   if (at === null) return null;
   let nearest: number | null = null, distance = 7.0001;
   for (const year of notable) {
      if (!scale.visible(year, year)) continue;
      const pixel = scale.x(year);
      if (pixel !== null && Math.abs(pixel - x) < distance) {
         nearest = Math.round(year); distance = Math.abs(pixel - x);
      }
   }
   return { kind: 'years', lo: nearest ?? Math.round(scale.invert(x - 5) ?? at),
      hi: nearest ?? Math.round(scale.invert(x + 5) ?? at) };
}
const Backdrop = memo(function Backdrop({ store, scale, offsets, ticks, widths, fixed = false }: {
   fixed?: boolean; store: TimelineStore; scale: TimeScale; offsets: LaneOffsets; ticks: Tick[]; widths: ZoneWidths;
}): React.ReactElement {
   const t = useT(), locale = useLocale();
   return <g pointerEvents="none">
      {!fixed && store.eras().map((era, i) => {
         const span = pixels(era.when, scale);
         if (!span) return null;
         const w = span.x2 - span.x1, name = txt(era.short ?? era.title, locale);
         const chars = Math.floor(w / 6) - 1;
         return <g key={era.id}>{i % 2 === 0 && <rect x={span.x1} y={26} width={w} height={offsets.height - 34} fill="var(--viz-grid)" />}
            {chars > 1 && <text x={(span.x1 + span.x2) / 2} y={16} textAnchor="middle">
               {name.length <= chars ? name : name.slice(0, chars - 1) + '…'}</text>}</g>;
      })}
      {fixed && ([ ['gap', scale.mainEnd], ['modern', scale.gapEnd], ['future', scale.modernEnd] ] as const).map(([zone, x]) => widths[zone] > 0 &&
         <g key={zone}><rect x={x} y={26} width={widths[zone]} height={offsets.height - 34} fill={zone === 'gap' ? 'var(--zone-gap)' : 'var(--zone-modern)'} />
            <text x={x + widths[zone] / 2} y={16} textAnchor="middle">{zone === 'gap' ? '⋯' : t(`timeline.zone.${zone}`)}</text></g>)}
      {fixed && [1, 2, 3, 4, 5, 6, 7].filter(n => widths.future && (widths.future >= 110 || (widths.future >= 64 ? n % 2 : n === 1 || n === 7)))
         .map(n => <text key={n} x={scale.future(n)} y={35} textAnchor="middle">{n}°</text>)}
      {[offsets.writingAxis, offsets.referredAxis].map(y => <g key={y}>
         {fixed && <path d={`M${scale.mainStart} ${y}H${scale.end}`} stroke="var(--line-strong)" />}
         {ticks.filter(tick => (tick.zone !== 'main') === fixed).map(tick => <g key={tick.year}><path d={`M${tick.x} ${y-3}v6`} stroke="var(--line-strong)" />
            {tick.label && <text className="main-tick" x={tick.x} y={y === offsets.writingAxis ? y + 15 : y - 6} textAnchor="middle">{tick.label}</text>}</g>)}
      </g>)}
   </g>;
});
/** Uppercase 11px with .06em tracking runs about .75em a letter; textWidth's .54em estimate is for lowercase. */
const pillWidth = (label: string) => Math.ceil(label.length * 11 * 0.75) + 10;
function Pill({ y, children }: { y: number; children: string }): React.ReactElement {
   return <g className="main-pill-mark" pointerEvents="none"><rect x={24} y={y-10} width={pillWidth(children)} height={15} rx={2} fill="var(--bg-sunken)" opacity={0.9} />
      <text className="main-pill" x={28} y={y}>{children}</text></g>;
}
const kindWidth = { literal: 1.6, partial: 1.1, major: 2.2, type: 1.2, antitype: 1.6 };
function Glyph({ x, y, kind, color }: { x: number; y: number; kind: Fulfilment['kind']; color: string }): React.ReactElement {
   return kind === 'type' || kind === 'antitype'
      ? <path data-main-pinch-glyph="" d={diamond(x, y, 4.5)} fill={kind === 'type' ? 'var(--bg-sunken)' : color} stroke={color} />
      : <circle cx={x} cy={y} r={kind === 'major' ? 4.7 : 3.2} fill={kind === 'partial' ? 'var(--bg-sunken)' : color} stroke={color} />;
}
function fulfilmentYear(f: Fulfilment) {
   if (!f.when || !isSpan(f.when)) return whenMid(f.when);
   const { lo, hi } = whenBounds(f.when);
   return f.zoneEnd ? hi ?? lo : lo ?? hi;
}
function ProphecyLines({ prop, chapter, store, x, scale, offsets, hot, detailStart, target, allCurves, hideLow, marker }: {
   prop: Prophecy; chapter: Chapter; store: TimelineStore; x: number; scale: TimeScale; offsets: LaneOffsets; hot: boolean;
   detailStart: number | null; target: Target | null; allCurves: boolean; hideLow: boolean; marker: string;
}): React.ReactElement | null {
   const t = useT(), locale = useLocale(), color = chapterColor(chapter.book);
   const written = whenMid(chapter.written);
   const chapterInView = scale.visible(written, written);
   const landings = prop.fulfilments.flatMap((f, index) => {
      if (hideLow && (f.confidence === 'low' || f.confidence === 'unverified')) return [];
      const year = fulfilmentYear(f);
      const hidden = !scale.zoneOpen(f.zoneEnd ?? f.zone);
      const landingInView = !hidden && (f.future || scale.visible(year, year));
      const showCurve = chapterInView || landingInView;
      const span = pixels(f.when, scale);
      if (hidden && !hot) return [];
      if (!showCurve && !span) return [];
      const x2 = hidden ? scale.end - 5 : f.future ? scale.future(f.order) : year === null ? null : clippedX(year, scale);
      if (x2 === null) return [];
      return [{ f, x2, hidden, showCurve, showLanding: hidden || landingInView, span, y: detailStart === null ? null : detailStart + index * 15 }];
   });
   if (!landings.length) return null;
   return <g pointerEvents="none">{landings.map(({ f, x2, hidden, showCurve, showLanding, span, y }) => {
      const active = fulfilmentMatches(f, target);
      const opacity = hot ? 0.95 : active ? 0.7 : allCurves ? 0.1 : 0.022;
      const parent = f.extends && landings.find(p => p.f.id === f.extends);
      const event = f.event && store.get(f.event);
      const label = txt(f.label, locale) || (event ? entryName(event, store, locale) : f.event ?? '—');
      return <g key={f.id}>
         {showCurve && <path data-window-connector={x2 > scale.mainEnd ? "" : undefined} d={curve(x, offsets.writingAxis + 3, x2, offsets.referredAxis - 7)} fill="none" stroke={color}
            strokeWidth={kindWidth[f.kind]} strokeDasharray={f.kind === 'type' ? '4 3' : undefined} opacity={opacity} />}
         {showLanding && <g opacity={hot || active ? 1 : 0.28}><Glyph x={x2} y={offsets.referredAxis} kind={f.kind} color={color} /></g>}
         {(showLanding || span) && y !== null && <g>
            {span && span.x2 > span.x1 && <g stroke={color} strokeWidth={4}>
               {span.x1 <= scale.mainEnd && span.x2 >= scale.gapEnd && f.zoneEnd ? <>
                  <path d={`M${span.x1} ${y}H${scale.mainEnd}M${scale.gapEnd} ${y}H${span.x2}`} />
                  <path d={`M${scale.mainEnd} ${y}H${scale.gapEnd}`} strokeDasharray="2 3" strokeWidth={1.6} />
               </> : <path d={`M${span.x1} ${y}H${span.x2}`} />}</g>}
            {parent && parent.y !== null && <path d={`M${parent.x2} ${parent.y + 5}V${y - 4}H${x2 + (x2 < parent.x2 ? 7 : -7)}`}
               fill="none" stroke="var(--ink-2)" markerEnd={marker} />}
            {showLanding && <Glyph x={x2} y={y} kind={f.kind} color={color} />}
            <text x={x2 + (x2 > W - 320 ? -9 : 9)} y={y + 4} textAnchor={x2 > W - 320 ? 'end' : 'start'}>
               {hidden && '→ '}{label} · {t(`timeline.fulfilment.${f.kind}`)} · {f.future ? t('timeline.year.future') : formatDated(f.when, locale)}
               {hidden && ' ' + t('timeline.main.hidden')}</text></g>}
      </g>;
   })}</g>;
}

function YearLineControls({ line, scale, store, window }: {
   line: ReturnType<typeof useYearLine>; scale: TimeScale; store: TimelineStore; window: MainWindow;
}): React.ReactElement {
   const t = useT(), locale = useLocale();
   const axis = store.core().axis;
   const lo = window?.[0] ?? axis.start, hi = Math.min(window?.[1] ?? axis.end, axis.end);
   const modern = scale.zoneOpen('modern') && axis.zones.find(z => z.id === 'modern');
   // Consecutive slider positions skip the break between the biblical and modern axes.
   const skipped = modern ? modern.from! - hi - 1 : 0;
   const max = modern ? modern.to! - skipped : hi;
   const inView = line.year !== null && scale.visible(line.year, line.year);
   const year = (line.pinned || inView) && line.year !== null ? line.year : lo;
   const outside = line.pinned && !inView;
   const formatted = formatYear(year, locale);
   const valueText = outside ? t('timeline.main.yearOutsideWindow', { year: formatted }) : formatted;
   return <div className="main-row">
      <label>{t('timeline.yearLine.label')} <input type="range" min={outside ? year : lo} max={outside ? year : max}
         value={!outside && year > hi ? year - skipped : year} aria-valuetext={valueText} disabled={line.pinned}
         onFocus={() => line.onMove(year)} onChange={e => {
            const position = e.currentTarget.valueAsNumber;
            line.onMove(position > hi ? position + skipped : position);
         }} /></label>
      <button type="button" className="main-mini" onClick={() => line.pinned ? line.release() : line.onClick(year)}>
         {t(line.pinned ? 'timeline.main.releaseYear' : 'timeline.main.pinYear')}</button>
      <output>{outside && valueText}</output>
   </div>;
}

type Range = [ number, number ];
/**
 * The period strip with the chart's visible range (4.3). The range lives here, not in MainChart, so scrolling the chart
 * re-renders only the strip.
 */
function VisibleStrip({ sink, ...props }: Omit<PeriodStripProps, 'visible'> & { sink: RefObject<((range: Range | null) => void) | null> }): React.ReactElement {
   const [ visible, setVisible ] = useState<Range | null>(null);
   useLayoutEffect(() => {
      sink.current = setVisible;
      return () => { sink.current = null; };
   }, [ sink ]);
   return <PeriodStrip {...props} visible={visible} />;
}

export function MainChart(props: MainChartProps): React.ReactElement {
   const { store, lanes, window, widths, options, pins, target, focus, onYearNote } = props;
   const t = useT(), locale = useLocale();
   const narrow = useTimelineNarrow();
   const chart = useChartScroll(), host = chart.host;
   const visibleSink = useRef<((range: Range | null) => void) | null>(null);
   const id = useId(), marker = `url(#${id})`;
   const minor = !!window && window[1] - window[0] <= 300;
   const peopleFile = useEnsureMinor(store, 'people', minor), eventsFile = useEnsureMinor(store, 'events', minor);
   const scale = useMemo(() => mainScale(store, window, widths),
      [store, window?.[0], window?.[1], widths.gap, widths.modern, widths.future]);
   const line = useYearLine({ enabled: options.yearLine, yearAt: year => year });
   function pointerYear(clientX: number) {
      const x = localX(clientX);
      const year = scale.invert(x);
      return year === null ? null : snapYear(year, Math.abs((scale.invert(x + 1) ?? year) - year));
   }
   const year = line.year;
   useTimeChartWheel(host, (factor, fraction) => props.onWindow(zoomWindow(window, factor,
      scale.invert(Math.min(scale.mainEnd, Math.max(scale.mainStart, fraction * W))) ?? undefined)));
   const resizing = useRef(false);
   const markRoot = useRef<SVGGElement>(null), curveRoot = useRef<SVGGElement>(null);
   const pinchCanvas = useRef<HTMLCanvasElement>(null);
   const pinchDrawing = useRef<ReturnType<typeof mainPinchDrawing>>(null);
   // Keep the laid-out chart in place during the pinch. Only release builds the exact window.
   const gesture = useWindowGesture(chart, { scale, width: W, window, bounds: WINDOW_BOUNDS,
      onStart: () => { pinchDrawing.current = null; },
      onPinchFrame(ratio, shift) {
         const canvas = pinchCanvas.current, root = markRoot.current, el = host.current;
         if (!el) return;
         pinchDrawing.current ??= mainPinchDrawing(el, canvas, root, W, referredAxis + 5, scale.mainStart, scale.mainEnd);
         pinchDrawing.current?.draw(ratio, shift);
      },
      onPinchEnd() {
         pinchDrawing.current?.clear();
         pinchDrawing.current = null;
      },
      onWindow: props.onWindow, canPan: () => !resizing.current }, narrow);
   const hover = useHoverCard<{ name: string; date: string }>();
   // Removing a hovered SVG node during zoom does not dispatch mouseleave.
   useEffect(() => { hover.leave(); }, [scale, lanes, props.book, store]);
   function localX(clientX: number) {
      const box = host.current!.getBoundingClientRect();
      return (clientX - box.left) * W / (box.width || W);
   }
   const dragged = gesture.dragged, dragging = gesture.dragging;
   function pick(next: Target | null) {
      if (dragged()) return;
      const same = formatTarget(next) === formatTarget(target);
      // When narrow a second tap on the selected entry reopens its sheet instead of clearing it (as Map does).
      if (same && next && 'id' in next && props.onReselect) props.onReselect(next.id);
      else props.onTarget(same ? null : next);
   }
   function entryHit(kind: 'event' | 'person' | 'group', key: string, name: string, date: string) {
      return { className: 'main-hit', onPointerEnter(e: React.PointerEvent) {
         if (e.buttons || dragging()) return;
         const box = host.current!.getBoundingClientRect();
         hover.enter({ name, date }, e.clientX - box.left, e.clientY - box.top, e.pointerType);
      }, onPointerLeave: hover.leave, onClick(e: React.MouseEvent) { e.stopPropagation(); hover.click(); pick({ kind, id: key }); } };
   }
   function chapterHit(key: string, resolve = false) {
      // A touch "hover" would move the focus to the chapter before the tap pins it: only mouse and pen hover.
      return { className: 'main-hit', onPointerEnter: (e: React.PointerEvent) => { if (e.pointerType !== 'touch' && !e.buttons && !dragging()) props.onHover(key); },
         onPointerLeave: (e: React.PointerEvent) => { if (e.pointerType !== 'touch' && !e.buttons) props.onHover(null); },
         onClick(e: React.MouseEvent) {
            e.stopPropagation();
            if (dragged()) return;
            const near = resolve ? chaptersNear(e) : null;
            if (near?.length) props.onChapters!(near);
            else props.onPin(key);
         } };
   }
   const chapters = useMemo(() => store.chapters().filter(c => !props.book || c.book === props.book), [store, props.book]);
   const focused = store.chapters().find(c => c.id === focus);
   const focusProps = focused?.prophecies ?? [];
   const detailRows = store.prophecies().filter(p => focusProps.includes(p.id)).reduce((n, p) => n + p.fulfilments.length, 0);
   const offsets = useMemo(() => laneOffsets(lanes, detailRows), [lanes, detailRows]);
   const { height, writingAxis, referredAxis } = offsets;
   const { marks, cell, numbered } = useMemo(() => chapterMarks(chapters, scale, !!window), [chapters, scale, !!window]);
   const markById = useMemo(() => new Map(marks.map(m => [m.chapter.id, m])), [marks]);
   const hasRightMarks = useMemo(() => marks.some(m => m.x > scale.mainEnd), [marks, scale.mainEnd]);
   /**
    * The chapter marks a tap touches (narrow, design 1.2): those whose glyph is within TAP_RADIUS screen px, nearest
    * first; a tap inside a numbered mark is that mark alone. Null for a keyboard or synthetic click (no position).
    */
   function chaptersNear(e: React.MouseEvent): string[] | null {
      if (!props.onChapters || !e.detail || !lanes.has('writing')) return null;
      const box = host.current!.getBoundingClientRect(), unit = (box.width || W) / W;
      const px = (e.clientX - box.left) / unit, py = (e.clientY - box.top) / unit;
      const near = marks.flatMap(({ chapter, x, row }) => {
         const y = writingAxis - 8 - (row + 0.5) * cell, r = cell * 0.41;
         const d = Math.hypot(Math.max(0, Math.abs(px - x) - r), Math.max(0, Math.abs(py - y) - r)) * unit;
         const inside = Math.abs(px - x) <= cell / 2 && Math.abs(py - y) <= cell / 2;
         return d <= TAP_RADIUS ? [{ id: chapter.id, d, inside }] : [];
      }).sort((a, b) => a.d - b.d);
      const direct = numbered && near.find(m => m.inside);
      return direct ? [direct.id] : near.slice(0, TAP_LIST_MAX).map(m => m.id);
   }
   const hot = new Set<string>();
   const selected = target && 'id' in target ? target.id : null;
   for (const c of store.chapters()) if (c.id === focus || pins.includes(c.id)) {
      [...c.writers, ...c.prophecies].forEach(id => hot.add(id));
      for (const r of c.refersTo ?? []) {
         if (r.target === 'person') hot.add(r.person);
         if (r.target === 'event') hot.add(r.event);
      }
   }
   const peopleHot = new Set(hot);
   if (target?.kind === 'person') peopleHot.add(target.id);
   const events = store.events().filter(e => e.kind === 'event' && (minor || e.importance !== 'minor'));
   const bible = lanes.has('events') ? eventRows(events.filter(e => e.scope === 'bible'), scale, locale, hot, selected, 6) : [];
   const world = lanes.has('world') ? eventRows(events.filter(e => e.scope === 'world'), scale, locale, hot, selected, 3) : [];
   const people = lanes.has('people') ? packPeople(store.people().filter(p => minor || p.importance !== 'minor'), scale, { hot: peopleHot, maxRows: 6, locale }) : [];
   const powers = lanes.has('world') ? store.core().groups.flatMap(group => {
      const span = group.scope === 'world' && pixels(group.when, scale);
      if (!span) return [];
      return [{ group, ...span }];
   }) : [];
   const yearX = year !== null && scale.visible(year, year) ? scale.x(year) : null;
   const alive = (lo: number | null, hi: number | null) => yearX !== null && year !== null && (lo ?? -Infinity) <= year && (hi ?? Infinity) >= year;
   const livePeople = new Set(people.filter(p => { const life = lifeExtent(p.person)!; return alive(life.lo, life.hi); }).map(p => p.person.id));
   const yearNote = yearX === null || year === null ? '' : t('timeline.main.yearLineNote', { year: formatYear(year, locale), count: livePeople.size });
   useEffect(() => { onYearNote?.(yearNote); }, [yearNote, onYearNote]);

   const ticks = useMemo(() => ticksFor(scale, locale), [scale, locale]);
   function selectAxis(x: number) {
      const notable = ticks.map(tick => tick.year);
      const dates = [...chapters.flatMap(c => (c.refersTo ?? []).map(r => r.at)), ...store.prophecies().flatMap(p => p.fulfilments.map(f => f.when))];
      for (const date of dates) {
         const { lo, hi } = whenBounds(date);
         if (lo !== null) notable.push(lo);
         if (hi !== null) notable.push(hi);
      }
      pick(axisTarget(x, scale, notable));
   }
   const handlers = useCommittedRef({ chapterHit });
   const curves = useMemo(() => lanes.has('writing') ? chapters.flatMap(ch => chapterCurves(ch, scale, {
      prophecyLane: lanes.has('prophecies'), hideLow: options.hideLow, edgeX: scale.end - 5,
   }).map(c => {
      const x1 = markById.get(ch.id)?.x ?? c.x1;
      return { ...c, x1, color: chapterColor(ch.book), d: c.hiddenZone ? null : curve(x1, writingAxis + 3, c.x2, referredAxis - 4) };
   })) : [], [chapters, lanes, scale, options.hideLow, markById, writingAxis, referredAxis]);
   const curveLayer = useMemo(() => <g ref={curveRoot} pointerEvents="none">{curves.map((c, i) => !c.hiddenZone &&
      <path key={c.chapter + '/' + i} data-main-curve={i} data-window-connector={c.x2 > scale.mainEnd ? "" : undefined}
         d={c.d ?? undefined} fill="none" stroke={c.color} opacity={(options.allCurves ? 0.1 : 0.022) * (c.lowConfidence ? 0.6 : 1)}
         strokeWidth={c.width} strokeDasharray={c.dash} />)}</g>, [curves, options.allCurves]);
   const curveMatches = useMemo(() => new Set(target ? curves.flatMap((c, i) => referenceMatches(c.item, target) ? [i] : []) : []), [curves, target]);
   const curvesByChapter = useMemo(() => {
      const index = new Map<string, number[]>();
      curves.forEach((c, i) => {
         const group = index.get(c.chapter);
         if (group) group.push(i);
         else index.set(c.chapter, [i]);
      });
      return index;
   }, [curves]);
   const litCurves = useMemo(() => [...new Set([focus, ...pins].flatMap(ch => curvesByChapter.get(ch) ?? []))]
      .sort((a, b) => a - b), [curvesByChapter, focus, pins]);
   const changedCurves = useRef(new Set<SVGPathElement>());
   useLayoutEffect(() => {
      const old = changedCurves.current, next = new Set<SVGPathElement>();
      for (const i of curveMatches) {
         const path = curveRoot.current?.querySelector<SVGPathElement>(`[data-main-curve="${i}"]`);
         if (!path) continue;
         path.style.opacity = String(0.7 * (curves[i].lowConfidence ? 0.6 : 1));
         next.add(path);
      }
      for (const i of litCurves) {
         const path = curveRoot.current?.querySelector<SVGPathElement>(`[data-main-curve="${i}"]`);
         if (path) { path.style.opacity = '0'; next.add(path); }
      }
      for (const path of old) if (!next.has(path)) path.style.removeProperty('opacity');
      changedCurves.current = next;
   }, [curveLayer, curves, curveMatches, litCurves]);

   const markLayer = useMemo(() => lanes.has('writing') && <g ref={markRoot} data-main-pinch-marks="">
      {marks.map(({ chapter: ch, x, row }) => {
         const y = writingAxis - 8 - (row + 0.5) * cell, r = cell * 0.41, color = chapterColor(ch.book);
         const opacity = ch.refersTo === null ? (numbered ? 0.5 : 0.2) : (numbered ? 0.82 : 0.36);
         const font = numbered ? chapterNumberFont(cell, ch.chapter, ch.writtenFrom === 'book') : null;
         return <g key={ch.id} data-chapter={ch.id} data-level="normal" className="main-hit"
            onPointerEnter={e => handlers.current.chapterHit(ch.id).onPointerEnter(e)}
            onPointerLeave={e => handlers.current.chapterHit(ch.id).onPointerLeave(e)}
            onClick={e => handlers.current.chapterHit(ch.id, true).onClick(e)}>
            {refersState(ch, store.set, ch.unverifiedLinks) === 'selfAnchored' && <g data-main-pinch-stem={writingAxis} stroke={color} opacity={opacity} fill="none" pointerEvents="none">
               <path d={`M${x} ${writingAxis}V${referredAxis}`} strokeDasharray="1 3" /><circle cx={x} cy={referredAxis} r={3} /></g>}
            <rect x={x-cell/2} y={y-cell/2} width={cell} height={cell} fill="transparent" />
            {ch.writtenFrom === 'book' ? <circle data-main-pinch-dot="" cx={x} cy={y} r={r*0.84} fill={color} opacity={opacity} /> :
               <rect data-main-pinch-dot="" x={x-r} y={y-r} width={r*2} height={r*2} fill={ch.writtenFrom === 'composed' ? 'none' : color}
                  stroke={color} strokeWidth={numbered ? 1.6 : 1} opacity={opacity} />}
            {font !== null && <text className="main-number" x={x} y={y} textAnchor="middle" dominantBaseline="central"
               style={{ fontSize: font, fill: ch.writtenFrom === 'composed' ? 'var(--ink)' : 'var(--bg)' }}>{ch.chapter}</text>}
         </g>;
      })}
   </g>, [marks, cell, numbered, lanes, writingAxis, referredAxis, store, handlers]);
   const markMatches = useMemo(() => target ? marks.filter(({ chapter }) =>
      chapter.refersTo?.some(r => referenceMatches(r, target))).map(m => m.chapter.id) : [], [marks, target]);
   const activeMarks = useMemo(() => {
      const active = new Map(markMatches.map(id => [id, 'match']));
      for (const pin of pins) active.set(pin, 'pinned');
      active.set(focus, 'focus');
      return active;
   }, [markMatches, pins, focus]);
   const changedMarks = useRef(new Set<SVGGElement>());
   useLayoutEffect(() => {
      const next = new Set<SVGGElement>();
      for (const [id, level] of activeMarks) {
         const node = markRoot.current?.querySelector<SVGGElement>(`[data-chapter=${JSON.stringify(id)}]`);
         if (!node) continue;
         node.dataset.level = level;
         for (const child of node.querySelectorAll<SVGElement>(':scope > [opacity]')) child.style.opacity = '1';
         next.add(node);
      }
      for (const node of changedMarks.current) if (!next.has(node)) {
         node.dataset.level = 'normal';
         for (const child of node.querySelectorAll<SVGElement>(':scope > [opacity]')) child.style.removeProperty('opacity');
      }
      changedMarks.current = next;
   }, [markLayer, activeMarks]);
   // The fixed-zone <use> copy cannot inherit selectors targeting text inside .main-drawing.
   const bookLayer = useMemo(() => lanes.has('writing') && bookLabels(marks, cell, !!window, writingAxis, store, locale).map(b =>
      <text key={b.book+'/'+b.x} className="main-book-label" x={b.x} y={b.y} textAnchor="middle" style={{ fill: chapterColor(b.book), fontSize: 'var(--text-2xs)', paintOrder: 'stroke',
         stroke: 'var(--bg-sunken)', strokeWidth: 3, strokeLinejoin: 'round' }} pointerEvents="none">{b.label}</text>),
   [lanes, marks, cell, !!window, writingAxis, store, locale]);
   const dateRows = createRowPacker(), nameRows = createRowPacker(), modeRows = createRowPacker();
   const targetEvents = new Map([...bible.filter(e => e.label).map(e => [e.event.id, offsets.events! + 22 + e.row * 15] as const),
      ...world.filter(e => e.label).map(e => [e.event.id, offsets.world! + 40 + e.row * 13] as const)]);
   let nextDetail = (offsets.fulfilments ?? 0) + 22;
   const summary = t('timeline.main.takeaway', { chapter: chapterName(focus, store, locale), date: formatDated(focused?.written ?? null, locale),
      count: focused?.refersTo?.length ?? 0, forward: focused?.refersTo?.filter(r => r.forward).length ?? 0 });
   const segments = useMemo(() => buildPeriodSegments(store.eras(), locale), [store, store.version, locale]);
   const chapterRows = useCallback(() => [...marks.map(m => m.chapter), ...chapters.filter(c => !c.written)].flatMap(ch => {
      const base = { chapter: chapterName(ch.id, store, locale), written: ch.written ? formatDated(ch.written, locale) : t('timeline.main.dateNotVerified') };
      const state = refersState(ch, store.set, ch.unverifiedLinks);
      if (state !== 'items') return [{ ...base, name: t(`timeline.refers.${state}`), mode: '', date: '' }];
      return ch.refersTo!.map(r => ({ ...base, ...referenceText(r, store, locale) }));
   }), [marks, chapters, store, store.version, locale, t]);
   // Show the selected chapter (4.2, 5.8): on load and when another chapter is pinned. Hover does not move the chart.
   const revealed = pins.at(-1) ?? focus;
   const revealX = markById.get(revealed)?.x ?? null;
   const revealKey = pins.at(-1) ?? null;
   useEffect(() => {
      if (narrow && revealX !== null) chart.api.current?.reveal(revealX);
      // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new selection (or the switch to narrow) moves the chart
   }, [ revealKey, narrow ]);
   useLayoutEffect(() => {
      if (props.regionRef) props.regionRef.current = chart.api.current?.scroller ?? null;
   });
   const pills: { lane: MainLane | 'fulfilments'; y: number }[] = [
      ...(lanes.has('writing') ? [{ lane: 'writing' as const, y: 40 }] : []),
      ...(lanes.has('prophecies') ? [{ lane: 'prophecies' as const, y: 58 }] : []),
      ...(['events', 'people', 'world', 'fulfilments'] as const).flatMap(lane => offsets[lane] === null ? [] : [{ lane, y: offsets[lane]! + 4 }]),
   ];
   const axis = store.core().axis;
   const drawn: Range = window ?? [ axis.start, axis.end ];
   function renderEvent(item: typeof bible[number], y: number) {
      const { event, x1, x2, name, label } = item, color = paletteVar(event.color);
      const { lo, hi } = whenBounds(event.when);
      const tolerance = yearX === null || year === null ? 0 : Math.max(0.5,
         Math.abs((scale.invert(yearX + 2) ?? year) - (scale.invert(yearX - 2) ?? year)) / 2);
      const live = alive(lo === null ? null : lo - tolerance, hi === null ? null : hi + tolerance), lit = hot.has(event.id), isSelected = selected === event.id;
      const r = lit || live ? 4.2 : event.importance === 'major' ? 3.9 : 3.3;
      return <g key={event.id} {...entryHit('event', event.id, name, formatDated(event.when, locale))}>
         <rect x={x1 - 6} y={y-7} width={Math.max(14, x2-x1 + 12 + (label ? textWidth(name) + 3 : 0))} height={14}
            fill={isSelected ? 'var(--select-soft)' : 'transparent'} stroke={isSelected ? 'var(--gilt)' : 'none'} rx={3} />
         {lit && <path data-main-pinch-glyph="" d={diamond(x1, y, r+2.6)} stroke="var(--gilt)" fill="none" />}
         {x2 > x1 + 1 ? <rect x={x1} y={y-2.5} width={x2-x1} height={live ? 7 : 5} rx={2} fill={color} />
            : <path data-main-pinch-glyph="" d={diamond(x1, y, r)} fill={color} />}
         {label && <text x={x2+8} y={y+4} style={{ fill: `color-mix(in oklab, ${color} 48%, var(--ink))`, fontWeight: live || lit ? 700 : 500 }}>{name}</text>}
      </g>;
   }
   return <>
      {[peopleFile, eventsFile].map((file, i) => file.status === 'error' && <ErrorState key={i} title={t('timeline.error.title')} error={file.error} onRetry={file.retry} />)}
      {options.yearLine && <YearLineControls {...{ line, scale, store, window }} />}
      <VisibleStrip sink={visibleSink} segments={segments} window={window} onWindow={props.onWindow} yearMark={year} />
      <ChartScroll ref={chart.api} width={W} label={t('timeline.view.main.title')} scale={scale} window={drawn}
         onVisible={range => visibleSink.current?.(range)} hostProps={{ className: 'main-drawing',
            onPointerDownCapture: e => { resizing.current = e.target instanceof Element && !!e.target.closest('.tl-zone-handle'); },
            onMouseLeave: () => { hover.leave(); line.onLeave(); } }}>
         <svg viewBox={`0 0 ${W} ${height}`} role="img" aria-label={summary}
            onMouseMove={e => {
               if (!options.yearLine || e.buttons || dragging()) return;
               const year = pointerYear(e.clientX);
               if (year === null) line.onLeave();
               else line.onMove(year);
            }}
            onClick={e => {
               if (dragged()) return;
               hover.click();
               // Narrow: a tap that misses every mark by a little still reaches the nearest chapter (1.2).
               const near = options.yearLine ? null : chaptersNear(e);
               if (near?.length) props.onChapters!(near);
               else if (options.yearLine) {
                  const year = pointerYear(e.clientX);
                  if (year === null) line.release();
                  else line.onClick(year);
               } else if (props.onClear) props.onClear();
               else { pins.forEach(props.onPin); props.onTarget(null); props.onHover(null); }
            }}>
            <defs><marker id={id} viewBox="0 0 8 8" refX={7} refY={4} markerWidth={6} markerHeight={6} orient="auto">
               <path d="M0 0L8 4L0 8Z" fill="context-stroke" /></marker></defs>
            <WindowTrack width={W} start={scale.mainStart} end={scale.mainEnd}>
               <Backdrop {...{ store, scale, offsets, ticks, widths }} />
            </WindowTrack>
            <Backdrop {...{ store, scale, offsets, ticks, widths }} fixed />
            <WindowTrack width={W} start={scale.mainStart} end={scale.mainEnd} keepRight>
               {curveLayer}
               {litCurves.map(i => {
                  const c = curves[i], isFocus = c.chapter === focus;
                  const opacity = 0.95 * (c.lowConfidence ? 0.6 : 1);
                  const { name, date, mode, direction } = referenceText(c.item, store, locale);
                  const showLanding = c.hiddenZone || c.item.target === 'future' || visible(c.item.at, scale);
                  const span = isFocus && c.item.at && isSpan(c.item.at) ? pixels(c.item.at, scale) : null;
                  const eventY = c.item.target === 'event' ? targetEvents.get(c.item.event) : undefined;
                  const nameLabel = c.hiddenZone ? '→ ' + name + ' ' + t('timeline.main.hidden') : name;
                  const dx = Math.max(34, Math.min(W - textWidth(nameLabel) - 5, c.x2 + 5));
                  const nameRow = showLanding && !eventY ? nameRows.place(dx, dx + textWidth(nameLabel), 2, 3) : -1;
                  const dateX = Math.min(W - textWidth(date)/2 - 2, Math.max(textWidth(date)/2, c.x2));
                  const dateRow = showLanding && !c.hiddenZone && c.item.target !== 'future' ? dateRows.place(dateX-textWidth(date)/2, dateX+textWidth(date)/2, 4, 3) : -1;
                  const middle = (c.x1 + c.x2)/2, modeWidth = textWidth(mode) + 12;
                  return <g key={c.chapter + '/' + i} pointerEvents="none">
                     <path data-window-connector={c.x2 > scale.mainEnd ? "" : undefined} d={c.d ?? curve(c.x1, writingAxis + 3, c.x2, referredAxis - 4)} stroke={c.color} fill="none" opacity={opacity}
                        strokeWidth={c.width} strokeDasharray={c.dash} markerEnd={marker} />
                     {span && <path d={`M${span.x1} ${referredAxis}H${span.x2}`} stroke="var(--gilt)" strokeWidth={4} />}
                     {isFocus && options.arrowLabels && Math.abs(c.x1-c.x2) > modeWidth && modeRows.place(middle-modeWidth/2, middle+modeWidth/2, 1) >= 0 &&
                        <text x={middle} y={(writingAxis+referredAxis)/2} textAnchor="middle">{c.forward ? mode+' '+direction : direction+' '+mode}</text>}
                     {dateRow >= 0 && <text x={dateX} y={referredAxis-21-dateRow*14} textAnchor="middle">{date}</text>}
                     {eventY && <path d={`M${c.x2} ${referredAxis+3}V${eventY-7}`} stroke="var(--gilt)" strokeDasharray="1 3" />}
                     {nameRow >= 0 && <><path d={`M${c.x2} ${referredAxis}L${dx} ${offsets.names+nameRow*14-4}`} stroke={c.color} />
                        <text x={dx} y={offsets.names+nameRow*14}>{nameLabel}</text></>}
                  </g>;
               })}
               {lanes.has('prophecies') && store.prophecies().map(p => {
                  const entry = store.get(p.chapters[0]);
                  if (entry?.kind !== 'chapter' || !entry.row.written || (props.book && entry.row.book !== props.book)) return null;
                  const mark = markById.get(entry.row.id);
                  const written = whenMid(entry.row.written);
                  const x = mark?.x ?? (written === null ? null : clippedX(written, scale));
                  if (x === null) return null;
                  const detailStart = focusProps.includes(p.id) ? nextDetail : null;
                  if (detailStart !== null) nextDetail += p.fulfilments.length * 15;
                  const lit = hot.has(p.id);
                  const match = p.fulfilments.some(f => fulfilmentMatches(f, target));
                  return <Fragment key={p.id}><ProphecyLines store={store} prop={p} chapter={entry.row} hot={lit} {...{ x, scale, offsets, detailStart, target, marker }}
                     allCurves={options.allCurves} hideLow={options.hideLow} />
                     {mark && <g {...chapterHit(entry.row.id)}><rect x={x-6} y={56} width={12} height={12} fill="transparent" />
                        <path data-main-pinch-glyph="" d={diamond(x, 62, lit || match ? 5.5 : 4)} fill="var(--gilt)" opacity={lit || match ? 1 : 0.5} /></g>}</Fragment>;
               })}
            </WindowTrack>
            {lanes.has('writing') && <foreignObject className="main-pinch-canvas" width={W} height={referredAxis + 5}
               aria-hidden="true" pointerEvents="none">
               <canvas ref={pinchCanvas} style={{ width: W, height: referredAxis + 5 }} />
            </foreignObject>}
            <WindowTrack width={W} start={scale.mainStart} end={scale.mainEnd} keepRight={hasRightMarks}>
               {markLayer}
               {lanes.has('writing') && <g>{[...activeMarks].map(([chapterId, level]) => {
                  const mark = markById.get(chapterId);
                  if (!mark) return null;
                  const { x, row, chapter } = mark;
                  const y = writingAxis - 8 - (row + 0.5) * cell, r = cell * 0.41, pin = pins.indexOf(chapterId);
                  return <g key={chapterId} pointerEvents="stroke" {...chapterHit(chapterId, true)}>
                     {target && chapter.refersTo?.some(item => referenceMatches(item, target)) &&
                        <circle cx={x} cy={y} r={r+6} fill="none" stroke="var(--gilt)" strokeWidth={1.3} />}
                     {pin >= 0 && <circle cx={x} cy={y} r={r+4} fill="none" stroke={pinColors[pin]} strokeWidth={1.6} />}
                     {level === 'focus' && <circle cx={x} cy={y} r={r+2} fill="none" stroke="var(--select)" strokeWidth={1.6} />}
                  </g>;
               })}</g>}
               {bookLayer}
               <rect data-axis-hit="" className="main-hit" x={scale.mainStart} y={referredAxis-12} width={scale.end-scale.mainStart}
                  height={26} fill="transparent" onClick={e => { e.stopPropagation(); selectAxis(localX(e.clientX)); }} />
            </WindowTrack>
            <WindowTrack width={W} start={scale.mainStart} end={scale.mainEnd} keepRight>
               {bible.map(e => renderEvent(e, offsets.events! + 22 + e.row*15))}
               {people.map(p => {
                  const y = offsets.people! + 30 + p.row*23, lit = peopleHot.has(p.person.id), live = livePeople.has(p.person.id);
                  const color = lit ? 'var(--gilt)' : paletteVar(p.person.color), name = txt(p.person.name, locale);
                  return <g key={p.person.id} {...entryHit('person', p.person.id, name, formatDated({ from: p.person.born, to: p.person.died }, locale))}>
                     {selected === p.person.id && <rect x={p.x1 - 4} y={y - 18} width={Math.max(p.x2 - p.x1, textWidth(name)) + 8}
                        height={24} rx={3} fill="var(--select-soft)" stroke="var(--select)" />}
                     <text x={p.x1} y={y-6} style={{ fontWeight: live || lit ? 700 : 500 }}>{name}</text>
                     <LifeBar {...p} x2={Math.max(p.x1+3,p.x2)} y={y} height={live ? 6 : 4} color={color} opacity={lit || live ? 1 : 0.62} />
                  </g>;
               })}
               {powers.map(({ group, x1, x2 }) => {
                  const name = txt(group.name, locale), color = paletteVar(group.color), y = offsets.world! + 12;
                  const max = Math.floor((x2-x1-4)/6);
                  return <g key={group.id} {...entryHit('group', group.id, name, formatDated(group.when,locale))}>
                     <rect x={x1} y={y} width={Math.max(2,x2-x1)} height={16} fill={color} fillOpacity={0.26}
                        stroke={selected === group.id ? 'var(--select)' : color} /><text x={x1+2} y={y+12}>{name.length <= max ? name : max > 0 ? name.slice(0,max-1)+'…' : ''}</text>
                  </g>;
               })}
               {world.map(e => renderEvent(e, offsets.world! + 40 + e.row*13))}
            </WindowTrack>
            {lanes.has('writing') && <Pill y={40}>{t('timeline.main.pill.writing')}</Pill>}
            {lanes.has('prophecies') && <Pill y={58}>{t('timeline.main.pill.prophecies')}</Pill>}
            {(['events','people','world','fulfilments'] as const).map(lane => offsets[lane] !== null &&
               <Pill key={lane} y={offsets[lane]+4}>{t(`timeline.main.pill.${lane}`)}</Pill>)}
            {yearX !== null && year !== null && <YearFlag x={yearX} year={year} pinned={line.pinned} height={height} viewWidth={W} />}
            <g onClick={e => e.stopPropagation()} onPointerDown={e => e.stopPropagation()}>
               <ZoneHandles handles={[
                  ...(widths.modern ? [{ zone: 'gap' as const, x: scale.mainEnd, width: widths.gap, min: 20, max: 96, def: 52, snap: 12 }] : []),
                  { zone: 'modern', x: scale.gapEnd, width: widths.modern, min: 44, max: 340, def: 160, snap: 26 },
                  { zone: 'future', x: scale.modernEnd, width: widths.future, min: 44, max: 260, def: 140, snap: 26 },
               ]} viewWidth={W} top={writingAxis === 30 ? 27 : writingAxis + 10} bottom={referredAxis - 16} height={height} onChange={props.onZone} />
            </g>
         </svg>
         <div className="tl-lane-labels">{pills.map(({ lane, y }) =>
            <span key={lane} className="tl-lane-label" aria-hidden="true" style={laneLabelStyle(y - 10, W)}>{t(`timeline.main.pill.${lane}`)}</span>)}</div>
         {hover.card && <HoverCard {...hover.card} viewWidth={host.current?.clientWidth || W} viewHeight={host.current?.clientHeight || height}>
            <strong>{hover.card.item.name}</strong><span>{hover.card.item.date}</span><small>{t('timeline.main.hoverHint')}</small>
         </HoverCard>}
      </ChartScroll>
      {props.below}
      <LegendDisclosure>
         <DotLegend title={t('timeline.legend.lands')} items={landLegend(store.core(), locale)} />
         <div className="main-legend"><span className="main-gold">{t('timeline.main.goldRing')}</span>
            {(['marks','back','forward','isEvent','glyphs'] as const).map(key => <span key={key}>{t(`timeline.main.legend.${key}`)}</span>)}</div>
         <DotLegend title={t('timeline.legend.sections')} items={sectionLegend(t)} />
         <div className="main-legend"><svg aria-hidden="true" width={52} height={14}><LifeBar x1={20} x2={47} y={7} height={4} color="var(--ink-2)" bornKnown={false} diedKnown /></svg>
            {t('timeline.legend.uncertain')}</div>
      </LegendDisclosure>
      <ChartTable caption={t('timeline.table.caption', { window: windowLabel(window, locale) })} rows={chapterRows}
         columns={[{ key: 'chapter', label: t('timeline.kind.chapter') }, { key: 'written', label: t('timeline.entry.written') },
            { key: 'name', label: t('timeline.main.refersTo') }, { key: 'mode', label: t('timeline.main.mode') }, { key: 'date', label: t('timeline.main.landing') }]} />
   </>;
}
