import { afterEach, expect, it, vi } from 'vitest';
import { mockTimelineFetch } from '../../../timeline/__fixtures__/testing';
import { clearTimelineCache, loadTimelineManifest } from '../../../timeline/data/loader';
import { getTimelineStore } from '../../../timeline/data/store';
import { textWidth } from '../../../timeline/scale/packing';
import { FIRST_FILES } from '../../../timeline/views';
import { budgetCollapsed, chartLayout, drawnYears, GUTTER, laneContents, LANE_TYPES, periodBounds, regionEras, regionScale, selectFamilies, type PeriodMark, type Row } from './regionsLayout';

// The compiled data the app ships: 2,862 people, 13 lanes that are full in the wide views.
const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');
const files = Object.fromEntries([ 'manifest', ...[ 'core', 'people', 'people-minor', 'events', 'events-minor', 'chapters' ].map(name => 'all/' + name) ]
   .map(name => [ name + '.json', JSON.parse(readFileSync(`public/generated/timeline/${name}.json`, 'utf8')) as unknown ]));

afterEach(() => vi.restoreAllMocks());

type Mark = PeriodMark | Row['events'][number];
type Box = [ left: number, right: number, top: number, bottom: number ];
const marksOf = (row: Row): Mark[] => [ ...row.kings, ...row.periods, ...row.events ];
const keyOf = (mark: Mark) => 'event' in mark ? mark.event.id : mark.person.id + ':' + mark.index;
const barOf = (mark: Mark) => ('event' in mark ? [ mark.x, mark.y ] : [ mark.x1, mark.x2, mark.y ]).join(' ');
const nameOf = (mark: Mark) => 'event' in mark ? mark.label : [ mark.label, mark.labelX, mark.labelY ].join(' ');
/** The boxes of a mark: its name in bold, its bar with the longest fades. */
function nameBox(mark: Mark): Box {
   const width = textWidth(mark.label, 11, 700);
   const [ x, y ] = 'event' in mark ? [ mark.x + 7, mark.y + 4 ] : [ mark.labelX - (mark.inside === false ? width / 2 : 0), mark.labelY ];
   return [ x, x + width, y - 9, y + 2 ];
}
const barBox = (mark: PeriodMark): Box => [ mark.x1 - 20, Math.max(mark.x2, mark.x1 + 3) + 20, mark.y - 4, mark.y + 4 ];
const cross = (a: Box, b: Box, gap = 0) => a[0] < b[1] + gap && b[0] < a[1] + gap && a[2] < b[3] && b[2] < a[3];

it.each([
   [ 'the full view', null, 1110, false ], [ '1101 to 901 B.C.E.', [ -1100, -900 ], 1110, false ], [ '701 to 501 B.C.E.', [ -700, -500 ], 1110, false ],
   [ '51 B.C.E. to 50 C.E.', [ -50, 50 ], 1110, false ], [ 'the full view, 848 px', null, 848, false ], [ 'the full view on a phone', null, 1110, true ],
] as Array<[ string, [ number, number ] | null, number, boolean ]>)('whoever is selected, every mark keeps its place and the person has a name (%s)', async (_name, window, viewWidth, touch) => {
   clearTimelineCache();
   mockTimelineFetch({ override: files });
   const store = getTimelineStore('all', await loadTimelineManifest());
   await store.load([ ...FIRST_FILES.regions, 'people-minor.json', 'events-minor.json' ]);
   const scale = regionScale(store.core().axis, regionEras(store), window, GUTTER, viewWidth - GUTTER - 14), [ from, to ] = drawnYears(scale);
   const lanes = new Set(LANE_TYPES), contents = laneContents(store, scale, { lanes, regions: null });
   const geometry = { chartWidth: viewWidth, viewWidth, touch };
   const families = chartLayout(contents, scale, touch ? budgetCollapsed(contents, scale, 'en', geometry) : new Set(), 'en', geometry);
   let names = 0, hidden = 0;
   const wrong: string[] = [];
   for (const person of store.people()) {
      const regions = person.periods.flatMap((period, i) => {
         const bounds = periodBounds(person, i);
         return bounds && bounds.lo <= to && bounds.hi >= from ? [ period.regions[0] ?? person.region ?? '' ] : [];
      });
      let gaveWay = 0;
      const lit = selectFamilies(families, person, scale, 'en', lanes);
      for (const [ f, family ] of families.entries()) lit[f].rows.forEach((row, i) => {
         const rest = family.rows[i], say = (what: string) => wrong.push(`${person.id}, ${row.lane.region.id}: ${what}`);
         const own = [ ...row.kings, ...row.periods ].filter(mark => mark.person === person), added = own.filter(mark => mark.added);
         if (regions.some(id => family.rowOf.get(id) === rest) && !(row.strip ? row.underlines?.length : own.some(mark => mark.label))) say('not named');
         if (row === rest) return;
         names += added.length;
         if (row.y !== rest.y || row.height !== rest.height) say('the lane moved');
         const now = new Map(marksOf(row).map(mark => [ keyOf(mark), mark ]));
         for (const mark of marksOf(rest)) {
            const next = now.get(keyOf(mark));
            if (!next || barOf(next) !== barOf(mark)) say(`${keyOf(mark)} is not where it was`);
            else if (nameOf(next) === nameOf(mark) || !mark.label && added.includes(next as PeriodMark)) continue;
            // A name may be hidden, and only by the one that lies on it.
            else if (!next.label && added.some(a => cross(nameBox(mark), nameBox(a), 2) || cross(nameBox(mark), barBox(a), 2))) gaveWay++;
            else say(`the name of ${keyOf(mark)} changed`);
         }
         for (const mark of added) for (const other of marksOf(row)) {
            if (other !== mark && other.label && cross(nameBox(mark), nameBox(other))) say(`${mark.label} lies on ${other.label}`);
         }
      });
      // A line joins two periods in a row, one lane to the other, also where the selection added a bar.
      const bars = lit.flatMap(({ rows }) => rows.flatMap(row => [ ...row.kings, ...row.periods ].filter(mark => mark.person === person)
         .map(({ index }) => ({ index, lane: row.lane }))));
      const joined = bars.filter(bar => bars.some(from => from.index === bar.index - 1 && from.lane !== bar.lane)).map(bar => bar.index);
      const lines = new Set(lit.flatMap(({ connections }) => connections.filter(line => line.person === person).map(line => line.index)));
      if (lines.size !== joined.length || !joined.every(index => lines.has(index))) wrong.push(`${person.id} has lines ${[ ...lines ]}, not ${joined}`);
      // This limit and the last one are about today's data: when research fills a lane, look at the case before raising them.
      if (gaveWay > 2) wrong.push(`${person.id} hides ${gaveWay} names`);
      hidden += gaveWay;
   }
   expect(wrong).toEqual([]);
   // Most added names find free room.
   expect(names).toBeGreaterThan(20);
   expect(hidden).toBeLessThan(names / 5);
}, 60_000);
