/**
 * Guard for the dictionary split (parts.ts): no screen may show a raw key because its part is not loaded yet.
 *
 * The shell renders with the core part only; a page registered with `withMessages(import(...), part)` in
 * routing/pageRegistry.tsx renders once its parts are in. So every message key a source file can use must be in
 * core, or in a part that every page reaching that file (through static or dynamic imports) loads. A file the
 * shell reaches, or two pages with different parts, gets core only.
 *
 * Keys are found as string (or plain backtick) literals equal to a key; literals of a namespace that are not a
 * key count as a prefix (`'ns.' + x`, or a plural base such as `plural('study.x', n)` -> `study.x.one|other`);
 * and template literals that start with a namespace (`` `timeline.view.${view}.title` `` matches all its keys).
 * Keys built from data or other runtime strings (`t(value as MessageKey)`) are out of reach by design: keep
 * such keys in core, or their namespace in the page that uses them.
 */
import { describe, expect, it } from 'vitest';

import { en } from './en';
import { CORE_KEEP, MESSAGE_PARTS, PART_PREFIXES, messagePart, type MessagePart } from './parts';

// Every app source as text, keyed by its path from src/ (e.g. `routing/pageRegistry.tsx`).
const raw = import.meta.glob<string>(
   [ '../**/*.{ts,tsx}', '!../**/*.{test,spec}.{ts,tsx}', '!../**/*.d.ts', '!../**/__fixtures__/**', '!../test/**' ],
   { query: '?raw', import: 'default', eager: true },
);
const sources = new Map(Object.entries(raw).map(([ file, source ]) => [ join('i18n', file), source ]));
const MAIN = 'main.tsx';
const REGISTRY = 'routing/pageRegistry.tsx';
const KEYS = Object.keys(en);
const NAMESPACES = new Set(KEYS.map((key) => key.slice(0, key.indexOf('.'))));

/** `dir` + a relative path, normalised (paths here are relative to src/). */
function join(dir: string, relative: string): string {
   const parts = dir === '' ? [] : dir.split('/');

   for (const piece of relative.split('/')) {
      if (piece === '..') parts.pop();
      else if (piece !== '.' && piece !== '') parts.push(piece);
   }

   return parts.join('/');
}

function dirname(file: string): string {
   return file.includes('/') ? file.slice(0, file.lastIndexOf('/')) : '';
}

function resolveImport(from: string, specifier: string): string | null {
   if (!specifier.startsWith('.')) return null;

   const base = join(dirname(from), specifier);
   const candidates = [ base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx` ];

   return candidates.find((candidate) => sources.has(candidate)) ?? null;
}

/** Static and dynamic imports (type-only imports do not load code and are skipped). */
function importsOf(file: string): { static: string[]; dynamic: string[] } {
   const source = sources.get(file) ?? '';
   const resolve = (specifiers: string[]): string[] =>
      specifiers.map((specifier) => resolveImport(file, specifier)).filter((target): target is string => target !== null);
   const staticImports = [ ...source.matchAll(/^(?:import|export)\s+(?!type\s)(?:[^'";]*?\sfrom\s+)?['"]([^'"]+)['"]/gm) ].map((match) => match[1]);
   const dynamicImports = [ ...source.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g) ].map((match) => match[1]);

   return { static: resolve(staticImports), dynamic: resolve(dynamicImports) };
}

/** Each registered page's module and the parts its loader waits for. */
function registeredPages(): Array<{ name: string; file: string; parts: MessagePart[] }> {
   const source = sources.get(REGISTRY) ?? '';
   const loaders = /^\s+(\w+): \(\) => (?:withMessages\(|\(import\.meta\.env\.DEV \? )?import\('([^']+)'\)((?:, '\w+')*)/gm;

   return [ ...source.matchAll(loaders) ].map((match) => ({
      name: match[1],
      file: resolveImport(REGISTRY, match[2]) ?? match[2],
      parts: [ 'core', ...[ ...match[3].matchAll(/'(\w+)'/g) ].map((part) => part[1] as MessagePart) ],
   }));
}

/**
 * Modules whose dynamic imports the shell only uses to warm code: the registry's are the pages (separate
 * entries), the view loaders' are the Timeline views, which only TimelinePage renders (`timelineViews`).
 */
const VIEW_LOADERS = 'timeline/viewLoaders.ts';
const PRELOAD_ONLY = new Set([ REGISTRY, VIEW_LOADERS ]);

/** Files reachable from `entry` that it can render (see PRELOAD_ONLY). */
function reachable(entry: string): Set<string> {
   const seen = new Set<string>();
   const queue = [ entry ];
   const skipDynamic = entry === MAIN ? PRELOAD_ONLY : new Set([ REGISTRY ]);

   while (queue.length > 0) {
      const file = queue.pop() as string;

      if (seen.has(file)) continue;

      seen.add(file);
      const { static: staticImports, dynamic } = importsOf(file);

      queue.push(...staticImports, ...(skipDynamic.has(file) ? [] : dynamic));
   }

   return seen;
}

/** Message keys a source can use (see the module comment). */
function keysUsedIn(source: string): string[] {
   const used = new Set<string>();

   // Quoted literals, and backtick literals without `${}`.
   for (const match of source.matchAll(/'([\w.-]+)'|"([\w.-]+)"|`([\w.-]+)`/g)) {
      const literal = match[1] ?? match[2] ?? match[3];

      if (literal in en) {
         used.add(literal);
      } else if (NAMESPACES.has(literal.slice(0, literal.indexOf('.')))) {
         // `'ns.'` + x, or a base such as plural('study.collections.verseCount', n) -> `${base}.one|other`.
         const prefix = literal.endsWith('.') ? literal : `${literal}.`;

         KEYS.filter((key) => key.startsWith(prefix)).forEach((key) => used.add(key));
      }
   }

   for (const match of source.matchAll(/`([a-z]\w*)\.((?:[^`\\]|\\.)*)`/g)) {
      if (!NAMESPACES.has(match[1]) || !match[2].includes('${')) continue;

      const pattern = `${match[1]}.${match[2]}`
         .split(/\$\{[^}]*\}/)
         .map((piece) => piece.replace(/[.*+?^$()|[\]\\]/g, '\\$&'))
         .join('[\\w.-]+');
      const regex = new RegExp(`^${pattern}$`);

      KEYS.filter((key) => regex.test(key)).forEach((key) => used.add(key));
   }

   return [ ...used ];
}

describe('dictionary parts', () => {
   const pages = registeredPages();

   it('reads every page loader in the registry', async () => {
      const { pageLoaders } = await import('../routing/pageRegistry');

      expect(pages.map((page) => page.name).sort()).toEqual(Object.keys(pageLoaders).sort());
      pages.forEach((page) => expect(sources.has(page.file), page.file).toBe(true));
      expect(pages.find((page) => page.name === 'timeline')?.parts).toEqual([ 'core', 'timeline' ]);
   });

   it('splits keys by prefix and keeps the allowlist in core', () => {
      expect(messagePart('shell.nav.home')).toBe('core');
      expect(messagePart('timeline.set.checked')).toBe('timeline');
      expect(messagePart('research.verified')).toBe('timeline');
      expect(messagePart('submit.instructions.title')).toBe('submissions');
      expect(messagePart('submit.title')).toBe('core');
      expect(messagePart('timeline.kind.person')).toBe('core');
      CORE_KEEP.forEach((kept) => {
         const matches = KEYS.filter((key) => (kept.endsWith('.') ? key.startsWith(kept) : key === kept));

         expect(matches.length, `CORE_KEEP entry ${kept} matches no key`).toBeGreaterThan(0);
         expect(Object.values(PART_PREFIXES).flat().some((prefix) => kept.startsWith(prefix)), `${kept} is core anyway`).toBe(true);
      });
      // Every part has keys, and every key is in exactly one part.
      MESSAGE_PARTS.forEach((part) => expect(KEYS.some((key) => messagePart(key) === part), part).toBe(true));
   });

   it('every file uses only keys of parts loaded wherever it can render', () => {
      // file -> parts available everywhere it is reachable (intersection).
      const available = new Map<string, Set<MessagePart>>();
      const entries = [ { file: MAIN, parts: [ 'core' ] as MessagePart[] }, ...pages ];

      for (const entry of entries) {
         for (const file of reachable(entry.file)) {
            const current = available.get(file);

            available.set(file, current ? new Set([ ...current ].filter((part) => entry.parts.includes(part))) : new Set(entry.parts));
         }
      }

      const problems: string[] = [];

      for (const [ file, parts ] of available) {
         if (file.startsWith('i18n/')) continue;

         for (const key of keysUsedIn(sources.get(file) ?? '')) {
            const part = messagePart(key);

            if (!parts.has(part)) problems.push(`${file}: ${key} (${part}; loaded there: ${[ ...parts ].join(', ')})`);
         }
      }

      expect(problems, 'Load the part in that page (pageRegistry withMessages) or add the key to CORE_KEEP in parts.ts').toEqual([]);
   });

   it('finds keys in plain literals, plural bases, prefixes and templates', () => {
      expect(keysUsedIn(`t('shell.nav.home'); t(\`timeline.set.checked\`)`)).toEqual([ 'shell.nav.home', 'timeline.set.checked' ]);
      expect(keysUsedIn(`plural('study.collections.verseCount', n)`)).toEqual([ 'study.collections.verseCount.one', 'study.collections.verseCount.other' ]);
      expect(keysUsedIn(`t(\`timeline.view.\${view}.title\`)`)).toContain('timeline.view.map.title');
      expect(keysUsedIn(`'timeline.view.' + view`)).toContain('timeline.view.map.description');
      // Not message keys: route names, file names.
      expect(keysUsedIn(`'timeline'; 'research'; 'people.json'; 'timeline.json'`)).toEqual([]);
   });

   it('reaches the shell, the pages and the timeline views', () => {
      const fromShell = reachable(MAIN);

      expect(fromShell.has('App.tsx')).toBe(true);
      expect(fromShell.has('components/RailViewsFlyout.tsx')).toBe(true);
      expect(fromShell.has('pages/timeline/TimelinePage.tsx')).toBe(false);
      expect(reachable('pages/timeline/TimelinePage.tsx').has('pages/timeline/main/MainView.tsx')).toBe(true);
      // PRELOAD_ONLY holds while only the Timeline page renders the lazy views.
      const renderers = [ ...sources ].filter(([ file, source ]) => file !== VIEW_LOADERS && /\btimelineViews\b/.test(source));

      expect(renderers.map(([ file ]) => file)).toEqual([ 'pages/timeline/TimelinePage.tsx' ]);
   });
});
