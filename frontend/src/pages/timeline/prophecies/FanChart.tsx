import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { useLocale, useT } from '../../../i18n';
import { chapterHref, type RouteParams } from '../../../routing/routes';
import type { Prophecy } from '../../../timeline/contract';
import { useResolvedEntry } from '../../../timeline/data/hooks';
import type { TimelineStore } from '../../../timeline/data/store';
import { formatRange, whenBounds, whenMid } from '../../../timeline/format/dates';
import { chapterName } from '../../../timeline/format/entries';
import { createLabelBoxes, textWidth } from '../../../timeline/scale/packing';
import { chapterColor } from '../../../timeline/format/colors';
import { txt } from '../../../timeline/format/text';
import { verseRangeLabel } from '../../../timeline/format/verses';
import { buildPeriodSegments, type PeriodSegment } from '../../../timeline/scale/periods';
import { createTimeScale, MAIN_BOUNDS, TICK_ROW_PX, type NotableYear } from '../../../timeline/scale/timeScale';
import { tickAnchor, TICK_FONT } from '../../../timeline/scale/ticks';
import { clampWindow, zoomWindow } from '../../../timeline/scale/windows';
import { ChartScroll, useChartScroll, useDrawnWidth } from '../../../timeline/ui/ChartScroll';
import { ChartTable } from '../../../timeline/ui/ChartTable';
import { HoverCard, useHoverCard } from '../../../timeline/ui/HoverCard';
import { PeriodStrip } from '../../../timeline/ui/PeriodStrip';
import { ReviewMark } from '../../../timeline/ui/ReviewMark';
import { EntrySelection, SelectionBack, SelectionList, SelectionSheet, SheetOpenLink } from '../../../timeline/ui/SelectionSheet';
import { useTimelineNarrow, useTimelineScroll } from '../../../timeline/ui/TimelineFilters';
import { UnverifiedLinksNote } from '../../../timeline/ui/UnverifiedLinksNote';
import { useCommittedRef } from '../../../timeline/ui/useCommittedRef';
import { WindowTrack } from '../../../timeline/ui/WindowTrack';
import { usePinchWindow, useWindowGesture } from '../../../timeline/ui/useWindowGesture';
import { useTimeChartWheel } from '../../../timeline/ui/wheel';
import { ZoneHandles } from '../../../timeline/ui/ZoneHandles';
import { ZoomBar } from '../../../timeline/ui/ZoomBar';
import { formatWindow, parseWindow, setViewParams, useViewParam } from '../../../timeline/urlState';
import { axisRowsExtra, FAN, FAN_TICK_MIN_PX, fanAxisSelection, fanEraLabels, fanFocus, focusZoom, offWindow, fanHeight, fanMarks, fanSpanLabels, fanWidths, fulfilmentStyle, spanPieces, type ChartWindow, type Hit, type Mode } from './fanLayout';
import { Glyph } from './ProphecyList';
import type { ProphecyFilters } from './prophecyFilters';
import { axisYear, dateText, fulfilmentDate, fulfilmentName, zoneName } from './prophecyText';

type HoverItem = Hit | { prophecy: Prophecy; fulfilment: null };
/** Screen px around a tap that count as touching a landing glyph: half of a 44px target (design 1.2). */
const TAP_RADIUS = 22;

/** "Show: Modern era, Future": in the fan's toolbar from 900px, in the filters sheet when narrow. */
export function ZoneToggles({ filters, onFilters }: { filters: ProphecyFilters; onFilters(next: ProphecyFilters): void }): React.ReactElement {
   const t = useT();
   return <div className="pf-controls" role="group" aria-label={t('timeline.prophecies.showZones')}>
      <span>{t('timeline.prophecies.showZones')}</span>
      <button aria-pressed={!!filters.modern} onClick={() => onFilters({ ...filters, modern: filters.modern ? 0 : FAN.MODERN })}>
         {t('timeline.prophecies.zoneModern')}</button>
      <button aria-pressed={!!filters.future} onClick={() => onFilters({ ...filters, future: filters.future ? 0 : FAN.FUTURE })}>
         {t('timeline.prophecies.zoneFuture')}</button>
   </div>;
}

/** The selection sheet's footer: open the prophecy's chapter in BibliaMap. */
function ChapterFooter({ store, prophecy, params }: { store: TimelineStore; prophecy: Prophecy; params: RouteParams }): React.ReactElement | null {
   const t = useT(), locale = useLocale();
   const ch = store.get(prophecy.chapters[0]);
   if (ch?.kind !== 'chapter') return null;
   return <SheetOpenLink reference={chapterName(ch.row.id, store, locale)}
      href={chapterHref({ bookNumber: ch.row.book, chapterNumber: ch.row.chapter }, params)} />;
}

interface Props {
   store: TimelineStore; params: RouteParams; prophecy: Prophecy | null; mode: Mode; year: number | null; years: number[];
   hits: Hit[]; isolated: string | null; onHit(hit: Hit): void; onSelect(prophecy: Prophecy): void;
   filters: ProphecyFilters; onFilters(next: ProphecyFilters): void;
   /** The "Show" toggles when they sit in the toolbar (from 900px); nothing when they are in the filters sheet. */
   controls?: React.ReactNode;
   /** Years many prophecies land on (`notableFromCounts(landingCounts(…))`): labelled first on the axis. Memoised. */
   notable?: readonly NotableYear[];
}

function FanPeriodStrip({ sink, segments, window, onWindow }: {
   sink: RefObject<((range: ChartWindow | null) => void) | null>;
   segments: PeriodSegment[]; window: ChartWindow | null; onWindow(next: ChartWindow | null): void;
}) {
   const [visible, setVisible] = useState<ChartWindow | null>(null);
   useLayoutEffect(() => {
      sink.current = setVisible;
      return () => { sink.current = null; };
   }, [sink]);
   return <PeriodStrip {...{ segments, window, onWindow, visible }} />;
}

export function FanChart({ store, params, prophecy, mode, year, years, hits, isolated, onHit, onSelect, filters, onFilters, controls, notable }: Props): React.ReactElement {
   const t = useT(), locale = useLocale();
   const narrow = useTimelineNarrow(), coarse = useMediaQuery('(pointer: coarse)');
   // The drawing scrolls sideways at its natural width (final audit I-5); touch hit areas are 44px at any width.
   const scroll = useTimelineScroll(), tapHit = narrow || coarse;
   const axis = store.core().axis;
   const bounds = useMemo<ChartWindow>(() => [axis.start, axis.end], [axis]);
   const rawWindow = useViewParam('win');
   const committed = useMemo(() => {
      const raw = parseWindow(rawWindow);
      return raw && clampWindow(...raw, bounds);
   }, [rawWindow, bounds]);
   const pinchPreview = usePinchWindow(committed), win = pinchPreview.window;
   const changeWindow = (w: ChartWindow | null) => setViewParams({ win: formatWindow(w && clampWindow(...w, bounds)) });
   const chart = useChartScroll();
   const drawing = chart.host;
   /**
    * The drawing's width in viewBox units: FAN.W, or the box's own width where that is narrower (font-aware layout), so
    * the 11-unit text prints at 11 px or more and the labels are packed at that size. The zones keep their share of it.
    */
   const W = useDrawnWidth(() => chart.api.current?.scroller ?? null, FAN.W);
   const { modern: modernWidth, future: futureWidth } = filters;
   const modern = modernWidth * W / FAN.W, future = futureWidth * W / FAN.W;
   const widths = useMemo(() => fanWidths(modern, future), [modern, future]);
   const eras = useMemo(() => store.eras().flatMap(era => {
      const { lo, hi } = whenBounds(era.when);
      return lo !== null && hi !== null ? [{ lo, hi, title: txt(era.short ?? era.title, locale) }] : [];
   }), [store, locale]);
   const futureSlots = Math.max(1, ...hits.map(h => h.fulfilment.order ?? 0));
   // One scale per drawn window: ChartScroll and the pinch anchor key their effects on it.
   const lo = win?.[0] ?? null, hi = win?.[1] ?? null;
   const scale = useMemo(() => createTimeScale({ axis, x0: FAN.X0, width: W - (FAN.W - FAN.AW), widths,
      window: lo === null || hi === null ? null : [lo, hi], eras, futureSlots }), [axis, W, widths, lo, hi, eras, futureSlots]);
   // The axis (P-1, P-2, owner rule 2026-12-09): the selected prophecy's landing years exact, on rows when they
   // collide; years many prophecies land on next; round years fill the gaps. Computed once per render.
   const selection = useMemo(() => fanAxisSelection(mode === 'fan' && prophecy ? hits : [], scale, { modern: modern > 0, future: future > 0 }),
      [mode, prophecy, hits, scale, modern, future]);
   const eraOnEvery = narrow || coarse;
   // The drawing's width on screen, in 8px steps, where it is scaled to fit: era distances are screen px (review w1-m4).
   const [drawnWidth, setDrawnWidth] = useState<number>(FAN.W);
   const axisMarks = useMemo(() => {
      const ticks = scale.ticks(FAN_TICK_MIN_PX, locale, { selected: selection.years, notable, eraOnEvery });
      const marks = fanSpanLabels(ticks, selection.spans, (a, b) => formatRange(a, b, locale), scale.mainStart, scale.end);
      // Scroll mode: every label already names its era. Otherwise the one era rule places it (next to C.E. too).
      return eraOnEvery ? marks : { ...marks, ticks: fanEraLabels(marks, locale, W / drawnWidth) };
   }, [scale, locale, selection, notable, eraOnEvery, drawnWidth, W]);
   const rowsExtra = axisRowsExtra([ ...axisMarks.ticks.filter(tick => tick.kind === 'selected'), ...axisMarks.ranges ], TICK_ROW_PX);
   const height = fanHeight(mode, hits.length, rowsExtra);
   const segments = useMemo(() => {
      const segments = buildPeriodSegments(store.eras(), locale, bounds);
      if (!segments.length) {
         const label = t('timeline.prophecies.zone.bible');
         segments.push({ lo: axis.start, hi: axis.end, title: label, label, gap: false });
      }
      return segments;
   }, [store, locale, bounds, t, axis]);
   const marks = useMemo(() => fanMarks(hits, mode, scale, { ...widths, modern, future }, rowsExtra), [hits, mode, scale, widths, modern, future, rowsExtra]);
   const byId = useMemo(() => new Map(marks.map(m => [m.fulfilment.id, m])), [marks]);
   const origins = useMemo(() => new Set(mode === 'fan' && prophecy ? [prophecy] : hits.map(h => h.prophecy)), [mode, prophecy, hits]);
   const visible = useRef<((range: ChartWindow | null) => void) | null>(null);
   useLayoutEffect(() => {
      const el = drawing.current;
      if (eraOnEvery || !el || typeof ResizeObserver === 'undefined') return;
      const measure = () => {
         const width = Math.round(el.getBoundingClientRect().width / 8) * 8;
         if (width > 0) setDrawnWidth(width);
      };
      measure();
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      return () => observer.disconnect();
   }, [drawing, eraOnEvery]);
   const hover = useHoverCard<HoverItem>();
   const resizing = useRef(false);
   const gesture = useWindowGesture(chart, { scale, width: W, window: committed, bounds,
      pinchPreview, onWindow: changeWindow, canPan: () => !resizing.current, onStart: hover.leave }, scroll);
   useTimeChartWheel(drawing, (factor, fraction) => {
      hover.leave();
      const pixel = Math.max(scale.mainStart, Math.min(scale.mainEnd, fraction * W));
      changeWindow(zoomWindow(win, factor, scale.invert(pixel) ?? undefined, bounds));
   });
   function enter(e: React.PointerEvent<SVGElement>, hit: HoverItem) {
      if (e.buttons) return;
      const box = drawing.current!.getBoundingClientRect();
      hover.enter(hit, e.clientX - box.left, e.clientY - box.top, e.pointerType);
   }
   // Narrow: a tap on a mark also opens the selection sheet (design 4.5); coincident landings open a list first.
   const [sheet, setSheet] = useState<{ ids: string[]; picked: string | null } | null>(null);
   const picked = useResolvedEntry(store, sheet?.picked ?? null);
   const pickedProphecy = picked.status !== 'found' ? null
      : picked.entry.kind === 'fulfilment' ? picked.entry.prophecy : picked.entry.kind === 'prophecy' ? picked.entry.row : null;
   function pick(id: string) { if (narrow) setSheet({ ids: [ id ], picked: id }); }
   /**
    * Narrow: the landings a tap touches, by distance to their glyphs. Two or more glyphs within TAP_RADIUS px are
    * offered as a list; otherwise the nearest glyph wins (the 44px circles of close marks overlap).
    */
   function landingsNear(e: React.MouseEvent, own: typeof marks[number]): Array<typeof marks[number]> {
      if (!narrow || !e.detail) return [ own ];
      const box = drawing.current!.getBoundingClientRect(), unit = (box.width || W) / W;
      const ranked = marks.flatMap(m => {
         if (m.glyphX === null) return [];
         const d = Math.hypot(box.left + m.glyphX * unit - e.clientX, box.top + m.y * unit - e.clientY);
         return d <= TAP_RADIUS || m === own ? [ { m, d } ] : [];
      }).sort((a, b) => a.d - b.d);
      const close = ranked.filter(r => r.d <= TAP_RADIUS);
      return close.length > 1 ? close.map(r => r.m) : [ ranked[0].m ];
   }
   function pickLanding(m: typeof marks[number]) {
      onHit(m);
      pick(m.fulfilment.id);
   }

   // Bring the selected prophecy's origin (or the convergence year) into view.
   const originYear = mode === 'fan' && prophecy ? whenMid(prophecy.spoken) : null;
   const revealX = useRef<number | null>(null);
   revealX.current = originYear !== null ? scale.x(originYear) : mode === 'conv' ? marks.find(m => m.x !== null)?.x ?? null : null;
   useEffect(() => {
      if (revealX.current !== null) chart.api.current?.reveal(revealX.current);
   }, [prophecy?.id, mode, year, chart.api]);
   // After "+" or "−" the scroller starts again at the left edge (a new window): on a phone, scroll the selected
   // prophecy back into view, the middle of its origin and landings (design re-review N-1). Pinch keeps its own anchor.
   const zoomedByButton = useRef(false), focusAt = useRef<number | null>(null);
   useEffect(() => {
      if (!zoomedByButton.current) return;
      zoomedByButton.current = false;
      const api = chart.api.current, width = api?.scroller?.clientWidth;
      if (focusAt.current !== null && width) api!.anchor(focusAt.current, width / 2);
   }, [lo, hi, chart.api]);

   const arrow = useId();
   const counts = { main: 0, modern: 0, future: 0, gap: 0 };
   hits.forEach(({ fulfilment: f }) => counts[f.zoneEnd ?? f.zone]++);
   const yearLabel = year === null ? '—' : axisYear(year, locale);
   const title = mode === 'fan' && prophecy ? txt(prophecy.title, locale) : t('timeline.prophecies.convergeTitle', { year: yearLabel });
   const summary = t('timeline.prophecies.takeaway', { name: title, bible: counts.main, ...counts });
   const windowLabel = win ? dateText({ lo: win[0], hi: win[1], q: 'between', p: 'year' }, locale) : t('timeline.period.all');
   const hovered = hover.card?.item;
   const hoveredFulfilment = hovered?.fulfilment;
   const event = useResolvedEntry(store, hoveredFulfilment?.event ?? null).entry;
   const targetX = mode === 'conv' ? marks.find(m => m.x !== null)?.x : null;
   const today = scale.x(new Date().getFullYear());
   // The buttons zoom around the selected prophecy (its origin and landings), not the middle of the axis (I-6).
   const focus = useMemo(() => mode === 'fan' ? fanFocus(prophecy, MAIN_BOUNDS[1]) : null, [mode, prophecy]);
   const focusYear = focus ? Math.round((focus.lo + focus.hi) / 2) : null;
   focusAt.current = focusYear;
   function zoomBy(factor: number) {
      const next = focusZoom(win, factor, focusYear, bounds), clamped = next && clampWindow(...next, bounds);
      // Only a window that changes re-centres: at a zoom limit the flag would wait and fire on a later pan (m-r5-1).
      if (clamped?.[0] === win?.[0] && clamped?.[1] === win?.[1]) return;
      zoomedByButton.current = true;
      changeWindow(next);
   }
   const zoomBar = <ZoomBar label={windowLabel} onZoomIn={() => zoomBy(1.5)} onZoomOut={() => zoomBy(1 / 1.5)} hint={t(coarse ? 'timeline.zoom.hintTouch' : 'timeline.prophecies.zoomHint')} />;
   // A selected landing outside the window: named at that edge of the axis with an arrow, so it is never hidden.
   const landingText = (l: { lo: number; hi: number }) => l.lo === l.hi ? axisYear(l.lo, locale) : formatRange(l.lo, l.hi, locale);
   const edges = offWindow(focus?.landings ?? [], win);
   const futureText = t('timeline.year.future');
   /**
    * Gridlines at the labelled ticks (P-1, as M-3; review m-6), the ticks and their labels of one side of the gap: the
    * selected years bold on their rows with a `--select` mark, a span's bar and range, "In the future" once.
    */
   function axisLayer(main: boolean) {
      // The modern zone's own ticks only when it is open wide enough for a label; selected years (also in the gap) always.
      const show = (x: number, selected: boolean) => main ? x <= scale.mainEnd : x > scale.mainEnd && (selected || modern > 40);
      const ticks = axisMarks.ticks.filter(tick => !tick.minor && show(tick.x, tick.kind === 'selected'));
      const future = selection.future;
      const futureTextWidth = textWidth(futureText, TICK_FONT) * 1.08;
      return <g pointerEvents="none">
         {ticks.filter(tick => tick.label).map(tick =>
            <path key={tick.year} d={`M${tick.x} 28V${height - 8}`} stroke="var(--line)" opacity={0.5} />)}
         {/* A period's bar is solid; a "between" date's is dashed and lighter: it is uncertain (PM ruling). */}
         {main && selection.spans.map(span => <path key={span.lo + ':' + span.hi} className="pf-axis-span" data-uncertain={span.uncertain ? '' : undefined}
            d={`M${span.a} ${FAN.Y_LAND}H${span.b}`} stroke="var(--select)" strokeWidth={span.uncertain ? 2 : 3}
            strokeDasharray={span.uncertain ? '3 3' : undefined} opacity={span.uncertain ? 0.6 : undefined} />)}
         {ticks.map(tick => tick.kind === 'selected' ? <g key={tick.year} data-tick={tick.year} data-landing-year="">
            <path d={`M${tick.x} ${FAN.Y_LAND + 2}v8`} stroke="var(--select)" strokeWidth={1.6} />
            {tick.label && <text x={tick.x} y={FAN.Y_LAND + 19 + (tick.row ?? 0) * TICK_ROW_PX} textAnchor={tick.anchor ?? 'middle'}
               fontWeight={700}>{tick.label}</text>}</g>
            : <g key={tick.year} data-tick={tick.year}>
            <path d={`M${tick.x} ${FAN.Y_LAND}v5`} stroke="var(--ink-2)" />
            {tick.label && <text x={tick.x} y={FAN.Y_LAND + 19} textAnchor={tick.anchor ?? 'middle'}>{tick.label}</text>}</g>)}
         {main && axisMarks.ranges.map(range => <text key={range.text} data-landing-year="" data-uncertain={range.uncertain ? '' : undefined} className="pf-axis-range" x={range.x}
            y={FAN.Y_LAND + 19 + range.row * TICK_ROW_PX} textAnchor={range.anchor} fontWeight={700}>{range.text}</text>)}
         {!main && future !== null && <g data-landing-year="">
            <path d={`M${future} ${FAN.Y_LAND + 2}v8`} stroke="var(--select)" strokeWidth={1.6} />
            <text x={future} y={FAN.Y_LAND + 19} textAnchor={tickAnchor(future, futureTextWidth, scale.mainStart, scale.end)} fontWeight={700}>{futureText}</text>
         </g>}
      </g>;
   }
   const actions = useCommittedRef({ enter, leave: hover.leave, selectOrigin(p: Prophecy) {
      hover.click(); onSelect(p); pick(p.id);
   } });
   const staticLayer = useMemo(() => {
      const originLabels = createLabelBoxes();
      return <g>
         {[...origins].map(p => {
            const y = whenMid(p.spoken), x = y === null ? null : scale.x(y);
            if (x === null || !scale.inMain(x)) return null;
            const label = chapterName(p.chapters[0], store, locale);
            return <g key={p.id} data-origin={p.id} transform={`translate(${x} ${FAN.Y_ORIGIN})`}
               onPointerEnter={e => actions.current.enter(e, { prophecy: p, fulfilment: null })} onPointerLeave={() => actions.current.leave()}
               onClick={() => { actions.current.selectOrigin(p); }}>
               {tapHit && <circle r="22" fill="transparent" />}
               <path d="M0 -7L7 0 0 7 -7 0Z" fill="var(--gilt)" />
               {label && originLabels.fits(x + 9, FAN.Y_ORIGIN - 16, textWidth(label), 14) &&
                  <text x={9} y={-7}>{label}</text>}
               </g>;
            })}
      </g>;
   }, [origins, scale, locale, tapHit, store, actions]);
   const fixedLayer = <g pointerEvents="none">
         {([
            ['gap', scale.mainEnd, scale.gapEnd, 'var(--zone-gap)', '⋯'],
            ['modern', scale.gapEnd, scale.modernEnd, 'var(--zone-modern)', t('timeline.prophecies.zoneModern')],
            ['future', scale.modernEnd, scale.end, 'var(--gilt-soft)', t('timeline.prophecies.zoneFuture')],
         ] as const).map(([z, a, b, fill, label]) => <g key={z}>
            <rect x={a} width={b - a} height={height} fill={fill} />
            {b - a > label.length * 6 && <text x={(a + b) / 2} y={22} textAnchor="middle">{label}</text>}</g>)}
         {modern > 0 && today !== null && <g>
            <line x1={today} x2={today} y1={28} y2={height - 4} stroke="var(--line-strong)" strokeDasharray="3 3" />
            {modern >= 70 && <text x={today - 4} y={38} textAnchor="end">{t('timeline.entry.today')}</text>}
         </g>}
         <path d={`M${FAN.X0} ${FAN.Y_LAND}H${scale.end}`} stroke="var(--line-strong)" />
      {axisLayer(false)}
      {/* Selected landings outside the window: pinned to the axis edges, they do not move with a drag (code re-review m-5). */}
         {edges.before.length > 0 && <text className="pf-axis-edge" x={scale.mainStart + 2} y={FAN.Y_LAND - 8} textAnchor="start"
            fontWeight={700}>← {edges.before.map(landingText).join(' · ')}</text>}
         {edges.after.length > 0 && <text className="pf-axis-edge" x={scale.mainEnd - 2} y={FAN.Y_LAND - 8} textAnchor="end"
            fontWeight={700}>{edges.after.map(landingText).join(' · ')} →</text>}
   </g>;
   return <section className="pf-well pf-fan" aria-label={t('timeline.prophecies.modeFan')}>
      <div className="pf-toolbar">
         <div className="tl-seg pf-mode">
            {(['fan', 'conv'] as const).map(m => <button key={m} aria-pressed={mode === m}
               onClick={() => setViewParams({ mode: m === 'conv' ? m : null, year: m === 'conv' && year !== null ? String(year) : null })}>
               {t(m === 'fan' ? 'timeline.prophecies.modeFan' : 'timeline.prophecies.modeConv')}</button>)}
         </div>
         {controls}
      </div>
      {mode === 'fan' && prophecy ? <header>
         <p className="eyebrow">{prophecy.refs.map(r => verseRangeLabel(r, locale)).join(', ')} · {prophecy.spoken
            ? dateText(prophecy.spoken, locale) : <span>{t('timeline.prophecies.spokenNotVerified')}</span>}</p>
         <h2>{title}</h2><ReviewMark review={prophecy.review} /><UnverifiedLinksNote count={prophecy.unverifiedLinks} />
         <p className="caption">{t('timeline.prophecies.fanSub', { count: hits.length })}</p>
      </header> : mode === 'conv' && <div className="pf-controls"><span>{t('timeline.prophecies.convergesOn')}</span>
         {years.map(y => <button key={y} aria-pressed={y === year} onClick={() => setViewParams({ year: String(y) })}>
            {axisYear(y, locale)}</button>)}<small>{t('timeline.prophecies.convNote')}</small></div>}
      {!narrow && <>{zoomBar}<small>{t(coarse ? 'timeline.prophecies.hovNoteTouch' : 'timeline.prophecies.hovNote')}</small></>}
      <FanPeriodStrip sink={visible} segments={segments} window={win} onWindow={changeWindow} />
      <ChartScroll ref={chart.api} width={W} label={title} scale={scale} window={win ?? bounds} onVisible={range => visible.current?.(range)} hostProps={{
         className: 'pf-drawing', onPointerLeave: hover.leave,
         onPointerDownCapture: e => { resizing.current = e.target instanceof Element && !!e.target.closest('.tl-zone-handle'); },
         onClickCapture: e => { if (gesture.dragged()) e.stopPropagation(); },
      }}>
         <svg viewBox={`0 0 ${W} ${height}`} role="img" aria-label={summary}>
            <defs><marker id={arrow} viewBox="0 0 6 6" refX="5" refY="3" markerWidth="6" markerHeight="6" orient="auto">
               <path d="M0 0L6 3L0 6Z" fill="var(--ink-2)" /></marker></defs>
            <WindowTrack width={W} start={scale.mainStart} end={scale.mainEnd}>
               {eras.map((era, i) => {
                  const a = Math.max(scale.mainStart, scale.x(era.lo)!), b = Math.min(scale.mainEnd, scale.x(era.hi)!);
                  return b > a && <g key={i}><rect x={a} width={b - a} height={height} fill={i % 2 ? 'var(--surface)' : 'var(--surface-hover)'} />
                     {b - a > era.title.length * 6 && <text x={(a + b) / 2} y={22} textAnchor="middle">{era.title}</text>}</g>;
               })}
            </WindowTrack>
            {fixedLayer}
            <WindowTrack width={W} start={scale.mainStart} end={scale.mainEnd} keepRight>
               {axisLayer(true)}
               {staticLayer}
               {marks.map(m => {
                  const f = m.fulfilment, style = fulfilmentStyle(f.kind), ch = store.get(m.prophecy.chapters[0]);
                  const color = isolated === f.id ? 'var(--select)' : ch?.kind === 'chapter' ? chapterColor(ch.row.book) : 'var(--ink-2)';
                  const parent = f.extends ? byId.get(f.extends) : null;
                  return <g key={f.id} color={color} opacity={isolated && isolated !== f.id ? 0.15 : 1}>
                     {m.path && <path data-window-connector={m.x != null && m.x > scale.mainEnd ? "" : undefined} d={m.path} fill="none" stroke="currentColor" strokeWidth={style.width} strokeDasharray={style.dash} />}
                     {m.folded && mode === 'fan' && m.x !== null && <Glyph kind={f.kind} x={m.x} y={m.y} />}
                     {m.glyphX !== null && <g data-landing={f.id} onPointerEnter={e => enter(e, m)} onPointerLeave={hover.leave}
                        onClick={e => {
                           hover.click();
                           const near = landingsNear(e, m);
                           if (near.length === 1) pickLanding(near[0]);
                           else setSheet({ ids: near.map(n => n.fulfilment.id), picked: null });
                        }}>
                        <circle cx={m.glyphX} cy={m.y} r={tapHit ? 22 : 9} fill="transparent" /><Glyph kind={f.kind} x={m.glyphX} y={m.y} />
                        {f.beforeWriting && mode === 'fan' && <text x={m.glyphX} y={m.y - 12} textAnchor={m.glyphX < 140 ? 'start' : 'end'}>{t('timeline.prophecies.beforeWriting')}</text>}
                        {mode === 'fan' && (f.zoneEnd ?? f.zone) === 'gap' && <text x={m.glyphX} y={m.y - 10} textAnchor="middle">{fulfilmentDate(f, locale)}</text>}
                     </g>}
                     {mode === 'fan' && <g>
                        {spanPieces(f, scale, { ...widths, modern, future }).map((part, i) => <line key={i} data-window-connector={part.b > scale.mainEnd ? "" : undefined} x1={part.a} x2={part.b}
                           y1={m.rowY} y2={m.rowY} stroke="currentColor" strokeWidth={part.gap ? 1.6 : 4} strokeDasharray={part.gap ? '2 3' : undefined} />)}
                        {m.x !== null && <>
                           {parent?.x != null && <path data-window-connector={Math.max(parent.x,m.x) > scale.mainEnd ? "" : undefined} d={`M${parent.x} ${parent.rowY + 5}V${m.rowY}H${m.x + (parent.x < m.x ? -7 : 7)}`}
                              stroke="var(--ink-2)" fill="none" markerEnd={`url(#${arrow})`} />}
                           <Glyph kind={f.kind} x={m.x} y={m.rowY} />
                        </>}
                     </g>}
                  </g>;
               })}
               {targetX != null && <g>
                  <circle cx={targetX} cy={FAN.Y_LAND} r="6" fill="var(--bg-sunken)" stroke="var(--select)" strokeWidth="2" />
                  <text x={targetX} y={FAN.Y_LAND - 12} textAnchor={targetX > W - 60 ? 'end' : 'middle'}>{yearLabel}</text>
               </g>}
            </WindowTrack>
            {mode === 'fan' && <g pointerEvents="none">{marks.map(({ fulfilment: f, x, rowY }) => {
               const text = `${fulfilmentName(f, store, locale)} · ${t(`timeline.fulfilment.${f.kind}`)} · ${fulfilmentDate(f, locale)}`;
               // Wide screens: 8 px after the row's mark or bar, else before it (review m-2); scroll mode keeps the edges.
               const xs = [ x, ...spanPieces(f, scale, { ...widths, modern, future }).flatMap(part => [ part.a, part.b ]) ]
                  .filter((v): v is number => v !== null);
               const width = textWidth(text, TICK_FONT), right = Math.max(...xs) + 8, left = Math.min(...xs) - 8;
               const place: [ number, 'start' | 'end' ] = narrow || !xs.length ? (x !== null && x < W / 2 ? [ W - 14, 'end' ] : [ 14, 'start' ])
                  : right + width <= W - 6 ? [ right, 'start' ] : left - width >= 6 ? [ left, 'end' ]
                  : x !== null && x < W / 2 ? [ W - 14, 'end' ] : [ 14, 'start' ];
               return <text key={f.id} x={place[0]} y={rowY + 4} opacity={isolated && isolated !== f.id ? 0.15 : 1} textAnchor={place[1]}>{text}</text>;
            })}</g>}
               {(['modern', 'future'] as const).map((zone, i) => {
                  if ((zone === 'modern' ? modern : future) || !counts[zone]) return null;
                  return <text key={zone} x={(zone === 'modern' ? scale.gapEnd : scale.modernEnd) - 5}
                     y={FAN.Y_LAND - 44 - i * 16} textAnchor="end">
                     {t('timeline.prophecies.foldedHits', { zone: t(`timeline.prophecies.zone.${zone}`), count: counts[zone] })} →</text>;
               })}
            {/* Handles work in the drawing's units; the filters keep FAN.W units. */}
            <ZoneHandles viewWidth={W} height={height} top={32} bottom={FAN.Y_LAND - 16}
               handles={[{ zone: 'modern' as const, x: scale.gapEnd, width: modern, min: 0, max: 340, def: FAN.MODERN, snap: 26 },
                  { zone: 'future' as const, x: scale.modernEnd, width: future, min: 0, max: 260, def: FAN.FUTURE, snap: 26 }]
                  .map(h => ({ ...h, max: h.max * W / FAN.W, def: h.def * W / FAN.W, snap: h.snap * W / FAN.W }))}
               onChange={(zone, n) => onFilters({ ...filters, [zone]: Math.round(n * FAN.W / W) })} />
         </svg>
         {hover.card && hovered && <HoverCard {...hover.card} viewWidth={drawing.current!.clientWidth} viewHeight={drawing.current!.clientHeight}>
            {hoveredFulfilment ? <>
               <strong>{event && event.kind === 'event' ? txt(event.row.title, locale) : fulfilmentName(hoveredFulfilment, store, locale)}</strong>
               <span>{fulfilmentDate(hoveredFulfilment, locale)}</span><span>{txt(hovered.prophecy.title, locale)}</span>
            </> : <><strong>{txt(hovered.prophecy.title, locale)}</strong><span>{dateText(hovered.prophecy.spoken, locale)}</span></>}
            <small>{t('timeline.prophecies.hovNote')}</small>
         </HoverCard>}
      </ChartScroll>
      {narrow && zoomBar}
      <ChartTable caption={summary} columns={[
         { key: 'kind', label: t('timeline.prophecies.kind') }, { key: 'label', label: t('timeline.prophecies.label') },
         { key: 'when', label: t('timeline.entry.when') }, { key: 'zone', label: t('timeline.prophecies.fulfilledIn') },
         { key: 'extends', label: t('timeline.prophecies.extends') },
      ]} rows={hits.map(({ fulfilment: f }) => {
         const parent = f.extends && store.get(f.extends);
         return { kind: t(`timeline.fulfilment.${f.kind}`), label: fulfilmentName(f, store, locale), when: fulfilmentDate(f, locale),
            zone: zoneName(f, locale), extends: parent && parent.kind === 'fulfilment' ? fulfilmentName(parent.row, store, locale) : '—' };
      })} />
      <SelectionSheet open={narrow && sheet !== null} onClose={() => setSheet(null)}
         title={sheet && !sheet.picked ? t('timeline.selection.several', { count: sheet.ids.length })
            : picked.status === 'found' && picked.entry.kind === 'fulfilment' ? txt(picked.entry.prophecy.title, locale)
            : t('timeline.kind.prophecy')}
         returnFocus={chart.api.current?.scroller ?? null}
         footer={sheet?.picked && pickedProphecy && <ChapterFooter store={store} prophecy={pickedProphecy} params={params} />}>
         {sheet?.picked ? <>{sheet.ids.length > 1 && <SelectionBack onBack={() => setSheet({ ...sheet, picked: null })} />}
            <EntrySelection key={sheet.picked} store={store} entry={picked} params={params} id={sheet.picked} /></>
            : sheet && <SelectionList onPick={id => {
               const m = marks.find(mark => mark.fulfilment.id === id);
               if (m) onHit(m);
               setSheet({ ...sheet, picked: id });
            }} items={sheet.ids.flatMap(id => {
               const m = marks.find(mark => mark.fulfilment.id === id);
               return m ? [ { id, title: fulfilmentName(m.fulfilment, store, locale) + ' · ' + txt(m.prophecy.title, locale),
                  meta: fulfilmentDate(m.fulfilment, locale) } ] : [];
            })} />}
      </SelectionSheet>
   </section>;
}
