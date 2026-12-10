import { describe, expect, it } from 'vitest';
import { ERA_EVERY_PX, placeEraLabels } from './eraLabels';
import { labelBox, tickLabel, TICK_LABEL_GAP, type Tick } from './ticks';

const full = (year: number) => tickLabel(year, 'en', true), bare = (year: number) => tickLabel(year, 'en', false);
/** A labelled tick at x, its label bare (B.C.E.) or with the era (C.E.), as `ticks()` gives them. */
function tick(year: number, x: number, kind: Tick['kind'] = 'round'): Tick {
   return { year, x, zone: 'main', kind, label: tickLabel(year, 'en', false), anchor: 'middle' };
}
/** Round years every `step` years from `from`, `px` apart. */
function axis(from: number, to: number, step: number, px: number): Tick[] {
   const out: Tick[] = [];
   for (let year = from, x = 0; year <= to; year += step, x += px) out.push(tick(year, x));
   return out;
}
const withEra = (ticks: Tick[]) => ticks.filter(t => t.label && t.label === full(t.year) && t.year <= 0);
function expectClear(ticks: Tick[]) {
   const shown = ticks.filter(t => t.label).sort((a, b) => a.x - b.x);
   shown.forEach((t, i) => { if (i) expect(labelBox(t)[0] - labelBox(shown[i - 1])[1]).toBeGreaterThanOrEqual(TICK_LABEL_GAP - 1e-9); });
}

describe('placeEraLabels', () => {
   it('puts the era on the first B.C.E. label and again every 180 px, the others bare', () => {
      const out = placeEraLabels(axis(-999, -499, 20, 50), { locale: 'en', repeat: ERA_EVERY_PX });
      const carriers = withEra(out).map(t => t.x);
      expect(carriers[0]).toBe(0);
      carriers.slice(1).forEach((x, i) => expect(x - carriers[i]).toBeGreaterThanOrEqual(ERA_EVERY_PX));
      // Never more than 180 px plus one label pitch (the blanked neighbours) without one.
      carriers.slice(1).forEach((x, i) => expect(x - carriers[i]).toBeLessThanOrEqual(ERA_EVERY_PX + 100));
      for (const t of out.filter(t => t.label && !carriers.includes(t.x))) expect(t.label).toBe(bare(t.year));
      expectClear(out);
   });

   it('every 390 px slice of a long B.C.E. axis has a label with the era', () => {
      const out = placeEraLabels(axis(-1010, -425, 10, 36), { locale: 'en', repeat: ERA_EVERY_PX });
      const end = Math.max(...out.map(t => t.x));
      for (let left = 0; left + 390 <= end; left += 10) {
         expect(withEra(out).some(t => t.x >= left && t.x <= left + 390), `slice at ${left}`).toBe(true);
      }
      expectClear(out);
   });

   it('the last B.C.E. label before C.E. and any within 180 px of a C.E. label carry the era', () => {
      // 300 B.C.E. … 100 C.E., 50 years 60 px apart: "50" and "2" would read as C.E. next to "50 C.E.".
      const years = [ -299, -249, -199, -149, -99, -49, -1, 50, 100 ];
      const out = placeEraLabels(years.map((year, i) => tick(year, i * 70)), { locale: 'en' });
      const ce = out.filter(t => t.year > 0 && t.label).map(t => t.x);
      for (const t of out.filter(t => t.label && t.year <= 0)) {
         if (ce.some(c => Math.abs(c - t.x) < ERA_EVERY_PX)) expect(t.label).toBe(full(t.year));
      }
      const lastBce = out.filter(t => t.label && t.year <= 0).at(-1)!;
      expect(lastBce.label).toBe(full(lastBce.year));
      expect(out.filter(t => t.year > 0).every(t => t.label === full(t.year))).toBe(true);
      expectClear(out);
   });

   it('when the last B.C.E. label cannot carry the era, it gives up its text and the one before it takes it (n-7)', () => {
      // "50 B.C.E." at 200 would touch "1 C.E." at 240: 50 is left out, 100 (bare before) names its era.
      const ticks = [ tick(-299, 0), tick(-199, 70), tick(-99, 140), tick(-49, 200), tick(1, 240), tick(50, 300) ];
      const out = placeEraLabels(ticks, { locale: 'en' });
      expect(out[3].label).toBe('');
      expect(out[2].label).toBe(full(-99));
      expectClear(out);
   });

   it('stops at a selected label that already names B.C.E. between them and C.E.', () => {
      const ticks = [ tick(-299, 0), tick(-199, 70), { ...tick(-99, 140, 'selected'), label: full(-99) }, tick(-49, 260), tick(1, 300) ];
      const out = placeEraLabels(ticks, { locale: 'en' });
      expect(out[3].label).toBe('');
      expect(out[1].label).toBe(bare(-199));
   });

   it('a selected year is never the carrier for the plain labels', () => {
      const ticks = [ { ...tick(-658, 0, 'selected'), label: full(-658) }, tick(-649, 80), tick(-639, 140), tick(-629, 200) ];
      const out = placeEraLabels(ticks, { locale: 'en' });
      expect(out[0].label).toBe(full(-658));
      expect(out[1].label).toBe(full(-649));
      expect(out[2].label).toBe(bare(-639));
   });

   it('a plain label that cannot carry the era beside a selected one gives it to the next', () => {
      // "650 B.C.E." at 40 would touch the selected "659" at 0; the next label takes the era.
      const ticks = [ { ...tick(-658, 0, 'selected'), label: bare(-658) }, tick(-649, 40), tick(-629, 120), tick(-609, 200) ];
      const out = placeEraLabels(ticks, { locale: 'en' });
      expect(out[0].label).toBe(bare(-658));
      expect(out[1].label).toBe('');
      expect(out[2].label).toBe(full(-629));
      expectClear(out);
   });

   it('without `repeat` the era is on the first label and next to C.E. only (an axis that does not scroll)', () => {
      const out = placeEraLabels([ ...axis(-999, -199, 50, 60), tick(1, 1000), tick(50, 1060) ], { locale: 'en' });
      const carriers = withEra(out).map(t => t.x);
      expect(carriers[0]).toBe(0);
      expect(carriers.slice(1).every(x => x > 1000 - ERA_EVERY_PX)).toBe(true);
      // The C.E. radius is its own distance.
      const wide = placeEraLabels([ ...axis(-999, -199, 50, 60), tick(1, 1000) ], { locale: 'en', nearCe: 400 });
      expect(withEra(wide).length).toBeGreaterThan(withEra(out).length);
   });

   it('takes `repeat`, the font and selected label rows into account', () => {
      const ticks = axis(-999, -599, 50, 40);
      const units = placeEraLabels(ticks, { locale: 'en', repeat: 90 });
      const px = placeEraLabels(ticks, { locale: 'en', repeat: ERA_EVERY_PX });
      expect(withEra(units).length).toBeGreaterThan(withEra(px).length);
      const big = placeEraLabels(ticks, { locale: 'en', font: 13 });
      expectClear(big);
      // A selected label one row up does not block the era below it.
      const rows = [ tick(-999, 0), { ...tick(-989, 10, 'selected'), row: 1 }, tick(-949, 100) ];
      expect(placeEraLabels(rows, { locale: 'en' })[0].label).toBe(full(-999));
   });

   it('leaves minor ticks, C.E. only axes and Italian labels alone', () => {
      const minor = { ...tick(-505, 30), label: '', minor: true };
      const out = placeEraLabels([ tick(-499, 0), minor, tick(-489, 90) ], { locale: 'it' });
      expect(out[0].label).toBe(tickLabel(-499, 'it', true));
      expect(out[1]).toBe(minor);
      expect(out[2].label).toBe(tickLabel(-489, 'it', false));
      const ce = [ tick(100, 0), tick(200, 100) ];
      expect(placeEraLabels(ce, { locale: 'en' })).toEqual(ce);
   });

   it('`selectedEra`: a selected year names its era, the plain labels in its way give way', () => {
      const ticks = [ tick(-999, 0), tick(-899, 100), { ...tick(-624, 160, 'selected'), label: bare(-624) }, tick(-599, 220) ];
      expect(placeEraLabels(ticks, { locale: 'en' })[2].label).toBe(bare(-624));
      const out = placeEraLabels(ticks, { locale: 'en', selectedEra: true });
      expect(out[2].label).toBe(full(-624));
      expect(out[0].label).toBe(full(-999));
      expectClear(out);
   });

   it('obstacles, C.E. and B.C.E. named elsewhere (the Main view\'s plates)', () => {
      const ticks = [ tick(-999, 0), tick(-499, 100), tick(-199, 200) ];
      // A plate over the first label's era: the first label is left out, the next one names the era.
      const blocked = placeEraLabels(ticks, { locale: 'en', obstacles: [ [ 20, 60 ] ] });
      expect(blocked.map(t => t.label)).toEqual([ '', full(-499), bare(-199) ]);
      // A plate naming C.E. at 260: 200 is the last B.C.E. label before it.
      expect(placeEraLabels(ticks, { locale: 'en', ceAt: [ 260 ] })[2].label).toBe(full(-199));
      // 200 has no room for its era (a plate at 219): it is left out and 500 before it takes the era, unless a plate
      // naming B.C.E. between them and C.E. already says it.
      const tight = { locale: 'en' as const, ceAt: [ 400 ], nearCe: 100, obstacles: [ [ 219, 240 ] as const ] };
      expect(placeEraLabels(ticks, tight).map(t => t.label)).toEqual([ full(-999), full(-499), '' ]);
      expect(placeEraLabels(ticks, { ...tight, bceAt: [ 300 ] }).map(t => t.label)).toEqual([ full(-999), bare(-499), '' ]);
   });

   it('`host`: `scope`, `yields`, `giveWay` and `keepNamed` (the Main view\'s fill labels)', () => {
      type Fill = Tick & { fill?: boolean };
      const ticks: Fill[] = [ tick(-1009, 0), { ...tick(-999, 30), fill: true }, tick(-899, 120), { ...tick(-599, 400), zone: 'gap' } ];
      const host = { scope: (t: Fill) => t.zone === 'main', yields: (t: Fill) => !!t.fill, giveWay: (t: Fill) => t.fill ? null : { ...t, label: '' } };
      const main = { locale: 'en' as const, host };
      // "1010 B.C.E." touches the fill year 1000: the fill year goes, with its tick; the other zone keeps its label.
      const out = placeEraLabels(ticks, main);
      expect(out.map(t => t.label)).toEqual([ full(-1009), bare(-899), bare(-599) ]);
      // A plain label in the way does not give way: the first label is left out and the next one names the era.
      const plainInWay = placeEraLabels([ tick(-1009, 0), tick(-999, 30), tick(-899, 120) ], main);
      expect(plainInWay.map(t => t.label)).toEqual([ '', full(-999), bare(-899) ]);
      // keepNamed: a label that names its era keeps it and its room until its turn.
      const named = [ { ...tick(-1009, 0), fill: true }, { ...tick(-999, 60), label: full(-999) } ];
      expect(placeEraLabels(named, { ...main, host: { ...host, keepNamed: true } }).map(t => t.label)).toEqual([ full(-999) ]);
      expect(placeEraLabels(named, main).map(t => t.label)).toEqual([ full(-1009), bare(-999) ]);
   });
});

it('moves the compact axis suffix earlier without blanking a busy year near C.E.', () => {
   const ticks = [tick(-4025, 0), tick(-1727, 100, 'era'), tick(-1116, 200, 'era'),
      tick(-996, 234, 'notable'), tick(100, 276)];
   const out = placeEraLabels(ticks, { locale: 'en', preserveNotable: true });
   expect(out.map(t => t.label)).toEqual(['4026 B.C.E.', '1728 B.C.E.', '1117', '997', '100 C.E.']);
   expectClear(out);
});

it('uses the closest fitting compact Main carrier, but not the endpoint’s neighbour or one beside a named plate', () => {
   const ticks = [tick(-4025, 0), tick(-2999, 100, 'notable'), tick(-1116, 200, 'notable'),
      tick(-459, 290, 'notable'), tick(100, 370)];
   const options = { locale: 'en', preserveNotable: true, preferLate: true } as const;
   expect(placeEraLabels(ticks, options).map(t => t.label))
      .toEqual(['4026 B.C.E.', '3000', '1117', '460 B.C.E.', '100 C.E.']);
   expect(placeEraLabels(ticks, { ...options, bceAt: [310] }).map(t => t.label))
      .toEqual(['4026 B.C.E.', '3000', '1117', '460', '100 C.E.']);
   expect(placeEraLabels(ticks, { ...options, obstacles: [[225, 245], [315, 335]] }).map(t => t.label))
      .toEqual(['4026 B.C.E.', '3000', '1117', '460', '100 C.E.']);
});

it('lets only ordinary years yield to a last-resort B.C.E. carrier', () => {
   const ticks = [tick(-899, 0, 'notable'), tick(-799, 36), tick(100, 74)];
   const options = { locale: 'en', preserveNotable: true } as const;
   const out = placeEraLabels(ticks, options);
   expect(out.map(t => t.label)).toEqual(['900 B.C.E.', '', '100 C.E.']);
   expectClear(out);
   expect(placeEraLabels([ticks[0], { ...ticks[1], kind: 'notable' }, ticks[2]], options).map(t => t.label))
      .toEqual(['900', '800', '100 C.E.']);
});

it('blanks ambiguous ordinary B.C.E. labels only if C.E. is visible and no carrier fits', () => {
   const bce = [tick(-999, 0), tick(-899, 100, 'notable'), tick(-799, 200), tick(-699, 300, 'era')];
   const options = { locale: 'en', preserveNotable: true, obstacles: [[-25, 325]] } as const;
   const out = placeEraLabels([...bce, tick(100, 400)], options);
   expect(out.map(t => t.label)).toEqual(['', '900', '', '700', '100 C.E.']);
   expect(out.map(t => t.x)).toEqual([0, 100, 200, 300, 400]);
   expect(placeEraLabels(bce, options).map(t => t.label)).toEqual(['1000', '900', '800', '700']);
});
