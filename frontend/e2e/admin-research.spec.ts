import { readFile } from 'node:fs/promises';

import { expect, test, type Page } from '@playwright/test';

const admin = '/api/admin/research';
const source = new URL('../../crates/bibliamap-submissions/src/admin/', import.meta.url);
const row = (id: string, entry: string | null, name: string, status = 'pending', needsCheck = false) => ({
   id, entry, name: { en: name }, status, needsCheck, firstRef: [[1001001, 1001002]],
   otherRefs: [], kind: null, what: null, entryKind: entry?.startsWith('article:') ? 'article' : 'person',
});
const htmlName = '<img src=x onerror="alert(1)">';
const abel = row('abel', 'abel', 'Abel', 'pending', true);
const fixture = {
   lists: [
      {
         list: 'people', counts: { entries: 2, entriesChecked: 1, todo: 2 },
         items: [ abel, row('abel-also', 'abel', 'Abel (second row)'), row('sarah', 'sarah', 'Sarah', 'checked'),
            row('missing', null, 'Still missing', 'todo'), row('literal', null, htmlName, 'todo') ],
      },
      {
         list: 'prayers', counts: { entries: 2, entriesChecked: 0, todo: 0 },
         items: [ abel, row('note', 'article:note', 'Research note') ],
      },
      { list: 'places', counts: { entries: 0, entriesChecked: 0, todo: 0 }, items: [] },
   ],
   counts: { entries: 3, entriesChecked: 1, todo: 2 },
};

// Run the real admin markup, stylesheet and script in the frontend's existing browser jobs.
// The Rust router tests separately cover DB writes, authentication, CSP and the page wrapper.
async function install(page: Page, checklists = fixture) {
   const read = (file: string) => readFile(new URL(file, source), 'utf8');
   const [ html, js, css, checklist ] = await Promise.all([
      read('research.html'), read('research.js'), read('admin.css'), read('checklist.js'),
   ]);
   const ids = new Set([ 'sarah', 'unknown', 'article:note' ]);
   const forgotten: string[][] = [];
   const names: string[] = [];
   let by = '';
   let rejectMark: Promise<void> | undefined;
   await page.route(`**${admin}`, route => route.fulfill({
      contentType: 'text/html; charset=utf-8',
      headers: { 'content-security-policy': "default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'self'; base-uri 'none'" },
      body: `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">
         <link rel="stylesheet" href="/api/admin/admin.css"><script type="module" src="${admin}.js"></script>
         <main id="research" data-csrf="test-csrf" data-by="${by}" class="page page--list">${html}</main>`,
   }));
   await page.route('**/api/admin/admin.css', route => route.fulfill({ contentType: 'text/css', body: css }));
   await page.route(`**${admin}.js`, route => route.fulfill({ contentType: 'text/javascript; charset=utf-8', body: js }));
   await page.route('**/api/admin/checklist.js', route => route.fulfill({ contentType: 'text/javascript', body: checklist }));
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
   await expect(people).toContainText('2 still to research');
   const emptyKind = summary.getByRole('row', { name: /Places/ });
   await expect(emptyKind).toContainText('—');
   await expect(emptyKind.locator('progress')).toHaveCount(0);
   await expect(total).toContainText('2 / 3');
   await expect.poll(() => server.forgotten).toEqual([[ 'sarah' ]]);
   const sarah = page.getByRole('checkbox', { name: 'Sarah', exact: true });
   await expect(sarah).toBeChecked();
   await expect(sarah).toBeDisabled();
   await expect(sarah).toHaveCSS('border-top-style', 'dashed');
   await expect(page.getByRole('listitem').filter({ has: sarah }).locator('.chip--published')).toHaveText('Checked in data');
   await expect(page.getByRole('checkbox', { name: 'Still missing' })).toBeDisabled();
   await expect(page.getByText(/Genesis 1:1–2/).first()).toBeVisible();
   const literal = page.getByRole('listitem').filter({ hasText: htmlName });
   await expect(literal.getByText(htmlName, { exact: true })).toBeVisible();
   await expect(literal.locator('img')).toHaveCount(0);

   const mark = page.getByRole('checkbox', { name: 'Abel', exact: true });
   await mark.focus();
   await mark.press('Space');
   await expect(mark).toBeFocused();
   await expect(page.getByRole('listitem').filter({ has: mark }).locator('.chip--accepted')).toHaveText('Ticked');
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
   const search = page.getByLabel('Search by name or ID');
   await search.fill('Sarah');
   release();
   await expect(page.locator('#research-tick-error')).toBeVisible();
   await expect(page.locator('#research-tick-error')).toContainText('Could not save the tick for Abel');
   await search.clear();
   await expect(page.locator('#research-tick-error')).toBeHidden();
   await expect(mark).toBeChecked();
   await expect(people).toContainText('2 / 2');

   await page.getByRole('combobox', { name: 'List', exact: true }).selectOption('prayers');
   await expect(page.getByRole('checkbox', { name: 'Abel', exact: true })).toBeChecked();
   const reviewer = page.getByLabel('Reviewer name');
   const exportButton = page.getByRole('button', { name: 'Download 2 ticks' });
   for (const [ value, error ] of [
      [ '', 'Enter a reviewer name of 1–80 characters.' ],
      [ '   ', 'Enter a reviewer name of 1–80 characters.' ],
      [ 'Name\u202e', 'Use a reviewer name without control or bidirectional formatting characters.' ],
   ]) {
      await reviewer.fill(value);
      await exportButton.click();
      await expect(page.locator('#research-export-error')).toHaveText(error);
      await expect(reviewer).toBeFocused();
   }
   expect(server.names).toEqual([]);
   await reviewer.fill('  Gábriel F.  ');
   const downloadPromise = page.waitForEvent('download');
   await exportButton.click();
   const download = await downloadPromise;
   expect(download.suggestedFilename()).toBe('review-marks.json');
   const marks = JSON.parse(await readFile(await download.path(), 'utf8'));
   expect(marks).toEqual({
      format: 'bibliamap-review-marks', version: 1, by: 'Gábriel F.',
      date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      checked: [ 'abel', 'article:note' ], unchecked: [],
   });
   expect(server.names).toEqual([ 'Gábriel F.' ]);
   await expect(page.locator('#research-export-ok')).toHaveText('Downloaded review-marks.json with 2 ticks.');
   await page.reload();
   await expect(page.getByLabel('Reviewer name')).toHaveValue('Gábriel F.');
});

test('appends rows across filtered results, keeps filters reachable and clears an empty result', async ({ page }) => {
   const items = Array.from({ length: 2900 }, (_, i) =>
      row(`person-${i}`, `person-${i}`, `Person ${i} ${i < 450 ? 'Shared batch ' : ''}${'LongUnbrokenName'.repeat(10)}`, 'pending', i === 2899));
   const counts = { entries: items.length, entriesChecked: 0, todo: 0 };
   await install(page, { lists: [{ list: 'people', items, counts }], counts });
   await page.goto(admin);
   const rows = page.getByRole('list', { name: 'Entries' }).getByRole('listitem');
   const range = page.locator('#research-range');
   const showMore = page.getByRole('button', { name: 'Show more' });
   await expect(rows).toHaveCount(200);
   await expect(range).toHaveText('200 of 2,900 rows shown');
   const first = await rows.first().elementHandle();
   await rows.nth(150).scrollIntoViewIfNeeded();
   // The filter bar sticks on wide screens; on phones it scrolls away so it does not take a quarter of the screen.
   const phone = (page.viewportSize()?.width ?? 0) < 768;
   await expect.poll(() => page.locator('.research-filters').evaluate(el => getComputedStyle(el).position))
      .toBe(phone ? 'static' : 'sticky');
   if (!phone) {
      await expect.poll(() => page.locator('.research-filters').evaluate(el => el.getBoundingClientRect().top))
         .toBeCloseTo(0);
   }
   await showMore.click();
   await expect(rows).toHaveCount(400);
   await expect(range).toHaveText('400 of 2,900 rows shown');
   await expect(range).toBeFocused();
   expect(await first!.evaluate(node => node === document.querySelector('#research-rows > li'))).toBe(true);
   const search = page.getByLabel('Search by name or ID');
   await search.fill('Shared batch');
   await expect(range).toHaveText('200 of 450 rows shown');
   await showMore.click();
   await expect(range).toHaveText('400 of 450 rows shown');
   await showMore.click();
   await expect(range).toHaveText('450 of 450 rows shown');
   await expect(showMore).toBeHidden();
   await search.fill('person-2899');
   await page.getByLabel('Needs check only').check();
   await expect(rows).toHaveCount(1);
   await expect(range).toHaveText('1 of 1 row shown');
   await expect(rows.first()).toContainText('Person 2899');
   expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
   await page.getByRole('combobox', { name: 'Status', exact: true }).selectOption('checked');
   await expect(rows).toHaveCount(0);
   await expect(page.getByText('No entries match these filters.')).toBeVisible();
   await page.getByRole('button', { name: 'Clear filters' }).click();
   await expect(search).toBeFocused();
   await expect(range).toHaveText('200 of 2,900 rows shown');
   await rows.first().getByRole('checkbox').check();
   await expect(page.getByRole('row', { name: /^People/ })).toContainText('<0.1%');
});

test('puts the Italian name first, finds an entry by either name and links it to its sources', async ({ page }) => {
   const named = (id: string, en: string, it: string) => ({ ...row(id, id, en), name: { en, it } });
   const items = [ named('nebuchadnezzar', 'Nebuchadnezzar', 'Nabucodonosor'), named('irad', 'Irad', 'Irad'),
      named('noah', 'Noah', 'Noè'), named('queen', 'The queen of Egypt', 'La regina d’Egitto'), row('debir', null, 'Debir', 'todo') ];
   const counts = { entries: 4, entriesChecked: 0, todo: 1 };
   await install(page, { lists: [{ list: 'people', items, counts }], counts });
   await page.goto(admin);
   const rows = page.getByRole('list', { name: 'Entries' }).getByRole('listitem');
   const names = rows.locator('.research-name');
   await expect(names).toHaveText([ 'Nabucodonosor · Nebuchadnezzar', 'Irad', 'Noè · Noah', 'La regina d’Egitto · The queen of Egypt', 'Debir' ]);
   await expect(page.getByRole('checkbox', { name: 'Nabucodonosor (Nebuchadnezzar)' })).toBeEnabled();
   const link = page.getByRole('link', { name: 'Sources for Nabucodonosor (Nebuchadnezzar)' });
   await expect(link).toHaveAttribute('href', '/timeline/regions?sel=nebuchadnezzar#entry');
   await expect(link).toHaveAttribute('target', '_blank');
   await expect(rows.last().getByRole('link')).toHaveCount(0);
   const search = page.getByLabel('Search by name or ID');
   for (const [ query, name ] of [ [ 'nabuco', 'Nabucodonosor' ], [ 'NEBUCHAD', 'Nabucodonosor' ], [ 'noe', 'Noè' ], [ "d'egitto", 'La regina' ] ]) {
      await search.fill(query);
      await expect(names).toHaveCount(1);
      await expect(names).toContainText(name);
   }
});

test('each kind of entry opens on the site at its own sources', async ({ page }) => {
   // Twelve pages, each with its data: on a busy machine one alone can take longer than an ordinary check may wait.
   test.setTimeout(240_000);
   const lists = JSON.parse(await readFile(new URL('../public/generated/timeline/checklists.json', import.meta.url), 'utf8')) as {
      lists: Array<{ list: string; items: Array<ReturnType<typeof row>> }>;
   };
   // No row of the real lists is about a chapter yet, but one may be.
   lists.lists[0].items.push({ ...row('a-prayer', 'daniel-9', 'A prayer'), entryKind: 'chapter' });
   await install(page, lists as never);
   await page.goto(admin);
   const links = new Map<string, string>();
   for (const { list, items } of lists.lists) {
      for (const item of items) {
         if (!item.entry || links.has(item.entryKind)) continue;
         await page.getByRole('combobox', { name: 'List', exact: true }).selectOption(list);
         await page.getByLabel('Search by name or ID').fill(item.entry);
         links.set(item.entryKind, (await page.locator(`[data-entry="${item.entry}"] .research-link`).first().getAttribute('href'))!);
      }
   }
   expect([ ...links.keys() ].sort()).toEqual([ 'article', 'chapter', 'event', 'fulfilment', 'group', 'journey', 'lineage', 'person', 'place', 'prophecy', 'region', 'territory' ]);
   for (const [ kind, href ] of links) {
      await test.step(kind, async () => {
         await page.goto(href);
         if (kind === 'article') return expect(page.getByRole('heading', { level: 1 })).toBeInViewport();
         // The panel with the sources starts the screen (or the page ends with it), it holds the focus, and the address
         // is clean again.
         await expect.poll(() => page.evaluate(() => [ ...document.querySelectorAll('.tl-card-panel') ].filter(panel => {
            const { top } = panel.getBoundingClientRect(), end = document.documentElement.scrollHeight - innerHeight - scrollY < 2;
            return top > -1 && (top < 120 || end && top < innerHeight) && panel.querySelector('.tl-sources, .tl-entry');
         }).length), { timeout: 20_000 }).toBe(1);
         expect(await page.evaluate(() => !!document.activeElement!.closest('.tl-card-panel'))).toBe(true);
         expect(new URL(page.url()).hash).toBe('');
      });
   }
});

test('disables empty downloads and lets the owner remove an unknown tick', async ({ page }) => {
   const server = await install(page);
   server.ids.delete('article:note');
   await page.goto(admin);
   await expect(page.getByRole('button', { name: 'Download ticks', exact: true })).toBeDisabled();
   await expect(page.getByText('No ticks to download yet.')).toBeVisible();
   const summary = page.getByText('Unknown ticks (1)', { exact: true });
   await summary.click();
   await expect(page.locator('#research-unknown-ids code')).toHaveText('unknown');
   await page.getByRole('button', { name: 'Remove unknown tick unknown' }).click();
   await expect(summary).toBeHidden();
   expect(server.ids.has('unknown')).toBe(false);
   await expect.poll(() => server.forgotten).toContainEqual([ 'unknown' ]);
});
