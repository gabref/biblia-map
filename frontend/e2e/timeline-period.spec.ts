import { expect, test, type Page } from '@playwright/test';
import { gotoReady, isMobileProject } from './support';
import { serveTimelineFixture } from './timelineFixture';

/** The period on screen stays on screen in the next view (owner 2026-12-23). */
test.beforeEach(async ({ page }) => serveTimelineFixture(page));

const NAMES = { main: 'Written → refers to', regions: 'Regions and people', map: 'Map in time', genealogy: 'Family tree',
   spiral: 'Time spiral', prophecies: 'Prophecies' };
async function open(page: Page, mobile: boolean, view: keyof typeof NAMES) {
   if (mobile) await page.getByRole('combobox', { name: 'Timeline views' }).selectOption(view);
   else await page.getByRole('navigation', { name: 'Pages' }).getByRole('link', { name: NAMES[view], exact: true }).click();
   await expect(page).toHaveURL(url => url.pathname === (view === 'main' ? '/timeline' : `/timeline/${view}`));
}
const period = (page: Page) => new URL(page.url()).searchParams.get('win');

test('a period picked in one view is on in all the others', async ({ page }, testInfo) => {
   const mobile = isMobileProject(testInfo);
   await gotoReady(page, '/timeline');
   await page.locator('.tl-period-segment', { hasText: 'Exile' }).click();
   await expect(page).toHaveURL(/win=/);
   const picked = period(page)!, [ lo, hi ] = picked.split('..').map(Number);

   await open(page, mobile, 'regions');
   expect(period(page)).toBe(picked);
   await expect(page.locator('.tl-period').getByRole('button', { name: 'All', exact: true })).toHaveAttribute('aria-pressed', 'false');

   await open(page, mobile, 'map');
   expect(period(page)).toBe(picked);
   const year = Number(await page.getByRole('slider', { name: 'Year' }).getAttribute('aria-valuenow'));
   expect(year).toBeGreaterThanOrEqual(lo);
   expect(year).toBeLessThanOrEqual(hi);
   await expect(page.locator('[data-period]')).toHaveCount(1);

   await open(page, mobile, 'spiral');
   await expect(page.getByRole('img', { name: /^Time spiral · Exile ·/ })).toBeVisible();
   await open(page, mobile, 'genealogy');
   expect(period(page)).toBe(picked);
   await open(page, mobile, 'prophecies');
   expect(period(page)).toBe(picked);
   await expect(page.locator('.tl-period').getByRole('button', { name: 'All', exact: true })).toHaveAttribute('aria-pressed', 'false');
   await open(page, mobile, 'main');
   expect(period(page)).toBe(picked);

   // Back is plain history: the page as it was.
   await page.goBack();
   await expect(page).toHaveURL(url => url.pathname === '/timeline/prophecies' && url.searchParams.get('win') === picked);
   // "All" ends it everywhere.
   await page.locator('.tl-period').getByRole('button', { name: 'All', exact: true }).click();
   await open(page, mobile, 'regions');
   expect(period(page)).toBeNull();
});

test('a year chosen on the map gives the years around it, in the middle of the next view', async ({ page }, testInfo) => {
   await gotoReady(page, '/timeline/map');
   await page.getByRole('slider', { name: 'Year' }).focus();
   await page.keyboard.press('PageUp');
   await expect(page).toHaveURL(/year=/);
   const year = Number(new URL(page.url()).searchParams.get('year'));
   await open(page, isMobileProject(testInfo), 'regions');
   expect(period(page)).toBe(`${year - 100}..${year + 100}`);
   expect(new URL(page.url()).searchParams.get('year')).toBe(String(year));
});
