import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { formatNumber, formatPercent } from '../utils/format';
import {
   LOCALE_STORAGE_KEY,
   datasetLocale,
   formatDateIn,
   getLocale,
   initI18n,
   interpolate,
   normalizeLocale,
   resolveLocale,
   setDatasetLocaleHint,
   setLocale,
   t,
   translate,
   useFormat,
   useLocale,
   useT,
   type MessageKey,
} from './index';
import { en } from './en';
import enSource from './en.ts?raw';
import { it as itMessages } from './it';
import { resetLocaleForTests } from './locale';

function setNavigatorLanguages(languages: string[]): void {
   vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(languages);
   vi.spyOn(window.navigator, 'language', 'get').mockReturnValue(languages[0] ?? '');
}

beforeEach(() => {
   window.localStorage.clear();
   window.history.replaceState({}, '', '/');
   setNavigatorLanguages([ 'en-US' ]);
   resetLocaleForTests();
});

afterEach(() => {
   vi.restoreAllMocks();
   window.localStorage.clear();
   window.history.replaceState({}, '', '/');
   resetLocaleForTests();
});

it('has the shared timeline keys in both languages', async () => {
   await initI18n();
   setLocale('it');
   expect(t('timeline.set.checked')).toBe('Solo verificata');
   expect(t('timeline.unverifiedLinks', { count: 2 })).toBe('2 collegamenti non ancora verificati');
   setLocale('en');
   expect(t('timeline.review.pending')).toBe('to be verified');
   expect(t('timeline.year.bce', { year: '607' })).toBe('607 B.C.E.');
});

describe('normalizeLocale / datasetLocale', () => {
   it('accepts codes, regions and language names', () => {
      expect(normalizeLocale('it')).toBe('it');
      expect(normalizeLocale('IT-ch')).toBe('it');
      expect(normalizeLocale('en_GB')).toBe('en');
      expect(normalizeLocale('Italian')).toBe('it');
      expect(normalizeLocale('fr')).toBeNull();
      expect(normalizeLocale('')).toBeNull();
      expect(normalizeLocale(null)).toBeNull();
   });

   it('maps datasets to a language', () => {
      expect(datasetLocale('nwtsty-i')).toBe('it');
      expect(datasetLocale('nwtsty')).toBe('en');
      expect(datasetLocale({ datasetId: 'x', language: 'Italian' })).toBe('it');
      expect(datasetLocale({ datasetId: 'nwtsty-i' })).toBe('it');
      expect(datasetLocale(null)).toBeNull();
   });
});

describe('resolveLocale (pure)', () => {
   it('prefers the URL over everything', () => {
      expect(resolveLocale({ urlLang: 'it', storedLang: 'en', dataset: 'nwt', navigatorLanguages: [ 'en' ] })).toBe('it');
   });

   it('then the stored choice', () => {
      expect(resolveLocale({ urlLang: 'xx', storedLang: 'en', dataset: 'nwtsty-i', navigatorLanguages: [ 'it' ] })).toBe('en');
   });

   it('then a non-English dataset', () => {
      expect(resolveLocale({ dataset: 'nwtsty-i', navigatorLanguages: [ 'en-US' ] })).toBe('it');
   });

   it('lets an English dataset defer to the browser', () => {
      expect(resolveLocale({ dataset: 'nwtsty', navigatorLanguages: [ 'it-IT', 'en' ] })).toBe('it');
   });

   it('takes the first supported browser language, else English', () => {
      expect(resolveLocale({ navigatorLanguages: [ 'fr-FR', 'it', 'en' ] })).toBe('it');
      expect(resolveLocale({ navigatorLanguages: [ 'de' ] })).toBe('en');
      expect(resolveLocale({})).toBe('en');
   });
});

describe('locale store', () => {
   it('reads ?lang= from the URL and keeps it after navigating away', () => {
      window.history.replaceState({}, '', '/about?lang=it');
      resetLocaleForTests();
      expect(getLocale()).toBe('it');
      expect(document.documentElement.lang).toBe('it');

      window.history.pushState({}, '', '/verse/john/3/16');
      window.dispatchEvent(new PopStateEvent('popstate'));
      expect(getLocale()).toBe('it');
   });

   it('reads localStorage, then the stored dataset, then navigator', () => {
      setNavigatorLanguages([ 'it-IT' ]);
      resetLocaleForTests();
      expect(getLocale()).toBe('it');

      window.localStorage.setItem(LOCALE_STORAGE_KEY, 'en');
      resetLocaleForTests();
      expect(getLocale()).toBe('en');

      window.localStorage.clear();
      setNavigatorLanguages([ 'en-US' ]);
      window.localStorage.setItem('bibliamap-dataset', 'nwtsty-i');
      resetLocaleForTests();
      expect(getLocale()).toBe('it');
   });

   it('follows the dataset hint until the user chooses a language', () => {
      setDatasetLocaleHint('nwtsty-i');
      expect(getLocale()).toBe('it');
      setDatasetLocaleHint({ datasetId: 'nwtsty', language: 'English' });
      expect(getLocale()).toBe('en');

      setLocale('en');
      setDatasetLocaleHint('nwtsty-i');
      expect(getLocale()).toBe('en');
      expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('en');
   });

   it('setLocale overrides ?lang= and rewrites it in the URL', () => {
      window.history.replaceState({}, '', '/about?lang=it&ds=nwt');
      resetLocaleForTests();
      setLocale('en');
      expect(getLocale()).toBe('en');
      expect(window.location.search).toBe('?lang=en&ds=nwt');
   });

   it('survives blocked localStorage', () => {
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
         throw new DOMException('blocked', 'SecurityError');
      });
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
         throw new DOMException('blocked', 'SecurityError');
      });
      resetLocaleForTests();
      expect(getLocale()).toBe('en');
      expect(() => setLocale('it')).not.toThrow();
      expect(getLocale()).toBe('en');
   });

   it('re-renders hooks on change', () => {
      const { result, unmount } = renderHook(() => ({ locale: useLocale(), t: useT(), format: useFormat() }));

      expect(result.current.locale).toBe('en');
      expect(result.current.t('shell.nav.home')).toBe('Home');
      expect(result.current.format.formatNumber(1234.5)).toBe('1,234.5');

      act(() => setLocale('it'));
      expect(result.current.locale).toBe('it');
      expect(result.current.t('shell.nav.read')).toBe('Leggi');
      expect(result.current.format.formatNumber(12345.5)).toBe('12.345,5');
      expect(document.documentElement.lang).toBe('it');
      unmount();
   });
});

describe('translation', () => {
   it('returns the current locale with English fallback', () => {
      expect(t('shell.nav.home')).toBe('Home');
      expect(translate('it', 'shell.loading')).toBe('Caricamento…');
      // A key missing in Italian falls back to English, an unknown key to itself.
      expect(translate('it', 'nope.missing' as MessageKey)).toBe('nope.missing');
   });

   it('interpolates placeholders and leaves unknown ones', () => {
      expect(t('verse.connections.count', { count: 12 })).toBe('12 connections');
      expect(interpolate('{a} {b}', { a: 1 })).toBe('1 {b}');
      expect(interpolate('no vars {a}')).toBe('no vars {a}');
      expect(interpolate('{a', { a: 1 })).toBe('{a');
   });

   it('selects plural branches per locale', () => {
      const template = '{count, plural, =0 {none} one {# verse} other {# verses in {book}}}';

      expect(interpolate(template, { count: 0, book: 'John' }, 'en')).toBe('none');
      expect(interpolate(template, { count: 1, book: 'John' }, 'en')).toBe('1 verse');
      expect(interpolate(template, { count: 1200, book: 'John' }, 'en')).toBe('1,200 verses in John');
      expect(interpolate(template, { count: 1200, book: 'Giovanni' }, 'it')).toBe('1200 verses in Giovanni');
      expect(translate('it', 'timeline.set.count', { count: 2 })).toBe('2 voci');
      expect(translate('it', 'timeline.set.count', { count: 1 })).toBe('1 voce');
   });

   it('formats numbers, percents and dates by locale', () => {
      expect(formatNumber(65666)).toBe('65,666');
      expect(formatPercent(3, 31_078)).toBe('<1%');
      setLocale('it');
      expect(formatNumber(65666)).toBe('65.666');
      expect(formatPercent(1, 4)).toBe('25%');
      expect(formatDateIn('it', '2026-08-01T12:00:00Z', { dateStyle: 'long', timeZone: 'UTC' })).toBe('1 agosto 2026');
      expect(formatDateIn('en', 'not a date')).toBe('');
   });
});

describe('it.ts parity', () => {
   const placeholders = (value: string): string =>
      [ ...new Set([ ...value.matchAll(/\{\s*(\w+)\s*(?:,\s*plural\s*,|\})/g) ].map((match) => match[1])) ].sort().join(',');

   it('has no keys that English lacks, and matching placeholders', () => {
      for (const [ key, value ] of Object.entries(itMessages)) {
         expect(key in en, `unknown Italian key ${key}`).toBe(true);
         expect(placeholders(value as string), key).toBe(placeholders(en[key as MessageKey]));
      }
   });

   it('puts no full stop after a year or a date: “B.C.E.” and “a.E.V.” bring their own', () => {
      const doubled = [ en, itMessages ].flatMap((messages) => Object.entries(messages)
         .filter(([ key, value ]) => key.startsWith('timeline.') && /\{(years?|dates?|range|from|to)\}\./.test(value as string)).map(([ key ]) => key));

      expect(doubled).toEqual([]);
   });

   it('the check script sees the same keys as TypeScript', () => {
      const parsed = [ ...enSource.matchAll(/^\s*(['"])([\w.-]+)\1\s*:/gm) ].map((match) => match[2]);

      expect(parsed.sort()).toEqual(Object.keys(en).sort());
   });
});

describe('lazy dictionaries', () => {
   // A fresh copy of the i18n modules with nothing loaded (setup.ts preloads the shared copy).
   async function freshI18n(): Promise<typeof import('./index')> {
      vi.resetModules();

      return import('./index');
   }

   it('keeps dictionaries out of the entry: nothing is loaded until initI18n()', async () => {
      const i18n = await freshI18n();

      expect(i18n.isLocaleLoaded('en')).toBe(false);
      expect(i18n.isLocaleLoaded('it')).toBe(false);
      expect(i18n.t('shell.nav.home')).toBe('shell.nav.home');
      expect(i18n.hasMessage('shell.nav.home')).toBe(false);

      await expect(i18n.initI18n()).resolves.toBe('en');
      expect(i18n.isLocaleLoaded('en')).toBe(true);
      expect(i18n.isLocaleLoaded('it')).toBe(false);
      expect(i18n.t('shell.nav.home')).toBe('Home');
      expect(i18n.hasMessage('shell.nav.home')).toBe(true);
   });

   it('initI18n() loads only the locale resolved from ?lang=', async () => {
      window.history.replaceState({}, '', '/about?lang=it');
      const i18n = await freshI18n();
      const requestIdle = vi.fn();
      vi.stubGlobal('requestIdleCallback', requestIdle);

      try {
         await expect(i18n.initI18n()).resolves.toBe('it');
         expect(i18n.isLocaleLoaded('it')).toBe(true);
         expect(i18n.isLocaleLoaded('en')).toBe(false);
         expect(requestIdle).not.toHaveBeenCalled();
         expect(i18n.getRenderedLocale()).toBe('it');
         expect(i18n.t('shell.nav.read')).toBe('Leggi');
      } finally {
         vi.unstubAllGlobals();
      }
   });

   it('follows the same resolution order (stored choice over navigator)', async () => {
      setNavigatorLanguages([ 'it-IT' ]);
      window.localStorage.setItem(LOCALE_STORAGE_KEY, 'en');
      const i18n = await freshI18n();

      await expect(i18n.initI18n()).resolves.toBe('en');
      expect(i18n.isLocaleLoaded('it')).toBe(false);
   });

   it('switching loads the other dictionary, then re-renders hooks (no raw keys in between)', async () => {
      const i18n = await freshI18n();

      await i18n.initI18n();
      const { result, unmount } = renderHook(() => ({ locale: i18n.useLocale(), t: i18n.useT() }));

      expect(result.current.t('shell.nav.read')).toBe('Read');

      act(() => i18n.setLocale('it'));
      // Requested immediately, rendered once the chunk is in: the UI stays English meanwhile.
      expect(i18n.getLocale()).toBe('it');
      expect(result.current.locale).toBe('en');
      expect(result.current.t('shell.nav.read')).toBe('Read');

      await waitFor(() => expect(result.current.locale).toBe('it'));
      expect(i18n.isLocaleLoaded('it')).toBe(true);
      expect(result.current.t('shell.nav.read')).toBe('Leggi');

      // Back to English: already loaded, so the switch is synchronous.
      act(() => i18n.setLocale('en'));
      expect(result.current.locale).toBe('en');
      expect(result.current.t('shell.nav.read')).toBe('Read');
      unmount();
   });

   it('shares one request between concurrent loads', async () => {
      const i18n = await freshI18n();
      const first = i18n.loadPart('it', 'core');

      expect(i18n.loadPart('it', 'core')).toBe(first);
      await first;
      expect(i18n.translate('it', 'shell.loading')).toBe('Caricamento…');
   });
});

describe('dictionary parts', () => {
   async function freshI18n(): Promise<typeof import('./index')> {
      vi.resetModules();

      return import('./index');
   }

   afterEach(() => {
      vi.doUnmock('virtual:i18n/it-timeline');
      vi.doUnmock('virtual:i18n/en-timeline');
      vi.doUnmock('virtual:i18n/it-core');
      vi.useRealTimers();
   });

   it('switches to English although an English part in use fails, and fills it in when back online (m-5, m-6)', async () => {
      window.history.replaceState({}, '', '/timeline?lang=it');
      let fail = true;
      vi.doMock('virtual:i18n/en-timeline', async (importOriginal) => {
         if (fail) throw new Error('offline');

         return importOriginal();
      });
      const i18n = await freshI18n();

      await i18n.initI18n();
      await i18n.loadMessages('timeline');
      const { result, unmount } = renderHook(() => ({ locale: i18n.useLocale(), t: i18n.useT() }));

      expect(result.current.t('timeline.set.checked')).toBe('Solo verificata');
      act(() => i18n.setLocale('en'));
      // English, as asked: not stuck in Italian with <html lang="en">.
      await waitFor(() => expect(result.current.locale).toBe('en'));
      expect(result.current.t('shell.nav.read')).toBe('Read');
      expect(i18n.isPartLoaded('en', 'timeline')).toBe(false);

      fail = false;
      act(() => {
         window.dispatchEvent(new Event('online'));
      });
      await waitFor(() => expect(result.current.t('timeline.set.checked')).toBe('Verified only'));
      unmount();
   });

   it('fetches a failed page part again after a wait, without leaving the page (m-6)', async () => {
      let fail = true;
      vi.doMock('virtual:i18n/en-timeline', async (importOriginal) => {
         if (fail) throw new Error('offline');

         return importOriginal();
      });
      const i18n = await freshI18n();

      await i18n.initI18n();
      const { result, unmount } = renderHook(() => i18n.useT()('timeline.set.checked'));

      vi.useFakeTimers({ toFake: [ 'setTimeout', 'clearTimeout' ] });
      await expect(i18n.loadMessages('timeline')).rejects.toThrow();
      expect(result.current).toBe('timeline.set.checked');

      fail = false;
      await act(async () => {
         await vi.advanceTimersByTimeAsync(4_000);
      });
      vi.useRealTimers();
      await waitFor(() => expect(result.current).toBe('Verified only'));
      unmount();
   });

   it('renders English (and says so) when the Italian core cannot be fetched at boot (m-8)', async () => {
      window.history.replaceState({}, '', '/?lang=it');
      vi.doMock('virtual:i18n/it-core', () => {
         throw new Error('offline');
      });
      const i18n = await freshI18n();

      await expect(i18n.initI18n()).resolves.toBe('en');
      expect(i18n.getRenderedLocale()).toBe('en');
      expect(i18n.t('shell.nav.read')).toBe('Read');
   });

   it('warming a part does not make a language switch wait for it', async () => {
      const i18n = await freshI18n();

      await i18n.initI18n();
      await i18n.loadMessages('timeline', { use: false });
      expect(i18n.isPartLoaded('en', 'timeline')).toBe(true);

      i18n.setLocale('it');
      await waitFor(() => expect(i18n.getRenderedLocale()).toBe('it'));
      expect(i18n.isPartLoaded('it', 'timeline')).toBe(false);
   });

   it('switches to a language whose part keeps failing, with the English part standing in', async () => {
      vi.doMock('virtual:i18n/it-timeline', () => {
         throw new Error('offline');
      });
      const i18n = await freshI18n();

      await i18n.initI18n();
      await i18n.loadMessages('timeline');
      const { result, unmount } = renderHook(() => ({ locale: i18n.useLocale(), t: i18n.useT() }));

      act(() => i18n.setLocale('it'));
      await waitFor(() => expect(result.current.locale).toBe('it'));
      expect(i18n.isPartLoaded('it', 'timeline')).toBe(false);
      expect(result.current.t('shell.nav.read')).toBe('Leggi');
      expect(result.current.t('timeline.set.checked')).toBe('Verified only');

      // And back and forth again: never stuck.
      act(() => i18n.setLocale('en'));
      expect(result.current.locale).toBe('en');
      act(() => i18n.setLocale('it'));
      await waitFor(() => expect(result.current.locale).toBe('it'));
      unmount();
   });

   it('a part that arrives on time re-renders nothing', async () => {
      const i18n = await freshI18n();
      const { getMessagesVersion } = await import('./dictionaries');

      await i18n.initI18n();
      await i18n.loadMessages('timeline');
      await i18n.loadMessages('bible', { use: false });
      i18n.setLocale('it');
      await waitFor(() => expect(i18n.getRenderedLocale()).toBe('it'));
      expect(getMessagesVersion()).toBe(0);
   });

   it('re-renders translations when a part that failed arrives on a retry', async () => {
      let fail = true;
      vi.doMock('virtual:i18n/en-timeline', async (importOriginal) => {
         if (fail) throw new Error('offline');

         return importOriginal();
      });
      const i18n = await freshI18n();

      await i18n.initI18n();
      // The text as rendered: it only changes if the hook re-renders.
      const { result, unmount } = renderHook(() => i18n.useT()('timeline.set.checked'));

      await expect(i18n.loadMessages('timeline')).rejects.toThrow();
      expect(result.current).toBe('timeline.set.checked');

      fail = false;
      await i18n.loadMessages('timeline');
      await waitFor(() => expect(result.current).toBe('Verified only'));
      unmount();
   });

   it('boots with core only; a page part loads on demand', async () => {
      const i18n = await freshI18n();

      await i18n.initI18n();
      expect(i18n.isPartLoaded('en', 'core')).toBe(true);
      expect(i18n.isPartLoaded('en', 'timeline')).toBe(false);
      expect(i18n.isPartLoaded('en', 'submissions')).toBe(false);
      // Shell keys of the on-demand namespaces ship in core (parts.ts CORE_KEEP).
      expect(i18n.t('timeline.view.map.title')).toBe(en['timeline.view.map.title']);
      expect(i18n.t('timeline.set.checked')).toBe('timeline.set.checked');

      await i18n.loadMessages('timeline');
      expect(i18n.isPartLoaded('en', 'timeline')).toBe(true);
      expect(i18n.isPartLoaded('it', 'timeline')).toBe(false);
      expect(i18n.t('timeline.set.checked')).toBe('Verified only');
   });

   it('a language switch waits for every part in use (no raw keys in between)', async () => {
      const i18n = await freshI18n();

      await i18n.initI18n();
      await i18n.loadMessages('submissions');
      const { result, unmount } = renderHook(() => ({ locale: i18n.useLocale(), t: i18n.useT() }));

      act(() => i18n.setLocale('it'));
      expect(result.current.locale).toBe('en');
      expect(result.current.t('submit.instructions.title')).toBe(en['submit.instructions.title']);

      await waitFor(() => expect(result.current.locale).toBe('it'));
      expect(i18n.isPartLoaded('it', 'core')).toBe(true);
      expect(i18n.isPartLoaded('it', 'submissions')).toBe(true);
      // Not in use: not fetched.
      expect(i18n.isPartLoaded('it', 'timeline')).toBe(false);
      expect(result.current.t('submit.instructions.title')).toBe(itMessages['submit.instructions.title']);
      unmount();
   });

   it('a part asked for during a switch loads in both languages', async () => {
      const i18n = await freshI18n();

      await i18n.initI18n();
      i18n.setLocale('it');
      await i18n.loadMessages('timeline');
      // The UI may still be English: both have the part.
      expect(i18n.isPartLoaded('en', 'timeline')).toBe(true);
      expect(i18n.isPartLoaded('it', 'timeline')).toBe(true);
      await waitFor(() => expect(i18n.getRenderedLocale()).toBe('it'));
      expect(i18n.t('timeline.set.checked')).toBe('Solo verificata');
   });

   it('falls back to the English part when the Italian one cannot be fetched', async () => {
      window.history.replaceState({}, '', '/timeline?lang=it');
      const i18n = await freshI18n();

      vi.doMock('virtual:i18n/it-timeline', () => {
         throw new Error('offline');
      });
      await expect(i18n.initI18n()).resolves.toBe('it');
      await expect(i18n.loadMessages('timeline')).resolves.toBeUndefined();
      expect(i18n.isPartLoaded('it', 'timeline')).toBe(false);
      expect(i18n.isPartLoaded('en', 'timeline')).toBe(true);
      expect(i18n.t('timeline.set.checked')).toBe('Verified only');
      expect(i18n.t('shell.nav.read')).toBe('Leggi');
   });
});
