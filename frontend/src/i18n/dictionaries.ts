/**
 * Lazily loaded message dictionaries and the "rendered locale" store.
 *
 * `en.ts` / `it.ts` are NOT in the entry chunk. The build cuts each into parts (`parts.ts`): `core`, which
 * `initI18n()` loads before the first render, and on-demand parts that pages load with `loadMessages(part)`
 * (`pageLoaders` in `routing/pageRegistry.tsx` waits for them). Only the active locale is fetched. `en.ts`
 * stays the typed source of keys (`import type` only here).
 *
 * Two locales exist side by side:
 *  - the *requested* locale (`getLocale()` in `locale.ts`): resolved synchronously from
 *    `?lang=` > stored > dataset > navigator, changes as soon as the user switches;
 *  - the *rendered* locale (`getRenderedLocale()`): the requested one once its core and every part the app
 *    has asked for have loaded. Hooks follow this one, so a switch never shows raw keys — the UI stays in
 *    the old language for the few ms the other chunks take, then re-renders.
 *
 * `main.tsx` awaits `initI18n()` before the first render.
 */
import type { Messages } from './en';
import { DEFAULT_LOCALE, getLocale, subscribeLocale, type Locale } from './locale';
import type { LazyMessagePart, MessagePart } from './parts';

type Dictionary = Partial<Messages>;
type PartModule = { default: Dictionary };

// Virtual modules built from en.ts / it.ts by scripts/vite-plugin-i18n-parts.mjs (one chunk each).
const loaders: Record<Locale, Record<MessagePart, () => Promise<PartModule>>> = {
   en: {
      core: () => import('virtual:i18n/en-core'),
      timeline: () => import('virtual:i18n/en-timeline'),
      submissions: () => import('virtual:i18n/en-submissions'),
   },
   it: {
      core: () => import('virtual:i18n/it-core'),
      timeline: () => import('virtual:i18n/it-timeline'),
      submissions: () => import('virtual:i18n/it-submissions'),
   },
};

/** The loaded parts of each locale, merged. */
const dictionaries: Partial<Record<Locale, Dictionary>> = {};
const loadedParts = new Map<Locale, Set<MessagePart>>();
const pending = new Map<string, Promise<void>>();
/** Parts the app has asked for. The rendered locale has all of them: a switch waits until the new one does. */
const wanted = new Set<MessagePart>([ 'core' ]);
const listeners = new Set<() => void>();
let rendered: Locale | null = null;
let storeReady = false;

/** The loaded dictionary for `locale` (the parts loaded so far), if any. */
export function dictionaryFor(locale: Locale): Dictionary | undefined {
   return dictionaries[locale];
}

export function isPartLoaded(locale: Locale, part: MessagePart): boolean {
   return loadedParts.get(locale)?.has(part) === true;
}

/** `true` once the locale's core dictionary is in (enough for the shell). */
export function isLocaleLoaded(locale: Locale): boolean {
   return isPartLoaded(locale, 'core');
}

/** Every part the app has asked for is loaded in `locale`. */
function isComplete(locale: Locale): boolean {
   return [ ...wanted ].every((part) => isPartLoaded(locale, part));
}

/** Fetches one part of a locale's dictionary once (concurrent calls share the request). */
export function loadPart(locale: Locale, part: MessagePart): Promise<void> {
   if (isPartLoaded(locale, part)) {
      return Promise.resolve();
   }

   const id = `${locale}/${part}`;
   let request = pending.get(id);

   if (!request) {
      request = loaders[locale][part]().then(
         (module) => {
            dictionaries[locale] = { ...dictionaries[locale], ...module.default };
            loadedParts.set(locale, new Set(loadedParts.get(locale)).add(part));
            pending.delete(id);
            syncRendered();
         },
         (error: unknown) => {
            pending.delete(id);
            throw error;
         },
      );
      pending.set(id, request);
   }

   return request;
}

/** Loads `parts` of a locale's dictionary; by default core plus every part the app has asked for. */
export function loadLocale(locale: Locale, parts: Iterable<MessagePart> = wanted): Promise<void> {
   return Promise.all([ ...parts ].map((part) => loadPart(locale, part))).then(() => undefined);
}

/**
 * Loads an on-demand part for the page about to render, in the rendered locale and in the requested one (they
 * differ during a switch), and keeps it loaded across later switches. If a locale's part cannot be fetched,
 * English stands in (`translate` falls back key by key); rejects only when English fails too.
 */
export function loadMessages(part: LazyMessagePart): Promise<void> {
   ensureStore();
   wanted.add(part);
   const locales = new Set([ getRenderedLocale(), getLocale() ]);

   return Promise.all(
      [ ...locales ].map((locale) => loadPart(locale, part).catch((error: unknown) => {
         if (locale === DEFAULT_LOCALE) throw error;

         return loadPart(DEFAULT_LOCALE, part);
      })),
   ).then(() => undefined);
}

function notify(): void {
   listeners.forEach((listener) => listener());
}

/** Moves the rendered locale to the requested one when all its wanted parts are ready, else loads them. */
function syncRendered(): void {
   const target = getLocale();

   if (isComplete(target)) {
      if (rendered !== target) {
         rendered = target;
         notify();
      }

      return;
   }

   // Keep showing the previous language; a failed load (offline) leaves it in place.
   loadLocale(target).catch(() => undefined);
}

function ensureStore(): void {
   if (storeReady) {
      return;
   }

   storeReady = true;
   subscribeLocale(syncRendered);
}

/** Locale the UI is rendered in: the requested one once loaded (see the module comment). */
export function getRenderedLocale(): Locale {
   ensureStore();

   if (rendered === null || !isLocaleLoaded(rendered)) {
      const target = getLocale();

      if (isLocaleLoaded(target)) {
         rendered = target;
      } else {
         return rendered ?? target;
      }
   }

   return rendered;
}

export function subscribeRenderedLocale(listener: () => void): () => void {
   ensureStore();
   listeners.add(listener);

   return () => {
      listeners.delete(listener);
   };
}

/**
 * Loads the active locale's core dictionary; call (and await) before the first render. Never rejects: if the
 * chunk cannot be fetched the app falls back to English, then to keys. A successful boot does not fetch
 * another dictionary until the locale changes or a page asks for a part.
 */
export async function initI18n(): Promise<Locale> {
   ensureStore();
   const locale = getLocale();

   try {
      await loadPart(locale, 'core');
   } catch {
      await loadPart(DEFAULT_LOCALE, 'core').catch(() => undefined);
   }

   syncRendered();

   return getRenderedLocale();
}
