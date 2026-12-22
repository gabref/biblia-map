import { expect, test, type Page } from '@playwright/test';
import { core, span } from '../src/timeline/__fixtures__/all/core';
import { events } from '../src/timeline/__fixtures__/all/events';
import { people } from '../src/timeline/__fixtures__/all/people';
import { gotoReady, isMobileProject } from './support';
import { checkLivePeriodPan, checkPeriodWheel } from './timelineDrag';
import { serveTimelineFixture } from './timelineFixture';

test.beforeEach(async ({ page }) => {
   await serveTimelineFixture(page);
   await gotoReady(page, '/timeline/regions');
});

test('plain wheel over a lane scrolls the page and keeps the full window', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   const lane = page.getByRole('img', { name: /^Judah ·/ });
   await lane.hover();
   const before = await page.evaluate(() => window.scrollY);
   await page.mouse.wheel(0, 400);
   await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before);
   await expect(page.getByRole('button', { name: 'All', exact: true }).first()).toHaveAttribute('aria-pressed', 'true');
   await expect(page).toHaveURL(url => !url.searchParams.has('win'));
});

test('clicking the chart background pins and releases the year', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   const lane = page.getByRole('img', { name: /^Judah ·/ });
   await expect(lane).toBeVisible();
   const box = (await lane.boundingBox())!;
   // The sticky axis lies over the lane's top strip; once pinned, the flag's drag handle is under the pointer, and a
   // click on it still acts on the chart.
   const x = box.x + box.width * 0.53, y = box.y + 2;
   await page.mouse.click(x, y);
   await expect(page.getByText('year pinned · click to release', { exact: true })).toBeVisible();
   await expect(page.getByRole('button', { name: 'Release the year' })).toHaveAttribute('aria-pressed', 'true');
   await page.mouse.click(x, y);
   await expect(page.getByRole('button', { name: 'Pin the year' })).toHaveAttribute('aria-pressed', 'false');
   // A click on the chart background away from the flag releases a pinned year too.
   await page.mouse.click(x, y);
   await expect(page.getByRole('button', { name: 'Release the year' })).toHaveAttribute('aria-pressed', 'true');
   await page.mouse.click(x - 100, box.y + box.height - 4);
   await expect(page.getByRole('button', { name: 'Pin the year' })).toHaveAttribute('aria-pressed', 'false');
});

test('desktop: a pinned flag is dragged with the mouse through the real hit path (review M-6)', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   await gotoReady(page, '/timeline/regions?win=-700..-500&year=-640');
   await page.getByRole('button', { name: 'Pin the year' }).click();
   const hit = page.locator('.regions-axis .tl-year-flag-hit');
   const box = (await hit.boundingBox())!;
   const x = box.x + box.width / 2, y = box.y + Math.min(box.height / 2, 10);
   await page.mouse.move(x, y);
   await page.mouse.down();
   for (const dx of [ 10, 30, 60 ]) await page.mouse.move(x + dx, y);
   await page.mouse.up();
   await expect(page).toHaveURL(url => Number(url.searchParams.get('year')) > -640);
   await expect(page.getByRole('button', { name: 'Release the year' })).toHaveAttribute('aria-pressed', 'true');
});

test('a tap on the chart pins the year where it lands; "Release the year" lets it go', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   const lane = page.getByRole('img', { name: /^Judah ·/ });
   await lane.evaluate(svg => svg.scrollIntoView({ block: 'center', behavior: 'instant' }));
   const box = (await lane.boundingBox())!;
   // On touch the flag has no caption (R2-4: the wording is in "About this view"); the year is read at the left edge.
   await expect(page.getByText('tap = pin', { exact: true })).toBeHidden();
   await expect(page.locator('.regions-axis .tl-year-readout')).toBeVisible();
   // The chart opens with the year flag in the middle (design I-5): tap at points of the screen, not of the drawing.
   await page.touchscreen.tap(300, box.y + 4);
   await expect(page.getByRole('button', { name: 'Release the year' })).toHaveAttribute('aria-pressed', 'true');
   await expect(page.locator('.regions-axis .tl-year-readout')).toHaveAttribute('data-pinned', '');
   const first = new URL(page.url()).searchParams.get('year');
   await page.touchscreen.tap(200, box.y + 4);
   await expect(page).toHaveURL(url => url.searchParams.get('year') !== first);
   await expect(page.getByRole('button', { name: 'Release the year' })).toHaveAttribute('aria-pressed', 'true');
   await page.getByRole('button', { name: 'Release the year' }).click();
   await expect(page.getByRole('button', { name: 'Pin the year' })).toHaveAttribute('aria-pressed', 'false');
});

test('opens the extended window after 100 C.E.', async ({ page }) => {
   const after = page.getByRole('button', { name: 'After 100 C.E. →' });
   await after.click();
   await expect(page).toHaveURL(url => url.searchParams.get('win') === '80..2050' && Number(url.searchParams.get('year')) >= 325);
   await expect(after).toHaveAttribute('aria-pressed', 'true');
});

test('the period strip sits immediately above the first lane and starts at its left edge', async ({ page }, testInfo) => {
   const strip = page.getByRole('group', { name: /Period shown/ });
   const lane = page.getByRole('img', { name: /^Judah ·/ });
   // Coarse pointers scroll the strip under the finger: no arrow buttons there.
   if (isMobileProject(testInfo)) await expect(strip.getByRole('button', { name: 'Earlier periods' })).toHaveCount(0);
   else await expect(strip.getByRole('button', { name: 'Earlier periods' })).toBeDisabled();
   await expect(lane).toBeVisible();
   const stripBox = (await strip.boundingBox())!;
   const laneBox = (await lane.boundingBox())!;
   const gap = laneBox.y - (stripBox.y + stripBox.height);
   expect(gap).toBeGreaterThanOrEqual(-1);
   expect(gap).toBeLessThan(16);
});

test('the chart scrolls sideways at its natural width without scrolling the page', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   const scroller = page.getByRole('region', { name: /^Regions and people: scroll sideways/ });
   await expect(scroller).toBeVisible();
   expect(await page.evaluate(() => document.documentElement.scrollWidth === document.documentElement.clientWidth)).toBe(true);
   const widths = await scroller.evaluate(el => [ el.clientWidth, el.scrollWidth ]);
   expect(widths[1]).toBe(1110);
   expect(widths[0]).toBeLessThan(widths[1]);
});

test('390px phone: lane toggles fill up to 44px without reaching another row', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   test.setTimeout(60_000); // It scrolls to every lane.
   await page.unroute('**/generated/timeline/**'); // The small fixture has no child region lanes.
   await page.setViewportSize({ width: 390, height: 844 });
   await gotoReady(page, '/timeline/regions');
   const showAll = page.getByRole('button', { name: 'Show all regions' });
   if (await showAll.isVisible()) await showAll.click();
   // Mount each family and compare real button boxes against the corresponding SVG row boundaries.
   let short = 0;
   for (const lane of await page.locator('.regions-lane').all()) {
      await lane.scrollIntoViewIfNeeded();
      const toggles = lane.locator('.regions-lane-label button');
      await expect(toggles.first()).toBeVisible();
      const boxes = await toggles.evaluateAll(nodes => nodes.map(node => {
         const { top, bottom, height } = node.getBoundingClientRect();
         const svg = node.closest('.tl-lane-labels')!.previousElementSibling as SVGSVGElement;
         const drawing = svg.getBoundingClientRect();
         const cap = parseFloat((node.parentElement!.style.getPropertyValue('--lane-hit-h').match(/([\d.]+)px/) ?? [])[1]);
         return { top, bottom, height, cap, end: drawing.bottom };
      }).sort((a, b) => a.top - b.top));
      for (const [i, box] of boxes.entries()) {
         if (box.cap < 44) short++;
         expect(box.height).toBeCloseTo(Math.min(44, box.cap), 1);
         expect(box.bottom).toBeLessThanOrEqual((boxes[i + 1]?.top ?? box.end) + 0.05);
      }
   }
   expect(short).toBeGreaterThan(0);

   const judah = page.locator('.regions-lane-child').getByRole('button', { name: /^Collapse Judah/ });
   await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
   await expect(judah).toHaveAttribute('aria-expanded', 'true');
   await judah.focus();
   await page.keyboard.press('Tab');
   await page.keyboard.press('Shift+Tab');
   await expect(judah).toBeFocused();
   const ring = await judah.evaluate(button => {
      const label = button.querySelector('.regions-lane-toggle-label')!;
      return [getComputedStyle(button).outlineStyle, getComputedStyle(label).outlineStyle, label.getBoundingClientRect().height];
   });
   expect(ring).toEqual(['none', 'solid', 20]);
   // The visible glyph and name occupy the first 20px. A real tap well below them must still collapse the lane.
   await judah.evaluate(button => button.scrollIntoView({ block: 'center', behavior: 'instant' }));
   await judah.tap({ position: { x: 9, y: 35 } });
   const collapsed = page.locator('.regions-lane-child').getByRole('button', { name: /^Expand Judah/ });
   await expect(collapsed).toHaveAttribute('aria-expanded', 'false');
   await collapsed.evaluate(button => button.scrollIntoView({ block: 'center', behavior: 'instant' }));
   await collapsed.tap({ position: { x: 9, y: 35 } });
   await expect(judah).toHaveAttribute('aria-expanded', 'true');
});

test('phone: controls below the chart stay put when the lane drawings mount', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   await page.addInitScript(() => {
      const NativeObserver = window.IntersectionObserver;
      window.IntersectionObserver = class extends NativeObserver {
         observe(target: Element): void {
            if (target.classList.contains('regions-lane')) {
               document.addEventListener('show-region-lanes', () => super.observe(target), { once: true });
            } else {
               super.observe(target);
            }
         }
      };
   });
   await gotoReady(page, '/timeline/regions');
   await page.evaluate(async () => { await document.fonts.ready; });
   const lane = page.getByRole('img', { name: /^Judah ·/ });
   const controls = page.locator('.regions-under');
   await expect(lane).toHaveCount(0);
   const before = (await controls.boundingBox())!.y;

   await page.evaluate(() => document.dispatchEvent(new Event('show-region-lanes')));
   await expect(lane).toBeVisible();
   const after = (await controls.boundingBox())!.y;
   expect(Math.abs(after - before)).toBeLessThan(1);
});

test('on a phone a lane with people but no event or chapter in the window starts collapsed', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   await gotoReady(page, '/timeline/regions?win=-625..-610');
   const toggle = page.getByRole('button', { name: 'Expand Babylonia' });
   await expect(toggle).toHaveAttribute('aria-expanded', 'false');
   expect(await toggle.evaluate(el => getComputedStyle(el).height)).toBe('44px');
   await expect(page.getByRole('button', { name: 'Collapse Judah' })).toHaveAttribute('aria-expanded', 'true');
   await page.getByRole('button', { name: 'Show all regions' }).click();
   await expect(page.getByRole('button', { name: 'Collapse Babylonia' })).toHaveAttribute('aria-expanded', 'true');
   await expect(page.getByRole('button', { name: 'Show all regions' })).toHaveCount(0);
});

test('on a phone the busiest lane opens first and lanes past the 1,200px budget start collapsed', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   // Seventy overlapping world powers make Judah, the lane with the most events and chapters, taller than the budget alone.
   const judah = core.groups.find(group => group.id === 'kingdom-of-judah')!;
   const groups = [ ...core.groups, ...Array.from({ length: 70 }, (_, i) => ({ ...judah, id: `judah-power-${i}` })) ];
   await page.route(url => url.pathname.endsWith('/all/core.json'), route => route.fulfill({ json: { ...core, groups } }));
   await gotoReady(page, '/timeline/regions?win=-700..-500');
   await expect(page.getByRole('button', { name: 'Collapse Judah' })).toHaveAttribute('aria-expanded', 'true');
   // Lanes far from the screen are not mounted: Babylonia is the last lane, just above the zoom bar.
   await page.getByRole('button', { name: 'Zoom in' }).scrollIntoViewIfNeeded();
   await expect(page.getByRole('button', { name: 'Expand Babylonia' })).toHaveAttribute('aria-expanded', 'false');
   await page.getByRole('button', { name: 'Show all regions' }).click();
   await expect(page.getByRole('button', { name: 'Collapse Babylonia' })).toHaveAttribute('aria-expanded', 'true');
});

test('tapping two same-date diamonds lists both, and each opens its own details', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   const first = events.events.find(event => event.id === 'fall-of-jerusalem')!;
   const second = { ...first, id: 'second-event', title: { en: 'Second event', it: 'Secondo evento' } };
   await page.route(url => url.pathname.endsWith('/all/events.json'), route => route.fulfill({ json: { events: [first, second] } }));
   await gotoReady(page, '/timeline/regions?win=-700..-500');

   const lane = page.getByRole('img', { name: /^Judah ·/ });
   // Every event target is at least 44px wide and high in the touch band (1.2), labelled or not.
   for (const hit of await page.locator('.regions-event-hit').all()) {
      const box = (await hit.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
   }
   const diamond = lane.getByText(first.title.en, { exact: true }).locator('..').locator('path');
   await diamond.evaluate(path => path.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }));
   const center = await diamond.evaluate(path => {
      const box = path.getBoundingClientRect();
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
   });
   await page.touchscreen.tap(center.x, center.y);
   const sheet = page.getByRole('dialog', { name: '2 entries here' });
   await expect(sheet).toBeVisible();
   await expect(page.locator('.tl-pop')).toHaveCount(0);
   for (const name of [first.title.en, second.title.en]) {
      await sheet.getByRole('button', { name: new RegExp('^' + name) }).click();
      await expect(page.getByRole('dialog').getByRole('heading', { name })).toBeVisible();
      await page.getByRole('button', { name: 'Back to the list' }).click();
   }
   await page.keyboard.press('Escape');
   await expect(page.getByRole('dialog')).toHaveCount(0);
   await page.getByRole('button', { name: first.title.en, exact: true }).focus();
   await page.keyboard.press('Tab');
   await expect(page.getByRole('button', { name: second.title.en, exact: true })).toBeFocused();
});

test('a full event title does not get a card for its review mark', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   const event = events.events.find(event => event.id === 'fall-of-jerusalem')!;
   await gotoReady(page, '/timeline/regions?win=-700..-500');
   const mark = page.getByRole('button', { name: event.title.en, exact: true });
   await mark.hover();
   await mark.focus();
   await expect(page.locator('.tl-pop')).toHaveCount(0);
   await mark.press('Enter');
   await expect(page.locator('.tl-pop')).toHaveCount(0);
   await expect(page).toHaveURL(url => url.searchParams.get('sel') === event.id);
   await expect(page.locator('#regions-selection-details h2')).toHaveText(event.title.en);
});

function crowdedReigns() {
   const king = people.people.find(person => person.id === 'nebuchadnezzar')!;
   return Array.from({ length: 6 }, (_, i) => ({
      ...king, id: `king-${i}`, scope: 'bible', short: null, name: { en: `King number ${i} whose reign is too short to fit a very long descriptive name` },
      periods: [{ ...king.periods[0], regions: ['judah'], of: 'kingdom-of-judah', when: span(-700 + 4 * i, -697 + 4 * i) }],
   }));
}

test('an unlabelled reign card shows its name and X keeps the person selected', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   const kings = crowdedReigns();
   await page.route(/\/all\/people\.json(?:\?|$)/, route => route.fulfill({ json: { people: kings } }));
   await gotoReady(page, '/timeline/regions?win=-740..-660');
   const unnamed = page.locator('.regions-king[data-person]:not(:has(> text))').first();
   await expect(unnamed).toBeVisible();
   const id = (await unnamed.getAttribute('data-person'))!;
   const selected = kings.find(king => king.id === id)!;
   const name = selected.name.en;
   // By id: once selected, the reign has its name.
   const bar = page.locator(`.regions-king[data-person="${id}"] .regions-bar`);
   await bar.evaluate(el => el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }));
   await bar.hover();
   await expect(page.locator('.tl-pop')).toHaveCount(0);
   await bar.click();
   const card = page.getByRole('dialog', { name });
   await expect(card).toContainText('reigned');
   // The click also writes the name by the bar: the card lies on neither.
   const c = (await card.boundingBox())!;
   for (const part of [ bar, page.locator(`.regions-king[data-person="${id}"] > text`) ]) {
      const b = (await part.boundingBox())!;
      expect(c.x + c.width <= b.x || c.x >= b.x + b.width || c.y + c.height <= b.y || c.y >= b.y + b.height).toBe(true);
   }
   await card.getByRole('button', { name: 'Close' }).click();
   await expect(card).toHaveCount(0);
   await expect(page).toHaveURL(url => url.searchParams.get('sel') === selected.id);
   await bar.click();
   await expect(card).toHaveCount(0);
   await gotoReady(page, '/timeline/regions?win=-740..-660');
   await bar.click();
   await expect(card).toBeVisible();
   await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
   await expect(card).toHaveCount(0);
});

test('one Details below click reaches the default Regions panel even if the lanes grow', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   const kings = crowdedReigns();
   await page.route(/\/all\/people\.json(?:\?|$)/, route => route.fulfill({ json: { people: kings } }));
   await gotoReady(page, '/timeline/regions');
   const mark = page.locator('.regions-king[data-person]:not(:has(> text))').first();
   await expect(mark).toBeVisible();
   const id = await mark.getAttribute('data-person');
   const name = kings.find(king => king.id === id)!.name.en;
   await mark.locator('.regions-bar').click();
   const link = page.getByRole('dialog', { name }).getByRole('link', { name: 'Details below ↓' });
   const panel = page.locator('#regions-selection-details');
   await expect(link).toBeVisible();
   // Simulate mounting lower virtual lanes after scrollIntoView has picked its initial destination.
   await panel.evaluate(el => {
      document.addEventListener('scroll', () => {
         const spacer = document.createElement('div');
         spacer.style.height = '850px';
         spacer.dataset.testLanesGrew = '';
         el.parentElement!.before(spacer);
      }, { once: true });
   });
   await link.click();
   await expect(page.locator('[data-test-lanes-grew]')).toBeAttached();
   const heading = panel.getByRole('heading', { name });
   await expect(heading).toBeFocused();
   await expect(heading).toBeInViewport({ ratio: 1 });
});

test('chapter dots and compressed strips do not open cards', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   await gotoReady(page, '/timeline/regions?win=-642..-606');
   const lane = page.getByRole('img', { name: /^Judah ·/ });
   const dot = lane.locator('.regions-chapter[data-chapter="jeremiah-25"]');
   await dot.hover();
   await expect(page.locator('.tl-pop')).toHaveCount(0);
   await dot.click();
   await expect(page.locator('.tl-pop')).toHaveCount(0);
   await expect(page).toHaveURL(url => url.searchParams.get('sel') === 'jeremiah');
   await page.getByRole('button', { name: 'Collapse Judah' }).click();
   const strip = lane.locator('g[data-strip="judah"] > rect').first();
   await strip.hover();
   await expect(page.locator('.tl-pop')).toHaveCount(0);
   await strip.click();
   await expect(page.getByRole('button', { name: 'Collapse Judah' })).toBeVisible();
   await expect(page.locator('.tl-pop')).toHaveCount(0);
});

test('panning a lane keeps its gutter label and year flag out of the moving drawing', async ({ page }) => {
   await gotoReady(page, '/timeline/regions?win=-900..-500&year=-600');
   const host = page.locator('.regions-chart');
   // The year axis sits outside the drawing (sticky, R2-3) and mirrors the pan of the drawing.
   const flag = page.locator('.regions-axis .tl-year-flag');
   await expect(flag.locator('xpath=ancestor::*[@data-window-track]')).toHaveCount(0);
   await checkLivePeriodPan(page, host, host.locator('.regions-lane-name').first(), 160, 75, async transform => {
      const ticks = page.locator('.regions-axis [data-window-track]');
      await expect(ticks.locator('text').first()).toHaveCount(1);
      await expect(ticks).toHaveCSS('transform', transform);
   });
   await expect(page).toHaveURL(url => url.searchParams.get('win') !== '-900..-500');
});

test('horizontal wheel scrolling updates the period strip’s visible band', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   await gotoReady(page, '/timeline/regions?win=-900..-500');
   await checkPeriodWheel(page, page.locator('.regions-chart'));
});

test('a 100-year window has several round year labels (R-1)', async ({ page }) => {
   await gotoReady(page, '/timeline/regions?win=-660..-560');
   const labels = page.locator('.regions-axis text');
   await expect.poll(() => labels.count()).toBeGreaterThanOrEqual(4);
   expect((await labels.allTextContents()).filter(label => /^\d+( B\.C\.E\.)?$/.test(label)).length).toBeGreaterThanOrEqual(3);
});

test('a bar that runs past the window keeps its name (R-2)', async ({ page }) => {
   await gotoReady(page, '/timeline/regions?win=-625..-610');
   const lane = page.getByRole('img', { name: /^Judah ·/ });
   await expect(lane.locator('.regions-hit text').first()).toBeVisible();
});

test('on a phone a tap on a chapter dot names the chapter in the sheet, with a writer row (R-3)', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   await gotoReady(page, '/timeline/regions?win=-642..-606');
   const lane = page.getByRole('img', { name: /^Judah ·/ });
   const dot = lane.locator('.regions-chapter[data-chapter="jeremiah-25"]');
   await dot.evaluate(el => el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }));
   await dot.tap();
   const sheet = page.getByRole('dialog', { name: 'Chapter' });
   await expect(sheet.getByRole('heading', { name: 'Jeremiah 25' })).toBeVisible();
   await sheet.getByRole('button', { name: 'Writer: Jeremiah' }).click();
   await expect(page.getByRole('dialog', { name: 'Person' })).toBeVisible();
});

test('selecting a person puts their exact years on the axis (round 2)', async ({ page }) => {
   await gotoReady(page, '/timeline/regions?win=-660..-560&sel=jeremiah');
   const exact = page.locator('.regions-axis text', { hasText: /^581/ });
   await expect(exact).toBeVisible();
   await expect(exact).toHaveClass(/regions-axis-selected/);
});

test('the year axis stays in view when the page scrolls past the first lanes (R2-3)', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   await page.setViewportSize({ width: 1440, height: 500 });
   await gotoReady(page, '/timeline/regions?win=-700..-500&year=-600');
   await expect(page.locator('.regions-axis')).not.toHaveAttribute('data-stuck');
   // The fixture has two lanes: room under the chart lets the page scroll the first lane out of view.
   await page.evaluate(() => { document.body.style.paddingBottom = '1500px'; });
   const last = page.getByRole('img', { name: /^Babylonia ·/ });
   await last.evaluate(svg => svg.scrollIntoView({ block: 'start', behavior: 'instant' }));
   const axis = page.locator('.regions-axis');
   await expect.poll(async () => (await axis.boundingBox())!.y).toBeLessThan(80);
   // Stuck over the lanes, it takes the hits itself (review M-5).
   await expect(axis).toHaveAttribute('data-stuck');
   const firstLane = (await page.getByRole('img', { name: /^Judah ·/ }).boundingBox())!;
   expect(firstLane.y).toBeLessThan(0);
   const inView = await axis.locator('text.regions-tick').evaluateAll(nodes => nodes.filter(node => {
      const r = node.getBoundingClientRect();
      return r.top >= 0 && r.bottom <= window.innerHeight && r.width > 0;
   }).length);
   expect(inView).toBeGreaterThanOrEqual(3);
   await expect(axis.locator('.tl-year-flag')).toBeInViewport();
   // Crossing from the stuck axis into the lanes does not write the year to the URL; leaving the chart does (code N-1).
   const a = (await axis.boundingBox())!;
   await page.mouse.move(600, a.y + a.height / 2);
   await page.mouse.move(610, a.y + a.height + 30, { steps: 4 });
   await page.mouse.move(620, a.y + a.height / 2, { steps: 4 });
   await expect(page).toHaveURL(url => url.searchParams.get('year') === '-600');
   await page.mouse.move(100, a.y + a.height / 2, { steps: 4 });
   await expect(page).toHaveURL(url => url.searchParams.get('year') !== '-600');
   // A drag that starts on the stuck axis pans the window, as on the lanes (design N-4).
   const before = new URL(page.url()).searchParams.get('win');
   await page.mouse.move(900, a.y + a.height / 2);
   await page.mouse.down();
   await page.mouse.move(1100, a.y + a.height / 2, { steps: 8 });
   await page.mouse.up();
   await expect(page).toHaveURL(url => url.searchParams.get('win') !== before);
   expect(Number(new URL(page.url()).searchParams.get('win')!.split('..')[0])).toBeLessThan(-700);
});

test('on a phone a sideways swipe on the stuck axis scrolls the chart; a tap still sets the year (design N-4)', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   await gotoReady(page, '/timeline/regions?win=-700..-500&year=-640');
   await page.evaluate(() => { document.body.style.paddingBottom = '1500px'; });
   await page.getByRole('img', { name: /^Babylonia ·/ }).evaluate(svg => svg.scrollIntoView({ block: 'start', behavior: 'instant' }));
   const axis = page.locator('.regions-axis');
   await expect(axis).toHaveAttribute('data-stuck');
   const scroller = page.locator('.tl-chart-scroll');
   const left = await scroller.evaluate(el => el.scrollLeft);
   const a = (await axis.boundingBox())!;
   const flag = (await axis.locator('.tl-year-flag-hit').boundingBox())!;
   // Away from the flag's handle.
   const x = flag.x > 200 ? 60 : 300, y = a.y + a.height / 2;
   const pointer = { pointerId: 9, pointerType: 'touch', isPrimary: true };
   await axis.dispatchEvent('pointerdown', { ...pointer, button: 0, clientX: x, clientY: y });
   for (const dx of [ 10, 30, 60 ]) await page.evaluate(([ cx, cy ]) => window.dispatchEvent(new PointerEvent('pointermove',
      { pointerId: 9, pointerType: 'touch', isPrimary: true, clientX: cx, clientY: cy, bubbles: true })), [ x + (x > 200 ? -dx : dx), y ]);
   await page.evaluate(([ cx, cy ]) => window.dispatchEvent(new PointerEvent('pointerup',
      { pointerId: 9, pointerType: 'touch', isPrimary: true, clientX: cx, clientY: cy, bubbles: true })), [ x, y ]);
   await expect.poll(() => scroller.evaluate(el => el.scrollLeft)).not.toBe(left);
   await expect(page).toHaveURL(url => url.searchParams.get('year') === '-640');
   await page.touchscreen.tap(x, y);
   await expect(page).toHaveURL(url => url.searchParams.get('year') !== '-640');
});

test('on a phone the flag has no caption, tick labels stay readable and dragging the flag moves the year (R2-4)', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   await gotoReady(page, '/timeline/regions?win=-700..-500&year=-640');
   const axis = page.locator('.regions-axis');
   await expect(axis).toHaveAttribute('data-bare');
   await expect(axis.locator('.tl-year-flag .tl-chart-label')).toBeHidden();
   await expect(axis.locator('.tl-year-readout')).toHaveText(/Year · 641 B\.C\.E\./);
   await expect.poll(() => axis.locator('text.regions-tick').evaluateAll(nodes => nodes.filter(node => {
      const r = node.getBoundingClientRect();
      return r.width > 0 && r.left >= 0 && r.right <= window.innerWidth;
   }).length)).toBeGreaterThanOrEqual(2);
   const hit = axis.locator('.tl-year-flag-hit');
   const box = (await hit.boundingBox())!;
   // The 44 px handle ends on the axis's edge, not over the lane under it (code review N-3).
   const axisBox = (await axis.boundingBox())!;
   expect(box.height).toBeGreaterThanOrEqual(43);
   expect(box.y + box.height).toBeLessThanOrEqual(axisBox.y + axisBox.height + 1);
   const x = box.x + box.width / 2, y = box.y + box.height / 2;
   await hit.dispatchEvent('pointerdown', { pointerId: 7, pointerType: 'touch', button: 0, clientX: x, clientY: y, isPrimary: true });
   for (const dx of [ 20, 40, 60 ]) {
      await hit.dispatchEvent('pointermove', { pointerId: 7, pointerType: 'touch', clientX: x + dx, clientY: y, isPrimary: true });
   }
   await hit.dispatchEvent('pointerup', { pointerId: 7, pointerType: 'touch', clientX: x + 60, clientY: y, isPrimary: true });
   await expect(page).toHaveURL(url => Number(url.searchParams.get('year')) > -640);
   await expect(page.getByRole('button', { name: 'Release the year' })).toBeVisible();
});

test('on a phone the selection in the URL, else the year flag, is scrolled into view (design I-5)', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   await gotoReady(page, '/timeline/regions?win=-1011..-426&sel=jeremiah&year=-601');
   const bar = page.getByRole('img', { name: /^Judah ·/ }).locator('g.regions-period[data-selected]').first();
   await expect(bar).toBeInViewport({ ratio: 0.3 });
   await gotoReady(page, '/timeline/regions?win=-1011..-426&year=-601');
   await expect(page.locator('.regions-axis .tl-year-flag rect').first()).toBeInViewport();
});

test('the period strip keeps a short window after 100 C.E. whole in view (design M-9)', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   await gotoReady(page, '/timeline/regions?win=300..400');
   const [ box, win ] = await page.evaluate(() => [ '.tl-period-box', '.tl-period-window' ].map(selector => {
      const r = document.querySelector(selector)!.getBoundingClientRect();
      return [ r.left, r.right ];
   }));
   expect(win[0]).toBeGreaterThanOrEqual(box[0]);
   expect(win[1]).toBeLessThanOrEqual(box[1] + 0.5);
});

test('phone: near the end of the chart the period strip passes under the top bar, not over it (final audit I-2)', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   // Scroll so the end of the strip's sticky container pushes the strip up through the bar, a step at a time.
   const covered = await page.evaluate(async () => {
      const strip = document.querySelector('.tl-period')!, box = strip.parentElement!;
      const bar = document.querySelector('.sidebar')!.getBoundingClientRect();
      const frame = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const steps: number[] = [];
      for (let push = 0; push <= strip.getBoundingClientRect().height + bar.height; push += 8) {
         const end = box.getBoundingClientRect().bottom + window.scrollY;
         window.scrollTo({ top: end - bar.bottom - strip.getBoundingClientRect().height + push, behavior: 'instant' });
         await frame();
         if (document.elementFromPoint(bar.width / 2, bar.bottom - 8)?.closest('.tl-period')) steps.push(push);
      }
      return steps;
   });
   expect(covered).toEqual([]);
});

test('phone: the year readout and the flag sit above the tick labels, which all stay readable (final audit I-7)', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   for (const query of [ '', '?win=-1100..-900&year=-1000' ]) {
      if (query) await gotoReady(page, '/timeline/regions' + query);
      const axis = page.locator('.regions-axis');
      await expect(axis.locator('.tl-year-readout')).toBeVisible();
      const geometry = await axis.evaluate(el => {
         const box = (node: Element | null) => node?.getBoundingClientRect() ?? null;
         const readout = box(el.querySelector('.tl-year-readout'))!, head = box(el.querySelector('.tl-year-flag rect'));
         const width = document.documentElement.clientWidth;
         const shown = [ ...el.querySelectorAll('text.regions-tick') ].filter(text => getComputedStyle(text).visibility !== 'hidden')
            .map(text => text.getBoundingClientRect()).filter(r => r.right > 0 && r.left < width);
         return { readout: [ readout.top, readout.bottom ], head: head && [ head.left, head.top, head.bottom ],
            labels: shown.map(r => [ r.left, r.top, r.bottom ]) };
      });
      // Every shown label lies below the readout's and the flag head's row.
      for (const [ , top ] of geometry.labels) {
         expect(top).toBeGreaterThanOrEqual(geometry.readout[1] - 1);
         if (geometry.head) expect(top).toBeGreaterThanOrEqual(geometry.head[2] - 1);
      }
      // Years on the left half of the screen too, not only right of the flag.
      expect(geometry.labels.filter(([ left ]) => left < 195).length, query || 'full view').toBeGreaterThanOrEqual(2);
   }
});

test('“+” zooms around the year flag, which stays on screen at its year (final audit I-1)', async ({ page }, testInfo) => {
   const phone = isMobileProject(testInfo);
   const region = page.getByRole('region', { name: /scroll sideways/ });
   const flag = page.locator('.regions-axis .tl-year-flag rect').first();
   const still = () => expect.poll(async () => {
      const a = await region.evaluate(el => el.scrollLeft);
      await page.waitForTimeout(150);
      return a === await region.evaluate(el => el.scrollLeft);
   }).toBe(true);
   if (phone) await still();
   const zoomIn = page.getByRole('button', { name: 'Zoom in' }).first();
   for (let tap = 0; tap < 2; tap++) {
      const before = phone ? (await flag.boundingBox())!.x : 0;
      if (phone) await zoomIn.tap();
      else await zoomIn.click();
      await expect(page).toHaveURL(url => {
         const [ lo, hi ] = (url.searchParams.get('win') ?? '').split('..').map(Number);
         return lo < -1000 && hi > -1000 && (url.searchParams.get('year') ?? '-1000') === '-1000';
      });
      if (!phone) continue;
      await still();
      // Where it was on screen, not scrolled off with the start of the new window.
      await expect.poll(async () => Math.abs((await flag.boundingBox())!.x - before)).toBeLessThan(24);
      const box = (await region.boundingBox())!, at = (await flag.boundingBox())!;
      expect(at.x).toBeGreaterThanOrEqual(box.x);
      expect(at.x + at.width).toBeLessThanOrEqual(box.x + box.width);
   }
});

type Held = Array<{ node: Element; left: number; middle: number; box: DOMRect; text: string }>;
/** Remember every mark of the year axis and the lanes, by node, with its place on the page, and the chart's own. */
const holdMarks = (page: Page) => page.evaluate(() => {
   const place = (node: Element) => {
      const box = node.getBoundingClientRect();
      // A centred name keeps its centre when it gets bolder, any other mark its left end.
      const left = getComputedStyle(node).textAnchor === 'middle' && node.tagName === 'text' ? box.left + box.width / 2 : box.left;
      return { node, left: left + scrollX, middle: box.top + box.height / 2 + scrollY, box, text: node.tagName + ' ' + node.textContent };
   };
   const size = () => [ '.regions-axis', '.regions-chart' ].flatMap(selector => {
      const box = document.querySelector(selector)!.getBoundingClientRect();
      return [ box.top + scrollY, box.height ];
   });
   // Not the hit box around a bar and its name, which nobody sees and which grows with the name.
   const all = () => [ ...document.querySelectorAll(':is(.regions-axis, .regions-chart) svg :is(text, rect, circle, path)') ]
      .filter(node => !node.closest('.tl-year-flag, .regions-row-hit') && node.getBoundingClientRect().width > 0).map(place);
   Object.assign(window, { place, size, all, held: all(), chart: size() });
});
/** What is not where `holdMarks` saw it. A name or a year may only give way to one the selection adds on it. */
const strayMarks = (page: Page) => page.evaluate(() => {
   const { place, size, all, held, chart } = window as unknown as { place(node: Element): Held[number]; size(): number[]; all(): Held; held: Held; chart: number[] };
   const now = all(), known = new Set(held.map(mark => mark.node));
   const added = now.filter(({ node }) => !known.has(node) && (node.tagName === 'text' || node.closest('.regions-bar')));
   const covers = ({ box: a }: Held[number]) => ({ box: b }: Held[number]) => a.left < b.right + 9 && b.left < a.right + 9 && a.top < b.bottom && b.top < a.bottom;
   const stray = held.flatMap(mark => {
      // The same mark: its node, or a new one with its text (a name that came back after a selection had hidden it).
      const next = mark.node.isConnected ? place(mark.node) : added.find(({ text }) => mark.node.tagName === 'text' && text === mark.text);
      if (!next) return mark.node.tagName === 'text' && added.some(covers(mark)) ? [] : [ `gone: ${mark.text}` ];
      return Math.abs(next.left - mark.left) > 1.5 || Math.abs(next.middle - mark.middle) > 0.75
         ? [ `moved ${(next.left - mark.left).toFixed(1)}, ${(next.middle - mark.middle).toFixed(1)}: ${mark.text}` ] : [];
   });
   return { stray: stray.slice(0, 8), chart: size().map((n, i) => Math.round(n - chart[i])) };
});

for (const query of [ '', '?win=-1100..-900', '?win=-700..-500&year=-600' ]) {
   test(`clicking people on the real lanes moves no mark, no lane and not the chart (${query || 'full view'})`, async ({ page }, testInfo) => {
      // Four people on the full data: 13 to 18 s on a phone with nothing else running.
      test.setTimeout(60_000);
      const phone = isMobileProject(testInfo);
      await page.unroute('**/generated/timeline/**');
      await gotoReady(page, '/timeline/regions' + query);
      await page.evaluate(() => document.fonts.ready);
      await page.getByRole('button', { name: 'Collapse Judah' }).evaluate(button => button.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await expect(page.getByRole('img', { name: /^Canaan/ }).locator('.regions-period').first()).toBeAttached();
      await page.waitForTimeout(400);
      // Every selection is compared with the chart at rest, so going from one person to the next moves nothing either.
      await holdMarks(page);
      /** Names a real click reaches, top to bottom. */
      const names = () => page.evaluate(() => [ ...document.querySelectorAll('.regions-chart :is(.regions-period, .regions-king) > text') ].flatMap(text => {
         const box = text.getBoundingClientRect(), x = box.left + box.width / 2, y = box.top + box.height / 2;
         return x > 0 && x < innerWidth && y > 0 && y < innerHeight && document.elementFromPoint(x, y)?.closest('g[data-lo]') === text.parentElement
            ? [ { x, y, name: text.textContent } ] : [];
      }));
      const seen = new Set<string | null>();
      for (const at of [ 0.1, 0.4, 0.65, 0.9 ]) {
         const list = await names();
         expect(list.length).toBeGreaterThan(phone ? 3 : 20);
         const { x, y, name } = list[Math.floor(list.length * at)];
         if (phone) await page.touchscreen.tap(x, y);
         else await page.mouse.click(x, y);
         await expect.poll(() => new URL(page.url()).searchParams.get('sel')).not.toBe([ ...seen ].at(-1) ?? null);
         seen.add(new URL(page.url()).searchParams.get('sel'));
         await page.waitForTimeout(500);
         expect({ name, ...await strayMarks(page) }).toEqual({ name, stray: [], chart: [ 0, 0, 0, 0 ] });
         if (phone) {
            await page.keyboard.press('Escape');
            await expect(page.getByRole('dialog')).toHaveCount(0);
         }
      }
      expect(seen.size).toBeGreaterThan(2);
   });
}

test('a link to a person whom the wide view leaves out draws them in their lane, with the name', async ({ page }) => {
   test.setTimeout(60_000); // It loads the full data twice.
   await page.unroute('**/generated/timeline/**');
   const lane = page.getByRole('img', { name: /^Canaan/ });
   const size = () => lane.evaluate(svg => { const box = svg.getBoundingClientRect(); return [ Math.round(box.top + scrollY), Math.round(box.height) ]; });
   await gotoReady(page, '/timeline/regions');
   await lane.scrollIntoViewIfNeeded();
   // In today's data. If he ever finds room here, take another person whom the wide view leaves out.
   await expect(lane.getByText(/^Horam/)).toHaveCount(0);
   const rest = await size();
   await gotoReady(page, '/timeline/regions?sel=horam');
   await lane.scrollIntoViewIfNeeded();
   const name = lane.locator('g[data-selected] > .regions-name');
   await expect(name).toHaveText(/^Horam/);
   expect(await size()).toEqual(rest);
   // On a phone the chart scrolls there sideways once the person's file has come.
   await expect.poll(() => name.evaluate(text => { const box = text.getBoundingClientRect(); return box.left >= 0 && box.right <= innerWidth; })).toBe(true);
});

test('phone: a tap on the highlighted name opens that person, although an event beside it has the larger target', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   test.setTimeout(60_000); // It loads the full data.
   await page.unroute('**/generated/timeline/**');
   await gotoReady(page, '/timeline/regions?sel=leah');
   const name = page.locator('.regions-chart g[data-selected] > .regions-name').first();
   await expect(name).toHaveText(/^Leah/);
   await name.evaluate(el => el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }));
   const [ x, y ] = await name.evaluate(el => { const box = el.getBoundingClientRect(); return [ (box.left + box.right) / 2, (box.top + box.bottom) / 2 ]; });
   // In today's data. If that event ever moves away, take another person with an event over the name.
   expect(await page.evaluate(([ x, y ]) => document.elementFromPoint(x, y)!.matches('.regions-event-hit'), [ x, y ])).toBe(true);
   await page.touchscreen.tap(x, y);
   await expect(page.getByRole('dialog').getByRole('heading', { name: /^Leah/ })).toBeVisible();
   await expect(page).toHaveURL(url => url.searchParams.get('sel') === 'leah');
});

test('phone: a person picked from the list is scrolled into view only from off screen; closing the card scrolls nothing (design I-5)', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   test.setTimeout(60_000);
   await gotoReady(page, '/timeline/regions?win=-1011..-426&year=-1000');
   const left = () => page.locator('.tl-chart-scroll').evaluate(el => el.scrollLeft);
   const middle = () => page.locator('.regions-chart g[data-selected] .regions-bar').first().evaluate(bar => { const box = bar.getBoundingClientRect(); return (box.left + box.right) / 2; });
   const pick = page.getByRole('list', { name: /^All people/ }).getByRole('button', { name: /^Jeremiah/ });
   const start = await left();
   // The sheet opens over the page, as for a mark in the chart; the page behind it takes no click.
   const pickAndClose = async () => {
      await pick.click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' })); // A lane is drawn only near the screen.
   };
   await pickAndClose();
   await expect.poll(middle).toBeLessThan(300);
   expect(await middle()).toBeGreaterThan(90);
   await page.waitForTimeout(500);
   const there = await left();
   expect(there).toBeGreaterThan(start + 100);
   await page.locator('#regions-selection-details').getByRole('button', { name: 'Close' }).click();
   await expect(page).toHaveURL(url => !url.searchParams.has('sel'));
   await page.waitForTimeout(500);
   expect(await left()).toBe(there);
   // Still on screen: picking the same person again leaves the chart where it is, even with their bar off the middle.
   await page.locator('.tl-chart-scroll').evaluate(el => { el.scrollLeft += 60; });
   await pickAndClose();
   await expect(page).toHaveURL(url => url.searchParams.get('sel') === 'jeremiah');
   await page.waitForTimeout(500);
   expect(await left()).toBe(there + 60);
});

test('a name picked in the lists below the chart stays where it was tapped, although its details open above', async ({ page }, testInfo) => {
   test.setTimeout(60_000); // It loads the full data.
   const phone = isMobileProject(testInfo);
   // On a phone both lists are under the details; at 1280 px only the list of everyone is.
   await page.setViewportSize(phone ? { width: 390, height: 844 } : { width: 1280, height: 800 });
   await page.unroute('**/generated/timeline/**');
   await gotoReady(page, '/timeline/regions?year=-1000');
   const details = page.locator('#regions-selection-details'), sheet = page.getByRole('dialog');
   for (const [ list, name ] of [ [ '.regions-contemporaries', 'Zadok' ], [ '.regions-all', 'Adam' ] ]) {
      const row = page.locator(list).getByRole('button', { name: new RegExp('^' + name) }).first();
      await row.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      const top = (await row.boundingBox())!.y, height = (await details.boundingBox())!.height;
      await row.click();
      await expect(details.getByRole('heading', { name })).toBeAttached();
      expect((await details.boundingBox())!.height).not.toBeCloseTo(height, -1);
      expect(Math.abs((await row.boundingBox())!.y - top)).toBeLessThan(2);
      if (!phone) continue;
      // The details open in the sheet as well, since those on the page are out of view; closing it goes back to the name.
      await expect(sheet.getByRole('heading', { name })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(sheet).toHaveCount(0);
      await expect(row).toBeFocused();
      expect(Math.abs((await row.boundingBox())!.y - top)).toBeLessThan(2);
   }
});
