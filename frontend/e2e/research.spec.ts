import { expect, test, type Page } from '@playwright/test';
import { jerusalemFiles } from './fixtures/jerusalem';
import { gotoReady } from './support';
import { serveTimelineFixture } from './timelineFixture';

test.beforeEach(async ({ page }) => serveTimelineFixture(page));

test('search narrows the rows and selecting a result opens its body', async ({ page }) => {
   await gotoReady(page, '/research');
   const steps = page.locator('.research-steps');
   if ((page.viewportSize()?.width ?? 1280) > 760) await expect(steps.getByRole('listitem')).toHaveCount(3);
   const list = page.getByRole('region', { name: 'Research articles' });
   await expect(list.getByRole('button', { name: /^Seventy years/ })).toBeVisible();
   await list.getByRole('searchbox').fill('life span');
   await expect(list.getByRole('button', { name: /^Seventy years/ })).toHaveCount(0);
   await list.getByRole('button', { name: /^Dating Abraham/ }).click();
   await expect(page).toHaveURL(url => url.pathname === '/research/abraham-dates');
   await expect(page.getByRole('article')).toContainText('Le date della vita di Abraamo.');
   await expect(steps).toHaveCount(0);
});

test('a related chapter opens in the timeline and preserves the set', async ({ page }) => {
   await gotoReady(page, '/research/seventy-years?set=checked');
   await page.getByRole('region', { name: 'Open in the timeline' }).getByRole('link', { name: 'Jeremiah 25' }).click();
   await expect(page).toHaveURL(url => url.pathname === '/timeline'
      && url.searchParams.get('pin') === 'jeremiah-25' && url.searchParams.get('set') === 'checked');
});

test('Tab reaches the body language buttons and Enter changes the article language', async ({ page }) => {
   await gotoReady(page, '/research/seventy-years');
   // On a phone the list is not rendered beside the article; the back link comes before it.
   const phone = (page.viewportSize()?.width ?? 1280) <= 760;
   await (phone ? page.getByRole('link', { name: 'All articles' }) : page.getByRole('button', { name: /^Dating Abraham/ })).focus();
   await page.keyboard.press('Tab');
   await expect(page.getByRole('article').getByRole('button', { name: 'Italian' })).toBeFocused();
   await page.keyboard.press('Enter');
   await expect(page.getByRole('columnheader', { name: 'Fonte' })).toBeVisible();
   await expect(page).toHaveURL(url => url.searchParams.get('body') === 'it');
});

test.describe('phone', () => {
   test.use({ viewport: { width: 390, height: 800 } });

   test('the list and the article are two states with a back link', async ({ page }) => {
      await gotoReady(page, '/research');
      await expect(page.getByRole('article')).toHaveCount(0);
      const row = page.getByRole('button', { name: /^Seventy years/ });
      expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(64);
      await row.click();
      await expect(page).toHaveURL(url => url.pathname === '/research/seventy-years');
      await expect(page.getByRole('searchbox')).toHaveCount(0);
      const back = page.getByRole('link', { name: 'All articles' });
      expect((await back.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
      await back.click();
      await expect(page.getByRole('searchbox')).toBeVisible();
   });

   test('a search with no result shows the empty state and Clear', async ({ page }) => {
      await gotoReady(page, '/research');
      await page.getByRole('searchbox').fill('zzzzzz');
      await expect(page.getByText('No article matches.')).toBeVisible();
      await page.getByRole('button', { name: 'Clear' }).click();
      await expect(page.getByRole('button', { name: /^Seventy years/ })).toBeVisible();
   });
});

async function openJerusalem(page: Page, lang: 'it' | 'en') {
   await page.route('**/generated/timeline/all/research/**', route => {
      const file = new URL(route.request().url()).pathname.split('/').pop()!;
      return route.fulfill({ json: jerusalemFiles[file] });
   });
   await gotoReady(page, '/research/jerusalem-607-or-587?lang=' + lang);
}

for (const [lang, heading, title, event, prophecy] of [
   ['it', 'Fonti', 'Settant’anni di desolazione', 'Evento', 'Profezia'],
   ['en', 'Sources', 'Seventy years of desolation', 'Event', 'Prophecy'],
] as const) {
   test(`one sources heading and distinct event and prophecy links in ${lang}`, async ({ page }) => {
      await openJerusalem(page, lang);
      await expect(page.getByRole('article').getByRole('heading', { name: heading, exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { name: heading, exact: true })).toHaveCount(1);
      for (const section of [page.getByRole('article'), page.locator('.research-aside')]) {
         await expect(section.getByRole('link', { name: `${title} (${event})`, exact: true }))
            .toHaveAttribute('href', '/timeline?sel=babylonian-exile&lang=' + lang);
         await expect(section.getByRole('link', { name: `${title} (${prophecy})`, exact: true }))
            .toHaveAttribute('href', '/timeline/prophecies?sel=seventy-years&lang=' + lang);
      }
   });
}

test('the Jerusalem article leads with Italian editions and folds translations and the ID', async ({ page }) => {
   await openJerusalem(page, 'it');
   const article = page.getByRole('article');
   await expect(article.getByRole('heading', { name: /Gerusalemme: 607 o 587/ }).first()).toBeVisible();
   const aside = page.locator('.research-aside');
   const sources = aside.locator('.tl-sources');
   const chronology = sources.locator('a[href$="/1200000970"]');
   await expect(chronology).toHaveCount(3);
   await expect(chronology.first()).toHaveAttribute('href', 'https://wol.jw.org/it/wol/d/r6/lp-i/1200000970');
   await expect(chronology.first()).toBeVisible();
   await expect(chronology.nth(1)).toBeHidden();
   await expect(chronology.nth(2)).toBeHidden();
   await expect(aside).not.toContainText(/Italian|Portuguese/);
   await expect(aside.getByRole('link', { name: /Livius.org, Babylonian Empire/ })).toBeVisible();

   await aside.locator('summary').filter({ hasText: 'Cronologia' }).click();
   await expect(aside.getByRole('link', { name: /Chronology.*inglese/ })).toBeVisible();
   await expect(aside.getByRole('link', { name: /Cronologia.*portoghese/ })).toBeVisible();
   const details = aside.locator('details').filter({ hasText: 'jerusalem-607-or-587' });
   await expect(details).toHaveJSProperty('open', false);
   await details.locator('summary').click();
   await expect(details).toHaveJSProperty('open', true);
});
