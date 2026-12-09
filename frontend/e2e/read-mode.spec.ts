import { expect, test, type Page } from '@playwright/test';

import { gotoReady, isMobileProject } from './support';

function verseButton(page: Page, verse: number) {
   return page.getByRole('button', { name: new RegExp(`^Verse ${verse}, \\d+ connections?`) });
}

/** The verse panel: a side column on wide screens, a bottom sheet on small ones. */
function versePanel(page: Page, mobile: boolean) {
   return mobile ? page.getByRole('dialog') : page.getByRole('complementary', { name: 'Connections' });
}

test.describe('read mode', () => {
   test('keeps the chapter navigation and toolbar in place as chapter data loads', async ({ page }, testInfo) => {
      let releaseChapter!: () => void;
      const chapterGate = new Promise<void>(resolve => { releaseChapter = resolve; });
      await page.route('**/adjacency/source/43.john.json', async route => {
         await chapterGate;
         await route.continue();
      });

      const rowTops = () => page.locator('.read-nav, .read-toolbar, .read-layout').evaluateAll(
         rows => rows.map(row => row.getBoundingClientRect().top),
      );
      let loadingTops: number[];
      try {
         await page.goto('/read/john/3', { waitUntil: 'domcontentloaded' });
         await expect(page.locator('.read-layout')).toHaveAttribute('aria-busy', 'true');
         await expect(page.locator('a.read-header__jw')).toHaveCount(0);
         await page.evaluate(async () => { await document.fonts.ready; });
         loadingTops = await rowTops();
         if (isMobileProject(testInfo)) {
            await expect(page.locator('.read-summary')).not.toBeInViewport();
         }
      } finally {
         releaseChapter();
      }

      await expect(page.getByRole('heading', { name: 'John 3', exact: true })).toBeVisible();
      await expect(page.locator('.read-layout')).toHaveAttribute('aria-busy', 'false');
      const loadedTops = await rowTops();
      expect(loadingTops).toHaveLength(3);
      expect(loadedTops).toHaveLength(3);
      loadedTops.forEach((top, index) => expect(Math.abs(top - loadingTops[index])).toBeLessThan(1));
   });

   test('/read/john/3#v16 selects verse 16 and shows its panel with study notes', async ({ page }, testInfo) => {
      const mobile = isMobileProject(testInfo);

      await gotoReady(page, '/read/john/3#v16');
      await expect(page.locator('main h1')).toHaveText('John 3');
      await expect(verseButton(page, 16)).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('.read-header a[href^="https://www.jw.org/finder"]')).toHaveAttribute(
         'href',
         /bible=43003000-43003999/,
      );

      if (mobile) {
         // The sheet opens on tap; a deep link only marks the verse.
         await verseButton(page, 16).click();
      }

      const panel = versePanel(page, mobile);

      await expect(panel.getByRole('link', { name: 'John 3:16', exact: true }).first()).toBeVisible();
      const notes = panel.getByRole('region', { name: 'Study notes' });

      await expect(notes).toBeVisible();
      await expect(notes).toContainText('only-begotten Son');
   });

   test('touch tablet: reading and chapter controls are 44px and chip counts reach 11px', async ({ page, isMobile }) => {
      test.skip(!isMobile, 'coarse pointer');
      await page.setViewportSize({ width: 768, height: 1024 });
      await gotoReady(page, '/read/john/3');
      for (const selector of ['.read-verse', '.read-cc__bar', '.read-cc__more', '.read-cc__chips a']) {
         const control = page.locator(selector).first();
         await expect(control).toBeVisible();
         expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      }
      await expect(page.locator('.read-cc__chips .ui-chip__count').first()).toHaveCSS('font-size', '11px');
   });

   test('phone: chapter links own 44px rows that do not overlap, and a verse scrolls clear of both sticky bars', async ({ page }, testInfo) => {
      test.skip(!isMobileProject(testInfo));
      await gotoReady(page, '/read/john/3');
      await page.locator('.read-cc__bar[aria-expanded]').first().click();
      const boxes = await page.locator('.read-cc__chapters a').evaluateAll(links => links.map(a => {
         const r = a.getBoundingClientRect();
         return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
      }));
      expect(boxes.length).toBeGreaterThan(1);
      for (const b of boxes) expect(b.bottom - b.top).toBeGreaterThanOrEqual(43.5);
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
         const a = boxes[i], b = boxes[j];
         const overlap = Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;
         expect(overlap).toBe(false);
      }
      const { margin, bars } = await page.evaluate(() => {
         const verse = document.querySelector('.read-verse')!;
         const bar = document.querySelector('aside.sidebar')!.getBoundingClientRect().height;
         return { margin: parseFloat(getComputedStyle(verse).scrollMarginTop), bars: bar + document.querySelector('.read-nav')!.getBoundingClientRect().height };
      });
      expect(margin).toBeGreaterThanOrEqual(bars - 1);
   });

   test('j/k move between verses, ←/→ between chapters', async ({ page }, testInfo) => {
      test.skip(isMobileProject(testInfo), 'keyboard: desktop only');

      await gotoReady(page, '/read/john/3#v16');
      await expect(verseButton(page, 16)).toHaveAttribute('aria-pressed', 'true');
      // Shortcuts are ignored while focus is in a field; start from the page itself.
      await page.locator('main h1').click();

      await page.keyboard.press('j');
      await expect(verseButton(page, 17)).toHaveAttribute('aria-pressed', 'true');
      await expect(page).toHaveURL(/#v17$/);
      await page.keyboard.press('k');
      await page.keyboard.press('k');
      await expect(verseButton(page, 15)).toHaveAttribute('aria-pressed', 'true');
      await expect(page).toHaveURL(/#v15$/);

      await page.keyboard.press('ArrowRight');
      await expect(page).toHaveURL(/\/read\/john\/4(\?|#|$)/);
      await expect(page.locator('main h1')).toHaveText('John 4');
      await page.keyboard.press('ArrowLeft');
      await expect(page).toHaveURL(/\/read\/john\/3(\?|#|$)/);
      await expect(page.locator('main h1')).toHaveText('John 3');
   });

   test('clicking a verse opens the panel', async ({ page }, testInfo) => {
      const mobile = isMobileProject(testInfo);

      await gotoReady(page, '/read/john/3');
      await verseButton(page, 3).click();
      await expect(verseButton(page, 3)).toHaveAttribute('aria-pressed', 'true');
      await expect(page).toHaveURL(/#v3$/);
      await expect(versePanel(page, mobile).getByRole('link', { name: 'John 3:3', exact: true }).first()).toBeVisible();
   });

   test('NWT (no study notes): the panel works and simply has no study notes', async ({ page }, testInfo) => {
      const mobile = isMobileProject(testInfo);

      await gotoReady(page, '/read/john/3?ds=nwt#v16');
      await expect(verseButton(page, 16)).toHaveAttribute('aria-pressed', 'true');

      if (mobile) await verseButton(page, 16).click();

      const panel = versePanel(page, mobile);

      await expect(panel.getByRole('link', { name: 'John 3:16', exact: true }).first()).toBeVisible();
      await expect(panel.getByRole('button', { name: 'Study this verse' })).toBeVisible();
      await expect(panel.getByRole('region', { name: 'Study notes' })).toHaveCount(0);
      await expect(page.getByRole('alert')).toHaveCount(0);
   });
});
