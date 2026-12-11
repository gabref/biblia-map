import { readFile } from 'node:fs/promises';

import { expect, test, type Page } from '@playwright/test';

const source = new URL('../../crates/bibliamap-submissions/src/admin/', import.meta.url);
const guide = '/api/admin/guide';
const research = '/api/admin/research';
const row = (entry: string, name: string, status = 'pending') => ({
   id: entry, entry, name: { en: name }, status, needsCheck: false, firstRef: [],
});
const fixture = {
   lists: [
      {
         list: 'people', counts: { entries: 2, entriesChecked: 0, todo: 0 },
         items: [ row('cyrus', 'Cyrus'), row('cyrus-decree', 'Cyrus decree') ],
      },
      {
         list: 'events', counts: { entries: 2, entriesChecked: 1, todo: 0 },
         items: [ row('fall-of-babylon', 'Fall of Babylon', 'checked'), row('return-from-exile', 'Return from exile') ],
      },
   ],
   counts: { entries: 4, entriesChecked: 1, todo: 0 },
};

async function install(page: Page, script = true) {
   // The Rust renderer test checks that this browser fixture is exactly its rendered Markdown.
   const render = await readFile(new URL('./fixtures/admin-guide.html', import.meta.url), 'utf8');
   const csp = "default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'self'; base-uri 'none'";
   const frame = (body: string, module?: string) => `<!doctype html><html lang="en">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <link rel="stylesheet" href="/api/admin/admin.css">
      ${module ? `<script type="module" src="${module}"></script>` : ''}${body}</html>`;
   const headers = { 'content-security-policy': csp };
   await page.route(`**${guide}`, route => route.fulfill({
      contentType: 'text/html; charset=utf-8', headers,
      body: frame(`<main class="page page--list"><p id="guide-status" role="status"></p>
         <article id="guide" lang="it" aria-labelledby="guide-title">${render}</article></main>`,
      script ? `${guide}.js` : undefined),
   }));
   const researchHtml = await readFile(new URL('research.html', source), 'utf8');
   await page.route(url => url.pathname === research, route => route.fulfill({
      contentType: 'text/html; charset=utf-8', headers,
      body: frame(`<main id="research" class="page page--list" data-by="">${researchHtml}</main>`, `${research}.js`),
   }));
   for (const file of [ 'guide.js', 'research.js', 'checklist.js', 'admin.css' ]) {
      const body = await readFile(new URL(file, source), 'utf8');
      await page.route(`**/api/admin/${file}`, route => route.fulfill({
         contentType: file.endsWith('.js') ? 'text/javascript; charset=utf-8' : 'text/css',
         body,
      }));
   }
   await page.route('**/generated/timeline/checklists.json', route => route.fulfill({ json: fixture }));
   // The shipped tick and orphan tick must not override Checked in data or Unknown.
   await page.route(`**${research}/marks`, route => route.fulfill({ json: {
      ids: [ 'fall-of-babylon', 'cyrus', 'unknown-id' ], by: '',
   } }));
   await page.route(`**${research}/forget`, route => route.fulfill({ status: 204 }));
}

test('renders Italian steps, escapes HTML, and shows all four checklist states and distinct progress', async ({ page }) => {
   await install(page);
   await page.goto(guide);
   await expect(page.getByRole('heading', { name: 'Guida alla cronologia' })).toBeVisible();
   await expect(page.getByRole('article')).toHaveAttribute('lang', 'it');
   const step = page.getByRole('listitem');
   await expect(step).toHaveCSS('list-style-type', 'decimal');
   await expect(step.getByRole('link', { name: 'Cronologia' })).toHaveAttribute('href', 'https://example.test/chronology');
   await expect(step.getByText('<img src=x onerror="alert(1)">', { exact: false })).toBeVisible();
   await expect(step.locator('img')).toHaveCount(0);
   await expect(step.locator('.guide-chip')).toHaveText([ 'Checked in data', 'Ticked', 'To verify', 'Unknown', 'Ticked' ]);
   await expect(step.getByText('2/4 voci verificate')).toBeVisible();
   await expect(step.getByRole('link', { name: 'sources' })).toHaveCount(0);
   expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
});

test('opens Research on the selected list with an exact entry filter', async ({ page }) => {
   await install(page);
   await page.goto(guide);
   await page.getByRole('link', { name: 'fall-of-babylon', exact: true }).click();
   await expect(page).toHaveURL(/\/api\/admin\/research\?entry=fall-of-babylon&list=events$/);
   const search = page.getByLabel('Search by name or ID');
   await expect(search).toHaveValue('fall-of-babylon');
   await expect(page.getByRole('combobox', { name: 'List', exact: true })).toHaveValue('events');
   const rows = page.getByRole('list', { name: 'Entries' }).getByRole('listitem');
   await expect(rows).toHaveCount(1);
   await expect(rows.first()).toContainText('Fall of Babylon');

   await page.goBack();
   await page.getByRole('link', { name: 'cyrus', exact: true }).first().click();
   await expect(rows).toHaveCount(1);
   await expect(rows.first()).not.toContainText('Cyrus decree');
   await search.fill('Cyr');
   await expect(rows).toHaveCount(2);
});

test('keeps the original IDs readable when the page script is absent', async ({ page }) => {
   await install(page, false);
   await page.goto(guide);
   await expect(page.locator('code.guide-entry').first()).toHaveText('fall-of-babylon');
   await expect(page.getByRole('link', { name: 'fall-of-babylon' })).toHaveCount(0);
   await expect(page.locator('.guide-chip')).toHaveCount(0);
});
