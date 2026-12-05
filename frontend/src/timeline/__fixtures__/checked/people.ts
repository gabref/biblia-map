import type { TimelinePeopleFile } from '../../contract';
import { people as all } from '../all/people';

export const people: TimelinePeopleFile = {
   people: all.people.filter((p) => p.review === 'checked').map((p) => ({ ...p, groups: [], relations: [], unverifiedLinks: 2 })),
};
export const minorPeople: TimelinePeopleFile = { people: [] };
