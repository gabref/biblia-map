import type {
   Chapter, Fulfilment, Group, Journey, Lineage, Person, Place, Prophecy, Region, SetId,
   Territory, TimelineEvent, TimelineManifest,
} from '../contract';
import type { SetFile } from '../views';
import { loadSetFile, type SetFileShapes } from './loader';

export type EntryRef =
   | { kind: 'region'; row: Region } | { kind: 'place'; row: Place } | { kind: 'group'; row: Group }
   | { kind: 'territory'; row: Territory } | { kind: 'person'; row: Person } | { kind: 'lineage'; row: Lineage }
   | { kind: 'event'; row: TimelineEvent } | { kind: 'journey'; row: Journey } | { kind: 'prophecy'; row: Prophecy }
   | { kind: 'fulfilment'; row: Fulfilment; prophecy: Prophecy } | { kind: 'chapter'; row: Chapter };

export class TimelineStore {
   private tables: Partial<SetFileShapes> = {};
   private entries = new Map<string, EntryRef>();
   private listeners = new Set<() => void>();
   private revision = 0;
   constructor(readonly set: SetId, readonly manifest: TimelineManifest) {}

   get version() { return this.revision; }
   subscribe = (listener: () => void) => {
      this.listeners.add(listener);
      return () => { this.listeners.delete(listener); };
   };

   private async loadOne<F extends SetFile>(file: F): Promise<void> {
      if (this.has(file)) return;
      const table = await loadSetFile(this.set, file);
      if (this.has(file)) return;
      this.tables[file] = table;
      const add = (entry: EntryRef) => this.entries.set(entry.row.id, entry);
      if ('regions' in table) {
         table.regions.forEach(row => add({ kind: 'region', row }));
         table.groups.forEach(row => add({ kind: 'group', row }));
         table.places.forEach(row => add({ kind: 'place', row }));
         table.lineages.forEach(row => add({ kind: 'lineage', row }));
      } else if ('chapters' in table) table.chapters.forEach(row => add({ kind: 'chapter', row }));
      else if ('events' in table) table.events.forEach(row => add({ kind: 'event', row }));
      else if ('people' in table) table.people.forEach(row => add({ kind: 'person', row }));
      else if ('journeys' in table) table.journeys.forEach(row => add({ kind: 'journey', row }));
      else if ('territories' in table) table.territories.forEach(row => add({ kind: 'territory', row }));
      else if ('prophecies' in table) {
         for (const prophecy of table.prophecies) {
            add({ kind: 'prophecy', row: prophecy });
            prophecy.fulfilments.forEach(row => add({ kind: 'fulfilment', row, prophecy }));
         }
      }
      this.revision++;
      this.listeners.forEach(listener => listener());
   }

   async load(files: readonly SetFile[]): Promise<void> {
      await Promise.all(files.map(file => this.loadOne(file)));
   }
   has(file: SetFile) { return this.tables[file] !== undefined; }
   core() {
      const core = this.tables['core.json'];
      if (!core) throw new Error('timeline: core.json has not been loaded');
      return core;
   }
   chapters() { return this.tables['chapters.json']?.chapters ?? []; }
   prophecies() { return this.tables['prophecies.json']?.prophecies ?? []; }
   territories() { return this.tables['territories.json']?.territories ?? []; }
   journeys() { return this.tables['journeys.json']?.journeys ?? []; }
   researchIndex() { return this.tables['research/index.json'] ?? null; }
   people() { return (this.tables['people.json']?.people ?? []).concat(this.tables['people-minor.json']?.people ?? []); }
   events() { return (this.tables['events.json']?.events ?? []).concat(this.tables['events-minor.json']?.events ?? []); }
   eras() {
      function start(event: TimelineEvent) {
         const when = event.when;
         return ('from' in when ? when.from?.lo : when.lo) ?? -Infinity;
      }
      return this.events().filter(event => event.kind === 'era').sort((a, b) => start(a) - start(b));
   }
   book(n: number) { return this.tables['core.json']?.books.find(book => book.book === n); }
   private currentId(id: string) {
      const redirects = this.tables['core.json']?.redirects;
      return redirects && Object.hasOwn(redirects, id) ? redirects[id] : id;
   }
   get(id: string) { return this.entries.get(this.currentId(id)) ?? null; }
   async resolve(id: string): Promise<EntryRef | null> {
      const current = this.currentId(id);
      const entry = this.entries.get(current);
      if (entry) return entry;
      const minor = this.tables['core.json']?.minor;
      for (const kind of [ 'people', 'events' ] as const) {
         if (minor?.[kind].includes(current)) {
            await this.ensureMinor(kind);
            return this.get(current);
         }
      }
      return null;
   }
   ensureMinor(kind: 'people' | 'events') { return this.loadOne(`${kind}-minor.json`); }
}

const stores = new Map<string, TimelineStore>();
export function getTimelineStore(set: SetId, manifest: TimelineManifest): TimelineStore {
   const key = `${set}/${manifest.sets[set].dataHash}`;
   let store = stores.get(key);
   if (!store) {
      store = new TimelineStore(set, manifest);
      stores.set(key, store);
   }
   return store;
}
