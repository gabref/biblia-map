import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { gotoReady } from './support';
import { serveTimelineFixture } from './timelineFixture';

test.beforeEach(async ({ page }) => {
   await serveTimelineFixture(page);
   await gotoReady(page, '/timeline/review?list=people');
});

test('marks survive reload and export with the reviewer and local date', async ({ page }) => {
   const abraham = page.getByRole('checkbox', { name: 'Verified: Abraham' });
   const jeremiah = page.getByRole('checkbox', { name: 'Verified: Jeremiah' });
   await abraham.check();
   await jeremiah.uncheck();
   // The page shows a toggle at once and writes it to storage once the marks lock is granted, so reload only after the write.
   await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('bibliamap-review-marks') ?? '{}')))
      .toEqual({ checked: [ 'abraham' ], unchecked: [ 'jeremiah' ] });
   await page.reload();
   await expect(abraham).toBeChecked();
   await expect(jeremiah).not.toBeChecked();
   await expect(page.getByText('2 marks not exported')).toBeVisible();

   await page.getByRole('button', { name: 'Export', exact: true }).click();
   await page.getByRole('textbox', { name: 'Your name, written as reviewedBy' }).fill('owner');
   const today = await page.evaluate(() => {
      const now = new Date();
      return [ now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0') ].join('-');
   });
   const pendingDownload = page.waitForEvent('download');
   await page.getByRole('button', { name: 'Save and export' }).click();
   const download = await pendingDownload;
   expect(download.suggestedFilename()).toBe('review-marks.json');
   expect(JSON.parse(await readFile((await download.path())!, 'utf8'))).toEqual({
      format: 'bibliamap-review-marks', version: 1, by: 'owner', date: today,
      checked: [ 'abraham' ], unchecked: [ 'jeremiah' ],
   });
   await expect(page.getByText('2 marks not exported')).toBeVisible();
});

test('the name stays in view with its checkbox on mobile', async ({ page, isMobile }) => {
   test.skip(!isMobile);
   await page.setViewportSize({ width: 375, height: 844 });
   const checkbox = page.getByRole('checkbox', { name: 'Verified: Abraham' });
   const nameCell = page.getByRole('cell').filter({ has: page.getByText('Abraham', { exact: true }) });
   await checkbox.scrollIntoViewIfNeeded();
   await expect(checkbox).toBeInViewport({ ratio: 1 });
   await expect(nameCell).toBeInViewport({ ratio: 1 });
   expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test('the To do filter shows only checklist items without entries', async ({ page }) => {
   await page.getByRole('button', { name: 'To do', exact: true }).click();
   await expect(page).toHaveURL(url => url.searchParams.get('status') === 'todo');
   const table = page.getByRole('table');
   await expect(table.getByRole('checkbox')).toHaveCount(2);
   await expect(table.getByRole('checkbox', { name: 'Verified: Eve' })).toBeDisabled();
   await expect(table.getByRole('checkbox', { name: 'Verified: Satan' })).toBeDisabled();
   await expect(table.getByRole('cell', { name: 'To do', exact: true })).toHaveCount(2);
   await expect(table.getByRole('button', { name: 'Open' })).toHaveCount(0);
});

test('Tab reaches a verified checkbox and Space toggles it', async ({ page }) => {
   await page.getByRole('button', { name: 'Needs check' }).focus();
   await page.keyboard.press('Tab'); // Scrollable table region.
   await page.keyboard.press('Tab');
   const checkbox = page.getByRole('checkbox', { name: 'Verified: Abraham' });
   await expect(checkbox).toBeFocused();
   await page.keyboard.press('Space');
   await expect(checkbox).toBeChecked();
   await expect(page.getByText('1 mark not exported')).toBeVisible();
});

test('on a phone the marks bar sits above the tab bar, the targets are 44px and the keyboard hides the bar', async ({ page }) => {
   await page.setViewportSize({ width: 390, height: 844 });
   const bar = page.locator('.review-marks');
   const tabs = page.locator('.nav-list');
   await expect(bar).toBeVisible();
   const [ barBox, tabsBox ] = [ await bar.boundingBox(), await tabs.boundingBox() ];
   expect(barBox!.y + barBox!.height).toBeLessThanOrEqual(tabsBox!.y + 1);
   expect(barBox!.x).toBeLessThanOrEqual(1);
   expect(barBox!.width).toBeGreaterThanOrEqual(await page.evaluate(() => { const m = document.querySelector('.main-surface')!; return m.getBoundingClientRect().width - (m.scrollWidth > m.clientWidth ? 0 : m.offsetWidth - m.clientWidth); }) - 1);
   const open = page.getByRole('table').getByRole('button', { name: 'Open' }).first();
   expect((await open.boundingBox())!.height).toBeGreaterThanOrEqual(44);
   const tick = page.getByRole('checkbox', { name: 'Verified: Abraham' }).locator('..');
   expect((await tick.boundingBox())!.height).toBeGreaterThanOrEqual(44);
   const search = page.getByRole('searchbox');
   expect(await search.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);
   expect((await search.boundingBox())!.height).toBeGreaterThanOrEqual(44);
   await search.focus();
   await expect(bar).toBeHidden();
   expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('on a phone the status chips fade only an edge with chips behind it', async ({ page, isMobile }) => {
   test.skip(!isMobile, 'phone layout');
   const chips = page.locator('.review-chips');
   const edges = () => chips.evaluate(el => [ el.dataset.overflowStart, el.dataset.overflowEnd, getComputedStyle(el).maskImage !== 'none' ]);
   const [ start, end, masked ] = await edges();
   expect(start).toBe('false');
   // When everything fits nothing fades; when chips hide past the end, only that edge fades.
   expect(masked).toBe(end === 'true');
   if (end !== 'true') return;
   await chips.evaluate(el => { el.scrollLeft = el.scrollWidth; });
   await expect.poll(edges).toEqual([ 'true', 'false', true ]);
});
