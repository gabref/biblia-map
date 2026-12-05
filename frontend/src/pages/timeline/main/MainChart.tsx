import { Fragment, useEffect, useId, useMemo, useRef } from 'react';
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
import { panWindow, windowLabel, zoomWindow } from '../../../timeline/scale/windows';
import { ChartTable } from '../../../timeline/ui/ChartTable';
import { DotLegend, landLegend, sectionLegend } from '../../../timeline/ui/DotLegend';
import { HoverCard, useHoverCard } from '../../../timeline/ui/HoverCard';
import { LifeBar } from '../../../timeline/ui/LifeBar';
import { PeriodStrip } from '../../../timeline/ui/PeriodStrip';
import { YearFlag } from '../../../timeline/ui/YearFlag';
import { ZoneHandles } from '../../../timeline/ui/ZoneHandles';
import { useDragPan, useTimeChartWheel } from '../../../timeline/ui/wheel';
import { snapYear, useYearLine } from '../../../timeline/ui/yearLine';
import { bookLabels, chapterCurves, chapterMarks, clippedX, eventRows, laneOffsets, lifeExtent, mainScale,
   packPeople, pinColors, pixels, visible, type MainLane, type MainWindow, type LaneOffsets } from './mainLayout';
import type { MainOptions } from './MainControls';
import { formatTarget, fulfilmentMatches, referenceMatches, referenceText, type Target } from './whoSpeaks';
import './main.css';

export interface MainChartProps {
   store: TimelineStore; lanes: ReadonlySet<MainLane>; window: MainWindow; widths: ZoneWidths; options: MainOptions;
   pins: readonly string[]; focus: string; target: Target | null; book?: number | null;
   onHover(chapterId: string | null): void; onPin(chapterId: string): void; onTarget(target: Target | null): void;
   onWindow(window: MainWindow): void; onZone(zone: keyof ZoneWidths, width: number): void;
   onClear?(): void; onYearNote?(note: string): void;
}

const W = 1128;
const braid = linkVertical();
function curve(x1: number, y1: number, x2: number, y2: number) {
   return braid({ source: [x1, y1], target: [x2, y2] }) ?? '';
}
function diamond(x: number, y: number, r: number) {
   return `M${x} ${y-r}l${r} ${r}l${-r} ${r}l${-r} ${-r}Z`;
}
function ticksFor(scale: TimeScale, locale: Locale): Tick[] {
   const ticks = scale.ticks(30, locale);
   if (!scale.zoneOpen('modern')) return ticks;
   const modern: Tick[] = [];
   const labelled: number[] = [];
   for (const year of [1914, 1945, 2000]) {
      const x = scale.x(year)!;
      const room = labelled.every(other => Math.abs(x - other) >= 30);
      if (room) labelled.push(x);
      modern.push({ x, year, zone: 'modern', label: room ? formatYear(year, locale) : '' });
   }
   return [...ticks.filter(tick => tick.zone !== 'modern' || modern.every(m => Math.abs(m.x - tick.x) >= 30)), ...modern];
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
function Backdrop({ store, scale, offsets, ticks, widths }: {
   store: TimelineStore; scale: TimeScale; offsets: LaneOffsets; ticks: Tick[]; widths: ZoneWidths;
}): React.ReactElement {
   const t = useT(), locale = useLocale();
   return <g pointerEvents="none">
      {store.eras().map((era, i) => {
         const span = pixels(era.when, scale);
         if (!span) return null;
         const w = span.x2 - span.x1, name = txt(era.short ?? era.title, locale);
         const chars = Math.floor(w / 6) - 1;
         return <g key={era.id}>{i % 2 === 0 && <rect x={span.x1} y={26} width={w} height={offsets.height - 34} fill="var(--viz-grid)" />}
            {chars > 1 && <text x={(span.x1 + span.x2) / 2} y={16} textAnchor="middle">
               {name.length <= chars ? name : name.slice(0, chars - 1) + '…'}</text>}</g>;
      })}
      {([ ['gap', scale.mainEnd], ['modern', scale.gapEnd], ['future', scale.modernEnd] ] as const).map(([zone, x]) => widths[zone] > 0 &&
         <g key={zone}><rect x={x} y={26} width={widths[zone]} height={offsets.height - 34} fill={zone === 'gap' ? 'var(--zone-gap)' : 'var(--zone-modern)'} />
            <text x={x + widths[zone] / 2} y={16} textAnchor="middle">{zone === 'gap' ? '⋯' : t(`timeline.zone.${zone}`)}</text></g>)}
      {[1, 2, 3, 4, 5, 6, 7].filter(n => widths.future && (widths.future >= 110 || (widths.future >= 64 ? n % 2 : n === 1 || n === 7)))
         .map(n => <text key={n} x={scale.future(n)} y={35} textAnchor="middle">{n}°</text>)}
      {[offsets.writingAxis, offsets.referredAxis].map(y => <g key={y}>
         <path d={`M${scale.mainStart} ${y}H${scale.end}`} stroke="var(--line-strong)" />
         {ticks.map(tick => <g key={tick.year}><path d={`M${tick.x} ${y-3}v6`} stroke="var(--line-strong)" />
            {tick.label && <text className="main-tick" x={tick.x} y={y === offsets.writingAxis ? y + 15 : y - 6} textAnchor="middle">{tick.label}</text>}</g>)}
      </g>)}
   </g>;
}
function Pill({ y, children }: { y: number; children: string }): React.ReactElement {
   return <g pointerEvents="none"><rect x={24} y={y-10} width={textWidth(children.toUpperCase(), 12) + 10} height={15} rx={2} fill="var(--bg-sunken)" opacity={0.9} />
      <text className="main-pill" x={28} y={y}>{children}</text></g>;
}
const kindWidth = { literal: 1.6, partial: 1.1, major: 2.2, type: 1.2, antitype: 1.6 };
function Glyph({ x, y, kind, color }: { x: number; y: number; kind: Fulfilment['kind']; color: string }): React.ReactElement {
   return kind === 'type' || kind === 'antitype'
      ? <path d={diamond(x, y, 4.5)} fill={kind === 'type' ? 'var(--bg-sunken)' : color} stroke={color} />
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
         {showCurve && <path d={curve(x, offsets.writingAxis + 3, x2, offsets.referredAxis - 7)} fill="none" stroke={color}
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

export function MainChart(props: MainChartProps): React.ReactElement {
   const { store, lanes, window, widths, options, pins, target, focus, onYearNote } = props;
   const t = useT(), locale = useLocale();
   const host = useRef<HTMLDivElement>(null);
   const id = useId(), marker = `url(#${id})`;
   const minor = !!window && window[1] - window[0] <= 300;
   const peopleFile = useEnsureMinor(store, 'people', minor), eventsFile = useEnsureMinor(store, 'events', minor);
   const scale = useMemo(() => mainScale(store, window, widths), [store, window?.[0], window?.[1], widths.gap, widths.modern, widths.future]);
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
   const drag = useRef<{ origin: [number, number]; fraction: number } | null>(null);
   const pan = useDragPan(host, { enabled: !!window, onPan(fraction, firstMove) {
      if (!window || resizing.current) return;
      if (firstMove || !drag.current) drag.current = { origin: window, fraction: 0 };
      drag.current.fraction -= fraction * W / (scale.mainEnd - scale.mainStart);
      const next = panWindow(drag.current.origin, drag.current.fraction);
      if (next[0] !== window[0]) props.onWindow(next);
   } });
   const hover = useHoverCard<{ name: string; date: string }>();
   // Removing a hovered SVG node during zoom does not dispatch mouseleave.
   useEffect(() => { hover.leave(); }, [scale, lanes, props.book, store]);
   function localX(clientX: number) {
      const box = host.current!.getBoundingClientRect();
      return (clientX - box.left) * W / (box.width || W);
   }
   function pick(next: Target | null) {
      if (!pan.dragged()) props.onTarget(formatTarget(next) === formatTarget(target) ? null : next);
   }
   function entryHit(kind: 'event' | 'person' | 'group', key: string, name: string, date: string) {
      return { className: 'main-hit', onMouseEnter(e: React.MouseEvent) {
         const box = host.current!.getBoundingClientRect();
         hover.enter({ name, date }, e.clientX - box.left, e.clientY - box.top);
      }, onMouseLeave: hover.leave, onClick(e: React.MouseEvent) { e.stopPropagation(); hover.click(); pick({ kind, id: key }); } };
   }
   function chapterHit(key: string) {
      return { className: 'main-hit', onMouseEnter: () => props.onHover(key), onMouseLeave: () => props.onHover(null),
         onClick(e: React.MouseEvent) { e.stopPropagation(); if (!pan.dragged()) props.onPin(key); } };
   }
   const chapters = useMemo(() => store.chapters().filter(c => !props.book || c.book === props.book), [store, props.book]);
   const focused = store.chapters().find(c => c.id === focus);
   const focusProps = focused?.prophecies ?? [];
   const detailRows = store.prophecies().filter(p => focusProps.includes(p.id)).reduce((n, p) => n + p.fulfilments.length, 0);
   const offsets = laneOffsets(lanes, detailRows), { height, writingAxis, referredAxis } = offsets;
   const { marks, cell, numbered } = useMemo(() => chapterMarks(chapters, scale, !!window), [chapters, scale]);
   const markById = useMemo(() => new Map(marks.map(m => [m.chapter.id, m])), [marks]);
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
   const curves = lanes.has('writing') ? chapters.flatMap(ch => chapterCurves(ch, scale, {
      prophecyLane: lanes.has('prophecies'), hideLow: options.hideLow, edgeX: scale.end - 5,
   }).map(c => ({ ...c, x1: markById.get(ch.id)?.x ?? c.x1, color: chapterColor(ch.book) }))).sort((a, b) =>
      Number(a.chapter === focus || pins.includes(a.chapter)) - Number(b.chapter === focus || pins.includes(b.chapter))) : [];
   const dateRows = createRowPacker(), nameRows = createRowPacker(), modeRows = createRowPacker();
   const targetEvents = new Map([...bible.filter(e => e.label).map(e => [e.event.id, offsets.events! + 22 + e.row * 15] as const),
      ...world.filter(e => e.label).map(e => [e.event.id, offsets.world! + 40 + e.row * 13] as const)]);
   let nextDetail = (offsets.fulfilments ?? 0) + 22;
   const summary = t('timeline.main.takeaway', { chapter: chapterName(focus, store, locale), date: formatDated(focused?.written ?? null, locale),
      count: focused?.refersTo?.length ?? 0, forward: focused?.refersTo?.filter(r => r.forward).length ?? 0 });
   const segments = useMemo(() => buildPeriodSegments(store.eras(), locale), [store, store.version, locale]);
   const chapterRows = useMemo(() => [...marks.map(m => m.chapter), ...chapters.filter(c => !c.written)].flatMap(ch => {
      const base = { chapter: chapterName(ch.id, store, locale), written: ch.written ? formatDated(ch.written, locale) : t('timeline.main.dateNotVerified') };
      const state = refersState(ch, store.set, ch.unverifiedLinks);
      if (state !== 'items') return [{ ...base, name: t(`timeline.refers.${state}`), mode: '', date: '' }];
      return ch.refersTo!.map(r => ({ ...base, ...referenceText(r, store, locale) }));
   }), [marks, chapters, store, store.version, locale, t]);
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
         {lit && <path d={diamond(x1, y, r+2.6)} stroke="var(--gilt)" fill="none" />}
         {x2 > x1 + 1 ? <rect x={x1} y={y-2.5} width={x2-x1} height={live ? 7 : 5} rx={2} fill={color} />
            : <path d={diamond(x1, y, r)} fill={color} />}
         {label && <text x={x2+8} y={y+4} style={{ fill: `color-mix(in oklab, ${color} 48%, var(--ink))`, fontWeight: live || lit ? 700 : 500 }}>{name}</text>}
      </g>;
   }
   return <>
      {[peopleFile, eventsFile].map((file, i) => file.status === 'error' && <ErrorState key={i} title={t('timeline.error.title')} error={file.error} onRetry={file.retry} />)}
      {options.yearLine && <YearLineControls {...{ line, scale, store, window }} />}
      <PeriodStrip segments={segments} window={window} onWindow={props.onWindow} yearMark={year} />
      <div ref={host} className="main-drawing"
         onPointerDownCapture={e => { resizing.current = e.target instanceof Element && !!e.target.closest('.tl-zone-handle'); }} onMouseLeave={() => { hover.leave(); line.onLeave(); }}>
         <svg viewBox={`0 0 ${W} ${height}`} role="img" aria-label={summary}
            onMouseMove={e => {
               const year = pointerYear(e.clientX);
               if (year === null) line.onLeave();
               else line.onMove(year);
            }}
            onClick={e => {
               if (pan.dragged()) return;
               hover.click();
               if (options.yearLine) {
                  const year = pointerYear(e.clientX);
                  if (year === null) line.release();
                  else line.onClick(year);
               } else if (props.onClear) props.onClear();
               else { pins.forEach(props.onPin); props.onTarget(null); props.onHover(null); }
            }}>
            <defs><marker id={id} viewBox="0 0 8 8" refX={7} refY={4} markerWidth={6} markerHeight={6} orient="auto">
               <path d="M0 0L8 4L0 8Z" fill="context-stroke" /></marker></defs>
            <Backdrop {...{ store, scale, offsets, ticks, widths }} />
            {curves.map((c, i) => {
               const isFocus = c.chapter === focus, lit = isFocus || pins.includes(c.chapter);
               if (c.hiddenZone && !lit) return null;
               const matches = referenceMatches(c.item, target);
               const opacity = (lit ? 0.95 : matches ? 0.7 : options.allCurves ? 0.1 : 0.022) * (c.lowConfidence ? 0.6 : 1);
               if (!lit) return <path key={c.chapter + '/' + i} pointerEvents="none" d={curve(c.x1, writingAxis + 3, c.x2, referredAxis - 4)}
                  fill="none" stroke={c.color} opacity={opacity} strokeWidth={c.width} strokeDasharray={c.dash} />;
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
                  <path d={curve(c.x1, writingAxis + 3, c.x2, referredAxis - 4)} stroke={c.color} fill="none" opacity={opacity}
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
                     <path d={diamond(x, 62, lit || match ? 5.5 : 4)} fill="var(--gilt)" opacity={lit || match ? 1 : 0.5} /></g>}</Fragment>;
            })}
            {lanes.has('writing') && marks.map(({ chapter: ch, x, row }) => {
               const y = writingAxis - 8 - (row+0.5)*cell, r = cell*0.41, color = chapterColor(ch.book);
               const pin = pins.indexOf(ch.id), match = ch.refersTo?.some(r => referenceMatches(r, target));
               const level = ch.id === focus ? 'focus' : pin >= 0 ? 'pinned' : match ? 'match' : 'normal';
               const opacity = level !== 'normal' ? 1 : ch.refersTo === null ? (numbered ? 0.5 : 0.2) : (numbered ? 0.82 : 0.36);
               return <g key={ch.id} data-chapter={ch.id} data-level={level} {...chapterHit(ch.id)}>
                  {refersState(ch, store.set, ch.unverifiedLinks) === 'selfAnchored' && <g stroke={color} opacity={opacity} fill="none" pointerEvents="none">
                     <path d={`M${x} ${writingAxis}V${referredAxis}`} strokeDasharray="1 3" /><circle cx={x} cy={referredAxis} r={3} /></g>}
                  <rect x={x-cell/2} y={y-cell/2} width={cell} height={cell} fill="transparent" />
                  {ch.writtenFrom === 'book' ? <circle cx={x} cy={y} r={r*0.84} fill={color} opacity={opacity} /> :
                     <rect x={x-r} y={y-r} width={r*2} height={r*2} fill={ch.writtenFrom === 'composed' ? 'none' : color}
                        stroke={color} strokeWidth={numbered ? 1.6 : 1} opacity={opacity} />}
                  {numbered && <text className="main-number" x={x} y={y} textAnchor="middle" dominantBaseline="central"
                     style={{ fontSize: Math.min(12, cell*0.58), fill: ch.writtenFrom === 'composed' ? 'var(--ink)' : 'var(--bg)' }}>{ch.chapter}</text>}
                  {match && <circle cx={x} cy={y} r={r+6} fill="none" stroke="var(--gilt)" strokeWidth={1.3} />}
                  {pin >= 0 && <circle cx={x} cy={y} r={r+4} fill="none" stroke={pinColors[pin]} strokeWidth={1.6} />}
                  {level === 'focus' && <circle cx={x} cy={y} r={r+2} fill="none" stroke="var(--select)" strokeWidth={1.6} />}
               </g>;
            })}
            {lanes.has('writing') && bookLabels(marks, cell, !!window, writingAxis, store, locale).map(b =>
               <text key={b.book+'/'+b.x} x={b.x} y={b.y} textAnchor="middle" style={{ fill: chapterColor(b.book) }} pointerEvents="none">{b.label}</text>)}
            <rect data-axis-hit="" className="main-hit" x={scale.mainStart} y={referredAxis-12} width={scale.end-scale.mainStart}
               height={26} fill="transparent" onClick={e => { e.stopPropagation(); selectAxis(localX(e.clientX)); }} />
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
         {hover.card && <HoverCard {...hover.card} viewWidth={host.current?.clientWidth || W} viewHeight={host.current?.clientHeight || height}>
            <strong>{hover.card.item.name}</strong><span>{hover.card.item.date}</span><small>{t('timeline.main.hoverHint')}</small>
         </HoverCard>}
      </div>
      <DotLegend title={t('timeline.legend.lands')} items={landLegend(store.core(), locale)} />
      <div className="main-legend"><span className="main-gold">{t('timeline.main.goldRing')}</span>
         {(['marks','back','forward','isEvent','glyphs'] as const).map(key => <span key={key}>{t(`timeline.main.legend.${key}`)}</span>)}</div>
      <DotLegend title={t('timeline.legend.sections')} items={sectionLegend(t)} />
      <div className="main-legend"><svg aria-hidden="true" width={52} height={14}><LifeBar x1={20} x2={47} y={7} height={4} color="var(--ink-2)" bornKnown={false} diedKnown /></svg>
         {t('timeline.legend.uncertain')}</div>
      <ChartTable caption={t('timeline.table.caption', { window: windowLabel(window, locale) })} rows={chapterRows}
         columns={[{ key: 'chapter', label: t('timeline.kind.chapter') }, { key: 'written', label: t('timeline.entry.written') },
            { key: 'name', label: t('timeline.main.refersTo') }, { key: 'mode', label: t('timeline.main.mode') }, { key: 'date', label: t('timeline.main.landing') }]} />
   </>;
}
