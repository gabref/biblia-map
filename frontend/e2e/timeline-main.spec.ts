import { expect, test, type Page } from '@playwright/test';
import { year } from '../src/timeline/__fixtures__/all/core';
import { events } from '../src/timeline/__fixtures__/all/events';
import { gotoReady, isMobileProject } from './support';
import { checkLivePeriodPan, checkPeriodWheel } from './timelineDrag';
import { serveTimelineFixture } from './timelineFixture';

test.beforeEach(async ({ page }) => serveTimelineFixture(page));

for (const surface of ['chart', 'period strip'] as const) {
   test(`plain wheel over the ${surface} scrolls the page and keeps the full window`, async ({ page }, testInfo) => {
      test.skip(isMobileProject(testInfo));
      await gotoReady(page, '/timeline');
      const target = surface === 'chart' ? page.getByRole('img', { name: /written/ })
         : page.getByRole('group', { name: /Period shown/ });
      await target.hover();
      const before = await page.evaluate(() => window.scrollY);
      await page.mouse.wheel(0, 400);
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before);
      await expect(page.getByRole('button', { name: 'All', exact: true })).toHaveAttribute('aria-pressed', 'true');
      await expect(page).toHaveURL(url => !url.searchParams.has('win'));
   });
}
test('Ctrl + wheel zooms around the pointer', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   await gotoReady(page, '/timeline');
   await page.getByRole('img', { name: /written/ }).hover();
   await page.keyboard.down('Control');
   try { await page.mouse.wheel(0, -200); } finally { await page.keyboard.up('Control'); }
   await expect(page).toHaveURL(url => /^-?\d+\.\.-?\d+$/.test(url.searchParams.get('win') ?? ''));
});
test('the period strip sits directly above the chart', async ({ page }) => {
   await gotoReady(page, '/timeline');
   const strip = await page.getByRole('group', { name: /Period shown/ }).boundingBox();
   const chart = await page.getByRole('img', { name: /written/ }).boundingBox();
   expect(strip).not.toBeNull();
   expect(chart).not.toBeNull();
   const gap = chart!.y - (strip!.y + strip!.height);
   expect(gap).toBeGreaterThanOrEqual(-1);
   expect(gap).toBeLessThan(16);
});
test('desktop opens with both ends of the selected timeline curve on screen', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   await page.unroute('**/generated/timeline/**');
   for (const lang of ['it', 'en']) {
      await gotoReady(page, '/timeline?lang=' + lang);
      await page.evaluate(() => document.fonts.ready);
      await expect(page.locator('.main-chapter-heading strong')).toHaveText(/^(Geremia|Jeremiah) 25$/);
      await expect(page.getByRole('button', { name: /^(Tutto|All)$/ })).toHaveCount(1);
      const description = page.locator('.main-timeline .page-description');
      await expect(description).toBeVisible();
      expect(await description.evaluate(el => Math.round(el.clientHeight / parseFloat(getComputedStyle(el).lineHeight)))).toBe(1);
      const plates = page.locator('.main-axis-plate');
      for (const date of [/^625/, /^607–537/]) {
         await expect(plates.filter({ hasText: date })).toBeInViewport({ ratio: 1 });
      }
   }
});

for (const lang of ['it', 'en']) for (const width of [1000, 1280, 1440, 1920]) test(`the panel over the chart keeps its rows and its height, whatever is pressed or pointed at (${lang}, ${width})`, async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   await page.setViewportSize({ width, height: 900 });
   await gotoReady(page, '/timeline?lang=' + lang);
   const panel = page.locator('.main-controls'), chart = page.locator('.main-drawing');
   const tops = () => chart.evaluate(el => Math.round(el.getBoundingClientRect().top + scrollY));
   const rows = await panel.locator('.main-row:visible').evaluateAll(rows => rows.map(row => new Set([...row.children]
      .filter(el => getComputedStyle(el).position !== 'absolute').map(el => Math.round((el.getBoundingClientRect().top + el.getBoundingClientRect().bottom) / 6))).size));
   expect(rows, `${lang} ${width}`).toEqual([1, 1]);
   const before = await tops();
   await chart.hover({ position: { x: 400, y: 200 } });
   await expect(panel.locator('.main-year-note')).toHaveText(/\d+ (people|person|persone|persona)/);
   expect(await tops()).toBe(before);
   // The lanes open under the button, which stays where the finger is.
   const lanes = panel.locator('.main-lanes-toggle'), at = await lanes.boundingBox();
   await lanes.click();
   expect(await lanes.boundingBox()).toEqual(at);
   await expect(panel.getByRole('group', { name: /^(Corsie|Lanes)$/ }).getByRole('button')).toHaveCount(6);
   await lanes.click();
   await page.mouse.move(0, 0);
   expect(await tops()).toBe(before);
});

test('the chart has a table alternative', async ({ page }) => {
   await gotoReady(page, '/timeline');
   await page.getByRole('button', { name: 'Show as a table' }).click();
   await expect(page.getByRole('table')).toContainText('Jeremiah 25');
});

test('positions, pins and releases a year with the keyboard (the year line is on by default)', async ({ page }, testInfo) => {
   await gotoReady(page, '/timeline?win=-1925..-1905');
   const phone = isMobileProject(testInfo);
   const slider = page.getByRole('slider', { name: 'Year line' });
   const flag = page.locator('.tl-year-flag');
   const pinned = page.locator('.tl-year-flag', { hasText: 'year pinned' });
   const isaac = page.locator('.main-drawing').getByText('Isaac', { exact: true });
   // On a touch screen focusing the slider does not set the year: move it away and back.
   await slider.press('End');
   await slider.press('Home');
   await expect(flag).toContainText('1926 B.C.E.');
   await expect(isaac).toHaveCSS('font-weight', '500');
   for (let i = 0; i < 8; i++) await slider.press('ArrowRight');
   await expect(flag).toContainText('1918 B.C.E.');
   await expect(isaac).toHaveCSS('font-weight', '700');
   if (phone) {
      // Touch: the slider sets the year by hand; "Release year" gives the line back to the selected chapter.
      await expect(pinned).toHaveCount(1);
      await slider.press('Tab');
      await expect(page.getByRole('button', { name: 'Release year' })).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(pinned).toHaveCount(0);
      return;
   }
   // From 900px with a mouse the slider row is there for the keyboard: it shows while it holds the focus.
   await expect(slider).toBeVisible();
   await slider.press('Tab');
   await expect(page.getByRole('button', { name: 'Pin year' })).toBeFocused();
   await page.keyboard.press('Enter');
   await expect(flag).toContainText('year pinned');
   await page.keyboard.press('Space');
   await expect(flag).toHaveCount(0);
   await expect(isaac).toHaveCSS('font-weight', '500');
});

test('desktop: hovering a chapter previews its axes without opening a card', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   await gotoReady(page, '/timeline');
   const mark = page.locator('[data-main-pinch-marks] [data-chapter="daniel-2"]');
   await mark.scrollIntoViewIfNeeded();
   const box = (await mark.boundingBox())!;
   await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
   const card = page.locator('.tl-pop');
   await expect(card).toHaveCount(0);
   await expect(page.locator('[data-chapter-label="daniel-2"]').first()).toHaveText('Dan 2');
   // Its exact writing year is a selected tick of the writing axis.
   await expect(page.locator('.main-axis-plate', { hasText: /^604( B\.C\.E\.)?$/ }).first()).toBeVisible();
   await page.mouse.move(5, 5);
   await expect(card).toHaveCount(0);
});
for (const [id, name, url] of [['daniel-2', 'Daniel 2', '/timeline'], ['jeremiah-52', 'Jeremiah 52', '/timeline?win=-620..-560']] as const) {
test(`desktop: ${name} hovered for 1.5 s opens no card and does not move (no flicker, I-1)`, async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   await gotoReady(page, url);
   const mark = page.locator(`[data-main-pinch-marks] [data-chapter="${id}"]`);
   await mark.scrollIntoViewIfNeeded();
   const header = page.locator('.main-chapter-header'), chart = page.locator('.main-drawing svg').first();
   const before = { header: (await header.boundingBox())!.height, chart: (await chart.boundingBox())!.height };
   const box = (await mark.boundingBox())!;
   await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
   const card = page.locator('.tl-pop');
   await expect(card).toHaveCount(0);
   // Neither the header above the chart nor the chart itself changes height with the focus.
   expect((await header.boundingBox())!.height).toBe(before.header);
   expect((await chart.boundingBox())!.height).toBe(before.chart);
   const ys: number[] = [];
   for (let i = 0; i < 6; i++) {
      ys.push((await mark.boundingBox())!.y);
      await expect(card).toHaveCount(0);
      await page.waitForTimeout(250);
   }
   expect(new Set(ys.map(y => Math.round(y))).size).toBe(1);
   expect(Math.abs(ys[0] - box.y)).toBeLessThan(1);
});
}

/**
 * The chart on the page (and how far the page is scrolled), and where each mark, name, year and lane is in it. What a
 * highlight adds is not: years on plates and the names of lit chapters (in `over`), and the people and events on the line of
 * a lane's name, which is free at rest. Era names are left out too: the year line under the pointer hides those it covers.
 */
function chartPlaces(page: Page) {
   return page.locator('.main-drawing > svg').first().evaluate(svg => {
      type Box = [ left: number, top: number, right: number, bottom: number ];
      const own = svg.getBoundingClientRect();
      /** In the drawing, which a phone may have scrolled sideways to reach a mark. */
      const box = (el: Element): Box => {
         const r = el.getBoundingClientRect();
         return [ r.left - own.left, r.top - own.top, r.right - own.left, r.bottom - own.top ];
      };
      const at = (el: Element, ...names: string[]) => names.map(name => Math.round(Number(el.getAttribute(name)) * 10) / 10).join(' ');
      const places: Record<string, { at: string; box: Box }> = {};
      const add = (key: string, el: Element, ...names: string[]) => { places[key] = { at: at(el, ...names), box: box(el) }; };
      const lanes = [ ...svg.querySelectorAll('.main-pill') ].map(box);
      const beside = (el: Element) => lanes.some(lane => Math.abs(box(el)[3] - lane[3]) < 6);
      for (const el of svg.querySelectorAll('[data-main-pinch-marks] > [data-chapter]')) add('chapter ' + el.getAttribute('data-chapter'), el.querySelector('rect')!, 'x', 'y', 'width');
      for (const el of svg.querySelectorAll('[data-event]')) if (!beside(el)) add('event ' + el.getAttribute('data-event'), el.querySelector('rect')!, 'x', 'y');
      for (const el of svg.querySelectorAll('.main-hit text')) if (!beside(el)) add(`name ${el.textContent} ${at(el, 'x')}`, el, 'y');
      for (const el of svg.querySelectorAll('.main-pill, .main-book-label')) add(`name ${el.textContent} ${at(el, 'x')}`, el, 'y');
      // The same year can stand on both axes: its height is part of what it is.
      for (const el of svg.querySelectorAll('.main-tick')) add(`year ${/\d+/.exec(el.textContent)?.[0]} ${at(el, 'x', 'y')}`, el);
      return { chart: [ own.left + scrollX, own.top + scrollY, own.right + scrollX, own.bottom + scrollY, scrollY ].map(Math.round), places, over: [ ...svg.querySelectorAll('.main-axis-plate rect, rect:has(+ .main-chapter-label)') ].map(box) };
   });
}
/** What is not where it was: moved, or gone with nothing new over its place. */
function displaced(before: Awaited<ReturnType<typeof chartPlaces>>, now: typeof before): string[] {
   const over = [ ...now.over, ...Object.entries(now.places).filter(([ key ]) => !(key in before.places)).map(([ , place ]) => place.box) ];
   const covered = (b: number[]) => over.some(a => a[0] < b[2] + 9 && a[2] > b[0] - 9 && a[1] < b[3] + 9 && a[3] > b[1] - 9);
   return Object.entries(before.places).flatMap(([ key, { at, box } ]) => {
      const place = now.places[key];
      return place ? place.at === at ? [] : [ `${key}: ${at} -> ${place.at}` ] : covered(box) ? [] : [ `${key}: gone` ];
   });
}
test('selecting an event, a person or a chapter moves nothing on the chart (owner 2026-12-22)', async ({ page }, testInfo) => {
   test.setTimeout(60_000);
   const phone = isMobileProject(testInfo);
   await page.unroute('**/generated/timeline/**');
   await gotoReady(page, '/timeline');
   await page.evaluate(() => document.fonts.ready);
   const drawing = page.locator('.main-drawing > svg').first();
   // Let the opening reveal (a smooth scroll to the selected chapter) finish first.
   await expect.poll(async () => { const { chart } = await chartPlaces(page); await page.waitForTimeout(150); return String(chart) === String((await chartPlaces(page)).chart); }).toBe(true);
   const before = await chartPlaces(page);
   expect(Object.keys(before.places).length).toBeGreaterThan(100);
   /** Clicks or taps the middle of a mark; gives the chart's box as it was then (a phone may have to scroll to the mark). */
   const press = async (mark: ReturnType<Page['locator']>) => {
      await mark.scrollIntoViewIfNeeded();
      const { chart } = await chartPlaces(page), box = (await mark.boundingBox())!, x = box.x + box.width / 2, y = box.y + box.height / 2;
      await (phone ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
      return chart;
   };
   const names = [ drawing.locator('.main-hit[data-event] text'), drawing.locator('.main-hit:not([data-event]) > text:not([data-group-band])') ];
   for (const list of names) for (const share of phone ? [ 0.3, 0.7 ] : [ 0.2, 0.5, 0.8 ]) {
      const mark = list.nth(Math.floor(await list.count() * share)), name = (await mark.textContent())!, chart = await press(mark);
      // Who speaks of it is under the chart: it comes and goes without moving the chart.
      await expect(page.locator('.main-who')).toContainText(name);
      const now = await chartPlaces(page);
      expect(now.chart, name).toEqual(chart);
      expect(displaced(before, now), name).toEqual([]);
      // A card with more to say stands over the names beside its mark, until it is closed.
      const card = page.locator('.tl-pop');
      if (phone) await page.keyboard.press('Escape');
      else if (await card.count()) await card.getByRole('button', { name: 'Close', exact: true }).click();
      await expect(phone ? page.getByRole('dialog') : card).toHaveCount(0);
   }
   for (const id of phone ? [] : [ '1-samuel-2', 'ezekiel-31', 'matthew-5' ]) {
      const chart = await press(drawing.locator(`[data-main-pinch-marks] > [data-chapter="${id}"] > rect`).first());
      await expect(page).toHaveURL(url => (url.searchParams.get('pin') ?? '').split(',').includes(id));
      await expect(page.locator('.main-pins')).toBeVisible();
      const now = await chartPlaces(page);
      expect(now.chart, id).toEqual(chart);
      // The chapter chosen on opening is not lit any more: the years and names it covered are back.
      expect(displaced(before, now), id).toEqual([]);
   }
   await page.locator('.main-who').getByRole('button', { name: 'Remove', exact: true }).click();
   await expect(page.locator('.main-who')).toHaveCount(0);
   // With the chapter of the opening still the lit one, everything is back where and as it was.
   const at = (places: typeof before.places) => Object.entries(places).map(([ key, place ]) => `${key}: ${place.at}`).sort();
   if (phone) expect(at((await chartPlaces(page)).places)).toEqual(at(before.places));
});
for (const lang of [ 'en', 'it' ]) test(`the chart stays where it is whatever the chapter above it needs (${lang}, owner 2026-12-22)`, async ({ page }, testInfo) => {
   test.setTimeout(60_000);
   const phone = isMobileProject(testInfo);
   await page.unroute('**/generated/timeline/**');
   const top = () => page.locator('.main-drawing > svg').first().evaluate(svg => svg.getBoundingClientRect().top + scrollY);
   // The most references, the longest names and the longest dates.
   const ids = [ '2-kings-25', 'song-of-solomon-8', '1-thessalonians-5', 'hosea-14' ];
   for (const width of phone ? [ 320, 390 ] : [ 900, 1440 ]) {
      await page.setViewportSize({ width, height: 900 });
      await gotoReady(page, '/timeline?lang=' + lang);
      await page.evaluate(() => document.fonts.ready);
      const rest = await top(), heading = page.locator('.main-chapter-heading strong');
      for (const [ i, id ] of ids.entries()) {
         const last = await heading.textContent();
         await page.locator(`[data-main-pinch-marks] > [data-chapter="${id}"]`).dispatchEvent('pointerover', { pointerType: 'mouse', clientX: 100 + i * 10, clientY: 100 });
         await expect(heading).not.toHaveText(last!);
         // Of the 4 references of 2 Kings 25 the header shows two and counts the others.
         if (i === 0 && !phone) await expect(page.locator('.main-chapter-header')).toContainText('+2');
         // Nothing it says is cut by its height.
         if (!phone) expect(await page.locator('.main-chapter-header').evaluate(el => el.scrollHeight - el.clientHeight), id).toBeLessThanOrEqual(0);
         expect(await top(), `${id} at ${width}px`).toBe(rest);
      }
      if (!phone) continue;
      // Above the chart a phone also has the year's row. Its button gets a longer name while the year is pinned.
      const button = page.locator('.main-yearline button');
      await button.click();
      await expect(button).toHaveText(lang === 'it' ? 'Sblocca anno' : 'Release year');
      expect(await top(), `pinned year at ${width}px`).toBe(rest);
      // It says how many people were alive, but not for a year outside the period.
      await gotoReady(page, `/timeline?lang=${lang}&win=1..100&pin=psalms-74`);
      await expect(page.locator('.main-yearline')).toBeVisible();
      await expect(page.locator('.main-year-count')).toHaveCount(0);
      expect(await top(), `no count at ${width}px`).toBe(rest);
   }
});
/** How far a phone's chart is scrolled sideways, once a smooth scroll is over. */
async function sideways(page: Page): Promise<number> {
   const read = () => page.locator('.main-well .tl-chart-scroll').evaluate(el => el.scrollLeft);
   let last = -1;
   await expect.poll(async () => { const was = last; last = await read(); return last === was; }, { intervals: [ 250 ] }).toBe(true);
   return last;
}
test('phone: a tapped chapter stays under the finger, and taking a pin off scrolls nothing (owner 2026-12-22)', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   test.setTimeout(60_000);
   await page.unroute('**/generated/timeline/**');
   // So far in, a mark is wide enough (13px) for a tap to mean that one chapter.
   await gotoReady(page, '/timeline?win=-640..-580');
   const chart = page.locator('.main-well .tl-chart-scroll');
   const edges = await chart.evaluate(el => {
      window.scrollBy({ top: el.getBoundingClientRect().top - 150, behavior: 'instant' });
      const { left, right } = el.getBoundingClientRect();
      return { left, right };
   });
   /** Brings a chapter to `x` on the screen, taps it and closes its sheet: how far the chart then went sideways. */
   const tap = async (id: string, x: number) => {
      const at = await page.locator(`[data-main-pinch-marks] > [data-chapter="${id}"] > rect`).first().evaluate((mark, x) => {
         const box = mark.getBoundingClientRect();
         mark.closest('.tl-chart-scroll')!.scrollBy({ left: box.left + box.width / 2 - x, behavior: 'instant' });
         return { x, y: box.top + box.height / 2 };
      }, x);
      const before = await sideways(page);
      await page.touchscreen.tap(at.x, at.y);
      await expect(page).toHaveURL(url => (url.searchParams.get('pin') ?? '').split(',').includes(id));
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      return await sideways(page) - before;
   };
   expect(await tap('jeremiah-21', edges.left + 120)).toBe(0);
   // 30px from the edge its name has no room: it comes in by the 30px that are missing, not to the middle.
   expect(Math.abs(await tap('ezekiel-1', edges.right - 30) - 30)).toBeLessThanOrEqual(1);
   // With both pins off the screen, the chart does not go to the older one when the newest is taken off.
   await chart.evaluate(el => el.scrollTo({ left: el.scrollWidth, behavior: 'instant' }));
   const end = await sideways(page);
   const remove = page.locator('.main-pins').getByRole('button', { name: /^Remove / });
   await remove.last().click();
   await expect(remove).toHaveCount(1);
   expect(await sideways(page)).toBe(end);
});
test('phone: the name of a lane never lies over a selected person (owner 2026-12-22)', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   test.setTimeout(60_000);
   await page.unroute('**/generated/timeline/**');
   for (const id of [ 'ruth', 'nebuchadnezzar' ]) {
      await gotoReady(page, '/timeline?sel=' + id);
      const person = page.locator('.main-drawing > svg .main-hit', { has: page.locator('rect[stroke="var(--select)"]') }).first();
      await expect(person).toBeAttached();
      await sideways(page);
      // The name of the lane stays at the left edge of the screen: bring the person there.
      const under = await person.evaluate(el => {
         const chart = el.closest('.tl-chart-scroll')!;
         chart.scrollTo({ left: chart.scrollLeft + el.getBoundingClientRect().left - chart.getBoundingClientRect().left - 4, behavior: 'instant' });
         const a = el.getBoundingClientRect();
         return [ ...chart.querySelectorAll('.tl-lane-label') ].filter(label => {
            const b = label.getBoundingClientRect();
            return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
         }).map(label => label.textContent);
      });
      expect(under, id).toEqual([]);
   }
});
test('“›” under the chart stays under the pointer when a row comes in above it (owner 2026-12-22)', async ({ page }, testInfo) => {
   test.setTimeout(60_000);
   const phone = isMobileProject(testInfo);
   await page.unroute('**/generated/timeline/**');
   await gotoReady(page, '/timeline');
   // Pressed four times in one place, it goes four chapters on: Jeremiah 25 to 29. It is low on the screen, so that the page
   // is long enough to scroll by the new row also where the next chapter has less to show.
   const next = page.locator('#main-chapter-details').getByRole('button', { name: 'Next chapter' });
   await next.evaluate(el => window.scrollBy({ top: el.getBoundingClientRect().top - innerHeight + 150, behavior: 'instant' }));
   const at = (await next.boundingBox())!, x = at.x + at.width / 2, y = at.y + at.height / 2;
   for (const chapter of [ 26, 27, 28, 29 ]) {
      await (phone ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
      await expect(page).toHaveURL(url => url.searchParams.get('pin') === 'jeremiah-' + chapter);
      expect(Math.abs((await next.boundingBox())!.y - at.y), `after Jeremiah ${chapter}`).toBeLessThanOrEqual(1);
   }
});
test('the lists under the chart stay where they are when something is selected in them (owner 2026-12-22)', async ({ page }) => {
   test.setTimeout(60_000);
   await page.unroute('**/generated/timeline/**');
   await gotoReady(page, '/timeline');
   await page.getByText('Select in the chart').click();
   // The first chapter brings the row of pins, the first person "Who speaks of it".
   const lists = page.locator('.main-picker select');
   for (const [ i, value ] of [ 'genesis-12', 'nebuchadnezzar' ].entries()) {
      const list = lists.nth(i);
      await list.scrollIntoViewIfNeeded();
      const { y } = (await list.boundingBox())!;
      await list.selectOption(value);
      await expect(page.locator(i ? '.main-who' : '.main-pins')).toBeVisible();
      expect(Math.abs((await list.boundingBox())!.y - y), value).toBeLessThanOrEqual(1);
   }
});

test('desktop: a pinned chapter uses the header link instead of a card or a mark tab stop', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   await gotoReady(page, '/timeline?pin=daniel-2');
   const chart = page.getByRole('img', { name: /written/ });
   await expect(chart.locator('[tabindex="0"]:not([role="separator"]), [role="button"]')).toHaveCount(0);
   const chapter = chart.locator('[data-main-pinch-marks] [data-chapter="genesis-12"]');
   await expect(page.locator('.tl-pop')).toHaveCount(0);
   // Dispatch to the mark itself. Tiny overview glyphs can move under a stationary pointer as the preview repacks.
   await chapter.dispatchEvent('click');
   await expect(page).toHaveURL(url => (url.searchParams.get('pin') ?? '').includes('genesis-12'));
   await expect(page.locator('.tl-pop')).toHaveCount(0);
   // The pins are under the chart, so the link is in the header above it whatever is pinned (owner 2026-12-22).
   const link = page.locator('.main-chapter-header').getByRole('link', { name: 'Details below ↓' });
   await expect(page.locator('.main-pins button')).toHaveCount(2);
   // There is one link, even while the heading previews another chapter.
   await chart.locator('[data-main-pinch-marks] [data-chapter="jeremiah-52"]').dispatchEvent('pointerover',
      { pointerType: 'mouse', clientX: 100, clientY: 100 });
   await expect(page.locator('.main-chapter-heading strong')).toHaveText('Jeremiah 52');
   await expect(page.getByRole('link', { name: 'Details below ↓' })).toHaveCount(1);
   await link.click();
   await expect(page.locator('#main-chapter-details h2')).toBeFocused();
});

test('desktop: a chapter click wins over a preview under the stationary pointer', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   await gotoReady(page, '/timeline');
   const marks = page.locator('[data-main-pinch-marks]');
   const clicked = marks.locator('[data-chapter="jeremiah-25"]');
   const neighbour = marks.locator('[data-chapter="jeremiah-52"]');
   const heading = page.locator('.main-chapter-heading strong');
   const point = { pointerType: 'mouse', clientX: 100, clientY: 100 };
   await neighbour.dispatchEvent('pointerover', point);
   await expect(heading).toHaveText('Jeremiah 52');
   await clicked.dispatchEvent('click', { ...point, detail: 1 });
   await expect(heading).toHaveText('Jeremiah 25');
   // The chart can fire pointer entry again as the selection changes what's under the pointer.
   await neighbour.dispatchEvent('pointerover', point);
   await expect(heading).toHaveText('Jeremiah 25');
   await neighbour.dispatchEvent('pointermove', { ...point, clientX: 105 });
   await expect(heading).toHaveText('Jeremiah 52');
});

test('desktop: selecting an unlabelled event prints the full title without a card', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   const base = events.events.find(event => event.id === 'fall-of-babylon')!;
   const crowded = Array.from({ length: 4 }, (_, i) => ({
      ...base, id: `crowded-event-${i}`, when: year(i === 3 ? -608 : -600),
      importance: i === 3 ? 'normal' : 'major',
      title: { en: `World event ${i} with a title long enough to compete for space`, it: `Evento mondiale ${i} con un titolo lungo` },
   }));
   await page.route(/\/all\/events\.json(?:\?|$)/, route => route.fulfill({ json: { events: [...events.events, ...crowded] } }));
   await gotoReady(page, '/timeline?win=-700..-500');
   const mark = page.locator('[data-event="crowded-event-3"]');
   await expect(mark).toBeVisible();
   await expect(mark.locator('text')).toHaveCount(0);
   await mark.click();
   await expect(mark.locator('text')).toHaveText(crowded[3].title.en);
   await expect(page.locator('.tl-pop')).toHaveCount(0);
});

test('desktop: a long Babylon band opens its full-name card at the click', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   await gotoReady(page, '/timeline?win=-680..-500');
   const band = page.locator('[data-group-band="babylonian-empire"]');
   await expect(band).toHaveText('Babylon');
   const rect = band.locator('..').locator('rect');
   await rect.evaluate(el => el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }));
   const box = (await rect.boundingBox())!;
   expect(box.width).toBeGreaterThan(200);
   const x = box.x + box.width * 0.3;
   await page.mouse.click(x, box.y + box.height / 2);
   const card = page.getByRole('dialog', { name: 'Babylonian Empire' });
   await expect(card).toBeVisible();
   const c = (await card.boundingBox())!, b = (await rect.boundingBox())!;
   expect(Math.abs(c.x + c.width / 2 - x)).toBeLessThan(12);
   expect(c.y >= b.y + b.height || c.y + c.height <= b.y).toBe(true);
});

test('phone: the year readout stays on screen with the lower axis in view, and a drag on it moves the year (I-4)', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   await gotoReady(page, '/timeline');
   const readout = page.locator('[data-main-year-chip] .tl-year-readout');
   await expect(readout).toContainText('625 B.C.E.');
   const svg = page.getByRole('img', { name: /written/ });
   const top = (await svg.boundingBox())!;
   // The referred axis is about 45% down the chart: bring it to the middle of the screen.
   await page.evaluate(y => window.scrollBy(0, y), top.y + top.height * 0.45 - 300);
   const box = (await readout.boundingBox())!;
   expect(box.y).toBeGreaterThanOrEqual(0);
   expect(box.y + box.height).toBeLessThan(page.viewportSize()!.height);
   expect(await readout.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBe(13);
   // Not under the app's top bar: once the bar has settled after the scroll, the chip is what a finger at its centre touches.
   await expect.poll(async () => {
      const now = (await readout.boundingBox())!;
      return page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('[data-main-year-chip]'), [now.x + now.width / 2, now.y + now.height / 2]);
   }).toBe(true);
   const chip = (await readout.boundingBox())!;
   await page.mouse.move(chip.x + chip.width / 2, chip.y + chip.height / 2);
   await page.mouse.down();
   await page.mouse.move(chip.x + chip.width / 2 + 60, chip.y + chip.height / 2, { steps: 5 });
   await page.mouse.up();
   await expect(readout).not.toContainText('625 B.C.E.');
});
test('phone: the people count follows the year slider outside Filters', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   await gotoReady(page, '/timeline');
   const note = page.locator('.main-well .main-year-count');
   await expect(note).toBeVisible();
   await expect(note).toHaveText('1 of 5 alive');
   const slider = page.getByRole('slider', { name: 'Year line' });
   await expect(slider).toHaveAttribute('aria-valuetext', '625 B.C.E.');
   await expect(slider).toHaveAccessibleDescription('1 of 5 alive');
   await slider.press('Home');
   await expect(note).toHaveText('0 of 5 alive');
   await page.getByRole('button', { name: /^Filters/ }).click();
   const sheet = page.getByRole('dialog');
   await expect(sheet).toBeVisible();
   await expect(sheet.getByText(/alive/)).toHaveCount(0);
   await sheet.getByRole('button', { name: 'Year line' }).click();
   await sheet.getByRole('button', { name: 'Done' }).click();
   await expect(note).toHaveCount(0);
});

test('phone: the year line is set on load at the selected chapter, and a tap on empty chart moves it', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   await gotoReady(page, '/timeline');
   const flag = page.locator('.tl-year-flag');
   await expect(flag).toContainText('625 B.C.E.');
   await expect(page.locator('.main-chapter-written')).toContainText('written 625 B.C.E. →');
   const region = page.getByRole('region', { name: /scroll sideways/ });
   await expect.poll(async () => { const a = await region.evaluate(el => el.scrollLeft); await page.waitForTimeout(150); return a === await region.evaluate(el => el.scrollLeft); }).toBe(true);
   // Low in the chart (the world lane), away from every chapter mark: scroll that part into view first.
   const svg = page.getByRole('img', { name: /written/ });
   const top = (await svg.boundingBox())!;
   await page.evaluate(y => window.scrollBy(0, y), top.y + top.height - 400);
   // A tap during a (smooth) scroll only stops the scroll: wait until the page is still.
   await expect.poll(async () => { const a = await page.evaluate(() => window.scrollY); await page.waitForTimeout(150); return a === await page.evaluate(() => window.scrollY); }).toBe(true);
   const box = (await svg.boundingBox())!, scroller = (await region.boundingBox())!;
   await page.touchscreen.tap(scroller.x + 40, box.y + box.height - 20);
   await expect(page.locator('.tl-year-flag', { hasText: 'year pinned' })).toHaveCount(1);
   await expect(flag).not.toContainText('625 B.C.E.');
});

test('phone: dragging the year flag moves the year and does not scroll the chart', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   await gotoReady(page, '/timeline');
   const flag = page.locator('.tl-year-flag');
   await expect(flag).toContainText('625 B.C.E.');
   const region = page.getByRole('region', { name: /scroll sideways/ });
   const still = async () => {
      await expect.poll(async () => {
         const a = [await region.evaluate(el => el.scrollLeft), await page.evaluate(() => window.scrollY)];
         await page.waitForTimeout(150);
         const b = [await region.evaluate(el => el.scrollLeft), await page.evaluate(() => window.scrollY)];
         return a[0] === b[0] && a[1] === b[1];
      }).toBe(true);
   };
   await still();
   // Bring the flag (top of the drawing) below the sticky period strip.
   const handle = page.locator('.tl-year-flag-hit');
   await handle.evaluate(el => el.scrollIntoView({ block: 'center', inline: 'nearest' }));
   await still();
   const box = (await handle.boundingBox())!;
   const x = Math.round(box.x + box.width / 2), y = Math.round(box.y + Math.min(box.height, 30) / 2);
   expect(await handle.evaluate((el, point) => document.elementFromPoint(point.x, point.y) === el, { x, y })).toBe(true);
   const left = await region.evaluate(el => el.scrollLeft), top = await page.evaluate(() => window.scrollY);
   const cdp = await page.context().newCDPSession(page);
   await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [ { x, y } ] });
   for (let i = 1; i <= 10; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [ { x: x - i * 8, y } ] });
   await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
   await expect(flag).not.toContainText('625 B.C.E.');
   await expect(page.locator('.tl-year-flag', { hasText: 'year pinned' })).toHaveCount(1);
   await expect(page.locator('.tl-year-readout')).toHaveAttribute('data-pinned', '');
   await still();
   expect(await region.evaluate(el => el.scrollLeft)).toBe(left);
   expect(await page.evaluate(() => window.scrollY)).toBe(top);   // Near the right edge of the screen the hint turns left instead of being cut (design m-8).
   const width = page.viewportSize()!.width;
   const at = (await handle.boundingBox())!, hx = Math.round(at.x + at.width / 2);
   await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [ { x: hx, y } ] });
   for (let i = 1; i <= 10; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [ { x: hx + (width - 40 - hx) * i / 10, y } ] });
   await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
   const hint = (await page.locator('.tl-year-flag .tl-chart-label').boundingBox())!;
   expect(hint.x + hint.width).toBeLessThanOrEqual(width);
});

test('phone: the chart scrolls sideways at its natural width, with the zoom bar under it', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   await gotoReady(page, '/timeline');
   const region = page.getByRole('region', { name: /scroll sideways/ });
   const size = await region.evaluate(el => ({ scroll: el.scrollWidth, client: el.clientWidth }));
   expect(size.scroll).toBeGreaterThan(size.client * 2);
   expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(await page.evaluate(() => document.documentElement.clientWidth));
   const chart = await region.boundingBox(), zoom = await page.getByRole('button', { name: 'Zoom in' }).boundingBox();
   expect(zoom!.y).toBeGreaterThan(chart!.y + chart!.height - 1);
   // The period strip starts within the first screen.
   expect((await page.getByRole('group', { name: /Period shown/ }).boundingBox())!.y).toBeLessThan(400);

   // A real touch swipe: sideways it scrolls the chart (not the page), up and down it scrolls the page (not the chart).
   const cdp = await page.context().newCDPSession(page);
   const strip = page.getByRole('group', { name: /Period shown/ });
   const swipe = async (dx: number, dy: number) => {
      const box = (await region.boundingBox())!;
      const stripBox = (await strip.boundingBox())!;
      // After scrolling the page, the sticky strip can cover the first 100 CSS px.
      const x = Math.round(box.x + box.width / 2);
      const y = Math.round(Math.max(box.y + 100, stripBox.y + stripBox.height + 24));
      expect(await region.evaluate((el, point) => el.contains(document.elementFromPoint(point.x, point.y)), { x, y })).toBe(true);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [ { x, y } ] });
      for (let i = 1; i <= 10; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [ { x: x + dx * i / 10, y: y + dy * i / 10 } ] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      // Do not attribute the previous gesture's final inertial pixels to the next swipe.
      await expect.poll(async () => {
         const before = await scrolls();
         await page.waitForTimeout(150);
         const after = await scrolls();
         return before[0] === after[0] && before[1] === after[1];
      }).toBe(true);
   };
   const scrolls = () => Promise.all([ region.evaluate(el => el.scrollLeft), page.evaluate(() => window.scrollY) ]);
   // Let the opening reveal (a smooth scroll to the selected chapter) finish first.
   await expect.poll(async () => { const a = await region.evaluate(el => el.scrollLeft); await page.waitForTimeout(150); return a === await region.evaluate(el => el.scrollLeft); }).toBe(true);
   const [ left0, page0 ] = await scrolls();
   await swipe(-250, 0);
   const [ left1, page1 ] = await scrolls();
   expect(left1).toBeGreaterThan(left0 + 100);
   expect(page1).toBe(page0);
   await swipe(0, -250);
   const [ left2, page2 ] = await scrolls();
   expect(page2).toBeGreaterThan(page1 + 100);
   expect(left2).toBe(left1);
   await swipe(200, 0);
   expect(await region.evaluate(el => el.scrollLeft)).toBeLessThan(left2 - 100);
});
test('phone: filters live in a sheet with a count, and a tap on a mark opens the selection sheet', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   await gotoReady(page, '/timeline');
   await page.getByRole('button', { name: 'Filters', exact: true }).click();
   const filters = page.getByRole('dialog', { name: 'Filters' });
   await filters.getByRole('button', { name: 'Bible times only', exact: true }).click();
   await filters.getByRole('button', { name: 'Done' }).click();
   await expect(page.getByRole('button', { name: 'Filters, 1 active' })).toBeVisible();

   const mark = page.locator('.main-drawing .main-hit', { hasText: /^Fall of Jerusalem$/ }).first();
   await mark.scrollIntoViewIfNeeded();
   await mark.tap();
   const sheet = page.getByRole('dialog', { name: 'Fall of Jerusalem' });
   await expect(sheet).toBeVisible();
   await expect(page).toHaveURL(/sel=fall-of-jerusalem/);
   await sheet.getByRole('button', { name: 'Close' }).click();
   await expect(sheet).toBeHidden();
   await expect(page.getByRole('region', { name: /scroll sideways/ })).toBeFocused();
});

test('mouse pan clips moving marks, keeps lane pills fixed and writes the window on release', async ({ page }) => {
   const initialWindow = '-900..-500';
   await gotoReady(page, '/timeline?win=' + initialWindow);
   const host = page.locator('.main-drawing');
   await checkLivePeriodPan(page, host, host.locator('.main-pill-mark').first(), 160, 110);
   await expect(page).toHaveURL(url => url.searchParams.get('win') !== initialWindow);
});

test('horizontal wheel scrolling updates the period strip’s visible band', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   await gotoReady(page, '/timeline?win=-900..-500');
   await checkPeriodWheel(page, page.locator('.main-drawing'));
});

test.describe('wide touch chart', () => {
   test.use({ hasTouch: true });

   test('a one-finger drag previews the window before release', async ({ page, context }, testInfo) => {
      test.skip(isMobileProject(testInfo));
      const initialWindow = '-900..-500';
      await gotoReady(page, '/timeline?win=' + initialWindow);
      const host = page.locator('.main-drawing');
      await host.scrollIntoViewIfNeeded();
      const box = (await host.boundingBox())!;
      const x = Math.round(box.x + 180), y = Math.round(Math.max(box.y, 0) + 115);
      const strip = page.locator('.tl-period-window');
      const left = await strip.evaluate(el => el.style.left);
      const cdp = await context.newCDPSession(page);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      try {
         for (let dx = 40; dx <= 200; dx += 40) {
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx, y }] });
         }
         await expect(host).toHaveAttribute('data-window-drag', '');
         await expect.poll(() => strip.evaluate(el => el.style.left)).not.toBe(left);
         await expect(page).toHaveURL(url => url.searchParams.get('win') === initialWindow);
      } finally { await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
      await expect(page).toHaveURL(url => url.searchParams.get('win') !== initialWindow);
   });
});

test('a live pinch moves dates without stretching glyphs and lays out once on release', async ({ page }) => {
   const initialWindow = '-900..-500';
   await gotoReady(page, '/timeline?win=' + initialWindow);
   const host = page.locator('.main-drawing');
   const geometry = await host.evaluate(async el => {
      const pill = el.querySelector('.main-pill-mark')!;
      const canvas = el.querySelector('canvas')!;
      const ctx = canvas.getContext('2d')!;
      const points: { x: number; y: number; diameter: number; round: boolean }[] = [];
      const arc = ctx.arc.bind(ctx), square = ctx.strokeRect.bind(ctx);
      ctx.arc = (x, y, r, start, end, reverse) => {
         points.push({ x, y, diameter: 2 * r, round: true });
         arc(x, y, r, start, end, reverse);
      };
      ctx.strokeRect = (x, y, w, h) => {
         points.push({ x: x + w / 2, y: y + h / 2, diameter: w, round: false });
         square(x, y, w, h);
      };
      const marks = el.querySelector('[data-main-pinch-marks]')!;
      const track = marks.closest('[data-window-track]')!;
      const tick = el.querySelector('[data-window-track] .main-tick')!;
      const svgRect = el.getBoundingClientRect();
      const x = svgRect.left + svgRect.width * 0.3;
      const strip = document.querySelector<HTMLElement>('.tl-period-window')!;
      const snapshot = () => ({
         tick: getComputedStyle(tick).visibility,
         pill: pill.getBoundingClientRect().x,
         transform: getComputedStyle(track).transform,
         markCount: marks.querySelectorAll('g[data-chapter]').length,
         sameNode: el.contains(marks),
         canvasActive: el.hasAttribute('data-main-canvas-pinch'),
         canvasArea: canvas.width * canvas.height,
         svgVisible: getComputedStyle(marks).display !== 'none',
         window: new URLSearchParams(location.search).get('win'),
         stripWidth: strip.style.width,
      });
      const dots = Array.from(marks.querySelectorAll<SVGGraphicsElement>('[data-main-pinch-dot]')).map(dot => {
         const box = dot.getBBox();
         return { x: box.x + box.width / 2, y: box.y + box.height / 2, diameter: box.width, round: dot.localName === 'circle' };
      });
      const touch = (type: string, xs: number[]) => el.dispatchEvent(new TouchEvent(type, {
         bubbles: true, cancelable: true, touches: xs.map((clientX, identifier) =>
            new Touch({ target: el, clientX, clientY: svgRect.top + 180, identifier })),
      }));
      const start = snapshot();
      touch('touchstart', [x - 30, x + 30]);
      touch('touchmove', [x - 60, x + 60]);
      // A settled preview must still be the original drawing, even past the old redraw gap.
      await new Promise(resolve => setTimeout(resolve, 350));
      const during = snapshot();
      const transform = new DOMMatrix(during.transform);
      const near = (a: number, b: number) => Math.abs(a - b) < 0.01;
      const unchangedGlyphedPoints = dots.filter(dot => {
         const x = dot.x * transform.a + transform.e;
         return Math.abs(x - dot.x) > 2 && points.some(p => near(p.x, x) && near(p.y, dot.y)
            && near(p.diameter, dot.diameter) && p.round === dot.round);
      }).length;
      touch('touchend', []);
      return { start, during, unchangedGlyphedPoints, releasedCanvas: [canvas.width, canvas.height] };
   });
   expect(geometry.during.transform).not.toBe(geometry.start.transform);
   expect(geometry.during.canvasActive).toBe(true);
   expect(geometry.during.canvasArea).toBeGreaterThan(0);
   expect(geometry.releasedCanvas).toEqual([0, 0]);
   expect(geometry.start.svgVisible).toBe(true);
   expect(geometry.during.svgVisible).toBe(false);
   expect(geometry.unchangedGlyphedPoints).toBeGreaterThan(0);
   expect(geometry.start.tick).toBe('visible');
   expect(geometry.during.tick).toBe('hidden');
   expect(geometry.during.pill).toBeCloseTo(geometry.start.pill, 2);
   expect(geometry.during.sameNode).toBe(true);
   expect(geometry.during.markCount).toBe(geometry.start.markCount);
   expect(geometry.during.window).toBe(initialWindow);
   expect(geometry.during.stripWidth).not.toBe(geometry.start.stripWidth);
   await expect(host).not.toHaveAttribute('data-window-pinch');
   await expect(host).not.toHaveAttribute('data-main-canvas-pinch');
   await expect(page).toHaveURL(url => url.searchParams.get('win') !== initialWindow);
   await expect(host.locator('[data-main-pinch-marks]')).toBeVisible();
   await expect(host.locator('[data-window-track] .main-tick').first()).toHaveCSS('visibility', 'visible');
});

test('“+” zooms around the selected chapter: it stays selected and its year line stays on screen (final audit I-1)', async ({ page }, testInfo) => {
   const phone = isMobileProject(testInfo);
   await gotoReady(page, '/timeline');
   const header = page.locator('.main-chapter-header');
   await expect(header).toContainText('Jeremiah 25');
   const region = page.getByRole('region', { name: /scroll sideways/ });
   const line = page.locator('.tl-year-flag-hit');
   const still = () => expect.poll(async () => {
      const a = await region.evaluate(el => el.scrollLeft);
      await page.waitForTimeout(150);
      return a === await region.evaluate(el => el.scrollLeft);
   }).toBe(true);
   if (phone) await still();
   const zoomIn = page.getByRole('button', { name: 'Zoom in' }).first();
   for (let tap = 0; tap < 2; tap++) {
      const before = phone ? (await line.boundingBox())!.x : 0;
      if (phone) await zoomIn.tap();
      else await zoomIn.click();
      await expect(page).toHaveURL(url => {
         const [ lo, hi ] = (url.searchParams.get('win') ?? '').split('..').map(Number);
         return lo < -624 && hi > -624;
      });
      await expect(header).toContainText('Jeremiah 25');
      if (!phone) continue;
      await still();
      await expect(page.locator('.tl-year-flag')).toContainText('625 B.C.E.');
      // The line keeps its place on screen instead of the scroller jumping to the start of the new window.
      await expect.poll(async () => Math.abs((await line.boundingBox())!.x - before)).toBeLessThan(24);
      const box = (await region.boundingBox())!, at = (await line.boundingBox())!;
      expect(at.x).toBeGreaterThanOrEqual(box.x);
      expect(at.x + at.width).toBeLessThanOrEqual(box.x + box.width);
   }
});

test('1130px zoomed Main retains the chapter numbers from Main before the text-width change', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   await page.unroute('**/generated/timeline/**');
   await page.setViewportSize({ width: 1130, height: 800 });
   for (const [win, minimum] of [['-680..-580', 10], ['-1100..-500', 7]] as const) {
      await gotoReady(page, '/timeline?win=' + win);
      const numbers = page.locator('.main-drawing .main-number');
      await expect.poll(() => numbers.count()).toBeGreaterThanOrEqual(minimum);
   }
});

test('Main tick labels leave six visible units and agree on the era for shared years', async ({ page }, testInfo) => {
   const phone = isMobileProject(testInfo);
   await page.unroute('**/generated/timeline/**');
   await page.setViewportSize(phone ? { width: 390, height: 844 } : { width: 1130, height: 800 });
   for (const lang of ['en', 'it']) {
      await gotoReady(page, '/timeline?lang=' + lang);
      await page.evaluate(() => document.fonts.ready);
      const { gap, conflicts } = await page.locator('.main-drawing .main-tick').evaluateAll(nodes => {
         const rows = new Map<string, { left: number; right: number; text: string }[]>();
         const textByYear = new Map<string, Set<string>>();
         for (const n of nodes) {
            const row = n.getAttribute('y')!, text = n.textContent!;
            const {left, right} = n.getBoundingClientRect();
            const ticks = rows.get(row) ?? [];
            ticks.push({ left, right, text });
            rows.set(row, ticks);
            const key = n.getAttribute('x') + '/' + text.split(' ')[0];
            const labels = textByYear.get(key) ?? new Set<string>();
            labels.add(text);
            textByYear.set(key, labels);
         }
         const gaps = [...rows.values()].flatMap(row => {
            row.sort((a, b) => a.left - b.left);
            return row.slice(1).map((t, i) => t.left - row[i].right);
         });
         return { gap: Math.min(...gaps), conflicts: [...textByYear.values()].filter(s => s.size > 1).map(s => [...s]) };
      });
      expect(gap).toBeGreaterThanOrEqual(6);
      expect(conflicts).toEqual([]);
   }
});
