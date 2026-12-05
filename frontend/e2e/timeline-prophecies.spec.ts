import { expect, test } from '@playwright/test';
import { gotoReady, isMobileProject } from './support';
import { serveTimelineFixture } from './timelineFixture';

test.beforeEach(async ({ page }) => {
   await serveTimelineFixture(page);
   await gotoReady(page, '/timeline/prophecies');
});

for (const chart of ['fan', 'band'] as const) {
   test(`plain wheel over the ${chart} scrolls the page and retains the zoom`, async ({ page }, testInfo) => {
      test.skip(isMobileProject(testInfo));
      const well = page.getByRole('region', { name: chart === 'fan' ? 'Fan of one prophecy' : 'When each chapter was written' });
      await well.getByRole('button', { name: 'Zoom in', exact: true }).click();
      const label = well.locator('.tl-zoom-label'), beforeZoom = await label.innerText();
      const beforeUrl = page.url();
      await well.getByRole('img').hover();
      const before = await page.evaluate(() => window.scrollY);
      // The band is at the foot of the page, so scroll toward the top there.
      await page.mouse.wheel(0, chart === 'fan' ? 350 : -350);
      await expect.poll(() => page.evaluate(() => window.scrollY)).not.toBe(before);
      await expect(label).toHaveText(beforeZoom);
      await expect(page).toHaveURL(beforeUrl);
   });
}

test('the period strip sits directly above the fan', async ({ page }) => {
   const strip = page.getByRole('group', { name: /Period shown/ });
   const chart = page.getByRole('img', { name: /^Seventy years/ });
   await expect(chart).toBeVisible();
   const a = (await strip.boundingBox())!, b = (await chart.boundingBox())!;
   expect(b.y - (a.y + a.height)).toBeGreaterThanOrEqual(-1);
   expect(b.y - (a.y + a.height)).toBeLessThan(16);
});

test('a chapter in the canonical band selects its prophecy', async ({ page }) => {
   const band = page.getByRole('img', { name: /chapters in canonical order/ });
   await band.locator('[data-chapter="daniel-2"] rect').click();
   await expect(page).toHaveURL(url => url.searchParams.get('sel') === 'statue-dream');
   await expect(page.getByRole('heading', { name: 'The statue dream' })).toBeVisible();
});
