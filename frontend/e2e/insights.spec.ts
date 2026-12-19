import { expect, test, type Page } from '@playwright/test';

import { gotoReady, isMobileProject } from './support';

const TABS = [
   { tab: 'overview', label: 'Overview' },
   { tab: 'chord', label: 'Books graph' },
   { tab: 'hubs', label: 'Hub verses' },
   { tab: 'heatmap', label: 'Chapter heatmap' },
   { tab: 'flows', label: 'Quotation flows' },
   { tab: 'clusters', label: 'Clusters' },
] as const;

function views(page: Page) {
   return page.getByRole('tablist', { name: 'Insights views' });
}

test.describe('insights', () => {
   test('every view opens from its tab and writes ?tab= to the URL', async ({ page }) => {
      await gotoReady(page, '/insights');
      await expect(page.locator('main h1')).toHaveText('Insights');
      await expect(views(page).getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');

      for (const { tab, label } of TABS.slice(1)) {
         await views(page).getByRole('tab', { name: label }).click();
         await expect(page).toHaveURL(new RegExp(`[?&]tab=${tab}(&|$)`));
         await expect(page.getByRole('tabpanel', { name: label })).toBeVisible();
      }

      await views(page).getByRole('tab', { name: 'Overview' }).click();
      await expect(page).not.toHaveURL(/[?&]tab=(?!overview)/);
      await expect(page.getByRole('tabpanel', { name: 'Overview' })).toBeVisible();
   });

   for (const { tab, label } of TABS) {
      test(`deep link ?tab=${tab} selects "${label}"`, async ({ page }) => {
         await gotoReady(page, `/insights?tab=${tab}`);
         await expect(views(page).getByRole('tab', { name: label })).toHaveAttribute('aria-selected', 'true');
         await expect(page.getByRole('tabpanel', { name: label })).toBeVisible();
      });
   }

   test('names the edition in plain words and marks verse text with its language', async ({ page }) => {
      await gotoReady(page, '/insights');
      await expect(page.locator('.ins-header .eyebrow')).toHaveText(/^References in the Study Bible\b/);
      await expect(page.locator('.ins-verse-grid .ui-verse__text').first()).toHaveAttribute('lang', 'en');

      await gotoReady(page, '/insights?tab=hubs');
      await expect(page.locator('.ins-verse-preview').first()).toHaveAttribute('lang', 'en');
   });

   test('the overview puts a readable example before statistics on phones', async ({ page }, testInfo) => {
      await gotoReady(page, '/insights?lang=it');
      const verse = page.locator('.ins-verse-grid .ui-verse__text').first();
      await expect(verse).toBeInViewport({ ratio: 1 });
      const example = (await verse.boundingBox())!;
      const stats = (await page.locator('.ins-stat-strip').boundingBox())!;
      if (isMobileProject(testInfo)) {
         expect(example.y + example.height).toBeLessThan(stats.y);
      } else {
         expect(stats.y + stats.height).toBeLessThan(example.y);
      }
   });

   test('a hub verse row opens the verse study', async ({ page }) => {
      await gotoReady(page, '/insights?tab=hubs');

      const panel = page.getByRole('tabpanel', { name: 'Hub verses' });
      const first = panel.getByRole('link', { name: /^[1-3]?\s?[A-Z][a-z]+(?: [A-Z][a-z]+)* \d+:\d+$/ }).first();
      const href = await first.getAttribute('href');

      expect(href).toMatch(/^\/verse\/[a-z0-9-]+\/\d+\/\d+/);
      await first.click();
      await expect(page).toHaveURL(new RegExp(`${href?.split('?')[0]}(\\?|$)`));
      await expect(page.locator('main h1')).toContainText('verse study');
   });

   test('a heatmap chapter cell opens read mode (on phones through the read-out)', async ({ page }, testInfo) => {
      await gotoReady(page, '/insights?tab=heatmap');

      const panel = page.getByRole('tabpanel', { name: 'Chapter heatmap' });
      const cell = panel.getByRole('link', { name: /^Genesis 3: \d+ references/ });

      await cell.click();

      if (isMobileProject(testInfo)) {
         // A tap selects the 18px cell; the read-out under Genesis holds the 44px link.
         await expect(page).toHaveURL(/[?&]tab=heatmap/);
         await expect(cell).toHaveAttribute('aria-current', 'true');

         const read = panel.locator('.ins-hm__readout').getByRole('link', { name: 'Read Genesis 3' });

         expect((await read.boundingBox())?.height).toBeGreaterThanOrEqual(44);
         await expect(panel.locator('.ins-hm__readout').getByRole('link', { name: 'Genesis profile' })).toBeVisible();
         await read.click();
      }

      await expect(page).toHaveURL(/\/read\/genesis\/3(\?|#|$)/);
      await expect(page.locator('main h1')).toHaveText('Genesis 3');
   });

   test('on phones a tap on a heatmap book name selects the book; the read-out opens its profile', async ({ page }, testInfo) => {
      test.skip(!isMobileProject(testInfo), 'phone layout');

      await gotoReady(page, '/insights?tab=heatmap');

      const panel = page.getByRole('tabpanel', { name: 'Chapter heatmap' });
      const name = panel.getByRole('link', { name: 'Genesis', exact: true });

      await name.tap();
      await expect(page).toHaveURL(/[?&]tab=heatmap/);
      await expect(name).toHaveAttribute('aria-current', 'true');

      const links = panel.locator('.ins-hm__readout').getByRole('link');

      await expect(links).toHaveText([ 'Genesis profile' ]);
      expect((await links.first().boundingBox())?.height).toBeGreaterThanOrEqual(44);
      await links.first().tap();
      await expect(page).toHaveURL(/\/book\/genesis/);
   });

   test('the books graph defaults to the matrix on phones', async ({ page }, testInfo) => {
      test.skip(!isMobileProject(testInfo), 'phone layout');

      await gotoReady(page, '/insights?tab=chord');
      await expect(page.getByRole('tablist', { name: 'Chart type' }).getByRole('tab', { name: 'Matrix' })).toHaveAttribute('aria-selected', 'true');
   });

   test('on phones the matrix scrolls at 10px a cell and a tap shows the pair', async ({ page }, testInfo) => {
      test.skip(!isMobileProject(testInfo), 'phone layout');

      await gotoReady(page, '/insights?tab=chord');

      const region = page.getByRole('region', { name: 'Books matrix: scroll in both directions' });
      const matrix = region.locator('svg.ins-matrix');

      await expect(region).toBeVisible();
      await expect(region).toHaveAttribute('tabindex', '0');

      const box = await matrix.boundingBox();

      expect(box?.width).toBeGreaterThanOrEqual(66 * 10);
      expect(await region.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);

      // Luke (row 42) cites Matthew (column 40): the strongest link, never filtered out.
      await region.evaluate((element) => element.scrollTo(300, 300));

      const cell = await matrix.evaluate((svg: SVGSVGElement) => {
         const rect = svg.getBoundingClientRect();
         const scale = rect.width / svg.viewBox.baseVal.width;

         return { x: (26 + 39 * 10 + 5) * scale, y: (26 + 41 * 10 + 5) * scale };
      });

      await matrix.tap({ position: cell });
      await expect(page).toHaveURL(/[?&]tab=chord(&|$)/);

      const picked = page.getByRole('region', { name: 'Luke → Matthew' });

      await expect(picked).toBeInViewport();
      await expect(picked.getByRole('link', { name: 'Verse pairs: Luke cites Matthew' })).toHaveAttribute('href', /pair=42-40/);
   });

   test('on phones a tap on the chapter chart picks the chapter in the select', async ({ page }, testInfo) => {
      test.skip(!isMobileProject(testInfo), 'phone layout');

      await gotoReady(page, '/book/genesis');

      const chart = page.locator('.ins-spark');

      await expect(page.locator('.ins-spark-scroll')).toHaveAttribute('aria-hidden', 'true');
      await expect(chart.locator('.ins-spark__bar').first()).toHaveAttribute('tabindex', '-1');

      const target = await chart.evaluate((element) => {
         const bars = element.querySelectorAll('.ins-spark__bars > li');
         const bar = bars[2]!.getBoundingClientRect();
         const own = element.getBoundingClientRect();

         // Below the bars, in the axis labels: still the third chapter's column.
         return { x: bar.left - own.left + bar.width / 2, y: own.height - 4 };
      });

      await chart.tap({ position: target });
      await expect(page).toHaveURL(/\/book\/genesis/);
      await expect(page.getByRole('combobox', { name: 'Chapter' })).toHaveValue('3');
   });

   test('chapter chart keeps wide touch targets inside its own scroller', async ({ page, isMobile }) => {
      if (isMobile) await page.setViewportSize({ width: 768, height: 1024 });
      await gotoReady(page, '/book/john');
      const chart = page.locator('.ins-spark');
      await expect(chart.locator('.ins-spark__bar').first()).toBeVisible();
      const sizes = await chart.evaluate(el => ({
         gap: getComputedStyle(el.querySelector('.ins-spark__bars')!).columnGap,
         widths: [...el.querySelectorAll('.ins-spark__bar')].map(bar => bar.getBoundingClientRect().width),
         scrollsInside: el.parentElement!.scrollWidth > el.parentElement!.clientWidth,
         pageFits: document.documentElement.scrollWidth === document.documentElement.clientWidth,
      }));
      if (isMobile) {
         expect(sizes.pageFits).toBe(true);
         expect(sizes.gap).toBe('0px');
         expect(Math.min(...sizes.widths)).toBeGreaterThanOrEqual(44);
         expect(sizes.scrollsInside).toBe(true);
      } else {
         expect(sizes.gap).toBe('2px');
         expect(Math.max(...sizes.widths)).toBeLessThanOrEqual(28);
      }
   });

   test('/book/psalms renders the book profile', async ({ page }) => {
      await gotoReady(page, '/book/psalms');
      await expect(page.locator('.ins-book-nav a[href*="jw.org/finder"][href*="docid="]').first()).toBeVisible();
      await expect(page.locator('main h1')).toHaveText('Psalms');
      await expect(page.getByRole('link', { name: 'Read Psalms' })).toHaveAttribute('href', /^\/read\/psalms\/1/);
      await expect(page.getByRole('region', { name: 'Books Psalms cites' })).toBeVisible();
   });

   test('legacy /chord and /blocks redirect to their Insights tabs', async ({ page }) => {
      await page.goto('/chord');
      await expect(page).toHaveURL(/\/insights\?(.*&)?tab=chord/);
      await expect(views(page).getByRole('tab', { name: 'Books graph' })).toHaveAttribute('aria-selected', 'true');

      await page.goto('/blocks');
      await expect(page).toHaveURL(/\/insights\?(.*&)?tab=clusters/);
      await expect(views(page).getByRole('tab', { name: 'Clusters' })).toHaveAttribute('aria-selected', 'true');

      await page.goto('/overview');
      await expect(page).toHaveURL(/\/insights(\?|$)/);
   });
});
