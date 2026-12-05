import { useEffect, useId, useMemo, useRef } from 'react';
import { geoPath, type GeoProjection } from 'd3-geo';
import { Globe, House, Maximize2, Minimize2, X } from 'lucide-react';
import type { FeatureCollection, MultiLineString } from 'geojson';
import { ErrorState } from '../../../components/ErrorState';
import { useLocale, useT } from '../../../i18n';
import { cx } from '../../../lib/cx';
import type { Journey, Person, Position, Territory } from '../../../timeline/contract';
import type { TimelineStore } from '../../../timeline/data/store';
import { paletteVar } from '../../../timeline/format/colors';
import { formatYear } from '../../../timeline/format/dates';
import { txt } from '../../../timeline/format/text';
import { createLabelBoxes, textWidth } from '../../../timeline/scale/packing';
import { useBaseMap } from './baseMap';
import { inside, isUncertain, legStyle, mapContent, type Lens, type MapLayer, type MapPick } from './mapData';
import { clampView, KYW, MAP_H, MAP_W, mapProjection, pxPerDegree, START_VIEW, viewBounds, ZOOM_MIN, zoomAt, type MapView } from './projection';
import './map.css';

export interface MapCanvasProps {
   store: TimelineStore; year: number; view: MapView; onView(view: MapView): void;
   base: 'old' | 'new'; onBase(base: 'old' | 'new'): void; layers: ReadonlySet<MapLayer>;
   selected: Person | null; journey: Journey | null; legSel: number | null;
   pick: MapPick | null; onPick(pick: MapPick | null): void; onSelect(id: string): void;
   lens: Lens; onLens(lens: Lens): void; visiblePeople: ReadonlySet<string>; colorOf(id: string): string;
   allJourneys?: boolean; divisions?: Territory | null; onBack?(): void;
   enlarged?: boolean; onEnlarge?(): void;
   content?: ReturnType<typeof mapContent>;
   landMap?: ReturnType<typeof useBaseMap>;
}
const continents = [
   [ 'europe', 16, 49.5 ], [ 'asia', 96, 46 ], [ 'africa', 21, 3 ], [ 'northAmerica', -101, 46 ],
   [ 'southAmerica', -59, -11 ], [ 'oceania', 134, -25 ], [ 'atlantic', -36, 27 ], [ 'pacific', -140, 8 ], [ 'indian', 80, -22 ],
] as const;

function Geography({ features, projection, land, borders, props, inset = false }: {
   features: ReturnType<typeof mapContent>['main']; projection: GeoProjection; land: FeatureCollection | null;
   borders: MultiLineString | null; props: MapCanvasProps; inset?: boolean;
}): React.ReactElement {
   const locale = useLocale();
   const path = useMemo(() => geoPath(projection), [ projection ]);
   const landPath = useMemo(() => land && path(land), [ land, path ]);
   const borderPath = useMemo(() => borders && path(borders), [ borders, path ]);
   const boxes = createLabelBoxes();
   const [ halfWidth, halfHeight ] = projection.translate();
   const modern = props.base === 'new';
   return <>
      {landPath && <path d={landPath} fill="var(--land)" stroke="var(--coast)" vectorEffect="non-scaling-stroke" />}
      {features.territories.map(({ territory, dashed }) => {
         // D3 spherical polygons use closed, clockwise outer rings. The contract stores open CCW rings.
         const coordinates = territory.polygons.map(polygon => polygon.map(ring => [ ...ring, ring[0] ].reverse()));
         const d = path({ type: 'MultiPolygon', coordinates });
         const picked = props.pick?.id === territory.id;
         return d && <path key={territory.id} data-territory={inset ? undefined : territory.id} d={d}
            fill={paletteVar(territory.color)} fillOpacity={picked ? 0.45 : 0.3}
            stroke={picked ? 'var(--select)' : paletteVar(territory.color)} strokeWidth={1.2} strokeDasharray={dashed ? '5 3' : undefined}
            onClick={e => { e.stopPropagation(); props.onPick({ kind: 'territory', id: territory.id }); }} />;
      })}
      {borderPath && <path d={borderPath} fill="none" stroke="var(--accent)" strokeWidth={1.1} strokeDasharray="5 3" opacity={0.85} pointerEvents="none" />}
      {features.places.map(({ place, state }) => {
         const [ x, y ] = projection([ place.lon!, place.lat! ])!;
         const showAncient = !modern && props.layers.has('places');
         const today = modern || props.layers.has('mcity') ? txt(place.today?.name, locale) : '';
         const name = showAncient ? txt(place.name, locale) : today;
         const extra = showAncient && today ? ' (' + today + ')' : '';
         const labelWidth = textWidth(name + extra);
         const labelY = Math.max(11, Math.min(halfHeight * 2 - 3, y - 3));
         const labelX = [ x + 6, x - 6 - labelWidth ].find(left => left >= 0 && left + labelWidth <= halfWidth * 2
            && boxes.fits(left, labelY - 10, labelWidth, 13, 1));
         const picked = props.pick?.id === place.id;
         const uncertain = isUncertain(place.confidence);
         const ink = showAncient ? 'var(--ink)' : 'var(--accent)';
         return <g key={place.id} data-place={inset ? undefined : place.id} transform={`translate(${x} ${y})`}
            onClick={e => { e.stopPropagation(); props.onPick({ kind: 'place', id: place.id }); }}>
            {picked && <circle r={7} fill="var(--select-soft)" stroke="var(--select)" />}
            {state === 'gone' && showAncient ? <path d="M0 -4L4 0 0 4 -4 0Z" fill="none" stroke="var(--ink)" />
               : <circle r={place.importance === 'major' ? 3.4 : 2.6} fill={uncertain ? 'none' : ink}
                  stroke={uncertain ? ink : undefined} pointerEvents="all" />}
            {labelX !== undefined && <text x={labelX - x} y={labelY - y} className="map-label" fill={ink}>{name}
               <tspan fill="var(--accent)">{extra}</tspan></text>}
         </g>;
      })}
   </>;
}

function Routes({ journeys, projection, props }: { journeys: Journey[]; projection: GeoProjection; props: MapCanvasProps }): React.ReactElement {
   const markerId = useId();
   const bounds = viewBounds(props.view);
   const path = geoPath(projection);
   return <g pointerEvents="none">{journeys.map(journey => {
      const color = props.colorOf(journey.id), arrow = markerId + journey.id;
      return <g key={journey.id}>
         <defs><marker id={arrow} viewBox="0 0 8 8" refX={7} refY={4} markerWidth={5} markerHeight={5} orient="auto">
            <path d="M0 0L8 4 0 8Z" fill={color} /></marker></defs>
         {journey.legs.map((leg, i) => {
            const d = leg.path && path({ type: 'LineString', coordinates: leg.path });
            const { opacity, dash } = legStyle(leg);
            return d && <path key={i} d={d} fill="none" stroke={color} strokeDasharray={dash} opacity={opacity}
               strokeWidth={props.journey?.id === journey.id && props.legSel === i ? 3.4 : 2} markerEnd={`url(#${arrow})`} />;
         })}
         {journey.stops.map((id, i) => {
            const entry = props.store.get(id);
            if (entry?.kind !== 'place') return null;
            const { lon, lat } = entry.row;
            if (lon === null || lat === null || !inside(lon, lat, bounds)) return null;
            const [ x, y ] = projection([ lon, lat ])!;
            return <g key={i} transform={`translate(${x} ${y})`}><circle r={7} stroke={color} fill="var(--surface)"
               strokeDasharray={isUncertain(entry.row.confidence) ? '3 2' : undefined} />
               <text y={3} textAnchor="middle" fill="var(--ink)" fontSize={9}>{i + 1}</text></g>;
         })}
      </g>;
   })}</g>;
}

function pointInMap(element: HTMLElement, x: number, y: number): Position {
   const rect = element.getBoundingClientRect();
   return [ (x - rect.left) * MAP_W / (rect.width || MAP_W), (y - rect.top) * MAP_H / (rect.height || MAP_H) ];
}
export function MapCanvas(props: MapCanvasProps): React.ReactElement {
   const { view, year, store, onView, base, layers, lens, divisions } = props;
   const t = useT(), locale = useLocale();
   const ownLand = useBaseMap('land', !props.landMap);
   const land = props.landMap ?? ownLand, borders = useBaseMap('borders', base === 'new' || layers.has('mbord'));
   const container = useRef<HTMLDivElement>(null);
   const drag = useRef<{ x: number; y: number; view: MapView; moved: boolean } | null>(null);
   const suppressClick = useRef(false);
   const projection = useMemo(() => mapProjection(view), [ view ]);
   const content = props.content ?? mapContent(props);
   const { main, detail, inset, scene } = content;
   const journeys = base === 'new' ? [] : props.allJourneys && props.selected
      ? store.journeys().filter(j => j.people[0] === props.selected!.id) : props.journey ? [ props.journey ] : [];
   const world = pxPerDegree(view) < 6, max = lens === 'max';
   const { magnification, width, height, view: lensView, fits: lensFits, shown: showLens } = inset;
   const lensProjection = useMemo(() => mapProjection(lensView, width, height), [ max ]);
   const [ w, s, e, n ] = viewBounds(lensView, width, height);
   const [ left, top ] = projection([ w, n ])!, [ right, bottom ] = projection([ e, s ])!;
   const home = view.lon === START_VIEW.lon && view.lat === START_VIEW.lat && view.zoom === START_VIEW.zoom;
   const center: Position = [ MAP_W / 2, MAP_H / 2 ];
   useEffect(() => {
      const element = container.current!;
      function wheel(event: WheelEvent) {
         event.preventDefault();
         if (event.deltaY) onView(zoomAt(view, event.deltaY < 0 ? 1.25 : 0.8, pointInMap(element, event.clientX, event.clientY)));
      }
      element.addEventListener('wheel', wheel, { passive: false });
      return () => element.removeEventListener('wheel', wheel);
   }, [ view, onView ]);
   const geography = { land: land.land, borders: borders.borders, props };
   const atlasError = land.error ? land : borders;
   const peopleLabels = createLabelBoxes();
   return <section className="map-well">
      <div className="map-well-head"><span className="caption">{home ? t('timeline.map.view.start') : view.zoom === ZOOM_MIN
         ? t('timeline.map.view.world') : t('timeline.map.view.zoom', { percent: Math.round(view.zoom / START_VIEW.zoom * 100) })}
         {props.enlarged && ' · ' + t('timeline.map.view.enlarged')}</span>
         {props.onEnlarge && <button onClick={props.onEnlarge}>{t(props.enlarged ? 'timeline.map.reduce' : 'timeline.map.enlarge')}</button>}</div>
      <div className="map-stage" ref={container}><div className="map-interaction" tabIndex={0} role="group" aria-label={t('timeline.map.canvasLabel')}
         onKeyDown={event => {
            const delta: Record<string, Position> = { ArrowLeft: [ -40, 0 ], ArrowRight: [ 40, 0 ], ArrowUp: [ 0, 40 ], ArrowDown: [ 0, -40 ] };
            if (delta[event.key]) {
               const [ dx, dy ] = delta[event.key];
               onView(clampView({ ...view, lon: view.lon + dx / pxPerDegree(view), lat: view.lat + dy / (KYW * view.zoom) }));
            } else if ([ '+', '=', '-', '−' ].includes(event.key)) onView(zoomAt(view, ['-', '−'].includes(event.key) ? 0.8 : 1.25, center));
            else return;
            event.preventDefault();
         }}
         onPointerDown={event => {
            if (event.button !== 0) return;
            drag.current = { x: event.clientX, y: event.clientY, view, moved: false };
            suppressClick.current = false;
         }}
         onPointerMove={event => {
            const start = drag.current;
            if (!start || !event.buttons) return;
            const dx = event.clientX - start.x, dy = event.clientY - start.y;
            if (!start.moved && Math.hypot(dx, dy) < 3) return;
            start.moved = true;
            event.currentTarget.setPointerCapture?.(event.pointerId);
            const rect = event.currentTarget.getBoundingClientRect();
            onView(clampView({ ...start.view, lon: start.view.lon - dx * MAP_W / (rect.width || MAP_W) / pxPerDegree(start.view),
               lat: start.view.lat + dy * MAP_H / (rect.height || MAP_H) / (KYW * start.view.zoom) }));
         }}
         onPointerUp={() => { suppressClick.current = !!drag.current?.moved; drag.current = null; }}
         onPointerCancel={() => { drag.current = null; }}
         onClickCapture={event => { if (suppressClick.current) { event.stopPropagation(); suppressClick.current = false; } }}
         onClick={() => props.onPick(null)}>
         <svg viewBox="0 0 900 560" role="img" aria-label={t('timeline.map.takeaway', { year: formatYear(year, locale),
            territories: content.territoryCount, places: content.places.length, people: scene.length })}>
            <Geography {...geography} projection={projection} features={main} />
            <Routes props={props} projection={projection} journeys={journeys} />
            {scene.map(({ person, lon, lat }) => {
               const [ x, y ] = projection([ lon, lat ])!, selected = props.selected?.id === person.id;
               const name = txt(person.name, locale), labelWidth = textWidth(name);
               const offset = [ 13, 27, -13, -27 ].find(dy => peopleLabels.fits(x + 6, y + dy - 10, labelWidth, 12, 1));
               return <g key={person.id} data-person={person.id} className={cx(selected && 'map-moving-person')}
                  style={{ transform: `translate(${x}px, ${y}px)` }} onClick={ev => { ev.stopPropagation(); props.onSelect(person.id); }}>
                  {selected && <circle r={10} stroke="var(--select)" strokeWidth={2.4} fill="var(--select-soft)" />}
                  <circle r={3.4} fill={paletteVar(person.color)} />
                  {offset !== undefined && <text x={6} y={offset} className="map-label" fill="var(--ink)">{name}</text>}
               </g>;
            })}
            {world && continents.map(([ key, lon, lat ]) => {
               if (!inside(lon, lat, viewBounds(view))) return null;
               const [ x, y ] = projection([ lon, lat ])!;
               return <text key={key} x={x} y={y} textAnchor="middle" className="map-label" fill="var(--ink-2)">{t(`timeline.map.world.${key}`)}</text>;
            })}
            {showLens && right >= 0 && left <= MAP_W && bottom >= 0 && top <= MAP_H && <rect x={left} y={top} width={right-left} height={bottom-top}
               fill="none" stroke="var(--ink-2)" strokeDasharray="4 3" pointerEvents="none" />}
         </svg>
      </div>
      <div className="map-tools">
         <div role="group" aria-label={t('timeline.map.zoom')} className="tl-seg">
            <button aria-label={t('timeline.map.zoomOut')} onClick={() => onView(zoomAt(view, 0.8, center))}>−</button>
            <button aria-label={t('timeline.map.zoomIn')} onClick={() => onView(zoomAt(view, 1.25, center))}>+</button>
            <button aria-label={t('timeline.map.view.start')} onClick={() => { props.onBack?.(); onView(START_VIEW); }}><House size={14} /></button>
            <button aria-label={t('timeline.map.view.world')} onClick={() => { props.onBack?.(); onView({ lon: 0, lat: 12, zoom: ZOOM_MIN }); }}><Globe size={14} /></button>
         </div>
         <div role="group" aria-label={t('timeline.map.base')} className="tl-seg">{([ 'old', 'new' ] as const).map(b =>
            <button key={b} aria-pressed={base === b} onClick={() => props.onBase(b)}>{t(`timeline.map.base.${b}`)}</button>)}</div>
         {divisions && <div className="map-crumb"><button onClick={props.onBack}>‹ {t('timeline.map.crumb.back')}</button> · {txt(divisions.name, locale)} › {t('timeline.map.crumb.count', { count: divisions.divisions.length })}</div>}
      </div>
      {detail ? <div className="map-lens" style={{ width: width / MAP_W * 100 + '%' }}>
         <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true" onClick={() => props.onPick(null)}>
            <Geography {...geography} inset projection={lensProjection} features={detail} />
         </svg>
         <div className="map-lens-head"><span>{t('timeline.map.lens.title')}</span> ×{(magnification / pxPerDegree(view)).toFixed(1)}
            <button aria-label={t(max ? 'timeline.map.lens.restore' : 'timeline.map.lens.max')} onClick={() => props.onLens(max ? 'on' : 'max')}>
               {max ? <Minimize2 size={12} /> : <Maximize2 size={12} />}</button>
            <button aria-label={t('timeline.map.lens.close')} onClick={() => props.onLens('off')}><X size={12} /></button>
         </div></div> : <button className="map-lens-show" onClick={() => {
            if (!lensFits) onView(START_VIEW);
            props.onLens('on');
         }}>{t('timeline.map.lens.show')}</button>}
      {!!journeys.length && <div className="map-route-legend">{([ 'land', 'sea', 'supposed' ] as const).map(key =>
         <span key={key}><i className={'map-key-' + key} />{t(`timeline.map.legend.${key}`)}</span>)}</div>}
      </div>
      {(base === 'new' || layers.has('mbord') || layers.has('mcity')) && <p className="caption">{t(`timeline.map.modCaption.${base}`)}</p>}
      {atlasError.error && <ErrorState title={t('timeline.map.atlasError')} error={atlasError.error} onRetry={atlasError.retry} />}
   </section>;
}
