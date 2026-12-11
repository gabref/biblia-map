import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type RefObject } from 'react';
import { ErrorState } from '../../../components/ErrorState';
import { Button } from '../../../components/ui/Button';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { useLocale, useT } from '../../../i18n';
import type { RouteParams } from '../../../routing/routes';
import type { TimelineStore } from '../../../timeline/data/store';
import { useEnsureMinor, useResolvedEntry, useTimeline } from '../../../timeline/data/hooks';
import { formatDated, formatRange, isSpan } from '../../../timeline/format/dates';
import { txt } from '../../../timeline/format/text';
import { buildPeriodSegments, type PeriodSegment } from '../../../timeline/scale/periods';
import { TICK_ROW_PX } from '../../../timeline/scale/ticks';
import type { Tick, TimeScale } from '../../../timeline/scale/timeScale';
import { clampWindow, panWindow, zoomWindow, windowLabel } from '../../../timeline/scale/windows';
import { ChartScroll, drawnWidth, useChartScroll } from '../../../timeline/ui/ChartScroll';
import { ChartCard, useChartCard, type CardAnchor } from '../../../timeline/ui/ChartCard';
import { ChartTable } from '../../../timeline/ui/ChartTable';
import { useLiveWindow, type LiveWindow } from '../../../timeline/ui/liveWindow';
import { PeriodStrip } from '../../../timeline/ui/PeriodStrip';
import { EntrySelection, SelectionBack, SelectionList, SelectionSheet } from '../../../timeline/ui/SelectionSheet';
import { TimelineFilters, useTimelineNarrow, useTimelineScroll } from '../../../timeline/ui/TimelineFilters';
import { TimelineGate } from '../../../timeline/ui/TimelineGate';
import { TimelineLayout } from '../../../timeline/ui/TimelineLayout';
import { YEAR_FLAG_HIT, YEAR_FLAG_SLOP, YearFlag, YearReadout } from '../../../timeline/ui/YearFlag';
import { snapYear, yearMarkColors } from '../../../timeline/ui/yearLine';
import { useCommittedRef } from '../../../timeline/ui/useCommittedRef';
import { WindowTrack } from '../../../timeline/ui/WindowTrack';
import { usePinchWindow, useWindowGesture } from '../../../timeline/ui/useWindowGesture';
import { useTimeChartWheel } from '../../../timeline/ui/wheel';
import { formatWindow, parseWindow, parseYear, setViewParams, useViewParam } from '../../../timeline/urlState';
import { FIRST_FILES, type TimelineViewProps } from '../../../timeline/views';
import { createRegionYearSource, useRegionYear, type RegionYearSource } from './regionYear';
import { alternativeDates, regionDate } from './regionDates';
import { PersonPanels } from './PersonPanels';
import { RegionLane, type RegionCard } from './RegionLane';
import { filterCount, RegionsControls, RegionsLegends, RegionsZoomBar } from './RegionsControls';
import { budgetCollapsed, chartLayout, emptyLanes, entryMarkX, GUTTER, HEADER, laneContents, LANE_TYPES, notableYears, regionEras, regionScale, regionTicks, yearsPerUnit, selectedYears, type RegionAxis, type RegionAxisDrawing, type FamilyLayout, type LaneType, VIEW_WIDTH } from './regionsLayout';
import './regions.css';

type WindowRange = [number, number];
function toggle<T>(set: ReadonlySet<T>, id: T): Set<T> {
   const next = new Set(set);
   if (!next.delete(id)) next.add(id);
   return next;
}
const NONE: ReadonlySet<string> = new Set();
const FLAG_TOP = 4;

/** What the selection sheet shows (design 4.5): the selected person, or the events under one tap. */
type Sheet = { kind: 'person' } | { kind: 'chapter'; id: string } | { kind: 'events'; ids: string[]; picked: string | null };

/** The strip re-renders on its own as the chart scrolls, so the lanes do not re-render with it. */
function RegionsStrip({ visible: register, yearSource, yearKey, yearMark, ...props }: {
   visible: RefObject<((range: WindowRange | null) => void) | null>;
   liveWindow: LiveWindow;
   segments: PeriodSegment[]; window: WindowRange | null; allRange: WindowRange; onWindow(next: WindowRange | null): void; yearMark: number; yearSource: RegionYearSource; yearKey: string;
}): React.ReactElement {
   const [ visible, setVisible ] = useState<WindowRange | null>(null);
   useLayoutEffect(() => {
      register.current = setVisible;
      return () => { register.current = null; };
   }, [register]);
   const liveYear = useRegionYear(yearSource, yearKey, yearMark);
   return <PeriodStrip {...props} yearMark={liveYear} visible={visible} />;
}

function EventSelection({ store, id, params }: { store: TimelineStore; id: string; params: RouteParams }): React.ReactElement | null {
   return <EntrySelection store={store} entry={useResolvedEntry(store, id)} params={params} id={id} />;
}

/** The sheet of a tapped chapter dot: the chapter, then a row per writer that selects the person (R-3). */
function ChapterSelection({ store, id, params, onWriter }: {
   store: TimelineStore; id: string; params: RouteParams; onWriter(id: string): void;
}): React.ReactElement | null {
   const t = useT(), locale = useLocale();
   const entry = useResolvedEntry(store, id);
   const writers = entry.status === 'found' && entry.entry.kind === 'chapter'
      ? entry.entry.row.writers.flatMap(writer => { const found = store.get(writer); return found?.kind === 'person' ? [ found.row ] : []; }) : [];
   return <EntrySelection store={store} entry={entry} params={params} id={id} extra={writers.length > 0 &&
      <div className="regions-writers">{writers.map(person =>
         <Button key={person.id} onClick={() => onWriter(person.id)}>{t('timeline.regions.writerRow', { name: txt(person.name, locale) })}</Button>)}</div>} />;
}

/** Width changes smaller than this (CSS px) keep the lanes' layout (final review m-13). */
const CHART_WIDTH_STEP = 8;
/** After a resize has been still this long (ms), the exact width is committed. */
const SETTLE_MS = 150;
/** The year line spans the lane stack, including placeholders for virtualized lanes. The flag is in the axis above. */
function RegionsCursor({ scale, year: fallback, pinned, chartWidth, viewWidth, yearSource, yearKey }: {
   scale: TimeScale; year: number; pinned: boolean; chartWidth: number; viewWidth: number; yearSource: RegionYearSource; yearKey: string;
}) {
   const year = useRegionYear(yearSource, yearKey, fallback);
   const x = scale.x(year);
   const unit = chartWidth / viewWidth;
   const color = yearMarkColors(pinned).mark;
   return <div className="regions-cursor" aria-hidden="true">
      {x !== null && scale.inMain(x) && <div className="regions-cursor-line" style={{ left: `${100 * x / viewWidth}%`, width: (pinned ? 1.8 : 1.2) * unit,
         background: pinned ? color : `repeating-linear-gradient(${color} 0 ${4 * unit}px, transparent ${4 * unit}px ${7 * unit}px)` }} />}
   </div>;
}

/**
 * The year axis (tick labels and the year flag) over the lanes, sticky under the top bar (and, on phones, under the
 * period strip) so the year stays readable however far the chart is scrolled (R2-3). It sits outside the chart's
 * scroller, which clips on both axes, and lies over the first lane's header strip (negative margin). In scroll mode it
 * follows the scroller sideways; a pan or a pinch of the drawing is mirrored onto it.
 * On phones and touch screens the flag has no caption and can be dragged; the year is also read at the left edge (R2-4).
 */
function RegionsAxis({ scale, ticks, header, year: fallback, pinned, hasLanes, yearSource, yearKey, narrow, touch, chart, onDrag, events, viewWidth }: {
   scale: TimeScale; ticks: readonly Tick[]; header: number; year: number; pinned: boolean; hasLanes: boolean; viewWidth: number;
   yearSource: RegionYearSource; yearKey: string; narrow: boolean; touch: boolean; chart: ReturnType<typeof useChartScroll>;
   onDrag?(clientX: number): void;
   /**
    * The chart's own handlers. A tap or click on the flag's handle, which lies over the first lane, acts as one on the
    * chart; so do the hover, leave and click on the axis once it is stuck over the lanes (review M-5).
    */
   events: Pick<React.HTMLAttributes<HTMLDivElement>, 'onPointerDownCapture' | 'onClick' | 'onPointerMove' | 'onPointerLeave'>;
}) {
   const year = useRegionYear(yearSource, yearKey, fallback);
   const ref = useRef<HTMLDivElement>(null), track = useRef<HTMLDivElement>(null);
   const bare = narrow || touch;
   const x = scale.x(year);
   const showFlag = x !== null && scale.inMain(x);
   const labels = useMemo(() => hasLanes ? ticks.filter(tick => tick.label && !tick.minor) : [], [hasLanes, ticks]);
   // Phones: the readout at the left edge hides a tick label that slides under it, never half of one (design review M-1):
   // only one it really covers, not every label left of it on the row below (final audit I-7).
   const hideUnderReadout = useCallback(() => {
      const readout = ref.current?.querySelector(':scope > .tl-year-readout');
      if (!readout) {
         for (const label of ref.current?.querySelectorAll('[data-under-readout]') ?? []) label.removeAttribute('data-under-readout');
         return;
      }
      const box = readout.getBoundingClientRect();
      for (const label of ref.current?.querySelectorAll('text.regions-tick') ?? []) {
         const at = label.getBoundingClientRect();
         label.toggleAttribute('data-under-readout', at.left < box.right + 4 && at.top < box.bottom && at.bottom > box.top);
      }
   }, []);
   // Only when the drawn labels or the mode change (scrolls are handled by `follow`): a flag drag re-renders every frame,
   // and measuring there would force a layout per frame (code review N-2).
   const labelKey = labels.map(tick => tick.year + ':' + tick.label).join();
   useLayoutEffect(hideUnderReadout, [labelKey, narrow, hideUnderReadout]);
   // A press on the stuck axis that moves past the slop pans the chart (design review N-4); one that does not stays a
   // click (the year). The flag's handle stops its own presses before they get here.
   const panned = useRef(false);
   useEffect(() => {
      const scroller = chart.api.current?.scroller, host = chart.host.current, axis = ref.current;
      if (!scroller || !host || !axis) return;
      let press: { id: number; x: number; y: number; left: number; moved: boolean } | null = null;
      const down = (e: PointerEvent) => {
         panned.current = false;
         if (!axis.hasAttribute('data-stuck') || e.button !== 0) return;
         press = { id: e.pointerId, x: e.clientX, y: e.clientY, left: scroller.scrollLeft, moved: false };
         // A window (wider screens): the chart's own window drag starts from this press, and follows the pointer.
         if (!narrow) host.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: e.clientX,
            clientY: e.clientY, pointerId: e.pointerId, pointerType: e.pointerType, isPrimary: e.isPrimary, button: 0, buttons: e.buttons }));
      };
      const move = (e: PointerEvent) => {
         if (!press || e.pointerId !== press.id) return;
         const dx = e.clientX - press.x;
         if (!press.moved && Math.hypot(dx, e.clientY - press.y) < YEAR_FLAG_SLOP) return;
         press.moved = panned.current = true;
         // Phones: the chart is a scroller; the axis follows it (`follow`).
         if (narrow) scroller.scrollLeft = press.left - dx;
      };
      const up = (e: PointerEvent) => { if (press?.id === e.pointerId) press = null; };
      axis.addEventListener('pointerdown', down);
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
      return () => {
         axis.removeEventListener('pointerdown', down);
         window.removeEventListener('pointermove', move);
         window.removeEventListener('pointerup', up);
         window.removeEventListener('pointercancel', up);
      };
   }, [chart.api, chart.host, narrow]);
   const onAxisClick = (e: React.MouseEvent<HTMLDivElement>) => {
      if (panned.current) { panned.current = false; return; }
      events.onClick?.(e);
   };
   useEffect(() => {
      const scroller = chart.api.current?.scroller, host = chart.host.current, axis = ref.current, inner = track.current;
      if (!scroller || !host || !axis || !inner) return;
      const follow = () => {
         inner.style.transform = narrow ? `translateX(${-scroller.scrollLeft}px)` : '';
         if (narrow) hideUnderReadout();
      };
      const mirror = () => {
         for (const name of [ 'data-window-drag', 'data-window-pinch' ]) axis.toggleAttribute(name, host.hasAttribute(name));
         const shift = host.style.getPropertyValue('--window-shift');
         if (shift) axis.style.setProperty('--window-shift', shift);
         else axis.style.removeProperty('--window-shift');
      };
      // Stuck: the chart has moved up under the axis, which now hides the top of a lane. Then the axis takes the hits
      // itself (CSS), so nothing hidden under it answers a tap or opens a card.
      const stick = () => axis.toggleAttribute('data-stuck', axis.getBoundingClientRect().top - scroller.getBoundingClientRect().top > 2);
      follow();
      mirror();
      stick();
      window.addEventListener('scroll', stick, { capture: true, passive: true });
      scroller.addEventListener('scroll', follow, { passive: true });
      const observer = typeof MutationObserver === 'undefined' ? null : new MutationObserver(mirror);
      observer?.observe(host, { attributes: true, attributeFilter: [ 'data-window-drag', 'data-window-pinch', 'style' ] });
      return () => { window.removeEventListener('scroll', stick, { capture: true }); scroller.removeEventListener('scroll', follow); observer?.disconnect(); };
   }, [chart.api, chart.host, narrow, hideUnderReadout]);
   const style = { marginBottom: narrow ? -header - 1 : `calc(${-header / viewWidth * 100}% - 1px)` };
   return <div ref={ref} className="regions-axis" aria-hidden="true" style={style} {...events} onClick={onAxisClick}
      data-bare={bare || undefined}>
      <div ref={track} className="regions-axis-track" style={narrow ? { width: viewWidth } : undefined}>
         <svg className="regions-drawing" viewBox={`0 0 ${viewWidth} ${header}`}>
            <WindowTrack width={viewWidth} start={scale.mainStart} end={scale.mainEnd}>
               {labels.map(tick => {
                  // Selected years are bold in the selection colour and never hidden; their later rows sit TICK_ROW_PX further
                  // from the axis. The flag and its caption have their own row above all of them.
                  const selected = tick.kind === 'selected', row = tick.row ?? 0;
                  return <text key={tick.zone + tick.year} x={tick.x} y={header - 10 - row * TICK_ROW_PX} textAnchor={tick.anchor ?? 'middle'}
                     className={selected ? 'regions-axis-selected' : 'regions-tick'}>{tick.label}</text>;
               })}
            </WindowTrack>
            {showFlag && <YearFlag x={x} year={year} pinned={pinned} viewWidth={viewWidth} height={0}
               top={bare ? undefined : FLAG_TOP} onDrag={onDrag} />}
         </svg>
      </div>
      {narrow && <YearReadout year={year} pinned={pinned} />}
   </div>;
}

interface DrawingProps {
   chart: ReturnType<typeof useChartScroll>;
   window: WindowRange | null;
   liveWindow: LiveWindow;
   bounds: WindowRange;
   scale: TimeScale;
   makeScale(window: WindowRange | null): TimeScale;
   layoutPreview(scale: TimeScale): FamilyLayout[];
   families: FamilyLayout[];
   store: TimelineStore;
   selectedId: string | null;
   /** The `sel` of the URL, whatever its kind: the phone chart scrolls it into view (design review I-5). */
   revealId: string | null;
   span: number;
   pageNarrow: boolean;
   narrow: boolean;
   touch: boolean;
   chartWidth: number;
   /** The drawing's width in viewBox units: VIEW_WIDTH, or the box's own width where that is narrower (font-aware layout). */
   viewWidth: number;
   year: number;
   pinned: boolean;
   yearSource: RegionYearSource;
   yearKey: string;
   changeWindow(window: WindowRange | null): void;
   zoomRange(from: WindowRange | null, factor: number, at: number): WindowRange | null;
   queueYear(year: number): void;
   commitYear(year?: number): void;
   setPinned(pinned: boolean): void;
   onVisible(range: WindowRange | null): void;
   onSelect(id: string): void;
   onToggle(id: string): void;
   onEvents(ids: string[]): void;
   onChapter(id: string): void;
   axis: RegionAxis;
   /** The label size and drawing units per pixel the axis is laid out for (`regionTicks`). */
   axisDrawing: RegionAxisDrawing;
   committedTicks: readonly Tick[];
   header: number;
   /** Filled in with the zoom buttons' action, which needs to know what is on screen (final audit I-1). */
   zoomSink: { zoom: ((factor: number, year: number) => void) | null };
}

/** A sampled pinch redraws only the drawing, not the surrounding controls, table or panels. */
function RegionsDrawing({ chart, window: committed, liveWindow, scale: committedScale, makeScale, layoutPreview,
   families: committedFamilies, bounds, store, span, narrow, pageNarrow, touch, chartWidth, viewWidth, year, pinned, yearSource, yearKey,
   selectedId, revealId, changeWindow, zoomRange, queueYear, commitYear, setPinned, onVisible, onSelect: select, onToggle, onEvents, onChapter, axis, axisDrawing, committedTicks, header, zoomSink }: DrawingProps) {
   const t = useT(), locale = useLocale();
   // A phone shows a part of the drawing: on load and when the selection changes from outside the chart (a list, the
   // URL), it scrolls the selected mark, else the year flag, into the middle. A mark tapped in the chart stays put.
   const picked = useRef<string | null>(null);
   const onSelect = useCallback((id: string) => { picked.current = id; select(id); }, [select]);
   const revealX = useRef<number | null>(null);
   revealX.current = (revealId ? entryMarkX(committedFamilies, revealId) : null) ?? (revealId ? null : committedScale.x(year));
   const revealed = useRef(false);
   useEffect(() => {
      const chosenHere = revealId !== null && picked.current === revealId;
      picked.current = null;
      const x = revealX.current, api = chart.api.current;
      if (!narrow || chosenHere || x === null || !api) return;
      // On load the chart opens there at once; a later selection glides to it.
      const value = committedScale.invert(x);
      if (!revealed.current && value !== null && api.scroller) api.anchor(value, api.scroller.clientWidth / 2);
      else api.reveal(x);
      revealed.current = true;
      // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new selection (or the switch to narrow) moves the chart
   }, [ revealId, narrow ]);
   const pinchPreview = usePinchWindow(committed);
   const preview = pinchPreview.window;
   const scale = useMemo(() => preview === committed ? committedScale : makeScale(preview),
      [preview, committed, committedScale, makeScale]);
   const drawn = useMemo<WindowRange>(() => [scale.invert(scale.mainStart)!, scale.invert(scale.mainEnd)!], [scale]);
   const families = useMemo(() => scale === committedScale ? committedFamilies : layoutPreview(scale),
      [scale, committedScale, committedFamilies, layoutPreview]);
   // One ask per render, shared by every lane and the cursor strip; only a pinch preview needs its own.
   // A pinch preview keeps its selected label rows inside the strip the committed layout reserved (`header`).
   const ticks = useMemo(() => {
      if (scale === committedScale) return committedTicks;
      const rows = Math.floor((header - HEADER) / TICK_ROW_PX);
      return regionTicks(scale, locale, axis, axisDrawing)
         .map(tick => tick.row && tick.row > rows ? { ...tick, row: rows } : tick);
   }, [scale, committedScale, committedTicks, locale, axis, axisDrawing, header]);
   // Compare the opened view with the current one. A mount effect can flush after an early click
   // and erase a card even though the window never changed.
   const cards = useChartCard<RegionCard & { selection: string | null }>(formatWindow(committed),
      item => (!pageNarrow || !!item.cardOnly) && item.selection === revealId);
   const { open, close: closeCard, card } = cards;
   const selectionAtClick = useCommittedRef(revealId);
   const openCard = useCallback((item: RegionCard, anchor: CardAnchor) => {
      if (item.cardOnly || item.id !== selectionAtClick.current) {
         open({ ...item, selection: item.cardOnly ? selectionAtClick.current : item.id }, anchor);
      }
   }, [open, selectionAtClick]);
   const canPan = useRef(false);
   const gesture = useWindowGesture(chart, { scale, width: viewWidth, window: committed, bounds, liveWindow, pinchPreview,
      onWindow: changeWindow, onStart: closeCard, canPan: () => canPan.current, fullWindow: bounds, zoomFromFull: false, zoomRange }, narrow);
   /**
    * The zoom buttons (final audit I-1): around the year flag if it is on screen, else the middle of what is on screen;
    * that year keeps its place (on a phone, its place on screen, so the flag does not scroll away).
    */
   const zoomBy = (factor: number, flagYear: number) => gesture.zoomButton(factor, [ flagYear ]);
   // Set and cleared by one effect; the cleanup clears only its own function (StrictMode remount, W2 review m-3).
   useLayoutEffect(() => {
      zoomSink.zoom = zoomBy;
      return () => { if (zoomSink.zoom === zoomBy) zoomSink.zoom = null; };
   });
   const pointerType = useRef<string | null>(null);
   function pointerYear({ clientX }: { clientX: number }) {
      const rect = chart.host.current!.getBoundingClientRect();
      if (!rect.width) return null;
      const x = (clientX - rect.left) / rect.width * viewWidth;
      const at = scale.invert(x);
      // The snap follows the local years per unit: the full view is era-weighted.
      return at === null ? null : Math.max(drawn[0], Math.min(drawn[1], snapYear(at, yearsPerUnit(scale, x))));
   }
   const lanesToDraw = useMemo(() => families.map(family => {
      const touchesSelection = selectedId && (family.connections.some(c => c.person.id === selectedId) ||
         family.rows.some(row => row.chapters.some(({ chapter }) => chapter.writers.includes(selectedId))
            || row.kings.some(k => k.person.id === selectedId) || row.periods.some(p => p.person.id === selectedId)));
      return <RegionLane key={family.region.id} {...{ family, store, scale, span, narrow, pageNarrow, touch, onSelect, onToggle, onEvents, onChapter, ticks, yearSource, yearKey, year, viewWidth }}
         openCard={openCard} selected={touchesSelection ? selectedId : null} />;
   }), [families, store, scale, span, selectedId, openCard, narrow, pageNarrow, touch, onSelect, onToggle, onEvents, onChapter, ticks, yearSource, yearKey, year, viewWidth]);
   // The flag can be dragged on phones, touch screens and when the year is pinned (R2-4); on desktop in follow mode its
   // handle would sit under the pointer. A drag pins the year; the URL follows once the drag rests.
   const dragCommit = useRef(0);
   useEffect(() => () => window.clearTimeout(dragCommit.current), []);
   const dragYear = (clientX: number) => {
      const value = pointerYear({ clientX });
      if (value === null) return;
      if (!pinned) setPinned(true);
      queueYear(value);
      window.clearTimeout(dragCommit.current);
      dragCommit.current = window.setTimeout(() => commitYear(), 200);
   };
   const onPointerDownCapture = (e: React.PointerEvent) => {
      pointerType.current = e.pointerType;
      canPan.current = !(e.target as Element).closest('button');
   };
   const onClick = (e: React.MouseEvent) => {
      const value = pointerYear(e);
      if (value === null) return;
      // There is no pointer to follow on touch: a tap pins the year where it lands (5.9).
      if (pointerType.current === 'touch') {
         commitYear(value);
         setPinned(true);
         return;
      }
      if (!pinned) commitYear(value);
      setPinned(!pinned);
   };
   const onPointerMove = (e: React.PointerEvent) => {
      if (pinned || e.buttons || e.pointerType === 'touch') return;
      const value = pointerYear(e);
      if (value !== null) queueYear(value);
   };
   // The URL takes the year when the pointer leaves the chart, not when it crosses between the stuck axis and the lanes
   // (code review N-1).
   const onPointerLeave = (e: React.PointerEvent) => {
      const to = e.relatedTarget;
      if (to instanceof Element && (chart.host.current?.contains(to) || to.closest('.regions-axis'))) return;
      commitYear();
   };
   const axisProps = { scale, ticks, header, year, pinned, yearSource, yearKey, narrow, touch, chart, viewWidth,
      events: { onPointerDownCapture, onClick, onPointerMove, onPointerLeave } };
   return <>
   <RegionsAxis {...axisProps} hasLanes={families.length > 0} onDrag={narrow || touch || pinned ? dragYear : undefined} />
   <ChartScroll ref={chart.api} width={viewWidth} label={t('timeline.regions.title')} scale={scale} window={drawn}
      onVisible={onVisible} hostProps={{
         className: 'regions-chart',
         onPointerDownCapture,
         onPointerMove,
         onPointerLeave,
         onClickCapture: e => { if (gesture.dragged()) e.stopPropagation(); },
         onClick,
      }}>
      <div className="regions-layers">
         {lanesToDraw}
         {!families.length && <svg className="regions-drawing" viewBox={`0 0 ${viewWidth} ${header + 96}`} role="img" aria-label={t('timeline.regions.empty')}>
            {/* Centred in the plot (R2-26); the axis lies over the top `header` units. */}
            <text x={(GUTTER + scale.mainEnd) / 2} y={header + 42} textAnchor="middle" fontWeight={700}>{t('timeline.regions.empty')}</text>
            <text x={(GUTTER + scale.mainEnd) / 2} y={header + 62} textAnchor="middle" className="regions-soft">{t('timeline.regions.emptyHint')}</text>
         </svg>}
         <RegionsCursor {...{ scale, year, pinned, chartWidth, viewWidth, yearSource, yearKey }} />
      </div>
      {card && <ChartCard anchor={card.anchor} name={card.item.name} dialog={cards.dialog} onClose={closeCard}
         details={card.item.cardOnly ? undefined : 'regions-selection-details'}>{card.item.body}</ChartCard>}
   </ChartScroll>
   </>;
}

function Regions({ store, params }: { store: TimelineStore; params: TimelineViewProps['params'] }): React.ReactElement {
   const t = useT(), locale = useLocale();
   const narrow = useTimelineNarrow();
   /** The drawing scrolls sideways at its natural width (narrow, or a touch tablet, final audit I-5); `narrow` is the page frame. */
   const scroll = useTimelineScroll();
   const touch = useMediaQuery('(max-width: 760px), (pointer: coarse)');
   const core = store.core();
   const bounds: WindowRange = [ core.axis.start, core.axis.zones.find(z => z.id === 'modern')!.to! ];
   const full: WindowRange = [core.axis.start, core.axis.end];
   const rawWindow = useViewParam('win');
   const win = useMemo(() => {
      const parsed = parseWindow(rawWindow);
      // null means the biblical overview here. A full extended window has explicit endpoints.
      return parsed ? clampWindow(...parsed, bounds) ?? bounds : null;
   }, [rawWindow, bounds[0], bounds[1]]);
   const range = win ?? full;
   const span = range[1] - range[0];
   const clampYear = (value: number, [lo, hi]: WindowRange) => Math.max(lo, Math.min(hi, value));
   const routeYear = parseYear(useViewParam('year'));
   const routeYearInView = clampYear(routeYear ?? -1000, range);
   const yearKey = `${routeYear}/${rawWindow}`;
   const [yearSource] = useState(createRegionYearSource);
   const hoverYear = useRef<{ key: string; year: number } | null>(null);
   const yearFrame = useRef(0);
   useEffect(() => () => cancelAnimationFrame(yearFrame.current), []);
   const year = routeYearInView;
   const currentYear = () => hoverYear.current?.key === yearKey ? hoverYear.current.year : year;
   function queueYear(value: number) {
      if (currentYear() === value) return;
      hoverYear.current = { key: yearKey, year: value };
      if (!yearFrame.current) yearFrame.current = requestAnimationFrame(() => {
         yearFrame.current = 0;
         yearSource.publish(hoverYear.current);
      });
   }
   function commitYear(value?: number) {
      const queued = hoverYear.current;
      const next = value ?? (queued?.key === yearKey ? queued.year : null);
      cancelAnimationFrame(yearFrame.current);
      yearFrame.current = 0;
      hoverYear.current = null;
      if (next !== null && next !== routeYear) setViewParams({ year: String(next) });
      if (queued) yearSource.publish(null);
   }
   const id = useViewParam('sel');
   const selection = useResolvedEntry(store, id);
   const selected = selection.entry?.kind === 'person' ? selection.entry.row : null;
   const minor = span <= 300;
   // "All people" lists everyone (R2-12): the minor people also come in once the page is idle. A failure shows the
   // inline error with its retry above a working chart, never the view's error page.
   const idle = usePageIdle();
   const minorPeople = useEnsureMinor(store, 'people', minor || idle);
   const minorEvents = useEnsureMinor(store, 'events', minor);
   const [lanes, setLanes] = useState<Set<LaneType>>(() => new Set(LANE_TYPES));
   const [regions, setRegions] = useState<Set<string> | null>(null);
   const [pinned, setPinned] = useState(false);
   const [sheet, setSheet] = useState<Sheet | null>(null);
   // Era-weighted in the full view, linear inside a window (R2-5, Decision 5).
   const eras = useMemo(() => regionEras(store), [store, store.version]);
   // The drawing's width on screen, and in viewBox units: a box narrower than VIEW_WIDTH lays the drawing out at its own
   // width (font-aware layout), so the 11-unit text prints at 11 px or more and every label is packed at that size.
   const [chartWidth, setChartWidth] = useState(VIEW_WIDTH);
   const viewWidth = drawnWidth(chartWidth, VIEW_WIDTH, scroll);
   const makeScale = useCallback((window: WindowRange | null) => regionScale(core.axis, eras, window, GUTTER, viewWidth - GUTTER - 14),
      [core, eras, viewWidth]);
   const committedScale = useMemo(() => makeScale(win), [makeScale, win]);
   const committedContents = useMemo(() => laneContents(store, committedScale, { lanes, regions }),
      [store, store.version, lanes, regions, committedScale]);

   // The axis names what is selected (exact years) and the years with most things on them (R-1, owner rule 2026-12-09).
   const sheetEntry = sheet?.kind === 'chapter' ? store.get(sheet.id) : sheet?.kind === 'events' && sheet.picked ? store.get(sheet.picked) : null;
   const axisEntry = sheetEntry ?? selection.entry;
   const axisSelected = useMemo(() => selectedYears(axisEntry), [axisEntry]);
   const axisNotable = useMemo(() => notableYears(committedContents), [committedContents]);
   const axis = useMemo(() => ({ selected: axisSelected, notable: axisNotable }), [axisSelected, axisNotable]);
   // One era rule at every width and pointer, the Main view's (design review N-1). The labels are drawn at TICK_FONT on
   // screen at supported widths (the 13px mid-width font of M-10 is no longer needed).
   const axisDrawing = useMemo(() => ({ unitsPerPx: viewWidth / chartWidth, scroll,
      repeat: narrow || touch }), [viewWidth, chartWidth, scroll, narrow, touch]);
   const committedTicks = useMemo(() => regionTicks(committedScale, locale, axis, axisDrawing),
      [committedScale, locale, axis, axisDrawing]);
   // The strip over the first lane has room for the selected years' label rows, TICK_ROW_PX each (up to 3 more rows).
   // Where the flag can be dragged by touch it is at least as tall as the flag's handle, which then ends on the axis's
   // edge instead of hanging over the lane under it (code review N-3).
   // On mouse screens reserve a separate row for the flag and caption, even while the cursor moves.
   const header = Math.max(HEADER + TICK_ROW_PX * committedTicks.reduce((rows, tick) => Math.max(rows, tick.row ?? 0), 0)
      + (narrow || touch ? 0 : 8 + FLAG_TOP), narrow || touch ? YEAR_FLAG_HIT : 0);

   // Collapsed lanes stay local (5.9). When narrow they follow the window until a lane is toggled by hand;
   // a new window derives them again. From 900px only the hand-made set counts, as before.
   const [manual, setManual] = useState<ReadonlySet<string> | null>(null);
   const windowKey = formatWindow(win) ?? '';
   const [manualKey, setManualKey] = useState(windowKey);
   if (manualKey !== windowKey) {
      setManualKey(windowKey);
      if (narrow) setManual(null);
   }

   const chart = useChartScroll();
   const liveWindow = useLiveWindow();
   const drawing = chart.host, well = useRef<HTMLDivElement>(null);
   const geometry = useMemo(() => ({ chartWidth, viewWidth, touch, header }), [chartWidth, viewWidth, touch, header]);
   // Phones open the busiest lanes within a height budget; recomputed only when the window, the data or the filters change.
   const derived = useMemo(() => narrow ? budgetCollapsed(committedContents, committedScale, locale, geometry) : NONE, [narrow, committedContents, committedScale, locale, geometry]);
   const collapsed = manual ?? derived;
   useLayoutEffect(() => {
      const el = drawing.current!;
      const width = () => el.clientWidth || VIEW_WIDTH;
      setChartWidth(width());
      if (typeof ResizeObserver === 'undefined') return;
      // A window resize: once per frame, and only past CHART_WIDTH_STEP, since a new width lays out every lane again
      // (final review m-13); a few pixels change no row height or label size that matters. Once the size has been still
      // for SETTLE_MS the exact width is committed, so a slow drag never leaves the axis spacing a few pixels stale (W2 m-1).
      let frame = 0, settle = 0;
      const observer = new ResizeObserver(() => {
         clearTimeout(settle);
         settle = window.setTimeout(() => setChartWidth(width()), SETTLE_MS);
         if (frame) return;
         frame = requestAnimationFrame(() => {
            frame = 0;
            const next = width();
            setChartWidth(previous => Math.abs(previous - next) < CHART_WIDTH_STEP ? previous : next);
         });
      });
      observer.observe(el);
      return () => { observer.disconnect(); cancelAnimationFrame(frame); clearTimeout(settle); };
   }, [drawing]);
   // The sticky axis sits under the period strip, which is sticky on phones (R2-3): publish the strip's height.
   useLayoutEffect(() => {
      const box = well.current, strip = box?.querySelector<HTMLElement>('.tl-period');
      if (!box || !strip) return;
      const measure = () => box.style.setProperty('--regions-strip-h', `${strip.getBoundingClientRect().height}px`);
      measure();
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(measure);
      observer.observe(strip);
      return () => observer.disconnect();
   }, []);
   const base = useMemo(() => chartLayout(committedContents, committedScale, collapsed, null, locale, geometry),
      [committedContents, committedScale, collapsed, locale, geometry]);
   const selectedId = selected?.id ?? null;
   const families = useMemo(() => !selectedId ? base :
      chartLayout(committedContents, committedScale, collapsed, selectedId, locale, { ...geometry, base }),
      [committedContents, committedScale, collapsed, selectedId, locale, geometry, base]);
   const layoutPreview = useCallback((scale: TimeScale) =>
      chartLayout(laneContents(store, scale, { lanes, regions }), scale, collapsed, selectedId, locale, geometry),
      [store, store.version, lanes, regions, collapsed, selectedId, locale, geometry]);
   const hidden = useMemo(() => emptyLanes(committedContents), [committedContents]);
   const anyCollapsed = families.some(f => f.rows.some(row => row.strip));
   const noneInWindow = narrow && !manual && families.length > 0 && families.every(f => f.rows.every(row => row.strip));
   const segments = useMemo(() => {
      const segments = buildPeriodSegments(store.eras(), locale, [core.axis.start, core.axis.end]);
      if (!segments.length) {
         const label = formatRange(core.axis.start, core.axis.end, locale);
         segments.push({ lo: core.axis.start, hi: core.axis.end, label, title: label, gap: true });
      }
      // The later periods are always on the strip, so it keeps its layout when the window leaves "All" (R2-14).
      for (const zone of core.axis.zones) {
         if ((zone.id !== 'gap' && zone.id !== 'modern') || zone.from === null || zone.to === null) continue;
         const label = zone.id === 'modern' ? t('timeline.zone.modern') : formatRange(zone.from, zone.to, locale);
         segments.push({ lo: zone.from, hi: zone.to, label, title: label, gap: zone.id === 'gap' });
      }
      return segments;
   }, [store, store.version, core, locale, t]);
   const allRange = useMemo<WindowRange>(() => [ core.axis.start, core.axis.end ], [core]);
   const roots = core.regions.filter(r => !r.parent);
   const rows = useMemo(() => committedContents.flatMap(l => [ ...l.kings, ...l.periods ].map(({ person, period }) => {
      const when = period.when;
      function endpoint(side: 'from' | 'to') {
         if (isSpan(when)) {
            const edge = when[side];
            return formatDated(edge && { ...edge, chronology: edge.chronology ?? when.chronology }, locale);
         }
         const year = side === 'from' ? when.lo : when.hi;
         return formatDated(year === null ? null : { ...when, lo: year, hi: year }, locale);
      }
      return { person: txt(person.name, locale), role: t(`timeline.periodRole.${period.role}`), region: txt(l.region.name, locale),
         from: endpoint('from'), to: endpoint('to'), alternatives: alternativeDates(when, locale) };
   })), [committedContents, locale, t]);
   function changeWindow(next: WindowRange | null) {
      // A year outside the new window moves to its middle, not onto its edge (R2-20, prototype snapTo).
      const [ lo, hi ] = next ?? full, current = currentYear();
      const nextYear = current < lo || current > hi ? Math.round((lo + hi) / 2) : current;
      setViewParams({ win: formatWindow(next), ...(nextYear === routeYearInView ? {} : { year: String(nextYear) }) });
   }
   const [ zoomSink ] = useState<DrawingProps['zoomSink']>(() => ({ zoom: null }));
   /** Ctrl + wheel zooms around the pointer (`at`); the zoom buttons around what is on screen (final audit I-1). */
   function zoom(factor: number, at?: number) {
      if (at === undefined && zoomSink.zoom) return zoomSink.zoom(factor, currentYear());
      at ??= currentYear();
      if (!win && factor < 1) return;
      const next = zoomWindow(range, factor, clampYear(at, range), bounds);
      changeWindow(next ?? bounds);
   }
   function step(delta: number) {
      const next = clampYear(currentYear() + delta, bounds);
      const shift = next - clampYear(next, range);
      setPinned(true);
      setViewParams({ year: String(next), ...(shift ? { win: formatWindow(clampWindow(range[0] + shift, range[1] + shift, bounds)) } : {}) });
   }
   // Ctrl + wheel: on the well (strip + chart) from 900px, as before; on the chart's host in scroll mode (4.2).
   const wheelTarget = useMemo<RefObject<HTMLElement | null>>(() => ({
      get current() { return scroll ? drawing.current : well.current; },
   }), [scroll, drawing]);
   useTimeChartWheel(wheelTarget, (factor, fraction) => zoom(factor,
      committedScale.invert(Math.max(GUTTER, Math.min(committedScale.mainEnd, fraction * viewWidth)))!));
   const zoomRange: DrawingProps['zoomRange'] = (from, factor, value) =>
      zoomWindow(from ?? full, factor, clampYear(value, range), bounds);
   function select(id: string | null) { setViewParams({ sel: id }); }
   // A mark in the chart: the inline panel fills in; when narrow the selection sheet opens over the chart (4.5).
   function selectMark(id: string) {
      select(id);
      if (narrow) setSheet({ kind: 'person' });
   }
   const visible = useRef<((range: WindowRange | null) => void) | null>(null);
   const returnFocus = useMemo<RefObject<HTMLElement | null>>(() => ({ get current() { return chart.api.current?.scroller ?? null; } }), [chart.api]);
   const setCollapsed = (next: ReadonlySet<string>) => { setManual(next); setManualKey(windowKey); };
   const actions = useCommittedRef({ selectMark, setCollapsed, collapsed });
   const onSelect = useCallback((id: string) => actions.current.selectMark(id), [actions]);
   const onToggle = useCallback((id: string) => actions.current.setCollapsed(toggle(actions.current.collapsed, id)), [actions]);
   const onEvents = useCallback((ids: string[]) => setSheet({ kind: 'events', ids, picked: ids.length === 1 ? ids[0] : null }), []);
   const onChapter = useCallback((chapter: string) => setSheet({ kind: 'chapter', id: chapter }), []);
   const zoomProps = { window: win, zoom: (factor: number) => zoom(factor), pan: (fraction: number) => changeWindow(panWindow(range, fraction, bounds)), reset: () => changeWindow(null) };
   return <>
      <TimelineFilters count={filterCount({ lanes, regions, roots, set: store.set })}>
         <RegionsControls lanes={lanes} toggleLane={type => setLanes(toggle(lanes, type))} regions={roots} selectedRegions={regions}
            toggleRegion={id => setRegions(toggle(regions ?? new Set(roots.map(r => r.id)), id))}
            collapse={all => setCollapsed(all ? new Set(roots.map(r => r.id)) : NONE)} {...zoomProps} />
      </TimelineFilters>
      {[minorPeople, minorEvents, selection].map((state, i) => state.status === 'error' &&
         <ErrorState key={i} title={t('timeline.error.title')} error={state.error} onRetry={state.retry} />)}
      <section className="regions-well" aria-label={t('timeline.regions.title')}>
         <div ref={well}>
            <RegionsStrip visible={visible} segments={segments} window={win} liveWindow={liveWindow} allRange={allRange} onWindow={changeWindow} yearMark={year} {...{ yearSource, yearKey }} />
            <RegionsDrawing window={win} liveWindow={liveWindow} scale={committedScale} onVisible={range => visible.current?.(range)}
               {...{ chart, bounds, makeScale, layoutPreview, families, store, selectedId, revealId: id, span, narrow: scroll, pageNarrow: narrow, touch, chartWidth, viewWidth, year,
                  pinned, yearSource, yearKey, changeWindow, zoomRange, queueYear, commitYear, setPinned, onSelect, onToggle, onEvents, onChapter, axis, axisDrawing, committedTicks, header, zoomSink }} />
         </div>
         {narrow && <div className="regions-under">
            <RegionsZoomBar {...zoomProps} />
            {anyCollapsed && <div className="regions-show-all">
               {noneInWindow && <p>{t('timeline.regions.noneInWindow')}</p>}
               <Button onClick={() => setCollapsed(NONE)}>{t('timeline.regions.showAll')}</Button>
            </div>}
         </div>}
         {!!hidden.length && <p className="caption">{t('timeline.regions.hiddenEmpty', {
            names: roots.filter(r => hidden.includes(r.id)).map(r => txt(r.name, locale)).join(', '),
         })}</p>}
         <div className="tl-seg"><button type="button" aria-pressed={pinned} onClick={() => { commitYear(); setPinned(!pinned); }}>
            {t(pinned ? 'timeline.regions.releaseYear' : 'timeline.regions.pinYear')}</button>
            <button type="button" aria-pressed={!!win && win[1] > 150}
               onClick={() => setViewParams({ win: '80..2050', year: String(Math.max(currentYear(), 325)) })}>{t('timeline.regions.after100')}</button></div>
         <RegionsLegends />
         <ChartTable caption={t('timeline.table.caption', { window: windowLabel(win, locale) })} rows={rows}
            columns={[ { key: 'person', label: t('timeline.regions.person') }, { key: 'role', label: t('timeline.regions.role') },
               { key: 'region', label: t('timeline.kind.region') }, { key: 'from', label: t('timeline.regions.from') }, { key: 'to', label: t('timeline.regions.to') },
               { key: 'alternatives', label: t('timeline.entry.altDating') } ]} />
      </section>
      <PersonPanels store={store} params={params} person={selected} event={selection.entry?.kind === 'event' ? selection.entry : null} minor={minor} year={year} {...{ yearSource, yearKey }} pinned={pinned} touch={touch} select={select} step={step}
         message={t(!id ? 'timeline.regions.pickPerson' : selection.status === 'loading' ? 'timeline.loading' : 'timeline.notShown')} />
      <SelectionSheet open={!!sheet} onClose={() => setSheet(null)} returnFocus={returnFocus}
         title={!sheet || sheet.kind === 'person' ? t('timeline.kind.person') : sheet.kind === 'chapter' ? t('timeline.kind.chapter')
            : sheet.picked ? t('timeline.kind.event') : t('timeline.selection.several', { count: sheet.ids.length })}>
         {sheet?.kind === 'person' && <EntrySelection store={store} entry={selection} params={params} id={id ?? undefined} />}
         {sheet?.kind === 'chapter' && <ChapterSelection store={store} id={sheet.id} params={params}
            onWriter={writer => { select(writer); setSheet({ kind: 'person' }); }} />}
         {sheet?.kind === 'events' && (sheet.picked
            ? <>{sheet.ids.length > 1 && <SelectionBack onBack={() => setSheet({ ...sheet, picked: null })} />}
               <EventSelection key={sheet.picked} store={store} id={sheet.picked} params={params} /></>
            : <SelectionList onPick={picked => setSheet({ ...sheet, picked })} items={sheet.ids.flatMap(id => {
               const entry = store.get(id);
               return entry?.kind === 'event' ? [ { id, title: txt(entry.row.title, locale), meta: regionDate(entry.row.when, locale) } ] : [];
            })} />)}
      </SelectionSheet>
   </>;
}

/** True once the browser has been idle after the first render (requestIdleCallback, else two seconds). */
function usePageIdle(): boolean {
   const [ idle, setIdle ] = useState(false);
   useEffect(() => {
      if (idle) return;
      const done = () => setIdle(true);
      if (typeof window.requestIdleCallback === 'function') {
         const handle = window.requestIdleCallback(done, { timeout: 4000 });
         return () => window.cancelIdleCallback(handle);
      }
      const timer = window.setTimeout(done, 2000);
      return () => window.clearTimeout(timer);
   }, [idle]);
   return idle;
}

export function RegionsView({ params }: TimelineViewProps): React.ReactElement {
   const t = useT();
   const coarse = useMediaQuery('(pointer: coarse)');
   const state = useTimeline(FIRST_FILES.regions, { idle: [ 'research/index.json' ] });
   return <TimelineLayout view="regions" title={t('timeline.view.regions.title')} description={t(coarse ? 'timeline.view.regions.descriptionTouch' : 'timeline.view.regions.description')}
      about={coarse ? <><p>{t('timeline.zoom.hintTouch')}</p><p>{t('timeline.regions.pinTouch')}</p></> : t('timeline.regions.zoomHint')}>
      <TimelineGate state={state} isEmpty={s => !s.people().length && !s.events().length &&
         !s.core().minor.people.length && !s.core().minor.events.length && !s.chapters().some(c => c.written) && !s.core().groups.some(g => g.when)}>
         {store => <Regions key={store.set} store={store} params={params} />}
      </TimelineGate>
   </TimelineLayout>;
}
