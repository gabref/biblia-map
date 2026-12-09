import { expect, it } from 'vitest';
import { createHitGrid, spiralArc, spiralFutureT, spiralPoint, spiralT, spiralYearLabels } from './spiralGeometry';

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

it('labels round years: the first B.C.E. label drawn carries the era, the later ones are bare (S-1)', () => {
   const drawn: string[] = [];
   // The first tick has no room: the era moves to the next label that is drawn.
   spiralYearLabels([ -4025, -2999, -1999, -599, 1, 100 ], 'en', (year, text) => {
      if (year === -4025) return false;
      drawn.push(text);
      return true;
   });
   expect(drawn).toEqual([ '3000 B.C.E.', '2000', '600', '1 C.E.', '100 C.E.', '1914 C.E.', '2000 C.E.' ]);
   const italian: string[] = [];
   spiralYearLabels([ -599, -549 ], 'it', (_, text) => { italian.push(text); return true; });
   expect(italian).toEqual([ '600 a.E.V.', '550', '1914 E.V.', '2000 E.V.' ]);
});
