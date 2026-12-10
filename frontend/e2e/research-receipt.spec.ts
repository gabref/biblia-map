import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import type { Receipt } from '../src/submissions/types';

const token = 'a'.repeat(43);
const receiptPath = `/research/status/${token}?lang=en`;
const productionOrigin = 'https://bibliamap.gabudev.cloud';
const apiPath = `/api/receipt/${token}`;
const receipt: Receipt = {
   reference: 'RS-2026-0042',
   createdAt: '2026-12-05',
   title: 'The release of Jehoiachin',
   kind: 'event',
   state: 'needs_info',
   questions: [{ at: '2026-12-06', author: 'owner', text: `Which verse?\n  Citation: ${'x'.repeat(180)}` }],
   publishedEntries: [],
   credit: { credited: true, name: 'Ada Rossi', proposedName: null },
   hasEmail: false,
   rejectReason: null,
};

async function mockRequests(page: Page, baseURL: string, initial: Receipt | null, origin = new URL(baseURL).origin) {
   const external: string[] = [];
   const unexpected: string[] = [];
   const calls: string[] = [];
   let current = initial;
   await page.route(url => url.origin !== origin, async route => {
      external.push(route.request().url());
      await route.abort();
   });
   if (origin === productionOrigin) {
      // Exercise the production analytics guard without reaching production. The browser sees the
      // real origin, but all first-party assets come from the local preview and every API is mocked.
      await page.route(url => url.origin === origin, async route => {
         const { pathname, search } = new URL(route.request().url());
         const response = await route.fetch({ url: new URL(baseURL).origin + pathname + search });
         await route.fulfill({ response });
      });
   }
   await page.route('**/api/**', async route => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      const call = `${request.method()} ${path}`;
      calls.push(call);
      if (call === `GET ${apiPath}`) {
         if (current) await route.fulfill({ json: current });
         else await route.fulfill({ status: 404, json: { errors: [] } });
      } else if (current && call === `POST ${apiPath}/answer`) {
         expect(request.postDataJSON()).toEqual({ text: 'Jer 52:31' });
         current = {
            ...current, state: 'in_review',
            questions: [...current.questions, { at: '2026-12-07', author: 'contributor', text: 'Jer 52:31' }],
         };
         await route.fulfill({ json: current });
      } else if (current && call === `POST ${apiPath}/credit`) {
         expect(request.postDataJSON()).toEqual({ credited: true, name: 'Anna Rossi' });
         current = { ...current, credit: { ...current.credit, proposedName: 'Anna Rossi' } };
         await route.fulfill({ json: current });
      } else if (current && call === `POST ${apiPath}/withdraw`) {
         current = null;
         await route.fulfill({ json: { withdrawn: true } });
      } else {
         unexpected.push(call);
         await route.fulfill({ status: 500, json: { errors: [] } });
      }
   });
   return { calls, external, unexpected };
}

test('loads, answers, changes credit and confirms withdrawal privately', async ({ page, baseURL }, testInfo) => {
   const touch = testInfo.project.name === 'mobile-chromium';
   if (touch) await page.setViewportSize({ width: 360, height: 800 });
   const { calls, external, unexpected } = await mockRequests(page, baseURL!, receipt);

   await page.goto(receiptPath);
   await expect(page.getByRole('heading', { name: 'Research submission status' })).toBeVisible();
   await expect(page.getByText('RS-2026-0042')).toBeVisible();
   await expect(page.getByRole('heading', { name: receipt.title! })).toBeVisible();
   await expect(page.getByText('Question for you')).toBeVisible();

   const answer = page.getByRole('textbox', { name: 'Your answer' });
   const send = page.getByRole('button', { name: 'Send answer' });
   if (touch) {
      await expect(answer).toHaveCSS('font-size', '16px');
      expect((await send.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
   }

   await answer.fill('Jer 52:31');
   await send.click();
   await expect(page.getByText('In review')).toBeVisible();
   await expect(page.getByText('Jer 52:31')).toBeVisible();
   await expect(answer).toHaveCount(0);

   await page.getByRole('button', { name: 'Change name' }).click();
   const name = page.getByRole('textbox', { name: 'Name for credit' });
   if (touch) await expect(name).toHaveCSS('font-size', '16px');
   await name.fill('Anna Rossi');

   for (const theme of touch ? ['dark'] : ['dark', 'light']) {
      await page.evaluate(value => document.documentElement.setAttribute('data-theme', value), theme);
      // Measure contrast at rest, not halfway through the 140 ms colour transitions the switch starts.
      await expect(page.locator('html')).toHaveCSS('color-scheme', theme);
      await page.waitForFunction(() => document.getAnimations().every(animation => animation.playState !== 'running'
         || animation.effect?.getComputedTiming().endTime === Infinity));
      const { violations } = await new AxeBuilder({ page })
         .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
         .disableRules(['label-content-name-mismatch'])
         .analyze();
      expect(violations.filter(({ impact }) => impact === 'serious' || impact === 'critical'), theme).toEqual([]);
   }

   await page.getByRole('button', { name: 'Save name' }).click();
   await expect(page.getByText('Ada Rossi')).toBeVisible();
   await expect(page.getByText('waiting for approval: Anna Rossi')).toBeVisible();

   await page.getByRole('button', { name: 'Withdraw', exact: true }).click();
   await expect(page.getByText(/published facts/i)).toBeVisible();
   expect(calls).not.toContain(`POST ${apiPath}/withdraw`);
   await page.getByRole('button', { name: 'Cancel' }).click();
   await expect(page.getByRole('button', { name: 'Confirm withdrawal' })).toHaveCount(0);
   await page.getByRole('button', { name: 'Withdraw', exact: true }).click();
   await page.getByRole('button', { name: 'Confirm withdrawal' }).click();
   await expect(page.getByText('Your submission was withdrawn and your data deleted.')).toBeVisible();
   await expect(page.getByText('RS-2026-0042')).toHaveCount(0);

   expect(calls).toEqual([`GET ${apiPath}`, `POST ${apiPath}/answer`, `POST ${apiPath}/credit`, `POST ${apiPath}/withdraw`]);
   expect(external).toEqual([]);
   expect(unexpected).toEqual([]);
});

test('shows a dead link without retrying or contacting third parties', async ({ page, baseURL }) => {
   const { calls, external, unexpected } = await mockRequests(page, baseURL!, null, productionOrigin);
   await page.goto(productionOrigin + receiptPath);
   await expect(page.getByText('This link does not work. It may have been withdrawn or deleted.')).toBeVisible();
   await page.waitForLoadState('networkidle');
   expect(calls).toEqual([`GET ${apiPath}`]);
   expect(external).toEqual([]);
   expect(unexpected).toEqual([]);
});

test('shows the rejection reason below the state without rendering markup', async ({ page, baseURL }) => {
   const reason = '<b>The citation does not support this date.</b>';
   await mockRequests(page, baseURL!, { ...receipt, state: 'rejected', rejectReason: reason });
   await page.goto(receiptPath);
   const reasonLine = page.getByRole('status').filter({ hasText: 'Not used' }).locator('+ p');
   await expect(reasonLine).toHaveText('Reason ' + reason);
   await expect(reasonLine.locator('b')).toHaveCount(0);
});

test('on a phone, a button where the hidden tab bar comes back still takes the click that leaves the field', async ({ page, baseURL }, testInfo) => {
   test.skip(testInfo.project.name !== 'mobile-chromium', 'phone layout');
   await page.setViewportSize({ width: 360, height: 800 });
   const { calls } = await mockRequests(page, baseURL!, receipt);
   await page.goto(receiptPath);

   const answer = page.getByRole('textbox', { name: 'Your answer' });
   const send = page.getByRole('button', { name: 'Send answer' });
   const tabs = page.locator('nav.nav-list');
   await answer.fill('Jer 52:31');
   await expect(tabs).toBeHidden();
   // The button at the bottom edge, under where the tab bar returns: the press moves the focus out of the field.
   await send.evaluate(element => element.scrollIntoView({ block: 'end', behavior: 'instant' }));
   await expect.poll(async () => { const box = (await send.boundingBox())!; return Math.round(box.y + box.height); }).toBe(800);
   const box = (await send.boundingBox())!;
   await page.mouse.click(box.x + box.width / 2, box.y + box.height - 8);

   await expect(page.getByText('In review')).toBeVisible();
   expect(calls).toEqual([`GET ${apiPath}`, `POST ${apiPath}/answer`]);
   await expect(tabs).toBeVisible();
});
