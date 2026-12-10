/**
 * BibliaMap i18n (owner: E-F). English source strings live in `en.ts`, Italian in `it.ts`
 * (with the same keys, so Italian can load independently).
 *
 * In components:
 *
 *    const t = useT();                       // re-renders when the language changes
 *    t('verse.connections.count', { count }) // "{count, plural, one {# link} other {# links}}"
 *    const { formatNumber, formatDate } = useFormat();
 *
 * Outside React (loaders, utils) call `t()` / `getLocale()` directly; they read the current
 * locale but do not subscribe.
 *
 * Dictionaries are lazy chunks: only the active locale is fetched, split into a core part and
 * on-demand parts (`parts.ts`). `main.tsx` awaits `initI18n()` (core) before rendering, pages
 * that need a part wait for `loadMessages(part)`; a language switch loads the other locale's
 * parts in use, then hooks re-render (see `dictionaries.ts`).
 *
 * Message syntax:
 *  - `{name}` — replaced by `vars.name` (numbers are NOT auto-formatted: years would get a
 *    thousands separator; pass `formatNumber(n)` when you want grouping).
 *  - `{count, plural, =0 {none} one {# verse} other {# verses}}` — Intl.PluralRules for the
 *    locale; `#` is the locale-formatted number. Exact `=N` branches win over categories.
 *
 * Language resolution and the switcher API are in `locale.ts` (re-exported here).
 */
import { useCallback, useMemo, useSyncExternalStore } from 'react';

import { dictionaryFor, getMessagesVersion, getRenderedLocale, subscribeRenderedLocale } from './dictionaries';
import type { MessageKey } from './en';
import { formatDateIn, formatDateTimeIn, formatNumberIn, formatPercentIn, pluralRules } from './format';
import { DEFAULT_LOCALE, LOCALES, type Locale } from './locale';

// Type-only: the dictionaries themselves are lazy chunks (see dictionaries.ts).
export type { MessageKey, Messages } from './en';
export { getRenderedLocale, initI18n, isLocaleLoaded, isPartLoaded, loadLocale, loadMessages, loadPart } from './dictionaries';
export { MESSAGE_PARTS } from './parts';
export type { LazyMessagePart, MessagePart } from './parts';
export {
   DEFAULT_LOCALE,
   LOCALES,
   LOCALE_NAMES,
   LOCALE_STORAGE_KEY,
   datasetLocale,
   getLocale,
   normalizeLocale,
   resolveLocale,
   setDatasetLocaleHint,
   setLocale,
   subscribeLocale,
} from './locale';
export type { Locale, LocaleInputs } from './locale';
export { INTL_TAGS, formatDateIn, formatDateTimeIn, formatNumberIn, formatPercentIn } from './format';
export { bookName } from './bookNames';

export type TranslateVars = Record<string, string | number>;
export type TranslateFn = (key: MessageKey, vars?: TranslateVars) => string;

/** Index of the `}` matching the `{` at `open`, or -1. */
function matchingBrace(source: string, open: number): number {
   let depth = 0;

   for (let index = open; index < source.length; index += 1) {
      const char = source[index];

      if (char === '{') {
         depth += 1;
      } else if (char === '}') {
         depth -= 1;

         if (depth === 0) {
            return index;
         }
      }
   }

   return -1;
}

function pluralBranch(body: string, value: number, locale: Locale): string | null {
   const branches = new Map<string, string>();
   let index = 0;

   while (index < body.length) {
      const open = body.indexOf('{', index);

      if (open === -1) {
         break;
      }

      const selector = body.slice(index, open).trim();
      const close = matchingBrace(body, open);

      if (!selector || close === -1) {
         return null;
      }

      branches.set(selector, body.slice(open + 1, close));
      index = close + 1;
   }

   const branch = branches.get(`=${value}`) ?? branches.get(pluralRules(locale).select(value)) ?? branches.get('other');

   return branch ?? null;
}

/**
 * Fills `{name}` placeholders and `{name, plural, ...}` blocks. Unknown placeholders and
 * malformed blocks are left as-is (visible in the UI rather than silently dropped).
 */
export function interpolate(template: string, vars?: TranslateVars, locale: Locale = getRenderedLocale()): string {
   if (!vars || !template.includes('{')) {
      return template;
   }

   let output = '';
   let index = 0;

   while (index < template.length) {
      const open = template.indexOf('{', index);

      if (open === -1) {
         output += template.slice(index);
         break;
      }

      output += template.slice(index, open);
      const close = matchingBrace(template, open);

      if (close === -1) {
         output += template.slice(open);
         break;
      }

      const inner = template.slice(open + 1, close);
      const simple = /^\s*(\w+)\s*$/.exec(inner);
      const plural = /^\s*(\w+)\s*,\s*plural\s*,([\s\S]*)$/.exec(inner);
      let replacement: string | null = null;

      if (simple && simple[1] in vars) {
         replacement = String(vars[simple[1]]);
      } else if (plural && plural[1] in vars) {
         const value = Number(vars[plural[1]]);
         const branch = Number.isFinite(value) ? pluralBranch(plural[2], value, locale) : null;

         if (branch !== null) {
            replacement = interpolate(branch, vars, locale).replace(/#/g, formatNumberIn(locale, value));
         }
      }

      output += replacement ?? template.slice(open, close + 1);
      index = close + 1;
   }

   return output;
}

/**
 * Translate in an explicit locale. If its dictionary has not been loaded yet, falls back
 * to English when available, then to the key (`loadLocale` / `initI18n`).
 */
export function translate(locale: Locale, key: MessageKey, vars?: TranslateVars): string {
   const template = dictionaryFor(locale)?.[key] ?? dictionaryFor(DEFAULT_LOCALE)?.[key] ?? key;

   return interpolate(template, vars, locale);
}

/** Translate in the rendered locale. Missing keys return the key itself. */
export function t(key: MessageKey, vars?: TranslateVars): string {
   return translate(getRenderedLocale(), key, vars);
}

/**
 * `true` when `key` exists in a loaded dictionary (for keys built at runtime, e.g.
 * `shell.edgeKind.${kind}`). `it.ts` has the same keys as `en.ts` (`npm run i18n:check`).
 */
export function hasMessage(key: string): key is MessageKey {
   return LOCALES.some((locale) => {
      const dictionary = dictionaryFor(locale);

      return dictionary !== undefined && key in dictionary;
   });
}

function getServerLocale(): Locale {
   return DEFAULT_LOCALE;
}

/**
 * Current UI locale; re-renders on change. This is the *rendered* locale: after a switch it
 * changes once the new dictionary has loaded, so components never show raw keys.
 */
export function useLocale(): Locale {
   return useSyncExternalStore(subscribeRenderedLocale, getRenderedLocale, getServerLocale);
}

function getServerVersion(): number {
   return 0;
}

/**
 * `t` bound to the current locale; a new function identity per locale (safe in deps), and when a part in use
 * arrives late (a retried or English stand-in part), so the texts it covers replace their keys. Text rendered
 * with the module-level `t()`, or memoised on `locale` alone, misses that late refresh: use `useT` in render.
 */
export function useT(): TranslateFn {
   const locale = useLocale();
   const version = useSyncExternalStore(subscribeRenderedLocale, getMessagesVersion, getServerVersion);

   // `version` is not read in the body: it only renews the identity.
   return useCallback((key: MessageKey, vars?: TranslateVars) => translate(locale, key, vars), [ locale, version ]);
}

export interface FormatApi {
   locale: Locale;
   formatNumber: (value: number, options?: Intl.NumberFormatOptions) => string;
   formatPercent: (value: number, total: number) => string;
   formatDate: (value: Date | string | number, options?: Intl.DateTimeFormatOptions) => string;
   formatDateTime: (value: Date | string | number) => string;
}

/** Locale-bound Intl helpers (cached formatters). */
export function useFormat(): FormatApi {
   const locale = useLocale();

   return useMemo(
      () => ({
         locale,
         formatNumber: (value, options) => formatNumberIn(locale, value, options),
         formatPercent: (value, total) => formatPercentIn(locale, value, total),
         formatDate: (value, options) => formatDateIn(locale, value, options),
         formatDateTime: (value) => formatDateTimeIn(locale, value),
      }),
      [ locale ],
   );
}
