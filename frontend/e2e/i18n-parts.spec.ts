import { expect, test, type Page, type TestInfo } from '@playwright/test';

import { ROUTES as SWEEP_ROUTES, isMobileProject } from './support';

/**
 * The dictionaries ship as a core part plus on-demand parts (src/i18n/parts.ts). On a slow network no page may
 * show a raw message key while a part is on its way: not on first load, not on a language switch.
 */
const NAMESPACES = [ 'shell', 'about', 'home', 'verse', 'study', 'insights', 'timeline', 'research', 'read', 'submit', 'receipt', 'contribute', 'contrib', 'privacy', 'styleguide' ];
const DICTIONARY_PART = /\/assets\/i18n-[a-z]+-[a-z]+-[^/]+\.js$/;
const DELAY_MS = 900;

type KeyWindow = Window & { rawKeys: string[] };

/** Records every message key that reaches the DOM (text, title, labels) from the first byte on. */
async function watchRawKeys(page: Page): Promise<void> {
   await page.addInitScript((namespaces: string[]) => {
      const pattern = new RegExp(`\\b(?:${namespaces.join('|')})\\.[a-zA-Z][\\w-]*(?:\\.[\\w-]+)*`, 'g');
      const attributes = [ 'aria-label', 'title', 'placeholder', 'alt' ];
      const seen: string[] = [];
      const check = (value: string | null | undefined, where: string): void => {
         for (const key of value?.match(pattern) ?? []) seen.push(`${key} (${where} on ${location.pathname})`);
      };
      const scan = (node: Node): void => {
         if (node.nodeType === Node.TEXT_NODE) {
            if (!node.parentElement?.closest('script, style')) check(node.textContent, 'text');
            return;
         }

         if (!(node instanceof Element) || node.matches('script, style')) return;

         attributes.forEach((name) => check(node.getAttribute(name), name));
         node.childNodes.forEach(scan);
      };

      (window as unknown as KeyWindow).rawKeys = seen;
      new MutationObserver((records) => {
         for (const record of records) {
            if (record.type === 'childList') record.addedNodes.forEach(scan);
            else if (record.type === 'characterData') scan(record.target);
            else if (record.target instanceof Element && record.attributeName) check(record.target.getAttribute(record.attributeName), record.attributeName);
         }
      }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: attributes });
   }, NAMESPACES);
}

async function slowDictionaries(page: Page, requested: string[] = []): Promise<void> {
   await page.route(DICTIONARY_PART, async (route) => {
      requested.push(/i18n-([a-z]+-[a-z]+)-/.exec(route.request().url())?.[1] ?? '?');
      await new Promise((resolve) => setTimeout(resolve, DELAY_MS));
      await route.continue();
   });
}

async function rawKeys(page: Page): Promise<string[]> {
   return page.evaluate(() => (window as unknown as KeyWindow).rawKeys);
}

/** The part a route renders with (src/i18n/parts.ts and the page loaders), without the locale. */
function partOf(path: string): string | undefined {
   if (/^\/(verse|read|study)\b/.test(path)) return 'bible';
   if (/^\/(insights|book)\b/.test(path)) return 'insights';
   if (/^\/about\b/.test(path)) return 'about';
   if (/^\/research\/(submit|privacy|status)\b|^\/contribute\b/.test(path)) return 'submissions';
   if (/^\/(timeline|research)\b/.test(path)) return 'timeline';

   return undefined;
}

// Every route of the a11y sweep, plus the submission pages.
const ROUTES: ReadonlyArray<{ path: string; part?: string }> = [
   ...SWEEP_ROUTES.map(({ path }) => path),
   '/research/submit',
   '/research/privacy',
].map((path) => {
   const part = partOf(path);

   return { path, part: part && `${/[?&]lang=it\b/.test(path) ? 'it' : 'en'}-${part}` };
});

test.describe('dictionary parts on a slow network', () => {
   for (const { path, part } of ROUTES) {
      test(`${path} never shows a raw key`, async ({ page }) => {
         const requested: string[] = [];
         await watchRawKeys(page);
         await slowDictionaries(page, requested);
         await page.goto(path);
         await expect(page.locator('main h1').first()).toBeVisible({ timeout: 15_000 });
         await page.waitForLoadState('networkidle');
         if (part) expect(requested).toContain(part);
         expect(await rawKeys(page)).toEqual([]);
      });
   }

   test('a language switch on a Timeline page waits for the Italian parts', async ({ page }, testInfo: TestInfo) => {
      const requested: string[] = [];
      await watchRawKeys(page);
      await page.goto('/timeline/map');
      await expect(page.locator('main h1').first()).toBeVisible({ timeout: 15_000 });
      await page.waitForLoadState('networkidle');
      await slowDictionaries(page, requested);

      if (isMobileProject(testInfo)) {
         await page.getByRole('button', { name: 'Edition and display' }).click();
         await page.getByRole('dialog').getByRole('button', { name: 'IT, Italiano' }).click();
      } else {
         await page.locator('.sidebar .language-switcher').getByRole('button', { name: 'IT, Italiano' }).click();
      }

      await expect(page.locator('html')).toHaveAttribute('lang', 'it');
      await expect(page.getByRole('navigation', { name: 'Pagine' }).first()).toBeAttached();
      expect(requested).toEqual(expect.arrayContaining([ 'it-core', 'it-timeline' ]));
      await page.waitForLoadState('networkidle');
      expect(await rawKeys(page)).toEqual([]);
   });
});
