const ID_PATTERN = /^c_[a-z0-9]{10}$/;
const CHUNK_SIZE = 100;
const CACHE_MS = 600_000;
const TIMEOUT_MS = 10_000;

type Names = Record<string, string>;
type Cache = Map<string, { name: string | undefined; expiresAt: number; seq: number }>;
type Lookup = { ids: string[]; resolve: (names: Names) => void };

let cache: Cache = new Map();
let queue: Lookup[] = [];
type Chunk = { ids: string[]; seq: number; request: Promise<Names> };
let requestSeq = 0;
let inFlight = new Map<string, Chunk>();
let timer: ReturnType<typeof setTimeout> | undefined;

function namesFor(ids: string[], entries: Cache): Names {
   const names: Names = {};
   for (const id of ids) {
      const name = entries.get(id)?.name;
      if (name !== undefined) names[id] = name;
   }
   return names;
}

function isFresh(entries: Cache, id: string, now: number): boolean {
   return (entries.get(id)?.expiresAt ?? -Infinity) > now;
}

async function fetchNames(ids: string[]): Promise<Names> {
   const controller = new AbortController();
   let timeout: ReturnType<typeof setTimeout> | undefined;
   // The deadline covers the headers and the body; racing it also ends a fetch that ignores the signal.
   const deadline = new Promise<never>((_, reject) => {
      timeout = setTimeout(() => {
         controller.abort();
         reject(new Error('Contributor lookup timed out'));
      }, TIMEOUT_MS);
   });
   const lookup = async (): Promise<Names> => {
      const response = await fetch(`/api/contributors?ids=${ids.join(',')}`, { credentials: 'omit', signal: controller.signal });
      if (!response.ok) throw new Error('Contributor lookup failed');
      const data: unknown = await response.json();
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid contributor response');

      const names: Names = {};
      for (const id of ids) {
         if (!Object.hasOwn(data, id)) continue;
         const name = (data as Record<string, unknown>)[id];
         if (typeof name !== 'string') throw new Error('Invalid contributor name');
         names[id] = name;
      }
      return names;
   };
   const work = lookup();
   work.catch(() => undefined);
   try {
      return await Promise.race([ work, deadline ]);
   } finally {
      clearTimeout(timeout);
   }
}

function requestChunk(ids: string[], pending: Map<string, Chunk>): Chunk {
   const chunk: Chunk = { ids, seq: ++requestSeq, request: undefined as unknown as Promise<Names> };
   chunk.request = fetchNames(ids).finally(() => {
      for (const id of ids) if (pending.get(id) === chunk) pending.delete(id);
   });
   for (const id of ids) pending.set(id, chunk);
   return chunk;
}

async function flushQueue(): Promise<void> {
   const batch = queue;
   const entries = cache;
   const pending = inFlight;
   queue = [];
   timer = undefined;

   const now = Date.now();
   const wanted = [ ...new Set(batch.flatMap(({ ids }) => ids)) ].filter(id => !isFresh(entries, id, now)).sort();
   // An ID that is already being fetched is not requested again: wait for that request instead.
   const missing = wanted.filter(id => !pending.has(id));
   const chunks = new Set<Chunk>(wanted.flatMap(id => pending.get(id) ?? []));

   for (let i = 0; i < missing.length; i += CHUNK_SIZE) {
      chunks.add(requestChunk(missing.slice(i, i + CHUNK_SIZE), pending));
   }

   try {
      const results = await Promise.all([ ...chunks ].map(async ({ ids, seq, request }) => ({ ids, seq, names: await request })));
      // Cache only once every request this flush depends on has succeeded.
      const expiresAt = Date.now() + CACHE_MS;
      for (const { ids, seq, names } of results) {
         // A successful response may omit an ID. Cache that miss for the same time as a name.
         // A newer request may have cached the ID while this flush waited on a sibling chunk: keep the newer answer.
         for (const id of ids) if ((entries.get(id)?.seq ?? 0) < seq) entries.set(id, { name: names[id], expiresAt, seq });
      }
      for (const lookup of batch) lookup.resolve(namesFor(lookup.ids, entries));
   } catch {
      for (const lookup of batch) lookup.resolve({});
   }
}

export function loadContributorNames(ids: readonly string[]): Promise<Names> {
   const valid = [ ...new Set(ids.filter(id => ID_PATTERN.test(id))) ];
   const now = Date.now();
   if (valid.every(id => isFresh(cache, id, now))) return Promise.resolve(namesFor(valid, cache));

   return new Promise(resolve => {
      queue.push({ ids: valid, resolve });
      // Flush on a timer so calls from promise continuations in this turn can join the batch.
      timer ??= setTimeout(() => void flushQueue(), 0);
   });
}

export function resetContributorCache(): void {
   clearTimeout(timer);
   timer = undefined;
   for (const lookup of queue) lookup.resolve({});
   queue = [];
   // In-flight requests can finish, but they cannot populate the replacement cache.
   cache = new Map();
   inFlight = new Map();
}
