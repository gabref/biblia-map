import type { TimelineEvent } from './contract';
import { whenMid } from './format/dates';
import { importanceRank } from './person';
import { MAIN_BOUNDS } from './scale/timeScale';

type Weighed = Pick<TimelineEvent, 'importance' | 'scope' | 'refs'>;
/** Something written: a copy of the Bible, a translation, an ancient author, an inscription. A find is an event of its own time. */
export const isText = ({ textKind }: Pick<TimelineEvent, 'textKind'>) => !!textKind && textKind !== 'find';
/** World history the Bible does not tell. */
export const elsewhere = ({ scope, refs }: Weighed) => scope === 'world' && !refs.length;
/** Who gets the room there is: by importance, and what the Bible tells before what happened elsewhere meanwhile. */
export const byWeight = (a: Weighed, b: Weighed) =>
   importanceRank[a.importance] - importanceRank[b.importance] || Number(elsewhere(a)) - Number(elsewhere(b));

const OUR_TIME = 1870;
/**
 * World history on a chart that shortens the years after the Bible's time (Main, the spiral): none in the long break, and
 * in our time only what everyone knows. Regions gives those years their full length and shows it all.
 */
export function onShortAxis(event: TimelineEvent): boolean {
   const year = whenMid(event.when) ?? 0;
   return event.scope === 'bible' || year <= MAIN_BOUNDS[1] || (event.importance === 'major' && year >= OUR_TIME);
}
