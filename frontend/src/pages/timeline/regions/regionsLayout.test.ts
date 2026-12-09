import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readyStore } from '../../../timeline/__fixtures__/testing';
import { clearTimelineCache } from '../../../timeline/data/loader';
import type { TimelineStore } from '../../../timeline/data/store';
import { FIRST_FILES } from '../../../timeline/views';
import { createTimeScale } from '../../../timeline/scale/timeScale';
import { barShape, budgetCollapsed, chartLayout, chapterDotSize, contemporaries, defaultCollapsed, PHONE_OPEN_BUDGET, emptyLanes, laneContents, stripIntensity, LANE_TYPES } from './regionsLayout';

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

const desktop = { chartWidth: 1110, touch: false };
const phone = { chartWidth: 1110, touch: true };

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
   const open = chartLayout(lanes, scale, new Set(), person.id, 'en', desktop);
   expect(open[0].rows.map(row => row.lane.region.id)).toEqual([ 'judah', 'benjamin' ]);
   expect(open[0].connections.filter(c => c.person === person)).toHaveLength(2);
   expect(open[1].connections.filter(c => c.person === person)).toHaveLength(1);
   const compact = chartLayout(lanes, scale, new Set([ 'judah' ]), person.id, 'en', desktop)[0];
   expect(compact.rows).toHaveLength(1);
   expect(compact.rows[0].height).toBe(36);
   for (const width of [1110, 900]) {
      const touch = chartLayout(lanes, scale, new Set(['judah']), person.id, 'en', { ...phone, chartWidth: width })[0];
      expect(touch.rows[0].height * width / 1110).toBeCloseTo(44);
   }
   expect(compact.rows[0].strip!.cells.some(cell => cell.people.includes(person))).toBe(true);
   expect(compact.rows[0].strip!.cells.every(cell => cell.people.filter(p => p === person).length <= 1)).toBe(true);
});

it('opens on phones only the lanes with an event or a written chapter under them in the window', () => {
   const scale = scaleFor([ -700, -500 ]);
   const lanes = laneContents(store, scale, { lanes: new Set(LANE_TYPES), regions: null });
   const collapsed = defaultCollapsed(lanes);
   expect(collapsed.has('judah')).toBe(false);
   expect(collapsed.has('babylonia')).toBe(false);
   expect(collapsed.has('asia-minor')).toBe(true);
   const parent = lanes.find(lane => lane.region.id === 'judah')!;
   const child = lanes.find(lane => lane.region.id === 'benjamin')!;
   const empty = { periods: [], kings: [], events: [], chapters: [] };
   // A lane open only through a lane under it stays open: an event or a chapter below is enough.
   for (const marks of [ { events: parent.events }, { chapters: parent.chapters } ]) {
      const withChild = lanes.map(lane => lane === parent ? { ...parent, ...empty } : lane === child ? { ...child, ...marks } : lane);
      expect(defaultCollapsed(withChild).has('judah')).toBe(false);
   }
   // People alone, or world powers alone, do not open a lane.
   const onlyPeople = lanes.map(lane => ({ ...lane, events: [], chapters: [] }));
   expect(onlyPeople.find(lane => lane.region.id === 'judah')!.periods.length).toBeGreaterThan(0);
   expect(defaultCollapsed(onlyPeople).size).toBe(lanes.length);
   const onlyGroups = lanes.map(lane => ({ ...lane, ...empty }));
   expect(defaultCollapsed(onlyGroups).size).toBe(lanes.length);
});

describe('phone height budget', () => {
   const height = (families: { height: number }[]) => families.reduce((sum, f) => sum + f.height, 0);
   function setup() {
      const scale = scaleFor([ -700, -500 ]);
      const lanes = laneContents(store, scale, { lanes: new Set(LANE_TYPES), regions: null });
      const marks = (id: string) => lanes.filter(l => l.region.top === id).reduce((n, l) => n + l.events.length + l.chapters.length, 0);
      return { scale, lanes, marks };
   }

   it('opens the busiest lanes while the chart stays within the budget, the rest collapsed', () => {
      const { scale, lanes, marks } = setup();
      expect(marks('judah')).toBeGreaterThan(0);
      expect(marks('babylonia')).toBeGreaterThan(0);
      const roomy = budgetCollapsed(lanes, scale, 'en', { ...phone, budget: 100_000 });
      expect(roomy.has('judah') || roomy.has('babylonia')).toBe(false);
      expect(roomy).toEqual(defaultCollapsed(lanes));
      // A budget just below "both open" opens only the busier one.
      const both = height(chartLayout(lanes, scale, roomy, null, 'en', phone));
      const one = budgetCollapsed(lanes, scale, 'en', { ...phone, budget: both - 1 });
      const [ first, second ] = marks('judah') >= marks('babylonia') ? [ 'judah', 'babylonia' ] : [ 'babylonia', 'judah' ];
      expect(one.has(first)).toBe(false);
      expect(one.has(second)).toBe(true);
      expect(height(chartLayout(lanes, scale, one, null, 'en', phone))).toBeLessThanOrEqual(both - 1);
      expect(PHONE_OPEN_BUDGET).toBe(1200);
   });

   it('always opens the first-ranked lane, even past the budget', () => {
      const { scale, lanes, marks } = setup();
      const collapsed = budgetCollapsed(lanes, scale, 'en', { ...phone, budget: 1 });
      const first = marks('judah') >= marks('babylonia') ? 'judah' : 'babylonia';
      expect(collapsed.has(first)).toBe(false);
      expect([ 'judah', 'babylonia' ].filter(id => !collapsed.has(id))).toEqual([ first ]);
   });

   it('breaks ties in lane order and never opens a lane without events or chapters', () => {
      const { scale, lanes } = setup();
      const event = lanes.flatMap(l => l.events)[0];
      // Same weight for both: one event each, no chapters.
      const even = lanes.map(l => l.region.id === 'judah' || l.region.id === 'babylonia' ? { ...l, events: [ event ], chapters: [] }
         : { ...l, events: [], chapters: [] });
      const collapsed = budgetCollapsed(even, scale, 'en', { ...phone, budget: 1 });
      expect(collapsed.has('judah')).toBe(false);
      expect(collapsed.has('babylonia')).toBe(true);
      expect(collapsed.has('benjamin')).toBe(true);
      expect(budgetCollapsed(even, scale, 'en', { ...phone, budget: 100_000 }).has('asia-minor')).toBe(true);
   });
});

it('keeps 13-unit event rows when the chart is measured at its natural width, taller rows when squeezed', () => {
   const scale = scaleFor([ -700, -500 ]);
   const lanes = laneContents(store, scale, { lanes: new Set(LANE_TYPES), regions: null });
   expect(chartLayout(lanes, scale, new Set(), null, 'en', desktop)[0].eventRowHeight).toBe(13);
   expect(chartLayout(lanes, scale, new Set(), null, 'en', { ...desktop, chartWidth: 313 })[0].eventRowHeight).toBeCloseTo(13 * 1110 / 313);
});

it.each([desktop, phone])('reuses unchanged geometry with touch=$touch when the selection changes', geometry => {
   const scale = scaleFor(null);
   const lanes = laneContents(store, scale, { lanes: new Set(LANE_TYPES), regions: null });
   const collapsed = new Set(['judah']);
   const base = chartLayout(lanes, scale, collapsed, null, 'en', geometry);
   const layout = chartLayout(lanes, scale, collapsed, 'jeremiah', 'en', { ...geometry, base });
   expect(layout).toEqual(chartLayout(lanes, scale, collapsed, 'jeremiah', 'en', geometry));
   expect(layout.find(f => f.region.id === 'babylonia')).toBe(base.find(f => f.region.id === 'babylonia'));
   expect(layout[0].rows[0].strip!.underlines.length).toBeGreaterThan(0);
});
