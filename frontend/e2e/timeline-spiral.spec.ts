import { expect, test } from '@playwright/test';
import { gotoReady, isMobileProject } from './support';
import { serveTimelineFixture } from './timelineFixture';

test.beforeEach(async ({ page }, testInfo) => {
   if (testInfo.tags.includes('@full-data')) return;
   await serveTimelineFixture(page);
   await gotoReady(page, '/timeline/spiral');
});

test('the overview identifies the chapter and explains empty eras', { tag: '@full-data' }, async ({ page, isMobile }) => {
   await gotoReady(page, '/timeline/spiral?lang=it');
   const caption = page.locator('.spiral-focus');
   await expect(caption).toHaveText('Matteo 1 · scritto ca. 41 E.V.');
   await expect(caption).toBeInViewport({ ratio: 1 });
   await expect(page.locator('.spiral-eras button').first()).toContainText('Nessun capitolo scritto in quest’era');
   if (isMobile) {
      await page.locator('.spiral-tools button').first().tap();
      await expect(caption).toHaveText('Matteo 1 · scritto ca. 41 E.V.');
      await expect(caption).toBeInViewport({ ratio: 1 });
   }
   const link = caption.getByRole('link', { name: 'Matteo 1' });
   await expect(link).toHaveAttribute('href', '/read/matthew/1?lang=it');
   await link.click();
   await expect(page).toHaveURL(url => url.pathname === '/read/matthew/1' && url.searchParams.get('lang') === 'it');
});

test('plain wheel over the spiral scrolls the page', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   const chart = page.getByRole('img', { name: /Time spiral/ });
   await chart.hover();
   const before = await page.evaluate(() => window.scrollY);
   await page.mouse.wheel(0, 360);
   await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before);
});

test('a chapter preview stays card-free until clicked and Escape retains the pin', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   await gotoReady(page, '/timeline/spiral?pin=daniel-2');
   const drawing = page.getByRole('img', { name: /Time spiral/ });
   await expect(drawing.locator('[tabindex="0"], [role="button"]')).toHaveCount(0);
   const ring = drawing.locator('circle[r="6"][stroke="var(--select)"]').first();
   const coords = await ring.evaluate(node => ({ x: Number(node.getAttribute('cx')), y: Number(node.getAttribute('cy')) }));
   await page.getByRole('button', { name: 'Unpin Daniel 2' }).click();
   await drawing.scrollIntoViewIfNeeded();
   const point = await drawing.evaluate((node: SVGSVGElement, { x, y }) =>
      new DOMPoint(x, y).matrixTransform(node.getScreenCTM()!).toJSON(), coords);
   await page.mouse.move(point.x, point.y);
   await expect(page.locator('.tl-pop')).toHaveCount(0);
   await page.mouse.click(point.x, point.y);
   const card = page.getByRole('dialog', { name: 'Daniel 2' });
   await expect(card).toContainText('The statue dream');
   await page.keyboard.press('Escape');
   await expect(card).toHaveCount(0);
   await expect(drawing).toBeFocused();
   await expect(page).toHaveURL(url => url.searchParams.get('pin') === 'daniel-2');
   await page.mouse.click(point.x, point.y);
   await expect(card).toHaveCount(0);
});

test('choosing a chapter or an era moves neither the spiral nor its labels (owner rule 2026-12-22)', { tag: '@full-data' }, async ({ page }) => {
   await gotoReady(page, '/timeline/spiral?lang=it');
   const measure = () => page.evaluate(() => {
      const svg = document.querySelector('.spiral-drawing > svg')!, top = Math.round(svg.getBoundingClientRect().top + scrollY);
      return { top, labels: [ ...svg.querySelectorAll('.spiral-label:not([data-selected-year])') ].map(l => [ l.textContent, l.getAttribute('x'), l.getAttribute('y') ].join(' ')) };
   });
   const seen = new Map<string, string>();
   // Every label keeps one place, whichever chapter is chosen; the drawing keeps its own, chapter or not.
   for (const query of [ '', '&era=era-patriarchs', '&pin=genesis-1', '&pin=exodus-5', '&pin=1-samuel-5', '&pin=daniel-5', '&pin=haggai-1', '&pin=romans-8' ]) {
      await page.evaluate(search => { history.replaceState(null, '', search); dispatchEvent(new PopStateEvent('popstate')); }, '?lang=it' + query);
      await expect(page.locator('.spiral-drawing [data-selected-year]')).toHaveCount(query.includes('era=') ? 0 : 1);
      const { top, labels } = await measure();
      for (const [ name, place ] of [ [ 'top', String(top) ], ...labels.map(l => [ l.split(' ').slice(0, -2).join(' '), l ]) ]) {
         expect(place, `${name} with "${query}"`).toBe(seen.get(name) ?? place);
         seen.set(name, place);
      }
   }
});

test('the era list is reachable by Tab and Enter selects an era', async ({ page }, testInfo) => {
   // On a phone the labels live in the filters sheet: the legend toggle comes right before the eras.
   await (isMobileProject(testInfo)
      ? page.getByRole('button', { name: 'Legend' })
      : page.getByRole('button', { name: 'Years', exact: true })).focus();
   await page.keyboard.press('Tab');
   await expect(page.getByRole('button', { name: /^Patriarchs/ })).toBeFocused();
   await page.keyboard.press('Enter');
   await expect(page).toHaveURL(url => url.searchParams.get('era') === 'era-patriarchs');
   await expect(page.getByText(/^Era 1 of \d+$/)).toBeVisible();
});

test('opens the chapter table', async ({ page }) => {
   await page.getByRole('button', { name: 'Show as a table' }).click();
   await expect(page.getByRole('table')).toContainText('Jeremiah 25');
});

test('on a phone, the spiral zooms with its tools, shows labels from 2x and keeps the page narrow', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   const chart = page.getByRole('img', { name: /Time spiral/ });
   const drawing = page.getByRole('region', { name: 'Time spiral' });
   await expect(drawing).toHaveCSS('touch-action', 'pan-y');
   // At 1x only the short set (review I-8): Today, the selected year and era years; the full labels wait for zoom.
   await expect(chart.locator('text[data-short]', { hasText: 'Today' })).toHaveCount(1);
   await expect(chart.locator('text:not([data-short])')).toHaveCount(0);
   const zoomIn = page.getByRole('button', { name: 'Zoom in' });
   // 20px icons in 44px buttons, as the family tree's tools (final audit I-3).
   for (const name of [ 'Zoom in', 'Zoom out', 'Reset the view' ]) {
      const button = page.getByRole('button', { name });
      expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      expect((await button.locator('svg').boundingBox())!.width).toBe(20);
   }
   for (let i = 0; i < 4; i++) await zoomIn.click();
   await expect(drawing).toHaveCSS('touch-action', 'none');
   await expect.poll(() => chart.locator('text:not([data-short])').count()).toBeGreaterThan(0);
   await page.getByRole('button', { name: 'Reset the view' }).click();
   await expect(chart.locator('text:not([data-short])')).toHaveCount(0);
   expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test('on a phone, the labels are in the filters sheet with a count', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   await page.getByRole('button', { name: 'Filters' }).click();
   const sheet = page.getByRole('dialog', { name: 'Filters' });
   await sheet.getByRole('button', { name: 'People' }).click();
   await sheet.getByRole('button', { name: 'Done' }).click();
   await expect(page.getByRole('button', { name: 'Filters, 1 active' })).toBeVisible();
});

test('a short desktop window (1280x600) keeps the spiral at its column width', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   await page.setViewportSize({ width: 1280, height: 600 });
   const drawing = page.locator('.spiral-drawing');
   const well = page.locator('.spiral-well');
   await expect.poll(async () => {
      const [ d, w ] = await Promise.all([ drawing.boundingBox(), well.boundingBox() ]);
      return Math.round(w!.width - d!.width);
   }).toBeLessThanOrEqual(2 * 8 + 2);
});

test('on a phone held sideways, the labels reach 11px on screen by 2.5x and never show smaller', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   await page.setViewportSize({ width: 844, height: 390 });
   const chart = page.getByRole('img', { name: /Time spiral/ });
   await chart.scrollIntoViewIfNeeded();
   const zoomIn = page.getByRole('button', { name: 'Zoom in' });
   for (let i = 0; i < 6; i++) {
      const size = await chart.evaluate(svg => {
         const text = svg.querySelector('text');
         const k = Number(/scale\((\S+)\)/.exec(svg.querySelector('[data-pan-zoom]')!.getAttribute('transform')!)![1]);
         return { k, px: text ? parseFloat(getComputedStyle(text).fontSize) * svg.getBoundingClientRect().width / 860 * k : null };
      });
      if (size.px !== null) expect(size.px).toBeGreaterThanOrEqual(10.95);
      if (size.k >= 2.5) expect(size.px).not.toBeNull();
      if (await zoomIn.isDisabled()) break;
      await zoomIn.click();
   }
});

test('on a touch tablet (768px), the spiral has its zoom tools and pinch layer', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   await page.setViewportSize({ width: 768, height: 1024 });
   const drawing = page.locator('.spiral-drawing');
   await expect(drawing).toHaveCSS('touch-action', 'pan-y');
   await page.getByRole('button', { name: 'Zoom in' }).click();
   await expect(drawing).toHaveCSS('touch-action', 'none');
});

test('the landscape spiral keeps the overview short and era details reachable', { tag: '@full-data' }, async ({ page, isMobile }) => {
   test.skip(!isMobile, 'coarse pointer');
   await page.setViewportSize({ width: 844, height: 390 });
   await gotoReady(page, '/timeline/spiral');
   const eras = page.locator('.spiral-eras');
   await expect(eras.getByRole('button').first()).toBeVisible();
   await expect(eras.locator('button[aria-expanded="true"]')).toHaveCount(0);
   // Use real published data, as in the audit. Four viewports is the scroll distance, not page height.
   const { distance, viewport } = await page.evaluate(() => ({
      distance: document.documentElement.scrollHeight - document.documentElement.clientHeight,
      viewport: document.documentElement.clientHeight,
   }));
   expect(viewport).toBe(390);
   expect(distance).toBeLessThanOrEqual(4 * viewport);
   const button = eras.getByRole('button').first();
   await button.tap();
   await expect(button).toHaveAttribute('aria-expanded', 'true');
   await expect(eras.getByRole('heading', { name: 'Who was alive' })).toBeVisible();
});
