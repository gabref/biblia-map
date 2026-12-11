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

test('phone: the tree fits the screen, opens on the selected person, and a tap opens the selection sheet', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   await gotoReady(page, '/timeline/genealogy?sel=paul');
   const canvas = page.getByRole('region', { name: 'Family tree', exact: true });
   await canvas.scrollIntoViewIfNeeded();
   const box = (await canvas.boundingBox())!;
   const screen = page.viewportSize()!;
   // min(60dvh, 520px), full bleed: no scroll trap, and the whole viewport fits between the bars.
   expect(box.height).toBeLessThanOrEqual(Math.min(screen.height * 0.6, 520) + 1);
   expect(box.width).toBe(screen.width);
   const halo = (await page.locator('.gen-halo').boundingBox())!;
   const [ x, y ] = [ halo.x + halo.width / 2 - box.x, halo.y + halo.height / 2 - box.y ];
   expect(x).toBeGreaterThan(box.width / 3);
   expect(x).toBeLessThan(box.width * 2 / 3);
   expect(y).toBeGreaterThan(box.height / 3);
   expect(y).toBeLessThan(box.height * 2 / 3);
   // The tools are inside the viewport, 44px each.
   const whole = (await page.getByRole('button', { name: 'Whole tree' }).boundingBox())!;
   expect(whole.width).toBeGreaterThanOrEqual(44);
   expect(whole.y + whole.height).toBeLessThanOrEqual(box.y + box.height);

   await page.locator('.gen-person text', { hasText: 'Abraham' }).tap();
   const sheet = page.getByRole('dialog', { name: 'Abraham' });
   await expect(sheet).toBeVisible();
   await expect(page).toHaveURL(url => url.searchParams.get('sel') === 'abraham');
   await sheet.getByRole('button', { name: /close/i }).first().click();
   await expect(sheet).toBeHidden();
   await expect(canvas).toBeFocused();
   expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

test('choosing a parent in the side list changes the URL and the family panel', async ({ page }) => {
   await gotoReady(page, '/timeline/genealogy?sel=obed');
   const panel = page.getByRole('region', { name: 'Selected', exact: true });
   await panel.getByRole('button', { name: /Mahlon.*by law/i }).click();
   await expect(page).toHaveURL(url => url.searchParams.get('sel') === 'mahlon');
   await expect(panel.getByRole('heading', { name: 'Mahlon', exact: true })).toBeVisible();
   await expect(panel.getByRole('button', { name: /Obed.*by law/i })).toBeVisible();
});

test('phone: a short touch drag on a name pans the tree and does not select it', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   await gotoReady(page, '/timeline/genealogy?sel=paul');
   const canvas = page.getByRole('region', { name: 'Family tree', exact: true });
   await canvas.scrollIntoViewIfNeeded();
   const name = page.locator('.gen-person text', { hasText: 'Abraham' });
   const at = (await name.boundingBox())!;
   const [ x, y ] = [ Math.round(at.x + at.width / 2), Math.round(at.y + at.height / 2) ];
   const cdp = await page.context().newCDPSession(page);
   await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [ { x, y } ] });
   await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [ { x: x + 4, y } ] });
   await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
   await page.waitForTimeout(400);
   await expect(page.getByRole('dialog', { name: 'Abraham' })).toBeHidden();
   await expect(page).toHaveURL(url => url.searchParams.get('sel') === 'paul');
});

test('real data: the selected trunk stays vertical and merged pills stay on their child rows', async ({ page }) => {
   await page.unroute('**/generated/timeline/**');
   for (const [selected, trunk, child, pillLabel] of [
      ['david', ['David', 'Solomon', 'Rehoboam'], 'Jesse', '+1 / +1'],
      ['jesus', ['Zerubbabel', 'Mary', 'Jesus'], 'Zerubbabel', '+1 / +1'],
   ] as const) {
      await gotoReady(page, '/timeline/genealogy?sel=' + selected);
      const canvas = page.getByRole('region', { name: 'Family tree', exact: true });
      const dot = (name: string) => canvas.locator('.gen-person').filter({
         has: page.locator('title').filter({ hasText: new RegExp('^' + name + '$') }),
      }).locator('circle').last();
      const xs = await Promise.all(trunk.map(name => dot(name).getAttribute('cx')));
      expect(new Set(xs).size).toBe(1);
      const x = await dot(child).getAttribute('cx'), y = Number(await dot(child).getAttribute('cy'));
      const pill = canvas.locator('.gen-pill text', { hasText: pillLabel }).and(canvas.locator('[x="' + x + '"][y="' + (y - 14) + '"]'));
      await expect(pill).toHaveText(pillLabel);
      await canvas.locator('.gen-halo').scrollIntoViewIfNeeded();
      await expect(canvas.locator('.gen-halo')).toBeInViewport();
      expect(await canvas.locator('.gen-person').evaluateAll(nodes => nodes.every(node =>
         !node.querySelector('text') || node.querySelector('text')!.textContent === node.querySelector('title')!.textContent))).toBe(true);
   }
});
