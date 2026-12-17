import { expect, test } from '@playwright/test';
import { gotoReady, isMobileProject } from './support';
import { checkLivePeriodPan, checkPeriodWheel, checkTimelineDrag } from './timelineDrag';
import { serveTimelineFixture } from './timelineFixture';

test.beforeEach(async ({ page }, testInfo) => {
   if (testInfo.tags.includes('@full-data')) return;
   await serveTimelineFixture(page);
   await gotoReady(page, '/timeline/prophecies');
});

for (const chart of ['fan', 'band'] as const) {
   test(`plain wheel over the ${chart} scrolls the page and retains the zoom`, async ({ page }, testInfo) => {
      test.skip(isMobileProject(testInfo));
      const well = page.getByRole('region', { name: chart === 'fan' ? 'Fan of one prophecy' : 'When each chapter was written' });
      await well.getByRole('button', { name: 'Zoom in', exact: true }).click();
      const label = well.locator('.tl-zoom-label'), beforeZoom = await label.innerText();
      const beforeUrl = page.url();
      await well.locator('svg[role="img"]').hover();
      const before = await page.evaluate(() => window.scrollY);
      // The band is at the foot of the page, so scroll toward the top there.
      await page.mouse.wheel(0, chart === 'fan' ? 350 : -350);
      await expect.poll(() => page.evaluate(() => window.scrollY)).not.toBe(before);
      await expect(label).toHaveText(beforeZoom);
      await expect(page).toHaveURL(beforeUrl);
   });
}

test('the period strip sits directly above the fan', async ({ page }) => {
   const strip = page.getByRole('group', { name: /Period shown/ });
   const chart = page.getByRole('img', { name: /^Seventy years/ });
   await expect(chart).toBeVisible();
   const a = (await strip.boundingBox())!, b = (await chart.boundingBox())!;
   expect(b.y - (a.y + a.height)).toBeGreaterThanOrEqual(-1);
   expect(b.y - (a.y + a.height)).toBeLessThan(16);
});

test('the same fan fits the scroller after rotation in both directions', async ({ page }) => {
   const fan = page.locator('.pf-fan');
   const scroller = fan.locator('.tl-chart-scroll');
   const svg = fan.locator('.pf-drawing > svg');
   await expect(svg).toBeVisible();
   let previous = 0;
   for (const [width, height] of [[390, 844], [844, 390], [390, 844]]) {
      await page.setViewportSize({ width, height });
      await expect(scroller).toHaveAttribute('data-scroll', 'true');
      // Desktop scrollbars take some of the viewport. The chart must use all remaining pixels.
      const available = await scroller.evaluate(el => el.clientWidth);
      expect(available).not.toBe(previous);
      previous = available;
      await expect(svg).toHaveAttribute('viewBox', new RegExp(`^0 0 ${available} `));
      await expect.poll(() => scroller.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
   }
});

test('at All a phone shows the origin, both landings and the 1914 label together', { tag: '@full-data' }, async ({ page, isMobile }) => {
   test.skip(!isMobile);
   await gotoReady(page, '/timeline/prophecies?lang=it&sel=tree-dream');
   const fan = page.locator('.pf-fan');
   const scroller = fan.locator('.tl-chart-scroll');
   const checkOverview = async () => {
      await expect(fan.locator('.tl-period-all')).toHaveAttribute('aria-pressed', 'true');
      await expect.poll(() => scroller.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
      await fan.locator('header').evaluate(el => window.scrollBy({ top: el.getBoundingClientRect().top - 64, behavior: 'instant' }));
      await expect(fan.locator('[data-origin] path')).toBeInViewport({ ratio: 1 });
      const marks = fan.locator('[data-landing] > circle:first-child');
      await expect(marks).toHaveCount(2);
      for (const mark of await marks.all()) {
         await expect(mark).toBeInViewport({ ratio: 1 });
         expect((await mark.boundingBox())!.width).toBeGreaterThanOrEqual(44);
      }
      await expect(fan.locator('[data-tick="1914"] text')).toHaveText('1914 E.V.');
      await expect(fan.locator('[data-tick="1914"] text')).toBeInViewport({ ratio: 1 });
      await expect(fan.locator('.pf-landing-labels li').filter({ hasText: /Sette tempi.*1914 E.V./ })).toBeInViewport({ ratio: 1 });
   };
   await checkOverview();
   await fan.locator('.tl-zoombar button').last().tap();
   await expect.poll(() => scroller.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true);
   await fan.locator('.tl-period-all').tap();
   await checkOverview();
   await fan.locator('[data-landing="tree-dream-gentile-times"]').tap();
   await expect(page.getByRole('dialog')).toContainText('1914 E.V.');
});

test('desktop prophecy titles fit within two lines and metadata wraps above the miniatures', { tag: '@full-data' }, async ({ page, isMobile }) => {
   test.skip(isMobile);
   await gotoReady(page, '/timeline/prophecies?lang=it');
   await page.evaluate(() => document.fonts.ready);
   const titles = page.locator('.pf-list-row > strong');
   await expect(titles.filter({ hasText: 'Ciro indicato per nome come conquistatore di Babilonia' })).toHaveCount(1);
   for (const width of [1440, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      const sizes = await titles.evaluateAll(nodes => nodes.map(el => {
         const row = el.closest('button')!;
         const meta = row.querySelector('small')!;
         const mini = row.querySelector('.pf-mini')!.getBoundingClientRect();
         const mark = row.querySelector('.tl-review-mark');
         return {
            clipped: [el, meta].some(node => node.scrollHeight > node.clientHeight || node.scrollWidth > node.clientWidth),
            lines: el.clientHeight / parseFloat(getComputedStyle(el).lineHeight),
            beside: !mark || meta.getBoundingClientRect().right <= mark.getBoundingClientRect().left,
            below: meta.getBoundingClientRect().top >= el.getBoundingClientRect().bottom
               && mini.top >= meta.getBoundingClientRect().bottom && mini.bottom <= row.getBoundingClientRect().bottom,
         };
      }));
      expect(sizes.every(s => !s.clipped && s.lines <= 2 && s.beside && s.below)).toBe(true);
      expect(sizes.some(s => s.lines === 2)).toBe(true);
   }
});

test('on a phone the zoomed fan scrolls sideways and a tapped fulfilment opens the selection sheet', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   await gotoReady(page, '/timeline/prophecies?win=-900..-500');
   const well = page.getByRole('region', { name: 'Fan of one prophecy' });
   const scroller = well.getByRole('region', { name: /scroll sideways/ });
   await expect(scroller).toBeVisible();
   expect(await scroller.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true);
   expect(await page.evaluate(() => document.documentElement.scrollWidth === document.documentElement.clientWidth)).toBe(true);
   // The landing's hit circle, centred so the fixed tab bar does not take the tap.
   const mark = well.locator('[data-landing] > circle').first();
   await mark.evaluate(el => el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }));
   const box = (await mark.boundingBox())!;
   expect(box.width).toBeGreaterThanOrEqual(44);
   await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
   const sheet = page.getByRole('dialog');
   await expect(sheet.getByRole('link', { name: /in BibliaMap/ })).toBeVisible();
   await expect(page.locator('.tl-pop')).toHaveCount(0);
   await sheet.getByRole('button', { name: /Close/ }).click();
   await expect(scroller).toBeFocused();
   // Link rows (the prophecy's "Open" and "Go to" rows): 44px targets whose boxes do not overlap (1.2).
   const links = await page.locator('.tl-row-links a').evaluateAll(els => els.map(el => {
      const r = el.getBoundingClientRect();
      return { name: el.textContent, top: r.top, bottom: r.bottom, left: r.left, right: r.right };
   }));
   expect(links.length).toBeGreaterThan(1);
   for (const [i, a] of links.entries()) {
      expect(a.bottom - a.top, a.name ?? '').toBeGreaterThanOrEqual(44);
      for (const b of links.slice(i + 1)) {
         const overlap = a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
         expect(overlap, `${a.name} / ${b.name}`).toBe(false);
      }
   }
});

test('a chapter in the canonical band selects its prophecy without a hover card', async ({ page }, testInfo) => {
   const band = page.getByRole('img', { name: /chapters in canonical order/ });
   const mark = band.locator('[data-chapter="daniel-2"] rect');
   if (!isMobileProject(testInfo)) {
      await mark.hover();
      await expect(page.locator('.tl-pop')).toHaveCount(0);
      await mark.click();
      const card = page.getByRole('dialog', { name: 'Daniel 2' });
      await expect(card).toContainText('The statue dream');
      await card.getByRole('link', { name: 'Details above ↑' }).click();
      await expect(page.locator('#prophecy-selection-details h2')).toBeFocused();
      await expect(card).toHaveCount(0);
   } else {
      await mark.tap();
      await expect(page.locator('.tl-pop')).toHaveCount(0);
      await expect(band.locator('[tabindex="0"], [role="button"]')).toHaveCount(0);
   }
   await expect(page).toHaveURL(url => url.searchParams.get('sel') === 'statue-dream');
   await expect(page.getByRole('heading', { name: 'The statue dream' })).toBeVisible();
});

test('fan landings and origins select without a card', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   const well = page.getByRole('region', { name: 'Fan of one prophecy' });
   const mark = well.locator('[data-landing="seventy-years-desolation"]');
   await mark.hover();
   await expect(page.locator('.tl-pop')).toHaveCount(0);
   await mark.click();
   await expect(page.locator('.tl-pop')).toHaveCount(0);
   await expect(page.locator('.pf-detail [aria-pressed="true"]')).toHaveCount(1);
   await well.locator('[data-origin] > path').first().click();
   await expect(page.locator('.tl-pop')).toHaveCount(0);
   await expect(well.locator('svg[role="img"] [tabindex="0"]:not([role="separator"])')).toHaveCount(0);
});

test('the Fan clips the moving time axis and leaves the modern zone label in place', async ({ page }) => {
   await gotoReady(page, '/timeline/prophecies?win=-900..-500');
   const host = page.locator('.pf-fan .pf-drawing');
   await checkLivePeriodPan(page, host, host.locator('svg text').filter({ hasText: /^Modern/ }).first(), 160);
   await expect(page).toHaveURL(url => url.searchParams.get('win') !== '-900..-500');
});

test('horizontal wheel scrolling updates the fan period strip’s visible band', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   await gotoReady(page, '/timeline/prophecies?win=-900..-500');
   await checkPeriodWheel(page, page.locator('.pf-fan .pf-drawing'));
});

test('the Canon Band date gutter stays still during a clipped pan', async ({ page }) => {
   const well = page.locator('.pf-band-well');
   await well.getByRole('button', { name: 'Zoom in', exact: true }).click();
   // "+" keeps the chapter on screen in place, which can leave the window at the first chapter (a phone shows the
   // start of the band): step forward so a drag towards the earlier chapters has room to pan.
   await well.getByRole('button', { name: 'Move forward', exact: true }).click();
   const host = well.locator('.pf-band');
   // The band pans by whole chapters: the drag must cross more than half of one (about 110px here).
   await checkTimelineDrag(page, host, host.locator('.pf-band-date').first(), 200, undefined, undefined, 150);
});

test('on a phone, "+" keeps the selected prophecy in view (design re-review N-1)', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   await gotoReady(page, '/timeline/prophecies?sel=seventy-years');
   const well = page.getByRole('region', { name: 'Fan of one prophecy' });
   const scroller = well.getByRole('region', { name: /scroll sideways/ });
   await expect(scroller).toBeVisible();
   const inView = () => scroller.evaluate(el => {
      const box = el.getBoundingClientRect();
      return [ ...el.querySelectorAll('[data-landing] > circle') ].some(c => {
         const r = c.getBoundingClientRect(), x = r.left + r.width / 2;
         return x >= box.left && x <= box.right;
      });
   });
   for (let i = 0; i < 3; i++) {
      await page.getByRole('button', { name: 'Zoom in' }).first().click();
      await expect.poll(inView).toBe(true);
   }
});
