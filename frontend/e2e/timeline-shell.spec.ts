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

test('the review page is not in the navigation', async ({ page }) => {
   await gotoReady(page, '/timeline/review');
   await expect(page.getByRole('navigation', { name: 'Pages' }).getByRole('link', { name: /review/i })).toHaveCount(0);
});
