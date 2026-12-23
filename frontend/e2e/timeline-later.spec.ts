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
const mark = (page: Page, id: string) => page.locator(`.main-drawing [data-event="${id}"]`);
const all = (page: Page) => page.getByRole('button', { name: 'All', exact: true });
const chartTop = (page: Page) => page.locator('.main-drawing').evaluate(el => Math.round(el.getBoundingClientRect().top));
/** Where every mark and name of the chart is, to say what a pick has moved. */
const places = (page: Page) => page.locator('.main-drawing [data-event]').evaluateAll(marks => Object.fromEntries(marks.map(el => {
   // The mark itself comes last: what is picked has a ring around it.
   const { x, y, width, height } = [ ...el.querySelectorAll('[data-main-pinch-glyph]') ].at(-1)!.getBoundingClientRect();
   return [ (el as HTMLElement).dataset.event, [ Math.round(x + width / 2), Math.round(y + height / 2) ].join() ];
})));

test('the break is closed by default; its button opens the history of the text where the reader is, and “All” closes it', async ({ page }) => {
   await gotoReady(page, '/timeline');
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
   await all(page).click();
   await expect(page).toHaveURL(url => !url.searchParams.has('win'));
   await expect(mark(page, 'codex')).toHaveCount(0);
   await expect(open(page)).toBeVisible();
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
