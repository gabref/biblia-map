// Vite plugin: serves `virtual:i18n/<locale>-<part>` (e.g. `virtual:i18n/it-core`), one part of a dictionary
// as `export default { key: message, ... }`. The parts are cut at build time from the unchanged
// src/i18n/<locale>.ts by `messagePart()` in src/i18n/parts.ts, so en.ts / it.ts stay the files people edit
// (and the ones `npm run i18n:check` reads). Each part becomes its own lazy chunk, `i18n-<locale>-<part>-<hash>.js`.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { transformWithOxc } from 'vite';

import { MESSAGE_PARTS, messagePart } from '../src/i18n/parts.ts';

const PREFIX = 'virtual:i18n/';
const RESOLVED = `\0${PREFIX}`;
const ID = /^(\w+)-(\w+)$/;

/** @returns {import('vite').Plugin} */
export function i18nParts() {
   let dir = '';
   /** @type {Map<string, { source: string, messages: Promise<Record<string, string>> }>} */
   const cache = new Map();

   /** The messages object exported by src/i18n/<locale>.ts (re-evaluated when the file changes). */
   async function messagesOf(locale) {
      const file = path.join(dir, `${locale}.ts`);
      const source = await readFile(file, 'utf8');
      const cached = cache.get(file);

      if (cached?.source === source) return cached.messages;

      const messages = (async () => {
         // The file holds literals and `import type` only: stripping the types leaves a self-contained module.
         const { code } = await transformWithOxc(source, file, { lang: 'ts' });
         const module = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
         const value = module[locale];

         if (!value || typeof value !== 'object') throw new Error(`${file} does not export \`${locale}\``);

         return value;
      })();

      cache.set(file, { source, messages });

      return messages;
   }

   return {
      name: 'bibliamap:i18n-parts',
      configResolved(config) {
         dir = path.join(config.root, 'src', 'i18n');
      },
      resolveId(id) {
         return id.startsWith(PREFIX) ? `\0${id}` : undefined;
      },
      async load(id) {
         if (!id.startsWith(RESOLVED)) return undefined;

         const match = ID.exec(id.slice(RESOLVED.length));

         if (!match || !MESSAGE_PARTS.includes(match[2])) this.error(`Unknown dictionary part ${id.slice(1)}`);

         const [ , locale, part ] = match;
         this.addWatchFile(path.join(dir, `${locale}.ts`));
         const messages = await messagesOf(locale);
         const picked = Object.fromEntries(Object.entries(messages).filter(([ key ]) => messagePart(key) === part));

         return `export default ${JSON.stringify(picked)};\n`;
      },
      // Dev: an edit to en.ts / it.ts reloads the page with fresh parts (no module imports those files at runtime).
      handleHotUpdate({ file, server }) {
         // Only the dictionaries the parts were cut from (en.ts, it.ts), not the other src/i18n modules.
         if (!cache.has(path.normalize(file))) return undefined;

         const parts = [ ...server.moduleGraph.idToModuleMap.entries() ].filter(([ id ]) => id.startsWith(RESOLVED));

         if (parts.length === 0) return undefined;

         parts.forEach(([ , module ]) => server.moduleGraph.invalidateModule(module));
         server.ws.send({ type: 'full-reload' });

         return [];
      },
      outputOptions(options) {
         const chunkFileNames = options.chunkFileNames ?? 'assets/[name]-[hash].js';

         return {
            ...options,
            // Name the chunks after locale and part (rolldown would call six of them "core", "timeline"...).
            chunkFileNames: (chunk) => {
               const facade = chunk.facadeModuleId ?? '';

               if (facade.startsWith(RESOLVED)) return `assets/i18n-${facade.slice(RESOLVED.length)}-[hash].js`;

               return typeof chunkFileNames === 'function' ? chunkFileNames(chunk) : chunkFileNames;
            },
         };
      },
   };
}
