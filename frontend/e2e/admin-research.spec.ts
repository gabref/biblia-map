import { readFile } from 'node:fs/promises';

import { expect, test, type Page } from '@playwright/test';

const admin = '/api/admin/research';
const source = new URL('../../crates/bibliamap-submissions/src/admin/', import.meta.url);
const row = (id: string, entry: string | null, name: string, status = 'pending', needsCheck = false) => ({
   id, entry, name: { en: name }, status, needsCheck, firstRef: [[1001001, 1001002]],
   otherRefs: [], kind: null, what: null, entryKind: entry?.startsWith('article:') ? 'article' : 'person',
});
const abel = row('abel', 'abel', 'Abel', 'pending', true);
const fixture = {
   lists: [
      {
         list: 'people', counts: { entries: 2, entriesChecked: 1, todo: 1 },
         items: [ abel, row('abel-also', 'abel', 'Abel (second row)'), row('sarah', 'sarah', 'Sarah', 'checked'),
            row('missing', null, 'Still missing', 'todo') ],
      },
      {
         list: 'prayers', counts: { entries: 2, entriesChecked: 0, todo: 0 },
         items: [ abel, row('note', 'article:note', 'Research note') ],
      },
   ],
   counts: { entries: 3, entriesChecked: 1, todo: 1 },
};

// Run the real admin markup, stylesheet and script in the frontend's existing browser jobs.
// The Rust router tests separately cover DB writes, authentication, CSP and the page wrapper.
async function install(page: Page, checklists = fixture) {
   const read = (file: string) => readFile(new URL(file, source), 'utf8');
   const [ html, js, css ] = await Promise.all([ read('research.html'), read('research.js'), read('admin.css') ]);
   const ids = new Set([ 'sarah', 'unknown', 'article:note' ]);
   const forgotten: string[][] = [];
   const names: string[] = [];
   let by = '';
   let rejectMark: Promise<void> | undefined;
   await page.route(`**${admin}`, route => route.fulfill({
      contentType: 'text/html; charset=utf-8',
      headers: { 'content-security-policy': "default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'self'; base-uri 'none'" },
      body: `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">
         <link rel="stylesheet" href="/api/admin/admin.css"><script defer src="${admin}.js"></script>
         <main id="research" data-csrf="test-csrf" data-by="${by}" class="page">${html}</main>`,
   }));
   await page.route('**/api/admin/admin.css', route => route.fulfill({ contentType: 'text/css', body: css }));
   await page.route(`**${admin}.js`, route => route.fulfill({ contentType: 'text/javascript; charset=utf-8', body: js }));
   await page.route('**/generated/timeline/checklists.json*', route => route.fulfill({ json: checklists }));
   await page.route(`**${admin}/**`, async route => {
      const req = route.request();
      const action = new URL(req.url()).pathname.split('/').at(-1);
      if (req.method() === 'GET') return route.fulfill({ json: { ids: [...ids], by } });
      expect(req.headers()['x-csrf']).toBe('test-csrf');
      const body = req.postDataJSON();
      if (action === 'marks') {
         if (rejectMark) {
            await rejectMark;
            rejectMark = undefined;
            return route.fulfill({ status: 403 });
         }
         if (body.on) ids.add(body.id);
         else ids.delete(body.id);
      } else if (action === 'forget') {
         forgotten.push(body.ids);
         for (const id of body.ids) ids.delete(id);
      } else if (action === 'by') {
         names.push(body.by);
         by = body.by;
      }
      return route.fulfill({ status: 204 });
   });
   return { ids, forgotten, names, rejectNextMark: (until: Promise<void>) => { rejectMark = until; } };
}

test('joins ticks, deduplicates entries, forgets shipped ticks and exports saved pending ids', async ({ page }) => {
   const server = await install(page);
   await page.goto(admin);
   const summary = page.getByRole('table', { name: 'Verification progress' });
   const people = summary.getByRole('row').filter({ hasText: 'People' });
   const total = summary.getByRole('row').filter({ hasText: 'Total' });
   await expect(people).toContainText('1 / 2');
   await expect(people).toContainText('50.0%');
   await expect(people).toContainText('1 still to research');
   await expect(total).toContainText('2 / 3');
   await expect.poll(() => server.forgotten).toEqual([[ 'sarah' ]]);
   const sarah = page.getByRole('checkbox', { name: 'Sarah', exact: true });
   await expect(sarah).toBeChecked();
   await expect(sarah).toBeDisabled();
   await expect(page.getByRole('checkbox', { name: 'Still missing' })).toBeDisabled();
   await expect(page.getByText('Genesis 1:1–2').first()).toBeVisible();

   const mark = page.getByRole('checkbox', { name: 'Abel', exact: true });
   await mark.focus();
   await mark.press('Space');
   await expect(mark).toBeFocused();
   await expect(page.getByRole('checkbox', { name: 'Abel (second row)' })).toBeChecked();
   await expect(people).toContainText('2 / 2');
   await expect(total).toContainText('3 / 3');
   await expect.poll(() => server.ids.has('abel')).toBe(true);
   await expect(mark).toBeEnabled();

   let release!: () => void;
   server.rejectNextMark(new Promise(resolve => { release = resolve; }));
   await mark.press('Space');
   await expect(mark).not.toBeChecked();
   await expect(people).toContainText('1 / 2');
   release();
   await expect(page.getByText(/could not save the tick/i).first()).toBeVisible();
   await expect(mark).toBeChecked();
   await expect(people).toContainText('2 / 2');

   await page.getByRole('combobox', { name: 'List', exact: true }).selectOption('prayers');
   await expect(page.getByRole('checkbox', { name: 'Abel', exact: true })).toBeChecked();
   await page.getByLabel('Reviewer name').fill('  Gábriel F.  ');
   const downloadPromise = page.waitForEvent('download');
   await page.getByRole('button', { name: 'Download ticks' }).click();
   const download = await downloadPromise;
   expect(download.suggestedFilename()).toBe('review-marks.json');
   const marks = JSON.parse(await readFile(await download.path(), 'utf8'));
   expect(marks).toEqual({
      format: 'bibliamap-review-marks', version: 1, by: 'Gábriel F.',
      date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      checked: [ 'abel', 'article:note' ], unchecked: [],
   });
   expect(server.names).toEqual([ 'Gábriel F.' ]);
   await page.reload();
   await expect(page.getByLabel('Reviewer name')).toHaveValue('Gábriel F.');
});

test('renders at most 200 rows and filters across the full list without page overflow', async ({ page }) => {
   const items = Array.from({ length: 2900 }, (_, i) =>
      row(`person-${i}`, `person-${i}`, `Person ${i} ${'LongUnbrokenName'.repeat(10)}`, 'pending', i === 2899));
   const counts = { entries: items.length, entriesChecked: 0, todo: 0 };
   await install(page, { lists: [{ list: 'people', items, counts }], counts });
   await page.goto(admin);
   const rows = page.getByRole('list', { name: 'Entries' }).getByRole('listitem');
   await expect(rows).toHaveCount(200);
   await page.getByRole('button', { name: 'Show more' }).click();
   await expect(rows).toHaveCount(200);
   await expect(rows.first()).toContainText('Person 200');
   await page.getByLabel('Search by name or ID').fill('person-2899');
   await page.getByLabel('Needs check only').check();
   await expect(rows).toHaveCount(1);
   await expect(rows.first()).toContainText('Person 2899');
   expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
   await page.getByRole('combobox', { name: 'Status', exact: true }).selectOption('checked');
   await expect(rows).toHaveCount(0);
});
