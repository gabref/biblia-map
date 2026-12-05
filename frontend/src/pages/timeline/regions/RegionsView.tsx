import { useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { ErrorState } from '../../../components/ErrorState';
import { useLocale, useT } from '../../../i18n';
import type { TimelineStore } from '../../../timeline/data/store';
import { useEnsureMinor, useResolvedEntry, useTimeline } from '../../../timeline/data/hooks';
import { formatDated, formatRange, isSpan } from '../../../timeline/format/dates';
import { txt } from '../../../timeline/format/text';
import { buildPeriodSegments } from '../../../timeline/scale/periods';
import { createTimeScale } from '../../../timeline/scale/timeScale';
import { clampWindow, panWindow, zoomWindow, windowLabel } from '../../../timeline/scale/windows';
import { ChartTable } from '../../../timeline/ui/ChartTable';
import { PeriodStrip } from '../../../timeline/ui/PeriodStrip';
import { TimelineGate } from '../../../timeline/ui/TimelineGate';
import { TimelineLayout } from '../../../timeline/ui/TimelineLayout';
import { YearFlag } from '../../../timeline/ui/YearFlag';
import { snapYear } from '../../../timeline/ui/yearLine';
import { useDragPan, useTimeChartWheel } from '../../../timeline/ui/wheel';
import { formatWindow, parseWindow, parseYear, setViewParams, useViewParam } from '../../../timeline/urlState';
import { FIRST_FILES, type TimelineViewProps } from '../../../timeline/views';
import { alternativeDates } from './regionDates';
import { PersonPanels } from './PersonPanels';
import { RegionLane } from './RegionLane';
import { RegionsControls, RegionsLegends } from './RegionsControls';
import { AXIS_WIDTH, chartLayout, emptyLanes, GUTTER, laneContents, LANE_TYPES, type LaneType, VIEW_WIDTH } from './regionsLayout';
import './regions.css';

type WindowRange = [number, number];
function toggle<T>(set: ReadonlySet<T>, id: T): Set<T> {
   const next = new Set(set);
   if (!next.delete(id)) next.add(id);
   return next;
}

function Regions({ store, params }: { store: TimelineStore; params: TimelineViewProps['params'] }): React.ReactElement {
   const t = useT(), locale = useLocale();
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
   const year = clampYear(parseYear(useViewParam('year')) ?? -1000, range);
   const id = useViewParam('sel');
   const selection = useResolvedEntry(store, id);
   const selected = selection.entry?.kind === 'person' ? selection.entry.row : null;
   const minor = span <= 300;
   const minorPeople = useEnsureMinor(store, 'people', minor);
   const minorEvents = useEnsureMinor(store, 'events', minor);
   const [lanes, setLanes] = useState<Set<LaneType>>(() => new Set(LANE_TYPES));
   const [regions, setRegions] = useState<Set<string> | null>(null);
   const [collapsed, setCollapsed] = useState(new Set<string>());
   const [pinned, setPinned] = useState(false);
   const scale = useMemo(() => createTimeScale({ axis: core.axis, extended: true, x0: GUTTER, width: AXIS_WIDTH,
      widths: { gap: 0, modern: 0, future: 0 }, eras: [], window: win }), [core, win]);
   const contents = useMemo(() => laneContents(store, scale, { lanes, regions }), [store, store.version, lanes, regions, scale]);
   const drawing = useRef<HTMLDivElement>(null), well = useRef<HTMLDivElement>(null);
   const [chartWidth, setChartWidth] = useState(VIEW_WIDTH);
   useLayoutEffect(() => {
      const el = drawing.current!;
      const measure = () => setChartWidth(el.clientWidth || VIEW_WIDTH);
      measure();
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      return () => observer.disconnect();
   }, []);
   const families = useMemo(() => chartLayout(contents, scale, collapsed, selected?.id ?? null, locale, chartWidth),
      [contents, scale, collapsed, selected, locale, chartWidth]);
   const hidden = emptyLanes(contents);
   const extendedStrip = win !== null;
   const segments = useMemo(() => {
      const segments = buildPeriodSegments(store.eras(), locale, [core.axis.start, core.axis.end]);
      if (!segments.length) {
         const label = formatRange(core.axis.start, core.axis.end, locale);
         segments.push({ lo: core.axis.start, hi: core.axis.end, label, title: label, gap: true });
      }
      if (extendedStrip) {
         for (const zone of core.axis.zones) {
            if ((zone.id !== 'gap' && zone.id !== 'modern') || zone.from === null || zone.to === null) continue;
            const label = zone.id === 'modern' ? t('timeline.zone.modern') : formatRange(zone.from, zone.to, locale);
            segments.push({ lo: zone.from, hi: zone.to, label, title: label, gap: zone.id === 'gap' });
         }
      }
      return segments;
   }, [store, store.version, core, locale, t, extendedStrip]);
   const roots = core.regions.filter(r => !r.parent);
   const rows = useMemo(() => contents.flatMap(l => [ ...l.kings, ...l.periods ].map(({ person, period }) => {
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
   })), [contents, locale, t]);
   function changeWindow(next: WindowRange | null) {
      const nextYear = clampYear(year, next ?? full);
      setViewParams({ win: formatWindow(next), ...(nextYear === year ? {} : { year: String(nextYear) }) });
   }
   function zoom(factor: number, at = year) {
      if (!win && factor < 1) return;
      const next = zoomWindow(range, factor, clampYear(at, range), bounds);
      changeWindow(next ?? bounds);
   }
   function step(delta: number) {
      const next = clampYear(year + delta, bounds);
      const shift = next - clampYear(next, range);
      setPinned(true);
      setViewParams({ year: String(next), ...(shift ? { win: formatWindow(clampWindow(range[0] + shift, range[1] + shift, bounds)) } : {}) });
   }
   useTimeChartWheel(well, (factor, fraction) => zoom(factor, scale.invert(Math.max(GUTTER, Math.min(scale.mainEnd, fraction * VIEW_WIDTH)))!));
   const dragStart = useRef<{ win: WindowRange; fraction: number } | null>(null);
   const pan = useDragPan(drawing, { enabled: !!win, onPan(dx) {
      if (!dragStart.current) return;
      dragStart.current.fraction -= dx * VIEW_WIDTH / AXIS_WIDTH;
      changeWindow(panWindow(dragStart.current.win, dragStart.current.fraction, bounds));
   } });
   function pointerYear(e: MouseEvent) {
      const rect = drawing.current!.getBoundingClientRect();
      if (!rect.width) return null;
      const at = scale.invert((e.clientX - rect.left) / rect.width * VIEW_WIDTH);
      return at === null ? null : clampYear(snapYear(at, span / AXIS_WIDTH), range);
   }
   function select(id: string | null) { setViewParams({ sel: id }); }
   return <>
      <RegionsControls lanes={lanes} toggleLane={type => setLanes(toggle(lanes, type))} regions={roots} selectedRegions={regions}
         toggleRegion={id => setRegions(toggle(regions ?? new Set(roots.map(r => r.id)), id))}
         collapse={all => setCollapsed(new Set(all ? core.regions.map(r => r.id) : []))}
         window={win} zoom={zoom} pan={fraction => changeWindow(panWindow(range, fraction, bounds))} reset={() => changeWindow(null)} />
      {[minorPeople, minorEvents, selection].map((state, i) => state.status === 'error' &&
         <ErrorState key={i} title={t('timeline.error.title')} error={state.error} onRetry={state.retry} />)}
      <section className="regions-well" aria-label={t('timeline.regions.title')}>
         <div ref={well}>
            <PeriodStrip segments={segments} window={win} onWindow={changeWindow} yearMark={year} />
            <div className="regions-chart" ref={drawing}
               onPointerDownCapture={e => { dragStart.current = win && !(e.target as Element).closest('button') ? { win, fraction: 0 } : null; }}
               onPointerMove={e => {
                  if (pinned || e.buttons || e.pointerType === 'touch') return;
                  const value = pointerYear(e);
                  if (value !== null && value !== year) setViewParams({ year: String(value) });
               }}
               onClickCapture={e => { if (pan.dragged()) e.stopPropagation(); }}
               onClick={e => {
                  const value = pointerYear(e);
                  if (value === null) return;
                  if (!pinned) setViewParams({ year: String(value) });
                  setPinned(!pinned);
               }}>
               {families.map(family => <RegionLane key={family.region.id} family={family} store={store} scale={scale} span={span} year={year}
                  pinned={pinned} selected={selected?.id ?? null} onSelect={select} onToggle={id => setCollapsed(old => toggle(old, id))} />)}
               {!families.length && <svg className="regions-drawing" viewBox="0 0 1110 72" role="img" aria-label={t('timeline.regions.empty')}>
                  <YearFlag x={scale.x(year)!} year={year} pinned={pinned} viewWidth={VIEW_WIDTH} height={72} />
                  <text x={GUTTER} y={52}>{t('timeline.regions.empty')}</text>
               </svg>}
            </div>
         </div>
         {!!hidden.length && <p className="caption">{t('timeline.regions.hiddenEmpty', {
            names: roots.filter(r => hidden.includes(r.id)).map(r => txt(r.name, locale)).join(', '),
         })}</p>}
         <div className="tl-seg"><button type="button" aria-pressed={pinned} onClick={() => setPinned(!pinned)}>
            {t(pinned ? 'timeline.regions.releaseYear' : 'timeline.regions.pinYear')}</button>
            <button type="button" aria-pressed={!!win && win[1] > 150}
               onClick={() => setViewParams({ win: '80..2050', year: String(Math.max(year, 325)) })}>{t('timeline.regions.after100')}</button></div>
         <RegionsLegends />
         <ChartTable caption={t('timeline.table.caption', { window: windowLabel(win, locale) })} rows={rows}
            columns={[ { key: 'person', label: t('timeline.regions.person') }, { key: 'role', label: t('timeline.regions.role') },
               { key: 'region', label: t('timeline.kind.region') }, { key: 'from', label: t('timeline.regions.from') }, { key: 'to', label: t('timeline.regions.to') },
               { key: 'alternatives', label: t('timeline.entry.altDating') } ]} />
      </section>
      <PersonPanels store={store} params={params} person={selected} minor={minor} year={year} pinned={pinned} select={select} step={step}
         message={t(!id ? 'timeline.regions.pickPerson' : selection.status === 'loading' ? 'timeline.loading' : 'timeline.notShown')} />
   </>;
}

export function RegionsView({ params }: TimelineViewProps): React.ReactElement {
   const t = useT();
   const state = useTimeline(FIRST_FILES.regions, { idle: [ 'research/index.json' ] });
   return <TimelineLayout view="regions" title={t('timeline.view.regions.title')} description={t('timeline.view.regions.description')}>
      <TimelineGate state={state} isEmpty={s => !s.people().length && !s.events().length &&
         !s.core().minor.people.length && !s.core().minor.events.length && !s.chapters().some(c => c.written) && !s.core().groups.some(g => g.when)}>
         {store => <Regions key={store.set} store={store} params={params} />}
      </TimelineGate>
   </TimelineLayout>;
}
