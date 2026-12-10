/**
 * Route sweeps: every route is loaded once per project and checked for console errors /
 * failed requests, accessibility (axe: dark + light on desktop, dark on phones) and, on phones,
 * horizontal overflow.
 * One page load per route keeps the sweep fast enough for CI.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import { gotoReady, isMobileProject, ROUTES, trackIssues } from './support';

import { serveTimelineFixture } from './timelineFixture';

test.beforeEach(async ({ page }) => serveTimelineFixture(page));

/**
 * Known open violations, owned by another stream. Each entry is excluded from axe only for
 * its own selector; remove it once fixed so the sweep guards it again.
 */
const KNOWN_ISSUES: readonly string[] = [];

/**
 * `label-content-name-mismatch` (WCAG 2.5.3) is an *experimental* axe rule. It still flags
 * deliberate patterns: "EN"/"IT" buttons named "English"/"Italiano", map nodes with
 * abbreviated labels ("Gen. 22:2" named "Genesis 22:2, …"), verse cards and Insights bars with
 * a descriptive aria-label. Tracked as an open item in the Sprint 3 QA report, not a gate.
 */
const DISABLED_RULES: readonly string[] = [ 'label-content-name-mismatch' ];

async function seriousViolations(page: Page): Promise<unknown[]> {
   let axe = new AxeBuilder({ page })
      .withTags([ 'wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice' ])
      .disableRules([ ...DISABLED_RULES ]);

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
   test(`Main fits the Period strip and both axes on one screen at ${width}×${height}`, async ({ page }, testInfo) => {
      test.skip(isMobileProject(testInfo));
      await page.unroute('**/generated/timeline/**');
      await page.setViewportSize({ width, height });
      await gotoReady(page, '/timeline');
      const chart = page.locator('.main-drawing > svg');
      const period = page.locator('.main-well .tl-period');
      await expect(chart.locator('.main-axis-year')).toHaveCount(2);
      await period.evaluate(el => el.scrollIntoView({ block: 'start' }));
      await expect.poll(async () => chart.evaluate(svg => svg.getBoundingClientRect().bottom)).toBeLessThanOrEqual(height);
      const text = await smallChartText(page, '.main-drawing text:not(.main-number)', 11);
      expect(text.small).toEqual([]);
      // Keep the taller layout on the same laptop when the window has room.
      await page.setViewportSize({ width, height: 900 });
      await expect.poll(async () => (await chart.boundingBox())!.height).toBeGreaterThan(900);
   });
}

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
      await expect(fan.locator('[data-tick="-538"], [data-tick="-29"]')).toHaveCount(0);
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
   await expect(fan.locator('[data-tick="-996"] text')).toHaveCount(0);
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

test('Regions keeps Egypt compact with the full wrapped name available', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   await page.unroute('**/generated/timeline/**');
   await page.setViewportSize({ width: 1130, height: 900 });
   await gotoReady(page, '/timeline/regions');
   await page.locator('.regions-axis').scrollIntoViewIfNeeded();
   const egypt = page.getByRole('img', { name: /^Egypt ·/ });
   await expect(egypt.locator('.regions-period title').filter({ hasText: 'Johanan (son of Kareah)' })).toHaveCount(1);
   const familyHeight = await egypt.evaluate(svg => Number(svg.getAttribute('viewBox')!.split(' ')[3]));
   expect(familyHeight).toBeLessThan(300);
});
