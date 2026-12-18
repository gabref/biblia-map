import type { Person } from './contract';

export const importanceRank = { major: 0, normal: 1, minor: 2 };
export const onTimeline = (person: Person) => !!(person.born || person.died || person.periods.length);
