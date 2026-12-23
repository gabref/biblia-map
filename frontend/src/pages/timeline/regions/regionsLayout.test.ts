import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readyStore } from '../../../timeline/__fixtures__/testing';
import { clearTimelineCache } from '../../../timeline/data/loader';
import type { TimelineStore } from '../../../timeline/data/store';
import { FIRST_FILES } from '../../../timeline/views';
import { textWidth } from '../../../timeline/scale/packing';
import { labelBox } from '../../../timeline/scale/ticks';
import type { EntryRef } from '../../../timeline/data/store';
import type { Chapter, Group, Instant, Person, TimelineEvent, When } from '../../../timeline/contract';
import { createTimeScale } from '../../../timeline/scale/timeScale';
import { bandDate, regionDate } from './regionDates';
import { barShape, bookLabels, fillAxisHoles, regionEras, regionScale, yearsPerUnit, yearX, type LaneContent, budgetCollapsed, fadesEnd, fadesStart, periodBounds, chartLayout, chapterDotSize, contemporaries, defaultCollapsed, PHONE_OPEN_BUDGET, emptyLanes, laneContents, regionTicks, selectedYears, selectFamily, selectTicks, stripIntensity, notableYears, yearCounts, LANE_TYPES, VIEW_WIDTH } from './regionsLayout';

let store: TimelineStore;
// Every test gets its own store: clearTimelineCache() drops the cached stores, and the fetch mock answers with fresh JSON,
// so the tests below that rewrite a person or a chapter in place change only their own copy (review M-8).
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
   const open = chartLayout(lanes, scale, new Set(), 'en', desktop);
   expect(open[0].rows.map(row => row.lane.region.id)).toEqual([ 'judah', 'benjamin' ]);
   expect(open[0].connections.filter(c => c.person === person)).toHaveLength(2);
   expect(open[1].connections.filter(c => c.person === person)).toHaveLength(1);
   const compact = chartLayout(lanes, scale, new Set([ 'judah' ]), 'en', desktop)[0];
   expect(compact.rows).toHaveLength(1);
   expect(compact.rows[0].height).toBe(36);
   for (const width of [1110, 900]) {
      const touch = chartLayout(lanes, scale, new Set(['judah']), 'en', { ...phone, chartWidth: width })[0];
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
      const both = height(chartLayout(lanes, scale, roomy, 'en', phone));
      const one = budgetCollapsed(lanes, scale, 'en', { ...phone, budget: both - 1 });
      const [ first, second ] = marks('judah') >= marks('babylonia') ? [ 'judah', 'babylonia' ] : [ 'babylonia', 'judah' ];
      expect(one.has(first)).toBe(false);
      expect(one.has(second)).toBe(true);
      expect(height(chartLayout(lanes, scale, one, 'en', phone))).toBeLessThanOrEqual(both - 1);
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
   expect(chartLayout(lanes, scale, new Set(), 'en', desktop)[0].eventRowHeight).toBe(13);
   expect(chartLayout(lanes, scale, new Set(), 'en', { ...desktop, chartWidth: 313 })[0].eventRowHeight).toBeCloseTo(13 * 1110 / 313);
});

describe('a selection is laid over the lanes and moves nothing (owner, 2026-12-22)', () => {
   const lanes = new Set(LANE_TYPES);
   function drawn(window: [ number, number ] | null, geometry: Parameters<typeof chartLayout>[4] = desktop, collapsed = new Set<string>()) {
      const scale = scaleFor(window), contents = laneContents(store, scale, { lanes, regions: null });
      const rest = chartLayout(contents, scale, collapsed, 'en', geometry), before = structuredClone(rest);
      const select = (id: string, shown: ReadonlySet<typeof LANE_TYPES[number]> = lanes) =>
         rest.map(family => selectFamily(family, store.people().find(p => p.id === id)!, scale, 'en', shown));
      return { scale, rest, before, select };
   }

   it.each([ desktop, phone ])('changes only the lanes that hold the person, in a copy (touch=$touch)', geometry => {
      const { rest, before, select } = drawn(null, geometry, new Set([ 'judah' ]));
      const lit = select('jeremiah');
      expect(rest).toEqual(before);
      expect(lit.find(f => f.region.id === 'babylonia')).toBe(rest.find(f => f.region.id === 'babylonia'));
      // A collapsed lane underlines the person's years on its strip.
      expect(lit[0].rows[0].underlines!.length).toBeGreaterThan(0);
      expect(lit[0]).toEqual({ ...rest[0], selected: 'jeremiah', rows: [ { ...rest[0].rows[0], underlines: lit[0].rows[0].underlines }, ...rest[0].rows.slice(1) ] });
   });

   it('draws a person the wide view leaves out, with the name, in free room', () => {
      const daniel = store.people().find(p => p.id === 'daniel')!;
      daniel.importance = 'minor';
      const { rest, select } = drawn(null);
      const marks = (families: typeof rest) => families.flatMap(f => f.rows).flatMap(r => [ ...r.kings, ...r.periods ]);
      expect(marks(rest).some(p => p.person === daniel)).toBe(false);
      const lit = marks(select('daniel')), own = lit.filter(p => p.person === daniel);
      expect(own.length).toBeGreaterThan(0);
      expect(own[0]).toMatchObject({ added: true, label: expect.stringMatching(/^Daniel/) });
      expect(lit.filter(p => p.person !== daniel)).toEqual(marks(rest));
      // The reader's own filter still wins.
      expect(select('daniel', new Set([ 'writing', 'events', 'world' ] as const)).map(f => f.rows)).toEqual(rest.map(f => f.rows));
   });

   it('puts a name with no free room over other marks: the names it touches are hidden, every bar stays', () => {
      const { scale, rest } = drawn([ -700, -500 ]);
      const jeremiah = store.people().find(p => p.id === 'jeremiah')!, daniel = store.people().find(p => p.id === 'daniel')!;
      const family = rest.find(f => f.region.id === 'judah')!, [ row ] = family.rows, own = row.periods.find(p => p.person === jeremiah)!;
      // Bars and names of Daniel's all over the lane; Jeremiah's bar is there, without its name.
      const crowd = Array.from({ length: Math.ceil(row.height / 4) }, (_, i) => ({ ...own, person: daniel, index: i, x1: scale.mainStart, x2: scale.mainEnd,
         y: row.y + i * 4, label: 'Daniel', labelX: scale.mainStart + i * 131 % 900, labelY: row.y + i * 4 }));
      const crowded = { ...row, kings: [], events: [], periods: [ { ...own, label: '' }, ...crowd ] };
      const lit = selectFamily({ ...family, rows: [ crowded ], rowOf: new Map([ [ 'judah', crowded ] ]) }, jeremiah, scale, 'en', lanes).rows[0];
      expect(lit).toMatchObject({ y: row.y, height: row.height });
      // The last mark of the row, so its plate and name lie over the others.
      const named = lit.periods.at(-1)!;
      expect(named).toMatchObject({ person: jeremiah, added: true, x1: own.x1, x2: own.x2, y: own.y, label: expect.stringMatching(/^Jeremiah/) });
      const end = (p: typeof named) => p.labelX + textWidth(p.label, 11, 700) + 2;
      const under = crowd.filter(p => p.labelX < end(named) && named.labelX < end(p) && Math.abs(p.labelY - named.labelY) < 11);
      expect(under.length).toBeGreaterThan(0);
      expect(lit.periods.slice(0, -1)).toEqual(crowd.map(p => under.includes(p) ? { ...p, label: '' } : p));
   });
});

describe('names of bars that run past the window (R-2)', () => {
   function marks(window: [ number, number ]) {
      const scale = scaleFor(window);
      const lanes = laneContents(store, scale, { lanes: new Set(LANE_TYPES), regions: null });
      const rows = chartLayout(lanes, scale, new Set(), 'en', desktop).flatMap(f => f.rows);
      return { scale, rows, periods: rows.flatMap(r => r.periods.map(p => ({ ...p, row: r }))) };
   }

   it('puts the name on the visible start, above the bar, and gives the row 24 units (R2-13)', () => {
      const { scale, periods } = marks([ -625, -610 ]);
      const crossing = periods.filter(p => p.x2 >= scale.mainEnd - 0.5 && p.label);
      expect(crossing.length).toBeGreaterThan(0);
      for (const p of crossing) {
         expect(p.labelX).toBe(p.x1 + 4);
         expect(p.labelY).toBeLessThan(p.y);
      }
      for (const p of crossing) expect(p.labelY).toBe(p.y - 8);
   });

   it('keeps a later bar of the same lane off the row of a crossing bar', () => {
      const jeremiah = store.people().find(p => p.id === 'jeremiah')!;
      const [ first ] = jeremiah.periods;
      const later = { ...first, when: { from: { lo: -612, hi: -612, q: 'exact', p: 'year' }, to: null } } as typeof first;
      jeremiah.periods = [ first, later ];
      const { periods } = marks([ -625, -610 ]);
      const own = periods.filter(p => p.person.id === 'jeremiah');
      expect(own).toHaveLength(2);
      expect(own[0].y).not.toBe(own[1].y);
   });

   it('tries the short name beside the bar before making only the wrapped row taller', () => {
      const jeremiah = store.people().find(p => p.id === 'jeremiah')!;
      const [ first ] = jeremiah.periods;
      jeremiah.name = { en: 'Jeremiah with a long descriptive label' };
      const scale = scaleFor([-700, -500]);
      const nearEnd = Math.round(scale.invert(scale.mainEnd - 48)!);
      jeremiah.periods = [-620, nearEnd, -500].map(end => ({ ...first,
         when: { from: { lo: -650, hi: -650, q: 'exact', p: 'year' }, to: { lo: end, hi: end, q: 'exact', p: 'year' } } }));
      jeremiah.short = { en: 'Jer' };
      const own = marks([-700, -500]).periods.filter(p => p.person === jeremiah);
      expect(own).toHaveLength(3);
      expect(own.map(p => Math.round(1e6 * (p.labelY - p.y)) / 1e6)).toEqual([4, 4, -8]);
      expect(own[1].label).toBe('Jer');
      expect(own[1].y - own[0].y).toBe(13);
      jeremiah.periods.pop();
      const withoutWrap = marks([-700, -500]).periods.find(p => p.person === jeremiah)!;
      expect(own[2].row.height - withoutWrap.row.height).toBeCloseTo(26);
   });

   it('never draws two bars on top of each other in a 100-year window', () => {
      for (const window of [ [ -660, -560 ], [ -625, -610 ], [ -700, -500 ] ] as Array<[ number, number ]>) {
         const { periods } = marks(window);
         for (const [ i, a ] of periods.entries()) for (const b of periods.slice(i + 1)) {
            if (a.row !== b.row || a.y !== b.y) continue;
            expect(a.x2 <= b.x1 || b.x2 <= a.x1, `${a.person.id} and ${b.person.id} share y ${a.y}`).toBe(true);
         }
      }
   });

   it('never lets two name boxes of one lane intersect (R2-13)', () => {
      const jeremiah = store.people().find(p => p.id === 'jeremiah')!;
      const [ first ] = jeremiah.periods;
      jeremiah.periods = [ first, { ...first, when: { from: { lo: -612, hi: -612, q: 'exact', p: 'year' }, to: null } } as typeof first ];
      for (const window of [ [ -625, -610 ], [ -660, -560 ] ] as Array<[ number, number ]>) {
         const { periods } = marks(window);
         const boxes = periods.filter(p => p.label).map(p => ({ p, x1: p.labelX, x2: p.labelX + textWidth(p.label, 11, 500), y1: p.labelY - 9, y2: p.labelY + 2 }));
         for (const [ i, a ] of boxes.entries()) for (const b of boxes.slice(i + 1)) {
            if (a.p.row !== b.p.row) continue;
            const apart = a.x2 <= b.x1 || b.x2 <= a.x1 || a.y2 <= b.y1 || b.y2 <= a.y1;
            expect(apart, `${a.p.label} / ${b.p.label}`).toBe(true);
         }
      }
   });

   it('keeps a start-anchored name inside the window', () => {
      const { scale, periods } = marks([ -625, -610 ]);
      for (const p of periods.filter(p => p.label && p.labelX === p.x1 + 4)) expect(p.labelX + textWidth(p.label, 11, 500)).toBeLessThanOrEqual(scale.mainEnd);
   });

   it('keeps 13-unit rows and the name after the bar when nothing runs past the window', () => {
      const { periods } = marks([ -700, -500 ]);
      for (const p of periods.filter(p => p.label && p.x2 < 1000)) expect(p.labelX).toBeGreaterThanOrEqual(p.x2);
   });
});

describe('regionTicks (R-1)', () => {
   it('gives a 100-year window several labelled ticks, none overlapping, each with an anchor', () => {
      const ticks = regionTicks(scaleFor([ -660, -560 ]), 'en');
      const labelled = ticks.filter(t => t.label);
      expect(labelled.length).toBeGreaterThanOrEqual(4);
      for (const t of labelled) expect(t.anchor).toBeDefined();
      for (const [ i, t ] of labelled.entries()) {
         if (i) expect(labelBox(t)[0]).toBeGreaterThanOrEqual(labelBox(labelled[i - 1])[1]);
      }
   });
   it('keeps labels apart in the full view', () => {
      const labelled = regionTicks(scaleFor(null), 'en').filter(t => t.label);
      for (const [ i, t ] of labelled.entries()) {
         if (i) expect(labelBox(t)[0]).toBeGreaterThanOrEqual(labelBox(labelled[i - 1])[1]);
      }
   });
});

describe('regionTicks: the era placed as on the Main view at every width (design review N-1, M-2, R5-2)', () => {
   const era = (t: { label: string; year: number }) => t.year > 0 || /B\.C\.E\./.test(t.label);
   const phone = (window: [ number, number ]) => regionTicks(regionScale(store.core().axis, [], window), 'en',
      [], { scroll: true, repeat: true }).filter(t => t.label);
   const slices = (ticks: ReturnType<typeof phone>) => {
      const out: Array<typeof ticks> = [];
      // From the end of the lane-name gutter (150 units, one px each on a phone) to the right edge.
      for (let left = 150; left + 390 <= VIEW_WIDTH; left += 15) out.push(ticks.filter(t => t.x >= left && t.x <= left + 390));
      return out;
   };
   it('phone, 301 B.C.E. to 100 C.E.: a B.C.E. label within 180 px of a C.E. one carries the era', () => {
      const ticks = phone([ -300, 100 ]);
      const ce = ticks.filter(t => t.year > 0).map(t => t.x);
      expect(ce.length).toBeGreaterThan(0);
      for (const t of ticks.filter(t => t.year <= 0 && ce.some(x => Math.abs(x - t.x) < 180))) expect(t.label).toMatch(/B\.C\.E\./);
      const lastBce = ticks.filter(t => t.year <= 0).at(-1)!;
      expect(lastBce.label).toMatch(/B\.C\.E\./);
   });
   it('phone, 1012 to 427 B.C.E.: every 390 px slice has a label with the era and four or more labels', () => {
      for (const slice of slices(phone([ -1011, -426 ]))) {
         expect(slice.some(era)).toBe(true);
         expect(slice.length).toBeGreaterThanOrEqual(4);
      }
   });
   it('labels are bare between the carriers, and never overlap at the size they are drawn', () => {
      for (const scroll of [ true, false ]) {
         const ticks = regionTicks(regionScale(store.core().axis, [], [ -1011, -426 ]), 'en', [], { scroll, repeat: scroll });
         const shown = ticks.filter(t => t.label);
         expect(shown.filter(t => !era(t)).length).toBeGreaterThan(0);
         shown.forEach((t, i) => { if (i) expect(labelBox(t)[0] - labelBox(shown[i - 1])[1]).toBeGreaterThanOrEqual(8 - 1e-9); });
      }
   });
   it('a wider drawing than the screen asks the era more often in drawing units', () => {
      const scale = regionScale(store.core().axis, [], [ -1011, -426 ]);
      const carriers = (unitsPerPx: number) => regionTicks(scale, 'en', [], { unitsPerPx, repeat: true })
         .filter(t => t.label && /B\.C\.E\./.test(t.label)).length;
      expect(carriers(0.5)).toBeGreaterThan(carriers(1.5));
   });
   it('a year the phone fill adds keeps 36 units from every tick mark, labelled or not (R5-3)', () => {
      let total = 0;
      for (const window of [ [ -1011, -426 ], [ -300, 100 ], [ -700, -500 ] ] as Array<[ number, number ]>) {
         const scale = regionScale(store.core().axis, [], window);
         const raw = scale.ticks(36, 'en', { selected: [ -600 ], notable: [] });
         const filled = fillAxisHoles(raw, scale, 'en');
         const old = new Set(raw.map(t => t.year)), added = filled.filter(t => !old.has(t.year));
         for (const t of added) for (const o of filled) if (o !== t) expect(Math.abs(o.x - t.x)).toBeGreaterThanOrEqual(36);
         total += added.length;
      }
      expect(total).toBeGreaterThan(0);
   });
   it('a wide mouse screen does not repeat the era: the first label and next to C.E. only, as Main (R5-2)', () => {
      const scale = regionScale(store.core().axis, [], [ -1011, -426 ]);
      const era = regionTicks(scale, 'en', []).filter(t => t.label && /B\.C\.E\./.test(t.label));
      expect(era).toHaveLength(1);
      const toCe = regionTicks(regionScale(store.core().axis, [], [ -300, 100 ]), 'en', []).filter(t => t.label);
      const ce = toCe.filter(t => t.year > 0).map(t => t.x);
      const far = toCe.filter(t => t.year <= 0 && t !== toCe[0] && !ce.some(x => Math.abs(x - t.x) < 180));
      expect(far.length).toBeGreaterThan(0);
      for (const t of far) expect(t.label).not.toMatch(/B\.C\.E\./);
   });
});

describe('axis years (round 2)', () => {
   const lane = (over: Partial<LaneContent>): LaneContent => ({ region: { id: 'r' } as LaneContent['region'], children: [], periods: [], kings: [],
      events: [], chapters: [], groups: [], ...over });
   const instant = (year: number, q = 'exact') => ({ lo: year, hi: year, q, p: 'year' }) as unknown as When;
   const person = (id: string, born: number | null, died: number | null) => ({ id, born: born === null ? null : instant(born), died: died === null ? null : instant(died) }) as unknown as Person;
   const mark = (p: Person) => ({ person: p, period: {}, index: 0, first: true, last: true }) as unknown as LaneContent['periods'][number];

   it('counts births, deaths, events and chapters per year, and keeps years with two or more', () => {
      const a = person('a', -600, -550), b = person('b', null, -600);
      const lanes = [ lane({ periods: [ mark(a), mark(a) ], kings: [ mark(b) ],
         events: [ { when: instant(-600) } ] as unknown as TimelineEvent[], chapters: [ { written: instant(-550) } ] as unknown as Chapter[] }),
         lane({ periods: [ mark(a) ] }) ];
      // -600: a's birth, b's death and one event; -550: a's death and one chapter. a counts once across lanes.
      expect(Object.fromEntries(yearCounts(lanes))).toEqual({ '-600': 3, '-550': 2 });
      expect(notableYears(lanes)).toEqual([ { year: -600, weight: 3 }, { year: -550, weight: 2 } ]);
      expect(notableYears([ lane({ events: [ { when: instant(-1) } ] as unknown as TimelineEvent[] }) ])).toEqual([]);
   });
   it('selects only single years: exact and circa dates, not ranges, before/after or spans', () => {
      const person2 = { kind: 'person', row: { born: instant(-646, 'circa'), died: instant(-580), periods: [] } } as unknown as EntryRef;
      expect(selectedYears(person2)).toEqual([ -646, -580 ]);
      const vague = { kind: 'person', row: { born: instant(-646, 'between'), died: instant(-580, 'before'), periods: [] } } as unknown as EntryRef;
      expect(selectedYears(vague)).toEqual([]);
      const span = { kind: 'event', row: { when: { from: instant(-600), to: instant(-590) } } } as unknown as EntryRef;
      expect(selectedYears(span)).toEqual([]);
      expect(selectedYears({ kind: 'event', row: { when: instant(-587) } } as unknown as EntryRef)).toEqual([ -587 ]);
      // A king: no birth or death, the reign's exact start and end (Josiah, 659-629 B.C.E.). An open side or a vague bound adds nothing.
      const josiah = { kind: 'person', row: { born: null, died: null, periods: [
         { when: { from: instant(-658), to: instant(-628) } },
         { when: { from: instant(-620, 'circa'), to: null } },
         { when: { from: instant(-610, 'between'), to: instant(-600, 'after') } },
         { when: instant(-605) },
      ] } } as unknown as EntryRef;
      expect(selectedYears(josiah)).toEqual([ -658, -628, -620, -605 ]);
      expect(selectedYears({ kind: 'chapter', row: { written: instant(-580, 'circa') } } as unknown as EntryRef)).toEqual([ -580 ]);
      expect(selectedYears(null)).toEqual([]);
   });
   it('labels a selected year exactly, on the row kept for it, and leaves every other label where it was', () => {
      const scale = scaleFor([ -660, -560 ]), rest = regionTicks(scale, 'en').filter(t => t.label);
      const ticks = selectTicks(rest, [ -600 ], scale, 'en');
      expect(rest.some(t => t.year === -600)).toBe(false);
      expect(ticks.find(t => t.year === -600)).toMatchObject({ kind: 'selected', label: '601', row: 1 });
      expect(ticks.filter(t => t.year !== -600)).toEqual(rest);
      // A year the axis names already stays in its place and changes only its look.
      const named = rest[1];
      expect(selectTicks(rest, [ named.year ], scale, 'en')).toEqual(rest.map(t => t === named ? { ...t, kind: 'selected' } : t));
      expect(selectTicks(rest, [], scale, 'en')).toEqual(rest);
      expect(selectTicks(rest, [ -900 ], scale, 'en')).toEqual(rest);
   });
   it('labels the first years first; one with no room beside them on either row keeps its line and has no label', () => {
      const scale = scaleFor([ -1100, -200 ]), rest = regionTicks(scale, 'en').filter(t => t.label);
      const years = [ -606, -596, -601, -611 ], ticks = selectTicks(rest, years, scale, 'en');
      const at = (year: number) => ticks.find(t => t.year === year)!;
      expect(years.map(year => [ at(year).label, at(year).row ])).toEqual([ [ '607', 1 ], [ '597', 0 ], [ '', undefined ], [ '', undefined ] ]);
      for (const year of years) expect(at(year)).toMatchObject({ kind: 'selected', x: scale.x(year) });
      // On the row of the ordinary labels a year hides only those it would touch.
      const box = labelBox(at(-596));
      for (const t of rest) {
         const near = labelBox(t)[0] < box[1] + 8 && box[0] < labelBox(t)[1] + 8;
         expect(at(t.year)).toEqual(near ? { ...t, label: '' } : t);
      }
   });
   it('names the era of the years on a phone only where it takes no other year\'s room', () => {
      const scale = scaleFor([ -1100, -200 ]), rest = regionTicks(scale, 'en', [], { repeat: true }).filter(t => t.label);
      const labels = (years: number[]) => selectTicks(rest, years, scale, 'en', { repeat: true }).filter(t => years.includes(t.year)).map(t => [ t.label, t.row ]);
      expect(labels([ -646, -546 ])).toEqual([ [ '647 B.C.E.', 1 ], [ '547 B.C.E.', 1 ] ]);
      expect(labels([ -646, -611 ])).toEqual([ [ '647', 1 ], [ '612', 1 ] ]);
   });
});

describe('known years only (R2-1)', () => {
   const at = (lo: number | null, hi: number | null = lo, q = 'exact') => ({ lo, hi, q, p: 'year' }) as unknown as Instant;
   const span = (from: Instant | null, to: Instant | null) => ({ from, to }) as unknown as When;
   function joseph(): Person {
      const person = store.people().find(p => p.id === 'jeremiah')!;
      const [ original ] = person.periods;
      // Like Joseph: three periods, the last "governed 1737 B.C.E.–?", his death (1657 B.C.E.) in the data.
      person.born = at(-1766, -1766, 'circa');
      person.died = at(-1656);
      person.periods = [ { ...original, when: span(at(-1766), at(-1749)) }, { ...original, when: span(at(-1749), at(-1736)) },
         { ...original, role: 'governed', when: span(at(-1736), null) } ];
      return person;
   }

   it('ends an open period at the known death', () => {
      expect(periodBounds(joseph(), 2)).toEqual({ lo: -1736, hi: -1656, openStart: false, openEnd: false });
   });
   it('falls back to the next period, then to the known bound itself (a zero-length bar that fades)', () => {
      const person = joseph();
      person.died = null;
      person.periods[1] = { ...person.periods[1], when: span(at(-1749), null) };
      expect(periodBounds(person, 1)).toMatchObject({ lo: -1749, hi: -1736, openEnd: false });
      expect(periodBounds(person, 2)).toEqual({ lo: -1736, hi: -1736, openStart: false, openEnd: true });
   });
   it('starts an open period at the birth, else the end of the previous one, else its own end', () => {
      const person = joseph();
      person.periods[0] = { ...person.periods[0], when: span(null, at(-1749)) };
      expect(periodBounds(person, 0)).toMatchObject({ lo: -1766, openStart: false });
      person.periods[1] = { ...person.periods[1], when: span(null, at(-1736)) };
      expect(periodBounds(person, 1)).toMatchObject({ lo: -1749, openStart: false });
      person.born = null;
      expect(periodBounds(person, 0)).toEqual({ lo: -1749, hi: -1749, openStart: true, openEnd: false });
   });
   it('uses the one bound of an "after" or "before" edge for its side, and draws nothing when both sides are unknown', () => {
      const person = joseph();
      person.periods[2] = { ...person.periods[2], when: span(at(-1736), at(-1013, null, 'after')) };
      expect(periodBounds(person, 2)).toMatchObject({ lo: -1736, hi: -1013 });
      person.periods[2] = { ...person.periods[2], when: at(-1014, null, 'after') as unknown as When };
      expect(periodBounds(person, 2)).toMatchObject({ lo: -1014, hi: -1014 });
      person.periods[2] = { ...person.periods[2], when: span(null, null) };
      expect(periodBounds(person, 2)).toBeNull();
   });
   it('leaves a person out of a later window and out of the contemporaries once the known years are over', () => {
      const person = joseph();
      const lanes = laneContents(store, scaleFor([ -630, -590 ]), { lanes: new Set(LANE_TYPES), regions: null });
      expect(lanes.flatMap(l => l.periods).some(p => p.person === person)).toBe(false);
      expect(contemporaries(store, -620).flatMap(g => g.people).some(p => p.person === person)).toBe(false);
      expect(contemporaries(store, -1700).flatMap(g => g.people).some(p => p.person === person)).toBe(true);
   });
   it('keeps a chapter dated "after" a year out of a window that does not hold that year (no clamp to the edge)', () => {
      const chapter = store.chapters().find(c => c.id === 'jeremiah-25')!;
      chapter.written = at(-732, null, 'after') as unknown as When;
      const lanes = laneContents(store, scaleFor([ -660, -560 ]), { lanes: new Set(LANE_TYPES), regions: null });
      expect(lanes.flatMap(l => l.chapters)).not.toContain(chapter);
      const wide = laneContents(store, scaleFor([ -760, -560 ]), { lanes: new Set(LANE_TYPES), regions: null });
      expect(wide.flatMap(l => l.chapters)).toContain(chapter);
   });
   it('draws the fade on the side that fell back', () => {
      const person = joseph();
      person.died = null;
      const lanes = laneContents(store, scaleFor([ -1800, -1700 ]), { lanes: new Set(LANE_TYPES), regions: null });
      const periods = lanes.flatMap(l => l.periods).filter(p => p.person === person);
      expect(fadesEnd(periods.find(p => p.index === 2)!)).toBe(true);
      expect(fadesStart(periods.find(p => p.index === 1)!)).toBe(false);
   });
});

describe('era-weighted full view (R2-5)', () => {
   it('gives the first century room in the full view and stays linear inside a window', () => {
      const full = regionScale(store.core().axis, regionEras(store), null);
      // The fixture's first-century era (2 B.C.E.–100 C.E.): 23 units on a linear axis, about 63 weighted.
      expect(full.x(100)! - full.x(-1)!).toBeGreaterThan(60);
      expect(full.mainStart).toBe(150);
      expect(full.mainEnd).toBe(1096);
      // Past 100 C.E. the full view has no x: yearX clamps to the drawn window.
      expect(yearX(full, 500)).toBe(full.mainEnd);
      const window = regionScale(store.core().axis, regionEras(store), [ -700, -500 ]);
      expect(window.x(-600)! - window.x(-700)!).toBeCloseTo(window.x(-500)! - window.x(-600)!);
      expect(yearsPerUnit(window, 400)).toBeCloseTo(200 / 946);
      expect(yearsPerUnit(full, 1000)).toBeLessThan(yearsPerUnit(full, 200));
   });
   it('lets a window run past 100 C.E.', () => {
      const late = regionScale(store.core().axis, regionEras(store), [ 80, 2050 ]);
      expect(late.x(2000)).toBeLessThanOrEqual(late.mainEnd);
      expect(late.visible(300, 400)).toBe(true);
   });
});

describe('chapter dots and book labels (R2-2, R2-9)', () => {
   const ch = (book: number, chapter: number) => ({ id: `${book}-${chapter}`, book, chapter }) as unknown as Chapter;
   const big = chapterDotSize(100), small = chapterDotSize(585);

   it('labels the largest cluster first and counts its overflow', () => {
      const scale = scaleFor([ -1011, -426 ]);
      const points = [ ...Array.from({ length: 52 }, (_, i) => ({ chapter: ch(24, i + 1), x: 600, overflow: i > 20 })),
         ...Array.from({ length: 3 }, (_, i) => ({ chapter: ch(11, i + 1), x: 602 })) ];
      const labels = bookLabels(points, scale, small, 0, 'en');
      expect(labels[0]).toMatchObject({ book: 24, name: 'Jeremiah · 52' });
      expect(labels.some(l => l.book === 11)).toBe(false);
   });
   it('shortens a neighbouring book name to leave eight units, then omits one with no room', () => {
      const scale = scaleFor([-1011, -426]);
      const points = [[24, 300, 7], [23, 343, 6], [25, 343, 5]].flatMap(([book, x, n]) =>
         Array.from({ length: n }, (_, i) => ({ chapter: ch(book, i + 1), x })));
      const labels = bookLabels(points, scale, big, 0, 'en');
      expect(labels.map(l => l.name)).toEqual(['Jeremiah', 'Isa']);
      expect(labels[1].x - labels[0].x - (textWidth(labels[0].name) + textWidth(labels[1].name)) / 2).toBeGreaterThanOrEqual(8);
   });
   it('gives a book written in two places two labels, the short form for small clusters of small dots', () => {
      const scale = scaleFor([ -1011, -426 ]);
      const points = [ { chapter: ch(24, 1), x: 300 }, { chapter: ch(24, 2), x: 310 }, { chapter: ch(24, 3), x: 800 } ];
      const labels = bookLabels(points, scale, small, 0, 'en');
      expect(labels).toHaveLength(2);
      expect(labels.every(l => l.name === 'Jer')).toBe(true);
      expect(bookLabels(points, scale, big, 0, 'en')[0].name).toBe('Jeremiah');
   });
   it('keeps a lane of chapters written in one year within 3 columns of it, in chapter order', () => {
      const scale = scaleFor([ -1011, -426 ]);
      const chapters = store.chapters().filter(c => c.regions[0] === 'judah');
      const written = { lo: -579, hi: -579, q: 'exact', p: 'year' } as unknown as When;
      const many = Array.from({ length: 104 }, (_, i) => ({ ...chapters[0], id: `x-${i}`, book: 24, chapter: 104 - i, written }));
      const lanes = laneContents(store, scale, { lanes: new Set(LANE_TYPES), regions: new Set([ 'judah' ]) });
      lanes[0].chapters = many;
      const row = chartLayout(lanes, scale, new Set(), 'en', desktop)[0].rows[0];
      const x = scale.x(-579)!;
      for (const dot of row.chapters) expect(Math.abs(dot.x - x)).toBeLessThanOrEqual(3 * small.cell + small.cell / 2);
      const placed = row.chapters.filter(d => !d.overflow).map(d => d.chapter.chapter);
      expect(placed).toEqual([ ...placed ].sort((a, b) => a - b));
      const firstPlaced = row.chapters.findIndex(d => !d.overflow);
      expect(row.chapters.slice(firstPlaced).some(d => d.overflow)).toBe(false);
   });
});

it('labels a narrow kingdom box with its short name when the full name does not fit (design M-7)', () => {
   const scale = scaleFor([ -1900, -230 ]);
   const lanes = laneContents(store, scale, { lanes: new Set(LANE_TYPES), regions: null });
   const groups = chartLayout(lanes, scale, new Set(), 'en', desktop).flatMap(f => f.rows.flatMap(r => r.groups));
   const babylon = groups.find(g => g.group.id === 'babylonian-empire')!;
   expect(babylon.x2 - babylon.x1).toBeLessThan(textWidth('Babylonian Empire') + 8);
   expect(babylon.label).toBe('Babylon');
});

it('gives a text its short name where its title has no room, and the mark alone where neither has', () => {
   const scale = scaleFor([ 1500, 1700 ]), [ first ] = laneContents(store, scaleFor(null), { lanes: new Set(LANE_TYPES), regions: null });
   const base = store.events().find(e => e.id === 'fall-of-jerusalem')!;
   const text = (id: string, year: number): TimelineEvent => ({ ...base, id, title: { en: 'A very long title of a printed Bible ' + id }, short: { en: 'Bible ' + id },
      textKind: 'edition', when: { lo: year, hi: year, q: 'exact', p: 'year' } });
   const labels = (events: TimelineEvent[]) => Object.fromEntries(chartLayout([ { ...first, events, periods: [], groups: [], chapters: [], children: [] } as LaneContent ], scale, new Set(), 'en', desktop)
      .flatMap(f => f.rows.flatMap(r => r.events)).map(e => [ e.event.id, e.label ]));
   expect(labels([ text('a', 1550) ])).toEqual({ a: 'A very long title of a printed Bible a' });
   // Beside the edge of the drawing the title would be cut, then the short name too.
   expect(labels([ text('b', 1685) ])).toEqual({ b: 'Bible b' });
   expect(labels([ text('c', 1699) ])).toEqual({ c: '' });
});

describe('world history', () => {
   const at = (year: number): Instant => ({ lo: year, hi: year, q: 'exact', p: 'year' });
   const secular = (from: number, to: number | null): When => ({ from: at(from), to: to === null ? null : at(to), chronology: 'secular' });
   function add(patch: Partial<Group>): Group {
      const group = { ...store.core().groups.find(g => g.id === 'babylonian-empire')!, short: null, refs: [], ...patch };
      store.core().groups.push(group);
      return group;
   }
   const bands = (window: [ number, number ]) => laneContents(store, scaleFor(window), { lanes: new Set(LANE_TYPES), regions: null })
      .flatMap(lane => lane.groups.map(group => group.id));

   it('gives a band to every state and dynasty, but of the Bible only to kingdoms and empires', () => {
      add({ id: 'zhou', kind: 'dynasty', when: secular(-1045, -255) });
      add({ id: 'levites', kind: 'dynasty', scope: 'bible', when: secular(-1045, -255) });
      expect(bands([ -700, -500 ])).toEqual([ 'kingdom-of-judah', 'babylonian-empire', 'zhou' ]);
   });

   it('takes a state that began after the first century to our days, an older open one to 100 C.E. as before', () => {
      add({ id: 'italy', kind: 'nation', when: secular(1861, null) });
      add({ id: 'rome', when: secular(-26, null) });
      expect(bands([ 1900, 2050 ])).toEqual([ 'italy' ]);
      expect(bands([ 50, 100 ])).toEqual([ 'rome' ]);
   });

   it('prints only the years on a band of the world, "from" for a state still there; its card says the chronology too', () => {
      const italy = add({ id: 'italy', kind: 'nation', when: secular(1861, null) });
      const zhou = add({ id: 'zhou', kind: 'dynasty', when: { ...secular(-1045, -255), alternatives: [ { ...at(-1026), chronology: 'secular', note: null } ] } as unknown as When });
      expect(bandDate(italy, 'en')).toBe('from 1861 C.E.');
      expect(bandDate(italy, 'it')).toBe('dal 1861 E.V.');
      expect(bandDate(zhou, 'en')).toBe('1046–256 B.C.E.');
      expect(regionDate(italy.when, 'it')).toBe('dal 1861 E.V. · cronologia secolare');
      expect(regionDate(zhou.when, 'en')).toContain('secular');
   });

   it('opens on phones the lands of the Bible before busier ones of the world', () => {
      const scale = scaleFor([ -700, -500 ]), lanes = laneContents(store, scale, { lanes: new Set(LANE_TYPES), regions: null });
      const event = lanes.flatMap(l => l.events).find(e => e.scope === 'bible')!, elsewhere = { ...event, scope: 'world' as const, refs: [] };
      const busy = lanes.map(l => ({ ...l, chapters: [], events: l.region.id === 'judah' ? [ elsewhere, elsewhere, elsewhere ] : l.region.id === 'babylonia' ? [ event ] : [] }));
      const collapsed = budgetCollapsed(busy, scale, 'en', { ...phone, budget: 1 });
      expect(collapsed.has('babylonia')).toBe(false);
      expect(collapsed.has('judah')).toBe(true);
   });
});
