import { Fragment, memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { ErrorState } from '../../../components/ErrorState';
import { translate, useLocale, useT, type Locale } from '../../../i18n';
import type { Chapter, Fulfilment, Prophecy, TimelineEvent } from '../../../timeline/contract';
import type { TimelineStore } from '../../../timeline/data/store';
import { useEnsureMinor } from '../../../timeline/data/hooks';
import { bookTextColor, chapterColor, paletteVar } from '../../../timeline/format/colors';
import { countYears, formatDated, formatYear, isSpan, whenBounds, whenMid } from '../../../timeline/format/dates';
import { chapterName, entryName, refersState } from '../../../timeline/format/entries';
import { txt } from '../../../timeline/format/text';
import { blockNumberFonts, createLabelBoxes, createRowPacker, textWidth } from '../../../timeline/scale/packing';
import { buildPeriodSegments, laterSegments } from '../../../timeline/scale/periods';
import type { Tick, TimeScale, ZoneWidths } from '../../../timeline/scale/timeScale';
import { sharedEraLabels } from '../../../timeline/scale/eraLabels';
import { axisFill, labelBox, notableFromCounts, type NotableYear } from '../../../timeline/scale/ticks';
import { ALL_YEARS, boundsFrom, goesLater, includeWindowYear, LATER_YEARS, SKIPPED_YEARS, WINDOW_BOUNDS, windowLabel, zoomWindow } from '../../../timeline/scale/windows';
import { isText, onShortAxis } from '../../../timeline/weight';
import { ChartScroll, laneLabelStyle, useChartLaneLabel, useChartRoom, useChartScroll, useDrawnWidth, useKeepChartMark } from '../../../timeline/ui/ChartScroll';
import { ChartTable } from '../../../timeline/ui/ChartTable';
import { DotLegend, LegendDisclosure, landLegend, sectionLegend } from '../../../timeline/ui/DotLegend';
import { EventSummary } from '../../../timeline/ui/EventSummary';
import { ChartCard, markAnchor, useChartCard, useChartPointer } from '../../../timeline/ui/ChartCard';
import { LifeBar } from '../../../timeline/ui/LifeBar';
import { useLiveWindow } from '../../../timeline/ui/liveWindow';
import { PeriodStrip, type PeriodStripProps } from '../../../timeline/ui/PeriodStrip';
import { diamond, TextMark, textShape } from '../../../timeline/ui/TextMark';
import { useTimelineNarrow, useTimelineScroll } from '../../../timeline/ui/TimelineFilters';
import { YEAR_FLAG_HIT_CLASS, YearFlag, YearReadout, useYearFlagCaption } from '../../../timeline/ui/YearFlag';
import { CloseYears } from '../../../timeline/ui/CloseYears';
import { GapHatch } from '../../../timeline/ui/GapHatch';
import { ZoneHandles } from '../../../timeline/ui/ZoneHandles';
import { useCommittedRef } from '../../../timeline/ui/useCommittedRef';
import { WindowTrack } from '../../../timeline/ui/WindowTrack';
import { useWindowGesture } from '../../../timeline/ui/useWindowGesture';
import { useTimeChartWheel } from '../../../timeline/ui/wheel';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { snapYear, useYearLine } from '../../../timeline/ui/yearLine';
import { addLit, braidCurve as curve, drawnLane, AXIS_FONT, AXIS_TICK_GAP, PLATE_GAP, axisPlateY, axisCounts, drawnZoneWidths, mainZoneFactor, MAIN_WIDTH, axisSelection, layoutAxis, PLATE_HEIGHT, PLATE_ROW_PX, rangeText, bandNames, bookLabels, reserveMarks, CHAPTER_LABEL_FONT, COMPACT_HEIGHT, markRadius, chapterCurves, chapterLabels, chapterMarks, clippedX,
   eraPixels, eventItem, eventRows, eventYears, flagExtent, isLater, laneOffsets, laterRows, LATER_WORLD_ROWS, laterOffsets, reservedDetailRows, lifeExtent, mainScale, markY, namesUnderFlag, packPeople, personItem, pinColors, pixels, restingLabels, selectedAxisYears, splitCurve,
   textRowAt, textRowCount, textRows, textY, visible, WORLD_ROWS, type AxisLayout, type AxisTick, type BandName, type ChapterLabel, type EventRow, type LaneItem, type MainLane, type MainWindow, type LaneOffsets, type PeopleRow } from './mainLayout';
import { FoundCurves, OpenYearsButton, TextLegend } from './LaterMarks';
import type { MainOptions } from './MainControls';
import { formatTarget, fulfilmentMatches, referenceMatches, referenceText, type Target } from './whoSpeaks';
import type { mainPinchDrawing } from './mainPinch';
import './main.css';

export interface MainChartProps {
   store: TimelineStore; lanes: ReadonlySet<MainLane>; window: MainWindow; widths: ZoneWidths; options: MainOptions;
   /** `focus`: null when the years on screen have no chapters (the ones after the Bible's time). */
   pins: readonly string[]; focus: string | null; resting?: string; target: Target | null; book?: number | null;
   onHover(chapterId: string | null): void; onPin(chapterId: string): void; onTarget(target: Target | null, tap?: boolean): void;
   /** A new window; `kind` 'zoom' for the zoom buttons, Ctrl + wheel and a pinch, which keep the chapter (final audit I-1). */
   onWindow(window: MainWindow, kind?: 'pan' | 'zoom'): void; onCloseYears(): void; onZone(zone: keyof ZoneWidths, width: number): void;
   onClear?(): void; onYearNote?(note: string): void;
   /**
    * Narrow: a tap in the writing lane resolves to the chapter marks within `TAP_RADIUS` screen px of the finger,
    * nearest first. One mark is a pick; several open a list. Without it a tap pins the mark it lands on.
    */
   onChapters?(ids: string[]): void;
   /** Rendered right under the chart (the zoom bar when narrow, design 4.6; the pins and who speaks of the selection). */
   below?: React.ReactNode;
   /** Set to the chart's scroll region, where focus returns when a selection sheet closes (1.9). */
   regionRef?: RefObject<HTMLElement | null>;
   /** Filled in with the zoom buttons' action: zoom around what is on screen (final audit I-1). */
   zoomSink?: ZoomSink;
}
/** The zoom bar's way into the chart, which knows what is on screen (as NoteSink, no re-render of the view). */
export interface ZoomSink { zoom: ((factor: number) => void) | null }

/** Screen px around a tap that count as touching a chapter mark (design 1.2: half of a 44px target). */
export const TAP_RADIUS = 22;
/** Most marks a tap list offers (the nearest ones); a denser cluster asks for zoom. */
const TAP_LIST_MAX = 12;
/** The side zones of the opened years: none, they have the whole width. */
const NO_ZONES: ZoneWidths = { gap: 0, modern: 0, future: 0 };
/** In the modern era the three years every reader knows get labels first, before the years data makes busy. */
const MODERN: readonly NotableYear[] = [1914, 1945, 2000].map(year => ({ year, weight: 1e6 }));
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
/** The modern era's years, grouped also in Italian ("1.770 anni", as the prototype). */
function gapYears(store: TimelineStore, locale: Locale): string {
   const axis = store.core().axis, modern = axis.zones.find(zone => zone.id === 'modern');
   const years = (modern?.from ?? axis.end) - axis.end;
   return translate(locale, 'timeline.main.gapYears', { years: years.toLocaleString(locale === 'it' ? 'it-IT' : 'en-US',
      { useGrouping: 'always' } as unknown as Intl.NumberFormatOptions) });
}
/** Our time on the opened axis. */
function modernSpan(store: TimelineStore, scale: TimeScale): { x1: number; x2: number } | null {
   const modern = store.core().axis.zones.find(zone => zone.id === 'modern');
   return modern?.from != null && scale.visible(modern.from, modern.to) ? { x1: clippedX(modern.from, scale)!, x2: scale.mainEnd } : null;
}
function Zigzag({ x, y }: { x: number; y: number }): React.ReactElement {
   return <path d={`M${x} ${y-7}l-2.5 2.33l5 4.67l-5 4.67l2.5 2.33`} fill="none" stroke="var(--line-strong)" />;
}
/** The middle of the opened years that are in view, where their way back stands; the start of the chart when none is. */
function closeAt(window: Range, scale: TimeScale): number {
   const lo = Math.max(window[0], SKIPPED_YEARS[0]), hi = Math.min(window[1], SKIPPED_YEARS[1]);
   return lo < hi ? ((scale.x(lo) ?? scale.mainStart) + (scale.x(hi) ?? scale.mainEnd)) / 2 : scale.mainStart;
}
/**
 * Era bands, zone bands, the two axes with their ticks and gridlines. The main-zone copy (`fixed` false) moves with a
 * drag; the fixed copy holds the gap, modern and future zones. `names` are placed once for both copies (M-8);
 * `hidden` lists the keys under the year flag; `axes` holds each axis's ticks with the labels a selected year covers
 * blanked (M-4), `grid` the referred axis's at rest: a gridline stays when its year is covered. Minor ticks are 3px marks
 * without a label or gridline. With the later years `open` everything moves: our time and the Today line are in the first copy.
 */
const Backdrop = memo(function Backdrop({ store, scale, offsets, axes, grid, widths, names, hidden, open, fixed = false }: {
   fixed?: boolean; open: boolean; store: TimelineStore; scale: TimeScale; offsets: LaneOffsets; axes: readonly AxisLayout[]; grid: readonly AxisTick[];
   widths: ZoneWidths; names: readonly BandName[]; hidden: string;
}): React.ReactElement {
   const locale = useLocale(), t = useT(), hatch = useId();
   const off = new Set(hidden.split(','));
   const { writingAxis, referredAxis, height } = offsets;
   const now = new Date().getFullYear();
   const today = (fixed ? widths.modern : open && scale.visible(now, now)) ? scale.x(now) : null, todayNamed = open || widths.modern >= 70;
   const ours = !fixed && open ? modernSpan(store, scale) : null;
   const gap = fixed && widths.gap >= 40 ? gapYears(store, locale).split(' ') : null;
   /** A modern label that would touch the Today line is left out; "Today · 2026" carries the year (design m-5). */
   const touchesToday = (tick: Tick) => today !== null && todayNamed && labelBox(tick, AXIS_FONT)[0] < today + 4
      && labelBox(tick, AXIS_FONT)[1] > today - 4;
   // Busy years read --ink-2 (things happen here), round and fill years --ink-3, the scale (design m-3): see main.css.
   return <g pointerEvents="none">
      {!fixed && store.eras().map((era, i) => {
         const span = eraPixels(era, scale);
         return span && i % 2 === 0 && <rect key={era.id} x={span.x1} y={26} width={span.x2 - span.x1} height={height - 34} fill="var(--viz-grid)" />;
      })}
      {ours && <rect x={ours.x1} y={26} width={ours.x2 - ours.x1} height={height - 34} fill="var(--zone-modern)" />}
      {fixed && ([ ['gap', scale.mainEnd], ['modern', scale.gapEnd], ['future', scale.modernEnd] ] as const).map(([zone, x]) => widths[zone] > 0 &&
         <rect key={zone} x={x} y={26} width={widths[zone]} height={height - 34} fill={zone === 'gap' ? `url(#${hatch})` : 'var(--zone-modern)'} />)}
      {fixed && widths.gap > 0 && <><GapHatch id={hatch} />
         <path className="main-gap-edges" d={`M${scale.mainEnd} 26V${height - 8}M${scale.gapEnd} 26V${height - 8}`} stroke="var(--line-strong)" /></>}
      {names.filter(n => n.fixed === fixed && !off.has(n.key)).map(n => <text key={n.key} x={n.x} y={16} textAnchor="middle">{n.label}</text>)}
      {fixed && [1, 2, 3, 4, 5, 6, 7].filter(n => widths.future && (widths.future >= 110 || (widths.future >= 64 ? n % 2 : n === 1 || n === 7)))
         .map(n => <text key={n} x={scale.future(n)} y={35} textAnchor="middle">{n}°</text>)}
      {/* Gridlines at the referred axis's labelled round years, behind curves and marks (M-3); not at the data-driven ones. */}
      {grid.filter(tick => (tick.zone !== 'main') === fixed && tick.label && !tick.minor && !tick.fill && (tick.kind === 'round' || tick.kind === 'era')).map(tick =>
         <path key={'grid' + tick.year} className="main-grid" d={`M${tick.x} ${writingAxis}V${height - 8}`} stroke="var(--line)" opacity={0.5} />)}
      {today !== null && <g className="main-today">
         <path d={`M${today} 26V${height - 8}`} stroke="var(--select)" strokeDasharray="4 3" />
         {todayNamed && <text x={today - 4} y={35} textAnchor="end">{t('timeline.entry.today')} · {now}</text>}</g>}
      {[writingAxis, referredAxis].map((y, axis) => <g key={axis}>
         {fixed && <>
            <path d={`M${scale.mainStart} ${y}H${scale.mainEnd}`} stroke="var(--line-strong)" />
            {widths.modern > 0 && <path d={`M${scale.gapEnd} ${y}H${scale.modernEnd}`} stroke="var(--line-strong)" />}
            {widths.gap > 0 && <><Zigzag x={scale.mainEnd} y={y} />{widths.modern > 0 && <Zigzag x={scale.gapEnd} y={y} />}</>}
            {/* Away from the tick labels (I-4): above the writing axis, below the referred one, so "100 C.E." stays clear. */}
            {gap && <text className="main-gap-years" x={(scale.mainEnd + scale.gapEnd) / 2} y={axis === 0 ? y - 13 : y + 12} textAnchor="middle">
               <tspan>{gap[0]}</tspan><tspan x={(scale.mainEnd + scale.gapEnd) / 2} dy={11}>{gap.slice(1).join(' ')}</tspan></text>}
            {widths.future > 0 && <><path d={`M${scale.modernEnd} ${y}H${scale.end - 6}`} stroke="var(--line-strong)" strokeDasharray="2 3" />
               <path d={`M${scale.end} ${y}l-6 -3.5v7Z`} fill="var(--line-strong)" /></>}
         </>}
         {axes[axis].labels.filter(tick => (tick.zone !== 'main') === fixed).map(tick => <g key={tick.year}>
            <path d={tick.minor ? `M${tick.x} ${y-1.5}v3` : `M${tick.x} ${y-3}v6`} stroke="var(--line-strong)" />
            {tick.label && !touchesToday(tick) && <text className={tick.kind === 'notable' ? 'main-tick main-tick--busy' : 'main-tick'}
               x={tick.x} y={axis === 0 ? y + 15 : y - 6} textAnchor={tick.anchor ?? 'middle'}>{tick.label}</text>}</g>)}
      </g>)}
   </g>;
});
/** The text halo of chart labels over marks and curves (as the book labels). */
const halo = { paintOrder: 'stroke', stroke: 'var(--bg-sunken)', strokeWidth: 3, strokeLinejoin: 'round' } as const;
const pillWidth = (label: string) => {
   const caps = label.toUpperCase();
   return Math.ceil(textWidth(caps, 11, 700) + caps.length * 11 * 0.06) + 10;
};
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
function ProphecyLines({ prop, chapter, store, x, scale, offsets, hot, detailStart, target, allCurves, hideLow, marker, viewWidth: W }: {
   prop: Prophecy; chapter: Chapter; store: TimelineStore; x: number; scale: TimeScale; offsets: LaneOffsets; hot: boolean;
   detailStart: number | null; target: Target | null; allCurves: boolean; hideLow: boolean; marker: string; viewWidth: number;
}): React.ReactElement | null {
   const t = useT(), locale = useLocale(), color = chapterColor(chapter.book);
   const written = whenMid(chapter.written);
   const chapterInView = scale.visible(written, written);
   const landings = prop.fulfilments.flatMap((f, index) => {
      if (hideLow && (f.confidence === 'low' || f.confidence === 'unverified')) return [];
      const year = fulfilmentYear(f);
      const hidden = !scale.zoneOpen(f.zoneEnd ?? f.zone);
      const landingInView = !hidden && (f.future || scale.visible(year, year));
      // A dim curve whose landing is outside the window is not drawn (M-7); a lit one runs to the edge.
      const showCurve = landingInView || (chapterInView && hot);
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
            {(() => {
               // The row's text starts after its own span bar, or ends before it near the right edge (code m-5).
               const end = x2 > W - 320, from = span && span.x2 > span.x1 ? (end ? Math.min(x2, span.x1) : Math.max(x2, span.x2)) : x2;
               return <text data-fulfilment-row={f.id} x={from + (end ? -9 : 9)} y={y + 4} textAnchor={end ? 'end' : 'start'}>
                  {hidden && '→ '}{label} · {t(`timeline.fulfilment.${f.kind}`)} · {f.future ? t('timeline.year.future') : rangeText(f.when, locale)}
                  {hidden && ' ' + t('timeline.main.hidden')}</text>;
            })()}</g>}
      </g>;
   })}</g>;
}

type YearLine = Pick<ReturnType<typeof useYearLine>, 'year' | 'pinned' | 'onMove' | 'onLeave' | 'onClick' | 'release' | 'pin'>;
/**
 * The year line's slider and pin button. Touch or narrow (`touch`): always shown, and the slider stays usable while the
 * year is set. From 900px with a mouse the row is kept for the keyboard only: hidden until it holds the focus (M-1).
 */
function YearLineControls({ line, scale, store, window, touch, peopleCount }: {
   line: YearLine; scale: TimeScale; store: TimelineStore; window: MainWindow; touch: boolean; peopleCount: string | null;
}): React.ReactElement {
   const t = useT(), locale = useLocale();
   const axis = store.core().axis;
   const lo = window?.[0] ?? axis.start, hi = Math.min(window?.[1] ?? axis.end, scale.mainLast);
   const modern = !goesLater(window) && scale.zoneOpen('modern') && axis.zones.find(z => z.id === 'modern');
   // Consecutive slider positions skip the break between the biblical and modern axes.
   const skipped = modern ? modern.from! - hi - 1 : 0;
   const max = modern ? modern.to! - skipped : hi;
   const inView = line.year !== null && scale.visible(line.year, line.year);
   const year = (line.pinned || inView) && line.year !== null ? line.year : lo;
   const outside = line.pinned && !inView;
   const formatted = formatYear(year, locale);
   const valueText = outside ? t('timeline.main.yearOutsideWindow', { year: formatted }) : formatted;
   // The keyboard row is hidden until focused, except while a pinned year is outside the window (code m-3): then it says
   // so and offers "Release year".
   return <div className={'main-row main-yearline' + (touch || outside ? '' : ' main-yearline--keyboard')}>
      <label>
         <span>{t('timeline.yearLine.label')}{peopleCount && <span className="main-year-count">{peopleCount}</span>}</span>
         <input type="range" aria-label={t('timeline.yearLine.label')} aria-description={peopleCount ?? undefined}
            min={outside ? year : lo} max={outside ? year : max}
            value={!outside && year > hi ? year - skipped : year} aria-valuetext={valueText} disabled={line.pinned && !touch}
            onFocus={() => { if (!touch) line.onMove(year); }} onChange={e => {
               const position = e.currentTarget.valueAsNumber;
               line.onMove(position > hi ? position + skipped : position);
            }} />
      </label>
      <button type="button" className="main-mini" onClick={() => line.pinned ? line.release() : line.onClick(year)}>
         {t(line.pinned ? 'timeline.main.releaseYear' : 'timeline.main.pinYear')}</button>
      {outside && <output>{valueText}</output>}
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
   const { store, lanes, window, options, pins, target, onYearNote } = props;
   const focus = props.focus ?? '';
   /** The years after the Bible's time have their full length, instead of the break; `later`: they are what the window is about. */
   const open = goesLater(window), later = isLater(window), bounds = boundsFrom(window);
   const t = useT(), locale = useLocale();
   const narrow = useTimelineNarrow();
   /** The drawing scrolls sideways at its natural width: narrow, or a touch tablet (final audit I-5). */
   const scroll = useTimelineScroll();
   const chart = useChartScroll(), host = chart.host;
   /**
    * The drawing's width in viewBox units: MAIN_WIDTH, or the box's own width where that is narrower (font-aware layout),
    * so the 11-unit text prints at 11 px or more and the labels are packed at the size they are drawn at. The zones keep
    * their share of it.
    */
   const { width: W } = useDrawnWidth(() => chart.api.current?.scroller ?? null, MAIN_WIDTH);
   const zoneFactor = mainZoneFactor(W);
   const widths = useMemo(() => open ? NO_ZONES : drawnZoneWidths(props.widths, W), [open, props.widths, W]);
   const visibleSink = useRef<((range: Range | null) => void) | null>(null);
   const liveWindow = useLiveWindow();
   /** Where the pointer was when the hovered chapter was entered (design n-6). */
   /** Where the pointer entered the hovered chapter, in chart coordinates (design n-6, review n-4). */
   const hoverAt = useRef<{ key: string; x: number; y: number } | null>(null);
   const pinnedAt = useRef<{ x: number; y: number } | null>(null);
   /** The readout chip's drag, removed on unmount mid-drag (code n-2). */
   const chipDrag = useRef<(() => void) | null>(null);
   useEffect(() => () => chipDrag.current?.(), []);
   const chipRef = useRef<HTMLDivElement>(null);
   /**
    * Touch (design r4-4, r5-2): the flag's hint ("tap = pin"), and its head, hide while the year chip, stuck to the top
    * of the screen, would cover them. Measured on the page, after each render and on every scroll (the chip stays, the chart moves under it).
    */
   const coverHint = useCallback(() => {
      const flag = host.current?.querySelector<SVGGElement>('.tl-year-flag'), chip = chipRef.current;
      const hint = flag?.querySelector<SVGTextElement>('.tl-chart-label'), head = flag?.querySelector<SVGRectElement>('rect');
      if (!flag) return;
      const box = chip?.getBoundingClientRect();
      const under = (el: Element | null | undefined) => {
         if (!el || !box || box.width <= 0) return false;
         const a = el.getBoundingClientRect();
         return a.right > box.left - 4 && a.left < box.right + 4 && a.bottom > box.top && a.top < box.bottom;
      };
      // The flag's head under the chip goes whole, not as a sliver beside it (design r5-2); the line stays.
      flag.toggleAttribute('data-covered', under(head));
      hint?.toggleAttribute('data-covered', under(hint));
   }, [host]);
   useEffect(() => {
      let frame = 0;
      const later = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; coverHint(); }); };
      globalThis.addEventListener('scroll', later, { capture: true, passive: true });
      globalThis.addEventListener('resize', later);
      return () => {
         globalThis.removeEventListener('scroll', later, { capture: true });
         globalThis.removeEventListener('resize', later);
         cancelAnimationFrame(frame);
      };
   }, [coverHint]);
   const id = useId(), marker = `url(#${id})`;
   const minor = !!window && window[1] - window[0] <= 300;
   const peopleFile = useEnsureMinor(store, 'people', minor), eventsFile = useEnsureMinor(store, 'events', minor);
   const scale = useMemo(() => mainScale(store, window, widths, W),
      [store, window?.[0], window?.[1], widths.gap, widths.modern, widths.future, W]);
   /** The events of the period: on a short axis none of the years it skips, on a long one the ones everyone knows. */
   const events = useMemo(() => store.events().filter(e => e.kind === 'event' && (minor || e.importance !== 'minor')
      && (open || onShortAxis(e)) && (!isText(e) || !!window || e.importance === 'major')),
   // eslint-disable-next-line react-hooks/exhaustive-deps -- the store's files load in place (version)
   [store, store.version, minor, open, !window, eventsFile.status]);
   const coarse = useMediaQuery('(pointer: coarse)');
   /** Touch or narrow (M-2): nothing to hover, so the year line is always set. */
   const touch = narrow || coarse;
   const fine = useMediaQuery('(pointer: fine)');
   const zoomed = !!window && window[1] - window[0] < WINDOW_BOUNDS[1] - WINDOW_BOUNDS[0];
   const canFit = !touch && fine && !zoomed && !later;
   const viewport = useChartRoom(chart.api, canFit, W, COMPACT_HEIGHT);
   const widerSquares = fine && !touch;
   const detailRows = useMemo(() => {
      const counts = new Map(store.prophecies().map(p => [p.id, p.fulfilments.length]));
      return reservedDetailRows(store.chapters(), id => counts.get(id) ?? 0);
   }, [store]);
   // A phone's lane names stick to the edge of the screen, over the chart: there each has a line of its own.
   const nameLine = scroll ? 19 : 0;
   // With the later years open, what was found shares the rows of the Bible's events.
   const { compact, plateRows, offsets, field, rows: laneRows } = useMemo(() => later ? laterOffsets(lanes, laterRows(events, lanes, scale, locale), nameLine)
      : laneOffsets(open && lanes.has('texts') ? new Set(lanes).add('events') : lanes, detailRows, canFit ? viewport : undefined, nameLine),
   [later, open, lanes, detailRows, canFit, viewport, nameLine, later && events, later && scale, locale]);
   const mouseLine = useYearLine({ enabled: options.yearLine && !touch, yearAt: year => year });
   // Touch: the line follows the selected chapter's writing year until a tap, the slider or "Pin year" sets it by hand.
   const [ handYear, setHandYear ] = useState<number | null>(null);
   if (handYear !== null && (!options.yearLine || !touch)) setHandYear(null);
   const focusYear = useMemo(() => {
      const entry = store.get(focus), mid = entry?.kind === 'chapter' ? whenMid(entry.row.written) : null;
      return mid === null ? null : Math.round(mid);
   }, [store, focus]);
   const line: YearLine = touch ? {
      year: options.yearLine ? handYear ?? focusYear : null, pinned: options.yearLine && handYear !== null,
      onMove(value) { if (options.yearLine) setHandYear(value); }, onLeave() {},
      onClick(value) { if (options.yearLine) setHandYear(value); }, release() { setHandYear(null); },
      pin(value) { if (options.yearLine) setHandYear(value); },
   } : mouseLine;
   // Escape releases a pinned year (M-1), unless something else (a sheet, a menu) handles the key.
   const release = useCommittedRef(line.pinned ? line.release : null);
   useEffect(() => {
      function onKey(e: KeyboardEvent) {
         const el = e.target instanceof Element ? e.target : null;
         if (e.key !== 'Escape' || e.defaultPrevented || !release.current) return;
         if (el && el !== document.body && !el.closest('.main-drawing, .main-yearline, .tl-chart-scroll')) return;
         release.current();
      }
      globalThis.addEventListener('keydown', onKey);
      return () => globalThis.removeEventListener('keydown', onKey);
   }, [release]);
   function pointerYear(clientX: number) {
      const x = localX(clientX);
      const year = scale.invert(x);
      return year === null ? null : snapYear(year, Math.abs((scale.invert(x + 1) ?? year) - year));
   }
   const year = line.year;
   const resting = props.resting ?? focus;
   const restingEntry = store.get(resting);
   const restingYear = restingEntry?.kind === 'chapter' ? whenMid(restingEntry.row.written) : null;
   useTimeChartWheel(host, (factor, fraction) => {
      const next = zoomWindow(window, factor, scale.invert(Math.min(scale.mainEnd, Math.max(scale.mainStart, fraction * W))) ?? undefined, bounds);
      props.onWindow(compact ? includeWindowYear(next, restingYear, bounds) : next, 'zoom');
   });
   const selected = target && 'id' in target ? target.id : null;
   const { isTouchClick, ...pointer } = useChartPointer();
   const cardView = useMemo(() => ({ scale, lanes, book: props.book, locale }), [scale, lanes, props.book, locale]);
   const { card, close: closeCard, open: openCard, dialog } =
      useChartCard<{ id: string; name: string }>(cardView, item => !narrow && selected === item.id);
   const resizing = useRef(false);
   const markRoot = useRef<SVGGElement>(null), curveRoot = useRef<SVGGElement>(null);
   const pinchCanvas = useRef<HTMLCanvasElement>(null);
   const pinchDrawing = useRef<ReturnType<typeof mainPinchDrawing>>(null);
   // The pinch drawing loads right after the chart (route chunk budget); a pinch comes later than that. Without it (a
   // failed download) a pinch just has no live preview.
   const pinchModule = useRef<typeof import('./mainPinch') | null>(null);
   useEffect(() => { import('./mainPinch').then(m => { pinchModule.current = m; }, () => undefined); }, []);
   // Keep the laid-out chart in place during the pinch. Only release builds the exact window.
   const gesture = useWindowGesture(chart, { scale, width: W, window, bounds, liveWindow, fullWindow: open ? [...ALL_YEARS] : undefined,
      onStart: () => { closeCard(); pinchDrawing.current = null; },
      onPinchFrame(ratio, shift) {
         const canvas = pinchCanvas.current, root = markRoot.current, el = host.current;
         if (!el) return;
         pinchDrawing.current ??= pinchModule.current?.mainPinchDrawing(el, canvas, root, W, referredAxis + 5, scale.mainStart, scale.mainEnd) ?? null;
         pinchDrawing.current?.draw(ratio, shift);
      },
      onPinchEnd() {
         pinchDrawing.current?.clear();
         pinchDrawing.current = null;
      },
      onWindow: props.onWindow, canPan: () => !resizing.current }, scroll);
   /**
    * The zoom buttons (final audit I-1): around the year line if it is on screen, else the selected chapter's year if it
    * is, else the middle of what is on screen; that year keeps its place (on a phone, its place on screen).
    */
   const zoomBy = (factor: number) => gesture.zoomButton(factor, compact ? [restingYear, year] : [year, focusYear]);
   const zoomSink = props.zoomSink;
   // One effect sets and clears the sink, and a cleanup clears only its own function: a StrictMode remount or a new
   // chart never leaves the sink empty while a chart is mounted (W2 review m-3).
   useLayoutEffect(() => {
      if (!zoomSink) return;
      zoomSink.zoom = zoomBy;
      return () => { if (zoomSink.zoom === zoomBy) zoomSink.zoom = null; };
   });
   /**
    * Touch, scrolled sideways (design m-8): the flag's hint turns left at the right edge of what is on screen, not of the
    * whole drawing. Read at render; the flag renders again on every year step.
    */
   function flagViewWidth(x: number): number {
      // With a mouse there is no screen edge to turn at: no layout read on each year step (final review m-12).
      if (!touch) return W;
      const scroller = chart.api.current?.scroller, box = host.current?.getBoundingClientRect();
      if (!scroller || !box?.width) return W;
      const right = (scroller.getBoundingClientRect().right - box.left) * W / box.width;
      return right > x + 40 && right < W ? right : W;
   }
   function localX(clientX: number) {
      const box = host.current!.getBoundingClientRect();
      return (clientX - box.left) * W / (box.width || W);
   }
   const dragged = gesture.dragged, dragging = gesture.dragging;
   function pick(next: Target | null, tap = false) {
      if (dragged()) return false;
      const same = formatTarget(next) === formatTarget(target);
      // Narrow touch reopens the sheet instead of clearing the selected entry.
      const value = same && !(narrow && next && 'id' in next) ? null : next;
      if (tap) props.onTarget(value, true);
      else props.onTarget(value);
      return !same;
   }
   function chapterClick(key: string, e: React.MouseEvent<SVGElement>, resolve: boolean) {
      e.stopPropagation();
      if (dragged()) return;
      if (isTouchClick(e)) {
         const near = resolve ? chaptersNear(e) : null;
         tapChapters(near?.length ? near : [key]);
      } else {
         // Moving marks can fire a new pointerenter after the click, under the same stationary pointer.
         pinnedAt.current = e.detail ? { x: e.clientX, y: e.clientY } : null;
         hoverAt.current = null;
         props.onPin(key);
      }
   }
   function chapterHover(key: string | null, e: React.PointerEvent<SVGElement>) {
      // Keep a still pointer's mark while a dense stack repacks. Scrolling moves the pointer relative to the SVG.
      if (e.pointerType === 'touch' || e.buttons || dragging()) return;
      const pin = pinnedAt.current;
      if (pin) {
         if (!key || (Math.abs(e.clientX - pin.x) < 1 && Math.abs(e.clientY - pin.y) < 1)) return;
         pinnedAt.current = null;
      }
      const box = e.currentTarget.ownerSVGElement?.getBoundingClientRect();
      const x = e.clientX - (box?.left ?? 0), y = e.clientY - (box?.top ?? 0);
      const old = hoverAt.current;
      if (old && old.key !== key && Math.abs(x - old.x) < 1 && Math.abs(y - old.y) < 1) return;
      hoverAt.current = key ? { key, x, y } : null;
      props.onHover(key);
   }
   const chapters = useMemo(() => store.chapters().filter(c => !props.book || c.book === props.book), [store, props.book]);
   const focused = store.chapters().find(c => c.id === focus);
   const focusProps = focused?.prophecies ?? [];
   const { height, writingAxis, referredAxis } = offsets;
   const { marks } = useMemo(() => chapterMarks(chapters, scale, zoomed, field), [chapters, scale, zoomed, field]);
   const numberFonts = useMemo(() => blockNumberFonts(marks, fine && !touch), [marks, fine, touch]);
   const markById = useMemo(() => new Map(marks.map(m => [m.chapter.id, m])), [marks]);
   const hasRightMarks = useMemo(() => marks.some(m => m.x > scale.mainEnd), [marks, scale.mainEnd]);
   /** Narrow: the selection sheet (or the one chapter); a coarse pointer on a wide screen pins the nearest. */
   function tapChapters(near: string[]) {
      if (props.onChapters) props.onChapters(near);
      else props.onPin(near[0]);
   }
   /**
    * The chapter marks a tap touches (narrow, design 1.2): those whose glyph is within TAP_RADIUS screen px, nearest
    * first; a tap inside a numbered mark is that mark alone. Null for a keyboard or synthetic click (no position).
    */
   function chaptersNear(e: React.MouseEvent): string[] | null {
      // A coarse pointer on a wide screen (a tablet in landscape, code I-6) gets the same tap radius.
      if (!(props.onChapters || (touch && !narrow)) || !e.detail || !lanes.has('writing')) return null;
      const box = host.current!.getBoundingClientRect(), unit = (box.width || W) / W;
      const px = (e.clientX - box.left) / unit, py = (e.clientY - box.top) / unit;
      const near = marks.flatMap(mark => {
         const { chapter, x, cell } = mark, y = markY(mark, writingAxis), r = cell * 0.41;
         const d = Math.hypot(Math.max(0, Math.abs(px - x) - r), Math.max(0, Math.abs(py - y) - r)) * unit;
         const inside = Math.abs(px - x) <= cell / 2 && Math.abs(py - y) <= cell / 2;
         return d <= TAP_RADIUS ? [{ id: chapter.id, d, inside }] : [];
      }).sort((a, b) => a.d - b.d);
      const direct = near.find(m => m.inside && markById.get(m.id)!.cell >= 13);
      return direct ? [direct.id] : near.slice(0, TAP_LIST_MAX).map(m => m.id);
   }
   const books = useMemo(() => {
      if (!lanes.has('writing')) return [];
      const boxes = createLabelBoxes();
      reserveMarks(marks, writingAxis, boxes);
      // The squares of a sliver of the Bible's time, on the left, reach up to the lane's name.
      if (later) boxes.take(24, 30, pillWidth(t('timeline.main.pill.writing')), 15);
      return bookLabels(marks, !!window, writingAxis, store, locale, boxes);
   }, [lanes, marks, !!window, writingAxis, store, locale, later, t]);
   /** Texts stand on the writing axis, up to the prophecies' marks or, without them, to the lane's name. */
   const textMax = textRowCount(writingAxis, later ? 50 : 72), worldRows = later ? LATER_WORLD_ROWS : WORLD_ROWS;
   // Perf (I-5): the lanes' packing depends on the data, the period and the size, never on what is lit or on the year line.
   const rest = useMemo(() => {
      const lives = store.people().filter(person => minor || person.importance !== 'minor');
      const of = (lane: LaneItem['lane']) => events.filter(e => drawnLane(e, lanes) === lane);
      const packEvents = (max: number) => eventRows(of('events'), scale, locale, max);
      const packLives = (maxRows: number, compact: boolean) => packPeople(lives, scale, { maxRows, locale, compact });
      // The texts take the room the squares, the books' names, the prophecies' marks and the break's "1,770 years" leave.
      const taken = createLabelBoxes();
      if (lanes.has('writing')) reserveMarks(marks, writingAxis, taken);
      if (!open && widths.gap) taken.take(scale.mainEnd, writingAxis - 24, widths.gap, 24);
      for (const { box } of books) taken.fits(...box);
      if (later && lanes.has('prophecies')) for (const { chapters: [id] } of store.prophecies()) {
         const mark = markById.get(id);
         if (mark) taken.fits(mark.x - 6, 56, 12, 12);
      }
      return {
         texts: textRows(of('texts'), scale, locale, { writingAxis, rows: textMax, taken, named: !window }),
         events: offsets.events === null ? [] : packEvents(laneRows),
         people: offsets.people === null ? [] : packLives(laneRows, compact),
         world: lanes.has('world') ? eventRows(of('world'), scale, locale, worldRows, later) : [],
         // What a tall screen has room for: the lane's name says how many of them a short one shows.
         total: (compact ? { events: packEvents(6).length, people: packLives(6, false).length } : {}) as Record<string, number | undefined>,
         powers: lanes.has('world') ? store.core().groups.flatMap(group => {
            const span = group.scope === 'world' && group.importance === 'major' && pixels(group.when, scale);
            return span ? [{ group, ...span }] : [];
         }) : [],
         /** What the lanes showed last, on this layout: an entry that stays lit keeps its place (`addLit`). */
         last: [] as LaneItem[],
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps -- the store's files load in place (version)
   }, [store, store.version, events, lanes, scale, !window, locale, minor, laneRows, compact, offsets, marks, books, peopleFile.status, open, widths.gap]);
   /** The world events are under the bands of the world powers; most later windows have none. */
   const worldTop = later && !rest.powers.length ? 26 : 40;
   /** The same for the lit chapters' own labels, at this zoom: on the axes, beside the marks and under the landings. */
   // eslint-disable-next-line react-hooks/exhaustive-deps -- a new zoom starts afresh
   const kept = useMemo(() => ({ axes: [] as AxisLayout[], names: [] as ChapterLabel[], rows: {} as Record<string, number | undefined> }), [scale]);
   const laneLabel = useChartLaneLabel();
   const pills = (['writing', 'prophecies', 'events', 'people', 'world', 'fulfilments'] as const).flatMap(lane => {
      const y = lane === 'writing' ? lanes.has(lane) || lanes.has('texts') ? 40 : null : lane === 'prophecies' ? lanes.has(lane) && !later ? 58 : null
         : offsets[lane] === null ? null : offsets[lane] + 4 - (lane === 'fulfilments' ? 0 : nameLine);
      if (y === null) return [];
      // With the later years open, the lane of the Bible's events says what it holds.
      const name = lane !== 'events' || !open || !lanes.has('texts') ? lane : rest.events.some(e => !e.event.textKind) ? 'eventsFinds' : 'finds';
      return [{ lane, y, ...laneLabel(t(`timeline.main.pill.${name}`), (rest as Partial<Record<typeof lane, readonly LaneItem[]>>)[lane]?.length, rest.total[lane]) }];
   });
   /** Where the line of a lane's name is free: past the name. */
   const pastName = (lane: LaneItem['lane']) => 30 + pillWidth(pills.find(p => p.lane === (lane === 'texts' ? 'writing' : lane))?.text ?? '');
   // The pins, then the focus, also when it is a pin: what they add to the chart is placed in this order, so hovering moves
   // nothing of a pinned chapter.
   const lit = useMemo(() => [...pins.filter(p => p !== focus), focus].flatMap(id => {
      const entry = store.get(id);
      return entry?.kind === 'chapter' ? [entry.row] : [];
   }), [store, pins, focus]);
   // What is picked, and with a text the finds that brought it back (with a find, the texts).
   const picked = useMemo(() => {
      const event = (id: string) => { const entry = store.get(id); return entry?.kind === 'event' ? [entry.row] : []; };
      return selected === null ? [] : event(selected).flatMap(row => [row, ...[...row.finds ?? [], ...row.foundBy ?? []].flatMap(event)]);
      // eslint-disable-next-line react-hooks/exhaustive-deps -- the store's files load in place (version)
   }, [store, store.version, selected]);
   const { hot, texts, bible, people, world } = useMemo(() => {
      const hot = new Set([...picked.slice(1).map(row => row.id), ...lit.flatMap(c => [...c.writers, ...c.prophecies,
         ...(c.refersTo ?? []).map(r => r.target === 'person' ? r.person : r.target === 'event' ? r.event : '')])]);
      const items = [selected ?? '', ...hot].flatMap((id): LaneItem[] => {
         const entry = store.get(id);
         return entry?.kind === 'person' ? personItem(entry.row, scale, locale) : entry?.kind === 'event' ? eventItem(entry.row, scale, locale) : [];
      });
      // `line`: the row whose y, as drawn below, is the line of the lane's name; that line is free past the name.
      const add = <L extends LaneItem['lane']>(lane: L, rows: number, line: number) => addLit<LaneItem>(rest[lane],
         items.filter(item => item.lane === lane && ('event' in item ? drawnLane(item.event as TimelineEvent, lanes) === lane : lanes.has('people'))),
         rows, line, pastName(lane), rest.last) as typeof rest[L];
      const texts = add('texts', textMax, textRowAt(writingAxis, 40)), bible = offsets.events === null ? [] : add('events', laneRows, -1.47),
         people = offsets.people === null ? [] : add('people', laneRows, -.87), world = add('world', worldRows, -(worldTop + .3) / 13);
      rest.last = [...texts, ...bible, ...people, ...world];
      return { hot, texts, bible, people, world };
      // eslint-disable-next-line react-hooks/exhaustive-deps -- the pills' text follows `rest`
   }, [store, rest, scale, locale, lit, selected, picked, laneRows]);
   const yearX = year !== null && scale.visible(year, year) ? scale.x(year) : null;
   // Measured again only when the flag or the chip can have moved, not on every render (final review m-12): the year,
   // the scale, and the lanes, which move the rows the flag head sits over (W2 review n-5). Scrolls and resizes measure on
   // their own.
   useLayoutEffect(coverHint, [ coverHint, touch, options.yearLine, year, yearX, line.pinned, scale, lanes ]);
   const alive = (lo: number | null, hi: number | null) => yearX !== null && year !== null && (lo ?? -Infinity) <= year && (hi ?? Infinity) >= year;
   // Only these flags follow the year: the lanes redraw when an entry starts or stops being live, not on every step.
   const livePeople = new Set(people.filter(p => { const life = lifeExtent(p.person)!; return alive(life.lo, life.hi); }).map(p => p.person.id));
   const tolerance = yearX === null || year === null ? 0 : Math.max(0.5,
      Math.abs((scale.invert(yearX + 2) ?? year) - (scale.invert(yearX - 2) ?? year)) / 2);
   const liveEvents = new Set([...texts, ...bible, ...world].filter(({ event }) => {
      const { lo, hi } = whenBounds(event.when);
      return alive(lo === null ? null : lo - tolerance, hi === null ? null : hi + tolerance);
   }).map(e => e.event.id));
   const liveKey = [...liveEvents, '|', ...livePeople].join(' ');
   const yearNote = narrow || yearX === null || year === null ? '' : offsets.people === null
      ? t('timeline.main.yearLineOnly', { year: formatYear(year, locale) })
      : t('timeline.main.yearLineNote', { year: formatYear(year, locale), count: livePeople.size });
   useEffect(() => { onYearNote?.(yearNote); }, [yearNote, onYearNote]);

   // Era names, then zone names, in one pass; the ones under the year flag are dropped (M-8).
   const names = useMemo(() => bandNames([
      ...store.eras().flatMap(era => {
         const span = eraPixels(era, scale);
         return span ? [{ key: era.id, ...span, name: txt(era.short ?? era.title, locale), fixed: false }] : [];
      }),
      ...([ ['gap', scale.mainEnd, scale.gapEnd], ['modern', scale.gapEnd, scale.modernEnd], ['future', scale.modernEnd, scale.end] ] as const)
         .flatMap(([zone, x1, x2]) => widths[zone] > 0 ? [{ key: 'zone-' + zone, x1, x2, fixed: true,
            name: zone === 'gap' ? '⋯' : translate(locale, `timeline.zone.${zone}`) }] : []),
      ...(open ? [modernSpan(store, scale)] : []).flatMap(span => span ? [{ key: 'zone-modern', ...span, fixed: false, name: translate(locale, 'timeline.zone.modern') }] : []),
   ]), [store, store.version, scale, locale, widths, open]);
   const flagCaption = useYearFlagCaption(line.pinned);
   // The hint turns where the flag turns it: at the right edge of what is on screen on touch (design r4-4).
   const hiddenNames = namesUnderFlag(names, flagExtent(yearX, year === null ? '' : formatYear(year, locale), flagCaption, line.pinned,
      yearX === null ? W : flagViewWidth(yearX)));
   // The focus and pinned chapters' years on the two axes (M-4).
   const litYears = useMemo(() => {
      const { writing, referred } = selectedAxisYears({ scale, locale, hideLow: options.hideLow, futureLabel: translate(locale, 'timeline.main.future'),
         fulfilments: id => store.prophecies().find(p => p.id === id)?.fulfilments ?? [],
         lit: lit.map(chapter => ({ chapter, mark: lanes.has('writing') ? markById.get(chapter.id) ?? null : null, focus: chapter.id === focus,
            color: chapter.id === focus ? 'var(--select)' : pinColors[pins.indexOf(chapter.id)] })) });
      // Then those of what is picked, each on its axis: when a text was written, when something happened.
      for (const event of picked) (isText(event) ? writing : referred).push(...eventYears(event, scale, locale));
      return [writing, referred];
   }, [store, store.version, scale, locale, options.hideLow, lit, focus, pins, lanes, markById, picked]);
   // Busy years (owner rule 2026-12-09): years where many chapters were written, or many references land, get labels
   // as the zoom gives them room; the modern era's three years come first there.
   const counts = useMemo(() => {
      const ids = new Set(chapters.map(c => c.id)), prophecyLane = lanes.has('prophecies');
      const fulfilments = prophecyLane ? store.prophecies().filter(p => ids.has(p.chapters[0])).flatMap(p => p.fulfilments) : [];
      const counts = axisCounts(chapters, fulfilments, { prophecyLane, hideLow: options.hideLow });
      // The opened years have few chapters or none: what is drawn there names its own years.
      const years = (rows: readonly EventRow[]) => rows.map(({ event: { when } }) => whenMid(isSpan(when) ? when.from : when));
      if (open) { countYears(years(rest.texts), counts.writing); countYears(years([...rest.events, ...rest.world]), counts.referred); }
      return counts;
      // eslint-disable-next-line react-hooks/exhaustive-deps -- the store's files load in place (version)
   }, [store, store.version, chapters, lanes, options.hideLow, open, rest]);
   const modernOpen = !open && scale.zoneOpen('modern');
   const notable = useMemo(() => {
      const modern = modernOpen ? MODERN : [];
      return [[...modern, ...notableFromCounts(counts.writing)], [...modern, ...notableFromCounts(counts.referred)]] as const;
   }, [counts, modernOpen]);
   // The era is placed by placeEra (every ERA_EVERY_PX in scroll mode, and next to the change of era), so the labels are
   // bare and more fit.
   const deferEra = !touch && !window && W < MAIN_WIDTH;
   // The year labels at rest, once per zoom and data: more years where there is room, every busy year by weight, then round
   // years in the holes (owner 2026-12-10). A selection only covers some of them (review n-3, owner 2026-12-22).
   const restYears = useMemo(() => {
      const [upper, lower] = [counts.writing, counts.referred].map((count, axis) => {
         const ticks = scale.ticks(30, locale, { minor: true, notable: notable[axis], deferEra });
         return restingLabels(ticks, locale, { ...axisFill(ticks, { busy: notableFromCounts(count, 1), scale, locale }), every: touch, preserveNotable: deferEra });
      });
      return sharedEraLabels([upper, lower], { locale, start: scale.mainStart, end: scale.mainEnd, gap: AXIS_TICK_GAP, obstacleGap: PLATE_GAP, obstacles: [[], []] });
   }, [scale, locale, counts, notable, deferEra, touch]);
   // Selected years (single ones are selected ticks), spans and place labels on plates, on shared rows (I-1/I-3/I-5).
   const axisYears = useMemo(() => {
      const words = { until: (date: string) => translate(locale, 'timeline.main.until', { date }),
         from: (date: string) => translate(locale, 'timeline.main.from', { date }) };
      return kept.axes = restYears.map((rest, axis) => layoutAxis({ rest, items: litYears[axis], scale, locale, words, every: touch, plateRows, last: kept.axes[axis]?.plates,
         ticks: scale.ticks(30, locale, { minor: true, selected: axisSelection(litYears[axis]).years, notable: notable[axis], deferEra }) }));
   }, [kept, restYears, litYears, scale, locale, touch, notable, deferEra, plateRows]);
   const ticks = useMemo(() => axisYears.flatMap(axis => axis.labels), [axisYears]);
   /** Lit curves start under their chapter's writing-year plate (design I-2), not through it. */
   function curveStart(chapter: string, x: number) {
      const plate = axisYears[0].plates.find(p => p.chapter === chapter);
      return writingAxis + (plate && x >= plate.box[0] && x <= plate.box[1] ? 22 + plate.row * PLATE_ROW_PX : 3);
   }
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
   const handlers = useCommittedRef({ chapterClick, chapterHover, pick, openCard, isTouchClick, narrow });
   function chapterHit(key: string, resolve = true) {
      return { className: 'main-hit',
         onClick: (e: React.MouseEvent<SVGElement>) => handlers.current.chapterClick(key, e, resolve),
         onPointerEnter: (e: React.PointerEvent<SVGElement>) => handlers.current.chapterHover(key, e),
         // The mark may have already entered while the pointer was still at the click position.
         onPointerMove: (e: React.PointerEvent<SVGElement>) => { if (pinnedAt.current) handlers.current.chapterHover(key, e); },
         onPointerLeave: (e: React.PointerEvent<SVGElement>) => handlers.current.chapterHover(null, e) };
   }
   const curves = useMemo(() => lanes.has('writing') ? chapters.flatMap(ch => chapterCurves(ch, scale, {
      prophecyLane: lanes.has('prophecies'), hideLow: options.hideLow, edgeX: scale.end - 5,
   }).map(c => {
      const x1 = markById.get(ch.id)?.x ?? c.x1;
      return { ...c, x1, color: chapterColor(ch.book), d: c.hiddenZone ? null : curve(x1, writingAxis + 3, c.x2, referredAxis - 4) };
   })) : [], [chapters, lanes, scale, options.hideLow, markById, writingAxis, referredAxis]);
   // A dim curve whose landing is outside the window is not drawn (M-7); a lit one stops at the edge.
   const curveLayer = useMemo(() => <g ref={curveRoot} pointerEvents="none">{curves.map((c, i) => !c.hiddenZone && !c.outside &&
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
   const litCurves = useMemo(() => lit.flatMap(ch => curvesByChapter.get(ch.id) ?? []), [curvesByChapter, lit]);
   // In the order of `lit`, in which the names under the landings get their place. The focus or a pin without a mark (outside
   // the window) keeps its lit curves, from the window's edge (I-3).
   const litList = useMemo(() => lit.flatMap(ch => curvesByChapter.get(ch.id)?.map(i => curves[i])
      ?? (!lanes.has('writing') || !chapters.includes(ch) || markById.has(ch.id) ? []
         : chapterCurves(ch, scale, { prophecyLane: lanes.has('prophecies'), hideLow: options.hideLow, edgeX: scale.end - 5, lit: true })
            .map(c => ({ ...c, color: chapterColor(ch.book), d: c.hiddenZone ? null : curve(c.x1, writingAxis + 3, c.x2, referredAxis - 4) })))),
   [chapters, lanes, scale, options.hideLow, markById, writingAxis, referredAxis, lit, curves, curvesByChapter]);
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
      {marks.map(mark => {
         const { chapter: ch, x, cell } = mark, numbered = cell >= 13;
         const y = markY(mark, writingAxis), color = chapterColor(ch.book);
         const opacity = ch.refersTo === null ? (numbered ? 0.5 : 0.2) : (numbered ? 0.82 : 0.36);
         const font = numberFonts.get(ch.id) ?? null;
         const r = markRadius(mark, widerSquares), tightSquare = r * 2 > cell * 0.82;
         // A small number accepted using the cell gutter still has to draw inside the square's face.
         const numberWidth = font !== null && font < 11 && ch.writtenFrom !== 'book' && ch.chapter >= 10
            && textWidth(String(ch.chapter), font, 700) > 2 * r - 0.4 ? 2 * r - 0.4 : undefined;
         return <g key={ch.id} data-chapter={ch.id} data-level="normal" {...chapterHit(ch.id)}>
            {refersState(ch, store.set, ch.unverifiedLinks) === 'selfAnchored' && <g data-main-pinch-stem={writingAxis} stroke={color} opacity={opacity} fill="none" pointerEvents="none">
               <path d={`M${x} ${writingAxis}V${referredAxis}`} strokeDasharray="1 3" /><circle cx={x} cy={referredAxis} r={3} /></g>}
            <rect x={x-cell/2} y={y-cell/2} width={cell} height={cell} fill="transparent" />
            {ch.writtenFrom === 'book' ? <circle data-main-pinch-dot="" cx={x} cy={y} r={r*0.84} fill={color} opacity={opacity} /> :
               <rect data-main-pinch-dot="" x={x-r} y={y-r} width={r*2} height={r*2} fill={ch.writtenFrom === 'composed' ? 'none' : color}
                  stroke={color} strokeWidth={tightSquare ? 1.2 : numbered ? 1.6 : 1} opacity={opacity} />}
            {font !== null && <text className="main-number" x={x} y={y} textAnchor="middle" dominantBaseline="central"
               textLength={numberWidth} lengthAdjust={numberWidth === undefined ? undefined : 'spacingAndGlyphs'} style={{ fontSize: font, fill: ch.writtenFrom === 'composed' ? 'var(--ink)' : 'var(--bg)' }}>{ch.chapter}</text>}
         </g>;
      })}
   </g>, [marks, numberFonts, lanes, writingAxis, referredAxis, store, handlers, widerSquares]);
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
   // A lit mark's name (hover says which chapter) goes over a book's name, which comes back in its place (owner 2026-12-22).
   const labelLayer = useMemo(() => {
      if (!lanes.has('writing')) return null;
      const boxes = createLabelBoxes();
      kept.names = chapterLabels(lit.flatMap(({ id }) => markById.get(id) ?? []), writingAxis, W, locale, boxes, marks, widerSquares, kept.names);
      return <g pointerEvents="none">
         {books.filter(b => boxes.free(...b.box, 3)).map(b =>
            <text key={b.book+'/'+b.x} className="main-book-label" x={b.x} y={b.y} textAnchor="middle" style={{ fill: bookTextColor(b.book),
               fontSize: 'var(--text-2xs)', ...halo }}>{b.label}</text>)}
         {kept.names.map(n => <g key={n.id}>
            {/* A plate, so the name reads over the marks and curves it may cover (design m-2). */}
            <rect x={n.anchor === 'start' ? n.x - 3 : n.x - n.width - 3} y={n.y - 12} width={n.width + 6} height={16} rx={3}
               fill="var(--bg-sunken)" fillOpacity={0.85} />
            <text className="main-chapter-label" data-chapter-label={n.id} x={n.x} y={n.y} textAnchor={n.anchor}
               style={{ fontSize: CHAPTER_LABEL_FONT, fontWeight: 650, fill: 'var(--ink)' }}>{n.label}</text></g>)}
      </g>;
   }, [lanes, marks, markById, lit, books, writingAxis, W, locale, widerSquares, kept]);
   const nameBoxes = createLabelBoxes(), lastRows = kept.rows, modeRows = createRowPacker();
   kept.rows = {};
   const openYears = () => props.onWindow([...LATER_YEARS]);
   /** The legend names the kinds of text on the chart, whatever is selected. */
   const kinds = new Set([...rest.texts, ...rest.events].flatMap(({ event }) => event.textKind ?? []));
   const targetEvents = new Map([...bible.filter(e => e.label).map(e => [e.event.id, offsets.events! + 22 + e.row * 15] as const),
      ...world.filter(e => e.label).map(e => [e.event.id, offsets.world! + worldTop + e.row * 13] as const)]);
   let nextDetail = offsets.fulfilments === null ? null : offsets.fulfilments + 22;
   const finds = rest.events.filter(row => row.event.textKind).length, told = rest.events.length - finds;
   const summary = [
      later && t('timeline.main.later.title') + ': ' + t('timeline.main.later.count', { texts: rest.texts.length, finds, world: rest.world.length }) + '.',
      later && told > 0 && t('timeline.main.pill.events') + ': ' + told + '.',
      props.focus && t('timeline.main.takeaway', { chapter: chapterName(focus, store, locale), date: formatDated(focused?.written ?? null, locale),
         count: focused?.refersTo?.length ?? 0, forward: focused?.refersTo?.filter(r => r.forward).length ?? 0 }),
   ].filter(Boolean).join(' ');
   const axis = store.core().axis;
   const segments = useMemo(() => [...buildPeriodSegments(store.eras(), locale), ...laterSegments(axis, locale)], [store, store.version, axis, locale]);
   const allRange = useMemo<Range>(() => [axis.start, axis.end], [axis]);
   const laterTable = () => [...marks.map(({ x, chapter }) => ({ x, chapter: chapterName(chapter.id, store, locale), written: formatDated(chapter.written, locale),
      name: t('timeline.kind.chapter') })),
   ...[...rest.texts, ...rest.events, ...rest.world].map(({ x1, event }) => ({ x: x1, chapter: txt(event.title, locale), written: formatDated(event.when, locale),
      name: t(event.textKind ? `timeline.textKind.${event.textKind}` : event.scope === 'bible' ? 'timeline.main.pill.events' : 'timeline.main.pill.world') })),
   ].sort((a, b) => a.x - b.x).map(({ x: _, ...row }) => row);
   const chapterRows = useCallback(() => [...marks.map(m => m.chapter), ...chapters.filter(c => !c.written)].flatMap(ch => {
      const base = { chapter: chapterName(ch.id, store, locale), written: ch.written ? formatDated(ch.written, locale) : t('timeline.main.dateNotVerified') };
      const state = refersState(ch, store.set, ch.unverifiedLinks);
      if (state !== 'items') return [{ ...base, name: t(`timeline.refers.${state}`), mode: '', date: '' }];
      return ch.refersTo!.map(r => ({ ...base, ...referenceText(r, store, locale) }));
   }), [marks, chapters, store, store.version, locale, t]);
   // Keep the resting chapter on screen across a geometry switch. The horizontal scroller reveals new pins;
   // hover changes neither the reserved plate space nor the scroll position.
   const revealed = pins.at(-1) ?? focus;
   const revealX = markById.get(revealed)?.x ?? null;
   useKeepChartMark(host, `[data-chapter=${JSON.stringify(resting)}] > rect`, compact, markById);
   const revealKey = pins.at(-1) ?? null, pinned = useRef(0);
   useEffect(() => {
      const fewer = pins.length < pinned.current;
      pinned.current = pins.length;
      const [left, right] = chart.api.current?.view() ?? [0, 0];
      if (!scroll || fewer || revealX === null) return;
      // A chapter on screen stays under the finger (owner 2026-12-22); one within 60px of an edge comes in just that far, to
      // have room for its name. One that is off screen goes to the middle.
      const half = (right - left) / 2, off = revealX - (left + right) / 2;
      if (Math.abs(off) > half - 60) chart.api.current?.reveal(Math.abs(off) > half ? revealX : revealX - Math.sign(off) * (half - 60));
      // eslint-disable-next-line react-hooks/exhaustive-deps -- horizontal reveal follows a new pin or the switch to scroll mode
   }, [ revealKey, scroll, pins.length ]);
   useLayoutEffect(() => {
      if (props.regionRef) props.regionRef.current = chart.api.current?.scroller ?? null;
   });
   const drawn: Range = window ?? allRange;
   function renderEvent({ event, x1, x2, left, right, name, nameX, before, barFrom, label }: EventRow, y: number) {
      const color = paletteVar(event.color), live = liveEvents.has(event.id), lit = hot.has(event.id), isSelected = selected === event.id;
      const r = lit || live ? 4.2 : event.importance === 'major' ? 3.9 : 3.3;
      // The selected event always has its full label: `addLit` gives it one where the resting rows had no room.
      return <g key={event.id} data-event={event.id} {...entryHit('event', event.id, event.summary ? txt(event.title, locale) : undefined)}>
         <rect x={left - 1} y={y-7} width={Math.max(14, right - left + 2)} height={14}
            fill={isSelected ? 'var(--select-soft)' : 'transparent'} stroke={isSelected ? 'var(--gilt)' : 'none'} rx={3} />
         {lit && <path data-main-pinch-glyph="" d={textShape(event.textKind, x1, y, r+2.6)} stroke="var(--gilt)" fill="none" />}
         {x2 > x1 + 1 && (barFrom ? [ [x1, x1 + 5], [barFrom, x2] ] : [ [x1, x2] ]).map(([a, b]) =>
            <rect key={a} x={a} y={y-2.5} width={b-a} height={live ? 7 : 5} rx={2} fill={color} opacity={event.textKind && 0.45} />)}
         {(event.textKind || x2 <= x1 + 1) && <TextMark kind={event.textKind} x={x1} y={y} r={r} color={color} pinch />}
         {label && <text x={nameX} y={y+4} textAnchor={before ? 'end' : undefined} style={{ fill: `color-mix(in oklab, ${color} 48%, var(--ink))`, fontWeight: live || lit ? 700 : 500 }}>{name}</text>}
      </g>;
   }
   function entryHit(kind: 'event' | 'person' | 'group', id: string, cardName?: string) {
      return { className: 'main-hit', onClick: (e: React.MouseEvent<SVGElement>) => {
         e.stopPropagation();
         const actions = handlers.current;
         const tap = actions.isTouchClick(e);
         if (actions.pick({ kind, id }, tap) && !tap && !actions.narrow && cardName) {
            actions.openCard({ id, name: cardName }, markAnchor(e.currentTarget, e.currentTarget, e.detail ? e.clientX : undefined));
         }
      } };
   }
   // Lanes memoised on what is live (I-5): a year step that changes no live entry draws nothing new here.
   const laneLayer = useMemo(() => <WindowTrack width={W} start={scale.mainStart} end={scale.mainEnd} keepRight>
      {texts.map(e => renderEvent(e, textY(writingAxis, e.row)))}
      {bible.map(e => renderEvent(e, offsets.events! + 22 + e.row*15))}
      {people.map(p => {
         const y = offsets.people! + 30 + p.row*23, isSelected = selected === p.id, lit = isSelected || hot.has(p.id), live = livePeople.has(p.id);
         return <g key={p.id} {...entryHit('person', p.id)}>
            {isSelected && <rect x={p.left - 4} y={y - 18} width={p.right - p.left + 6}
               height={p.row < 0 ? 22 : 24} rx={3} fill="var(--select-soft)" stroke="var(--select)" />}
            <text x={p.nameX} y={y-6} style={{ fontWeight: live || lit ? 700 : 500 }}>{p.name}</text>
            <LifeBar {...p} x2={Math.max(p.x1+3,p.x2)} y={y} height={live ? 6 : 4} color={lit ? 'var(--gilt)' : paletteVar(p.person.color)} opacity={lit || live ? 1 : 0.62} />
         </g>;
      })}
      {rest.powers.map(({ group, x1, x2 }) => {
         // The band prints the short name when the group has one (M-10); the card and the label keep the full name.
         const name = txt(group.name, locale), label = txt(group.short ?? group.name, locale), color = paletteVar(group.color), y = offsets.world! + 12;
         const max = Math.floor((x2-x1-4)/6);
         const drawn = label.length <= max ? label : max > 0 ? label.slice(0,max-1)+'…' : '';
         return <g key={group.id} {...entryHit('group', group.id, name !== drawn ? name : undefined)}>
            <rect x={x1} y={y} width={Math.max(2,x2-x1)} height={16} fill={color} fillOpacity={0.26}
               stroke={selected === group.id ? 'var(--select)' : color} /><text data-group-band={group.id} x={x1+2} y={y+12}>{drawn}</text>
            {/* A band too short for its name has it above, on the line of the lane's name, while it is selected. */}
            {selected === group.id && drawn !== label && <text x={scroll ? x1 : Math.max(x1, pastName('world'))} y={y - 8}>{label}</text>}
         </g>;
      })}
      {world.map(e => renderEvent(e, offsets.world! + worldTop + e.row*13))}
   </WindowTrack>,
   // eslint-disable-next-line react-hooks/exhaustive-deps -- renderEvent and the live sets follow liveKey
   [texts, bible, world, people, rest, offsets, scale, hot, selected, locale, liveKey, handlers]);
   return <>
      {[peopleFile, eventsFile].map((file, i) => file.status === 'error' && <ErrorState key={i} title={t('timeline.error.title')} error={file.error} onRetry={file.retry} />)}
      {options.yearLine && <YearLineControls {...{ line, scale, store, window, touch }}
         peopleCount={narrow && yearX !== null && people.length ? t('timeline.main.yearCount', { count: livePeople.size, total: people.length }) : null} />}
      <div className="main-period-head">
      <VisibleStrip sink={visibleSink} segments={segments} allRange={allRange} window={window} liveWindow={liveWindow} onWindow={props.onWindow} yearMark={year} />
      {/* Touch (design I-4): the year sticks to the top of the screen under the period strip, also with the lower axis
          in view; a sideways drag on it moves the year as the flag does. */}
      {touch && options.yearLine && <div className="main-year-row">
         {yearX !== null && year !== null && <div ref={chipRef} className="main-year-chip" data-main-year-chip="" onPointerDown={e => {
            if (e.button !== 0) return;
            const box = host.current!.getBoundingClientRect(), from = box.left + yearX * (box.width || W) / W, start = e.clientX;
            e.currentTarget.setPointerCapture?.(e.pointerId);
            const target = e.currentTarget;
            let moved = false;
            const move = (ev: PointerEvent) => {
               if (!moved && Math.abs(ev.clientX - start) < 4) return;
               moved = true;
               const value = pointerYear(from + ev.clientX - start);
               if (value !== null) line.pin(value);
            };
            const stop = () => {
               target.removeEventListener('pointermove', move); target.removeEventListener('pointerup', up); target.removeEventListener('pointercancel', stop);
               chipDrag.current = null;
            };
            // A tap that does not drag goes to what is under the chip, e.g. a chapter mark (code n-2).
            const up = (ev: PointerEvent) => {
               stop();
               if (moved) return;
               target.style.pointerEvents = 'none';
               const under = document.elementFromPoint?.(ev.clientX, ev.clientY);
               target.style.pointerEvents = '';
               under?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: ev.clientX, clientY: ev.clientY, detail: 1 }));
            };
            chipDrag.current?.();
            chipDrag.current = stop;
            target.addEventListener('pointermove', move);
            target.addEventListener('pointerup', up);
            target.addEventListener('pointercancel', stop);
         }}><YearReadout year={year} pinned={line.pinned} /></div>}
      </div>}
      </div>
      <ChartScroll ref={chart.api} width={W} label={t('timeline.view.main.title')} scale={scale} window={drawn}
         onVisible={range => visibleSink.current?.(range)} hostProps={{ className: 'main-drawing',
            // A zone handle or the year flag's handle drags itself, not the window.
            onPointerDownCapture: e => { resizing.current = e.target instanceof Element && !!e.target.closest('.tl-zone-handle, .' + YEAR_FLAG_HIT_CLASS); },
            onMouseLeave: () => {
               pinnedAt.current = null;
               line.onLeave();
               if (hoverAt.current) { hoverAt.current = null; props.onHover(null); }
            } }}>
         <svg viewBox={`0 0 ${W} ${height}`} role="img" aria-label={[summary, ...pills.map(pill => pill.description)].filter(Boolean).join(' ')}
            {...pointer} onMouseMove={e => {
               if (!options.yearLine || touch || e.buttons || dragging()) return;
               const year = pointerYear(e.clientX);
               if (year === null) line.onLeave();
               else line.onMove(year);
            }}
            onClick={e => {
               if (dragged()) return;
               if (card && !isTouchClick(e)) return;
               // Narrow: a tap that misses every mark by a little still reaches the nearest chapter (1.2).
               // A tap near a chapter selects it even with the year line on (M-2); any other tap moves the line.
               const near = chaptersNear(e);
               if (near?.length) tapChapters(near);
               else if (options.yearLine) {
                  const year = pointerYear(e.clientX);
                  if (year === null) line.release();
                  else line.onClick(year);
               } else if (props.onClear) props.onClear();
               else { pins.forEach(props.onPin); props.onTarget(null); props.onHover(null); }
            }}>
            <defs><marker id={id} viewBox="0 0 8 8" refX={7} refY={4} markerWidth={6} markerHeight={6} orient="auto">
               <path d="M0 0L8 4L0 8Z" fill="context-stroke" /></marker>
               {(['left', 'right'] as const).map(side => <linearGradient key={side} id={`${id}-fade-${side}`} x1={side === 'left' ? 0 : 1} x2={side === 'left' ? 1 : 0}>
                  <stop offset="0" style={{ stopColor: 'var(--gilt)', stopOpacity: 0 }} /><stop offset="1" style={{ stopColor: 'var(--gilt)' }} /></linearGradient>)}</defs>
            <WindowTrack width={W} start={scale.mainStart} end={scale.mainEnd}>
               <Backdrop {...{ store, scale, offsets, widths, names, open }} hidden={hiddenNames} axes={axisYears} grid={restYears[1]} />
            </WindowTrack>
            <Backdrop {...{ store, scale, offsets, widths, names, open }} hidden={hiddenNames} axes={axisYears} grid={restYears[1]} fixed />
            <WindowTrack width={W} start={scale.mainStart} end={scale.mainEnd} keepRight>
               {curveLayer}
               {lanes.has('texts') && <FoundCurves {...{ store, scale, texts, writingAxis, referredAxis, selected }} rowOf={id => targetEvents.get(id)} />}
               {litList.map((c, i) => {
                  const isFocus = c.chapter === focus;
                  const opacity = 0.95 * (c.lowConfidence ? 0.6 : 1);
                  const { name, named, date, mode, direction } = referenceText(c.item, store, locale);
                  const showLanding = c.hiddenZone || !!c.outside || c.item.target === 'future' || visible(c.item.at, scale);
                  const y1 = curveStart(c.chapter, c.x1);
                  const eventY = c.item.target === 'event' ? targetEvents.get(c.item.event) : undefined;
                  // The landing year is on the axis (M-4); a hidden or outside landing says where it went.
                  // A target with no name ("Period") prints no name, only where it went when that is off the axis (m-7).
                  const nameLabel = c.hiddenZone ? '→ ' + (named ? name : date) + ' ' + t('timeline.main.hidden')
                     : c.outside ? (c.outside === 'left' ? '← ' : '→ ') + (named ? name + ' · ' : '') + date + ' ' + t('timeline.main.outside') : named ? name : '';
                  // Landing and arrow labels draw at the inherited regular weight.
                  const nameWidth = textWidth(nameLabel);
                  const dx = c.outside === 'left' ? scale.mainStart + 2 : Math.max(34, Math.min(W - nameWidth - 5, c.x2 + 5));
                  // Two chapters with one landing print its name once, as a year on the axis.
                  const nameKey = nameLabel + c.x2;
                  const nameRow = showLanding && !eventY && nameLabel && !(nameKey in kept.rows)
                     ? kept.rows[nameKey] = [lastRows[nameKey] ?? 0, 0, 1].find(row => nameBoxes.fits(dx, row * 14, nameWidth, 1, 3)) : undefined;
                  const modeLabel = c.forward ? mode+' '+direction : direction+' '+mode;
                  const middle = (c.x1 + c.x2)/2, modeWidth = textWidth(modeLabel) + 12;
                  const [head, tail] = c.outside ? splitCurve(c.x1, y1, c.x2, referredAxis - 4, 12) : [null, null];
                  return <g key={c.chapter + '/' + i} pointerEvents="none">
                     {head ? <g data-main-outside={c.outside} stroke={c.color} fill="none" opacity={opacity} strokeWidth={c.width}>
                        <path d={head} strokeDasharray={c.dash} /><path d={tail} strokeDasharray="2 3" /></g>
                        : <path data-window-connector={c.x2 > scale.mainEnd ? "" : undefined} d={c.hiddenZone ? c.d ?? undefined : curve(c.x1, y1, c.x2, referredAxis - 4)} stroke={c.color} fill="none" opacity={opacity}
                        strokeWidth={c.width} strokeDasharray={c.dash} markerEnd={marker} />}
                     {isFocus && options.arrowLabels && Math.abs(c.x1-c.x2) > modeWidth && modeRows.place(middle-modeWidth/2, middle+modeWidth/2, 1) >= 0 &&
                        <text x={middle} y={(writingAxis+referredAxis)/2} textAnchor="middle">{modeLabel}</text>}
                     {eventY && <path d={`M${c.x2} ${referredAxis+3}V${eventY-7}`} stroke="var(--gilt)" strokeDasharray="1 3" />}
                     {nameRow !== undefined && <><path d={`M${c.x2} ${referredAxis}L${dx} ${offsets.names+nameRow*14-4}`} stroke={c.color} />
                        <text x={dx} y={offsets.names+nameRow*14}>{nameLabel}</text></>}
                  </g>;
               })}
               {lanes.has('prophecies') && store.prophecies().map(p => {
                  const entry = store.get(p.chapters[0]);
                  if (entry?.kind !== 'chapter' || !entry.row.written || (props.book && entry.row.book !== props.book)) return null;
                  const mark = markById.get(entry.row.id);
                  const written = whenMid(entry.row.written);
                  // Only a drawn chapter has prophecy curves, except the focus or a pin, from the window's edge (I-3).
                  const lit = hot.has(p.id);
                  const x = mark?.x ?? (written === null || !(lit && (entry.row.id === focus || pins.includes(entry.row.id))) ? null : clippedX(written, scale));
                  if (x === null) return null;
                  const detailStart = focusProps.includes(p.id) ? nextDetail : null;
                  if (detailStart !== null) nextDetail = detailStart + p.fulfilments.length * 15;
                  const match = p.fulfilments.some(f => fulfilmentMatches(f, target));
                  return <Fragment key={p.id}><ProphecyLines store={store} prop={p} chapter={entry.row} hot={lit} viewWidth={W} {...{ x, scale, offsets, detailStart, target, marker }}
                     allCurves={options.allCurves} hideLow={options.hideLow} />
                     {mark && <g {...chapterHit(entry.row.id, false)}><rect x={x-6} y={56} width={12} height={12} fill="transparent" />
                        <path data-main-pinch-glyph="" d={diamond(x, 62, lit || match ? 5.5 : 4)} fill="var(--gilt)" opacity={lit || match ? 1 : 0.5} /></g>}</Fragment>;
               })}
            </WindowTrack>
            {/* The year line runs under the chapter marks and above the curves (design m-9). */}
            {yearX !== null && year !== null && <YearFlag x={yearX} year={year} pinned={line.pinned} height={height} viewWidth={flagViewWidth(yearX)}
               onDrag={touch || line.pinned ? clientX => { const value = pointerYear(clientX); if (value !== null) line.pin(value); } : undefined} />}
            {lanes.has('writing') && <foreignObject className="main-pinch-canvas" width={W} height={referredAxis + 5}
               aria-hidden="true" pointerEvents="none">
               <canvas ref={pinchCanvas} style={{ width: W, height: referredAxis + 5 }} />
            </foreignObject>}
            <WindowTrack width={W} start={scale.mainStart} end={scale.mainEnd} keepRight={hasRightMarks}>
               {markLayer}
               {lanes.has('writing') && <g>{[...activeMarks].map(([chapterId, level]) => {
                  const mark = markById.get(chapterId);
                  if (!mark) return null;
                  const { x, chapter } = mark;
                  const y = markY(mark, writingAxis), r = markRadius(mark, widerSquares), pin = pins.indexOf(chapterId);
                  return <g key={chapterId} pointerEvents="stroke" {...chapterHit(chapterId)}>
                     {target && chapter.refersTo?.some(item => referenceMatches(item, target)) &&
                        <circle cx={x} cy={y} r={r+6} fill="none" stroke="var(--gilt)" strokeWidth={1.3} />}
                     {pin >= 0 && <circle cx={x} cy={y} r={r+4} fill="none" stroke={pinColors[pin]} strokeWidth={1.6} />}
                     {level === 'focus' && <circle cx={x} cy={y} r={r+2} fill="none" stroke="var(--select)" strokeWidth={1.6} />}
                  </g>;
               })}</g>}
               {labelLayer}
               <rect data-axis-hit="" className="main-hit" x={scale.mainStart} y={referredAxis-12} width={scale.end-scale.mainStart}
                  height={26} fill="transparent" onClick={e => { e.stopPropagation(); selectAxis(localX(e.clientX)); }} />
            </WindowTrack>
            {laneLayer}
            {pills.map(({ lane, y, text }) => <Pill key={lane} y={y}>{text}</Pill>)}
            {/* The selected years, last: above curves, ticks and the year line, each on a plate (M-4, I-2). */}
            <WindowTrack width={W} start={scale.mainStart} end={scale.mainEnd} keepRight>
               <g pointerEvents="none" data-main-axis-years="">
                  {axisYears.map((layout, axis) => {
                     const y = axis === 0 ? writingAxis : referredAxis;
                     return <g key={axis}>
                        {layout.bars.map(b => b.fade
                           // An open span: a short bar fading out on its open side, not the whole axis (design n-1).
                           ? <rect key={b.key} className="main-axis-bar" data-fade={b.fade} x={b.x1} y={y - 2} width={b.x2 - b.x1} height={4} fill={`url(#${id}-fade-${b.fade})`} />
                           : <path key={b.key} className="main-axis-bar" d={`M${b.x1} ${y}H${b.x2}`} stroke="var(--gilt)" strokeWidth={4} />)}
                        {layout.marks.map((m, i) => <path key={i} d={`M${m.x} ${y - 5}v10`} stroke={m.color} strokeWidth={1.6} />)}
                        {layout.plates.map(p => {
                           const ty = axisPlateY(axis, y, p.row), [a, b] = p.box;
                           return <g key={p.key} className="main-axis-plate" data-axis={axis} data-year={p.year}>
                              <rect x={a} y={ty - 12} width={b - a} height={PLATE_HEIGHT} rx={3} fill="var(--bg-sunken)" stroke={p.color} />
                              <text className="main-axis-year" x={p.x} y={ty} textAnchor={p.anchor}
                                 style={{ fontSize: AXIS_FONT, fontWeight: p.weight, fill: 'var(--ink)' }}>{p.text}</text></g>;
                        })}
                     </g>;
                  })}
               </g>
            </WindowTrack>
            {!open && <g onClick={e => e.stopPropagation()} onPointerDown={e => e.stopPropagation()}>
               {/* Handles work in the drawing's units; the reader's widths stay in MAIN_WIDTH units. */}
               <ZoneHandles handles={([
                  ...(widths.modern ? [{ zone: 'gap' as const, x: scale.mainEnd, width: widths.gap, min: 20, max: 96, def: 52, snap: 12, onPast: openYears }] : []),
                  { zone: 'modern' as const, x: scale.gapEnd, width: widths.modern, min: 44, max: 340, def: 160, snap: 26 },
                  { zone: 'future' as const, x: scale.modernEnd, width: widths.future, min: 44, max: 260, def: 140, snap: 26 },
               ]).map(h => ({ ...h, min: h.min * zoneFactor, max: h.max * zoneFactor, def: h.def * zoneFactor, snap: h.snap * zoneFactor }))}
                  viewWidth={W} top={writingAxis === 30 ? 27 : writingAxis + 10} bottom={referredAxis - 16} height={height}
                  onChange={(zone, width) => props.onZone(zone, Math.round(width / zoneFactor))} />
            </g>}
         </svg>
         {/* Over the squares or, where a phone's lane names stick to the edge of the screen, over the handles between the axes. */}
         {!open && widths.gap > 0 && <OpenYearsButton x={(scale.mainEnd + scale.gapEnd) / 2 / W}
            y={(narrow && writingAxis > 30 ? writingAxis + 34 : 33) / height} onOpen={() => {
               if (dragged()) return;
               flushSync(openYears);
               // The button went with the break: the reader goes on from the title of what it opened.
               host.current?.closest('.main-well')?.querySelector<HTMLElement>('.main-chapter-header')?.focus({ preventScroll: true });
            }} />}
         {/* Between the names of the eras and those of the books. */}
         {open && <CloseYears className="main-close-years" style={{ top: (writingAxis > 30 ? narrow ? 32 : 28 : 64) / height * 100 + '%', '--at': closeAt(window, scale) / W * 100 + '%' } as React.CSSProperties}
            onClose={() => {
               if (dragged()) return;
               flushSync(props.onCloseYears);
               host.current?.querySelector<HTMLElement>('.main-open-years')?.focus({ preventScroll: true });
            }} />}
         <div className="tl-lane-labels">
            {pills.map(({ lane, y, text }) =>
            <span key={lane} className="tl-lane-label" aria-hidden="true" style={laneLabelStyle(y - 10, W)}>{text}</span>)}</div>
         {card && <ChartCard anchor={card.anchor} name={card.item.name} dialog={dialog} onClose={closeCard}
            details="main-selection-details">{picked[0]?.summary ? <EventSummary event={picked[0]} /> : <strong>{card.item.name}</strong>}</ChartCard>}
      </ChartScroll>
      {props.below}
      <LegendDisclosure>
         <DotLegend title={t('timeline.legend.lands')} items={landLegend(store.core(), locale)} />
         {kinds.size > 0 && <TextLegend kinds={kinds} />}
         <div className="main-legend"><span className="main-gold">{t('timeline.main.goldRing')}</span>
            {(['marks','back','forward','isEvent','glyphs'] as const).map(key => <span key={key}>{t(`timeline.main.legend.${key}`)}</span>)}</div>
         <DotLegend title={t('timeline.legend.sections')} items={sectionLegend(t)} />
         <div className="main-legend"><svg aria-hidden="true" width={52} height={14}><LifeBar x1={20} x2={47} y={7} height={4} color="var(--ink-2)" bornKnown={false} diedKnown /></svg>
            {t('timeline.legend.uncertain')}</div>
      </LegendDisclosure>
      <ChartTable caption={t('timeline.table.caption', { window: windowLabel(window, locale) })} rows={later ? laterTable : chapterRows}
         columns={later ? [{ key: 'chapter', label: t('timeline.kind.event') }, { key: 'written', label: t('timeline.entry.when') },
            { key: 'name', label: t('timeline.main.later.what') }] : [{ key: 'chapter', label: t('timeline.kind.chapter') }, { key: 'written', label: t('timeline.entry.written') },
            { key: 'name', label: t('timeline.main.refersTo') }, { key: 'mode', label: t('timeline.main.mode') }, { key: 'date', label: t('timeline.main.landing') }]} />
   </>;
}
