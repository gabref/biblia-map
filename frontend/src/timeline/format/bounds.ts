import type { Person, TimelineEvent, When } from '../contract';
import { isSpan, whenBounds } from './dates';

/**
 * The years a dated thing covers on the charts (R2-1): only known years, never "for ever". Shared by the Regions view's
 * bars and the Map's scene, so both put a person in the same place in the same year (Astra finding 1).
 */

/** Known years of a period: `openStart` / `openEnd` say the side fell back to the known bound itself. */
export interface Bounds { lo: number; hi: number; openStart: boolean; openEnd: boolean }

/** The known start of a date: a span's `from` (its earliest bound), or an instant's bound. */
export function startOf(when: When | null): number | null {
   if (!when) return null;
   if (isSpan(when)) return when.from ? when.from.lo ?? when.from.hi : null;
   return when.lo ?? when.hi;
}
/** The known end of a date: a span's `to` (its latest bound), or an instant's bound (one bound serves both sides). */
export function endOf(when: When | null): number | null {
   if (!when) return null;
   if (isSpan(when)) return when.to ? when.to.hi ?? when.to.lo : null;
   return when.hi ?? when.lo;
}

/**
 * The known years of a date on its own (an event): an unknown side is the known one, so "after 1467 B.C.E." is 1467
 * and a span with no end is its first year. Nothing known: null.
 */
export function knownBounds(when: When | null): { lo: number; hi: number } | null {
   const lo = startOf(when), hi = endOf(when);
   if (lo === null && hi === null) return null;
   return { lo: lo ?? hi!, hi: hi ?? lo! };
}

/**
 * The eras a full view is weighted by (`createTimeScale`): the ones with both ends known. One that ends "after 443 B.C.E."
 * is drawn as far as that year, but gives the axis no step of its own.
 */
export function eraSpans(eras: ReadonlyArray<Pick<TimelineEvent, 'when'>>): Array<{ lo: number; hi: number }> {
   return eras.flatMap(({ when }) => {
      const { lo, hi } = whenBounds(when);
      return lo === null || hi === null ? [] : [ { lo, hi } ];
   });
}

/**
 * The years a person can be on a chart: from the earliest possible birth to the latest possible death. An unknown side
 * has no limit, and so has the open side of a "before" birth or an "after" death (born before 1107 B.C.E. can be any
 * earlier year); their periods still bound them.
 */
export function lifeBounds(person: Pick<Person, 'born' | 'died'>): { lo: number; hi: number } {
   return { lo: person.born?.lo ?? -Infinity, hi: person.died?.hi ?? Infinity };
}

/** All the known years of a person, with what they did: null when none is known. */
export function activityBounds(person: Person): { lo: number; hi: number } | null {
   const years = [ person.born, person.died, ...person.periods.map(p => p.when) ]
      .flatMap(when => Object.values(whenBounds(when))).filter((y): y is number => y !== null);
   if (!years.length) return null;
   return { lo: person.born?.lo ?? Math.min(...years), hi: person.died?.hi ?? Math.max(...years) };
}

/**
 * The bounds of one period of a person (R2-1). A known side is the date's own bound. An open end takes the person's
 * death or the start of the next period, whichever is nearer (each only when it lies after the known start); an open
 * start the birth or the end of the previous period, the nearer one; else the known bound itself. Both sides unknown:
 * null (not drawn).
 * Only numbers already in the data are compared; nothing is invented.
 */
export function periodBounds(person: Person, index: number): Bounds | null {
   const when = person.periods[index]?.when ?? null;
   let lo = startOf(when), hi = endOf(when);
   if (lo === null && hi === null) return null;
   let openStart = false, openEnd = false;
   if (hi === null) {
      const from = lo!;
      const died = person.died ? person.died.hi ?? person.died.lo : null;
      const next = startOf(person.periods[index + 1]?.when ?? null);
      // The nearer of the two wins: a period does not run on past the start of the next one.
      const ends = [ died, next ].filter((year): year is number => year !== null && year >= from);
      if (ends.length) hi = Math.min(...ends);
      else { hi = from; openEnd = true; }
   }
   if (lo === null) {
      const to = hi;
      const born = person.born ? person.born.lo ?? person.born.hi : null;
      const previous = endOf(person.periods[index - 1]?.when ?? null);
      const starts = [ born, previous ].filter((year): year is number => year !== null && year <= to);
      if (starts.length) lo = Math.max(...starts);
      else { lo = to; openStart = true; }
   }
   return { lo, hi, openStart, openEnd };
}
