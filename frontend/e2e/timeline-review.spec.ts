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
