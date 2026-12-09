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

test('Today requests modern borders and forces both modern layers on', async ({ page, isMobile }) => {
   await gotoReady(page, '/timeline/map');
   const borders = page.waitForRequest(request => request.url().includes('countries-110m'));
   await page.getByRole('button', { name: 'Today', exact: true }).click();
   await borders;
   // On a phone the layer chips are in the filters sheet.
   if (isMobile) await page.getByRole('button', { name: /^Filters/ }).click();
   await expect(page.getByRole('button', { name: 'Today’s borders' })).toHaveAttribute('aria-pressed', 'true');
});

test('opens a linked place and enlarges and restores the map', async ({ page }) => {
   await gotoReady(page, '/timeline/map?pick=place:jerusalem');
   const place = page.getByRole('heading', { name: 'Jerusalem', exact: true });
   await expect(place).toBeVisible();
   if (test.info().project.name === 'mobile-chromium') {
      // A phone's stage already takes the screen: no "Enlarge".
      await expect(page.getByRole('button', { name: 'Enlarge the map' })).toHaveCount(0);
      return;
   }
   await page.getByRole('button', { name: 'Enlarge the map' }).click();
   await expect(place).toBeHidden();
   await expect(page.getByRole('button', { name: 'Choose people…' })).toBeHidden();
   await page.getByRole('button', { name: 'Reduce the map' }).click();
   await expect(place).toBeVisible();
});

test('a short desktop window (1280x480) keeps the desktop stage, lens and Enlarge', async ({ page, isMobile }) => {
   test.skip(isMobile, 'desktop window');
   await page.setViewportSize({ width: 1280, height: 480 });
   await gotoReady(page, '/timeline/map?year=-600');
   const map = page.getByRole('img', { name: /^Map in / });
   expect(await map.getAttribute('viewBox')).toBe('0 0 900 560');
   await expect(page.getByRole('button', { name: 'Enlarge the map' })).toBeVisible();
   await expect(page.getByText('Bible lands')).toBeVisible();
});

test('the lens moves by its frame on the map and with the arrow keys, and comes back (MAP-1)', async ({ page, isMobile }) => {
   test.skip(isMobile, 'the lens is closed on a phone until asked for');
   await gotoReady(page, '/timeline/map?year=-600');
   const frame = page.getByRole('group', { name: /Lens frame/ });
   const box = (await frame.boundingBox())!;
   expect(box.width).toBeGreaterThanOrEqual(44);
   expect(box.height).toBeGreaterThanOrEqual(44);
   const reset = page.getByRole('button', { name: 'Bring the lens back to the Bible lands' });
   await expect(reset).toHaveCount(0);
   await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
   await page.mouse.down();
   await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2 + 10, { steps: 6 });
   await page.mouse.up();
   // The frame followed the pointer, and the lens has a way back.
   await expect.poll(async () => (await frame.boundingBox())!.x).toBeGreaterThan(box.x + 100);
   await expect(reset).toBeVisible();
   await reset.click();
   await expect.poll(async () => Math.round((await frame.boundingBox())!.x)).toBe(Math.round(box.x));
   await frame.focus();
   await page.keyboard.press('ArrowRight');
   await expect.poll(async () => (await frame.boundingBox())!.x).toBeGreaterThan(box.x);
   await expect(page.getByText('Bible lands')).toHaveCount(0);
});

test('touch tablet: main and lens labels stay at least 11px and lens buttons have full targets', async ({ page, isMobile }) => {
   test.skip(!isMobile, 'coarse pointer');
   await page.setViewportSize({ width: 768, height: 1024 });
   await gotoReady(page, '/timeline/map?year=-600');
   await expect(page.getByRole('button', { name: 'Maximise the lens' })).toBeVisible();
   for (const selector of ['.map-interaction', '.map-lens']) {
      const labels = page.locator(selector + ' .map-label');
      await expect(labels.first()).toBeVisible();
      await expect.poll(() => labels.evaluateAll(nodes => Math.min(...nodes.map(node => {
         const matrix = (node as SVGGraphicsElement).getScreenCTM()!;
         return parseFloat(getComputedStyle(node).fontSize) * Math.hypot(matrix.c, matrix.d);
      })))).toBeGreaterThanOrEqual(10.99);
   }
   for (const name of ['Maximise the lens', 'Restore the lens', 'Close the lens']) {
      const button = page.getByRole('button', { name });
      const box = (await button.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
      if (name !== 'Restore the lens') await button.tap();
   }
   await expect(page.getByRole('button', { name: 'Show the lens' })).toBeVisible();
});

test.describe('phone', () => {
   test.skip(({ isMobile }) => !isMobile, 'phone layout');

   test('a maximised lens leaves every map tool and its own controls in reach', async ({ page }) => {
      await gotoReady(page, '/timeline/map?year=-600');
      await page.locator('.map-interaction').scrollIntoViewIfNeeded();
      await page.getByRole('button', { name: 'Show the lens' }).click();
      const max = page.getByRole('button', { name: 'Maximise the lens' });
      const close = page.getByRole('button', { name: 'Close the lens' });
      const head = page.locator('.map-lens-head');
      await expect(head).toBeVisible();
      const title = head.getByText('Bible lands', { exact: true });
      await expect(title).toBeVisible();
      expect(await title.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)).toBe(true);
      const [header, maxBox, closeBox] = await Promise.all([head.boundingBox(), max.boundingBox(), close.boundingBox()]);
      expect(header!.height).toBeLessThanOrEqual(52);
      expect(maxBox!.y).toBeCloseTo(closeBox!.y);
      expect(Math.min(maxBox!.width, closeBox!.width, maxBox!.height, closeBox!.height)).toBeGreaterThanOrEqual(44);
      await page.getByRole('button', { name: 'Maximise the lens' }).click();
      const tools = page.locator('.map-tools button');
      expect(await tools.count()).toBeGreaterThan(3);
      for (const tool of await tools.all()) {
         const box = (await tool.boundingBox())!;
         const hit = await page.evaluate(([ x, y ]) => document.elementFromPoint(x, y)?.closest('button')?.getAttribute('aria-label')
            ?? document.elementFromPoint(x, y)?.closest('button')?.textContent, [ box.x + box.width / 2, box.y + box.height / 2 ]);
         expect(hit).toBe(await tool.getAttribute('aria-label') ?? await tool.textContent());
      }
      // The lens's own controls stay reachable too.
      for (const name of [ 'Restore the lens', 'Close the lens' ]) {
         const box = (await page.getByRole('button', { name }).boundingBox())!;
         const hit = await page.evaluate(([ x, y ]) => document.elementFromPoint(x, y)?.closest('button')?.getAttribute('aria-label'),
            [ box.x + box.width / 2, box.y + box.height / 2 ]);
         expect(hit).toBe(name);
      }
   });

   test('draws the map full bleed at its own size, opening on the Bible lands', async ({ page }) => {
      await gotoReady(page, '/timeline/map?year=-600');
      const map = page.getByRole('img', { name: /^Map in / });
      const box = (await map.boundingBox())!;
      expect(Math.round(box.x)).toBe(0);
      expect(Math.round(box.width)).toBe(390);
      expect(await map.getAttribute('viewBox')).toBe(`0 0 390 ${Math.round(box.height)}`);
      await expect(page.getByText('Start view', { exact: true })).toBeVisible();
      // Babylon (44.4°E) is on the opening view; the lens is closed until asked for.
      const babylon = (await page.locator('[data-place="babylon"]').boundingBox())!;
      expect(babylon.x).toBeGreaterThan(0);
      expect(babylon.x).toBeLessThan(390);
      await expect(page.getByRole('button', { name: 'Show the lens' })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
   });

   test('a tap on a place opens the selection sheet; closing it returns focus to the map', async ({ page }) => {
      await gotoReady(page, '/timeline/map?year=-3000');
      await page.locator('.map-interaction').scrollIntoViewIfNeeded();
      // No one is on the scene in 3001 B.C.E., so nothing is drawn over the city.
      const place = (await page.locator('[data-place="jerusalem"] circle').last().boundingBox())!;
      await page.touchscreen.tap(place.x + place.width / 2, place.y + place.height / 2);
      const sheet = page.getByRole('dialog', { name: 'Place' });
      await expect(sheet.getByRole('heading', { name: 'Jerusalem', exact: true })).toBeVisible();
      await sheet.getByRole('button', { name: 'Close' }).click();
      await expect(page.locator('.map-interaction')).toBeFocused();
   });
});
