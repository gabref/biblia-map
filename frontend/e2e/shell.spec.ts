import { expect, test, type Page, type TestInfo } from '@playwright/test';

import { gotoReady, isMobileProject } from './support';

/** On a phone the theme, language and edition controls live in the settings sheet. */
async function openSettingsIfPhone(page: Page, testInfo: TestInfo): Promise<void> {
   if (isMobileProject(testInfo)) {
      await page.getByRole('button', { name: /Edition and display|Edizione e aspetto/ }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
   }
}

test.describe('app shell', () => {
   test('reserves the phone credit row while a page is loading', async ({ page }, testInfo) => {
      test.skip(!isMobileProject(testInfo), 'phone layout');
      let releasePage!: () => void;
      const pageGate = new Promise<void>(resolve => { releasePage = resolve; });
      await page.route('**/assets/StudyPage-*.js', async route => {
         await pageGate;
         await route.continue();
      });

      const credit = page.locator('.mobile-credit');
      try {
         await page.goto('/study', { waitUntil: 'domcontentloaded' });
         await expect(page.locator('.route-view > .loading-shimmer')).toBeVisible();
         await expect(credit).toHaveCSS('visibility', 'hidden');
         expect(await credit.evaluate(row => row.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
      } finally {
         releasePage();
      }

      await expect(credit.getByRole('link', { name: 'About', exact: true })).toBeVisible();
      await expect(credit.getByRole('button', { name: 'Keyboard shortcuts' })).toHaveCount(0);
   });

   test('dark by default with no stored choice; switching to light persists', async ({ page }, testInfo) => {
      // The context emulates a light OS (playwright.config.ts): dark must still win.
      await gotoReady(page, '/');
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
      expect(await page.evaluate(() => localStorage.getItem('bibliamap-theme'))).toBeNull();

      await openSettingsIfPhone(page, testInfo);
      await page.getByRole('button', { name: 'Switch to light theme' }).click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
      await page.reload();
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
      // The toggle steps dark → light → system: from light, the next step is "match the device".
      await openSettingsIfPhone(page, testInfo);
      await expect(page.getByRole('button', { name: 'Match the device theme' })).toBeVisible();
   });

   test('the language switch changes the navigation text EN ↔ IT and persists', async ({ page }, testInfo) => {
      const phone = isMobileProject(testInfo);

      await gotoReady(page, '/');

      const nav = page.locator('nav.nav-list');
      // Phone tabs use the short labels (shell.tab.*); wider screens keep the full ones.
      const read = 'Read';
      const readIt = 'Leggi';
      const study = phone ? 'Mio studio' : 'Il mio studio';

      await expect(nav.getByRole('link', { name: read, exact: true })).toBeVisible();
      await openSettingsIfPhone(page, testInfo);
      await page.getByRole('button', { name: 'IT, Italiano' }).click();
      await expect(page.locator('html')).toHaveAttribute('lang', 'it');
      if (phone) await page.keyboard.press('Escape');
      await expect(nav.getByRole('link', { name: readIt, exact: true })).toBeVisible();
      await expect(nav.getByRole('link', { name: 'Il mio studio', exact: true })).toBeVisible();
      await expect(nav.getByRole('link', { name: 'Il mio studio', exact: true })).toContainText(study);

      await page.reload();
      await expect(nav.getByRole('link', { name: readIt, exact: true })).toBeVisible();

      await openSettingsIfPhone(page, testInfo);
      await page.getByRole('button', { name: 'EN, English' }).click();
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      if (phone) await page.keyboard.press('Escape');
      await expect(nav.getByRole('link', { name: 'My study', exact: true })).toBeVisible();
   });

   test('the bottom navigation is visible on phones and pinned to the bottom', async ({ page }, testInfo) => {
      test.skip(!isMobileProject(testInfo), 'phone layout');

      await gotoReady(page, '/verse/john/3/16');

      const nav = page.getByRole('navigation', { name: 'Pages' });

      await expect(nav).toBeVisible();
      for (const name of [ 'Home', 'Study', 'Read', 'Insights', 'Timeline', 'My study' ]) {
         await expect(nav.getByRole('link', { name, exact: true })).toBeInViewport();
      }
      await expect(nav.getByRole('link')).toHaveCount(6);
      await expect(nav.getByRole('link', { name: 'Research', exact: true })).toHaveCount(0);

      const box = await nav.boundingBox();
      const height = page.viewportSize()?.height ?? 0;

      expect(box).not.toBeNull();
      expect(Math.round((box?.y ?? 0) + (box?.height ?? 0))).toBeGreaterThanOrEqual(height - 2);

      await nav.getByRole('link', { name: 'Read', exact: true }).click();
      await expect(page).toHaveURL(/\/read\/john\/3/);
      await expect(nav.getByRole('link', { name: 'Read', exact: true })).toHaveAttribute('aria-current', 'page');
   });

   test('phone top bar: 44px targets, the search field opens the palette, Research keeps Timeline current', async ({ page }, testInfo) => {
      test.skip(!isMobileProject(testInfo), 'phone layout');

      await gotoReady(page, '/research');

      const nav = page.getByRole('navigation', { name: 'Pages' });

      await expect(nav.getByRole('link', { name: 'Timeline', exact: true })).toHaveAttribute('aria-current', 'page');

      const search = page.getByRole('button', { name: 'Search a verse' });
      const settings = page.getByRole('button', { name: 'Edition and display' });

      for (const control of [ search, settings, page.locator('.sidebar .brand') ]) {
         const box = await control.boundingBox();

         expect(box?.height ?? 0).toBeGreaterThanOrEqual(43.5);
         expect(box?.width ?? 0).toBeGreaterThanOrEqual(43.5);
      }

      await expect(search).toContainText('Search a verse');
      await search.click();
      await expect(page.getByRole('dialog')).toBeVisible();
   });

   test('the top bar keeps its normal height and can grow at 200% text', async ({ page, isMobile }) => {
      await page.setViewportSize({ width: isMobile ? 360 : 768, height: 1024 });
      await gotoReady(page, '/');
      const bar = page.locator('.sidebar');
      const normal = (await bar.boundingBox())!;
      expect(normal.height).toBe(isMobile ? 56 : 62);
      // Enlarge the text, not the box or viewport, as text-only browser zoom would.
      await page.addStyleTag({ content: isMobile
         ? '.sidebar .search-trigger__short { font-size: 200%; }'
         : '.sidebar .brand-title { font-size: 200%; }' });
      const text = bar.locator(isMobile ? '.search-trigger__short' : '.brand-title');
      const [grown, content] = await Promise.all([bar.boundingBox(), text.boundingBox()]);
      expect(grown!.height).toBeGreaterThanOrEqual(normal.height);
      expect(content!.y).toBeGreaterThanOrEqual(grown!.y);
      expect(content!.y + content!.height).toBeLessThanOrEqual(grown!.y + grown!.height);
   });

   test('touch-tablet top bar and published height are 68px', async ({ page, isMobile }) => {
      test.skip(!isMobile, 'coarse pointer');
      await page.setViewportSize({ width: 768, height: 1024 });
      await gotoReady(page, '/');
      await expect(page.locator('.sidebar')).toHaveCSS('height', '68px');
      await expect(page.locator('html')).toHaveCSS('--topbar-h', '68px');
   });

   test('the sticky Reading controls follow the real height of a grown top bar', async ({ page, isMobile }) => {
      test.skip(!isMobile, 'phone top bar');
      await page.setViewportSize({ width: 360, height: 800 });
      await gotoReady(page, '/read/john/3');
      const bar = page.locator('.sidebar');
      const nav = page.locator('.read-nav');
      await expect(bar).toHaveCSS('height', '56px');
      const zoom = await page.addStyleTag({ content: '.sidebar .search-trigger__short { font-size: 200%; }' });
      await expect.poll(async () => (await bar.boundingBox())!.height).toBeGreaterThan(56);
      await page.evaluate(() => window.scrollTo({ top: 500, behavior: 'instant' }));
      const gap = async () => {
         const [header, controls] = await Promise.all([bar.boundingBox(), nav.boundingBox()]);
         return Math.abs(controls!.y - header!.y - header!.height);
      };
      await expect.poll(gap).toBeLessThanOrEqual(1);
      await zoom.evaluate(style => {
         if (!(style instanceof HTMLStyleElement)) throw new Error('Expected the injected zoom stylesheet');
         style.remove();
      });
      await expect(nav).toHaveCSS('top', '56px');
      await expect.poll(gap).toBeLessThanOrEqual(1);
   });

   test('shared sheet close is 44px on a touch tablet', async ({ page, isMobile }) => {
      test.skip(!isMobile, 'coarse pointer');
      await page.setViewportSize({ width: 768, height: 1024 });
      await gotoReady(page, '/timeline/spiral');
      await page.getByRole('button', { name: 'Filters' }).click();
      const close = page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true });
      const box = (await close.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
      await close.tap();
      await expect(close).toBeHidden();
   });

   test('the tab bar hides while a text field has focus', async ({ page }, testInfo) => {
      test.skip(!isMobileProject(testInfo), 'phone layout');

      await gotoReady(page, '/research');

      const nav = page.locator('nav.nav-list');
      const field = page.locator('main input:not([type="checkbox"], [type="radio"], [type="range"])').first();

      await expect(nav).toBeVisible();
      await field.focus();
      await page.keyboard.type('a');
      await expect(nav).toBeHidden();
      await field.blur();
      await expect(nav).toBeVisible();
   });
});

test.describe('collapsible left menu', () => {
   test('folds to a 64px rail, keeps names, and the choice survives a reload', async ({ page }, testInfo) => {
      test.skip(isMobileProject(testInfo), 'desktop layout');
      await gotoReady(page, '/research');
      const sidebar = page.locator('.sidebar');
      expect((await sidebar.boundingBox())?.width).toBe(248);

      const toggle = page.getByRole('button', { name: 'Collapse the menu to icons' });
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      await toggle.click();
      await expect(page.getByRole('button', { name: 'Expand the menu' })).toHaveAttribute('aria-expanded', 'false');
      await expect.poll(async () => (await sidebar.boundingBox())?.width).toBe(64);

      const research = page.getByRole('navigation', { name: 'Pages' }).getByRole('link', { name: 'Research' });
      await expect(research).toHaveAttribute('title', 'Research');
      await expect(research).toHaveAttribute('aria-current', 'page');
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

      await page.reload();
      await expect(page.getByRole('button', { name: 'Expand the menu' })).toBeVisible();
      await page.getByRole('button', { name: 'Expand the menu' }).click();
      await expect.poll(async () => (await sidebar.boundingBox())?.width).toBe(248);
   });
});

test.describe('collapsible left menu: focus', () => {
   test('focus moves to the toggle when another tab folds the menu under it', async ({ page, context }, testInfo) => {
      test.skip(isMobileProject(testInfo), 'desktop layout');
      await gotoReady(page, '/research');
      await page.locator('.sidebar .language-switcher button').first().focus();
      const other = await context.newPage();
      await other.goto('/research');
      await other.evaluate(() => localStorage.setItem('biblia-map:navRail', '1'));
      await expect(page.locator('.app-shell')).toHaveClass(/is-rail/);
      await expect(page.getByRole('button', { name: 'Expand the menu' })).toBeFocused();
      await other.close();
      await page.bringToFront();
   });

});

test.describe('rail: timeline views flyout', () => {
   test('is there on the first paint of a menu stored folded, even when its chunk is slow', async ({ page }, testInfo) => {
      test.skip(isMobileProject(testInfo), 'desktop layout');
      // Slower than everything else at boot: the first render must wait for it rather than race it.
      await page.route(/\/assets\/RailViewsFlyout-[^/]+\.js$/, async route => {
         await new Promise(resolve => setTimeout(resolve, 1000));
         await route.continue();
      });
      await page.addInitScript(() => {
         localStorage.setItem('biblia-map:navRail', '1');
         const target = window as Window & { flyoutWithSidebar?: boolean };
         new MutationObserver((_, observer) => {
            if (!document.querySelector('.sidebar')) return;
            target.flyoutWithSidebar = document.querySelector('.sidebar .rail-views__button') !== null;
            observer.disconnect();
         }).observe(document, { subtree: true, childList: true });
      });
      await gotoReady(page, '/timeline/map');
      // Recorded once, by the observer, at the commit that first put the menu on the page.
      await expect.poll(() => page.evaluate(() => (window as Window & { flyoutWithSidebar?: boolean }).flyoutWithSidebar)).toBe(true);
   });

   test('folding the menu by hand shows the flyout at once', async ({ page }, testInfo) => {
      test.skip(isMobileProject(testInfo), 'desktop layout');
      await gotoReady(page, '/timeline/map');
      await page.getByRole('button', { name: 'Collapse the menu to icons' }).click();
      await page.getByRole('button', { name: 'Timeline views' }).click();
      await expect(page.getByRole('group', { name: 'Timeline views' })).toBeVisible();
   });

   test('reaches another view from the folded menu with the keyboard', async ({ page }, testInfo) => {
      test.skip(isMobileProject(testInfo), 'desktop layout');
      await page.addInitScript(() => localStorage.setItem('biblia-map:navRail', '1'));
      await gotoReady(page, '/timeline/map');
      const button = page.getByRole('button', { name: 'Timeline views' });
      await button.focus();
      await page.keyboard.press('Enter');
      const panel = page.getByRole('group', { name: 'Timeline views' });
      await expect(panel).toBeVisible();
      await expect(panel.getByRole('link', { name: 'Map in time' })).toHaveAttribute('aria-current', 'page');
      await page.keyboard.press('Escape');
      await expect(panel).toBeHidden();
      await expect(button).toBeFocused();
      await page.keyboard.press('Space');
      await panel.getByRole('link', { name: 'Regions and people' }).press('Enter');
      await expect(page).toHaveURL(/\/timeline\/regions/);
      await expect(panel).toBeHidden();
   });
});
