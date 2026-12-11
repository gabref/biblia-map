import { expect, test } from '@playwright/test';
import { gotoReady, isMobileProject } from './support';
import { serveTimelineFixture } from './timelineFixture';

test.beforeEach(async ({ page }) => serveTimelineFixture(page));

test('every timeline view opens from the navigation and keeps the set', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   await gotoReady(page, '/timeline?set=checked');
   const nav = page.getByRole('navigation', { name: 'Pages' });
   for (const [ name, path ] of [
      [ 'Regions and people', '/timeline/regions' ], [ 'Map in time', '/timeline/map' ],
      [ 'Family tree', '/timeline/genealogy' ], [ 'Time spiral', '/timeline/spiral' ],
      [ 'Prophecies', '/timeline/prophecies' ], [ 'Written → refers to', '/timeline' ],
   ]) {
      await nav.getByRole('link', { name, exact: true }).click();
      await expect(page).toHaveURL(url => url.pathname === path && url.searchParams.get('set') === 'checked');
      await expect(page.getByRole('button', { name: /Verified only/ })).toHaveAttribute('aria-pressed', 'true');
      if (path === '/timeline/prophecies') await expect(page.getByText('Nothing verified here yet')).toBeVisible();
   }
});

test('narrow frame: description behind "About this view", view select, research link at the end', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   await gotoReady(page, '/timeline/regions?set=checked');
   const description = page.locator('.tl-layout').getByText('Who was alive, where, and what was happening there', { exact: false });
   await expect(description).toHaveCount(0);
   const about = page.getByRole('button', { name: 'About this view' });
   await expect(about).toHaveAttribute('aria-expanded', 'false');
   await about.click();
   await expect(description).toHaveCount(1);
   await expect(description).toBeVisible();
   // The set switch lives in the filters sheet when narrow, not in the page.
   await expect(page.getByRole('button', { name: /Verified only/ })).toHaveCount(0);
   const link = page.getByRole('link', { name: 'Research behind the timeline' });
   await expect(link).toHaveAttribute('href', '/research?set=checked');
   const select = page.getByRole('combobox', { name: 'Timeline views' });
   expect((await select.boundingBox())?.height).toBeGreaterThanOrEqual(44);
   await select.selectOption('map');
   await expect(page).toHaveURL(url => url.pathname === '/timeline/map' && url.searchParams.get('set') === 'checked');
});

test('the old review URL opens the main timeline and keeps the selected set', async ({ page }) => {
   await gotoReady(page, '/timeline/review?set=checked&list=people');
   await expect(page).toHaveURL(url => url.pathname === '/timeline' && url.search === '?set=checked');
   await expect(page.getByRole('heading', { name: 'Written → refers to', level: 1 })).toBeVisible();
   await expect(page.getByRole('navigation', { name: 'Pages' }).getByRole('link', { name: /review/i })).toHaveCount(0);
});

test('the sticky period strip sits flush under the top bar on a 768 tablet', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   await page.setViewportSize({ width: 768, height: 1024 });
   await gotoReady(page, '/timeline/regions');
   // 50px into the chart well, whatever the height of the page above it (the strip is sticky from there).
   await page.evaluate(() => {
      const well = document.querySelector('.tl-period')!.parentElement!;
      window.scrollTo({ top: well.getBoundingClientRect().top + window.scrollY + 50, behavior: 'instant' });
   });
   const bar = await page.locator('aside.sidebar').boundingBox();
   const strip = await page.locator('.tl-period').boundingBox();
   expect(Math.abs(strip!.y - (bar!.y + bar!.height))).toBeLessThanOrEqual(1);
});

test('narrow: switching the set inside the filters sheet keeps the sheet open', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   await gotoReady(page, '/timeline/regions');
   await page.getByRole('button', { name: /^Filters/ }).click();
   const sheet = page.getByRole('dialog', { name: 'Filters' });
   await sheet.getByRole('button', { name: /Verified only/ }).click();
   await expect(page).toHaveURL(url => url.searchParams.get('set') === 'checked');
   await expect(sheet.getByRole('button', { name: /Verified only/ })).toHaveAttribute('aria-pressed', 'true');
   await expect(sheet).toBeVisible();
   await sheet.getByRole('button', { name: 'Done' }).click();
   await expect(sheet).toHaveCount(0);
   await expect(page.getByRole('button', { name: 'Filters, 1 active' })).toBeVisible();
   // Opened with the keyboard, switched, closed with Escape: focus is back on the Filters button that is there now.
   await page.getByRole('button', { name: 'Filters, 1 active' }).focus();
   await page.keyboard.press('Enter');
   await sheet.getByRole('button', { name: /Complete/ }).click();
   await expect(sheet).toBeVisible();
   await page.keyboard.press('Escape');
   await expect(sheet).toHaveCount(0);
   await expect(page.getByRole('button', { name: /^Filters/ })).toBeFocused();
});

test('narrow: with "All" selected, touches on the period strip reach its segments (so a swipe scrolls it)', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   await gotoReady(page, '/timeline/regions');
   const hit = await page.locator('.tl-period-box').evaluate(box => {
      const r = box.getBoundingClientRect();
      const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return el?.closest('.tl-period-segment, .tl-period-window') ? el.closest('.tl-period-segment, .tl-period-window')!.className : 'none';
   });
   expect(hit).toContain('tl-period-segment');
});
