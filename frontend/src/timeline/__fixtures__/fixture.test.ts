import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ResearchIndex, SetId, TimelinePassagesFile } from '../contract';
import { passageBucket } from '../data/fnv';
import { clearTimelineCache, loadPassages, loadSetFile } from '../data/loader';
import { checklists, fixtureFiles, manifest } from './index';
import { mockTimelineFetch } from './testing';

it('serves every file and body listed in both sets, including empty buckets', () => {
   for (const set of [ 'all', 'checked' ] as const) {
      const paths = Object.keys(manifest.sets[set].files);
      expect(paths.filter((p) => p.startsWith('passages/'))).toHaveLength(32);
      for (const path of paths) expect(fixtureFiles[`${set}/${path}`]).toBeDefined();
      const index = fixtureFiles[`${set}/research/index.json`] as ResearchIndex;
      for (const article of index.articles) {
         for (const lang of Object.keys(article.bodies)) {
            expect(fixtureFiles[`${set}/research/${article.id}.${lang}.json`]).toMatchObject({ id: article.id, lang });
         }
      }
   }
   expect(fixtureFiles['checklists.json']).toEqual(checklists);
});

it('puts each passage key in its own bucket', () => {
   for (const [ path, file ] of Object.entries(fixtureFiles).filter(([ p ]) => p.includes('/passages/'))) {
      for (const id of Object.keys((file as TimelinePassagesFile).byEntry)) {
         expect(path.endsWith(`${passageBucket(id, 32)}.json`)).toBe(true);
      }
   }
});

function entryIds(set: SetId): Set<string> {
   const ids = new Set<string>();
   function collect(row: { id?: string; fulfilments?: { id: string }[] }): void {
      if (row.id) ids.add(row.id);
      row.fulfilments?.forEach(collect);
   }
   for (const [ path, file ] of Object.entries(fixtureFiles)) {
      if (!path.startsWith(set + '/') || path.includes('/research/') || path.includes('/passages/')) continue;
      for (const rows of Object.values(file as Record<string, unknown>)) {
         if (Array.isArray(rows)) rows.forEach(collect);
      }
   }
   return ids;
}

describe('fixture links through the loader', () => {
   beforeEach(() => {
      clearTimelineCache();
      mockTimelineFetch();
   });
   afterEach(() => vi.restoreAllMocks());

   it('follows Jeremiah 25 to the fall of Jerusalem and back through its passages', async () => {
      const { chapters } = await loadSetFile('all', 'chapters.json');
      const chapter = chapters.find((c) => c.id === 'jeremiah-25')!;
      const ref = chapter.refersTo?.find((r) => r.target === 'event' && r.event === 'fall-of-jerusalem');
      assert(ref?.target === 'event');
      expect(ref.prophecy).toBe('seventy-years');

      const { prophecies } = await loadSetFile('all', 'prophecies.json');
      const prophecy = prophecies.find((p) => p.id === ref.prophecy)!;
      expect(prophecy.chapters).toContain(chapter.id);
      const fulfilment = prophecy.fulfilments.find((f) => f.event === ref.event);
      const { events } = await loadSetFile('all', 'events.json');
      const event = events.find((e) => e.id === ref.event)!;
      expect(ref.at).toEqual(event.when);
      expect(fulfilment).toMatchObject({
         id: 'seventy-years-desolation', when: event.when, regions: event.regions, places: event.places,
      });

      const rows = await loadPassages('all', event.id);
      expect(rows).toContainEqual(expect.objectContaining({
         from: 'prophecy', mode: 'foretells', prophecy: prophecy.id, fulfilment: fulfilment!.id, refs: prophecy.refs,
      }));
      expect(rows).toContainEqual(expect.objectContaining({
         from: 'refersTo', mode: ref.mode, chapter: chapter.id, refs: [ [ 24025000, 24025000 ] ],
      }));
   });

   it('keeps only the surviving Jeremiah 25 writer link in checked passages', async () => {
      const { chapters } = await loadSetFile('checked', 'chapters.json');
      expect(chapters.find((c) => c.id === 'jeremiah-25')).toMatchObject({
         writers: [ 'jeremiah' ], refersTo: [], prophecies: [],
      });
      expect(await loadPassages('checked', 'fall-of-jerusalem')).toEqual([]);
      expect(await loadPassages('checked', 'jeremiah')).toContainEqual(expect.objectContaining({
         from: 'writer', mode: 'wrote', refs: [ [ 24025000, 24025000 ] ],
      }));
   });

   it.each([
      [ 'abraham', { from: 'refersTo', mode: 'narrates', chapter: 'genesis-12', refs: [ [ 1012000, 1012000 ] ] } ],
      [ 'daniel', { from: 'writer', mode: 'wrote', chapter: null, refs: [ [ 27002000, 27002000 ] ] } ],
   ] as const)('loads the chapter passage for %s', async (id, row) => {
      expect(await loadPassages('all', id)).toContainEqual(expect.objectContaining(row));
      expect(await loadPassages('checked', id)).toEqual([]);
   });

   it('dates the literal statue fulfilment on or after the prophecy and the type before it', async () => {
      const { prophecies } = await loadSetFile('all', 'prophecies.json');
      const { spoken, fulfilments } = prophecies.find((p) => p.id === 'statue-dream')!;
      assert(spoken && 'lo' in spoken && spoken.lo !== null);
      const literal = fulfilments.find((f) => f.id === 'statue-babylon')!;
      expect(literal).toMatchObject({ kind: 'literal', beforeWriting: false });
      assert(literal.when && 'lo' in literal.when);
      expect(literal.when.lo).toBeGreaterThanOrEqual(spoken.lo);
      const type = fulfilments.find((f) => f.id === 'statue-type')!;
      expect(type).toMatchObject({ kind: 'type', beforeWriting: true });
      assert(type.when && 'hi' in type.when);
      expect(type.when.hi).toBeLessThan(spoken.lo);
   });
});

it('keeps checked links inside the checked set, including article body entry links', () => {
   const checked = entryIds('checked');
   // Article ids have their own namespace (seventy-years also names a pending prophecy).
   const linkFields = new Set([
      'parent', 'top', 'region', 'regions', 'group', 'groups', 'places', 'territories', 'writers', 'prophecies',
      'person', 'people', 'events', 'spouses', 'lineages', 'journey', 'of', 'event', 'prophecy', 'fulfilment',
      'partOf', 'parts', 'extends', 'extendedBy', 'within', 'divisions', 'path', 'through', 'from', 'to', 'stops', 'via', 'by', 'chapter',
   ]);
   function expectEntry(id: string): void {
      expect(checked.has(id), id).toBe(true);
   }

   function check(value: unknown, key = ''): void {
      if (typeof value === 'string' && linkFields.has(key)) {
         expectEntry(value);
      } else if (Array.isArray(value)) {
         value.forEach((v) => check(v, key));
      } else if (value && typeof value === 'object') {
         if ('type' in value && value.type === 'entry' && 'id' in value) expectEntry(String(value.id));
         for (const [ field, child ] of Object.entries(value)) {
            if (field === 'redirects') Object.values(child as Record<string, string>).forEach(expectEntry);
            else if (field === 'from' && 'mode' in value) continue; // Passage origin is an enum.
            else check(child, field);
         }
      }
   }
   for (const [ path, file ] of Object.entries(fixtureFiles)) {
      if (!path.startsWith('checked/')) continue;
      if (path.endsWith('/research/index.json')) {
         const index = file as ResearchIndex;
         index.articles.forEach((article) => article.about.forEach(expectEntry));
         Object.keys(index.entries).forEach(expectEntry);
         Object.keys(index.byEntry).forEach(expectEntry);
         for (const ids of Object.values(index.byEntry)) {
            for (const id of ids) expect(index.articles.some((a) => a.id === id)).toBe(true);
         }
      } else if (path.includes('/research/')) {
         check((file as { blocks: unknown }).blocks);
      } else {
         check(file);
         if (path.includes('/passages/')) Object.keys((file as TimelinePassagesFile).byEntry).forEach(expectEntry);
      }
   }
   expect(fixtureFiles['checked/chapters.json']).toMatchObject({
      chapters: expect.arrayContaining([ expect.objectContaining({ id: 'jeremiah-25', refersTo: [], unverifiedLinks: 1 }) ]),
   });
});

it('counts checklist rows by effective status', () => {
   expect(checklists.lists.map((l) => l.list)).toEqual([ 'events', 'people', 'places', 'prayers', 'prophecies' ]);
   for (const list of [ ...checklists.lists, { items: checklists.lists.flatMap((l) => l.items), counts: checklists.counts } ]) {
      expect(list.counts.total).toBe(list.items.length);
      for (const status of [ 'todo', 'pending', 'checked' ] as const) {
         expect(list.counts[status]).toBe(list.items.filter((item) => item.status === status).length);
      }
   }
});
