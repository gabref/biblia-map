import { expect, test } from '@playwright/test';
import { gotoReady } from './support';
import { serveTimelineFixture } from './timelineFixture';

test.beforeEach(async ({ page }) => serveTimelineFixture(page));

test('wheel zooms the map in place and scrubs the year on the time bar', async ({ page }) => {
   await gotoReady(page, '/timeline/map?year=-600');
   const map = page.getByRole('img', { name: /^Map in / });
   await map.hover();
   const top = await page.evaluate(() => window.scrollY);
   await page.mouse.wheel(0, 100);
   await expect(page.getByText('Zoom 80% of the start view')).toBeVisible();
   expect(await page.evaluate(() => window.scrollY)).toBe(top);
   const slider = page.getByRole('slider', { name: 'Year' });
   await slider.hover();
   await page.mouse.wheel(0, 100);
   await expect.poll(async () => Number(await slider.getAttribute('aria-valuenow'))).toBeGreaterThan(-600);
});

test('Today requests modern borders and forces both modern layers on', async ({ page }) => {
   await gotoReady(page, '/timeline/map');
   const borders = page.waitForRequest(request => request.url().includes('countries-110m'));
   await page.getByRole('button', { name: 'Today', exact: true }).click();
   await borders;
   await expect(page.getByRole('button', { name: 'Today’s borders' })).toHaveAttribute('aria-pressed', 'true');
});

test('opens a linked place and enlarges and restores the map', async ({ page }) => {
   await gotoReady(page, '/timeline/map?pick=place:jerusalem');
   const place = page.getByRole('heading', { name: 'Jerusalem', exact: true });
   await expect(place).toBeVisible();
   await page.getByRole('button', { name: 'Enlarge the map' }).click();
   await expect(place).toBeHidden();
   await expect(page.getByRole('button', { name: 'Choose people…' })).toBeHidden();
   await page.getByRole('button', { name: 'Reduce the map' }).click();
   await expect(place).toBeVisible();
});
