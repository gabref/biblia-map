import { expect, it } from 'vitest';
import type { TimelineCounts } from '../contract';
import { parseSet, setEntryTotal } from './sets';

it('defaults to all unless the parameter is exactly checked', () => {
   expect(parseSet('checked')).toBe('checked');
   for (const value of [ null, undefined, 'all', 'x', 'CHECKED', ' checked' ]) expect(parseSet(value)).toBe('all');
});

it('counts entries including fulfilments and excluding the frame every set has: regions, books and chapters', () => {
   const counts: TimelineCounts = { regions: 27, places: 0, groups: 0, territories: 0, people: 3, lineages: 0,
      events: 0, journeys: 0, prophecies: 0, fulfilments: 2, books: 66, chapters: 1189, articles: 0 };
   expect(setEntryTotal(counts)).toBe(5);
});
