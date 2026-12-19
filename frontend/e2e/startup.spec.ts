import { expect, test } from '@playwright/test';

import { gotoReady, isMobileProject } from './support';
import { serveTimelineFixture } from './timelineFixture';

test('checked timeline data starts while the view chunk is still loading', async ({ page }) => {
   await serveTimelineFixture(page);
   let releaseView!: () => void;
   const holdView = new Promise<void>(resolve => { releaseView = resolve; });
   await page.route(/\/assets\/MainView-[^/]+\.js$/, async route => {
      await holdView;
      await route.continue();
   });

   try {
      const request = page.waitForRequest(/\/generated\/timeline\/checked\/chapters\.json\?v=/);
      await page.goto('/timeline?set=checked', { waitUntil: 'domcontentloaded' });
      await request;
   } finally {
      releaseView();
   }
   await expect(page.locator('.main-drawing')).toBeVisible();
});

test('keyboard focus warms the destination view without navigating', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo), 'Desktop timeline subnav');
   await serveTimelineFixture(page);
   await gotoReady(page, '/timeline?set=checked');

   const tree = page.getByRole('navigation', { name: 'Pages' }).getByRole('link', { name: 'Family tree' });
   const request = page.waitForRequest(/\/generated\/timeline\/checked\/people-minor\.json\?v=/);
   await tree.focus();
   await request;
   await expect(page).toHaveURL(/\/timeline\?set=checked$/);
   await expect(tree).toBeFocused();
});

test('Home waits for idle to fetch example text and keeps only the active dictionary', async ({ page }) => {
   await page.addInitScript(() => {
      const callbacks = new Map<number, IdleRequestCallback>();
      let next = 0;
      window.requestIdleCallback = callback => { callbacks.set(++next, callback); return next; };
      window.cancelIdleCallback = id => { callbacks.delete(id); };
      Object.assign(window, {
         runStartupIdle: () => {
            for (const [ id, callback ] of callbacks) {
               callbacks.delete(id);
               callback({ didTimeout: false, timeRemaining: () => 10 });
            }
         },
         startupIdleCount: () => callbacks.size,
      });
   });
   const texts: string[] = [];
   const dictionaries: string[] = [];
   page.on('request', request => {
      const path = new URL(request.url()).pathname;
      if (path.includes('/verse-text/')) texts.push(path);
      const dictionary = /\/assets\/i18n-([a-z]+-[a-z]+)-[^/]+\.js$/.exec(path);
      if (dictionary) dictionaries.push(dictionary[1]);
   });

   await gotoReady(page, '/?lang=it');
   await page.locator('#home-examples-title').scrollIntoViewIfNeeded();
   type StartupWindow = typeof window & { startupIdleCount(): number; runStartupIdle(): void };
   await expect.poll(() => page.evaluate(() => (window as StartupWindow).startupIdleCount())).toBeGreaterThanOrEqual(2);
   expect(texts).toEqual([]);
   // Home renders with the core part of the Italian dictionary only.
   expect(dictionaries).toEqual([ 'it-core' ]);
   await page.evaluate(() => (window as StartupWindow).runStartupIdle());
   await expect.poll(() => texts.length).toBe(4);
   // Idle page warming fetches the other pages' parts, still only in Italian.
   await expect.poll(() => [ ...dictionaries ].sort()).toEqual([ 'it-about', 'it-bible', 'it-core', 'it-insights', 'it-submissions', 'it-timeline' ]);
});
