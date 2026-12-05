import { expect, test } from '@playwright/test';
import { gotoReady, isMobileProject } from './support';
import { serveTimelineFixture } from './timelineFixture';

test.beforeEach(async ({ page }) => {
   await serveTimelineFixture(page);
   await gotoReady(page, '/timeline/regions');
});

test('plain wheel over a lane scrolls the page and keeps the full window', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   const lane = page.getByRole('img', { name: /^Judah ·/ });
   await lane.hover();
   const before = await page.evaluate(() => window.scrollY);
   await page.mouse.wheel(0, 400);
   await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before);
   await expect(page.getByRole('button', { name: 'All', exact: true }).first()).toHaveAttribute('aria-pressed', 'true');
   await expect(page).toHaveURL(url => !url.searchParams.has('win'));
});

test('clicking the chart background pins and releases the year', async ({ page }) => {
   const lane = page.getByRole('img', { name: /^Judah ·/ });
   await expect(lane).toBeVisible();
   const box = (await lane.boundingBox())!;
   const position = { x: box.width * 0.53, y: 2 };
   await lane.click({ position });
   await expect(page.getByText('year pinned · click to release', { exact: true })).toBeVisible();
   await expect(page.getByRole('button', { name: 'Release the year' })).toHaveAttribute('aria-pressed', 'true');
   await lane.click({ position });
   await expect(page.getByRole('button', { name: 'Pin the year' })).toHaveAttribute('aria-pressed', 'false');
});

test('opens the extended window after 100 C.E.', async ({ page }) => {
   const after = page.getByRole('button', { name: 'After 100 C.E. →' });
   await after.click();
   await expect(page).toHaveURL(url => url.searchParams.get('win') === '80..2050' && Number(url.searchParams.get('year')) >= 325);
   await expect(after).toHaveAttribute('aria-pressed', 'true');
});

test('the period strip sits immediately above the first lane and starts at its left edge', async ({ page }) => {
   const strip = page.getByRole('group', { name: /Period shown/ });
   const lane = page.getByRole('img', { name: /^Judah ·/ });
   await expect(strip.getByRole('button', { name: 'Earlier periods' })).toBeDisabled();
   await expect(lane).toBeVisible();
   const stripBox = (await strip.boundingBox())!;
   const laneBox = (await lane.boundingBox())!;
   const gap = laneBox.y - (stripBox.y + stripBox.height);
   expect(gap).toBeGreaterThanOrEqual(-1);
   expect(gap).toBeLessThan(16);
});
