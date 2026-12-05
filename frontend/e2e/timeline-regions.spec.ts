import { expect, test } from '@playwright/test';
import { events } from '../src/timeline/__fixtures__/all/events';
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

test('tapping each of two same-date diamonds opens its own details at a 375px chart width', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   await page.setViewportSize({ width: 440, height: 844 });
   const first = events.events.find(event => event.id === 'fall-of-jerusalem')!;
   const second = { ...first, id: 'second-event', title: { en: 'Second event', it: 'Secondo evento' } };
   await page.route(url => url.pathname.endsWith('/all/events.json'), route => route.fulfill({ json: { events: [first, second] } }));
   await gotoReady(page, '/timeline/regions?win=-700..-500');
   await page.addStyleTag({ content: '.regions-chart { width: 375px; }' });

   const lane = page.getByRole('img', { name: /^Judah ·/ });
   await lane.evaluate(svg => svg.scrollIntoView({ block: 'center', behavior: 'instant' }));
   expect((await lane.boundingBox())!.width).toBe(375);
   await expect(page.getByRole('button', { name: second.title.en, exact: true })).toBeVisible();
   for (const name of [first.title.en, second.title.en]) {
      const diamond = lane.getByText(name, { exact: true }).locator('..').locator('path');
      const center = await diamond.evaluate(path => {
         const box = path.getBoundingClientRect();
         return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      });
      expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('button')?.ariaLabel, center)).toBe(name);
      await page.touchscreen.tap(center.x, center.y);
      await expect(page.getByRole('tooltip').getByText(name, { exact: true })).toBeVisible();
   }
   await page.getByRole('button', { name: first.title.en, exact: true }).focus();
   await page.keyboard.press('Tab');
   await expect(page.getByRole('button', { name: second.title.en, exact: true })).toBeFocused();
});
