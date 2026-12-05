import type { SetId, TimelineCounts } from '../contract';

export function parseSet(value: string | null | undefined): SetId {
   return value === 'checked' ? 'checked' : 'all';
}

export function setEntryTotal({ books, chapters, ...entries }: TimelineCounts): number {
   return Object.values(entries).reduce((sum, count) => sum + count, 0);
}
