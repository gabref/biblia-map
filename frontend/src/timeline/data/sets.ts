import type { SetId, TimelineCounts } from '../contract';

export function parseSet(value: string | null | undefined): SetId {
   return value === 'checked' ? 'checked' : 'all';
}

/** Entries to verify: the books, chapters and regions are the frame of both sets, checked or not. */
export function setEntryTotal({ books, chapters, regions, ...entries }: TimelineCounts): number {
   return Object.values(entries).reduce((sum, count) => sum + count, 0);
}
