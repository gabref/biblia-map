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
      bible: () => import('virtual:i18n/en-bible'),
      insights: () => import('virtual:i18n/en-insights'),
      about: () => import('virtual:i18n/en-about'),
      timeline: () => import('virtual:i18n/en-timeline'),
      submissions: () => import('virtual:i18n/en-submissions'),
   },
   it: {
      core: () => import('virtual:i18n/it-core'),
      bible: () => import('virtual:i18n/it-bible'),
      insights: () => import('virtual:i18n/it-insights'),
      about: () => import('virtual:i18n/it-about'),
      timeline: () => import('virtual:i18n/it-timeline'),
      submissions: () => import('virtual:i18n/it-submissions'),
   },
};

/** The loaded parts of each locale, merged. */
const dictionaries: Partial<Record<Locale, Dictionary>> = {};
const loadedParts = new Map<Locale, Set<MessagePart>>();
const pending = new Map<string, Promise<void>>();
/**
 * Parts in use: core, plus the parts of every page that has rendered. The rendered locale has all of them (or an
 * English stand-in, see `standIns`): a switch waits until the new locale does. Warming a page does not count.
 */
const wanted = new Set<MessagePart>([ 'core' ]);
/** Parts a locale could not fetch, for which the English part stands in (`translate` falls back key by key). */
const standIns = new Map<Locale, Set<MessagePart>>();
const listeners = new Set<() => void>();
let rendered: Locale | null = null;
let storeReady = false;
/**
 * Parts a page may have rendered without: its own fetch failed (English stood in, or keys showed). When such a
 * part arrives later (a retry), `version` is bumped so `useT` re-renders the texts it covers. Parts that arrive
 * on time re-render nothing.
 */
const late = new Set<MessagePart>();
let version = 0;

/** Late parts (and a failed core) are fetched again when the browser is back online and after a growing wait. */
const RETRY_FIRST_MS = 4_000;
const RETRY_LIMIT = 6;
let retries = 0;
let retryTimer: ReturnType<typeof setTimeout> | undefined;

function scheduleRetry(): void {
   if (retryTimer !== undefined || retries >= RETRY_LIMIT) return;

   retryTimer = setTimeout(() => {
      retryTimer = undefined;
      retryLate();
   }, RETRY_FIRST_MS * 2 ** retries);
   retries += 1;
}

/** Fetches again what the UI is showing without: late parts (keys, or English standing in) and a failed core. */
function retryLate(): void {
   const locales = new Set([ getRenderedLocale(), getLocale() ]);
   const attempts = [ ...late ].flatMap((part) => [ ...locales ]
      .filter((locale) => !isPartLoaded(locale, part))
      .map((locale) => loadPart(locale, part)));

   if (getRenderedLocale() !== getLocale()) syncRendered();

   if (attempts.length === 0) return;

   Promise.all(attempts).then(() => {
      retries = 0;
   }, scheduleRetry);
}

function onOnline(): void {
   retries = 0;
   clearTimeout(retryTimer);
   retryTimer = undefined;
   retryLate();
}

export function getMessagesVersion(): number {
   return version;
}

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

function hasStandIn(locale: Locale, part: MessagePart): boolean {
   return standIns.get(locale)?.has(part) === true && isPartLoaded(DEFAULT_LOCALE, part);
}

/** Every part in use is loaded in `locale`, or stood in for by English. */
function isComplete(locale: Locale): boolean {
   return [ ...wanted ].every((part) => isPartLoaded(locale, part) || hasStandIn(locale, part));
}

/** Loads the English part for `locale` (a non-English locale whose own part failed); rejects if English fails. */
function standIn(locale: Locale, part: MessagePart): Promise<void> {
   return loadPart(DEFAULT_LOCALE, part).then(() => {
      if (!isPartLoaded(locale, part)) standIns.set(locale, new Set(standIns.get(locale)).add(part));
   });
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
            standIns.get(locale)?.delete(part);
            pending.delete(id);

            if (rendered !== null && late.has(part)) {
               if (isPartLoaded(rendered, part)) late.delete(part);

               version += 1;
               notify();
            }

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

export interface LoadMessagesOptions {
   /**
    * `true` (default): a page is about to render with this part, so it stays in use: loaded in the rendered and
    * the requested locale (they differ during a switch) and in every later switch. `false`: only warm it in the
    * requested locale (hover, focus, idle), without making language switches wait for it.
    */
   use?: boolean;
}

/**
 * Loads an on-demand part (see `LoadMessagesOptions`). If a locale's part cannot be fetched, English stands in
 * (`translate` falls back key by key); rejects only when English fails too. Calling it again retries a failure.
 */
export function loadMessages(part: LazyMessagePart, { use = true }: LoadMessagesOptions = {}): Promise<void> {
   ensureStore();

   if (use) wanted.add(part);

   const locales = use ? new Set([ getRenderedLocale(), getLocale() ]) : new Set([ getLocale() ]);

   return Promise.all(
      [ ...locales ].map((locale) => loadPart(locale, part).catch((error: unknown) => {
         if (use) {
            late.add(part);
            scheduleRetry();
         }

         if (locale === DEFAULT_LOCALE) throw error;

         return standIn(locale, part);
      })),
   ).then(() => {
      // A stand-in may have completed the requested locale.
      if (use) syncRendered();
   });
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

   // Keep showing the previous language while the parts load. If one fails but the target's core is in, English
   // stands in for it and the switch goes ahead; with no English part either (or for English itself), the switch
   // goes ahead anyway and the part is fetched again later. A failed core (offline) leaves the old language in place.
   loadLocale(target).catch(() => {
      scheduleRetry();

      if (!isLocaleLoaded(target)) return;

      const missing = [ ...wanted ].filter((part) => !isPartLoaded(target, part) && !hasStandIn(target, part));

      missing.forEach((part) => late.add(part));

      if (target === DEFAULT_LOCALE) {
         switchTo(target);
         return;
      }

      Promise.all(missing.map((part) => standIn(target, part))).then(syncRendered, () => switchTo(target));
   });
}

/** Renders `target` although a part is missing: the reader asked for this language, and the old one lacks it too. */
function switchTo(target: Locale): void {
   if (getLocale() === target && rendered !== target) {
      rendered = target;
      notify();
   }
}

function ensureStore(): void {
   if (storeReady) {
      return;
   }

   storeReady = true;
   subscribeLocale(syncRendered);

   if (typeof window !== 'undefined') window.addEventListener('online', onOnline);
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

      // English stands in for the whole shell: render it as English, with English plural rules.
      if (isLocaleLoaded(DEFAULT_LOCALE)) rendered = DEFAULT_LOCALE;
   }

   syncRendered();

   return getRenderedLocale();
}
