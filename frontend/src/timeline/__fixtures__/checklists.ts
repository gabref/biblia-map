import type { ChecklistCounts, ChecklistItem, ChecklistList, ChecklistsFile } from '../contract';
import { name } from './all/core';

function item(id: string, en: string, it: string, extra: Partial<ChecklistItem> = {}): ChecklistItem {
   return { id, name: name(en, it), kind: null, firstRef: [], otherRefs: [], what: null, needsCheck: false,
      entry: null, entryKind: null, status: 'todo', ...extra };
}

function counts(items: ChecklistItem[]): ChecklistCounts {
   const result = { total: items.length, pending: 0, checked: 0, todo: 0 };
   for (const item of items) result[item.status] += 1;
   return result;
}

function list(list: string, items: ChecklistItem[]): ChecklistList {
   return { list, items, counts: counts(items) };
}

const lists = [
   list('events', [
      item('fall-of-jerusalem', 'Fall of Jerusalem', 'Caduta di Gerusalemme', { status: 'pending', entry: 'fall-of-jerusalem', entryKind: 'event' }),
      item('flood', 'Flood', 'Diluvio'),
      item('why-607', 'Why 607?', 'Perché il 607?', { status: 'checked', entry: 'seventy-years', entryKind: 'article', reviewedBy: 'owner' }),
   ]),
   list('people', [
      item('abraham', 'Abraham', 'Abraamo', { status: 'pending', entry: 'abraham', entryKind: 'person' }),
      item('jeremiah', 'Jeremiah', 'Geremia', { status: 'checked', entry: 'jeremiah', entryKind: 'person', reviewedBy: 'owner' }),
      item('obed', 'Obed', 'Obed', { status: 'pending', entry: 'obed', entryKind: 'person' }),
      item('eve', 'Eve', 'Eva'),
      item('satan', 'Satan', 'Satana', { needsCheck: true }),
   ]),
   list('places', [
      item('jerusalem', 'Jerusalem', 'Gerusalemme', { status: 'checked', entry: 'jerusalem', entryKind: 'place', reviewedBy: 'owner' }),
      item('ur', 'Ur', 'Ur', { status: 'pending', entry: 'ur', entryKind: 'place' }),
      item('nineveh', 'Nineveh', 'Ninive'),
   ]),
   list('prayers', [
      item('hannahs-prayer', 'Hannah’s prayer', 'Preghiera di Anna'),
      item('jonahs-prayer', 'Jonah’s prayer', 'Preghiera di Giona'),
   ]),
   list('prophecies', [
      item('seventy-years', 'Seventy years', 'Settanta anni', { status: 'pending', entry: 'seventy-years', entryKind: 'prophecy' }),
      item('statue-dream', 'The statue dream', 'Il sogno della statua', { status: 'pending', entry: 'statue-dream', entryKind: 'prophecy' }),
   ]),
];

export const checklists: ChecklistsFile = { lists, counts: counts(lists.flatMap((list) => list.items)) };
