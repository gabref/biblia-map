import type { Confidence, Leg, Period, Person, Place, Position, Region, Territory, TimelineCore, TimelineEvent, When } from '../../../timeline/contract';
import { labelBox, type Tick } from '../../../timeline/scale/ticks';
import { knownBounds, lifeBounds, periodBounds } from '../../../timeline/format/bounds';
import { countYears, isSpan, singleYear, whenBounds, whenMid } from '../../../timeline/format/dates';
import { importanceRank } from '../../../timeline/person';
import type { TimelineStore } from '../../../timeline/data/store';
import { byWeight } from '../../../timeline/weight';
import { KXW, KYW, LAT_MAX, LAT_MIN, MAP_W, MAP_H, pxPerDegree, viewBounds, type Bounds, type MapSize, type MapView } from './projection';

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
/**
 * Whether a territory, power, era or journey is there in the year: a span keeps its open side (a power whose start is
 * not recorded was there before, as on the Regions view's group bars). A "before"/"after" instant counts as its one
 * known year, never as "for ever" (Astra finding 1).
 */
export function covers(when: When | null, year: number, margin = 0): boolean {
   const { lo, hi } = when && !isSpan(when) ? knownBounds(when) ?? whenBounds(when) : whenBounds(when);
   return (lo === null || year >= lo - margin) && (hi === null || year <= hi + margin);
}
/**
 * Whether an event happens in the year (within `margin`): only its known years count, so "after 1467 B.C.E." is 1467
 * and a stay with no recorded end is its first year (the rule of `periodBounds`, Astra finding 1). No known year: never.
 */
export function happens(when: When | null, year: number, margin = 0): boolean {
   const bounds = knownBounds(when);
   return !!bounds && year >= bounds.lo - margin && year <= bounds.hi + margin;
}
export function territoriesAt(territories: readonly Territory[], year: number, [ w, s, e, n ]: Bounds) {
   return territories.filter(({ when, bbox }) => covers(when, year) && bbox[0] <= e && bbox[1] <= n && bbox[2] >= w && bbox[3] >= s)
      .map(territory => ({ territory, dashed: isUncertain(territory.confidence) }));
}
export type PlaceState = 'notYet' | 'exists' | 'gone';
/** How long before and after the data tells of a place of world history the map draws it. */
const KNOWN_AROUND = 50;
/** Null: a place of world history, in years the data tells nothing of it. */
export function placeState(place: Place, year: number): PlaceState | null {
   if (place.known) {
      const [ first, last ] = place.known;
      return (first === null || year >= first - KNOWN_AROUND) && (last === null || year <= last + KNOWN_AROUND) ? 'exists' : null;
   }
   const { lo, hi } = whenBounds(place.when);
   if (lo !== null && year < lo) return 'notYet';
   return hi !== null && year > hi ? 'gone' : 'exists';
}
export function inside(lon: number, lat: number, [ w, s, e, n ]: Bounds): boolean {
   return lon >= w && lon <= e && lat >= s && lat <= n;
}
/** A place on the map and what it is in the year. */
export interface PlaceMark { place: Place; state: PlaceState | null }
export function placesAt(places: readonly Place[], year: number, view: MapView, options: { gone: boolean }, bounds = viewBounds(view)): PlaceMark[] {
   const thresholds = { major: 0, normal: 12, minor: 40 };
   return places.flatMap(place => {
      if (place.lon === null || place.lat === null || !inside(place.lon, place.lat, bounds)
         || pxPerDegree(view) < thresholds[place.importance]) return [];
      const state = placeState(place, year);
      return state === 'exists' || (options.gone && state === 'gone') ? [ { place, state } ] : [];
   }).sort((a, b) => importanceRank[a.place.importance] - importanceRank[b.place.importance]);
}
/**
 * Where a person is in the year: a period they are in by the Regions view's rule (`periodBounds`: an open end closes
 * at their death or their next period, else only the known year counts), and never before their birth or after their
 * death (Astra finding 1). The period's place, else its region.
 */
export function whereIs(person: Person, year: number, core: TimelineCore) {
   const life = lifeBounds(person);
   if (year < life.lo || year > life.hi) return null;
   const periods = person.periods.filter((_, index) => {
      const bounds = periodBounds(person, index);
      return !!bounds && year >= bounds.lo && year <= bounds.hi;
   });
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
   return events.filter(e => e.kind === 'event' && happens(e.when, year, 6))
      .sort((a, b) => Number(happens(b.when, year)) - Number(happens(a.when, year)) || byWeight(a, b))
      .slice(0, limit);
}

export type MapLayer = 'terr' | 'places' | 'gone' | 'people' | 'mbord' | 'mcity';
export type MapPick = { kind: 'place' | 'region' | 'territory'; id: string };
export type Lens = 'on' | 'max' | 'off';

/** Where the lens looks when the page opens, and where its reset button brings it back (the Bible lands). */
export const LENS_CENTRE: Position = [ 35.3, 32.1 ];
/** Arrow keys on the lens frame move the lens this many degrees (MAP-1). */
export const LENS_STEP = 0.5;
function lensSize(lens: Lens) {
   const max = lens === 'max', magnification = max ? 94 : 67.5;
   return { max, magnification, width: max ? 300 : 176, height: max ? 400 : 236 };
}
/** The lens's own scale: SVG units per degree of longitude and of latitude. */
export function lensScale(lens: Lens): { x: number; y: number } {
   const { magnification } = lensSize(lens);
   return { x: magnification, y: KYW * magnification / KXW };
}
/** The lens centre kept so the whole lens stays on the world (prototype `clampL`), to a thousandth of a degree. */
export function clampLensCentre([ lon, lat ]: Position, lens: Lens): Position {
   const { width, height } = lensSize(lens), scale = lensScale(lens);
   const halfLon = width / scale.x / 2, halfLat = height / scale.y / 2;
   const round = (n: number) => Math.round(n * 1000) / 1000;
   return [ round(Math.max(-180 + halfLon, Math.min(180 - halfLon, lon))), round(Math.max(LAT_MIN + halfLat, Math.min(LAT_MAX - halfLat, lat))) ];
}
/** The lens still looks where it opens: within a quarter of a degree of `LENS_CENTRE` (a jittery click is not a move). */
export function lensAtHome(centre: Position): boolean {
   return Math.abs(centre[0] - LENS_CENTRE[0]) <= 0.25 && Math.abs(centre[1] - LENS_CENTRE[1]) <= 0.25;
}
/** Stage units of the frame that always stay on the stage when it is dragged or moved with the arrow keys. */
export const FRAME_KEEP = 44;
/**
 * A lens centre moved by its frame: kept so at least `FRAME_KEEP` units of the frame (or all of a smaller frame) stay on
 * the main map, so the frame never slips off the stage in the middle of a drag or under the keyboard; then on the world.
 */
export function keepFrameOnStage([ lon, lat ]: Position, lens: Lens, view: MapView, size: MapSize): Position {
   const { width, height } = lensSize(lens), scale = lensScale(lens);
   const halfLon = width / scale.x / 2, halfLat = height / scale.y / 2;
   const [ w, s, e, n ] = viewBounds(view, size.w, size.h);
   const keepLon = Math.min(2 * halfLon, FRAME_KEEP / pxPerDegree(view)), keepLat = Math.min(2 * halfLat, FRAME_KEEP / (KYW * view.zoom));
   return clampLensCentre([ Math.max(w - halfLon + keepLon, Math.min(e + halfLon - keepLon, lon)),
      Math.max(s - halfLat + keepLat, Math.min(n + halfLat - keepLat, lat)) ], lens);
}

/** The lens: fixed magnification, its centre `centre` (moved by dragging its frame or inside it, MAP-1). */
export function lensGeometry(view: MapView, lens: Lens, centre: Position = LENS_CENTRE) {
   const { max, magnification, width, height } = lensSize(lens);
   const fits = pxPerDegree(view) >= 6 && pxPerDegree(view) < 0.75 * magnification;
   const [ lon, lat ] = clampLensCentre(centre, lens);
   return { magnification, fits, shown: lens !== 'off' && fits, width, height, max,
      view: { lon, lat, zoom: magnification / KXW } };
}
/**
 * Entries per year for the time bar's notable years (owner rule 2026-12-09, `countYears`): each event at its first year
 * (a period) or its year (the middle of a "between" date, as on the other views), each person at birth and death. Years
 * shared by many entries are labelled before round ones.
 */
export function entryYearCounts(events: ReadonlyArray<{ when: When | null }>, people: ReadonlyArray<Pick<Person, 'born' | 'died'>>): Map<number, number> {
   const at = (when: When | null) => when && isSpan(when) ? whenBounds(when).lo : whenMid(when);
   return countYears([ ...events.map(event => at(event.when)), ...people.flatMap(person => [ whenMid(person.born), whenMid(person.died) ]) ]);
}
/**
 * The time bar's selected years: the selected person's birth and death when each is a single year. The current year
 * is not one: the flag above the bar already shows it (PM ruling).
 */
export function barSelectedYears(person: Pick<Person, 'born' | 'died'> | null): number[] {
   if (!person) return [];
   return [ ...new Set([ singleYear(person.born), singleYear(person.died) ].filter((y): y is number => y !== null)) ].sort((a, b) => a - b);
}
/** The Bible lands box drawn at world zoom (prototype): west, south, east, north. */
export const BIBLE_LANDS_BOX: Bounds = [ 8, 22, 56, 46 ];
export interface Box { left: number; top: number; right: number; bottom: number }
/**
 * How far to move a frame so it clears the map's tool groups: the frame never hides under "− +" (review m-4). For each
 * group it overlaps, the shortest of the four ways out (right, left, down, up, code re-review m-1) that keeps the frame
 * inside `stage` when one is given; else the shortest. Stage units.
 */
export function clearOfBoxes(frame: Box, obstacles: readonly Box[], gap = 4, stage?: Box): [ number, number ] {
   let dx = 0, dy = 0;
   for (const o of obstacles) {
      const f = { left: frame.left + dx, right: frame.right + dx, top: frame.top + dy, bottom: frame.bottom + dy };
      if (f.right <= o.left || f.left >= o.right || f.bottom <= o.top || f.top >= o.bottom) continue;
      const ways: Array<[ number, number ]> = [ [ o.right + gap - f.left, 0 ], [ o.left - gap - f.right, 0 ],
         [ 0, o.bottom + gap - f.top ], [ 0, o.top - gap - f.bottom ] ];
      ways.sort((a, b) => Math.abs(a[0] + a[1]) - Math.abs(b[0] + b[1]));
      const inside = ([ x, y ]: [ number, number ]) => !stage || (f.left + x >= stage.left && f.right + x <= stage.right
         && f.top + y >= stage.top && f.bottom + y <= stage.bottom);
      const [ x, y ] = ways.find(inside) ?? ways[0];
      dx += x; dy += y;
   }
   return [ dx, dy ];
}
/**
 * The dashed line from the lens frame on the map to the lens (prototype): only when they are apart, from the frame's
 * top right corner to the lens's bottom left corner, or straight up to the lens's bottom when the frame is under it.
 */
export function lensConnector(frame: Box, lens: Box): string | null {
   if (!(frame.right < lens.left - 8 || frame.top > lens.bottom + 8)) return null;
   const x1 = Math.min(frame.right, lens.right), x2 = frame.right < lens.left ? lens.left : x1;
   const f = (n: number) => Math.round(n * 10) / 10;
   return `M${f(x1)} ${f(frame.top)}L${f(x2)} ${f(lens.bottom)}`;
}
/**
 * The lens title: "Bible lands" where it opens (`lensAtHome`); once moved, the nearest region with a position within about 4° (the
 * prototype's rule, longitude weighted 0.8); otherwise `null` (the page says "Lens").
 */
export function lensRegion(centre: Position, regions: readonly Region[]): Region | 'home' | null {
   if (lensAtHome(centre)) return 'home';
   let best = 16, found: Region | null = null;
   for (const region of regions) {
      if (region.lon === null || region.lat === null) continue;
      const d = ((region.lon - centre[0]) * 0.8) ** 2 + (region.lat - centre[1]) ** 2;
      if (d < best) { best = d; found = region; }
   }
   return found;
}

interface FeatureOptions {
   base: 'old' | 'new'; divisions?: Territory | null; store: TimelineStore; year: number; layers: ReadonlySet<MapLayer>;
}
/** Whether the layers on the map show a place at all: old names, or today's when it has one. */
export function showsPlace(place: Place, { base, layers }: Pick<FeatureOptions, 'base' | 'layers'>): boolean {
   return (base === 'old' && layers.has('places')) || ((base === 'new' || layers.has('mcity')) && !!place.today?.name);
}
function mapFeatures(props: FeatureOptions, view: MapView, width = MAP_W, height = MAP_H) {
   const { base, divisions, store, year, layers } = props;
   const bounds = viewBounds(view, width, height);
   const modern = base === 'new';
   const territories = modern || !layers.has('terr') ? [] : territoriesAt(store.territories(), year, bounds)
      .filter(({ territory }) => !divisions || divisions.divisions.includes(territory.id));
   const candidates = placesAt(store.core().places, year, view, { gone: layers.has('gone') }, bounds);
   const places = candidates.filter(({ place }) => showsPlace(place, props));
   return { territories, places };
}

type ContentOptions = FeatureOptions & {
   view: MapView; lens: Lens; lensCentre?: Position; visiblePeople: ReadonlySet<string>; size?: MapSize;
};
/** The main map's places, territories and people: does not depend on the lens, so moving the lens leaves it alone. */
export function mapMain(props: Omit<ContentOptions, 'lens' | 'lensCentre'>) {
   const { view, store, year, visiblePeople, size = { w: MAP_W, h: MAP_H } } = props;
   const main = mapFeatures(props, view, size.w, size.h);
   const scene = props.base === 'old' && props.layers.has('people') ? sceneAt(store.people(), year, store.core(), view, visiblePeople, viewBounds(view, size.w, size.h)) : [];
   return { main, scene };
}
/** The lens: its geometry and, when shown, its own places and territories. */
export function mapLens(props: Omit<ContentOptions, 'visiblePeople' | 'size'>) {
   const inset = lensGeometry(props.view, props.lens, props.lensCentre);
   const detail = inset.shown ? mapFeatures(props, inset.view, inset.width, inset.height) : null;
   return { inset, detail };
}
/** Both, with each place and territory counted once even when the map and its lens both show it. */
export function combineContent({ main, scene }: ReturnType<typeof mapMain>, { inset, detail }: ReturnType<typeof mapLens>) {
   const places = new Map([...main.places, ...(detail?.places ?? [])].map(mark => [ mark.place.id, mark ]));
   const territoryIds = new Set([...main.territories, ...(detail?.territories ?? [])].map(mark => mark.territory.id));
   return { main, detail, inset, scene, places: Array.from(places.values()), territoryCount: territoryIds.size };
}
/** `size` is the stage in SVG units (the measured stage on phones); the default is the 900x560 desktop stage. */
export function mapContent(props: ContentOptions) {
   return combineContent(mapMain(props), mapLens(props));
}

/**
 * The time bar's ticks with the ordinary labels near the cursor blanked (design re-review N-5): the flag over the cursor
 * is the year there, so a tick label "607" 3 px from a "601 B.C.E." flag reads as the wrong year. Selected labels (the
 * picked person's birth and death) stay. `gap` px either side of the cursor line.
 */
export function clearOfCursor<T extends Pick<Tick, 'x' | 'label' | 'anchor' | 'kind' | 'row'>>(ticks: readonly T[], cursor: number, gap = 12): T[] {
   return ticks.map(tick => {
      if (!tick.label || tick.kind === 'selected' || (tick.row ?? 0) !== 0) return tick;
      const [ left, right ] = labelBox(tick);
      return left - gap < cursor && right + gap > cursor ? { ...tick, label: '' } : tick;
   });
}
