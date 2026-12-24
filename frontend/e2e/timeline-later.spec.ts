/** The years after the Bible's time on the main chart: a break by default, the history of the text once it is opened. */
import { expect, test, type Page } from '@playwright/test';
import { year } from '../src/timeline/__fixtures__/all/core';
import { events } from '../src/timeline/__fixtures__/all/events';
import { axeFor, gotoReady, isMobileProject } from './support';
import { serveTimelineFixture } from './timelineFixture';

const base = { ...events.events.find(event => event.id === 'fall-of-babylon')!, refs: [], regions: [], places: [], groups: [] };
const between = (lo: number, hi: number) => ({ lo, hi, q: 'between', p: 'year' });
const texts = [
   { ...base, id: 'codex', title: { en: 'Codex Sinaiticus' }, when: between(301, 400), textKind: 'manuscript', foundBy: [ 'found' ],
      summary: { en: 'The whole Bible in Greek, in capital letters.' } },
   { ...base, id: 'found', title: { en: 'The codex is found at Sinai' }, short: { en: 'Found at Sinai' }, when: year(1844), textKind: 'find', finds: [ 'codex' ] },
   { ...base, id: 'vulgate', title: { en: 'Jerome’s Vulgate' }, when: year(405), textKind: 'version' },
   { ...base, id: 'josephus', title: { en: 'Josephus: Jewish Antiquities' }, when: year(93), textKind: 'writer' },
   { ...base, id: 'gutenberg', title: { en: 'Gutenberg’s Bible' }, when: year(1455), textKind: 'edition' },
   { ...base, id: 'nicaea', title: { en: 'Council of Nicaea' }, when: year(325) },
   { ...base, id: 'columbus', title: { en: 'Columbus reaches America' }, when: year(1492) },
];
test.beforeEach(async ({ page }) => {
   await serveTimelineFixture(page);
   await page.route(/\/all\/events\.json(?:\?|$)/, route => route.fulfill({ json: { events: [ ...events.events, ...texts ] } }));
});
const open = (page: Page) => page.getByRole('button', { name: /^Open the 1,770 years/ });
const close = (page: Page) => page.getByRole('button', { name: 'Close the 1,770 years' });
const mark = (page: Page, id: string) => page.locator(`.main-drawing [data-event="${id}"]`);
const all = (page: Page) => page.getByRole('button', { name: 'All', exact: true });
const chartTop = (page: Page) => page.locator('.main-drawing').evaluate(el => Math.round(el.getBoundingClientRect().top));
/** Where every mark and name of the chart is, to say what a pick has moved. */
const places = (page: Page) => page.locator('.main-drawing [data-event]').evaluateAll(marks => Object.fromEntries(marks.map(el => {
   // The mark itself comes last: what is picked has a ring around it.
   const { x, y, width, height } = [ ...el.querySelectorAll('[data-main-pinch-glyph]') ].at(-1)!.getBoundingClientRect();
   return [ (el as HTMLElement).dataset.event, [ Math.round(x + width / 2), Math.round(y + height / 2) ].join() ];
})));

test('the break is closed by default; its button opens the history of the text where the reader is, and closes it again', async ({ page }) => {
   await gotoReady(page, '/timeline');
   await expect(close(page)).toHaveCount(0);
   await expect(mark(page, 'codex')).toHaveCount(0);
   await expect(mark(page, 'columbus')).toHaveCount(0);
   await open(page).evaluate(button => button.scrollIntoView({ block: 'center', behavior: 'instant' }));
   const top = await chartTop(page);
   await open(page).click();
   await expect(page).toHaveURL(url => url.searchParams.get('win') === '100..2050');
   await expect(page.locator('.main-chapter-header')).toContainText('After the Bible');
   for (const id of [ 'codex', 'found', 'vulgate', 'gutenberg', 'nicaea', 'columbus' ]) await expect(mark(page, id)).toHaveCount(1);
   expect(Math.abs(await chartTop(page) - top)).toBeLessThan(2);
   await expect(page.getByRole('heading', { name: 'The history of the text' })).toBeVisible();
   // The way back is on the screen, with nothing over it.
   await close(page).click();
   await expect(page).toHaveURL(url => !url.searchParams.has('win'));
   expect(Math.abs(await chartTop(page) - top)).toBeLessThan(2);
   await expect(mark(page, 'codex')).toHaveCount(0);
   await expect(open(page)).toBeFocused();
   await open(page).click();
   await all(page).click();
   await expect(page).toHaveURL(url => !url.searchParams.has('win'));
   await expect(close(page)).toHaveCount(0);
});

for (const [ width, height ] of [ [ 320, 640 ], [ 390, 844 ], [ 900, 800 ], [ 1180, 820 ], [ 1600, 1000 ] ]) for (const lang of [ 'en', 'it' ]) {
   test(`the way back from the opened years is in view and covers nothing at ${width}×${height}, ${lang}`, async ({ page }, testInfo) => {
      test.skip(isMobileProject(testInfo), 'the size is set here');
      await page.unrouteAll();
      await page.setViewportSize({ width, height });
      for (const win of [ '100..2050', '-200..600', '-4025..2050', '1850..2050' ]) {
         await gotoReady(page, `/timeline?lang=${lang}&win=${win}`);
         const button = page.locator('.main-close-years > button');
         await button.evaluate(el => el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }));
         expect(await button.evaluate(button => {
            const own = button.getBoundingClientRect(), chart = button.closest('.main-drawing')!;
            const shown = (el: Element) => getComputedStyle(el).visibility !== 'hidden' && !!el.getClientRects().length;
            const under = [ ...chart.querySelectorAll('svg text, [data-chapter], [data-event], .tl-lane-label') ].filter(el => {
               const { left, right, top, bottom } = el.getBoundingClientRect();
               return shown(el) && left < own.right - 0.5 && right > own.left + 0.5 && top < own.bottom - 0.5 && bottom > own.top + 0.5;
            }).map(el => el.textContent);
            return { under, inView: own.left >= 0 && own.right <= innerWidth, hit: button.contains(document.elementFromPoint(own.x + own.width / 2, own.y + own.height / 2)) };
         }), win).toEqual({ under: [], inView: true, hit: true });
      }
   });
}

test('Regions has the same way back, over its axis also once the page has scrolled', async ({ page }, testInfo) => {
   await gotoReady(page, '/timeline/regions?win=100..2050');
   await expect(close(page)).toBeInViewport({ ratio: 1 });
   if (!isMobileProject(testInfo)) {
      await page.unrouteAll();
      await gotoReady(page, '/timeline/regions?win=100..2050');
      await page.evaluate(() => scrollTo({ top: 1100, behavior: 'instant' }));
      await expect(close(page)).toBeInViewport({ ratio: 1 });
   }
   await close(page).click();
   await expect(page).toHaveURL(url => !url.searchParams.has('win'));
   await expect(close(page)).toHaveCount(0);
});

test('a picked text moves nothing, lights its way to the find and has its card', async ({ page }, testInfo) => {
   await gotoReady(page, '/timeline?win=100..2050');
   const codex = mark(page, 'codex');
   await codex.scrollIntoViewIfNeeded();
   const before = await places(page);
   if (isMobileProject(testInfo)) await codex.tap();
   else await codex.click();
   await expect(page).toHaveURL(/sel=codex/);
   await expect(page.locator('[data-found="found"] path').first()).toHaveAttribute('opacity', '0.95');
   expect(await places(page)).toEqual(before);
   // What it is, where the reader is looking: a card at the mark, a sheet on a phone; the whole entry is beside the list.
   const card = page.getByRole('dialog', { name: 'Codex Sinaiticus' });
   await expect(card).toContainText('The whole Bible in Greek, in capital letters.');
   if (!isMobileProject(testInfo)) {
      await card.getByRole('button', { name: 'Close' }).click();
      await expect(card).toHaveCount(0);
      await expect(page).toHaveURL(/sel=codex/);
   }
   const entry = isMobileProject(testInfo) ? card : page.locator('.main-later-pick');
   await expect(entry.getByRole('link', { name: 'The codex is found at Sinai' })).toBeVisible();
});

test('a name in the list under the chart picks its text: its entry is in view, and the list stays where it is', async ({ page }, testInfo) => {
   await gotoReady(page, '/timeline?win=100..2050');
   const name = page.locator('.main-later').getByRole('button', { name: 'Jerome’s Vulgate' });
   await name.scrollIntoViewIfNeeded();
   const top = (await name.boundingBox())!.y;
   await name.click();
   await expect(name).toHaveAttribute('aria-pressed', 'true');
   await expect(page).toHaveURL(/sel=vulgate/);
   await expect((isMobileProject(testInfo) ? page.getByRole('dialog', { name: 'Jerome’s Vulgate' }) : page.locator('.main-later-pick'))
      .getByRole('heading', { name: 'Jerome’s Vulgate' }).first()).toBeInViewport({ ratio: 1 });
   expect(Math.abs((await name.boundingBox())!.y - top)).toBeLessThan(2);
});

test('desktop: the break opens when its edge is pulled well past its widest', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   await gotoReady(page, '/timeline');
   const handle = page.getByRole('separator', { name: /Gap of 1,770 years/ });
   await handle.scrollIntoViewIfNeeded();
   const box = (await handle.boundingBox())!, x = box.x + box.width / 2, y = box.y + box.height / 2;
   await page.mouse.move(x, y);
   await page.mouse.down();
   await page.mouse.move(x - 60, y, { steps: 4 });
   await expect(page).toHaveURL(url => !url.searchParams.has('win'));
   await page.mouse.move(x - 600, y, { steps: 12 });
   await page.mouse.up();
   await expect(page).toHaveURL(url => url.searchParams.get('win') === '100..2050');
});

test.describe('the button on the break', () => {
   test.use({ viewport: { width: 1180, height: 820 }, hasTouch: true });
   const grips = (page: Page) => page.locator('.tl-zone-handle').evaluateAll(handles => handles.slice(0, 2).map(handle => {
      const { x, y, width, height } = [ ...handle.querySelectorAll('rect') ].at(-1)!.getBoundingClientRect();
      return { x: x + width / 2, y: y + height / 2 };
   }));

   test('leaves the handles beside it to a finger', async ({ page }, testInfo) => {
      test.skip(isMobileProject(testInfo), 'a tablet');
      await gotoReady(page, '/timeline');
      const handle = page.getByRole('separator', { name: /Gap of 1,770 years/ });
      const width = async () => Number(await handle.getAttribute('aria-valuenow'));
      const before = await width();
      const cdp = await page.context().newCDPSession(page);
      await handle.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      const [ { x, y } ] = await grips(page);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [ { x, y } ] });
      for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [ { x: x - i * 4, y } ] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await expect.poll(width).toBeGreaterThan(before + 15);
      await expect(page).toHaveURL(url => !url.searchParams.has('win'));
   });
   for (const [ width, height ] of [ [ 1180, 820 ], [ 1366, 768 ], [ 1920, 1080 ], [ 390, 844 ] ]) {
      test(`covers no chapter, no name and no handle at ${width}×${height}`, async ({ page }, testInfo) => {
         test.skip(isMobileProject(testInfo), 'the size is set here');
         // The site's own data: the first century has 260 chapters up to the edge of the break.
         await page.unrouteAll();
         await page.setViewportSize({ width, height });
         await gotoReady(page, '/timeline');
         await expect(open(page)).toHaveCount(1);
         expect(await open(page).evaluate(button => {
            const own = button.getBoundingClientRect(), chart = button.closest('.main-drawing')!;
            const under = (selector: string) => [ ...chart.querySelectorAll(selector) ].filter(el => {
               const { left, right, top, bottom } = el.getBoundingClientRect();
               return left < own.right - 0.5 && right > own.left + 0.5 && top < own.bottom - 0.5 && bottom > own.top + 0.5;
            }).map(el => el.textContent || el.getAttribute('data-chapter') || el.nodeName);
            return [ under('[data-chapter]'), under('.main-book-label, .main-gap-years, .main-tick, .main-axis-year'), under('.tl-zone-handle > rect:last-child') ];
         })).toEqual([ [], [], [] ]);
      });
   }
});

test('phone: two fingers go from the opened years to all there are, and do not close them', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   await gotoReady(page, '/timeline?win=100..2050');
   const chart = page.locator('.main-drawing');
   await chart.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
   const box = (await chart.boundingBox())!, x = page.viewportSize()!.width / 2, y = Math.min(box.y + box.height / 2, 600);
   const cdp = await page.context().newCDPSession(page);
   const fingers = (apart: number) => [ { x: x - apart, y, id: 0 }, { x: x + apart, y, id: 1 } ];
   for (let pinch = 0; pinch < 4; pinch++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: fingers(150) });
      for (let apart = 135; apart >= 45; apart -= 15) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: fingers(apart) });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.waitForTimeout(350);
      await expect(mark(page, 'gutenberg')).toHaveCount(1);
   }
   await expect(page).toHaveURL(url => url.searchParams.get('win') === '-4025..2050');
});

test('the strip shows the same periods as ever until it is moved on', async ({ page }) => {
   await gotoReady(page, '/timeline');
   const strip = page.locator('.tl-period-box');
   const seen = () => strip.evaluate(box => [ ...box.querySelectorAll<HTMLElement>('.tl-period-segment') ].filter(segment => {
      const edge = box.getBoundingClientRect(), { left, right } = segment.getBoundingClientRect();
      return left >= edge.left - 1 && right <= edge.right + 1;
   }).map(segment => segment.firstChild!.textContent));
   expect(await seen()).not.toContain('100–500');
   await strip.evaluate(box => { box.scrollLeft = box.scrollWidth; });
   await expect.poll(seen).toContain('Modern era');
   await page.getByRole('button', { name: /^1500–1700/ }).click();
   await expect(page).toHaveURL(url => url.searchParams.get('win') === '1488..1712');
   await expect(page.locator('.main-chapter-header')).toContainText('After the Bible');
});

test('the opened years are accessible', async ({ page }) => {
   await gotoReady(page, '/timeline?win=100..2050&sel=codex');
   await expect(page.locator('.main-later')).toBeVisible();
   const { violations } = await axeFor(page).withTags([ 'wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice' ]).analyze();
   expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id + ' ' + v.nodes[0].target.join(' '))).toEqual([]);
   expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});
