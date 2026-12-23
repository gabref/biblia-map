/**
 * Route sweeps: every route is loaded once per project and checked for console errors /
 * failed requests, accessibility (axe: dark + light on desktop, dark on phones) and, on phones,
 * horizontal overflow.
 * One page load per route keeps the sweep fast enough for CI.
 */
import { expect, test, type Page } from '@playwright/test';

import { axeFor, gotoReady, isMobileProject, ROUTES, trackIssues } from './support';

import { serveTimelineFixture } from './timelineFixture';

test.beforeEach(async ({ page }) => serveTimelineFixture(page));

/**
 * Known open violations, owned by another stream. Each entry is excluded from axe only for
 * its own selector; remove it once fixed so the sweep guards it again.
 */
const KNOWN_ISSUES: readonly string[] = [];

async function seriousViolations(page: Page): Promise<unknown[]> {
   let axe = axeFor(page)
      .withTags([ 'wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice' ]);

   for (const selector of KNOWN_ISSUES) axe = axe.exclude(selector);

   const results = await axe.analyze();

   return results.violations
      .filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
      .map((violation) => ({
         id: violation.id,
         impact: violation.impact,
         help: violation.help,
         nodes: violation.nodes.slice(0, 5).map((node) => `${node.target.join(' ')} — ${node.failureSummary?.split('\n')[1]?.trim() ?? ''}`),
      }));
}

/** Chart text under `floor` px on screen (hidden text left out), the first ten and the count. */
async function smallChartText(page: Page, selector: string, floor: number): Promise<{ small: string[]; count: number }> {
   return page.evaluate(([ selector, floor ]) => {
      const small: string[] = [];
      for (const text of document.querySelectorAll<SVGTextElement>(selector)) {
         const style = getComputedStyle(text), ctm = text.getScreenCTM();
         if (!ctm || style.visibility === 'hidden' || style.display === 'none' || !text.textContent?.trim()) continue;
         if (text.closest('[visibility="hidden"], [display="none"]') || text.getBBox().width === 0) continue;
         const px = parseFloat(style.fontSize) * Math.hypot(ctm.a, ctm.b);
         if (px < floor - 0.05) small.push(`${text.textContent.trim().slice(0, 30)} ${px.toFixed(1)}px`);
      }
      return { small: small.slice(0, 10), count: small.length };
   }, [ selector, floor ] as const);
}
const pageFits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

/**
 * A touch tablet held sideways (1024 px, final audit I-5): the time charts scroll at their natural width instead of
 * being scaled down, the map and the spiral size their labels for the screen. Chart text is at least 11 px on screen
 * (chapter numbers in their squares have their own 10 px floor), the year flag's handle at least 44 px tall.
 */
for (const path of [ '/timeline', '/timeline/regions', '/timeline/prophecies', '/timeline/spiral', '/timeline/map' ]) {
   test(`timeline 1024 touch: chart text at least 11px, flag handle 44px (${path})`, async ({ page }, testInfo) => {
      test.skip(!isMobileProject(testInfo));
      await page.setViewportSize({ width: 1024, height: 768 });
      await gotoReady(page, path);
      await page.waitForTimeout(400);
      const measured = await smallChartText(page, 'main svg text:not(.main-number)', 11);
      expect(measured.small, `${measured.count} labels under 11px`).toEqual([]);
      const flags = await page.evaluate(() => [ ...document.querySelectorAll('main .tl-year-flag-hit') ].map(hit => hit.getBoundingClientRect().height));
      for (const height of flags) expect(height).toBeGreaterThanOrEqual(44 - 0.5);
      // No sideways overflow of the page itself: the chart scrolls inside its own region.
      expect(await pageFits(page)).toBe(true);
   });
}

/**
 * Mouse screens from 900 px (chart text size pass): no chart scrolls sideways, and none is scaled down under its text.
 * The time charts draw at the box's own width where it is narrower than their natural width (font-aware layout), so
 * chart text prints at 11 px or more at every width, also where the side rail appears (1130 px); chapter numbers in
 * their squares keep their own 10 px floor.
 */
const MOUSE_WIDTHS = [ 900, 1000, 1100, 1129, 1130, 1200, 1280, 1440, 1920 ];
for (const path of [ '/timeline', '/timeline?win=-680..-580', '/timeline/regions', '/timeline/prophecies', '/timeline/spiral', '/timeline/map' ]) {
   test(`timeline mouse 900-1920: chart text at least 11px, no sideways scroll (${path})`, async ({ page }, testInfo) => {
      test.skip(isMobileProject(testInfo));
      test.setTimeout(90_000);
      for (const width of MOUSE_WIDTHS) {
         await page.setViewportSize({ width, height: 900 });
         await gotoReady(page, path);
         await page.waitForTimeout(300);
         const text = await smallChartText(page, 'main svg text:not(.main-number):not(.regions-number)', 11);
         expect(text.small, `${width}px: ${text.count} labels under 11px`).toEqual([]);
         const numbers = await smallChartText(page, 'main svg text:is(.main-number, .regions-number)', 10);
         expect(numbers.small, `${width}px: ${numbers.count} chapter numbers under 10px`).toEqual([]);
         expect(await pageFits(page), `${width}px: the page scrolls sideways`).toBe(true);
         await expect(page.locator('main .tl-chart-scroll[data-scroll]'), `${width}px: a chart scrolls sideways`).toHaveCount(0);
      }
   });
}

test('Regions keeps at least its seven pre-CT axis years at 1130 with the cursor hint visible', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   await page.unroute('**/generated/timeline/**'); // Check the production data against the design review's baseline.
   await page.setViewportSize({ width: 1130, height: 900 });
   await gotoReady(page, '/timeline/regions');
   const axis = page.locator('.regions-axis');
   await expect(axis.locator('.tl-year-flag .tl-chart-label')).toBeVisible();
   expect(await axis.locator('.regions-tick').count()).toBeGreaterThanOrEqual(7);
   const clear = await axis.evaluate(el => {
      const flag = el.querySelector('.tl-year-flag .tl-chart-label')!.getBoundingClientRect();
      return Array.from(el.querySelectorAll('.regions-tick')).every(label => label.getBoundingClientRect().top >= flag.bottom);
   });
   expect(clear).toBe(true);
});

test('Regions centred king names stay clear with the measured widths', async ({ page }, testInfo) => {
   await page.unroute('**/generated/timeline/**');
   const widths = isMobileProject(testInfo) ? [390] : [1130, 1440];
   for (const width of widths) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await gotoReady(page, '/timeline/regions?win=-900..-580');
      await page.evaluate(() => document.fonts.ready);
      let count = 0;
      for (const lane of await page.locator('.regions-lane').all()) {
         await lane.scrollIntoViewIfNeeded();
         await expect(lane.locator('svg').first()).toBeVisible();
         const result = await lane.locator('.regions-king text[text-anchor="middle"]').evaluateAll(nodes => {
            const boxes = nodes.map(node => {
               const { x, y, width, height } = (node as SVGTextElement).getBBox();
               return { x, y, right: x + width, bottom: y + height, name: node.textContent };
            });
            const overlaps = boxes.flatMap((a, i) => boxes.slice(i + 1).filter(b =>
               Math.min(a.right, b.right) - Math.max(a.x, b.x) > 0.25
               && Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y) > 0.25).map(b => a.name + ' / ' + b.name));
            return { count: boxes.length, overlaps };
         });
         count += result.count;
         expect(result.overlaps, `${width}px`).toEqual([]);
      }
      expect(count).toBeGreaterThan(0);
   }
});

for (const width of [900, 1000, 1130]) {
   test(`dense Main axes retain busy years on the shipped data at ${width}px`, async ({ page }, testInfo) => {
      test.skip(isMobileProject(testInfo));
      await page.unroute('**/generated/timeline/**');
      await page.setViewportSize({ width, height: 900 });
      await gotoReady(page, '/timeline');
      const chart = page.locator('.main-drawing svg[role="img"]');
      const rowCount = await chart.locator('.main-tick--busy').evaluateAll(labels => {
         const rows = new Set<string>();
         for (const label of labels) {
            const year = Number(label.textContent?.match(/^[0-9]+/)?.[0]);
            if (year > 100 && year < 1117) rows.add(label.getAttribute('y')!);
         }
         return rows.size;
      });
      expect(rowCount).toBe(2);
      await expect(chart.getByText('1117', { exact: true })).toBeVisible();
   });
}

for (const width of [900, 1000]) {
   test(`compact Fan keeps 1117 and 997 alongside the selected real prophecy at ${width}px`, async ({ page }, testInfo) => {
      test.skip(isMobileProject(testInfo));
      await page.unroute('**/generated/timeline/**');
      await page.setViewportSize({ width, height: 900 });
      await gotoReady(page, '/timeline/prophecies?sel=image-of-world-powers');
      const axis = page.locator('.pf-drawing [data-tick]');
      await expect(axis.getByText('1117', { exact: true })).toBeVisible();
      await expect(axis.getByText('997', { exact: true })).toBeVisible();
   });
}

test('Main, Fan and Band redraw at a narrower box width without reloading', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   for (const [path, selectors] of [
      ['/timeline', ['.main-drawing svg[role="img"]']],
      ['/timeline/prophecies', ['.pf-drawing:not(.pf-band) svg[role="img"]', '.pf-band-well svg[role="img"]']],
   ] as const) {
      await page.setViewportSize({ width: 1920, height: 900 });
      await gotoReady(page, path);
      const drawingWidth = (selector: string) => page.locator(selector).evaluate(el => Number(el.getAttribute('viewBox')?.split(' ')[2]));
      const initial = await Promise.all(selectors.map(drawingWidth));
      await page.setViewportSize({ width: 1000, height: 900 });
      for (const [i, selector] of selectors.entries()) {
         await expect.poll(() => drawingWidth(selector)).toBeLessThan(initial[i]);
      }
      const text = await smallChartText(page, 'main svg text:not(.main-number)', 11);
      expect(text.small).toEqual([]);
   }
});

for (const route of ROUTES) {
   test(`sweep ${route.name} (${route.path})`, async ({ page }, testInfo) => {
      // axe on the largest pages (the verse map, 1,189 heatmap cells) takes several seconds per theme.
      test.setTimeout(120_000);

      const issues = trackIssues(page);

      await gotoReady(page, route.path);

      await test.step('no console errors or failed requests', () => {
         expect(issues.console, 'console errors').toEqual([]);
         expect(issues.requests, 'failed requests').toEqual([]);
      });

      // Colours are the same tokens at every width: phones check the default (dark) theme only.
      const themes = isMobileProject(testInfo) ? ([ 'dark' ] as const) : ([ 'dark', 'light' ] as const);

      for (const theme of themes) {
         await test.step(`a11y: no serious or critical axe violations (${theme})`, async () => {
            // Themes are pure CSS tokens on <html data-theme>: switch in place, no reload.
            await page.evaluate((value) => document.documentElement.setAttribute('data-theme', value), theme);
            // Let entrance animations and colour transitions settle so contrast is measured at rest.
            await page.waitForTimeout(600);

            const blocking = await seriousViolations(page);

            expect.soft(blocking, `${theme}: ${JSON.stringify(blocking, null, 2)}`).toEqual([]);
         });
      }

      if (isMobileProject(testInfo)) {
         await test.step('no horizontal overflow on phones', async () => {
            const overflow = await page.evaluate(() => {
               const root = document.documentElement;
               const offenders = [ ...document.querySelectorAll<HTMLElement>('body *') ]
                  .filter((element) => {
                     const rect = element.getBoundingClientRect();

                     return rect.width > 0 && rect.right > root.clientWidth + 1 && getComputedStyle(element).position !== 'fixed';
                  })
                  .slice(0, 5)
                  .map((element) => `${element.tagName.toLowerCase()}.${[ ...element.classList ].join('.')} right=${Math.round(element.getBoundingClientRect().right)}`);

               return { scrollWidth: root.scrollWidth, clientWidth: root.clientWidth, offenders };
            });

            expect.soft(overflow.scrollWidth, overflow.offenders.join('\n')).toBeLessThanOrEqual(overflow.clientWidth);
         });
      }

      // Anything logged while the checks ran (idle prefetches included) counts too.
      expect(issues.console, 'console errors (after checks)').toEqual([]);
      expect(issues.requests, 'failed requests (after checks)').toEqual([]);
   });
}

for (const [width, height] of [[1130, 720], [1280, 720], [1366, 768]]) {
   test(`Main fits both axes and all five lane headers below the Period strip at ${width}×${height}`, async ({ page }, testInfo) => {
      test.skip(isMobileProject(testInfo));
      await page.unroute('**/generated/timeline/**');
      await page.setViewportSize({ width, height });
      await gotoReady(page, '/timeline');
      const chart = page.locator('.main-drawing > svg');
      const period = page.locator('.main-well .tl-period');
      await expect(chart.locator('.main-axis-year')).toHaveCount(2);
      await period.evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
      await expect.poll(() => chart.locator('.main-pill-mark').last().evaluate(pill => pill.getBoundingClientRect().bottom))
         .toBeLessThanOrEqual(height);
      await expect.poll(() => chart.evaluate(svg => svg.getBoundingClientRect().bottom)).toBeLessThanOrEqual(height);
      await expect(chart.getByText(/^Bible events · \d+ of \d+$/)).toBeAttached();
      await expect(chart.getByText(/^People · \d+ of \d+$/)).toBeAttached();
      await expect(chart).toHaveAccessibleName(/Some entries are hidden.*picker or zoom in/);
      const text = await smallChartText(page, '.main-drawing text:not(.main-number)', 11);
      expect(text.small).toEqual([]);
      if (width === 1280) {
         let previous = (await chart.boundingBox())!.height;
         for (let h = 700; h <= 1000; h += 20) {
            await page.setViewportSize({ width, height: h });
            // Wait for the resize listener and the React commit it schedules.
            const current = await chart.evaluate(async svg => {
               for (let frame = 0; frame < 3; frame++) await new Promise(requestAnimationFrame);
               return svg.getBoundingClientRect().height;
            });
            if (h > 700) {
               expect(current, `chart height at ${h}px`).toBeGreaterThanOrEqual(previous);
               expect(current - previous, `chart growth at ${h}px`).toBeLessThanOrEqual(80);
            }
            previous = current;
         }
         expect(previous).toBeGreaterThan(900);
      }
   });
}

test('Main shows both localized hidden-entry counts at 1280×720', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   await page.unroute('**/generated/timeline/**');
   await page.setViewportSize({ width: 1280, height: 720 });
   await gotoReady(page, '/timeline?lang=it');
   const chart = page.locator('.main-drawing > svg');
   for (const lane of ['Eventi biblici', 'Personaggi']) {
      const label = chart.getByText(new RegExp(`^${lane} · [0-9]+ di [0-9]+$`));
      await expect(label).toBeAttached();
      const [shown, total] = (await label.textContent())!.match(/\d+/g)!.map(Number);
      expect(shown).toBeGreaterThan(0);
      expect(shown).toBeLessThan(total);
   }
});

for (const [width, height] of [[1280, 900], [1440, 900], [1920, 950], [1920, 1080]]) {
   test(`Main shows the full Bible events and People lanes at ${width}×${height}`, async ({ page }, testInfo) => {
      test.skip(isMobileProject(testInfo));
      await page.unroute('**/generated/timeline/**');
      await page.setViewportSize({ width, height });
      await gotoReady(page, '/timeline');
      const chart = page.locator('.main-drawing > svg');
      for (const lane of ['Bible events', 'People']) await expect(chart.getByText(lane, { exact: true })).toBeAttached();
      await expect(chart.getByText(/^(Bible events|People) · [0-9]+ of /)).toHaveCount(0);
      // 2 Kings 25 refers to four dates. Each has a row for its year here; a shorter screen has room for three.
      await gotoReady(page, '/timeline?pin=2-kings-25');
      await expect.poll(() => chart.locator('.main-axis-plate[data-axis="1"] rect').evaluateAll(plates =>
         new Set(plates.map(plate => plate.getAttribute('y'))).size)).toBe(4);
   });
}

test('Main restores natural chapter geometry on a short screen when zoomed', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   await page.unroute('**/generated/timeline/**');
   await page.setViewportSize({ width: 1280, height: 720 });
   const chart = page.locator('.main-drawing > svg');
   await gotoReady(page, '/timeline?win=-1520..-1460');
   await expect(chart.locator('[data-main-pinch-dot]')).toHaveCount(230);
   await expect.poll(() => chart.evaluate(svg => {
      const pills = [...svg.querySelectorAll('.main-pill-mark')].map(p => p.getBoundingClientRect());
      return [...svg.querySelectorAll('.main-book-label')].filter(label => {
         const box = label.getBoundingClientRect();
         return pills.some(p => box.left < p.right && box.right > p.left && box.top < p.bottom && box.bottom > p.top);
      }).length;
   })).toBe(0);
   const smallest = await chart.locator('[data-main-pinch-dot]').evaluateAll(squares =>
      Math.min(...squares.map(square => square.getBoundingClientRect().width)));
   expect(smallest).toBeGreaterThanOrEqual(6);
   await gotoReady(page, '/timeline?win=-1100..-500');
   await expect.poll(() => chart.locator('.main-number').count()).toBeGreaterThanOrEqual(8);
   await expect(chart.getByText('Bible events', { exact: true })).toBeAttached();
   await expect(chart).not.toHaveAccessibleName(/Some entries are hidden/);
});

for (const [width, minimum] of [[900, 1], [1130, 6]] as const) {
   test(`Main numbers the 600-year chapter blocks that fit at ${width}px`, async ({ page }, testInfo) => {
      test.skip(isMobileProject(testInfo));
      await page.unroute('**/generated/timeline/**');
      await page.setViewportSize({ width, height: 720 });
      await gotoReady(page, '/timeline?win=-1100..-500');
      const numbers = page.locator('.main-drawing .main-number');
      await expect.poll(() => numbers.count()).toBeGreaterThanOrEqual(minimum);
      const small = await smallChartText(page, '.main-drawing .main-number', 10);
      expect(small.small).toEqual([]);
      const spill = await numbers.evaluateAll(labels => labels.filter(label => {
         const box = label.getBoundingClientRect();
         const cell = label.parentElement!.querySelector(':scope > rect')!.getBoundingClientRect();
         // The cell includes the face and its stroke. Keep the text extent inside that non-overlapping footprint.
         return box.left < cell.left - 0.15 || box.right > cell.right + 0.15
            || box.top < cell.top - 0.15 || box.bottom > cell.bottom + 0.15;
      }).map(label => label.textContent));
      expect(spill).toEqual([]);
   });
}

test('Main keeps its selected event and stable plate clearance with pins after resizing to 720px', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   await page.unroute('**/generated/timeline/**');
   await page.setViewportSize({ width: 1280, height: 1100 });
   await gotoReady(page, '/timeline?sel=passover-instituted');
   const chart = page.locator('.main-drawing > svg');
   const mark = (id: string) => chart.locator(`[data-main-pinch-marks] [data-chapter="${id}"] > rect`).first();
   await expect(chart.locator('g.main-hit > rect[stroke="var(--gilt)"]')).toHaveCount(1);
   await expect.poll(async () => (await chart.boundingBox())!.height).toBeGreaterThan(900);
   await page.setViewportSize({ width: 1280, height: 720 });
   await expect.poll(async () => (await chart.boundingBox())!.height).toBeLessThan(750);
   await expect(chart.locator('g.main-hit > rect[stroke="var(--gilt)"]')).toHaveCount(1);
   const laneY = () => chart.getByText(/^Bible events/).evaluate(e => e.getAttribute('y'));
   const before = await laneY();
   const daniel = mark('daniel-2');
   await daniel.hover({ force: true });
   const card = page.locator('.tl-pop');
   await expect(card).toHaveCount(0);
   // This geometry sweep activates the dense marks directly. The marks are not keyboard targets.
   for (const id of ['daniel-2', 'jeremiah-25', 'ezekiel-1', 'haggai-1']) await mark(id).dispatchEvent('click');
   await expect(page.locator('.main-pins button')).toHaveCount(4);
   expect(await laneY()).toBe(before);
   await expect(chart.locator('g.main-hit > rect[stroke="var(--gilt)"]')).toHaveCount(1);
   await mark('jeremiah-21').hover({ force: true });
   await expect(card).toHaveCount(0);
   const stacks = await chart.evaluate(svg => {
      const rects = (axis: number) => [...svg.querySelectorAll(`.main-axis-plate[data-axis="${axis}"] rect`)].map(r => r.getBoundingClientRect());
      const [writing, landing] = [rects(0), rects(1)];
      return {
         rows: [writing, landing].map(rects => new Set(rects.map(r => r.top)).size),
         gap: Math.min(...landing.map(r => r.top)) - Math.max(...writing.map(r => r.bottom)),
      };
   });
   expect(stacks.rows).toEqual([3, 3]);
   await expect(page.locator('.main-pin-dates').filter({ hasText: /613–c\. 591 B\.C\.E\./ })).toBeVisible();
   expect(stacks.gap).toBeGreaterThanOrEqual(4);
   const pinned = mark('haggai-1');
   await pinned.scrollIntoViewIfNeeded();
   await expect(pinned).toBeInViewport();
   // Click without scrolling the controls back into view, to isolate the geometry change from button focus scrolling.
   await page.getByRole('button', { name: 'Zoom in' }).first().evaluate(button => (button as HTMLButtonElement).click());
   await expect(page).toHaveURL(url => url.searchParams.has('win'));
   await expect(pinned).toBeInViewport();
   await expect(page.locator('.main-pins button')).toHaveCount(4);
   // Put the enlarged mark at the top edge before returning to the shorter writing field.
   await pinned.evaluate(el => window.scrollBy({ top: el.getBoundingClientRect().top - 24, behavior: 'instant' }));
   await page.getByRole('button', { name: 'All', exact: true }).first().evaluate(button => (button as HTMLButtonElement).click());
   await expect.poll(async () => (await chart.boundingBox())!.height).toBeLessThan(750);
   await expect(pinned).toBeInViewport();
});

test('Main does not repeat B.C.E. beside a named plate or on the opening tick’s neighbour', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   await page.unroute('**/generated/timeline/**');
   for (const width of [900, 1130, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await gotoReady(page, '/timeline');
      const chart = page.locator('.main-drawing > svg');
      await expect(chart.locator('.main-axis-plate[data-axis="1"]')).toHaveText('607–537 B.C.E.');
      const rows = await chart.locator('.main-tick').evaluateAll(ticks => {
         const ys = [...new Set(ticks.map(tick => Number(tick.getAttribute('y'))))].sort((a, b) => a - b);
         return ys.map(y => ticks.filter(tick => Number(tick.getAttribute('y')) === y)
            .sort((a, b) => Number(a.getAttribute('x')) - Number(b.getAttribute('x'))).map(t => t.textContent!));
      });
      const [writing, landing] = rows;
      expect(writing[0]).toBe('4026 B.C.E.');
      expect(writing[1]).not.toContain('B.C.E.');
      expect(landing.filter(text => text.endsWith('B.C.E.'))).toEqual(['4026 B.C.E.']);
   }
});

test('Fan fits selected ranges without reprinting their start years', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   await page.unroute('**/generated/timeline/**');
   for (const width of [900, 1130]) {
      await page.setViewportSize({ width, height: 900 });
      await gotoReady(page, '/timeline/prophecies?sel=image-of-world-powers');
      const fan = page.locator('.pf-fan .pf-drawing');
      await expect(fan.locator('.pf-axis-range')).toHaveText(['539–331 B.C.E.', '331–30 B.C.E.']);
      for (const year of [-538, -29]) {
         await expect(fan.locator(`[data-tick="${year}"] path`)).toBeAttached();
         await expect(fan.locator(`[data-tick="${year}"] text`)).toHaveCount(0);
      }
   }
});

test('Fan leaves a readable gap between ticks and the selected range at 900px', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   await page.unroute('**/generated/timeline/**');
   await page.setViewportSize({ width: 900, height: 900 });
   await gotoReady(page, '/timeline/prophecies');
   await page.evaluate(() => document.fonts.ready);
   const fan = page.locator('.pf-fan .pf-drawing');
   await expect(fan.locator('.pf-axis-range')).toHaveText('624–582 B.C.E.');
   await expect(fan.locator('[data-tick="-996"] path')).toBeAttached();
   await expect(fan.locator('[data-tick="-996"] text')).toHaveText('997');
   await expect(fan.locator('[data-tick="-1116"] text')).toHaveText('1117');
   const gap = await fan.locator('.pf-axis-range').evaluate(range => {
      const r = range.getBoundingClientRect();
      return Math.min(...[...range.closest('svg')!.querySelectorAll('[data-tick] text')]
         .filter(tick => tick.getAttribute('y') === range.getAttribute('y')).map(tick => {
            const t = tick.getBoundingClientRect();
            return Math.max(t.left - r.right, r.left - t.right);
         }));
   });
   expect(gap).toBeGreaterThanOrEqual(10);
});

test('Fan lays out at the SVG drawing width even when the scroller has padding', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   await page.setViewportSize({ width: 1280, height: 900 });
   await gotoReady(page, '/timeline/prophecies');
   await page.addStyleTag({ content: '.pf-fan .tl-chart-scroll { padding-inline: 24px; border: 2px solid transparent; }' });
   const drawing = page.locator('.pf-fan .pf-drawing > svg');
   await expect.poll(() => drawing.evaluate(svg => {
      const width = svg.getBoundingClientRect().width;
      return (svg as SVGSVGElement).viewBox.baseVal.width === Math.floor(width / 8) * 8;
   })).toBe(true);
});

test('Regions separates the mouse flag row from the Period strip', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   await page.setViewportSize({ width: 1130, height: 900 });
   await gotoReady(page, '/timeline/regions');
   const gap = await page.locator('.regions-axis .tl-year-flag rect').first().evaluate(flag => {
      const period = flag.closest('.regions-well')!.querySelector('.tl-period')!;
      return flag.getBoundingClientRect().top - period.getBoundingClientRect().bottom;
   });
   expect(gap).toBeGreaterThanOrEqual(4);
});

// Owner-side rulings: in the default overview Egypt's ten label rows are full (Jacob's sons' stays, Gen 46-49), so
// Johanan's long name goes above his bar (2026-12-17); selecting him moves nothing (2026-12-22), so the lane is as tall in
// both views. It sits near the height limit (269.6 of 274, with the row of Egypt's own kingdoms, 18 high, that came with
// the history of the world): a failure there means the label packing changed, not flakiness.
for (const [ query, name ] of [ [ '', 'Jesus' ], [ '?sel=johanan-son-of-kareah', 'Johanan (son of Kareah)' ] ]) {
   test(`Regions keeps Egypt compact with the full wrapped name available${query ? ' on selection' : ''}`, async ({ page }, testInfo) => {
      test.skip(isMobileProject(testInfo));
      await page.unroute('**/generated/timeline/**');
      await page.setViewportSize({ width: 1130, height: 900 });
      await gotoReady(page, '/timeline/regions' + query);
      await page.locator('.regions-axis').scrollIntoViewIfNeeded();
      const egypt = page.getByRole('img', { name: /^Egypt ·/ });
      const period = egypt.locator('.regions-period').filter({ has: page.locator('title', { hasText: name }) });
      await expect(period).toHaveCount(1);
      await expect(period.locator('.regions-name')).toBeVisible();
      await expect(period.locator('.regions-name')).toHaveText(name);
      const gap = await period.evaluate(mark => mark.querySelector('.regions-bar')!.getBoundingClientRect().top
         - mark.querySelector('.regions-name')!.getBoundingClientRect().bottom);
      expect(gap).toBeGreaterThanOrEqual(0);
      // The lane alone, without the year strip over it, which keeps one height whatever is selected.
      const height = (svg: SVGElement | HTMLElement) => (svg as SVGSVGElement).viewBox.baseVal.height;
      const strip = await page.locator('.regions-axis svg').first().evaluate(height);
      expect(strip).toBeLessThan(60);
      expect(await egypt.evaluate(height) - strip).toBeLessThan(274);
   });
}

// At exactly 900px the bar's view links and the in-page view switcher must not both be hidden (design M9 I3).
for (const width of [ 899, 900, 901 ]) {
   test(`timeline ${width}px: a way to change view is visible`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== 'desktop-chromium', 'mouse widths');
      await page.setViewportSize({ width, height: 720 });
      await gotoReady(page, '/timeline');
      const links = page.locator('.nav-sublist a:visible, .tl-view-switch:visible');
      await expect.poll(() => links.count()).toBeGreaterThan(0);
   });
}

/** 120 bookmarks of Psalm 119 in the default collection. */
const seedSavedVerses = async (page: Page) => { await page.addInitScript(() => localStorage.setItem('bibliamap.study.v1', JSON.stringify({
   version: 1, collections: [ { id: 'saved', name: 'Saved', createdAt: 0 } ], notes: {}, history: [],
   bookmarks: Array.from({ length: 120 }, (_, i) => ({ key: `19.119.${i + 1}`, collectionId: 'saved', createdAt: 0 })),
}))); };

/**
 * WCAG 2.5.3, Label in Name, where a page load does not reach: each state shows controls whose accessible name is
 * built to hold their visible text. The route sweeps above check the same rule on every loaded page.
 */
const LABEL_STATES: ReadonlyArray<{ name: string; path: string; shipped?: boolean; phoneOnly?: boolean; seed?(page: Page): Promise<void>; open(page: Page): Promise<void> }> = [
   // Phones only: from 900 px the sidebar holds these switches, and the route sweeps see them there.
   { name: 'settings sheet', path: '/', phoneOnly: true, open: async page => {
      await page.locator('.shell-settings-button').click();
      await expect(page.getByRole('dialog')).toBeVisible();
   } },
   { name: 'saved verse count in the navigation', path: '/verse/john/3/16?lang=it', open: async page => {
      await page.locator('.vs-studied .study-save__trigger').click();
      await expect(page.locator('.nav-count')).toBeVisible();
      await page.keyboard.press('Escape');
   } },
   { name: 'chapters of a connected book', path: '/read/john/3', open: async page => {
      await page.locator('.read-cc__bar').first().click();
      await expect(page.locator('.read-cc__chapters a').first()).toBeVisible();
   } },
   { name: 'genealogy shared stubs', path: '/timeline/genealogy?sel=david', shipped: true, open: async page => {
      await expect(page.locator('.gen-stub').first()).toBeAttached();
   } },
   { name: 'search open', path: '/about', open: async page => {
      await page.locator('.shell-search button').click();
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('combobox').fill('john 3:16');
      await expect(dialog.getByRole('option').first()).toBeVisible();
   } },
   { name: 'verse with a connection card open', path: '/verse/john/3/16', open: async page => {
      // Phones open on the map; the cards are in the list.
      const list = page.getByRole('tab', { name: 'List', exact: true });
      if (await list.isVisible()) await list.click();
      await page.locator('.vs-refs .ui-verse__main').first().click();
      await expect(page.locator('.vs-refs__active, .ui-verse__main[aria-expanded="true"], .vs-detail').first()).toBeVisible();
   } },
   { name: 'map place', path: '/timeline/map?year=-600&lang=it&pick=place:jerusalem', open: async page => {
      await expect(page.getByRole('heading', { name: 'Gerusalemme' }).first()).toBeVisible();
   } },
   { name: 'more than 99 saved verses', path: '/about', seed: seedSavedVerses, open: async page => {
      // The badge stops at "99+": the name says that first, then the count.
      await expect(page.locator('[data-nav="study"]')).toHaveAccessibleName('My study 99+, 120 saved verses');
   } },
   { name: 'filters button with a count', path: '/timeline/genealogy?sel=paul', shipped: true, phoneOnly: true, open: async page => {
      await page.locator('.gen-pill.gen-clickable').first().dispatchEvent('click');
      await expect(page.locator('.tl-filters-count')).toBeVisible();
   } },
];

for (const state of LABEL_STATES) {
   test(`label in name: ${state.name}`, async ({ page }, testInfo) => {
      test.skip(state.phoneOnly === true && !isMobileProject(testInfo));
      test.setTimeout(60_000);
      if (state.shipped) await page.unroute('**/generated/timeline/**');
      await state.seed?.(page);
      await gotoReady(page, state.path);
      await state.open(page);
      const { violations } = await axeFor(page).withRules([ 'label-content-name-mismatch' ]).analyze();
      expect(violations.flatMap(rule => rule.nodes.map(node => node.html))).toEqual([]);
   });
}

// A card inside a link: the link is named by all the card shows. axe skips links without a label of their own, so
// the name is read from the browser here.
for (const lang of [ 'en', 'it' ]) {
   for (const [ path, link ] of [ [ '/', 'a.home-example' ], [ '/insights', 'a.ins-card-link' ] ]) {
      test(`label in name: the card link on ${path} says reference, line and verse (${lang})`, async ({ page }) => {
         await gotoReady(page, `${path}?lang=${lang}`);
         const card = page.locator(link).first();
         await expect(card.locator('.ui-verse__text')).toBeVisible({ timeout: 15_000 });
         const shown = await Promise.all([ '.ui-verse__ref', '.ui-verse__meta', '.ui-verse__text' ]
            .map(part => card.locator(part).textContent()));
         await expect(card).toHaveAccessibleName(shown.join(' '));
      });
   }
}
