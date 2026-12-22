import type { Source } from '../contract';

const key = ({ cite, url }: Source) => `${cite} ${url ?? ''}`;

/** These sources, each once, without those already `listed`. */
export function newSources(sources: readonly Source[], listed: readonly Source[] = []): Source[] {
   const seen = new Set(listed.map(key));
   return sources.filter(source => !seen.has(key(source)) && seen.add(key(source)));
}
