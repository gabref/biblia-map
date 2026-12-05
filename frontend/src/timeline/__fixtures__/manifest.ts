import type { FileRef, SetId, SetManifest, TimelineManifest, TimelinePassagesFile } from '../contract';
import { fnv1a32, passageBucket } from '../data/fnv';
import { core } from './all/core';
import { events, minorEvents } from './all/events';
import { people, minorPeople } from './all/people';
import { chapters } from './all/chapters';
import { journeys } from './all/journeys';
import { passages } from './all/passages';
import { prophecies } from './all/prophecies';
import { research, bodies } from './all/research';
import { territories } from './all/territories';
import { core as checkedCore } from './checked/core';
import { events as checkedEvents, minorEvents as checkedMinorEvents } from './checked/events';
import { people as checkedPeople, minorPeople as checkedMinorPeople } from './checked/people';
import { chapters as checkedChapters } from './checked/chapters';
import { journeys as checkedJourneys } from './checked/journeys';
import { passages as checkedPassages } from './checked/passages';
import { prophecies as checkedProphecies } from './checked/prophecies';
import { research as checkedResearch, bodies as checkedBodies } from './checked/research';
import { territories as checkedTerritories } from './checked/territories';

const all = { core, chapters, events, minorEvents, people, minorPeople, journeys, passages, prophecies, research, bodies, territories };
const checked: typeof all = {
   core: checkedCore, chapters: checkedChapters, events: checkedEvents, minorEvents: checkedMinorEvents,
   people: checkedPeople, minorPeople: checkedMinorPeople, journeys: checkedJourneys, passages: checkedPassages,
   prophecies: checkedProphecies, research: checkedResearch, bodies: checkedBodies, territories: checkedTerritories,
};

const bucketCount = 32;

function fileRef(path: string): FileRef {
   return { hash: 'f1x7' + fnv1a32(path).toString(16).padStart(12, '0'), bytes: 0 };
}

function assemble(set: SetId, data: typeof all): { manifest: SetManifest; files: Record<string, unknown> } {
   const files: Record<string, unknown> = {
      'core.json': data.core, 'chapters.json': data.chapters, 'events.json': data.events, 'events-minor.json': data.minorEvents,
      'people.json': data.people, 'people-minor.json': data.minorPeople, 'prophecies.json': data.prophecies,
      'journeys.json': data.journeys, 'territories.json': data.territories, 'research/index.json': data.research,
   };
   const buckets: TimelinePassagesFile[] = Array.from({ length: bucketCount }, () => ({ byEntry: {} }));
   for (const [ id, passages ] of Object.entries(data.passages.byEntry)) {
      buckets[parseInt(passageBucket(id, bucketCount), 16)].byEntry[id] = passages;
   }
   buckets.forEach((bucket, n) => { files[`passages/${n.toString(16).padStart(2, '0')}.json`] = bucket; });
   const manifest: SetManifest = {
      dataHash: fileRef(set).hash,
      counts: {
         regions: data.core.regions.length, places: data.core.places.length, groups: data.core.groups.length,
         books: data.core.books.length, lineages: data.core.lineages.length, chapters: data.chapters.chapters.length,
         events: data.events.events.length + data.minorEvents.events.length, people: data.people.people.length + data.minorPeople.people.length,
         journeys: data.journeys.journeys.length, territories: data.territories.territories.length, articles: data.research.articles.length,
         prophecies: data.prophecies.prophecies.length, fulfilments: data.prophecies.prophecies.reduce((n, p) => n + p.fulfilments.length, 0),
      },
      files: Object.fromEntries(Object.keys(files).sort().map((path) => [ path, fileRef(`${set}/${path}`) ])),
   };
   // Bodies get their hashes from the research index, outside the manifest file list.
   for (const body of data.bodies) files[`research/${body.id}.${body.lang}.json`] = body;
   return { manifest, files: Object.fromEntries(Object.entries(files).map(([ path, file ]) => [ `${set}/${path}`, file ])) };
}

const allSet = assemble('all', all);
const checkedSet = assemble('checked', checked);

export const setFiles = { ...allSet.files, ...checkedSet.files };
export const manifest: TimelineManifest = {
   format: 'bibliamap-timeline', version: 3, languages: [ 'en', 'it', 'pt' ], passageBuckets: bucketCount, defaultSet: 'all',
   sets: { all: allSet.manifest, checked: checkedSet.manifest }, checklists: fileRef('checklists.json'),
};
