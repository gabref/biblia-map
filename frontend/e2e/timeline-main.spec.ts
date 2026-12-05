import { expect, test } from '@playwright/test';
import { gotoReady, isMobileProject } from './support';
import { serveTimelineFixture } from './timelineFixture';

test.beforeEach(async ({ page }) => serveTimelineFixture(page));

test('plain wheel over the chart scrolls the page and keeps the full window', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   await gotoReady(page, '/timeline');
   const chart = page.getByRole('img', { name: /written/ });
   await chart.hover();
   const before = await page.evaluate(() => window.scrollY);
   await page.mouse.wheel(0, 400);
   await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before);
   await expect(page.getByRole('button', { name: 'All', exact: true }).first()).toHaveAttribute('aria-pressed', 'true');
   await expect(page).toHaveURL(url => !url.searchParams.has('win'));
});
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
