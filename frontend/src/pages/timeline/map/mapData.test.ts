import { describe, expect, it } from 'vitest';
import { core } from '../../../timeline/__fixtures__/all/core';
import { journeys } from '../../../timeline/__fixtures__/all/journeys';
import { people } from '../../../timeline/__fixtures__/all/people';
import { territories } from '../../../timeline/__fixtures__/all/territories';
import { events } from '../../../timeline/__fixtures__/all/events';
import { clampView, fitBounds, mapProjection, START_VIEW, viewBounds, worldView, ZOOM_MIN, zoomAt } from './projection';
import { barSelectedYears, clampLensCentre, clearOfBoxes, clearOfCursor, entryYearCounts, eventsNear, lensConnector, legStyle, LENS_CENTRE, lensGeometry, lensRegion, placesAt, placeState, territoriesAt, whereIs } from './mapData';

describe('map geometry', () => {
   it('projects the start view and anchors a zoom at the pointer', () => {
      const p = mapProjection(START_VIEW);
      expect(p([ 32, 34 ])).toEqual([ 450, 280 ]);
      expect(p([ 33, 33 ])).toEqual([ expect.closeTo(468.75, 4), expect.closeTo(303.333, 2) ]);
      const next = zoomAt(START_VIEW, 1.25, [ 600, 200 ]);
      expect(mapProjection(next)(p.invert!([ 600, 200 ])!)).toEqual([ expect.closeTo(600, 4), expect.closeTo(200, 4) ]);
   });
   it('keeps the viewport inside the world and fits a bounding box', () => {
      expect(clampView({ lon: 170, lat: 0, zoom: ZOOM_MIN }).lon).toBe(0);
      expect(clampView({ ...START_VIEW, zoom: 99 }).zoom).toBe(16);
      expect(fitBounds([ 30, 30, 40, 35 ])).toMatchObject({ lon: 35, lat: 32.5, zoom: expect.closeTo(7.02, 10) });
   });
   it('culls territories by year and bounds and marks uncertain outlines', () => {
      expect(territoriesAt(territories.territories, -600, [ -180, -60, 180, 84 ]).map(t => [ t.territory.id, t.dashed ]))
         .toEqual([ [ 'judah-territory', true ], [ 'benjamin-territory', false ], [ 'babylon-605', false ] ]);
      expect(territoriesAt(territories.territories, -600, [ 0, 0, 2, 2 ])).toEqual([]);
      expect(territoriesAt(territories.territories, 55, [ -180, -60, 180, 84 ])).toEqual([]);
   });
   it('filters places by life, zoom, coordinates and the gone layer', () => {
      const ur = core.places.find(p => p.id === 'ur')!;
      expect(placeState(ur, -200)).toBe('gone');
      expect(placeState(ur, -600)).toBe('exists');
      const place = { ...ur, importance: 'minor' as const };
      const view = { lon: ur.lon!, lat: ur.lat!, zoom: 4 };
      expect(placesAt([ place ], -200, view, { gone: false })).toEqual([]);
      expect(placesAt([ place ], -200, view, { gone: true })).toHaveLength(1);
      expect(placesAt([ place ], -600, START_VIEW, { gone: true })).toEqual([]);
      expect(placesAt([ place ], -600, { ...view, lon: -100 }, { gone: true })).toEqual([]);
   });
   it('draws a place of world history only around the years the data tells of it', () => {
      const ur = core.places.find(p => p.id === 'ur')!, view = { lon: ur.lon!, lat: ur.lat!, zoom: 4 };
      const beijing = { ...ur, id: 'beijing', when: null, known: [ 1264, 1989 ] as [ number, number ] };
      expect([ -600, 1213, 1214, 1600, 2039, 2040 ].map(y => placeState(beijing, y))).toEqual([ null, null, 'exists', 'exists', 'exists', null ]);
      // Neither the layer of the places that are gone brings it back.
      expect(placesAt([ beijing ], -600, view, { gone: true })).toEqual([]);
      expect(placesAt([ beijing ], 1600, view, { gone: false })).toHaveLength(1);
      // A state that is still there keeps its place to our time.
      expect(placeState({ ...beijing, known: [ 1264, null ] }, 2050)).toBe('exists');
   });
   it('locates a person from a current period and falls back to its region', () => {
      const daniel = people.people.find(p => p.id === 'daniel')!;
      expect(whereIs(daniel, -600, core)).toMatchObject({ lon: 44.42, lat: 32.54 });
      expect(whereIs(daniel, 55, core)).toBeNull();
      const p = { ...daniel, periods: daniel.periods.map(q => ({ ...q, places: [] })) };
      expect(whereIs(p, -600, core)?.lon).toBe(core.regions.find(r => r.id === 'babylonia')!.lon);
   });
   it('uses the compiled leg style and selects nearby events, current ones first', () => {
      const [ land, sea ] = journeys.journeys[0].legs;
      expect(legStyle(land)).toEqual({ dash: 'none', opacity: 1 });
      expect(legStyle(sea)).toEqual({ dash: '6 4', opacity: 0.6 });
      const now = events.events.find(e => e.id === 'paul-in-ephesus')!;
      const near = { ...now, id: 'later', importance: 'major' as const, when: { lo: 61, hi: 61, q: 'exact' as const, p: 'year' as const } };
      expect(eventsNear([ near, ...events.events ], 55).map(e => e.id)).toEqual([ now.id, near.id ]);
      // At the same weight, what the Bible tells comes before what happened elsewhere.
      const elsewhere = { ...near, id: 'elsewhere', scope: 'world' as const, refs: [] };
      expect(eventsNear([ elsewhere, near ], 55).map(e => e.id)).toEqual([ 'later', 'elsewhere' ]);
   });
});

describe('whole world view', () => {
   it.each([ [ 844, 200 ], [ 844, 240 ], [ 390, 496 ], [ 360, 520 ], [ 900, 560 ] ])('fits both axes on a %ix%i stage, centring the spare one', (w, h) => {
      const view = worldView({ w, h });
      const [ west, south, east, north ] = viewBounds(view, w, h);
      expect(west).toBeLessThanOrEqual(-180 + 1e-9);
      expect(east).toBeGreaterThanOrEqual(180 - 1e-9);
      expect(south).toBeLessThanOrEqual(-60 + 1e-9);
      expect(north).toBeGreaterThanOrEqual(84 - 1e-9);
      // One axis fits exactly; the other is centred on the map.
      expect(Math.min(east - west - 360, north - south - 144)).toBeCloseTo(0, 6);
      expect((west + east) / 2).toBeCloseTo(0, 6);
      expect((south + north) / 2).toBeCloseTo(12, 6);
   });
   it('keeps the desktop stage’s whole world as before', () => {
      expect(worldView()).toEqual({ lon: 0, lat: 12, zoom: ZOOM_MIN });
   });
});

describe('movable lens (MAP-1)', () => {
   it('looks at its centre and keeps the whole lens on the world', () => {
      expect(lensGeometry(START_VIEW, 'on').view).toEqual({ lon: 35.3, lat: 32.1, zoom: 6.75 });
      expect(lensGeometry(START_VIEW, 'on', [ 23.7, 38 ]).view).toMatchObject({ lon: 23.7, lat: 38 });
      // 176 px at 67.5 px per degree: 1.304° each side; 236 px at 84 px per degree of latitude: 1.405°.
      expect(clampLensCentre([ 200, 90 ], 'on')).toEqual([ 178.696, 82.595 ]);
      expect(clampLensCentre([ -200, -90 ], 'on')).toEqual([ -178.696, -58.595 ]);
      // The maximised lens is larger: it is kept further in.
      expect(clampLensCentre([ 200, 90 ], 'max')[0]).toBeLessThan(178.696);
      expect(lensGeometry(START_VIEW, 'on', [ 999, 0 ]).view.lon).toBe(178.696);
   });
   it('names the region the moved lens looks at', () => {
      expect(lensRegion(LENS_CENTRE, core.regions)).toBe('home');
      const near = core.regions.find(region => region.lon !== null)!;
      expect(lensRegion([ near.lon! + 0.5, near.lat! ], core.regions)).toBe(near);
      expect(lensRegion([ -100, 0 ], core.regions)).toBeNull();
   });
});

describe('lens connector', () => {
   const lens = { left: 714, top: 10, right: 890, bottom: 246 };
   it('joins the frame to the lens only when they are apart', () => {
      expect(lensConnector({ left: 400, top: 300, right: 450, bottom: 360 }, lens)).toBe('M450 300L714 246');
      // Under the lens: a line straight up.
      expect(lensConnector({ left: 760, top: 300, right: 800, bottom: 360 }, lens)).toBe('M800 300L800 246');
      // Touching or under the lens: nothing.
      expect(lensConnector({ left: 700, top: 200, right: 760, bottom: 260 }, lens)).toBeNull();
   });
});

describe('time bar years (owner rule 2026-12-09)', () => {
   const y = (lo: number, hi = lo) => ({ lo, hi, q: 'exact' as const, p: 'year' as const });
   it('counts entries per year and selects the year and the selected life exactly', () => {
      const counts = entryYearCounts([ { when: y(-606) }, { when: y(-606) }, { when: null } ],
         [ { born: y(-650), died: y(-570) }, { born: null, died: y(-606) } ] as never);
      expect([ ...counts ]).toEqual([ [ -606, 3 ], [ -650, 1 ], [ -570, 1 ] ]);
      expect(barSelectedYears(null)).toEqual([]);
      expect(barSelectedYears({ born: y(-650), died: y(-570) } as never)).toEqual([ -650, -570 ]);
      // A "between" date is never an exact year; circa is.
      expect(barSelectedYears({ born: { ...y(-660, -640), q: 'between' }, died: { ...y(-570), q: 'circa' } } as never)).toEqual([ -570 ]);
   });
});

describe('frame clear of the map tools (review m-4)', () => {
   it('moves the frame the shortest way out that stays on the stage', () => {
      const tools = { left: 0, top: 0, right: 120, bottom: 30 };
      expect(clearOfBoxes({ left: 10, top: 10, right: 60, bottom: 60 }, [ tools ])).toEqual([ 0, 24 ]);
      expect(clearOfBoxes({ left: 100, top: 0, right: 150, bottom: 200 }, [ tools ])).toEqual([ 24, 0 ]);
      expect(clearOfBoxes({ left: 200, top: 0, right: 250, bottom: 50 }, [ tools ])).toEqual([ 0, 0 ]);
      // Any way out (code re-review m-1): a phone's zoom stack at the bottom right pushes the frame left or up.
      const stack = { left: 330, top: 300, right: 380, bottom: 500 }, stage = { left: 0, top: 0, right: 390, bottom: 520 };
      expect(clearOfBoxes({ left: 340, top: 350, right: 380, bottom: 390 }, [ stack ], 4, stage)).toEqual([ -54, 0 ]);
      expect(clearOfBoxes({ left: 300, top: 470, right: 340, bottom: 510 }, [ stack ], 4, stage)).toEqual([ -14, 0 ]);
      // A way that would leave the stage is not taken.
      expect(clearOfBoxes({ left: 335, top: 290, right: 375, bottom: 330 }, [ stack ], 4, stage)).toEqual([ 0, -34 ]);
   });
});

it('blanks an ordinary bar label beside the cursor, keeps selected ones (design re-review N-5)', () => {
   const tick = (x: number, label: string, kind?: 'selected') => ({ x, label, anchor: 'middle' as const, kind });
   const out = clearOfCursor([ tick(300, '607'), tick(400, '537'), tick(310, '601', 'selected') ], 303);
   expect(out.map(t => t.label)).toEqual([ '', '537', '601' ]);
});
