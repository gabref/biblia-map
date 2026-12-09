import { describe, expect, it } from 'vitest';
import { core } from '../../../timeline/__fixtures__/all/core';
import { journeys } from '../../../timeline/__fixtures__/all/journeys';
import { people } from '../../../timeline/__fixtures__/all/people';
import { territories } from '../../../timeline/__fixtures__/all/territories';
import { events } from '../../../timeline/__fixtures__/all/events';
import { clampView, fitBounds, mapProjection, START_VIEW, viewBounds, worldView, ZOOM_MIN, zoomAt } from './projection';
import { eventsNear, legStyle, placesAt, placeState, territoriesAt, whereIs } from './mapData';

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
