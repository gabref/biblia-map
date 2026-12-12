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
   // In the middle of the screen: at its bottom edge the tab bar (and on a phone the time strip stuck above it) would
   // take the wheel. Instant, so the pointer lands where the bar ends up.
   await slider.evaluate(element => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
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

test('a click under the lens frame still picks the place or person there (review C-1)', async ({ page, isMobile }) => {
   test.skip(isMobile, 'the lens is closed on a phone until asked for');
   await gotoReady(page, '/timeline/map?year=-600');
   const frame = (await page.getByRole('group', { name: /Lens frame/ }).boundingBox())!;
   const inside = (b: { x: number; y: number; width: number; height: number }) => {
      const x = b.x + b.width / 2, y = b.y + b.height / 2;
      return x > frame.x && x < frame.x + frame.width && y > frame.y && y < frame.y + frame.height;
   };
   const people = await page.locator('[data-person] circle').evaluateAll(marks => marks.map(mark => {
      const r = mark.getBoundingClientRect();
      return [ r.x + r.width / 2, r.y + r.height / 2 ];
   }));
   // A mark under the frame, its dot clear of every person's (a person drawn on a place takes that click).
   async function under(selector: string) {
      for (const mark of await page.locator(selector).all()) {
         const box = await mark.locator('circle').last().boundingBox();
         if (!box || !inside(box)) continue;
         const x = box.x + box.width / 2, y = box.y + box.height / 2;
         if (selector === '[data-place]' && people.some(([ px, py ]) => Math.hypot(px - x, py - y) < 12)) continue;
         return { mark, id: (await mark.getAttribute(selector.slice(1, -1)))! };
      }
      return null;
   }
   const person = await under('[data-person]');
   expect(person, 'a person is drawn under the frame at 601 B.C.E.').not.toBeNull();
   await person!.mark.locator('circle').last().click();
   await expect(page).toHaveURL(new RegExp('sel=' + person!.id));
   const place = await under('[data-place]');
   expect(place).not.toBeNull();
   await place!.mark.locator('circle').last().click({ force: true });
   await expect(page).toHaveURL(new RegExp('pick=place(%3A|:)' + place!.id));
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

   for (const size of [ null, { width: 375, height: 667 } ]) test(`a maximised lens leaves every map tool and its own controls in reach${size ? ` at ${size.width}x${size.height}` : ''}`, async ({ page }) => {
      if (size) await page.setViewportSize(size);
      await gotoReady(page, '/timeline/map?year=-600');
      await page.locator('.map-interaction').scrollIntoViewIfNeeded();
      // The closed lens's button and the zoom tools do not overlap, even on a short stage (review r1 I-2).
      const show = (await page.getByRole('button', { name: 'Show the lens' }).boundingBox())!;
      const zoom = (await page.getByRole('group', { name: 'Map zoom' }).boundingBox())!;
      expect(show.x + show.width <= zoom.x || zoom.x + zoom.width <= show.x
         || show.y + show.height <= zoom.y || zoom.y + zoom.height <= show.y).toBe(true);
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

   // The year, Play and the 5-year steps are on the first screen with the map, above the tab bar (Astra finding 18); on
   // a short or sideways screen the strip sticks above the tab bar, and stays there while the map is in view (review r1 I-3).
   for (const size of [ null, { width: 360, height: 600 }, { width: 844, height: 390 } ]) {
      test(`the time strip is on the first screen and in reach${size ? ` at ${size.width}x${size.height}` : ''}`, async ({ page }) => {
         if (size) await page.setViewportSize(size);
         await gotoReady(page, '/timeline/map?year=-600');
         const strip = page.locator('.map-time-strip');
         await expect(strip.getByText('601 B.C.E.', { exact: true })).toBeVisible();
         expect(await page.evaluate(() => window.scrollY)).toBe(0);
         const viewport = page.viewportSize()!;
         async function inReach(names: string[]) {
            for (const name of names) {
               const box = (await page.getByRole('button', { name, exact: true }).boundingBox())!;
               expect(box.y + box.height, name).toBeLessThanOrEqual(viewport.height);
               const hit = await page.evaluate(([ x, y ]) => {
                  const button = document.elementFromPoint(x, y)?.closest('button');
                  return button?.getAttribute('aria-label') ?? button?.textContent;
               }, [ box.x + box.width / 2, box.y + box.height / 2 ]);
               expect(hit, name).toBe(name);
            }
         }
         const strips = [ 'Play', 'Back 5 years', 'Forward 5 years' ];
         if (!size || size.height >= 600) {
            // Portrait: the map is on the first screen too, the strip right under it.
            const stage = (await page.locator('.map-interaction').boundingBox())!;
            expect(stage.y).toBeLessThan(viewport.height / 2);
            const top = (await strip.boundingBox())!.y;
            expect(top).toBeGreaterThan(stage.y + stage.height - (size ? 12 : 1));
         }
         await inReach(strips);
         // Each strip button is at least 44px wide (review r1 m-4).
         for (const name of strips) expect((await page.getByRole('button', { name, exact: true }).boundingBox())!.width).toBeGreaterThanOrEqual(44);
         // With the map in view the strip and every map tool are in reach together.
         await page.evaluate(() => document.querySelector('.map-well')!.scrollIntoView({ block: 'start', behavior: 'instant' }));
         await inReach([ ...strips, 'Zoom in', 'Zoom out', 'Start view', 'Whole world' ]);
         await strip.getByRole('button', { name: 'Forward 5 years' }).click();
         await expect(strip.getByText('596 B.C.E.', { exact: true })).toBeVisible();
      });
   }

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
