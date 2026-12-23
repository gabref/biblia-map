import { useEffect, useMemo, useRef, useState } from 'react';
import { ErrorState } from '../../../components/ErrorState';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { useNavRail } from '../../../hooks/useNavRail';
import { useLocale, useT } from '../../../i18n';
import type { Journey, Position, SetId, Territory } from '../../../timeline/contract';
import { useEnsureMinor, useResolvedEntry, useTimeline } from '../../../timeline/data/hooks';
import type { TimelineStore } from '../../../timeline/data/store';
import { paletteVar } from '../../../timeline/format/colors';
import { formatDated, formatYear, isSpan, whenBounds } from '../../../timeline/format/dates';
import { txt } from '../../../timeline/format/text';
import { ChartTable } from '../../../timeline/ui/ChartTable';
import { Disclosure } from '../../../timeline/ui/Disclosure';
import { LegendDisclosure } from '../../../timeline/ui/DotLegend';
import { EntrySelection, SelectionSheet } from '../../../timeline/ui/SelectionSheet';
import { TimelineFilters, useTimelineNarrow } from '../../../timeline/ui/TimelineFilters';
import { TimelineGate } from '../../../timeline/ui/TimelineGate';
import { TimelineLayout } from '../../../timeline/ui/TimelineLayout';
import { notableFromCounts } from '../../../timeline/scale/ticks';
import { openingYear } from '../../../timeline/scale/windows';
import { parseWindow, parseYear, setViewParams, useViewParam } from '../../../timeline/urlState';
import { FIRST_FILES, type TimelineViewProps } from '../../../timeline/views';
import { readStoredValue, writeStoredValue } from '../../../utils/storage';
import { useBaseMap } from './baseMap';
import { MAP_PHONE, MapCanvas } from './MapCanvas';
import { combineContent, covers, entryYearCounts, inside, LENS_CENTRE, mapLens, mapMain, type Lens, type MapLayer, type MapPick } from './mapData';
import { formatAlternatives, formatMapDate } from './mapDates';
import { journeyColor, journeyColors, JourneyRow, PickPanel, personMoves, PickSummary, RoutePanel, RouteSummary, ScenePanels, TerritoryPanel, type JourneyColor } from './MapSidePanels';
import { isVisible, LevelButtons, levelChoice, PeoplePicker, readPeopleChoice, savePeopleChoice, type PeopleChoice } from './PeoplePicker';
import { clampView, fitBounds, pxPerDegree, sameView, startView, viewBounds, type Bounds, type MapSize, type MapView as View } from './projection';
import { boundYear, TimeScrubber } from './TimeScrubber';

const colorsKey = 'bibliamap-map-journey-colors';
function readColors(): Record<string, JourneyColor> {
   try {
      const pairs = Object.entries(JSON.parse(readStoredValue(colorsKey) ?? '{}')).filter(([, value]) => journeyColors.includes(value as JourneyColor));
      return Object.fromEntries(pairs) as Record<string, JourneyColor>;
   } catch { return {}; }
}
function routeBounds(journeys: Journey[]): Bounds | null {
   let bounds: Bounds | null = null;
   for (const j of journeys) {
      for (const leg of j.legs) {
         for (const [ lon, lat ] of leg.path ?? []) {
            if (!bounds) bounds = [ lon, lat, lon, lat ];
            else {
               bounds[0] = Math.min(bounds[0], lon); bounds[1] = Math.min(bounds[1], lat);
               bounds[2] = Math.max(bounds[2], lon); bounds[3] = Math.max(bounds[3], lat);
            }
         }
      }
   }
   return bounds;
}
const LAYERS = [ 'terr', 'places', 'gone', 'people', 'mbord', 'mcity' ] as const;
const DEFAULT_LAYERS: ReadonlySet<MapLayer> = new Set([ 'terr', 'places', 'people' ]);
/**
 * Active filters for the "Filters" button (design 4.1.1): "Verified only"; people to show other than
 * "Main and secondary"; hand-picked people (1 if any); each layer that differs from the default set; a chosen place.
 */
export function mapFilterCount({ set, choice, layers, pick }: {
   set: SetId; choice: PeopleChoice; layers: ReadonlySet<MapLayer>; pick: MapPick | null;
}): number {
   return Number(set === 'checked') + Number(choice.level !== 1) + Number(choice.extra.size > 0 || choice.hidden.size > 0)
      + LAYERS.filter(layer => layers.has(layer) !== DEFAULT_LAYERS.has(layer)).length + Number(pick?.kind === 'place');
}
export function MapView({ params }: TimelineViewProps): React.ReactElement {
   const t = useT();
   const land = useBaseMap('land', true);
   const state = useTimeline(FIRST_FILES.map, { idle: [ 'research/index.json' ] });
   const coarse = useMediaQuery('(pointer: coarse)');
   return <TimelineLayout view="map" title={t('timeline.view.map.title')} description={t(coarse ? 'timeline.view.map.descriptionTouch' : 'timeline.view.map.description')}
      about={t(coarse ? 'timeline.map.timeHintTouch' : 'timeline.map.timeHint')}>
      <TimelineGate state={state} isEmpty={s => !s.core().places.length && !s.territories().length && !s.journeys().length && !s.people().length && !s.events().length}>
         {store => <MapPage key={store.set} store={store} params={params} land={land} />}
      </TimelineGate>
   </TimelineLayout>;
}
function MapPage({ store, params, land }: { store: TimelineStore; params: TimelineViewProps['params']; land: ReturnType<typeof useBaseMap> }): React.ReactElement {
   const t = useT(), locale = useLocale();
   const rawYear = parseYear(useViewParam('year')), sel = useViewParam('sel'), pickParam = useViewParam('pick');
   const journeyParam = useViewParam('journey');
   // What the page opens on: the route a link names, or the place it names when that is off the start view. It belongs
   // to the stage's size, so it is worked out again when a phone's stage is measured.
   const [ opening ] = useState(() => {
      const journey = journeyParam && store.get(journeyParam), place = pickParam?.startsWith('place:') && store.get(pickParam.slice(6));
      const route = journey && journey.kind === 'journey' ? routeBounds([ journey.row ]) : null;
      const { lon, lat } = place && place.kind === 'place' ? place.row : { lon: null, lat: null };
      return (size?: MapSize): View => {
         if (route) return fitBounds(route, 0.7, size);
         const start = startView(size);
         return lon === null || lat === null || inside(lon, lat, viewBounds(start, size?.w, size?.h)) ? start
            : clampView({ ...start, lon, lat }, size);
      };
   });
   const [ view, setView ] = useState<View>(() => opening());
   // The measured stage on phones (MapCanvas); undefined for the 900x560 desktop stage.
   const [ stage, setStage ] = useState<MapSize>();
   const phone = useMediaQuery(MAP_PHONE), narrow = useTimelineNarrow();
   const [ base, setBase ] = useState<'old' | 'new'>('old');
   // The lens covers a fifth of a phone's map: closed there until asked for.
   const [ lens, setLens ] = useState<Lens>(() => phone ? 'off' : 'on');
   // Where the lens looks: moved by dragging its frame on the map or inside it (MAP-1). Not in the URL.
   const [ lensCentre, setLensCentre ] = useState<Position>(LENS_CENTRE);
   const [ layers, setLayers ] = useState<ReadonlySet<MapLayer>>(DEFAULT_LAYERS);
   // Narrow: a tap on the map or a name opens the selection in a bottom sheet (design 4.5).
   const [ sheet, setSheet ] = useState<{ kind: 'person' | 'pick'; fromMap: boolean } | null>(null);
   const mapSurface = useRef<HTMLElement | null>(null);
   const [ enlarged, setEnlarged ] = useState(false), [ choosing, setChoosing ] = useState(false);
   // "Enlarge the map" also folds the left menu to its rail while enlarged (MAP-2); reducing or leaving gives it back.
   const { pushRail } = useNavRail();
   useEffect(() => enlarged ? pushRail() : undefined, [ enlarged, pushRail ]);
   const [ choice, setChoice ] = useState(readPeopleChoice), [ colors, setColors ] = useState(readColors);
   const [ subdivision, setSubdivision ] = useState<{ parent: Territory; previous: View } | null>(null);
   const [ leg, setLeg ] = useState<number | null>(null), [ all, setAll ] = useState(false), [ stops, setStops ] = useState(false);
   const [ clockKey, setClockKey ] = useState(0);
   const detail = pxPerDegree(view) >= 40;
   const peopleFile = useEnsureMinor(store, 'people', choice.level === 2 || [...choice.extra].some(id => store.core().minor.people.includes(id)));
   const eventFile = useEnsureMinor(store, 'events', detail);
   const journeyEntry = useResolvedEntry(store, journeyParam);
   const linkedJourney = journeyEntry.entry?.kind === 'journey' ? journeyEntry.entry.row : null;
   const personEntry = useResolvedEntry(store, sel ?? linkedJourney?.people[0] ?? null);
   const selected = personEntry.entry?.kind === 'person' ? personEntry.entry.row : null;
   const journey = !sel || selected?.id === linkedJourney?.people[0] ? linkedJourney : null;
   const match = /^(place|territory|region):(.+)$/.exec(pickParam ?? '');
   const resolvedPick = useResolvedEntry(store, match?.[2] ?? null);
   const entry = resolvedPick.entry;
   const picked = entry && match?.[1] === entry.kind && (entry.kind === 'place' || entry.kind === 'region' || entry.kind === 'territory') ? entry : null;
   const pick = picked && { kind: picked.kind, id: picked.row.id };
   const rawPeriod = useViewParam('win'), period = useMemo(() => parseWindow(rawPeriod), [ rawPeriod ]);
   const year = boundYear(rawYear ?? (journey && whenBounds(journey.when).lo) ?? openingYear(period));
   const people = useMemo(() => store.people(), [ store, store.version ]);
   const eras = useMemo(() => store.eras(), [ store, store.version ]);
   // Years many entries share: labelled on the time bar before round years (owner rule 2026-12-09).
   const notable = useMemo(() => notableFromCounts(entryYearCounts(store.events(), store.people())), [ store, store.version ]);
   const visible = useMemo(() => new Set(people.filter(p => isVisible(p, choice)).map(p => p.id)), [ people, choice ]);
   const divisions = subdivision?.parent ?? null, context = { year, store, params };
   // Moving the lens recomputes only the lens (review m-3).
   const mainContent = useMemo(() => mapMain({ store, year, view, base, layers, divisions, visiblePeople: visible, size: stage }),
      [ store, store.version, year, view, base, layers, divisions, visible, stage ]);
   const lensContent = useMemo(() => mapLens({ store, year, view, base, layers, divisions, lens, lensCentre }),
      [ store, store.version, year, view, base, layers, divisions, lens, lensCentre ]);
   const content = useMemo(() => combineContent(mainContent, lensContent), [ mainContent, lensContent ]);
   function onStage(next: MapSize | undefined) {
      if (next?.w === stage?.w && next?.h === stage?.h) return;
      // The opening view and the start view belong to the stage's size; any other view is kept and clamped.
      const own = [ opening, startView ].find(fit => sameView(view, fit(stage)));
      setView(own ? own(next) : clampView(view, next));
      setStage(next);
   }
   const { scene, places } = content;
   function onYear(y: number) { setViewParams({ year: String(boundYear(y)) }); }
   function onPick(p: MapPick | null, fromMap = false) {
      setViewParams({ pick: p ? p.kind + ':' + p.id : null });
      if (p) setEnlarged(false);
      if (p && narrow) setSheet({ kind: 'pick', fromMap });
   }
   function onSelect(id: string | null, fromMap = false) {
      // Narrow: a tap always selects (and opens the sheet); a second tap on the same person does not clear it.
      const keep = narrow && !!id;
      setViewParams({ sel: !keep && selected?.id === id ? null : id, journey: null });
      setLeg(null); setAll(false); setStops(false);
      if (id) setEnlarged(false);
      if (keep) setSheet({ kind: 'person', fromMap });
   }
   function onChoice(next: PeopleChoice) {
      setChoice(next); savePeopleChoice(next);
      if (selected && !isVisible(selected, next)) onSelect(null);
   }
   function toggleLayer(layer: MapLayer) {
      setLayers(current => {
         const next = new Set(current);
         if (next.has(layer)) next.delete(layer); else next.add(layer);
         return next;
      });
   }
   function back() {
      if (subdivision) setView(subdivision.previous);
      setSubdivision(null);
   }
   function onDivisions(territory: Territory) {
      setSheet(null);
      if (territory.id === divisions?.id) { back(); return; }
      setSubdivision({ parent: territory, previous: subdivision?.previous ?? view });
      setView(fitBounds(territory.bbox, 0.8, stage)); setBase('old');
      setLayers(current => new Set(current).add('terr'));
      if (!covers(territory.when, year)) {
         const { lo, hi } = whenBounds(territory.when);
         onYear(lo === null ? hi! : Math.min(lo + 20, hi ?? Infinity));
         setClockKey(k => k + 1);
      }
   }
   function onJourney(j: Journey | null) {
      const lo = j && whenBounds(j.when).lo;
      setViewParams({ journey: j?.id ?? null, sel: selected?.id ?? null, year: String(boundYear(lo ?? year)) });
      setClockKey(k => k + 1); setLeg(null);
      const bounds = j && routeBounds([ j ]);
      if (bounds) setView(fitBounds(bounds, 0.7, stage));
   }
   function colorOf(id: string) {
      const entry = store.get(id);
      return Object.hasOwn(colors, id) ? journeyColor(colors[id]) : paletteVar(entry?.kind === 'journey' ? entry.row.color : null);
   }
   function onColor(id: string, color: JourneyColor) {
      const next = { ...colors, [id]: color };
      setColors(next); writeStoredValue(colorsKey, JSON.stringify(next));
   }
   const journeyProps = { store, params, journey, leg, onLeg: setLeg, onJourney, colorOf, onColor };
   const routes = selected ? store.journeys().filter(j => j.people[0] === selected.id) : [];
   const yearLabel = formatYear(year, locale), world = pxPerDegree(view) < 6;
   const sceneRows = scene.map(({ person, location, period: { when } }) => {
      function endpoint(side: 'from' | 'to') {
         if (isSpan(when)) {
            const date = when[side];
            return formatDated(date && { ...date, chronology: date.chronology ?? when.chronology }, locale);
         }
         const bound = side === 'from' ? when.lo : when.hi;
         if (bound === null) return formatDated(null, locale);
         const chronology = side === 'from' || when.lo === null ? when.chronology : undefined;
         return formatDated({ ...when, lo: bound, hi: bound, chronology }, locale);
      }
      return { who: txt(person.name, locale), where: txt(location.name, locale),
         from: endpoint('from'), to: endpoint('to'), alt: formatAlternatives(when, locale) };
   });
   const sceneColumns: { key: string; label: string }[] = ([ 'who', 'where', 'from', 'to' ] as const)
      .map(key => ({ key, label: t(`timeline.map.${key}`) }));
   if (sceneRows.some(row => row.alt)) sceneColumns.push({ key: 'alt', label: t('timeline.entry.altDating') });
   const sourceError = [ peopleFile, eventFile, personEntry, journeyEntry, resolvedPick ].find(s => s.status === 'error');
   const unknown = (sel && (personEntry.status === 'notShown' || (personEntry.status === 'found' && !selected)))
      || (journeyParam && (journeyEntry.status === 'notShown' || (journeyEntry.status === 'found' && (!linkedJourney || (selected && !journey)))))
      || (pickParam && (!match || resolvedPick.status === 'notShown' || (resolvedPick.status === 'found' && !picked)));
   const missing = personEntry.status === 'notShown' ? sel : journeyEntry.status === 'notShown' ? journeyParam
      : resolvedPick.status === 'notShown' ? match?.[2] : null;
   const filterCount = mapFilterCount({ set: store.set, choice, layers, pick });
   // "Show all" also turns the People layer back on: the scene is empty with it off whatever the people filter says.
   const showsAll = choice.level === 2 && !choice.hidden.size && layers.has('people');
   const legend = base === 'new' || layers.has('mbord') || layers.has('mcity');
   const sheetPerson = sheet?.kind === 'person' && (selected ?? null);
   return <div className="map-page">
      {sourceError?.status === 'error' && <ErrorState title={t('timeline.error.title')} error={sourceError.error} onRetry={sourceError.retry} />}
      {unknown && <p role="status">{store.set === 'checked' && missing ? t('timeline.set.notInSet', { name: missing }) : t('timeline.notShown')}</p>}
      <div className="map-columns"><div className="map-main">
         <MapCanvas {...context} content={content} landMap={land} view={view} onView={setView} base={base} onBase={setBase} layers={layers}
            selected={selected} journey={stops ? null : journey ?? routes.find(j => covers(j.when, year)) ?? null}
            legSel={leg} allJourneys={all && !stops} pick={pick} onPick={p => onPick(p, true)} onSelect={id => onSelect(id, true)} visiblePeople={visible}
            lens={lens} onLens={setLens} lensCentre={lensCentre} onLensCentre={setLensCentre} colorOf={colorOf} divisions={divisions} onBack={back} enlarged={enlarged} onEnlarge={() => setEnlarged(!enlarged)}
            onSize={onStage} focusRef={mapSurface} />
         {!enlarged && <>
            <TimeScrubber key={clockKey} axis={store.core().axis} year={year} onYear={onYear} powers={store.core().groups} eras={eras} selected={selected} notable={notable} period={period} />
            {/* Narrow: the time bar's key and the modern-map caption, in the page's one "Legend" disclosure. */}
            {narrow && <LegendDisclosure>
               {legend && <p className="caption">{t(`timeline.map.modCaption.${base}`)}</p>}
               <p className="caption">{t('timeline.map.scrubberCaption')}</p>
            </LegendDisclosure>}
            <ScenePanels {...context} scene={scene} selected={selected} onPick={onPick} onSelect={onSelect} detailed={detail} showPeople={!world && base === 'old'} allShown={showsAll}
               onShowAll={narrow ? showsAll ? null : () => {
                  onChoice(levelChoice(2));
                  setLayers(current => new Set(current).add('people'));
               } : undefined} />
            {/* Two tables in a row: each disclosure says which (final phone audit M-7). */}
            {!world && <ChartTable label={t('timeline.map.sceneTable')} caption={t('timeline.map.onScene', { year: yearLabel })} columns={sceneColumns} rows={sceneRows} />}
            <ChartTable label={t('timeline.map.powersTable')} caption={t('timeline.map.powers') + ' · ' + yearLabel}
               columns={[ { key: 'name', label: t('timeline.kind.territory') }, { key: 'when', label: t('timeline.entry.when') } ]}
               rows={store.territories().filter(row => covers(row.when, year)).map(row => ({ name: txt(row.name, locale), when: formatMapDate(row.when, locale) }))} />
         </>}
      </div>
      {!enlarged && <aside className="map-side" aria-label={t('timeline.map.layers')}>
         <TimelineFilters count={filterCount}><section className="map-panel map-filters"><h2>{t('timeline.map.peopleToShow')}</h2>
            <small>{t('timeline.map.filterCount', { shown: visible.size, total: people.length })}</small>
            <LevelButtons choice={choice} onChange={onChoice} />
            <button aria-haspopup="dialog" onClick={() => setChoosing(true)}>{t('timeline.map.choosePeople')}</button>
            {(choice.extra.size > 0 || choice.hidden.size > 0) && <small>{t('timeline.map.customNote')}</small>}
            <h3>{t('timeline.map.layers')}</h3>
            <div className="map-chips">{LAYERS.map(layer => {
               const forced = base === 'new' && (layer === 'mbord' || layer === 'mcity');
               return <button key={layer} aria-pressed={forced || layers.has(layer)} disabled={forced}
                  title={forced ? t('timeline.map.layer.forced') : undefined} onClick={() => toggleLayer(layer)}>{t(`timeline.map.layer.${layer}`)}</button>;
            })}</div>
            <p className="caption">{t('timeline.map.zoomNote', { count: places.length })}
               {world && ' · ' + t('timeline.map.worldHint')}
               {(base === 'new' || layers.has('mcity')) && ' · ' + t('timeline.map.citiesNote', { count: places.filter(p => p.place.today?.name).length })}
               {layers.has('gone') && ' · ' + t('timeline.map.goneNote', { count: places.filter(p => p.state === 'gone').length })}</p>
            <Disclosure label={t('timeline.map.selectPlace')}><div className="map-chips">{places.map(({ place }) =>
               <button key={place.id} onClick={() => onPick({ kind: 'place', id: place.id })}>{txt(place.name, locale)}</button>)}</div></Disclosure>
         </section></TimelineFilters>
         {picked && <PickPanel key={picked.row.id} {...context} entry={picked} divisions={divisions} onDivisions={onDivisions} onClose={() => onPick(null)} />}
         {!selected && journey && !journey.people.length && <section className="map-panel"><JourneyRow route={journey} {...journeyProps} /></section>}
         {selected && <RoutePanel key={selected.id} year={year} {...journeyProps} person={selected}
            all={all} onAll={() => {
               setAll(!all);
               const bounds = !all && routeBounds(routes);
               if (bounds) setView(fitBounds(bounds, 0.7, stage));
            }} stops={stops} onStops={setStops} onClose={() => onSelect(null)} onYear={y => { onYear(y); setClockKey(k => k + 1); }} />}
         <TerritoryPanel {...context} pick={pick} onPick={onPick} />
      </aside>}</div>
      {choosing && <PeoplePicker open onClose={() => setChoosing(false)} people={people} {...choice} onChange={onChoice} />}
      {narrow && <SelectionSheet open={!!sheet} onClose={() => setSheet(null)} returnFocus={sheet?.fromMap ? mapSurface : undefined}
         // "Route of …" only for a person who moves (final phone audit M-8); otherwise "Person", as a place sheet says "Place".
         title={sheet?.kind === 'person' ? sheetPerson && !personMoves(store, sheetPerson) ? t('timeline.kind.person')
            : [ t('timeline.map.routeOf'), sheetPerson && txt(sheetPerson.name, locale) ].filter(Boolean).join(' ')
            : t(`timeline.map.pick.${picked?.kind ?? (match?.[1] as MapPick['kind'] | undefined) ?? 'place'}`)}>
         {sheet?.kind === 'person' ? <EntrySelection store={store} params={params} entry={personEntry} id={sel ?? undefined}
            extra={sheetPerson && <RouteSummary store={store} year={year} person={sheetPerson} />} />
            : sheet && <EntrySelection store={store} params={params} entry={resolvedPick} id={match?.[2]}
               extra={picked && <PickSummary entry={picked} year={year} divisions={divisions} onDivisions={onDivisions} />} />}
      </SelectionSheet>}
   </div>;
}
