import type { Confidence, Leg, Period, Person, Place, Region, Territory, TimelineCore, TimelineEvent, When } from '../../../timeline/contract';
import { whenBounds } from '../../../timeline/format/dates';
import type { TimelineStore } from '../../../timeline/data/store';
import { KXW, MAP_W, MAP_H, pxPerDegree, viewBounds, type Bounds, type MapSize, type MapView } from './projection';

export const importanceRank = { major: 0, normal: 1, minor: 2 } as const;
export function isUncertain(confidence: Confidence): boolean {
   return confidence === 'low' || confidence === 'unverified';
}
export function countPeriodMoves(periods: Period[], regions: Region[]): number {
   const parents = new Map(regions.map(region => [region.id, region.parent]));
   function containsRegion(outer: string[], inner: string[]) {
      return inner.some(id => {
         for (let region: string | null | undefined = id; region; region = parents.get(region)) {
            if (outer.includes(region)) return true;
         }
         return false;
      });
   }
   const stops = periods.map(period => ({ regions: period.regions, ...whenBounds(period.when) }))
      .sort((a, b) => (a.lo ?? -Infinity) - (b.lo ?? -Infinity));
   return stops.filter((stop, i) => {
      const previous = stops[i - 1];
      return previous && previous.hi !== null && stop.lo !== null && previous.hi < stop.lo
         && previous.regions.length && stop.regions.length
         && !containsRegion(previous.regions, stop.regions) && !containsRegion(stop.regions, previous.regions);
   }).length;
}
export function covers(when: When | null, year: number, margin = 0): boolean {
   const { lo, hi } = whenBounds(when);
   return (lo === null || year >= lo - margin) && (hi === null || year <= hi + margin);
}
export function territoriesAt(territories: readonly Territory[], year: number, [ w, s, e, n ]: Bounds) {
   return territories.filter(({ when, bbox }) => covers(when, year) && bbox[0] <= e && bbox[1] <= n && bbox[2] >= w && bbox[3] >= s)
      .map(territory => ({ territory, dashed: isUncertain(territory.confidence) }));
}
export type PlaceState = 'notYet' | 'exists' | 'gone';
export function placeState(place: Place, year: number): PlaceState {
   const { lo, hi } = whenBounds(place.when);
   if (lo !== null && year < lo) return 'notYet';
   return hi !== null && year > hi ? 'gone' : 'exists';
}
export function inside(lon: number, lat: number, [ w, s, e, n ]: Bounds): boolean {
   return lon >= w && lon <= e && lat >= s && lat <= n;
}
export function placesAt(places: readonly Place[], year: number, view: MapView, options: { gone: boolean }, bounds = viewBounds(view)) {
   const thresholds = { major: 0, normal: 12, minor: 40 };
   return places.flatMap(place => {
      if (place.lon === null || place.lat === null || !inside(place.lon, place.lat, bounds)
         || pxPerDegree(view) < thresholds[place.importance]) return [];
      const state = placeState(place, year);
      return state === 'exists' || (options.gone && state === 'gone') ? [ { place, state } ] : [];
   }).sort((a, b) => importanceRank[a.place.importance] - importanceRank[b.place.importance]);
}
export function whereIs(person: Person, year: number, core: TimelineCore) {
   const periods = person.periods.filter(period => covers(period.when, year));
   for (const kind of [ 'places', 'regions' ] as const) {
      for (const period of periods) {
         for (const id of period[kind]) {
            const location: Place | Region | undefined = core[kind].find(row => row.id === id);
            if (location && location.lon !== null && location.lat !== null) {
               return { lon: location.lon, lat: location.lat, period, location,
                  region: 'region' in location ? location.region : location.id };
            }
         }
      }
   }
   return null;
}
export function sceneAt(people: readonly Person[], year: number, core: TimelineCore, view: MapView, visible: ReadonlySet<string>,
   bounds = viewBounds(view)) {
   if (pxPerDegree(view) < 6) return [];
   return people.flatMap(person => {
      const at = visible.has(person.id) && whereIs(person, year, core);
      return at && inside(at.lon, at.lat, bounds) ? [ { person, ...at } ] : [];
   });
}
export function legStyle(leg: Leg): { dash: string; opacity: number } {
   return { dash: { land: 'none', sea: '6 4', river: '2 3', unknown: '1 3' }[leg.by], opacity: leg.supposed ? 0.6 : 1 };
}
export function eventsNear(events: readonly TimelineEvent[], year: number, limit = 5): TimelineEvent[] {
   return events.filter(e => e.kind === 'event' && covers(e.when, year, 6))
      .sort((a, b) => Number(covers(b.when, year)) - Number(covers(a.when, year)) || importanceRank[a.importance] - importanceRank[b.importance])
      .slice(0, limit);
}

export type MapLayer = 'terr' | 'places' | 'gone' | 'people' | 'mbord' | 'mcity';
export type MapPick = { kind: 'place' | 'region' | 'territory'; id: string };
export type Lens = 'on' | 'max' | 'off';

export function lensGeometry(view: MapView, lens: Lens) {
   const max = lens === 'max', magnification = max ? 94 : 67.5;
   const fits = pxPerDegree(view) >= 6 && pxPerDegree(view) < 0.75 * magnification;
   return { magnification, fits, shown: lens !== 'off' && fits, width: max ? 300 : 176, height: max ? 400 : 236,
      view: { lon: 35.3, lat: 32.1, zoom: magnification / KXW } };
}

interface FeatureOptions {
   base: 'old' | 'new'; divisions?: Territory | null; store: TimelineStore; year: number; layers: ReadonlySet<MapLayer>;
}
function mapFeatures(props: FeatureOptions, view: MapView, width = MAP_W, height = MAP_H) {
   const { base, divisions, store, year, layers } = props;
   const bounds = viewBounds(view, width, height);
   const modern = base === 'new';
   const territories = modern || !layers.has('terr') ? [] : territoriesAt(store.territories(), year, bounds)
      .filter(({ territory }) => !divisions || divisions.divisions.includes(territory.id));
   const candidates = placesAt(store.core().places, year, view, { gone: layers.has('gone') }, bounds);
   const places = candidates.filter(({ place }) => modern ? !!place.today?.name : layers.has('places')
      || (layers.has('mcity') && !!place.today?.name));
   return { territories, places };
}

/** `size` is the stage in SVG units (the measured stage on phones); the default is the 900x560 desktop stage. */
export function mapContent(props: FeatureOptions & { view: MapView; lens: Lens; visiblePeople: ReadonlySet<string>; size?: MapSize }) {
   const { view, store, year, visiblePeople, size = { w: MAP_W, h: MAP_H } } = props;
   const inset = lensGeometry(view, props.lens);
   const main = mapFeatures(props, view, size.w, size.h);
   const detail = inset.shown ? mapFeatures(props, inset.view, inset.width, inset.height) : null;
   // Count a place or territory once even when both the map and its inset show it.
   const places = new Map([...main.places, ...(detail?.places ?? [])].map(mark => [ mark.place.id, mark ]));
   const territoryIds = new Set([...main.territories, ...(detail?.territories ?? [])].map(mark => mark.territory.id));
   const scene = props.base === 'old' && props.layers.has('people') ? sceneAt(store.people(), year, store.core(), view, visiblePeople, viewBounds(view, size.w, size.h)) : [];
   return { main, detail, inset, scene, places: Array.from(places.values()), territoryCount: territoryIds.size };
}
