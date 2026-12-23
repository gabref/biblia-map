import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { geoPath, type GeoProjection } from 'd3-geo';
import { Globe, House, Maximize2, Minimize2, RotateCcw, X } from 'lucide-react';
import type { MultiLineString } from 'geojson';
import { ErrorState } from '../../../components/ErrorState';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { useLocale, useT, type Locale } from '../../../i18n';
import { cx } from '../../../lib/cx';
import type { Journey, Person, Position, Territory } from '../../../timeline/contract';
import type { TimelineStore } from '../../../timeline/data/store';
import { paletteVar } from '../../../timeline/format/colors';
import { formatYear } from '../../../timeline/format/dates';
import { txt } from '../../../timeline/format/text';
import { createLabelBoxes, textWidth } from '../../../timeline/scale/packing';
import { useTimelineNarrow } from '../../../timeline/ui/TimelineFilters';
import { COAST_DETAIL_ZOOM, useBaseMap, useDetailedCoastline } from './baseMap';
import { BIBLE_LANDS_BOX, clampLensCentre, inside, keepFrameOnStage, lensAtHome, lensConnector, clearOfBoxes, isUncertain, legStyle, LENS_CENTRE, LENS_STEP, lensRegion, lensScale, mapContent, placeState, showsPlace, type Box, type Lens, type MapLayer, type MapPick } from './mapData';
import { clampView, coastlineTransform, KYW, MAP_SIZE, mapProjection, pxPerDegree, sameView, startView, viewBounds, worldView, zoomAt, zoomMin, type Bounds, type MapSize, type MapView } from './projection';
import './map.css';

export interface MapCanvasProps {
   store: TimelineStore; year: number; view: MapView; onView(view: MapView): void;
   base: 'old' | 'new'; onBase(base: 'old' | 'new'): void; layers: ReadonlySet<MapLayer>;
   selected: Person | null; journey: Journey | null; legSel: number | null;
   pick: MapPick | null; onPick(pick: MapPick | null): void; onSelect(id: string): void;
   lens: Lens; onLens(lens: Lens): void;
   /** Where the lens looks (MAP-1); `onLensCentre` lets the user move it by its frame, inside it, or with the arrow keys. */
   lensCentre?: Position; onLensCentre?(centre: Position): void;
   visiblePeople: ReadonlySet<string>; colorOf(id: string): string;
   allJourneys?: boolean; divisions?: Territory | null; onBack?(): void;
   enlarged?: boolean; onEnlarge?(): void;
   content?: ReturnType<typeof mapContent>;
   landMap?: ReturnType<typeof useBaseMap>;
   /** Told the measured stage on phones (undefined for the 900x560 desktop stage), so the page computes content and fits for it. */
   onSize?(size: MapSize | undefined): void;
   /** Receives the map's focusable surface (the selection sheet returns focus to it). */
   focusRef?: React.RefObject<HTMLElement | null>;
}
/**
 * Where the map draws its measured stage at 1:1 instead of the 900:560 ratio (design 5.10): phones, and a phone held
 * sideways (1.8). The sideways branch stops at the desktop band: a short desktop window (1280x480) keeps the 900x560 stage.
 */
export const MAP_PHONE = '(max-width: 760px), (orientation: landscape) and (max-height: 500px) and (width < 1100px)';
/** A measured stage lower than this (CSS px) puts the zoom tools in a row: a column of four would reach the lens. */
const SHORT_STAGE = 280;
/** Double tap: two touch taps within this time and distance zoom in by two wheel steps. */
const DOUBLE_TAP_MS = 300, DOUBLE_TAP_PX = 24, DOUBLE_TAP_ZOOM = 1.5625;

/** The stage's size in CSS pixels while `on`, kept by a ResizeObserver; undefined otherwise. */
function useStageSize(ref: React.RefObject<Element | null>, on: boolean, exact = false): MapSize | undefined {
   const [ size, setSize ] = useState<MapSize>();
   useLayoutEffect(() => {
      const element = ref.current;
      if (!on || !element) return;
      function measure() {
         const { width: w, height: h } = exact ? element!.getBoundingClientRect()
            : { width: element!.clientWidth, height: element!.clientHeight };
         if (w > 0 && h > 0) setSize(previous => previous?.w === w && previous.h === h ? previous : { w, h });
      }
      measure();
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(measure);
      observer.observe(element);
      return () => observer.disconnect();
   }, [ ref, on, exact ]);
   return on ? size : undefined;
}
const continents = [
   [ 'europe', 16, 49.5 ], [ 'asia', 96, 46 ], [ 'africa', 21, 3 ], [ 'northAmerica', -101, 46 ],
   [ 'southAmerica', -59, -11 ], [ 'oceania', 134, -25 ], [ 'atlantic', -36, 27 ], [ 'pacific', -140, 8 ], [ 'indian', 80, -22 ],
] as const;

type LabelBoxes = ReturnType<typeof createLabelBoxes>;
interface PlaceLabel { name: string; extra: string; x?: number; y: number }
/**
 * Where each place's label goes, claimed in `boxes` in drawing order. The main map passes the same box set on to the
 * people labels, so a person's name never covers a place's.
 */
/** At world zoom only these places keep a name, so the Bible lands box does not fill with labels (review m-6). */
const WORLD_NAMES = new Set([ 'rome', 'jerusalem' ]);
function layoutPlaceLabels(places: ReturnType<typeof mapContent>['main']['places'], projection: GeoProjection,
   props: Pick<MapCanvasProps, 'base' | 'layers'>, locale: Locale, boxes: LabelBoxes, scale = 1, world = false): Map<string, PlaceLabel> {
   const [ halfWidth, halfHeight ] = projection.translate();
   const modern = props.base === 'new';
   const labels = new Map<string, PlaceLabel>();
   // The dots first: a name never prints over a place's dot (review m-7).
   for (const { place } of places) {
      const [ x, y ] = projection([ place.lon!, place.lat! ])!;
      boxes.fits(x - 4 * scale, y - 4 * scale, 8 * scale, 8 * scale, 0);
   }
   for (const { place } of places) {
      if (world && !WORLD_NAMES.has(place.id)) { labels.set(place.id, { name: '', extra: '', x: undefined, y: 0 }); continue; }
      const [ x, y ] = projection([ place.lon!, place.lat! ])!;
      const showAncient = !modern && props.layers.has('places');
      const today = modern || props.layers.has('mcity') ? txt(place.today?.name, locale) : '';
      const name = showAncient ? txt(place.name, locale) : today;
      const extra = showAncient && today ? ' (' + today + ')' : '';
      const labelWidth = textWidth(name + extra, 11 * scale);
      const labelY = Math.max(11 * scale, Math.min(halfHeight * 2 - 3, y - 3 * scale));
      const labelX = [ x + 6 * scale, x - 6 * scale - labelWidth ].find(left => left >= 0 && left + labelWidth <= halfWidth * 2
         && boxes.fits(left, labelY - 10 * scale, labelWidth, 13 * scale, 1));
      labels.set(place.id, { name, extra, x: labelX, y: labelY });
   }
   return labels;
}
function Coastline({ path, view, size }: { path: string | null; view: MapView; size: MapSize }) {
   return path && <g transform={coastlineTransform(view, size)}>
      <path d={path} fill="var(--land)" stroke="var(--coast)" vectorEffect="non-scaling-stroke" />
   </g>;
}
function Geography({ features, projection, borders, props, inset = false, labels: given, labelScale = 1 }: {
   features: ReturnType<typeof mapContent>['main']; projection: GeoProjection;
   borders: MultiLineString | null; props: MapCanvasProps; inset?: boolean; labelScale?: number;
   /** Place labels laid out by the caller (the main map shares its box set with the people labels). */
   labels?: Map<string, PlaceLabel>;
}): React.ReactElement {
   const locale = useLocale();
   const path = useMemo(() => geoPath(projection), [ projection ]);
   const borderPath = useMemo(() => borders && path(borders), [ borders, path ]);
   const labels = given ?? layoutPlaceLabels(features.places, projection, props, locale, createLabelBoxes(), labelScale);
   const modern = props.base === 'new';
   return <>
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
         const { name, extra, x: labelX, y: labelY } = labels.get(place.id)!;
         const picked = props.pick?.id === place.id;
         const hollow = isUncertain(place.confidence) || state !== 'exists';
         const ink = showAncient ? 'var(--ink)' : 'var(--accent)';
         return <g key={place.id} data-place={inset ? undefined : place.id} transform={`translate(${x} ${y})`}
            onClick={e => { e.stopPropagation(); props.onPick({ kind: 'place', id: place.id }); }}>
            {picked && <circle r={7} fill="var(--select-soft)" stroke="var(--select)" />}
            {state === 'gone' && showAncient ? <path d="M0 -4L4 0 0 4 -4 0Z" fill="none" stroke="var(--ink)" />
               : <circle r={place.importance === 'major' ? 3.4 : 2.6} fill={hollow ? 'none' : ink}
                  stroke={hollow ? ink : undefined} pointerEvents="all" />}
            {labelX !== undefined && <text x={labelX - x} y={labelY - y} className="map-label" fill={ink}>{name}
               <tspan fill="var(--accent)">{extra}</tspan></text>}
         </g>;
      })}
   </>;
}

function Routes({ journeys, projection, props, size, phone, labelScale }: {
   journeys: Journey[]; projection: GeoProjection; props: MapCanvasProps; size: MapSize; phone: boolean; labelScale: number;
}): React.ReactElement {
   // Stop numbers: 11px on a phone (drawn 1:1) and on a scaled-down tablet stage; the desktop's 9 otherwise.
   const stop = phone ? { r: 8, font: 11, y: 4 } : labelScale > 1 ? { r: 8 * labelScale, font: 11 * labelScale, y: 4 * labelScale }
      : { r: 7, font: 9, y: 3 };
   const markerId = useId();
   const bounds = viewBounds(props.view, size.w, size.h);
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
            return <g key={i} transform={`translate(${x} ${y})`}><circle r={stop.r} stroke={color} fill="var(--surface)"
               strokeDasharray={isUncertain(entry.row.confidence) ? '3 2' : undefined} />
               <text y={stop.y} textAnchor="middle" fill="var(--ink)" fontSize={stop.font}>{i + 1}</text></g>;
         })}
      </g>;
   })}</g>;
}

function pointInMap(element: Element, x: number, y: number, { w, h }: MapSize): Position {
   const rect = element.getBoundingClientRect();
   return [ (x - rect.left) * w / (rect.width || w), (y - rect.top) * h / (rect.height || h) ];
}
const distance = ([ ax, ay ]: Position, [ bx, by ]: Position) => Math.hypot(bx - ax, by - ay);
const midpoint = ([ ax, ay ]: Position, [ bx, by ]: Position): Position => [ (ax + bx) / 2, (ay + by) / 2 ];
export function MapCanvas(props: MapCanvasProps): React.ReactElement {
   const { view, year, store, onView, base, layers, lens, divisions } = props;
   const t = useT(), locale = useLocale();
   const ownLand = useBaseMap('land', !props.landMap);
   const land = props.landMap ?? ownLand, borders = useBaseMap('borders', base === 'new' || layers.has('mbord'));
   const container = useRef<HTMLDivElement>(null), surface = useRef<HTMLDivElement | null>(null);
   // A press on the map; `frame` (the lens centre then) when it started on the lens frame: past 4 px it moves the lens.
   const drag = useRef<{ x: number; y: number; view: MapView; moved: boolean; frame?: Position } | null>(null);
   // Pointers down on the map: two of them pinch (zoom around their midpoint, pan by its movement).
   const pointers = useRef(new Map<number, Position>());
   const pinch = useRef<{ d: number; mid: Position; view: MapView } | null>(null);
   const pinchFrame = useRef<number | null>(null);
   const pendingPinch = useRef<{ gesture: NonNullable<typeof pinch.current>; a: Position; b: Position } | null>(null);
   const pinchUpdate = useRef({ onView, size: MAP_SIZE });
   // MapView stores the objects we emit. A React commit can acknowledge an earlier frame
   // after a newer one was already sent, so track each unacknowledged view by identity.
   const pinchViews = useRef<WeakSet<MapView> | null>(null);
   const lastTap = useRef<{ at: number; x: number; y: number } | null>(null);
   const suppressClick = useRef(false);
   const phone = useMediaQuery(MAP_PHONE), narrow = useTimelineNarrow();
   const measured = useStageSize(surface, phone);
   const size = measured ?? MAP_SIZE;
   useLayoutEffect(() => { pinchUpdate.current = { onView, size }; }, [ onView, size ]);
   function cancelPinch() {
      if (pinchFrame.current !== null) cancelAnimationFrame(pinchFrame.current);
      pinchFrame.current = null; pendingPinch.current = null;
      pinch.current = null;
      pinchViews.current = null;
   }
   useLayoutEffect(() => {
      if (pinchViews.current?.delete(view)) return;
      cancelPinch();
   }, [ view ]);
   useLayoutEffect(() => cancelPinch, []);
   // A stage drawn smaller than 900px (a tablet, a narrow desktop column): labels grow in viewBox units to stay 11px on
   // screen (1.3), at every width (final audit I-5: 7.6px at 1024).
   const shown = useStageSize(surface, true, true);
   const labelScale = shown ? Math.max(1, size.w / shown.w) : 1;
   const onSize = useRef(props.onSize);
   useLayoutEffect(() => { onSize.current = props.onSize; }, [ props.onSize ]);
   useLayoutEffect(() => { onSize.current?.(measured); }, [ measured ]);
   const projection = useMemo(() => mapProjection(view, size.w, size.h), [ view, size ]);
   const content = props.content ?? mapContent({ ...props, size });
   const { main, detail, inset, scene } = content;
   const detailed = view.zoom >= COAST_DETAIL_ZOOM;
   const fineLand = useDetailedCoastline(!!land.land);
   const journeys = base === 'new' ? [] : props.allJourneys && props.selected
      ? store.journeys().filter(j => j.people[0] === props.selected!.id) : props.journey ? [ props.journey ] : [];
   const world = pxPerDegree(view) < 6, max = lens === 'max';
   const { magnification, width, height, view: lensView, fits: lensFits, shown: showLens } = inset;
   const lensSvg = useRef<SVGSVGElement>(null);
   const lensShown = useStageSize(lensSvg, !!detail, true);
   const lensLabelScale = lensShown ? Math.max(1, width / lensShown.w) : labelScale;
   const lensProjection = useMemo(() => mapProjection(lensView, width, height), [ max, lensView.lon, lensView.lat ]);
   // The lens centre as drawn (clamped to the world); dragging its frame or inside it moves it (MAP-1).
   const lensCentre: Position = [ lensView.lon, lensView.lat ];
   const lensDrag = useRef<{ id: number; x: number; y: number; centre: Position; moved: boolean } | null>(null);
   const lensDragged = useRef(false);
   // The lens's box on the stage in SVG units, measured (its CSS place differs on phones), for the connector line.
   const lensBoxRef = useRef<HTMLDivElement>(null);
   const [ lensBox, setLensBox ] = useState<{ left: number; top: number; right: number; bottom: number } | null>(null);
   useLayoutEffect(() => {
      const element = lensBoxRef.current, stage = surface.current;
      if (!element || !stage) { setLensBox(null); return; }
      function measure() {
         const a = element!.getBoundingClientRect(), b = stage!.getBoundingClientRect();
         if (!b.width || !a.width) return;
         const k = size.w / b.width;
         const next = { left: (a.left - b.left) * k, top: (a.top - b.top) * k, right: (a.right - b.left) * k, bottom: (a.bottom - b.top) * k };
         setLensBox(previous => previous && [ 'left', 'top', 'right', 'bottom' ].every(key =>
            Math.abs(previous[key as keyof typeof next] - next[key as keyof typeof next]) < 0.5) ? previous : next);
      }
      measure();
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(measure);
      observer.observe(element); observer.observe(stage);
      return () => observer.disconnect();
   }, [ size.w, size.h, max, !!detail ]);
   // Lens moves while dragging go out once per frame (review m-3); `flushLens` sends the last one at once.
   const pendingLens = useRef<Position | null>(null), lensFrame = useRef<number | null>(null);
   function flushLens() {
      if (lensFrame.current !== null) { cancelAnimationFrame(lensFrame.current); lensFrame.current = null; }
      const next = pendingLens.current;
      pendingLens.current = null;
      if (next) props.onLensCentre?.(next);
   }
   function queueLens(next: Position) {
      pendingLens.current = next;
      lensFrame.current ??= requestAnimationFrame(() => { lensFrame.current = null; flushLens(); });
   }
   useEffect(() => () => { if (lensFrame.current !== null) cancelAnimationFrame(lensFrame.current); }, []);
   function moveLens(next: Position) { queueLens(clampLensCentre(next, lens)); }
   /** Moved by its frame: part of the frame stays on the map (review I-1). */
   const tools = useRef<HTMLDivElement>(null);
   /** The tool groups' boxes in stage units, read once per layout (code re-review m-1), not on every pointer move. */
   const toolBoxes = useRef<Box[] | null>(null);
   useLayoutEffect(() => { toolBoxes.current = null; }, [ size, phone, props.enlarged, lens, divisions, locale ]);
   useEffect(() => {
      const reset = () => { toolBoxes.current = null; };
      window.addEventListener('resize', reset);
      return () => window.removeEventListener('resize', reset);
   }, []);
   function readToolBoxes(): Box[] {
      if (toolBoxes.current) return toolBoxes.current;
      const stage = surface.current?.getBoundingClientRect(), groups = tools.current?.querySelectorAll('.tl-seg, .map-crumb');
      if (!stage?.width || !groups?.length) return [];
      const k = size.w / stage.width;
      return toolBoxes.current = [ ...groups ].map(group => {
         const r = group.getBoundingClientRect();
         return { left: (r.left - stage.left) * k, right: (r.right - stage.left) * k, top: (r.top - stage.top) * k, bottom: (r.bottom - stage.top) * k };
      }).filter(box => box.right > box.left);
   }
   function moveFrame(next: Position, from = view): Position {
      const kept = keepFrameOnStage(next, lens, from, size);
      // Clear of the tool groups drawn over the map (review m-4), any way out that stays on the stage (m-1).
      const boxes = readToolBoxes(), centre = projection(kept);
      if (!boxes.length || !centre) return kept;
      const scale = lensScale(lens);
      const halfX = width / scale.x / 2 * pxPerDegree(from), halfY = height / scale.y / 2 * KYW * from.zoom;
      const [ dx, dy ] = clearOfBoxes({ left: centre[0] - halfX, right: centre[0] + halfX, top: centre[1] - halfY, bottom: centre[1] + halfY },
         boxes, 4, { left: 0, top: 0, right: size.w, bottom: size.h });
      return dx || dy ? keepFrameOnStage([ kept[0] + dx / pxPerDegree(from), kept[1] - dy / (KYW * from.zoom) ], lens, from, size) : kept;
   }
   const lensPlace = lensRegion(lensCentre, store.core().regions);
   const lensTitle = lensPlace === 'home' ? t('timeline.map.lens.title') : lensPlace ? txt(lensPlace.name, locale) : t('timeline.map.lens.name');
   const [ w, s, e, n ] = viewBounds(lensView, width, height);
   const [ left, top ] = projection([ w, n ])!, [ right, bottom ] = projection([ e, s ])!;
   const start = startView(measured);
   const home = sameView(view, start);
   const center: Position = [ size.w / 2, size.h / 2 ];
   useEffect(() => {
      const element = container.current!;
      function wheel(event: WheelEvent) {
         event.preventDefault();
         if (event.deltaY) onView(zoomAt(view, event.deltaY < 0 ? 1.25 : 0.8, pointInMap(element, event.clientX, event.clientY, size), size));
      }
      element.addEventListener('wheel', wheel, { passive: false });
      return () => element.removeEventListener('wheel', wheel);
   }, [ view, onView, size ]);
   const geography = { borders: borders.borders, props };
   const atlasError = land.error ? land : borders;
   // One box set for the main map: the lens lies over part of it, so it claims its box first (less the air that a
   // label's box has above its letters); then place labels, then people labels around them.
   const peopleLabels = createLabelBoxes();
   if (detail && lensBox) peopleLabels.fits(lensBox.left, lensBox.top, lensBox.right - lensBox.left, lensBox.bottom - lensBox.top - 2 * labelScale);
   // The picked place is there whatever the year and the zoom (a link to a place asks where it is), last of the places:
   // its name yields to the others.
   const spot = props.pick?.kind === 'place' ? store.core().places.find(place => place.id === props.pick!.id) : undefined;
   function withPicked(features: typeof main, [ w, s, e, n ]: Bounds): typeof main {
      if (!spot || spot.lon === null || spot.lat === null || !inside(spot.lon, spot.lat, [ w, s, e, n ]) || !showsPlace(spot, props)
         || features.places.some(({ place }) => place.id === spot.id)) return features;
      return { ...features, places: [ ...features.places, { place: spot, state: placeState(spot, year) } ] };
   }
   const drawn = withPicked(main, viewBounds(view, size.w, size.h));
   const placeLabels = layoutPlaceLabels(drawn.places, projection, props, locale, peopleLabels, labelScale, world);
   function endPointer(id: number) {
      pointers.current.delete(id);
      if (pinch.current && pointers.current.size < 2) {
         // The pinch is over. A finger still down does not take over as a drag: the map would jump to it.
         pinch.current = null; drag.current = null; suppressClick.current = true;
         return true;
      }
      return false;
   }
   const zoomButtons = [
      <button key="in" aria-label={t('timeline.map.zoomIn')} onClick={() => onView(zoomAt(view, 1.25, center, size))}>+</button>,
      <button key="out" aria-label={t('timeline.map.zoomOut')} onClick={() => onView(zoomAt(view, 0.8, center, size))}>−</button>,
   ];
   const iconSize = phone ? 18 : 14;
   // A short measured stage (a phone held sideways) shrinks the lens so it stays inside the map.
   const lensFit = measured ? Math.min(1, (measured.h - 16) / height) : 1;
   const frameShown = showLens && right >= 0 && left <= size.w && bottom >= 0 && top <= size.h;
   // The frame's handle: the part of the frame on the stage, at least a 44px target (CSS), in stage percentages.
   const frameBox = { left: Math.max(0, left), right: Math.min(size.w, right), top: Math.max(0, top), bottom: Math.min(size.h, bottom) };
   const arrows: Record<string, Position> = { ArrowLeft: [ -LENS_STEP, 0 ], ArrowRight: [ LENS_STEP, 0 ], ArrowUp: [ 0, LENS_STEP ], ArrowDown: [ 0, -LENS_STEP ] };
   return <section className="map-well">
      <div className="map-well-head"><span className="caption">{home ? t('timeline.map.view.start') : view.zoom === zoomMin(size)
         ? t('timeline.map.view.world') : t('timeline.map.view.zoom', { percent: Math.round(view.zoom / start.zoom * 100) })}
         {props.enlarged && ' · ' + t('timeline.map.view.enlarged') + ' · ' + formatYear(year, locale)}</span>
         {/* On a phone the stage already takes the screen: "Enlarge" would only hide the panels below. */}
         {props.onEnlarge && !phone && <button onClick={props.onEnlarge}>{t(props.enlarged ? 'timeline.map.reduce' : 'timeline.map.enlarge')}</button>}</div>
      {/* A short phone stage (a small or sideways phone): the zoom tools make a row, clear of the lens (review r1 I-2). */}
      <div className={measured && measured.h < SHORT_STAGE ? 'map-stage map-stage--short' : 'map-stage'} ref={container} style={labelScale > 1 ? { '--map-label-scale': labelScale } as React.CSSProperties : undefined}><div className="map-interaction" tabIndex={0} role="group" aria-label={t('timeline.map.canvasLabel')}
         ref={element => { surface.current = element; if (props.focusRef) props.focusRef.current = element; }}
         onKeyDown={event => {
            const delta: Record<string, Position> = { ArrowLeft: [ -40, 0 ], ArrowRight: [ 40, 0 ], ArrowUp: [ 0, 40 ], ArrowDown: [ 0, -40 ] };
            if (delta[event.key]) {
               const [ dx, dy ] = delta[event.key];
               onView(clampView({ ...view, lon: view.lon + dx / pxPerDegree(view), lat: view.lat + dy / (KYW * view.zoom) }, size));
            } else if ([ '+', '=', '-', '−' ].includes(event.key)) onView(zoomAt(view, ['-', '−'].includes(event.key) ? 0.8 : 1.25, center, size));
            else return;
            event.preventDefault();
         }}
         onPointerDown={event => {
            if (event.button !== 0) return;
            if (event.isPrimary) { pointers.current.clear(); pinch.current = null; }
            pointers.current.set(event.pointerId, [ event.clientX, event.clientY ]);
            if (pointers.current.size === 2) {
               const [ a, b ] = [ ...pointers.current.values() ];
               pinch.current = { d: distance(a, b), mid: midpoint(a, b), view };
               drag.current = null; lastTap.current = null; suppressClick.current = true;
               return;
            }
            if (pointers.current.size > 2) return;
            // On the lens frame (grown to a 44 px target): a click still picks what is under it, a drag moves the lens.
            const [ px, py ] = pointInMap(event.currentTarget, event.clientX, event.clientY, size);
            const rect = event.currentTarget.getBoundingClientRect(), grow = 22 * size.w / (rect.width || size.w);
            const midX = (frameBox.left + frameBox.right) / 2, midY = (frameBox.top + frameBox.bottom) / 2;
            const onFrame = frameShown && !!props.onLensCentre
               && Math.abs(px - midX) <= Math.max((frameBox.right - frameBox.left) / 2, grow)
               && Math.abs(py - midY) <= Math.max((frameBox.bottom - frameBox.top) / 2, grow);
            drag.current = { x: event.clientX, y: event.clientY, view, moved: false, frame: onFrame ? lensCentre : undefined };
            suppressClick.current = false;
         }}
         onPointerMove={event => {
            const gesture = pinch.current;
            if (gesture && pointers.current.has(event.pointerId)) {
               pointers.current.set(event.pointerId, [ event.clientX, event.clientY ]);
               const [ a, b ] = pointers.current.values();
               pendingPinch.current = { gesture, a, b };
               if (pinchFrame.current === null) pinchFrame.current = requestAnimationFrame(() => {
                  pinchFrame.current = null;
                  const pending = pendingPinch.current, element = surface.current;
                  pendingPinch.current = null;
                  if (!pending || !element) return;
                  const { gesture, a, b } = pending;
                  const { onView, size } = pinchUpdate.current;
                  const mid = midpoint(a, b), d = distance(a, b);
                  const rect = element.getBoundingClientRect();
                  const sx = size.w / (rect.width || size.w), sy = size.h / (rect.height || size.h);
                  const zoomed = zoomAt(gesture.view, gesture.d > 0 && d > 0 ? d / gesture.d : 1,
                     [ (gesture.mid[0] - rect.left) * sx, (gesture.mid[1] - rect.top) * sy ], size);
                  // The place first under the fingers follows their midpoint, even if they lifted before this frame.
                  const next = clampView({ zoom: zoomed.zoom, lon: zoomed.lon - (mid[0] - gesture.mid[0]) * sx / pxPerDegree(zoomed),
                     lat: zoomed.lat + (mid[1] - gesture.mid[1]) * sy / (KYW * zoomed.zoom) }, size);
                  (pinchViews.current ??= new WeakSet()).add(next);
                  onView(next);
               });
               return;
            }
            const start = drag.current;
            if (!start || !event.buttons) return;
            const dx = event.clientX - start.x, dy = event.clientY - start.y;
            if (!start.moved && Math.hypot(dx, dy) < (start.frame ? 4 : 3)) return;
            start.moved = true;
            event.currentTarget.setPointerCapture?.(event.pointerId);
            const rect = event.currentTarget.getBoundingClientRect();
            if (start.frame) {
               const ux = dx * size.w / (rect.width || size.w), uy = dy * size.h / (rect.height || size.h);
               queueLens(moveFrame([ start.frame[0] + ux / pxPerDegree(start.view), start.frame[1] - uy / (KYW * start.view.zoom) ], start.view));
               return;
            }
            onView(clampView({ ...start.view, lon: start.view.lon - dx * size.w / (rect.width || size.w) / pxPerDegree(start.view),
               lat: start.view.lat + dy * size.h / (rect.height || size.h) / (KYW * start.view.zoom) }, size));
         }}
         onPointerUp={event => {
            if (endPointer(event.pointerId)) return;
            const current = drag.current;
            if (!current) return;
            if (current.frame) flushLens();
            suppressClick.current = current.moved; drag.current = null;
            if (current.moved || event.pointerType !== 'touch') return;
            // A second tap close in time and place zooms in there. Its click must not pick what it lands on.
            const now = Date.now(), last = lastTap.current;
            if (last && now - last.at <= DOUBLE_TAP_MS && Math.hypot(event.clientX - last.x, event.clientY - last.y) <= DOUBLE_TAP_PX) {
               lastTap.current = null; suppressClick.current = true;
               onView(zoomAt(view, DOUBLE_TAP_ZOOM, pointInMap(event.currentTarget, event.clientX, event.clientY, size), size));
            } else lastTap.current = { at: now, x: event.clientX, y: event.clientY };
         }}
         onPointerCancel={event => { endPointer(event.pointerId); if (drag.current?.frame) flushLens(); drag.current = null; lastTap.current = null; }}
         onLostPointerCapture={() => { if (drag.current?.frame) flushLens(); }}
         onClickCapture={event => { if (suppressClick.current) { event.stopPropagation(); suppressClick.current = false; } }}
         onClick={() => props.onPick(null)}>
         <svg viewBox={`0 0 ${size.w} ${size.h}`} role="img" aria-label={t('timeline.map.takeaway', { year: formatYear(year, locale),
            territories: content.territoryCount, places: content.places.length, people: scene.length })}>
            <Coastline path={(detailed && fineLand) || land.land} view={view} size={size} />
            <Geography {...geography} projection={projection} features={drawn} labels={placeLabels} />
            <Routes props={props} projection={projection} journeys={journeys} size={size} phone={!!measured} labelScale={labelScale} />
            {scene.map(({ person, lon, lat }) => {
               const [ x, y ] = projection([ lon, lat ])!, selected = props.selected?.id === person.id;
               const name = txt(person.name, locale), labelWidth = textWidth(name, 11 * labelScale);
               const offset = [ 13, 27, -13, -27 ].map(dy => dy * labelScale)
                  .find(dy => peopleLabels.fits(x + 6 * labelScale, y + dy - 10 * labelScale, labelWidth, 12 * labelScale, 1));
               return <g key={person.id} data-person={person.id} className={cx(selected && 'map-moving-person')}
                  style={{ transform: `translate(${x}px, ${y}px)` }} onClick={ev => { ev.stopPropagation(); props.onSelect(person.id); }}>
                  {selected && <circle r={10} stroke="var(--select)" strokeWidth={2.4} fill="var(--select-soft)" />}
                  <circle r={3.4} fill={paletteVar(person.color)} />
                  {offset !== undefined && <text x={6 * labelScale} y={offset} className="map-label" fill="var(--ink)">{name}</text>}
               </g>;
            })}
            {world && continents.map(([ key, lon, lat ]) => {
               if (!inside(lon, lat, viewBounds(view, size.w, size.h))) return null;
               const [ x, y ] = projection([ lon, lat ])!;
               return <text key={key} x={x} y={y} textAnchor="middle" className="map-label" fill="var(--ink-2)">{t(`timeline.map.world.${key}`)}</text>;
            })}
            {frameShown && lensBox && (() => {
               const d = lensConnector({ left, top, right, bottom }, lensBox);
               return d && <path d={d} className="map-lens-connector" fill="none" stroke="var(--ink-3)" strokeDasharray="2 3" pointerEvents="none" />;
            })()}
            {world && (() => {
               // Where the Bible lands are, at world zoom (prototype): a dashed box with its name.
               const [ w, s, e, n ] = BIBLE_LANDS_BOX;
               const [ x1, y1 ] = projection([ w, n ])!, [ x2, y2 ] = projection([ e, s ])!;
               return <g className="map-bible-lands" pointerEvents="none">
                  <rect x={x1} y={y1} width={x2 - x1} height={y2 - y1} fill="none" stroke="var(--ink-2)" strokeDasharray="3 3" opacity={0.9} />
                  <text x={x1 + 2} y={y2 + 13 * labelScale} className="map-label" fill="var(--ink-2)">{t('timeline.map.lens.title')}</text>
               </g>;
            })()}
            {frameShown && <rect x={left} y={top} width={right - left} height={bottom - top} className="map-lens-frame-mark"
               fill="color-mix(in oklab, var(--ink) 7%, transparent)" stroke="var(--ink-2)" strokeWidth={1.2} pointerEvents="none" />}
         </svg>
      </div>
      {/* The frame's keyboard handle (arrow keys): pointers pass through to the map, which drags the frame (review C-1). */}
      {frameShown && props.onLensCentre && <div className="map-lens-frame" tabIndex={0} role="group" aria-label={t('timeline.map.lens.frame')}
         aria-description={lensTitle}
         style={{ left: (frameBox.left + frameBox.right) / 2 / size.w * 100 + '%', top: (frameBox.top + frameBox.bottom) / 2 / size.h * 100 + '%',
            width: (frameBox.right - frameBox.left) / size.w * 100 + '%', height: (frameBox.bottom - frameBox.top) / size.h * 100 + '%' }}
         onKeyDown={event => {
            const step = arrows[event.key];
            if (!step) return;
            event.preventDefault();
            props.onLensCentre!(moveFrame([ lensCentre[0] + step[0], lensCentre[1] + step[1] ]));
         }} />}
      <div className="map-tools" ref={tools}>
         {/* Phones: a vertical stack at the bottom right (thumb side), "+" on top. */}
         <div role="group" aria-label={t('timeline.map.zoom')} className="tl-seg map-zoom-tools">
            {phone ? zoomButtons : [ ...zoomButtons ].reverse()}
            <button aria-label={t('timeline.map.view.start')} onClick={() => { props.onBack?.(); onView(startView(measured)); }}><House size={iconSize} /></button>
            <button aria-label={t('timeline.map.view.world')} onClick={() => { props.onBack?.(); onView(worldView(measured)); }}><Globe size={iconSize} /></button>
         </div>
         <div role="group" aria-label={t('timeline.map.base')} className="tl-seg map-base-tools">{([ 'old', 'new' ] as const).map(b =>
            <button key={b} aria-pressed={base === b} onClick={() => props.onBase(b)}>{t(`timeline.map.base.${b}`)}</button>)}</div>
         {divisions && <div className="map-crumb"><button onClick={props.onBack}>‹ {t('timeline.map.crumb.back')}</button> · {txt(divisions.name, locale)} › {t('timeline.map.crumb.count', { count: divisions.divisions.length })}</div>}
      </div>
      {detail ? <div ref={lensBoxRef} className="map-lens" style={{ width: width * lensFit / size.w * 100 + '%' }}>
         <svg ref={lensSvg} viewBox={`0 0 ${width} ${height}`} aria-hidden="true"
            style={{ '--map-label-scale': lensLabelScale } as React.CSSProperties}
            onPointerDown={event => {
               if (event.button !== 0 || !props.onLensCentre) return;
               // A second finger cancels: the lens only pans with one. A primary pointer always starts afresh (a lost
               // pointerup must not turn the next drag into a "second finger", review m-2).
               lensDrag.current = !event.isPrimary && lensDrag.current && lensDrag.current.id !== event.pointerId ? null
                  : { id: event.pointerId, x: event.clientX, y: event.clientY, centre: lensCentre, moved: false };
               lensDragged.current = false;
            }}
            onPointerMove={event => {
               const start = lensDrag.current;
               if (start?.id !== event.pointerId) return;
               const dx = event.clientX - start.x, dy = event.clientY - start.y;
               if (!start.moved && Math.hypot(dx, dy) < 3) return;
               if (!start.moved) { start.moved = true; event.currentTarget.setPointerCapture?.(event.pointerId); }
               const rect = event.currentTarget.getBoundingClientRect(), k = lensScale(lens);
               moveLens([ start.centre[0] - dx * width / (rect.width || width) / k.x, start.centre[1] + dy * height / (rect.height || height) / k.y ]);
            }}
            onPointerUp={event => {
               const start = lensDrag.current;
               if (start?.id !== event.pointerId) return;
               lensDragged.current = start.moved; lensDrag.current = null;
               flushLens();
            }}
            onPointerCancel={() => { lensDrag.current = null; flushLens(); }}
            onLostPointerCapture={() => { lensDrag.current = null; flushLens(); }}
            onClickCapture={event => { if (lensDragged.current) { event.stopPropagation(); lensDragged.current = false; } }}
            onClick={() => props.onPick(null)}>
            <Coastline path={fineLand ?? land.land} view={lensView} size={{ w: width, h: height }} />
            <Geography {...geography} inset projection={lensProjection} features={withPicked(detail, viewBounds(lensView, width, height))} labelScale={lensLabelScale} />
         </svg>
         <div className="map-lens-head">
            {/* Only the place is announced when the lens moves; zooming changes the magnification, which stays quiet (n-1). */}
            <div className="map-lens-title">
               <span aria-live="polite">{lensTitle}</span>{' '}<span className="map-lens-zoom">×{(magnification / pxPerDegree(view)).toFixed(1)}</span>
            </div>
            <div className="map-lens-actions">
               <button aria-label={t(max ? 'timeline.map.lens.restore' : 'timeline.map.lens.max')} onClick={() => props.onLens(max ? 'on' : 'max')}>
                  {max ? <Minimize2 size={12} /> : <Maximize2 size={12} />}</button>
               <button aria-label={t('timeline.map.lens.close')} onClick={() => props.onLens('off')}><X size={12} /></button>
            </div>
         </div>
         {/* Back to the Bible lands, in the lens's corner so the head keeps room for its title (review I-3). */}
         {props.onLensCentre && !lensAtHome(lensCentre) && <button className="map-lens-reset" aria-label={t('timeline.map.lens.reset')}
            onClick={() => props.onLensCentre!(LENS_CENTRE)}><RotateCcw size={12} /></button>}</div> : <button className="map-lens-show" onClick={() => {
            if (!lensFits) onView(start);
            props.onLens('on');
         }}>{t('timeline.map.lens.show')}</button>}
      {!!journeys.length && <div className="map-route-legend">{([ 'land', 'sea', 'supposed' ] as const).map(key =>
         <span key={key}><i className={'map-key-' + key} />{t(`timeline.map.legend.${key}`)}</span>)}</div>}
      </div>
      {/* When narrow this caption moves into the page's one "Legend" disclosure (MapView). */}
      {!narrow && (base === 'new' || layers.has('mbord') || layers.has('mcity')) && <p className="caption">{t(`timeline.map.modCaption.${base}`)}</p>}
      {atlasError.error && <ErrorState title={t('timeline.map.atlasError')} error={atlasError.error} onRetry={atlasError.retry} />}
   </section>;
}
