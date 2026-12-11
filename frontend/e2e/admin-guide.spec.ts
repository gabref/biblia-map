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
   const bar = `<header class="bar"><a class="brand" href="/api/admin">BibliaMap</a>
      <nav class="bar-nav" aria-label="Admin">
         <a href="/api/admin">Submissions</a><a href="/api/admin/credits">Credits</a>
         <a href="${research}">Research</a><a href="${guide}" aria-current="page">Guide</a>
         <a href="/api/admin/trusted-sites">Trusted sites</a>
      </nav></header>`;
   await page.route(`**${guide}`, route => route.fulfill({
      contentType: 'text/html; charset=utf-8', headers,
      body: frame(`${bar}<main class="page page--list"><p id="guide-status" role="status"></p>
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
   const step = page.getByRole('listitem').first();
   await expect(step).toHaveCSS('list-style-type', 'decimal');
   const sourceLink = step.getByRole('link', { name: /Cronologia/ });
   await expect(sourceLink).toHaveAttribute('href', 'https://example.test/chronology');
   await expect(sourceLink).toHaveAttribute('target', '_blank');
   await expect(sourceLink).toHaveAttribute('rel', 'noopener noreferrer');
   await expect(step.getByText('<img src=x onerror="alert(1)">', { exact: false })).toBeVisible();
   await expect(step.locator('img')).toHaveCount(0);
   await expect(step.locator('.guide-chip')).toHaveText([ 'Checked in data', 'Ticked', 'To verify', 'Unknown', 'Ticked' ]);
   const groups = step.locator('.guide-entry-group');
   await expect(groups.locator('a + .guide-chip[lang="en"]')).toHaveCount(5);
   await expect(groups.first()).toHaveCSS('display', 'inline-flex');
   await expect(groups.locator('.chip--accepted')).toHaveCount(2);
   await expect(groups.locator('.chip--plain')).toHaveCount(2);
   await expect(step.getByText('2/4 voci verificate')).toBeVisible();
   await expect(page.locator('.guide-total')).toHaveText('2/4 voci verificate');
   const complete = page.locator('.guide-progress--complete');
   await expect(complete).toHaveText('✓ 1/1 voci verificate');
   const lead = step.locator('p').first();
   const measure = await lead.evaluate(p => ({
      actual: p.getBoundingClientRect().width, max: parseFloat(getComputedStyle(p).maxInlineSize),
   }));
   expect(measure.actual).toBeLessThanOrEqual(measure.max + 1);
   if (page.viewportSize()!.width >= 768) {
      expect(measure.actual).toBeLessThan((await step.boundingBox())!.width * 0.9);
   }
   const nav = page.getByRole('navigation', { name: 'Admin' });
   expect(await nav.evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(await nav.evaluate(el => el.clientWidth));
   await expect(step.getByRole('link', { name: 'sources' })).toHaveCount(0);
   expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
   await page.getByRole('link', { name: 'Sezione B' }).click();
   await expect(page).toHaveURL(/#guide-section-B$/);
   await expect(page.getByRole('heading', { name: 'B. Scritture Greche' })).toBeFocused();
});

test('opens Research on the selected list and scrolls to and focuses the exact row', async ({ page }) => {
   await install(page);
   await page.goto(guide);
   await page.getByRole('link', { name: 'fall-of-babylon', exact: true }).click();
   await expect(page).toHaveURL(/\/api\/admin\/research\?entry=fall-of-babylon&list=events$/);
   const search = page.getByLabel('Search by name or ID');
   await expect(search).toHaveValue('fall-of-babylon');
   await expect(page.getByRole('combobox', { name: 'List', exact: true })).toHaveValue('events');
   const rows = page.getByRole('list', { name: 'Entries' }).getByRole('listitem');
   const landed = rows.first();
   const expectLandingPosition = async (needsScroll: boolean) => {
      await expect(landed).toBeInViewport({ ratio: 1 });
      const { gap, overflow, scroll } = await landed.evaluate(el => {
         const filters = document.querySelector('.research-filters')!;
         const sticky = getComputedStyle(filters).position === 'sticky';
         const edge = sticky ? filters.getBoundingClientRect().bottom : 0;
         const scroller = document.scrollingElement!;
         return { gap: el.getBoundingClientRect().top - edge, overflow: scroller.scrollHeight - scroller.clientHeight, scroll: scroller.scrollTop };
      });
      expect(gap).toBeGreaterThanOrEqual(0);
      if (needsScroll) {
         expect(scroll).toBeGreaterThan(0);
         expect(Math.abs(overflow - scroll)).toBeLessThanOrEqual(1);
      } else {
         // The fixture fits without extra scroll space to pin the row to the top.
         expect(overflow).toBe(0);
      }
      await expect(page.locator('#research-tick-announcement')).toBeEmpty();
   };
   await expect(rows).toHaveCount(1);
   await expect(landed).toContainText('Fall of Babylon');
   await expect(landed.locator('.research-detail')).toContainText('fall-of-babylon');
   await expect(landed).toBeFocused();
   await expectLandingPosition(false);

   await page.goBack();
   await page.setViewportSize({ width: page.viewportSize()!.width, height: 480 });
   await page.getByRole('link', { name: 'cyrus', exact: true }).first().click();
   await expect(rows).toHaveCount(1);
   await expect(landed).not.toContainText('Cyrus decree');
   await expect(landed.getByRole('checkbox', { name: 'Cyrus' })).toBeFocused();
   await expectLandingPosition(true);
   await search.fill('Cyr');
   await expect(rows).toHaveCount(2);
   await expect(rows.first().locator('.research-detail')).not.toContainText('cyrus');
});

test('treats an empty Research entry parameter as no entry filter', async ({ page }) => {
   await install(page);
   await page.goto(`${research}?entry=&list=events`);
   await expect(page.getByLabel('Search by name or ID')).toHaveValue('');
   await expect(page.getByRole('list', { name: 'Entries' }).getByRole('listitem')).toHaveCount(2);
   await expect(page.getByRole('checkbox', { name: 'Return from exile' })).not.toBeFocused();
});

test('keeps the original IDs readable when the page script is absent', async ({ page }) => {
   await install(page, false);
   await page.goto(guide);
   await expect(page.locator('code.guide-entry').first()).toHaveText('fall-of-babylon');
   await expect(page.getByRole('link', { name: 'fall-of-babylon' })).toHaveCount(0);
   await expect(page.locator('.guide-chip')).toHaveCount(0);
   await expect(page.locator('.guide-total')).toHaveCount(0);
   await expect(page.getByRole('link', { name: 'Sezione B' })).toHaveAttribute('href', '#guide-section-B');
});
