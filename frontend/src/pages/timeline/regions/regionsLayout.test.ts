import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { readyStore } from '../../../timeline/__fixtures__/testing';
import { clearTimelineCache } from '../../../timeline/data/loader';
import type { TimelineStore } from '../../../timeline/data/store';
import { FIRST_FILES } from '../../../timeline/views';
import { createTimeScale } from '../../../timeline/scale/timeScale';
import { barShape, chartLayout, chapterDotSize, contemporaries, emptyLanes, laneContents, stripIntensity, LANE_TYPES } from './regionsLayout';

let store: TimelineStore;
beforeEach(async () => {
   clearTimelineCache();
   store = await readyStore('all', FIRST_FILES.regions);
});
afterEach(() => vi.restoreAllMocks());

function scaleFor(window: [number, number] | null) {
   return createTimeScale({ axis: store.core().axis, x0: 150, width: 946, widths: { gap: 0, modern: 0, future: 0 },
      eras: [], extended: true, window });
}

it.each([
   [ 901, 1.8, 4, 2, false ], [ 900, 2.5, 5.6, 2, false ], [ 300, 3.4, 7.4, 3, false ],
   [ 100, 4.6, 10, 3, false ], [ 45, 7.5, 16, 3, true ],
])('sizes chapter dots at span %i', (span, r, cell, cap, numbered) => {
   expect(chapterDotSize(span)).toEqual({ r, cell, cap, numbered });
});

it('maps roles to bar shapes', () => {
   expect(barShape('reigned')).toBe('solid');
   expect(barShape('prophesied')).toBe('hollow');
   expect(barShape('travelled')).toBe('line');
});

it('computes the compressed-lane intensity', () => {
   expect(stripIntensity(0, 0, 0)).toBeNull();
   expect(stripIntensity(9, 0, 0)).toBeCloseTo(0.92);
   expect(stripIntensity(0, 1, 2)).toBeCloseTo(stripIntensity(2, 0, 0)!);
});

it('places people by period, and only biblical kingdom reigns in succession rows', () => {
   const jeremiah = store.people().find(p => p.id === 'jeremiah')!;
   const [original] = jeremiah.periods;
   jeremiah.periods = [ { ...original, regions: [] }, { ...original, regions: [ 'benjamin' ], role: 'reigned', of: 'kingdom-of-judah' } ];
   const lanes = laneContents(store, scaleFor([ -700, -500 ]), { lanes: new Set(LANE_TYPES), regions: null });
   expect(lanes.map(lane => lane.region.id)).toEqual([ 'judah', 'benjamin', 'babylonia', 'asia-minor' ]);
   expect(lanes[0].periods[0]).toMatchObject({ first: true, last: false, index: 0 });
   expect(lanes[1].kings[0].person.id).toBe('jeremiah');
   expect(lanes[2].periods.map(p => p.person.id)).toEqual([ 'daniel', 'nebuchadnezzar' ]);
   expect(emptyLanes(lanes)).toEqual([ 'asia-minor' ]);
   expect(contemporaries(store, -600)[0].people).toHaveLength(1);
});

it('filters by top-level region, scope, overlap and zoom even after minor files are cached', async () => {
   await store.ensureMinor('events');
   const options = { lanes: new Set(LANE_TYPES), regions: new Set([ 'babylonia' ]) };
   const narrow = laneContents(store, scaleFor([ -700, -500 ]), options)[0];
   expect(narrow.events.map(e => e.id)).toContain('jehoiachin-released');
   const broad = laneContents(store, scaleFor(null), options)[0];
   expect(broad.events.map(e => e.id)).not.toContain('jehoiachin-released');
   options.lanes.delete('world');
   const bible = laneContents(store, scaleFor([ -700, -500 ]), options);
   expect(bible).toHaveLength(1);
   expect(bible[0].groups).toHaveLength(0);
   expect(bible[0].periods.map(p => p.person.id)).toEqual([ 'daniel' ]);
   expect(emptyLanes(laneContents(store, scaleFor([ 80, 2050 ]), options))).toEqual([ 'babylonia' ]);
});

it('lists contemporaries by top-level region in file order', () => {
   expect(contemporaries(store, -600).map(g => g.region.id)).toEqual([ 'judah', 'babylonia' ]);
});

it('routes consecutive periods through separate lane SVGs and combines descendants in a collapsed strip', () => {
   const person = store.people().find(p => p.id === 'jeremiah')!;
   const [original] = person.periods;
   person.periods = [ original, { ...original, regions: [ 'benjamin' ] }, { ...original, regions: [ 'babylonia' ] } ];
   const scale = scaleFor([ -700, -500 ]);
   const lanes = laneContents(store, scale, { lanes: new Set(LANE_TYPES), regions: null });
   const open = chartLayout(lanes, scale, new Set(), person.id, 'en');
   expect(open[0].rows.map(row => row.lane.region.id)).toEqual([ 'judah', 'benjamin' ]);
   expect(open[0].connections.filter(c => c.person === person)).toHaveLength(2);
   expect(open[1].connections.filter(c => c.person === person)).toHaveLength(1);
   const compact = chartLayout(lanes, scale, new Set([ 'judah' ]), person.id, 'en')[0];
   expect(compact.rows).toHaveLength(1);
   expect(compact.rows[0].strip!.cells.some(cell => cell.people.includes(person))).toBe(true);
   expect(compact.rows[0].strip!.cells.every(cell => cell.people.filter(p => p === person).length <= 1)).toBe(true);
});
