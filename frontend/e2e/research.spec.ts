import { expect, test } from '@playwright/test';
import { gotoReady } from './support';
import { serveTimelineFixture } from './timelineFixture';

test.beforeEach(async ({ page }) => serveTimelineFixture(page));

test('search narrows the rows and selecting a result opens its body', async ({ page }) => {
   await gotoReady(page, '/research');
   const list = page.getByRole('region', { name: 'Research articles' });
   await expect(list.getByRole('button', { name: /^Seventy years/ })).toBeVisible();
   await list.getByRole('searchbox').fill('life span');
   await expect(list.getByRole('button', { name: /^Seventy years/ })).toHaveCount(0);
   await list.getByRole('button', { name: /^Dating Abraham/ }).click();
   await expect(page).toHaveURL(url => url.pathname === '/research/abraham-dates');
   await expect(page.getByRole('article')).toContainText('Le date della vita di Abraamo.');
});

test('a related chapter opens in the timeline and preserves the set', async ({ page }) => {
   await gotoReady(page, '/research/seventy-years?set=checked');
   await page.getByRole('region', { name: 'Open in the timeline' }).getByRole('link', { name: 'Jeremiah 25' }).click();
   await expect(page).toHaveURL(url => url.pathname === '/timeline'
      && url.searchParams.get('pin') === 'jeremiah-25' && url.searchParams.get('set') === 'checked');
});

test('Tab reaches the body language buttons and Enter changes the article language', async ({ page }) => {
   await gotoReady(page, '/research/seventy-years');
   await page.getByRole('button', { name: /^Dating Abraham/ }).focus();
   await page.keyboard.press('Tab');
   await expect(page.getByRole('article').getByRole('button', { name: 'Italian' })).toBeFocused();
   await page.keyboard.press('Enter');
   await expect(page.getByRole('columnheader', { name: 'Fonte' })).toBeVisible();
   await expect(page).toHaveURL(url => url.searchParams.get('body') === 'it');
});
