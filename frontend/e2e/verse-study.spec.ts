import { expect, test, type Page } from '@playwright/test';

import { gotoReady, isMobileProject } from './support';

const JOHN_3_16 = '/verse/john/3/16';

function connections(page: Page) {
   return page.getByRole('region', { name: 'Connections', exact: true });
}

/** Study a connection from the list: a "Study …" link on desktop, expand the row then "Study this verse" on mobile. */
async function studyConnection(page: Page, ref: string, mobile: boolean): Promise<void> {
   const list = connections(page);

   if (!mobile) {
      await list.getByRole('link', { name: `Study ${ref}` }).click();
      return;
   }

   const row = list.getByRole('listitem').filter({ has: page.getByRole('article', { name: ref, exact: true }) });

   await row.getByRole('button', { name: new RegExp(`^${ref} `) }).click();
   await row.getByRole('button', { name: 'Study this verse' }).click();
}

/** Reference-type and depth controls: inline on desktop, in the "Filters" sheet on mobile. */
async function filterControls(page: Page, mobile: boolean) {
   if (!mobile) return page.locator('main');

   await page.getByRole('button', { name: /^Filters/ }).click();
   const sheet = page.getByRole('dialog', { name: 'Filters' });

   await expect(sheet).toBeVisible();
   return sheet;
}

function graph(page: Page) {
   return page.getByRole('group', { name: /^Map of the connections of/ });
}

test.describe('verse study', () => {
   test('phone: Giovanni 3:16 and the first connection fit above the bottom navigation', async ({ page, isMobile }) => {
      test.skip(!isMobile);
      await gotoReady(page, JOHN_3_16 + '?lang=it');
      await expect(page.locator('main h1')).toContainText('Giovanni 3:16');
      await expect(page.locator('.vs-refs [role="status"]')).toHaveText('74 collegamenti');
      const first = page.locator('.vs-refs article').first();
      await expect(first.locator('.ui-verse__text')).toHaveAttribute('lang', 'it');
      await expect(page.locator('.vs-studied__card')).toBeInViewport({ ratio: 1 });
      const box = (await first.boundingBox())!;
      expect(box.y + box.height).toBeLessThanOrEqual((await page.locator('.nav-list').boundingBox())!.y);
   });

   test('phone: secondary tools and list search can be expanded', async ({ page, isMobile }) => {
      test.skip(!isMobile);
      await gotoReady(page, JOHN_3_16);
      const bar = page.locator('.vs-studied__bar');
      const more = bar.getByRole('button', { name: 'More', exact: true });
      const larger = bar.getByRole('button', { name: 'Larger text' });
      await expect(more).toHaveAttribute('aria-controls', 'vs-verse-tools');
      await expect(larger).toBeHidden();
      await more.click();
      await expect(bar.locator('#vs-verse-tools')).toBeVisible();
      await expect(larger).toBeVisible();
      await more.click();
      const list = connections(page);
      const sheet = await filterControls(page, true);
      await sheet.getByRole('button', { name: 'Hebrew', exact: true }).click();
      await sheet.getByRole('button', { name: 'Show connections' }).click();
      const removeHebrew = list.getByRole('button', { name: 'Remove Hebrew' });
      await expect(removeHebrew).toBeVisible();
      const filteredCount = await list.getByRole('article').count();
      expect(filteredCount).toBeLessThan(74);
      await expect(list.getByRole('status')).toHaveText(`${filteredCount} of 74`);
      const search = list.getByRole('button', { name: 'Filter by reference or words' });
      await expect(search).toHaveAttribute('aria-controls', 'vs-list-search');
      await search.click();
      await expect(list.locator('#vs-list-search')).toBeVisible();
      await list.getByRole('searchbox').fill('Genesis 22:2');
      await expect(list.getByRole('article')).toHaveCount(1);
      await expect(list.getByRole('article')).toHaveAccessibleName('Genesis 22:2');
      await search.click();
      await expect(list.getByRole('searchbox')).toBeHidden();
      await expect(list.getByRole('status')).toHaveText('1 of 74');
      await expect(list.locator('.vs-refs__active')).toContainText('Genesis 22:2');
      await removeHebrew.click();
      await expect(list.getByRole('status')).toHaveText('1 of 74');
      await list.getByRole('button', { name: 'Remove Genesis 22:2' }).click();
      await expect(list.getByRole('status')).toHaveText('74 connections');
      await expect(list.getByRole('article')).toHaveCount(74);
   });

   test('the closed note and open editor follow the visual keyboard order', async ({ page, isMobile }) => {
      if (isMobile) await page.setViewportSize({ width: 360, height: 780 });
      await gotoReady(page, JOHN_3_16);
      const bar = page.locator('.vs-studied__bar');
      const note = bar.getByRole('button', { name: 'Add a note' });
      await note.focus();
      await page.keyboard.press('Shift+Tab');
      if (isMobile) {
         const context = bar.getByRole('link', { name: 'Read in context' });
         await expect(context).toBeFocused();
         await expect(context).toHaveText('Context');
         await expect(bar).toHaveCSS('column-gap', '4px');
         expect((await bar.boundingBox())!.height).toBe(44);
         const more = bar.getByRole('button', { name: 'More', exact: true });
         await more.click();
         await page.keyboard.press('Tab');
         await expect(bar.locator('a[href^="https://www.jw.org/finder"]')).toBeFocused();
         await more.click();
      } else {
         await expect(bar.locator('a[href^="https://www.jw.org/finder"]')).toBeFocused();
         const tools = await bar.locator('.vs-studied__tools button').evaluateAll(buttons => buttons.map(button => button.getBoundingClientRect().top));
         expect(tools).toHaveLength(4);
         expect(new Set(tools).size).toBe(1);
      }
      await note.click();
      const editor = bar.getByRole('textbox');
      await expect(editor).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      const larger = bar.getByRole('button', { name: 'Larger text' });
      await expect(larger).toBeFocused();
      const [editorBox, largerBox] = await Promise.all([editor.boundingBox(), larger.boundingBox()]);
      expect(editorBox!.y).toBeGreaterThan(largerBox!.y);
      await page.keyboard.press('Tab');
      await expect(editor).toBeFocused();
   });

   test('John 3:16 renders its text and the connections list', async ({ page }) => {
      await gotoReady(page, JOHN_3_16);

      await expect(page.locator('main h1')).toContainText('John 3:16');
      await expect(page.getByRole('article', { name: 'John 3:16' }).first()).toContainText('For God loved the world so much');

      const list = connections(page);

      await expect(list.getByRole('status')).toHaveText('74 connections');
      await expect(list.getByRole('article').first()).toBeVisible();
      expect(await list.getByRole('article').count()).toBeGreaterThan(10);
      await expect(list.locator('.ui-verse__text').first()).toHaveAttribute('lang', 'en');
      await expect(list.locator('.vs-refs__body')).not.toHaveAttribute('lang', /.*/);

      const jwLibrary = page.locator('.vs-studied__bar a[href^="https://www.jw.org/finder"]');

      await expect(jwLibrary).toHaveAttribute('href', /[?&]bible=43003016(&|$)/);
      await expect(jwLibrary).toHaveAttribute('target', '_blank');
   });

   test('a JW Library hand-off on /open lands on the verse in the matching edition', async ({ page }) => {
      await page.goto('/open?srcid=jwlshare&wtlocale=I&prefer=lang&bible=43003016&pub=nwtsty');

      await expect(page).toHaveURL(/\/verse\/john\/3\/16\?ds=nwtsty-i$/);
      await expect(page.locator('main h1')).toContainText('3:16');
   });

   test('studying a connection updates the URL and the trail; Back restores', async ({ page }, testInfo) => {
      await gotoReady(page, JOHN_3_16);

      await studyConnection(page, 'Genesis 22:2', isMobileProject(testInfo));
      await expect(page).toHaveURL(/\/verse\/genesis\/22\/2(\?|$)/);
      await expect(page.locator('main h1')).toContainText('Genesis 22:2');

      const trail = page.getByRole('navigation', { name: 'Study trail' });

      await expect(trail.getByRole('link', { name: 'John 3:16' })).toBeVisible();
      await expect(trail.getByRole('link', { name: 'Genesis 22:2' })).toHaveAttribute('aria-current', 'page');

      await page.goBack();
      await expect(page).toHaveURL(new RegExp(`${JOHN_3_16}(\\?|$)`));
      await expect(page.locator('main h1')).toContainText('John 3:16');
   });

   test('Extended depth loads the second hop and writes depth=2', async ({ page }, testInfo) => {
      const mobile = isMobileProject(testInfo);

      await gotoReady(page, JOHN_3_16);

      const controls = await filterControls(page, mobile);

      await controls.getByRole('tab', { name: 'Extended' }).click();
      await expect(page).toHaveURL(/[?&]depth=2/);
      await expect(controls.getByRole('tab', { name: 'Extended' })).toHaveAttribute('aria-selected', 'true');

      if (mobile) {
         await controls.getByRole('button', { name: 'Show connections' }).click();
         await page.getByRole('tablist', { name: 'View' }).getByRole('tab', { name: 'Map' }).click();
      }

      const map = page.getByRole('region', { name: 'Map', exact: true });

      // The line in the header: while the books load, a second status over the map says how many are in.
      await expect(map.locator('.vs-map__head').getByRole('status')).toHaveText(/one step further/, { timeout: 15_000 });
   });

   test('filters replace the URL (no new history entry) and survive a reload', async ({ page }, testInfo) => {
      const mobile = isMobileProject(testInfo);

      await gotoReady(page, JOHN_3_16);

      const historyLength = await page.evaluate(() => history.length);

      await connections(page).getByRole('tab', { name: /^Cites/ }).click();
      await expect(page).toHaveURL(/[?&]dir=outgoing/);

      const controls = await filterControls(page, mobile);

      await controls.getByRole('tab', { name: 'Study notes' }).click();
      await expect(page).toHaveURL(/[?&]kind=study-notes/);
      expect(await page.evaluate(() => history.length)).toBe(historyLength);

      await page.reload();
      await expect(page.locator('main h1')).toContainText('John 3:16');
      await expect(connections(page).getByRole('tab', { name: /^Cites/ })).toHaveAttribute('aria-selected', 'true');

      const reloaded = await filterControls(page, mobile);

      await expect(reloaded.getByRole('tab', { name: 'Study notes' })).toHaveAttribute('aria-selected', 'true');
   });

   test('owner requirement: wheel over the graph zooms without scrolling the page; outside it scrolls', async ({ page }, testInfo) => {
      test.skip(isMobileProject(testInfo), 'mouse wheel: desktop only');

      await gotoReady(page, JOHN_3_16);

      const svg = graph(page);
      const viewport = page.getByTestId('graph-viewport');
      const scrollTop = (): Promise<number> => page.evaluate(() => Math.round(document.scrollingElement?.scrollTop ?? 0));

      await svg.scrollIntoViewIfNeeded();
      // Let the fit-to-frame transition settle before reading the transform.
      await expect.poll(() => viewport.getAttribute('transform')).toMatch(/scale\(/);
      await page.waitForTimeout(800);

      const before = { transform: await viewport.getAttribute('transform'), scroll: await scrollTop() };
      const box = await svg.boundingBox();

      if (!box) throw new Error('graph has no box');

      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.wheel(0, -400);
      await expect.poll(() => viewport.getAttribute('transform')).not.toBe(before.transform);
      await page.waitForTimeout(300);
      expect(await scrollTop()).toBe(before.scroll);

      // Outside the graph (over the connections list) the wheel scrolls the page as usual.
      const outside = await connections(page).getByRole('heading', { name: 'Connections' }).boundingBox();

      if (!outside) throw new Error('connections heading has no box');

      await page.mouse.move(outside.x + 10, outside.y + outside.height / 2);
      await page.mouse.wheel(0, 400);
      await expect.poll(scrollTop).toBeGreaterThan(before.scroll);
   });
});
