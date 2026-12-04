import type {
   ArticleBody, ArticleSummary, ChecklistsFile, FileRef, Lang, Passage, ResearchIndex, SetId,
   TimelineChaptersFile, TimelineCore, TimelineEventsFile, TimelineJourneysFile, TimelineManifest,
   TimelinePassagesFile, TimelinePeopleFile, TimelinePropheciesFile, TimelineTerritoriesFile,
} from '../contract';
import type { SetFile } from '../views';
import { passageBucket } from './fnv';

export const TIMELINE_BASE = '/generated/timeline';
export class TimelineOutOfDateError extends Error {}

export interface SetFileShapes {
   'core.json': TimelineCore;
   'chapters.json': TimelineChaptersFile;
   'events.json': TimelineEventsFile;
   'events-minor.json': TimelineEventsFile;
   'people.json': TimelinePeopleFile;
   'people-minor.json': TimelinePeopleFile;
   'prophecies.json': TimelinePropheciesFile;
   'territories.json': TimelineTerritoriesFile;
   'journeys.json': TimelineJourneysFile;
   'research/index.json': ResearchIndex;
}

const cache = new Map<string, Promise<unknown>>();

function cached<T>(url: string, load: () => Promise<T>): Promise<T> {
   const previous = cache.get(url);
   if (previous) return previous as Promise<T>;

   const request = load().catch((error: unknown) => {
      if (cache.get(url) === request) cache.delete(url);
      throw error;
   });
   cache.set(url, request);
   return request;
}

async function fetchFile<T>(url: string, path: string, options?: RequestInit): Promise<T> {
   const response = await fetch(url, options);
   if (!response.ok) throw new Error(`timeline: ${response.status} ${path}`);
   return response.json();
}

export function loadTimelineManifest(): Promise<TimelineManifest> {
   const url = `${TIMELINE_BASE}/manifest.json`;
   return cached(url, async () => {
      const manifest = await fetchFile<TimelineManifest>(url, 'manifest.json', { cache: 'no-cache' });
      if (manifest?.format !== 'bibliamap-timeline' || manifest.version !== 3 || !manifest.sets?.all || !manifest.sets.checked) {
         throw new TimelineOutOfDateError('timeline: incompatible manifest');
      }
      return manifest;
   });
}

function versionedFile<T>(path: string, ref: FileRef | undefined): Promise<T> {
   if (!ref) throw new Error(`timeline: no file reference for ${path}`);
   const url = `${TIMELINE_BASE}/${path}?v=${encodeURIComponent(ref.hash)}`;
   return cached(url, () => fetchFile<T>(url, path));
}

export async function loadSetFile<F extends SetFile>(set: SetId, file: F): Promise<SetFileShapes[F]> {
   const manifest = await loadTimelineManifest();
   return versionedFile(`${set}/${file}`, manifest.sets[set].files[file]);
}

export async function loadPassages(set: SetId, id: string): Promise<Passage[]> {
   const manifest = await loadTimelineManifest();
   const file = `passages/${passageBucket(id, manifest.passageBuckets)}.json`;
   const { byEntry } = await versionedFile<TimelinePassagesFile>(`${set}/${file}`, manifest.sets[set].files[file]);
   return Object.hasOwn(byEntry, id) ? byEntry[id] : [];
}

export async function loadArticleBody(set: SetId, summary: ArticleSummary, lang: Lang): Promise<ArticleBody> {
   await loadTimelineManifest();
   return versionedFile(`${set}/research/${summary.id}.${lang}.json`, summary.bodies[lang]);
}

export async function loadChecklists(): Promise<ChecklistsFile> {
   const manifest = await loadTimelineManifest();
   return versionedFile('checklists.json', manifest.checklists);
}

/** Tests use this to start a new page lifetime. */
export function clearTimelineCache(): void {
   cache.clear();
}
