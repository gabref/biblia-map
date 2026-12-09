import { createHash } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type TestInfo } from '@playwright/test';

import { gotoReady, isMobileProject } from './support';
import { serveTimelineFixture } from './timelineFixture';

const salt = '1796472000.0123456789abcdef01234567';
const challenge = {
   algorithm: 'SHA-256', salt, maxNumber: 5, signature: 'sig',
   challenge: createHash('sha256').update(salt + '3').digest('hex'),
};
const token = 'T'.repeat(43);

const requestLog = new WeakMap<object, { external: string[]; unexpected: string[]; posts: unknown[] }>();

test.beforeEach(async ({ page, baseURL }, testInfo) => {
   if (isMobileProject(testInfo)) await page.setViewportSize({ width: 360, height: 800 });
   const origin = new URL(baseURL!).origin;
   const log = { external: [] as string[], unexpected: [] as string[], posts: [] as unknown[] };
   requestLog.set(page, log);
   await serveTimelineFixture(page);
   await page.route('**/api/**', async route => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      if (path === '/api/submissions/challenge' && request.method() === 'GET') {
         await route.fulfill({ json: challenge });
      } else if (path === '/api/submissions' && request.method() === 'POST') {
         log.posts.push(request.postDataJSON());
         await route.fulfill({ status: 202, json: { reference: 'RS-2026-0001', token } });
      } else if (path === '/api/privacy-contact' && request.method() === 'GET') {
         await route.fulfill({ json: { controller: 'Fixture Controller', contact: 'privacy@example.test' } });
      } else {
         log.unexpected.push(request.method() + ' ' + path);
         await route.fulfill({ status: 404, json: {} });
      }
   });
   // Catch and block external requests as well as recording them.
   await page.route(url => url.origin !== origin, async route => {
      log.external.push(route.request().url());
      await route.abort();
   });
});

test.afterEach(({ page }) => {
   const log = requestLog.get(page)!;
   expect(log.external).toEqual([]);
   expect(log.unexpected).toEqual([]);
});

const sendButton = (page: Page) => page.getByRole('button', { name: 'Send', exact: true });

async function tickAgreements(page: Page, testInfo: TestInfo) {
   const send = sendButton(page);
   const consentLabels = page.locator('label.submissions-choice').filter({ has: page.getByRole('checkbox') });
   await expect(consentLabels).toHaveCount(3);
   await expect(send).toBeDisabled();
   await expect(send).toHaveAccessibleDescription('Tick the three required agreements to send.');
   for (const [i, label] of (await consentLabels.all()).entries()) {
      await expect(send).toBeDisabled();
      // Center the full tap target above the fixed phone nav instead of clicking the small box.
      await label.evaluate(element => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
      if (isMobileProject(testInfo)) await label.tap();
      else await label.click();
      await expect(label.getByRole('checkbox')).toBeChecked();
      if (i === 2) await expect(send).toBeEnabled();
   }
}

test('opens the form from research and sends one submission', async ({ page, baseURL }, testInfo) => {
   await gotoReady(page, '/research');
   await page.getByRole('link', { name: 'Send your research' }).click();
   await page.getByLabel('Kind', { exact: true }).selectOption('event');
   await page.getByLabel('Title', { exact: true }).fill('Jehoiakim: start of reign');
   await page.getByLabel('Claim', { exact: true }).fill('The proposed date follows from Jeremiah 25:1.');
   await page.getByLabel('Citation', { exact: true }).fill('Jer 25:1');
   await page.getByLabel('Link', { exact: true }).fill('wol.jw.org');
   await tickAgreements(page, testInfo);
   await sendButton(page).click();
   await expect(page.getByText('RS-2026-0001')).toBeVisible({ timeout: 15_000 });
   await expect(page.getByLabel('Private receipt link')).toHaveValue(new URL('/research/status/' + token, baseURL).href);
   expect(requestLog.get(page)!.posts).toEqual([expect.objectContaining({
      pow: expect.objectContaining({ number: 3 }),
      sources: [{ basis: 'scripture', citation: 'Jer 25:1', link: 'https://wol.jw.org' }],
   })]);
});

test('a missing title scrolls into view and takes focus on mobile', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo), 'Checks scrolling in the phone layout');
   await gotoReady(page, '/research/submit');
   await page.getByLabel('Kind', { exact: true }).selectOption('event');
   await tickAgreements(page, testInfo);
   const send = sendButton(page);
   const title = page.getByLabel('Title', { exact: true });
   await send.evaluate(element => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
   await expect(title).not.toBeInViewport();
   await send.tap();
   await expect(title).toBeFocused();
   await expect(title).toBeInViewport({ ratio: 1 });
   expect(requestLog.get(page)!.posts).toEqual([]);
});

for (const path of ['/research/submit', '/research/privacy']) {
   test(path + ' passes axe and fits the mobile shell', async ({ page }, testInfo) => {
      // Match the site's sweep budget for axe on multiple themes.
      test.setTimeout(120_000);
      await gotoReady(page, path);
      if (path.endsWith('privacy')) await expect(page.getByText('Fixture Controller')).toBeVisible();

      for (const theme of isMobileProject(testInfo) ? ['dark'] : ['dark', 'light']) {
         await page.evaluate(value => document.documentElement.setAttribute('data-theme', value), theme);
         await expect(page.locator('html')).toHaveCSS('color-scheme', theme);
         await page.waitForFunction(() => document.fonts.status === 'loaded' &&
            document.getAnimations().every(animation => animation.playState !== 'running'
               || animation.effect?.getComputedTiming().endTime === Infinity));
         const { violations } = await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
            .disableRules(['label-content-name-mismatch'])
            .analyze();
         const blocking = violations.filter(rule => rule.impact === 'serious' || rule.impact === 'critical');
         expect(blocking.map(rule => ({ id: rule.id, nodes: rule.nodes.map(node => node.target) })), theme).toEqual([]);
      }

      if (isMobileProject(testInfo)) {
         expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
         if (path.endsWith('submit')) {
            const form = page.getByRole('form', { name: 'Send your research' });
            const controls = form.locator('.ui-input, .ui-select, .ui-textarea');
            for (const control of await controls.all()) await expect(control).toHaveCSS('font-size', '16px');
            const targets = controls.or(form.locator('button, a, .submissions-choice'));
            for (const target of await targets.all()) {
               const box = await target.boundingBox();
               expect(box?.height).toBeGreaterThanOrEqual(44);
            }
         }
      }
   });
}
