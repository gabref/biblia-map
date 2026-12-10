import { afterEach, describe, expect, it, vi } from 'vitest';

/** Fresh i18n + registry modules with nothing loaded (setup.ts preloads the shared copy). */
async function fresh(): Promise<{ i18n: typeof import('../i18n'); registry: typeof import('./pageRegistry') }> {
   vi.resetModules();
   const i18n = await import('../i18n');
   const registry = await import('./pageRegistry');

   await i18n.initI18n();

   return { i18n, registry };
}

describe('page dictionary parts', () => {
   afterEach(() => {
      vi.doUnmock('virtual:i18n/en-submissions');
      vi.doUnmock('virtual:i18n/it-submissions');
      window.localStorage.clear();
      window.history.replaceState({}, '', '/');
   });

   it('a page renders even when its part cannot be fetched in any language, and the next navigation retries', async () => {
      let fail = true;
      const flaky = async (importOriginal: () => Promise<unknown>) => {
         if (fail) throw new Error('offline');

         return importOriginal();
      };
      vi.doMock('virtual:i18n/en-submissions', flaky);
      vi.doMock('virtual:i18n/it-submissions', flaky);
      const { i18n, registry } = await fresh();

      // The page module still arrives: the shell renders it (with keys for that part) instead of failing.
      await expect(registry.pageLoaders.researchPrivacy()).resolves.toHaveProperty('default');
      expect(i18n.isPartLoaded('en', 'submissions')).toBe(false);

      fail = false;
      await registry.loadPageMessages('researchPrivacy');
      expect(i18n.isPartLoaded('en', 'submissions')).toBe(true);
   });

   it('warming a page fetches its part without putting it in use; rendering it does', async () => {
      const { i18n, registry } = await fresh();

      await registry.pageLoaders.contribute();
      expect(i18n.isPartLoaded('en', 'submissions')).toBe(true);
      i18n.setLocale('it');
      await vi.waitFor(() => expect(i18n.getRenderedLocale()).toBe('it'));
      expect(i18n.isPartLoaded('it', 'submissions')).toBe(false);

      await registry.loadPageMessages('contribute');
      expect(i18n.isPartLoaded('it', 'submissions')).toBe(true);
   });
});
