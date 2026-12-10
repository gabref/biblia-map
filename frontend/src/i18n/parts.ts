/**
 * How each dictionary is split into lazily loaded parts. `en.ts` and `it.ts` stay the single files people
 * edit; the build (`scripts/vite-plugin-i18n-parts.mjs`) cuts each into one chunk per part:
 *
 *  - `core`: everything the shell and the Bible pages use. `initI18n()` loads only this before the first render.
 *  - `timeline`: `timeline.*` and `research.*`, fetched together with the Timeline and Research pages.
 *  - `submissions`: the research submissions pages (`submit.*`, `receipt.*`, `privacy.*`, `contribute.*`).
 *
 * A page that needs a part waits for it before it renders (`pageLoaders` in `routing/pageRegistry.tsx`), and a
 * language switch loads every part already in use before the UI changes language (`dictionaries.ts`).
 *
 * Code that can render without the part (the shell, shared components, the Bible pages) may only use core keys.
 * `parts.test.ts` checks that from the import graph: when it fails, either load the part in that page or add the
 * key to `CORE_KEEP`.
 */
export const MESSAGE_PARTS = [ 'core', 'timeline', 'submissions' ] as const;

export type MessagePart = (typeof MESSAGE_PARTS)[number];
/** A part that loads on demand (core always loads first). */
export type LazyMessagePart = Exclude<MessagePart, 'core'>;

/** Key prefixes of each on-demand part. Everything else is core. */
export const PART_PREFIXES: Readonly<Record<LazyMessagePart, readonly string[]>> = {
   timeline: [ 'timeline.', 'research.' ],
   submissions: [ 'submit.', 'receipt.', 'contribute.', 'privacy.' ],
};

/**
 * Keys of the on-demand namespaces that code outside their pages uses. An entry ending in '.' keeps every key
 * with that prefix. `parts.test.ts` fails on an entry that is no longer needed only if it matches no key, so
 * remove entries here when their last user goes.
 */
export const CORE_KEEP: readonly string[] = [
   // Shell: Timeline sub-list in the menu, the folded-rail flyout, route titles, nav links.
   'timeline.nav.',
   'timeline.view.main.title',
   'timeline.view.regions.title',
   'timeline.view.map.title',
   'timeline.view.genealogy.title',
   'timeline.view.spiral.title',
   'timeline.view.prophecies.title',
   'timeline.view.prophecies.nav',
   'timeline.view.review.title',
   'research.title',
   'submit.title',
   'receipt.title',
   'privacy.title',
   'contribute.nav',
   // Home page link to the research articles.
   'timeline.layout.researchLink',
   // timeline/format/entries.ts: entry names and kinds, also on the submission receipt.
   'timeline.kind.',
   'timeline.fulfilment.',
   // Submissions links inside the Timeline and Research pages.
   'contribute.howLink',
   'contribute.suggest',
];

/** The part a key ships in. */
export function messagePart(key: string): MessagePart {
   if (CORE_KEEP.some((kept) => (kept.endsWith('.') ? key.startsWith(kept) : key === kept))) {
      return 'core';
   }

   for (const [ part, prefixes ] of Object.entries(PART_PREFIXES) as Array<[ LazyMessagePart, readonly string[] ]>) {
      if (prefixes.some((prefix) => key.startsWith(prefix))) {
         return part;
      }
   }

   return 'core';
}
