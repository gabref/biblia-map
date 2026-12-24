import { describe, expect, it } from 'vitest';
import type { Instant } from '../contract';
import { endOf, eraSpans, knownBounds, lifeBounds, startOf } from './bounds';

const at = (lo: number | null, hi: number | null, q: Instant['q'] = 'exact'): Instant => ({ lo, hi, q, p: 'year' });

describe('known years of a date (Astra finding 1)', () => {
   it('reads a "before" or "after" instant as its one known year', () => {
      expect(knownBounds(at(-1466, null, 'after'))).toEqual({ lo: -1466, hi: -1466 });
      expect(knownBounds(at(null, -1135, 'before'))).toEqual({ lo: -1135, hi: -1135 });
      expect(knownBounds(at(-624, -581, 'between'))).toEqual({ lo: -624, hi: -581 });
   });
   it('closes a span with an open side at its known side, never "for ever"', () => {
      expect(knownBounds({ from: at(-442, null, 'after'), to: null })).toEqual({ lo: -442, hi: -442 });
      expect(knownBounds({ from: null, to: at(-467, -467) })).toEqual({ lo: -467, hi: -467 });
      expect(knownBounds({ from: at(-600, -590, 'between'), to: at(-560, -550, 'between') })).toEqual({ lo: -600, hi: -550 });
      expect(knownBounds({ from: null, to: null })).toBeNull();
      expect(knownBounds(null)).toBeNull();
      expect([ startOf({ from: at(null, -10, 'before'), to: null }), endOf({ from: null, to: at(5, null, 'after') }) ]).toEqual([ -10, 5 ]);
   });
   it('bounds a life by the earliest birth and the latest death; an unknown side has no limit', () => {
      expect(lifeBounds({ born: at(-660, -640, 'between'), died: at(-590, -570, 'between') })).toEqual({ lo: -660, hi: -570 });
      expect(lifeBounds({ born: null, died: at(-1656, -1656) })).toEqual({ lo: -Infinity, hi: -1656 });
      expect(lifeBounds({ born: at(30, null, 'after'), died: null })).toEqual({ lo: 30, hi: Infinity });
   });
   it('keeps the open side of a "before" birth and an "after" death open (review r1 Important 1)', () => {
      // Born before 1107 B.C.E.: could be born any year earlier, so no earliest birth.
      expect(lifeBounds({ born: at(null, -1106, 'before'), died: null })).toEqual({ lo: -Infinity, hi: Infinity });
      // Died after 536 B.C.E.: could die any year later, so no latest death.
      expect(lifeBounds({ born: at(-617, -617), died: at(-535, null, 'after') })).toEqual({ lo: -617, hi: Infinity });
      // Born after / died before keep their one known bound.
      expect(lifeBounds({ born: at(-700, null, 'after'), died: at(null, -560, 'before') })).toEqual({ lo: -700, hi: -560 });
   });
   it('weighs the axis by the eras with both ends known: one that ends "after" a year is drawn, but moves nothing', () => {
      const exile = { from: at(-606, -606), to: at(-536, -536) }, restoration = { from: at(-536, -536), to: at(-442, null, 'after') };
      expect(knownBounds(restoration)).toEqual({ lo: -536, hi: -442 });
      expect(eraSpans([ { when: exile }, { when: restoration } ])).toEqual([ { lo: -606, hi: -536 } ]);
   });
});
