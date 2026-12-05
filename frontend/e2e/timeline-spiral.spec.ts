import { expect, test } from '@playwright/test';
import { gotoReady, isMobileProject } from './support';
import { serveTimelineFixture } from './timelineFixture';

test.beforeEach(async ({ page }) => {
   await serveTimelineFixture(page);
   await gotoReady(page, '/timeline/spiral');
});

test('plain wheel over the spiral scrolls the page', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   const chart = page.getByRole('img', { name: /Time spiral/ });
   await chart.hover();
   const before = await page.evaluate(() => window.scrollY);
   await page.mouse.wheel(0, 360);
   await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before);
});

test('the era list is reachable by Tab and Enter selects an era', async ({ page }) => {
   await page.getByRole('button', { name: 'Years', exact: true }).focus();
   await page.keyboard.press('Tab');
   await expect(page.getByRole('button', { name: /^Patriarchs/ })).toBeFocused();
   await page.keyboard.press('Enter');
   await expect(page).toHaveURL(url => url.searchParams.get('era') === 'era-patriarchs');
   await expect(page.getByRole('heading', { name: 'Patriarchs' })).toBeVisible();
});

test('opens the chapter table', async ({ page }) => {
   await page.getByRole('button', { name: 'Show as a table' }).click();
   await expect(page.getByRole('table')).toContainText('Jeremiah 25');
});
