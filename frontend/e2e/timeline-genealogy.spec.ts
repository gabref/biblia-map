import { expect, test } from '@playwright/test';
import { gotoReady, isMobileProject } from './support';
import { serveTimelineFixture } from './timelineFixture';

test.beforeEach(async ({ page }) => serveTimelineFixture(page));

test('plain wheel zooms at the pointer without scrolling, and Whole tree restores fit', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   await gotoReady(page, '/timeline/genealogy?sel=paul');
   const chart = page.getByRole('img', { name: /Family tree for Paul/ });
   const zoom = page.locator('.gen-zoom');
   const whole = page.getByRole('button', { name: 'Whole tree' });
   await whole.click();
   const fit = await zoom.innerText();
   await chart.hover();
   const scroll = await page.evaluate(() => window.scrollY);
   await page.mouse.wheel(0, 160);
   await expect.poll(async () => parseInt(await zoom.innerText())).toBeLessThan(parseInt(fit));
   expect(await page.evaluate(() => window.scrollY)).toBe(scroll);
   await whole.click();
   await expect(zoom).toHaveText(fit);
});

test('both horizontal arrow keys pan the focused canvas', async ({ page }) => {
   await gotoReady(page, '/timeline/genealogy?sel=paul');
   const canvas = page.getByRole('region', { name: 'Family tree', exact: true });
   const layer = canvas.locator('svg > g');
   const zoomIn = page.getByRole('button', { name: 'Zoom in' });
   await page.getByRole('button', { name: 'Whole tree' }).click();
   await zoomIn.click();
   await zoomIn.click();
   await zoomIn.click();
   await canvas.focus();
   const start = await layer.getAttribute('transform');
   await canvas.press('ArrowLeft');
   await expect(layer).not.toHaveAttribute('transform', start!);
   await canvas.press('ArrowRight');
   await expect(layer).toHaveAttribute('transform', start!);
});

test('choosing a parent in the side list changes the URL and the family panel', async ({ page }) => {
   await gotoReady(page, '/timeline/genealogy?sel=obed');
   const panel = page.getByRole('region', { name: 'Selected', exact: true });
   await panel.getByRole('button', { name: /Mahlon.*by law/i }).click();
   await expect(page).toHaveURL(url => url.searchParams.get('sel') === 'mahlon');
   await expect(panel.getByRole('heading', { name: 'Mahlon', exact: true })).toBeVisible();
   await expect(panel.getByRole('button', { name: /Obed.*by law/i })).toBeVisible();
});
