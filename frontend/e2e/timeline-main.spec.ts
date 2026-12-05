import { expect, test } from '@playwright/test';
import { gotoReady, isMobileProject } from './support';
import { serveTimelineFixture } from './timelineFixture';

test.beforeEach(async ({ page }) => serveTimelineFixture(page));

for (const surface of ['chart', 'period strip'] as const) {
   test(`plain wheel over the ${surface} scrolls the page and keeps the full window`, async ({ page }, testInfo) => {
      test.skip(isMobileProject(testInfo));
      await gotoReady(page, '/timeline');
      const target = surface === 'chart' ? page.getByRole('img', { name: /written/ })
         : page.getByRole('group', { name: /Period shown/ });
      await target.hover();
      const before = await page.evaluate(() => window.scrollY);
      await page.mouse.wheel(0, 400);
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before);
      await expect(page.getByRole('button', { name: 'All', exact: true }).first()).toHaveAttribute('aria-pressed', 'true');
      await expect(page).toHaveURL(url => !url.searchParams.has('win'));
   });
}
test('Ctrl + wheel zooms around the pointer', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   await gotoReady(page, '/timeline');
   await page.getByRole('img', { name: /written/ }).hover();
   await page.keyboard.down('Control');
   try { await page.mouse.wheel(0, -200); } finally { await page.keyboard.up('Control'); }
   await expect(page).toHaveURL(url => /^-?\d+\.\.-?\d+$/.test(url.searchParams.get('win') ?? ''));
});
test('the period strip sits directly above the chart', async ({ page }) => {
   await gotoReady(page, '/timeline');
   const strip = await page.getByRole('group', { name: /Period shown/ }).boundingBox();
   const chart = await page.getByRole('img', { name: /written/ }).boundingBox();
   expect(strip).not.toBeNull();
   expect(chart).not.toBeNull();
   const gap = chart!.y - (strip!.y + strip!.height);
   expect(gap).toBeGreaterThanOrEqual(-1);
   expect(gap).toBeLessThan(16);
});
test('the chart has a table alternative', async ({ page }) => {
   await gotoReady(page, '/timeline');
   await page.getByRole('button', { name: 'Show as a table' }).click();
   await expect(page.getByRole('table')).toContainText('Jeremiah 25');
});

test('positions, pins and releases a year with the keyboard', async ({ page }) => {
   await gotoReady(page, '/timeline?win=-1925..-1905');
   await page.getByRole('button', { name: 'Year line', exact: true }).press('Enter');
   const slider = page.getByRole('slider', { name: 'Year line' });
   const flag = page.locator('.tl-year-flag');
   const isaac = page.locator('.main-drawing').getByText('Isaac', { exact: true });
   await slider.press('Home');
   await expect(flag).toContainText('1926 B.C.E.');
   await expect(isaac).toHaveCSS('font-weight', '500');
   for (let i = 0; i < 8; i++) await slider.press('ArrowRight');
   await expect(flag).toContainText('1918 B.C.E.');
   await expect(isaac).toHaveCSS('font-weight', '700');
   await slider.press('Tab');
   await expect(page.getByRole('button', { name: 'Pin year' })).toBeFocused();
   await page.keyboard.press('Enter');
   await expect(flag).toContainText('year pinned');
   await page.keyboard.press('Space');
   await expect(flag).toHaveCount(0);
   await expect(isaac).toHaveCSS('font-weight', '500');
});
