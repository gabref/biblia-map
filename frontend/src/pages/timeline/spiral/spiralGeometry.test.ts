import { expect, it, vi } from 'vitest';
import { readyStore } from '../../../timeline/__fixtures__/testing';
import { year } from '../../../timeline/__fixtures__/all/core';
import { FIRST_FILES } from '../../../timeline/views';
import { createHitGrid, layoutSpiral, spineTicks, spiralArc, spiralFutureT, spiralPoint, spiralT, spiralTickYears, spiralYearLabels } from './spiralGeometry';
import { countYears } from '../../../timeline/format/dates';

it('starts near the centre and ends the main axis at the top', () => {
   expect(spiralPoint(0).map(Math.round)).toEqual([ 430, 470 ]);
   expect(spiralPoint(1).map(Math.round)).toEqual([ 430, 110 ]);
   expect(spiralPoint(1, 10).map(Math.round)).toEqual([ 430, 100 ]);
});

it('maps the weighted main axis, gap, modern years and ordered future', () => {
   const main = () => 0.42;
   expect(spiralT(null, main)).toBeNull();
   expect(spiralT(0, main)).toBe(0.42);
   expect(spiralT(985, main)).toBeCloseTo(1.015);
   expect(spiralT(1870, main)).toBeCloseTo(1.03);
   expect(spiralT(2050, main)).toBeCloseTo(1.11);
   expect(spiralT(3000, main)).toBe(1.11);
   expect(spiralFutureT(1)).toBeCloseTo(1.11 + 0.06 * 0.7 / 8.4);
   expect(spiralFutureT(null)).toBeGreaterThan(spiralFutureT(7));
});

it('samples both endpoints of an offset arc', () => {
   const path = spiralArc(0, 1, 10);
   expect(path.match(/L/g)).toHaveLength(225);
   const coords = path.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
   expect(coords.slice(0, 2)).toEqual([ 430, 480 ]);
   expect(coords.slice(-2)).toEqual([ 430, 100 ]);
   expect(spiralArc(1, 1).match(/L/g)).toHaveLength(2);
});

it('finds the nearest mark across cell boundaries within the hit circle', () => {
   const grid = createHitGrid<string>(8);
   grid.add(10, 10, 'a');
   grid.add(30, 30, 'b');
   grid.add(16, 11, 'c');
   expect(grid.nearest(12, 11, 5)).toBe('a');
   expect(grid.nearest(15, 11, 5)).toBe('c');
   expect(grid.nearest(20, 20, 3)).toBeNull();
   expect(grid.nearest(33, 34, 5)).toBe('b');
   expect(grid.nearest(34, 34, 5)).toBeNull();
});

it('labels round years: the first B.C.E. label drawn and the one nearest C.E. carry the era, the others are bare (S-1, I-2)', () => {
   const drawn: string[] = [];
   // The first tick has no room: the era moves to the next label that is drawn.
   spiralYearLabels([ -4025, -2999, -1999, -599, 1, 100, 1914, 2000 ], 'en', (year, text) => {
      if (year === -4025) return false;
      drawn.push(text);
      return true;
   });
   // The label nearest C.E. is placed first, with its era (review n-7).
   expect(drawn).toEqual([ '600 B.C.E.', '3000 B.C.E.', '2000', '1 C.E.', '100 C.E.', '1914 C.E.', '2000 C.E.' ]);
   const italian: string[] = [];
   spiralYearLabels([ -599, -549, 1914, 2000 ], 'it', (_, text) => { italian.push(text); return true; });
   expect(italian).toEqual([ '550 a.E.V.', '600 a.E.V.', '1914 E.V.', '2000 E.V.' ]);
   // A one-digit B.C.E. year keeps its era (review m-7).
   const small: string[] = [];
   spiralYearLabels([ -599, -1, 1914 ], 'en', (_, text) => { small.push(text); return true; });
   expect(small).toEqual([ '2 B.C.E.', '600 B.C.E.', '1914 C.E.' ]);
   expect([ ...countYears([ -606.4, -606, 33 ]) ]).toEqual([ [ -606, 2 ], [ 33, 1 ] ]);
});

it('draws a short tick across the spine at each year, and lists the labelled ticks then 1914 and 2000', () => {
   expect(spineTicks([ 1 ])).toBe('M430.0 114.0L430.0 106.0');
   expect(spineTicks([ 0, 1 ]).match(/M/g)).toHaveLength(2);
   expect(spiralTickYears([ { year: -599, label: '600' }, { year: -549, label: '' }, { year: 1, label: '1 C.E.' } ])).toEqual([ -599, 1, 1914, 2000 ]);
});

it('marks on the spine the Bible’s events and, of the rest of the world, only what everyone knows; the list after the Bible’s time has them all, up to today', async () => {
   const store = await readyStore('all', FIRST_FILES.spiral), events = store.events();
   const base = { ...events.find(e => e.id === 'fall-of-babylon')!, refs: [] };
   vi.spyOn(store, 'events').mockReturnValue([ ...events.filter(e => e.id !== base.id),
      { ...base, id: 'told', refs: [ [ 27005030, 27005031 ] ] },
      { ...base, id: 'great', when: year(-331) }, { ...base, id: 'confucius', when: year(-550), importance: 'normal' },
      { ...base, id: 'printing', when: year(1455) }, { ...base, id: 'codex', when: year(330), importance: 'normal', textKind: 'manuscript' },
      { ...base, id: 'less-known', when: year(1456), importance: 'minor' }, { ...base, id: 'world-war', when: year(1914) },
      { ...base, id: 'scroll-found', when: year(1947), importance: 'normal', textKind: 'find' } ]);
   const layout = layoutSpiral(store);
   expect(layout.events.map(e => e.event.id).sort()).toEqual([ 'fall-of-jerusalem', 'great', 'paul-in-ephesus', 'told', 'world-war' ]);
   expect(layout.dated.map(e => e.event.id)).toEqual([ 'fall-of-jerusalem', 'confucius', 'told', 'great', 'paul-in-ephesus', 'world-war' ]);
   expect(layout.later.map(e => e.event.id)).toEqual([ 'codex', 'printing', 'world-war', 'scroll-found' ]);
});
