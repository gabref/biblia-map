import { describe, expect, it } from 'vitest';
import { placeEraLabels } from '../../timeline/scale/eraLabels';
import { labelBox, tickLabel, TICK_LABEL_GAP, type Tick } from '../../timeline/scale/ticks';
import { placeEra } from './main/mainLayout';
import { fanEraLabels } from './prophecies/fanLayout';
import { spiralYearLabels } from './spiral/spiralGeometry';

/**
 * The one era rule across the views (final review I-2): the review n-7 axis "986 · 460 · 61 C.E." must never show a bare
 * B.C.E. number as the label next to C.E. Each view's own entry point gets the same ticks, as `ticks()` gives them (the
 * first B.C.E. label with its era, the others bare).
 */
type Label = { year: number; x: number; label: string };
const views: Array<[ string, (ticks: Tick[]) => Label[] ]> = [
   [ 'Regions and the Map bar (placeEraLabels)', ticks => placeEraLabels(ticks, { locale: 'en' }) ],
   [ 'Main (placeEra)', ticks => placeEra(ticks, { every: false, locale: 'en', boxes: [], ce: [] }) ],
   [ 'Main in scroll mode (placeEra)', ticks => placeEra(ticks, { every: true, locale: 'en', boxes: [], ce: [] }) ],
   [ 'Prophecies fan (fanEraLabels)', ticks => fanEraLabels({ ticks, ranges: [] }, 'en') ],
   [ 'Spiral (spiralYearLabels)', ticks => {
      // The spine as a line: a label is drawn where its box keeps TICK_LABEL_GAP from the ones already drawn.
      const drawn: Label[] = [];
      spiralYearLabels(ticks.map(t => t.year), 'en', (year, label) => {
         const x = ticks.find(t => t.year === year)!.x, [ a, b ] = labelBox({ x, label, anchor: 'middle' });
         if (drawn.some(d => { const [ lo, hi ] = labelBox({ ...d, anchor: 'middle' }); return !(b + TICK_LABEL_GAP <= lo || a >= hi + TICK_LABEL_GAP); })) return false;
         drawn.push({ year, x, label });
         return true;
      });
      return drawn;
   } ],
];
const tick = (year: number, x: number, era = false): Tick =>
   ({ year, x, zone: 'main', kind: 'round', anchor: 'middle', label: tickLabel(year, 'en', era || year > 0) });

describe.each(views)('%s', (_, place) => {
   it.each([
      [ 'room for "460 B.C.E."', [ tick(-985, 0, true), tick(-459, 200), tick(61, 330) ], '460 B.C.E.' ],
      [ 'no room: 460 gives way and 986 names the era', [ tick(-985, 0, true), tick(-459, 290), tick(61, 330) ], '986 B.C.E.' ],
      [ 'the era was on 986 only', [ tick(-985, 0, true), tick(-719, 100), tick(-459, 200), tick(61, 330) ], '460 B.C.E.' ],
   ])('n-7, %s', (_, ticks, nearest) => {
      const shown = place(ticks).filter(t => t.label).sort((a, b) => a.x - b.x);
      // The B.C.E. label nearest C.E. names its era. The spine places it before the C.E. labels, so there "460 B.C.E."
      // keeps its room and "61 C.E." gives way; on the straight axes C.E. keeps its label and 460 gives way.
      const lastBce = shown.filter(t => t.year <= 0).at(-1)!;
      expect(lastBce.label).toMatch(/B\.C\.E\.$/);
      if (shown.some(t => t.year > 0)) expect(lastBce.label).toBe(nearest);
      else expect(lastBce.label).toBe('460 B.C.E.');
   });
});
