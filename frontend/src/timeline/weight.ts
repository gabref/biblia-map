import type { TimelineEvent } from './contract';
import { whenMid } from './format/dates';
import { importanceRank } from './person';
import { SKIPPED_YEARS } from './scale/windows';

type Weighed = Pick<TimelineEvent, 'importance' | 'scope' | 'refs' | 'textKind'>;
/** Something written: a copy of the Bible, a translation, an ancient author, an inscription. A find is an event of its own time. */
export const isText = ({ textKind }: Pick<TimelineEvent, 'textKind'>) => !!textKind && textKind !== 'find';
/** World history the Bible does not tell. */
export const elsewhere = ({ scope, refs }: Weighed) => scope === 'world' && !refs.length;
/** A text everyone knows comes after all the Bible tells of its time, and before the other texts and world history. */
const weightOf = (event: Weighed) => isText(event) && event.importance === 'major' ? importanceRank.normal + 0.25
   : importanceRank[event.importance] + (elsewhere(event) || isText(event) ? 0.5 : 0);
/** Who gets the room there is: by importance, and what the Bible tells before what happened elsewhere meanwhile. */
export const byWeight = (a: Weighed, b: Weighed) => weightOf(a) - weightOf(b);

/**
 * World history on a chart that shortens the years after the Bible's time (Main, the spiral): none in the long break, and
 * in our time only what everyone knows. Regions gives those years their full length and shows it all.
 */
export function onShortAxis(event: TimelineEvent): boolean {
   const year = whenMid(event.when) ?? 0;
   return event.scope === 'bible' || year <= SKIPPED_YEARS[0] || (event.importance === 'major' && year >= SKIPPED_YEARS[1]);
}
