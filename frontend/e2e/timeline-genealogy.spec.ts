import { expect, test, type Locator, type Page } from '@playwright/test';
import { gotoReady, isMobileProject } from './support';
import { serveTimelineFixture } from './timelineFixture';

test.beforeEach(async ({ page }) => serveTimelineFixture(page));

test('plain wheel zooms at the pointer without scrolling, and Whole tree restores fit', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   await gotoReady(page, '/timeline/genealogy?sel=paul');
   const chart = page.getByRole('group', { name: /Family tree for Paul/ });
   const zoom = page.locator('.gen-zoom');
   const whole = page.getByRole('button', { name: 'Whole tree' });
   await whole.click();
   const fit = await zoom.innerText();
   await chart.hover();
   const scroll = await page.evaluate(() => window.scrollY);
   await page.mouse.wheel(0, 160);
   await expect.poll(async () => parseInt(await zoom.innerText())).toBeLessThan(parseInt(fit));
   expect(await page.evaluate(() => window.scrollY)).toBe(scroll);
   await whole.click();
   await expect(zoom).toHaveText(fit);
});

test('both horizontal arrow keys pan the focused canvas', async ({ page }) => {
   await gotoReady(page, '/timeline/genealogy?sel=paul');
   const canvas = page.getByRole('region', { name: 'Family tree', exact: true });
   const layer = canvas.locator('svg > g');
   const zoomIn = page.getByRole('button', { name: 'Zoom in' });
   await page.getByRole('button', { name: 'Whole tree' }).click();
   await zoomIn.click();
   await zoomIn.click();
   await zoomIn.click();
   await canvas.focus();
   const start = await layer.getAttribute('transform');
   await canvas.press('ArrowLeft');
   await expect(layer).not.toHaveAttribute('transform', start!);
   await canvas.press('ArrowRight');
   await expect(layer).toHaveAttribute('transform', start!);
});

test('phone: the tree fits the screen, opens on the selected person, and a tap opens the selection sheet', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   await gotoReady(page, '/timeline/genealogy?sel=paul');
   const canvas = page.getByRole('region', { name: 'Family tree', exact: true });
   await canvas.scrollIntoViewIfNeeded();
   const screen = page.viewportSize()!;
   // The drawing takes the height between the top bar and the tab bar (review #11), full bleed with the tools in a
   // column of their own on its right: scrolled to it, it fills the space between the bars and no tool covers a name.
   const bars = await page.evaluate(() => ['--topbar-h', '--tabbar-h'].map(name => {
      const probe = document.body.appendChild(document.createElement('div'));
      probe.style.height = `var(${name})`;
      const height = probe.getBoundingClientRect().height;
      probe.remove();
      return height;
   }));
   await canvas.evaluate((el, top) => window.scrollBy({ top: el.getBoundingClientRect().top - top, behavior: 'instant' }), bars[0]);
   const box = (await canvas.boundingBox())!;
   expect(box.height).toBeGreaterThanOrEqual(screen.height - bars[0] - bars[1] - 4);
   expect(box.height).toBeLessThanOrEqual(screen.height - bars[0] - bars[1]);
   expect(box.y).toBeGreaterThanOrEqual(bars[0] - 1);
   expect(box.y + box.height).toBeLessThanOrEqual(screen.height - bars[1] + 1);
   const well = (await page.locator('.gen-well').boundingBox())!;
   expect(box.x).toBe(0);
   expect(well.width).toBe(screen.width);
   const halo = (await page.locator('.gen-halo').boundingBox())!;
   const [ x, y ] = [ halo.x + halo.width / 2 - box.x, halo.y + halo.height / 2 - box.y ];
   expect(x).toBeGreaterThan(box.width / 3);
   expect(x).toBeLessThan(box.width * 2 / 3);
   expect(y).toBeGreaterThan(box.height / 3);
   expect(y).toBeLessThan(box.height * 2 / 3);
   // The tools sit beside the drawing, never over it, 44px each and within its height.
   for (const name of ['Zoom in', 'Zoom out', 'Whole tree', 'Centre on the selected person']) {
      const tool = (await page.getByRole('button', { name, exact: true }).boundingBox())!;
      expect(tool.width).toBeGreaterThanOrEqual(44);
      expect(tool.x).toBeGreaterThanOrEqual(box.x + box.width);
      expect(tool.x + tool.width).toBeLessThanOrEqual(screen.width);
      expect(tool.y + tool.height).toBeLessThanOrEqual(box.y + box.height);
   }

   await page.locator('.gen-person text', { hasText: 'Abraham' }).tap();
   const sheet = page.getByRole('dialog', { name: 'Abraham' });
   await expect(sheet).toBeVisible();
   await expect(page).toHaveURL(url => url.searchParams.get('sel') === 'abraham');
   await sheet.getByRole('button', { name: /close/i }).first().click();
   await expect(sheet).toBeHidden();
   await expect(canvas).toBeFocused();
   expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

test('choosing a parent in the side list changes the URL and the family panel', async ({ page }) => {
   await gotoReady(page, '/timeline/genealogy?sel=obed');
   const panel = page.getByRole('region', { name: 'Selected', exact: true });
   await panel.getByRole('button', { name: /Mahlon.*by law/i }).click();
   await expect(page).toHaveURL(url => url.searchParams.get('sel') === 'mahlon');
   await expect(panel.getByRole('heading', { name: 'Mahlon', exact: true })).toBeVisible();
   await expect(panel.getByRole('button', { name: /Obed.*by law/i })).toBeVisible();
});

test('phone: a short touch drag on a name pans the tree and does not select it', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   await gotoReady(page, '/timeline/genealogy?sel=paul');
   const canvas = page.getByRole('region', { name: 'Family tree', exact: true });
   await canvas.scrollIntoViewIfNeeded();
   const name = page.locator('.gen-person text', { hasText: 'Abraham' });
   const at = (await name.boundingBox())!;
   const [ x, y ] = [ Math.round(at.x + at.width / 2), Math.round(at.y + at.height / 2) ];
   const cdp = await page.context().newCDPSession(page);
   await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [ { x, y } ] });
   await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [ { x: x + 4, y } ] });
   await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
   await page.waitForTimeout(400);
   await expect(page.getByRole('dialog', { name: 'Abraham' })).toBeHidden();
   await expect(page).toHaveURL(url => url.searchParams.get('sel') === 'paul');
});

/** Whether a drawn relationship path (not a stub's stem, not a line shown only while dragging) passes through the
 * visible box of its drawing. */
async function crossesBox(path: Locator): Promise<boolean> {
   // Any of the paths matched: a link shown only while dragging (its preview copy, unpainted at rest) or a stub's
   // stem does not count.
   return path.evaluateAll(els => els.some(el => {
      if (el.closest('.gen-stub') || el.matches('.gen-stub-stem, [data-preview-link]')) return false;
      const line = el as SVGGeometryElement, box = line.ownerSVGElement!.getBoundingClientRect(), m = line.getScreenCTM()!;
      for (let at = 0, length = line.getTotalLength(); at <= length; at += 2) {
         const p = line.getPointAtLength(at).matrixTransform(m);
         if (p.x > box.left && p.x < box.right && p.y > box.top && p.y < box.bottom) return true;
      }
      return false;
   }));
}

/**
 * Whether `name`, measured in the page at the size and weight of names like this dot's (highlighted or not), can sit
 * whole neither right of the dot (its 11px gap) inside the box, nor left of it, where another name, a marker or the
 * box's edge is in the way (Codex round 3: the exception's claimed obstruction, verified).
 */
async function nameCannotFit(dot: Locator, name: string): Promise<boolean> {
   return dot.evaluate((el, text) => {
      const svg = (el as SVGGraphicsElement).ownerSVGElement!, box = svg.getBoundingClientRect(), ring = el.getBoundingClientRect();
      const lit = !!el.closest('.gen-lit');
      const like = svg.querySelector(lit ? '.gen-person.gen-lit text' : '.gen-person:not(.gen-lit) text') ??
         svg.querySelector('.gen-person text');
      if (!like) return false;
      const style = getComputedStyle(like), px = like.getBoundingClientRect().height ? Number(like.getAttribute('font-size')) *
         (like as SVGGraphicsElement).getScreenCTM()!.a : 12;
      const context = document.createElement('canvas').getContext('2d')!;
      context.font = `${style.fontWeight} ${px}px ${style.fontFamily}`;
      const width = context.measureText(text).width, x = (ring.left + ring.right) / 2, y = (ring.top + ring.bottom) / 2;
      if (x + 11 + width <= box.right - 2) return false;
      const left = { left: x - 11 - width, right: x - 11, top: y - px / 2, bottom: y + px / 2 };
      if (left.left < box.left + 2) return true;
      return [...svg.querySelectorAll('.gen-person text, .gen-stub text, .gen-pill rect')].some(other => {
         const r = other.getBoundingClientRect();
         return r.right > left.left && r.left < left.right && r.bottom > left.top && r.top < left.bottom;
      });
   }, name);
}

const dotFor = (canvas: Locator, name: string) => canvas.locator('.gen-person').filter({
   has: canvas.page().locator('title').filter({ hasText: new RegExp('^' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$') }),
}).locator('circle').last();

async function scrollTreeSection(canvas: Locator, mobile: boolean) {
   // Scroll the page to the zoom strip or well. Never scroll a dot or the SVG viewport.
   await canvas.page().locator(mobile ? '.gen-well' : '.gen-viewbar').evaluate(el => {
      const header = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--topbar-h')) || 0;
      window.scrollBy({ top: el.getBoundingClientRect().top - header - 8, behavior: 'instant' });
   });
}

async function expectInside(canvas: Locator, item: Locator) {
   await expect(item).toBeInViewport();
   const box = (await canvas.boundingBox())!, dot = (await item.boundingBox())!;
   expect(dot.x).toBeGreaterThanOrEqual(box.x);
   expect(dot.y).toBeGreaterThanOrEqual(box.y);
   expect(dot.x + dot.width).toBeLessThanOrEqual(box.x + box.width);
   expect(dot.y + dot.height).toBeLessThanOrEqual(box.y + box.height);
}

test('the opening box contains both ends of a highlighted line that fits', async ({ page }, testInfo) => {
   await gotoReady(page, '/timeline/genealogy?line=abraham-to-paul');
   const canvas = page.locator('.gen-viewport');
   await expect(canvas.locator('.gen-halo')).toBeAttached();
   await scrollTreeSection(canvas, isMobileProject(testInfo));
   for (const name of ['Abraham', 'Paul']) await expectInside(canvas, dotFor(canvas, name));
   await expectInside(canvas, canvas.locator('.gen-halo'));
   await expect(page.getByRole('button', { name: 'Whole tree' })).toBeInViewport({ ratio: 1 });
   if (!isMobileProject(testInfo)) expect((await canvas.boundingBox())!.height).toBeLessThan(600);
});

test('picking a relative while a line is lit moves neither the tree nor the person’s card', async ({ page }) => {
   await page.unroute('**/generated/timeline/**');
   await gotoReady(page, '/timeline/genealogy?line=judah-to-obed');
   const card = page.locator('.gen-side > .gen-card').first(), line = page.getByRole('heading', { name: /Judah to Obed/ });
   await expect(line).toBeAttached();
   const tops = () => page.evaluate(() => [ '.gen-viewport', '.gen-side > .gen-card' ].map(part =>
      Math.round(document.querySelector(part)!.getBoundingClientRect().top + scrollY)));
   const before = await tops();
   await card.getByRole('button', { name: /^Boaz/ }).click();
   await expect(card.getByRole('heading', { name: 'Boaz' })).toBeAttached();
   await expect(line).toHaveCount(0); // The pick puts the line out, and its card goes.
   expect(await tops()).toEqual(before);
});

test('narrow desktop: the opening box fits between both shell bars', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   await page.setViewportSize({ width: 1024, height: 768 });
   await page.unroute('**/generated/timeline/**');
   await gotoReady(page, '/timeline/genealogy?sel=jesus');
   const canvas = page.locator('.gen-viewport');
   const halo = canvas.locator('.gen-halo');
   await expect(halo).toBeAttached();
   await scrollTreeSection(canvas, false);
   const tabBar = (await page.locator('.nav-list').boundingBox())!;
   const box = (await canvas.boundingBox())!;
   expect(box.y + box.height).toBeLessThanOrEqual(tabBar.y);
   await expectInside(canvas, halo);
   await expect(page.getByRole('button', { name: 'Whole tree' })).toBeInViewport({ ratio: 1 });
});

async function mainOnly(page: Page, mobile: boolean) {
   const toggle = mobile ? page.getByRole('button', { name: /^Filters/ }) : page.getByText('More filters', { exact: false }).first();
   await toggle.click();
   await page.getByRole('button', { name: 'Main only', exact: true }).click();
   if (mobile) await page.getByRole('button', { name: 'Done', exact: true }).click();
   else await toggle.click();
}

// A merged marker needs both paths hidden. Keep these specific regression cases
// independent of which intervening generations now clear the mention threshold.
async function hideInterveningGenerations(page: Page, ids: string[]) {
   await page.route('**/generated/timeline/all/people.json*', async route => {
      const response = await route.fetch();
      const json = await response.json();
      for (const person of json.people) if (ids.includes(person.id)) person.importance = 'minor';
      await route.fulfill({ response, json });
   });
}

test('real data: the two levels filter the tree and keep the selected person’s parents', async ({ page, isMobile }) => {
   await page.unroute('**/generated/timeline/**');
   await gotoReady(page, '/timeline/genealogy?sel=jesus');
   if (isMobile) await page.getByRole('button', { name: /^Filters/ }).click();
   await expect(page.locator('.gen-count')).toHaveText('203 people shown');
   if (isMobile) await page.getByRole('button', { name: 'Done', exact: true }).click();
   await mainOnly(page, isMobile);
   if (isMobile) await page.getByRole('button', { name: /^Filters/ }).click();
   await expect(page.locator('.gen-count')).toHaveText('88 people shown');
   if (isMobile) await page.getByRole('button', { name: 'Done', exact: true }).click();
   for (const id of ['jesus', 'mary-mother-of-jesus', 'joseph-husband-of-mary', 'david']) {
      await expect(page.locator(`.gen-person[data-person="${id}"]`)).toHaveCount(1);
   }
});

for (const [selected, trunk, child, pillLabel, pillName] of [
   ['david', ['Jacob', 'Jesse', 'David'], 'Jesse', '+1', /Boaz → Jesse.*Ruth → Jesse/],
   // (One number for a marker: the people it hides, review #5.)
   ['jesus', ['Zerubbabel', 'Mary', 'Jesus'], 'Zerubbabel', '+2', /Jehoiachin → Zerubbabel.*By blood.*By law/],
] as const) test(`merged generations: ${selected} has aligned labels and side pills at opening zoom`, async ({ page }, testInfo) => {
   await page.unroute('**/generated/timeline/**');
   if (selected === 'david') await hideInterveningGenerations(page,
      ['nahor-son-of-terah', 'bethuel', 'rebekah', 'leah', 'laban', 'rachel']);
   const mobile = isMobileProject(testInfo);
   await gotoReady(page, '/timeline/genealogy?sel=' + selected);
   // The real Main only level hides Shealtiel and keeps both paths to Zerubbabel.
   if (selected === 'jesus') await mainOnly(page, mobile);
   const canvas = page.locator('.gen-viewport');
   await expect(canvas.locator('.gen-halo')).toBeAttached();
   await scrollTreeSection(canvas, mobile);
   await expectInside(canvas, canvas.locator('.gen-halo'));
   await expect(page.getByRole('button', { name: 'Whole tree' })).toBeInViewport({ ratio: 1 });
   if (!mobile) {
      const box = (await canvas.boundingBox())!;
      expect(box.height).toBeLessThanOrEqual(Math.min(872, page.viewportSize()!.height - 144));
      expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize()!.height);
   }
   const xs = await Promise.all(trunk.map(async name => Number(await dotFor(canvas, name).getAttribute('cx'))));
   expect(new Set(xs).size).toBe(1);
   const halo = (await canvas.locator('.gen-halo').boundingBox())!;
   const frame = (await canvas.boundingBox())!;
   const sides = await canvas.locator('.gen-person circle:last-of-type').evaluateAll((dots, { frame, trunkX }) => {
      const centers = dots.map(dot => {
         const box = dot.getBoundingClientRect();
         return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      }).filter(dot => dot.x > frame.x && dot.x < frame.x + frame.width && dot.y > frame.y && dot.y < frame.y + frame.height);
      return [centers.some(dot => dot.x < trunkX - 1), centers.some(dot => dot.x > trunkX + 1)];
   }, { frame, trunkX: halo.x + halo.width / 2 });
   expect(sides).toEqual([true, true]);
   const x = Number(await dotFor(canvas, child).getAttribute('cx'));
   const y = Number(await dotFor(canvas, child).getAttribute('cy'));
   const pill = canvas.getByRole('button', { name: pillName });
   await expect(pill.locator('text')).toHaveText(pillLabel);
   await expect(pill).toHaveAccessibleName(pillName);
   expect(Number(await pill.locator('text').getAttribute('x'))).toBeCloseTo(x);
   expect(Number(await pill.locator('text').getAttribute('y'))).toBeCloseTo(y - 14);
   if (selected === 'david') {
      for (const [parent, child] of [['Isaac', 'Jacob'], ['Jacob', 'Judah']]) {
         const parentY = Number(await dotFor(canvas, parent).getAttribute('cy'));
         const childY = Number(await dotFor(canvas, child).getAttribute('cy'));
         const side = canvas.getByRole('button', { name: new RegExp(`Terah → ${child}.*via Nahor.*via Haran`) }).locator('rect');
         const left = Number(await side.getAttribute('x'));
         expect(left + Number(await side.getAttribute('width'))).toBeLessThan(x);
         const top = Number(await side.getAttribute('y'));
         expect(top).toBeGreaterThan(parentY);
         expect(top + Number(await side.getAttribute('height'))).toBeLessThan(childY);
      }
   }
   const labels = await canvas.locator('.gen-person.gen-lit').evaluateAll(nodes => nodes.map(node => {
      const dot = node.querySelector('circle:last-of-type')?.getBoundingClientRect();
      const box = node.closest('.gen-viewport')!.getBoundingClientRect();
      const text = node.querySelector('text'), bounds = text?.getBoundingClientRect();
      return { title: node.querySelector('title')?.textContent, label: text?.textContent,
         clipped: !!bounds && (bounds.x < box.x - 1 || bounds.right > box.right + 1),
         inBox: !!dot && dot.x >= box.x && dot.y >= box.y && dot.right <= box.right && dot.bottom <= box.bottom };
   }).filter(node => node.inBox));
   expect(labels.length).toBeGreaterThan(5);
   expect(labels.filter(node => !node.label || node.clipped).map(node => node.title)).toEqual([]);
   if (selected === 'jesus') expect(labels.some(node => node.title !== node.label)).toBe(true);
});

test('phone: a marker’s card is measured and stays whole on screen, above the tab bar', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   await page.unroute('**/generated/timeline/**');
   await gotoReady(page, '/timeline/genealogy?sel=jesus');
   const canvas = page.locator('.gen-viewport');
   await expect(canvas.locator('.gen-halo')).toBeAttached();
   await mainOnly(page, isMobileProject(testInfo));
   await scrollTreeSection(canvas, true);
   // Zerubbabel's "+2" near the foot of the tree: no room under it, so the card opens above it (design I5).
   const marker = canvas.getByRole('button', { name: /Jehoiachin → Zerubbabel.*By blood.*By law/ });
   await marker.dispatchEvent('click');
   const card = page.getByRole('dialog', { name: 'Hidden generations above Zerubbabel' });
   await expect(card).toBeVisible();
   const [box, pill, bar, head] = await Promise.all([card.boundingBox(), marker.boundingBox(), page.locator('.sidebar .nav-list').boundingBox(),
      page.locator('.sidebar').evaluate(el => { const r = el.getBoundingClientRect(); return r.height < innerHeight / 2 ? Math.max(0, r.bottom) : 0; })]);
   // Below the sticky top bar too (Codex round 2).
   expect(box!.y).toBeGreaterThanOrEqual(head);
   expect(box!.y + box!.height).toBeLessThanOrEqual(bar!.y);
   expect(box!.y + box!.height).toBeLessThanOrEqual(pill!.y);
   // Each action names its run.
   await expect(card.getByRole('button', { name: /^Show Jehoiachin → Zerubbabel .*By blood/ })).toHaveCount(1);
});

test('held stubs and markers stop accepting input during a zoom burst', async ({ page }, testInfo) => {
   await page.unroute('**/generated/timeline/**');
   await gotoReady(page, '/timeline/genealogy?sel=jesus');
   const canvas = page.locator('.gen-viewport');
   await expect(canvas.locator('.gen-stub-hit').first()).toBeAttached();
   await page.evaluate(() => document.fonts.ready);
   await page.clock.install({ time: 1000 });
   await page.clock.pauseAt(2000);
   // Return to the cached opening, then zoom straight through to overview without moving keyboard focus.
   const out = page.getByRole('button', { name: 'Zoom out', exact: true });
   await page.getByRole('button', { name: 'Zoom in', exact: true }).dispatchEvent('click');
   await out.dispatchEvent('click');
   const marker = canvas.locator('.gen-pill[tabindex="0"]').first();
   const id = await marker.getAttribute('data-marker');
   await marker.focus();
   await expect(marker).toBeFocused();
   for (let i = 0; i < 3; i++) await out.dispatchEvent('click');
   await expect(canvas).toHaveAttribute('data-settling');
   await expect(canvas.locator('.gen-stub-hit, .gen-pill-hit, .gen-pill[tabindex="0"]')).toHaveCount(0);
   for (const selector of ['.gen-stub', '.gen-pill']) await expect(canvas.locator(selector).first()).toHaveCSS('pointer-events', 'none');
   await page.clock.runFor(200);
   await expect(canvas).not.toHaveAttribute('data-settling');
   if (isMobileProject(testInfo)) {
      await expect(canvas.locator(`[data-marker="${id}"]`)).toBeFocused();
   } else {
      await expect(canvas.locator('.gen-pill')).toHaveCount(0);
      await expect(canvas).toBeFocused();
   }
});

test('a single zoom step returns focus to the canvas when the focused marker disappears', async ({ page, isMobile }) => {
   test.skip(isMobile); // Desktop hides the markers at 51%.
   await page.unroute('**/generated/timeline/**');
   await gotoReady(page, '/timeline/genealogy?sel=jesus');
   const canvas = page.locator('.gen-viewport');
   await expect(canvas.locator('.gen-halo')).toBeAttached();
   await page.evaluate(() => document.fonts.ready);
   await page.clock.install({ time: 1000 });
   await page.clock.pauseAt(2000);
   const out = page.getByRole('button', { name: 'Zoom out', exact: true });
   for (let step = 0; step < 2; step++) {
      await out.dispatchEvent('click');
      await page.clock.runFor(250);
   }
   const marker = canvas.locator('.gen-pill[tabindex="0"]').first();
   await marker.focus();
   await expect(marker).toBeFocused();
   await out.dispatchEvent('click');
   await expect(canvas).not.toHaveAttribute('data-settling');
   await expect(canvas.locator('.gen-pill')).toHaveCount(0);
   await expect(canvas).toBeFocused();
});

test('zoom settlement restores the same marker and respects focus moved outside the drawing', async ({ page }) => {
   await page.unroute('**/generated/timeline/**');
   await gotoReady(page, '/timeline/genealogy?sel=jesus');
   const canvas = page.locator('.gen-viewport');
   const out = page.getByRole('button', { name: 'Zoom out', exact: true });
   await page.evaluate(() => document.fonts.ready);
   await page.clock.install({ time: 1000 });
   await page.clock.pauseAt(2000);
   await out.dispatchEvent('click');
   const marker = canvas.locator('.gen-pill[tabindex="0"]').first();
   const id = await marker.getAttribute('data-marker');
   await marker.focus();
   await out.dispatchEvent('click');
   await expect(canvas).toHaveAttribute('data-settling');
   await page.clock.runFor(200);
   await expect(canvas.locator(`[data-marker="${id}"]`)).toBeFocused();

   // Back through both cached steps, then burst into a previously unseen larger scale.
   const zoomIn = page.getByRole('button', { name: 'Zoom in', exact: true });
   await zoomIn.dispatchEvent('click');
   await zoomIn.dispatchEvent('click');
   await canvas.locator('.gen-pill[tabindex="0"]').first().focus();
   await zoomIn.dispatchEvent('click');
   await expect(canvas).toHaveAttribute('data-settling');
   await out.focus();
   await page.clock.runFor(200);
   await expect(out).toBeFocused();
});

test('a marker’s card opened with Enter gives its first action the focus once it is shown', async ({ page }, testInfo) => {
   await page.unroute('**/generated/timeline/**');
   await gotoReady(page, '/timeline/genealogy?sel=jesus');
   const canvas = page.locator('.gen-viewport');
   await expect(canvas.locator('.gen-halo')).toBeAttached();
   await mainOnly(page, isMobileProject(testInfo));
   await scrollTreeSection(canvas, isMobileProject(testInfo));
   const marker = canvas.getByRole('button', { name: /Jehoiachin → Zerubbabel.*By blood.*By law/ });
   await marker.focus();
   await page.keyboard.press('Enter');
   const card = page.getByRole('dialog', { name: 'Hidden generations above Zerubbabel' });
   await expect(card).toBeVisible();
   // (Codex round 2 #5: the card is hidden until placed, and a hidden button cannot take the focus.)
   await expect(card.getByRole('button', { name: /^Show Jehoiachin → Zerubbabel .*By blood/ })).toBeFocused();
   await page.keyboard.press('Escape');
   await expect(card).toBeHidden();
   await expect(marker).toBeFocused();
});

test('real data: a highlighted parent stub picks the far person like their dot', async ({ page }, testInfo) => {
   await page.unroute('**/generated/timeline/**');
   // In David's opening Rahab is above Boaz, outside the visible box.
   await gotoReady(page, '/timeline/genealogy?sel=david');
   const canvas = page.locator('.gen-viewport');
   await expect(canvas.locator('.gen-halo')).toBeAttached();
   const mobile = isMobileProject(testInfo);
   await scrollTreeSection(canvas, mobile);
   const stub = canvas.locator('.gen-stub.gen-lit').filter({
      has: page.locator('path[data-from="boaz"][data-to="rahab"]'),
   });
   await expect(stub).toHaveAccessibleName('Mother of Boaz: Rahab');
   await expect(stub.locator('title')).toHaveText('Mother of Boaz: Rahab');
   // Rahab is one lane to the left and above Boaz.
   await expect(stub.locator('text')).toHaveText('↖ Rahab');
   await expect(stub).toHaveAttribute('tabindex', '-1');
   await expect(stub.locator('text')).toHaveCSS('font-style', 'italic');
   const targets = await canvas.locator('.gen-stub-hit').evaluateAll(nodes =>
      nodes.map(el => el.getBoundingClientRect().height));
   expect(Math.min(...targets)).toBeGreaterThanOrEqual((mobile ? 44 : 24) - 0.1);
   if (mobile) await stub.locator('text').tap();
   else await stub.press('Enter');
   await expect(page).toHaveURL(url => url.searchParams.get('sel') === 'rahab');
   await expect(dotFor(canvas, 'Rahab').locator('..').locator('.gen-halo')).toBeAttached();
   await expect(canvas).toBeFocused();
});

test('real data: Boaz’s marriage stub names and selects Ruth', async ({ page }, testInfo) => {
   await page.unroute('**/generated/timeline/**');
   await gotoReady(page, '/timeline/genealogy?sel=moses');
   const canvas = page.locator('.gen-viewport');
   await expect(canvas.locator('.gen-halo')).toBeAttached();
   const mobile = isMobileProject(testInfo);
   if (mobile) await mainOnly(page, true);
   await scrollTreeSection(canvas, mobile);
   if (mobile) {
      // Make room for the continuation on the left while Ruth is still beyond that edge.
      const box = (await canvas.boundingBox())!;
      await page.mouse.move(box.x + 150, box.y + 370);
      await page.mouse.down();
      await page.mouse.move(box.x + 210, box.y + 370, { steps: 5 });
      await page.mouse.up();
      // Separate Boaz's dot from the adjacent markers so his own name
      // and the stub fit together while Ruth stays outside the frame.
      await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
   } else {
      // Both partners are in view initially. The arc becomes a stub once Ruth moves out.
      await expect(canvas.locator('path.gen-spouse[data-from="boaz"][data-to="ruth"]:not([data-preview-link])')).toHaveCount(1);
      await expect(canvas.getByRole('button', { name: 'Spouse of Boaz: Ruth' })).toHaveCount(0);
      await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
   }
   await expect(canvas.locator('[data-person="boaz"] text')).toHaveText('Boaz');
   const stub = canvas.getByRole('button', { name: 'Spouse of Boaz: Ruth' });
   await expect(stub.locator('text')).toHaveText(mobile ? '= Ruth ←' : '= Ruth →');
   if (mobile) await stub.locator('text').tap();
   else await stub.locator('text').click();
   await expect(page).toHaveURL(url => url.searchParams.get('sel') === 'ruth');
   await expect(dotFor(canvas, 'Ruth').locator('..').locator('.gen-halo')).toBeAttached();
   await expect(canvas).toBeFocused();
});

test('real data: the opened phone tree names Jesus’s off-screen parent at his dot', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   // A shorter phone: the tree takes the height between the bars (review #11), and on a tall screen Joseph's dot is in
   // the box after opening the run (his long link then is a thin line, not a stub).
   await page.setViewportSize({ width: 412, height: 640 });
   await page.unroute('**/generated/timeline/**');
   await gotoReady(page, '/timeline/genealogy?sel=jesus');
   const canvas = page.locator('.gen-viewport');
   await expect(canvas.locator('.gen-halo')).toBeAttached();
   await scrollTreeSection(canvas, true);
   await canvas.locator('.gen-pill').filter({ has: page.getByText('+18', { exact: true }) }).locator('rect').tap();
   await expect(canvas.getByText('−18', { exact: true })).toBeVisible();
   const stub = canvas.getByRole('button', { name: 'Legal father of Jesus: Joseph (Mary’s husband)' });
   await expect(stub.locator('path')).toHaveAttribute('data-from', 'jesus');
   await expect(stub.locator('text')).toHaveText('↗ Joseph');
});

for (const [id, person, openText, closeText] of [
   // (Rachel, Jacob's wife, is always shown now (review #3): the merged runs from Terah end at her, not Benjamin. The
   // marker counts the people it hides once (review #5) and names its runs in a card.)
   ['jacob', 'Rachel', '+5', '−5'],
   ['jesus', 'Mary', '+18', '−18'],
] as const) test(`${id === 'jacob' ? 'merged generations' : 'real data'}: ${id} stays fixed when the ${person} pill opens and closes`, async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   await page.unroute('**/generated/timeline/**');
   if (id === 'jacob') await hideInterveningGenerations(page, ['nahor-son-of-terah', 'bethuel', 'laban']);
   await gotoReady(page, '/timeline/genealogy?sel=' + id);
   const canvas = page.locator('.gen-viewport'), halo = canvas.locator('.gen-halo');
   await expect(halo).toBeAttached();
   await page.evaluate(() => document.fonts.ready);
   await scrollTreeSection(canvas, false);
   const pill = (text: string) => canvas.getByRole('button', { name: new RegExp(`→ ${person} ·`) })
      .filter({ has: page.getByText(text, { exact: true }) });
   const haloRect = () => halo.evaluate(el => {
      const { left, top } = el.getBoundingClientRect();
      return { left, top };
   });
   const start = await haloRect();
   const startingHeight = (await canvas.boundingBox())!.height;
   async function expectFixed() {
      // Let the ResizeObserver commit the viewport-height change before measuring the halo.
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const at = await haloRect();
      expect(Math.abs(at.left - start.left)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(at.top - start.top)).toBeLessThanOrEqual(0.5);
   }
   // A marker for several runs opens its card (review #5): "Show all" / "Close all" act on the whole marker.
   const card = page.getByRole('dialog', { name: new RegExp(`generations above ${person}`) });
   async function all(verb: 'Show' | 'Close') {
      if (id !== 'jacob') return;
      await card.getByRole('button', { name: new RegExp(`^${verb} all`) }).click();
      await expect(card).toBeHidden();
   }
   await pill(openText).locator('rect').click();
   await all('Show');
   const close = pill(closeText);
   await expect(close).toBeAttached();
   if (id === 'jacob') expect((await canvas.boundingBox())!.height).toBeGreaterThan(startingHeight);
   await expectFixed();
   if (id === 'jacob') {
      // Rachel's close control moves outside the box. Activate the same pill without panning,
      // so the test can measure the effect of closing it alone.
      await close.dispatchEvent('click');
      await all('Close');
   } else {
      await close.press('Space');
      await expect(canvas).toBeFocused();
   }
   await expect(pill(openText)).toBeAttached();
   if (id === 'jacob') expect((await canvas.boundingBox())!.height).toBe(startingHeight);
   await expectFixed();
});

const openingTrees = ['david', 'jesus', 'abraham', 'jacob', 'ruth', 'moses', 'paul', 'noah', 'mary-mother-of-jesus'] as const;
for (const id of openingTrees) test(`real data: ${id} opens with short links as lines and legible, unclipped stubs`, async ({ page, isMobile }) => {
   await page.unroute('**/generated/timeline/**');
   await page.goto('/timeline/genealogy?sel=' + id, { waitUntil: 'domcontentloaded' });
   const canvas = page.locator('.gen-viewport');
   const drawing = canvas.locator(`[data-tree-drawing][data-selected="${id}"]`);
   // Wait for the loaded tree for this person, not a generic heading or network quiet.
   await expect(drawing.locator('.gen-halo')).toBeAttached({ timeout: 20_000 });
   await page.evaluate(() => document.fonts.ready);
   expect(await drawing.evaluate(el => {
      const box = el.closest('svg')!.getBoundingClientRect();
      const scale = (el as SVGGElement).getScreenCTM()!.a;
      return [...el.querySelectorAll('.gen-stub')].filter(stub => {
         const text = stub.querySelector('text')!, r = text.getBoundingClientRect();
         return !/^(?:[↑↓↗↖↙↘] \S|= \S.* [←→↑↓↗↖↙↘]$)/.test(text.textContent ?? '') || !stub.querySelector('title')?.textContent ||
            Number(text.getAttribute('font-size')) * scale < 9 - .01 ||
            r.left < box.left - .1 || r.right > box.right + .1 || r.top < box.top - .1 || r.bottom > box.bottom + .1;
      }).map(stub => stub.textContent);
   })).toEqual([]);
   await expect(canvas.locator('.gen-jump-list')).toHaveCount(0);
   // A grouped stub names one kind of relative: "Children of" / "Parents of" only for direct children or parents,
   // "Descendants of" / "Ancestors of" (a link past hidden generations) only for people really in that line, and
   // always at least one name. One person takes the singular title.
   type Raw = { id: string; spouses: string[]; parents: { person: string }[]; ancestors?: { person: string }[] };
   const people = new Map((await page.evaluate(async () => (await Promise.all(['people', 'people-minor'].map(file =>
      fetch(`/generated/timeline/all/${file}.json`).then(r => r.json())))).flatMap(data => data.people
      .map((p: Raw) => [p.id, [p.parents.map(r => r.person), (p.ancestors ?? []).map(r => r.person), p.spouses ?? []]])))) as
      [string, [string[], string[], string[]]][]);
   const directParent = (child: string, parent: string) => !!people.get(child)?.[0].includes(parent);
   const descends = (child: string, ancestor: string) => {
      const queue = [child], met = new Set(queue);
      for (let i = 0; i < queue.length; i++) for (const up of people.get(queue[i])?.slice(0, 2).flat() ?? []) {
         if (up === ancestor) return true;
         if (!met.has(up)) { met.add(up); queue.push(up); }
      }
      return false;
   };
   const checks: Array<[RegExp, (from: string, peer: string) => boolean]> = [
      [/^Spouses of /, (from, peer) => !!people.get(from)?.[2].includes(peer)],
      [/^Children of /, (from, peer) => directParent(peer, from)], [/^Parents of /, (from, peer) => directParent(from, peer)],
      [/^Child of /, (from, peer) => directParent(peer, from)], [/^Parent of /, (from, peer) => directParent(from, peer)],
      // A shared stub left with one person takes that person's own title ("Mother of Boaz: Rahab").
      [/^(Mother|Father|Legal father) of /, (from, peer) => directParent(from, peer)],
      [/^Descendants? of /, (from, peer) => descends(peer, from)], [/^Ancestors? of /, (from, peer) => descends(from, peer)],
   ];
   expect(await drawing.evaluate(el => [...el.querySelectorAll('.gen-stub')].map(stub => {
      const path = stub.querySelector('path')!;
      return [stub.querySelector('title')?.textContent ?? '', stub.querySelector('text')?.textContent ?? '',
         path.getAttribute('data-from')!, path.getAttribute('data-peers')] as const;
   })).then(stubs => stubs.flatMap(([title, text, from, peers]) => {
      if (/^\S+ …$/.test(text)) return [text];
      if (!peers) return [];
      const ids = peers.split(' ');
      if (ids.length === 1 && /^(Children|Parents|Descendants|Ancestors|Spouses) of /.test(title)) return ['plural for one: ' + title];
      const check = checks.find(([pattern]) => pattern.test(title))?.[1];
      return !check || ids.some(peer => !check(from, peer)) ? [title] : [];
   }))).toEqual([]);
   if (id === 'jesus') {
      await expect(drawing.locator('[data-track][data-from="joseph-husband-of-mary"][data-to="jesus"]:not(.gen-faint)'))
         .toHaveAttribute('stroke-dasharray', /\d/);
      await expect(drawing.locator('[data-track][data-from="mary-mother-of-jesus"][data-to="jesus"]:not(.gen-faint)')).toHaveCount(1);
   }
   // Jude is minor. Opening his mother's tree shows all her children.
   if (id === 'mary-mother-of-jesus') {
      await expect(drawing.locator('[data-track][data-from="mary-mother-of-jesus"][data-to="jude-brother-of-jesus"]:not([data-preview-link])'))
         .toHaveCount(1);
   }
   if (id === 'abraham') {
      await expect(drawing.locator('[data-track][data-from="sarah"][data-to="isaac"]:not(.gen-faint)')).toHaveCount(1);
   }
   // Family links follow the design's bend: straight vertical runs and at most one S-curve between them,
   // never a horizontal rail or a right angle. A lane change is always that curve.
   expect(await drawing.evaluate(el => [...el.querySelectorAll('path.gen-link[data-track^="link/"]')].flatMap(path => {
      const d = path.getAttribute('d')!;
      let x = NaN, curves = 0, start = NaN;
      for (const [, command, args] of d.matchAll(/([MLCHVQ])([^MLCHVQ]*)/g)) {
         const v = args.trim().split(/[ ,]+/).map(Number);
         if (command === 'M') [x, start] = [v[0], v[0]];
         else if (command === 'L' && Math.abs(v[0] - x) < 0.01) continue;
         else if (command === 'C') [curves, x] = [curves + 1, v[4]];
         else return [d];
      }
      return curves > 1 || (Math.abs(x - start) > 0.01) !== (curves === 1) ? [d] : [];
   }))).toEqual([]);
   // No family line runs out of the box but into the next generation just past its edge (a straight run down one
   // lane, or a bend where a crowded edge leaves no room for a stub): a relative further out is named by a stub
   // (or its pill), and the line between them shows only while the tree is dragged. (Where not even a shared stub
   // fits, a faint line is the last resort; the census counts those as offscreenFaint.)
   expect(await drawing.evaluate(el => {
      const box = el.closest('svg')!.getBoundingClientRect();
      const xs = [...new Set([...el.querySelectorAll('.gen-person circle:last-of-type')].map(c => Number(c.getAttribute('cx'))))]
         .sort((a, b) => a - b);
      const colW = Math.min(...xs.slice(1).map((x, i) => x - xs[i]));
      return [...el.querySelectorAll('path.gen-link[data-track^="link/"]:not([data-preview-link]):not(.gen-faint)')].flatMap(path => {
         const length = (path as SVGPathElement).getTotalLength(), m = (path as SVGPathElement).getScreenCTM()!;
         const [start, end] = [0, length].map(at => (path as SVGPathElement).getPointAtLength(at));
         if (Math.abs(start.y - end.y) <= 28.5 && Math.abs(start.x - end.x) <= 2.05 * colW) return [];
         // Lines between two people outside the box are drawn ahead of a drag and are off-screen.
         const outside = [start, end].map(p => {
            const x = m.a * p.x + m.e, y = m.d * p.y + m.f;
            return x < box.left - .5 || x > box.right + .5 || y < box.top - .5 || y > box.bottom + .5;
         });
         return outside[0] !== outside[1] ? [`${path.getAttribute('data-from')} → ${path.getAttribute('data-to')}`] : [];
      });
   })).toEqual([]);
   // A partner's own marriage line never runs through their name.
   expect(await drawing.evaluate(el => [...el.querySelectorAll('path.gen-spouse:not(.gen-faint)')].flatMap(path => {
      const line = path as SVGPathElement, length = line.getTotalLength();
      return [path.getAttribute('data-from'), path.getAttribute('data-to')].flatMap(id => {
         const text = [...el.querySelectorAll('.gen-person')].find(p => p.getAttribute('data-person') === id)?.querySelector('text');
         if (!text) return [];
         const b = text.getBBox();
         for (let at = 0; at <= length; at += 1) {
            const p = line.getPointAtLength(at);
            if (p.x > b.x + 1 && p.x < b.x + b.width - 1 && p.y > b.y + 1 && p.y < b.y + b.height - 1) return [text.textContent];
         }
         return [];
      });
   }))).toEqual([]);
   if (id === 'jacob') {
      // Sons fan out from their father, each with its own S-bend.
      const sons = drawing.locator('path.gen-link[data-from="jacob"][data-track^="link/"]:not(.gen-faint)');
      if (isMobile) {
         // Bath-sheba's spouse is offscreen in the phone opening.
         await expect(canvas.getByRole('button', { name: 'Spouse of Bath-sheba: Uriah (the Hittite)' }).locator('text'))
            .toHaveText('= Uriah →');
         // At phone width only Judah and Levi fit. Account for all 13 children
         // before zooming out one step to bring Asher's branch into view.
         const visible = await sons.evaluateAll(paths => paths.map(p => p.getAttribute('data-to')!));
         expect(visible.sort()).toEqual(['judah-son-of-jacob', 'levi-son-of-jacob']);
         const stub = drawing.getByRole('button', { name: /^Children of Jacob:/ });
         const peers = await stub.locator('path').getAttribute('data-peers');
         expect([...visible, ...peers!.split(' ')].sort()).toEqual([...people.keys()].filter(child => directParent(child, 'jacob')).sort());
         await page.getByRole('button', { name: 'Zoom out' }).click();
         await expect(canvas).not.toHaveAttribute('data-settling');
         await expect(drawing.locator('path.gen-link[data-from="jacob"][data-to="asher"]:not(.gen-faint)')).toHaveCount(1);
      }
      expect(await sons.count()).toBeGreaterThanOrEqual(3);
      const jacob = dotFor(canvas, 'Jacob');
      const at = `M${await jacob.getAttribute('cx')},${await jacob.getAttribute('cy')}`;
      for (const d of await sons.evaluateAll(paths => paths.map(p => p.getAttribute('d')!))) expect(d).toMatch(new RegExp('^' + at + '[CL]'));
   }
   if (id === 'david') {
      // Amnon: in the box, his own line from David (a relationship path, not a stub's stem) through the visible box;
      // else David's shared stub for his sons, visible and naming him in its title (on the phone he is outside the
      // frame). A thin line out of the box toward him is not enough (Codex round 2 #7).
      const frame = (await canvas.locator('svg').boundingBox())!;
      const amnonDot = dotFor(canvas, 'Amnon'), amnon = await amnonDot.count() ? await amnonDot.boundingBox() : null;
      // Wherever Amnon's centre is inside the box his name must fit in full.
      const amnonIn = !!amnon && amnon.x + amnon.width / 2 >= frame.x && amnon.x + amnon.width / 2 <= frame.x + frame.width &&
         amnon.y >= frame.y && amnon.y + amnon.height <= frame.y + frame.height;
      if (amnonIn) {
         expect(await crossesBox(drawing.locator('path.gen-link[data-from="david"][data-to="amnon-son-of-david"]:not(.gen-faint)'))).toBe(true);
         const label = amnonDot.locator('..').locator('text');
         await expect(label).toHaveText('Amnon');
         const bounds = (await label.boundingBox())!;
         expect(bounds.x).toBeGreaterThanOrEqual(frame.x);
         expect(bounds.x + bounds.width).toBeLessThanOrEqual(frame.x + frame.width);
      } else await expect(canvas.getByRole('button', { name: /^Children of David: (.+, )?Amnon\b/ })).toBeVisible();
      // Rahab, Boaz's mother, is outside David's opening. A thin line leaves the box toward her or a stub names her.
      // (The thin line itself is the one tested against the box, Codex round 3: no solid one crosses it.)
      const rahab = (faint: boolean) =>
         drawing.locator(`path.gen-link${faint ? '.gen-faint' : ':not(.gen-faint)'}[data-from="rahab"][data-to="boaz"]:not([data-preview-link])`);
      expect(await crossesBox(rahab(false))).toBe(false);
      if (!await crossesBox(rahab(true))) await expect(canvas.getByRole('button', { name: 'Mother of Boaz: Rahab' })).toBeVisible();
   }
   if (id === 'ruth') {
      await expect(drawing.locator('path.gen-spouse[data-from="boaz"][data-to="ruth"], path.gen-spouse[data-from="ruth"][data-to="boaz"]'))
         .toHaveAttribute('d', /^M.+M/);
   }
   // Maacah is minor and is always shown in David's own opening.
   if (id === 'david' && !await page.evaluate(() => matchMedia('(pointer: coarse)').matches)) {
      const frame = (await canvas.locator('svg').boundingBox())!;
      const inFrame = (b: { x: number; y: number; width: number; height: number } | null) => !!b &&
         b.x + b.width / 2 >= frame.x && b.x + b.width / 2 <= frame.x + frame.width && b.y >= frame.y && b.y <= frame.y + frame.height;
      // Maacah (wife of David): in the box she is named beside her ring. The one exception: her ring at the right edge
      // with her own marriage line drawn through the box to its left, where her name, measured, does not fit whole to
      // its right (none is cut at the edge, design M2). Outside the box, the named marriage stub at David.
      // (Codex round 2 #7: the ring, the line and the measure, not the title again.)
      const maacah = dotFor(canvas, 'Maacah (wife of David)'), maacahName = maacah.locator('..').locator('text');
      const marriage = (a: string, b: string) =>
         drawing.locator(`path.gen-spouse[data-from="${a}"][data-to="${b}"], path.gen-spouse[data-from="${b}"][data-to="${a}"]`);
      const m0 = await maacah.boundingBox();
      if (!inFrame(m0)) {
         await expect(canvas.getByRole('button', { name: 'Spouse of David: Maacah (wife of David)' })).toBeVisible();
      } else if (await maacahName.count()) await expect(maacahName).toHaveText(/^Maacah/);
      else {
         await expect(maacah.locator('..').locator('ellipse.gen-spouse')).toHaveCount(1);
         expect(await crossesBox(marriage('maacah-wife-of-david', 'david'))).toBe(true);
         expect(await nameCannotFit(maacah, 'Maacah')).toBe(true);
      }
      // Uriah, on his own: outside the box Bath-sheba's marriage stub names him. In it he is named, clear of the dot to
      // his left; or, where his ring sits at the right edge with Bath-sheba's name filling the gap to its left, the
      // exception below.
      const uriah = dotFor(canvas, 'Uriah (the Hittite)'), label = uriah.locator('..').locator('text');
      const u = await uriah.boundingBox();
      if (!inFrame(u)) {
         await expect(label).toHaveCount(0);
         await expect(canvas.getByRole('button', { name: 'Spouse of Bath-sheba: Uriah (the Hittite)' }).locator('text'))
            .toHaveText('= Uriah →');
      } else if (await label.count()) {
         await expect(label).toHaveText(/^Uriah/);
         const [m, text] = await Promise.all([maacah.boundingBox(), label.boundingBox()]);
         if (text!.x < u!.x) {
            // A short left label is fine only when it is well clear of the named dot to its left.
            expect(text!.x - (m!.x + m!.width / 2)).toBeGreaterThan(60);
            expect(u!.x + u!.width / 2 - (text!.x + text!.width)).toBeLessThan(20);
         }
      } else {
         // The same exception as Maacah's: his ring, the marriage line through the box, his name measured not to fit.
         await expect(uriah.locator('..').locator('ellipse.gen-spouse')).toHaveCount(1);
         expect(await crossesBox(marriage('bath-sheba', 'uriah-husband-of-bath-sheba'))).toBe(true);
         expect(await nameCannotFit(uriah, 'Uriah')).toBe(true);
         await expect(dotFor(canvas, 'Bath-sheba').locator('..').locator('text')).toHaveText(/^Bath-sheba/);
      }
   }
});

async function expectChildren(canvas: Locator, id: string, name: string, count: number) {
   const stub = canvas.locator('.gen-stub').filter({ has: canvas.page().locator(`path.gen-link[data-from="${id}"][data-peers]`) });
   await expect(stub.locator('text')).toContainText('↓ ' + name);
   expect((await stub.locator('path').getAttribute('data-peers'))!.split(' ')).toHaveLength(count);
   const dot = await canvas.locator(`[data-person="${id}"] circle:last-of-type`).boundingBox();
   const label = await stub.locator('text').boundingBox();
   const x = dot!.x + dot!.width / 2;
   expect(Math.hypot(Math.max(0, label!.x - x, x - label!.x - label!.width),
      label!.y + label!.height / 2 - dot!.y - dot!.height / 2)).toBeLessThanOrEqual(40);
}

async function expectStubOwnership(canvas: Locator, id: string) {
   const stubs = canvas.locator('.gen-stub').filter({ has: canvas.page().locator(`path[data-from="${id}"]`) });
   await expect(stubs.locator('.gen-spouse').first()).toBeAttached();
   expect(await stubs.evaluateAll((groups, id) => groups.flatMap(group => {
      const label = group.querySelector('text')!, box = label.getBoundingClientRect();
      const svg = group.closest('svg')!;
      const distance = (dot: Element) => {
         const r = dot.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
         return Math.hypot(Math.max(box.left - x, 0, x - box.right), Math.max(box.top - y, 0, y - box.bottom));
      };
      const own = svg.querySelector(`[data-person="${id}"] circle:last-of-type`)!;
      const issues = [...svg.querySelectorAll('.gen-person circle:last-of-type')].filter(dot =>
         dot !== own && distance(dot) < 1.5 * distance(own)).map(dot => label.textContent + ' near ' + dot.parentElement!.dataset.person);
      if (group.querySelector('.gen-spouse')) {
         for (const path of svg.querySelectorAll<SVGPathElement>('path:is(.gen-link.gen-lit, .gen-spouse):not(.gen-faint, [data-preview-link])')) {
            const matrix = path.getScreenCTM()!, length = path.getTotalLength();
            for (let i = 0; i <= length; i++) {
               const { x, y } = path.getPointAtLength(i).matrixTransform(matrix);
               if (x > box.left && x < box.right && y > box.top && y < box.bottom) {
                  issues.push(label.textContent + ' on highlighted line');
                  break;
               }
            }
         }
      }
      return issues;
   }), id)).toEqual([]);
}

async function expectRachelGap(canvas: Locator) {
   const bethuel = canvas.locator('[data-person="bethuel"] text');
   await expect(bethuel).toBeVisible();
   await expect(canvas.locator('[data-person="laban"] text')).toBeVisible();
   const stub = canvas.locator('.gen-stub').filter({ has: canvas.page().locator('path[data-from="laban"][data-to="rachel"]') });
   if (!await stub.count()) {
      // Beside the right edge a continuous link is the only way to leave Bethuel's row clear.
      const line = canvas.locator('path.gen-link[data-track][data-from="laban"][data-to="rachel"]:not([data-preview-link])');
      await expect(line).toHaveCount(1);
      const box = (await bethuel.boundingBox())!;
      expect(await line.evaluate((el, b) => {
         const path = el as SVGPathElement, matrix = path.getScreenCTM()!, length = path.getTotalLength();
         for (let i = 0; i <= length; i++) {
            const { x, y } = path.getPointAtLength(i).matrixTransform(matrix);
            if (x > b.x && x < b.x + b.width && y > b.y && y < b.y + b.height) return true;
         }
         return false;
      }, box)).toBe(false);
      return;
   }
   const a = (await bethuel.boundingBox())!, b = (await stub.locator('text').boundingBox())!;
   expect(Math.max(Math.abs(a.y - b.y), b.x - a.x - a.width, a.x - b.x - b.width)).toBeGreaterThanOrEqual(7);
}

// Long pairs have two named ends at reading zoom. In the overview the
// underlying path must still join the same people when the stubs disappear.
async function expectOverviewStrokes(canvas: Locator, selected: 'jacob' | 'abraham', pairs: string[][]) {
   const page = canvas.page();
   const out = page.getByRole('button', { name: /^(Zoom out|Riduci)$/ });
   for (const step of ['80%', '64%', '51%']) {
      await out.click();
      await expect(page.locator('.gen-zoom')).toHaveText(step);
      await expect(canvas).not.toHaveAttribute('data-settling');
      if (step === '80%' && selected === 'abraham') {
         await expectClearOfLine(canvas.locator('[data-person="lot"] text'),
            canvas.locator('path[data-from="abraham"][data-to="keturah"]:not([data-preview-link])'));
      }
      if (step === '64%') await expectNamedEnds(canvas, 'esau', 'oholibamah-wife-of-esau');
   }
   for (const [from, to] of pairs) await expectStroke(canvas, from, to);
}

async function expectNamedEnds(canvas: Locator, from: string, to: string) {
   for (const [a, b] of [[from, to], [to, from]]) {
      const stub = canvas.locator('.gen-stub').filter({ has: canvas.page().locator(`path[data-from="${a}"][data-to="${b}"]`) });
      await expect(stub.locator('text')).toBeVisible();
      await expect(stub.locator('text')).toHaveText(/\p{L}/u);
      await expect(canvas.locator(`path[data-from="${a}"][data-to="${b}"]:not(.gen-stub-stem, [data-preview-link])`)).toHaveCount(0);
   }
}

async function expectStroke(canvas: Locator, from: string, to: string) {
   await expect(canvas.locator(`[data-track][data-from="${from}"][data-to="${to}"]:not([data-preview-link])`)).toHaveCount(1);
   for (const [a, b] of [[from, to], [to, from]]) {
      await expect(canvas.locator(`.gen-stub path[data-from="${a}"]:is([data-to="${b}"],[data-peers~="${b}"])`)).toHaveCount(0);
   }
}

// Use the browser's shaped text, including the fallback arrow and the tappable count.
async function expectFullCount(label: Locator) {
   await expect(label).toContainText('+1');
   const { ratio, width, height } = await label.evaluate(el => {
      const text = el as SVGTextElement, copy = text.cloneNode(true) as SVGTextElement;
      copy.removeAttribute('textLength');
      copy.removeAttribute('lengthAdjust');
      text.parentNode!.appendChild(copy);
      const ratio = text.getComputedTextLength() / copy.getComputedTextLength();
      copy.remove();
      const start = text.textContent!.indexOf('+1');
      const width = (text.getEndPositionOfChar(start + 1).x - text.getStartPositionOfChar(start).x) * text.getScreenCTM()!.a;
      return { ratio, width, height: text.getBoundingClientRect().height };
   });
   expect(ratio).toBeGreaterThanOrEqual(0.99);
   expect(Math.round(width)).toBeGreaterThanOrEqual(9);
   expect(Math.round(height)).toBeGreaterThanOrEqual(14);
}

async function expectClearOfLine(label: Locator, path: Locator) {
   await expect(label).toBeVisible();
   // Compare SVG geometry in screen coordinates. Playwright's boundingBox
   // includes the text halo, which extends beyond the glyphs on all sides.
   const box = await label.evaluate(el => el.getBoundingClientRect().toJSON());
   const crossed = await path.evaluate((el, b) => {
      const line = el as SVGGeometryElement, m = line.getScreenCTM()!;
      for (let at = 0, length = line.getTotalLength(); at < length; at++) {
         const { x, y } = line.getPointAtLength(at).matrixTransform(m);
         if (x > b.left && x < b.right && y > b.top && y < b.bottom) return true;
      }
      return false;
   }, box);
   expect(crossed).toBe(false);
}

// Count paths through the text interior using the design sweep's insets.
async function groupStrokes(label: Locator) {
   return label.evaluate(el => {
      const box = el.getBoundingClientRect();
      const paths = el.closest('.gen-viewport')!.querySelectorAll<SVGPathElement>(
         'path:is(.gen-link,.gen-spouse):not(.gen-stub-stem,[data-preview-link])');
      return [...paths].filter(path => {
         const matrix = path.getScreenCTM()!;
         for (let at = 0, length = path.getTotalLength(); at < length; at += Math.max(2, 2 / matrix.a)) {
            const { x, y } = path.getPointAtLength(at).matrixTransform(matrix);
            if (x > box.left + 1 && x < box.right - 1 && y > box.top + 2 && y < box.bottom - 2) return true;
         }
         return false;
      }).map(path => path.matches('.gen-spouse,.gen-lit') ? 'protected' : 'ordinary');
   });
}

async function expectReadableDiagonal(canvas: Locator) {
   const label = canvas.locator('.gen-stub text', { hasText: '= Oholibamah ↖' });
   await expectClearOfLine(label, canvas.locator('path[data-from="isaac"][data-to="esau"]:not([data-preview-link])'));
   const size = await label.evaluate(el => parseFloat(getComputedStyle(el).fontSize) * (el as SVGTextElement).getScreenCTM()!.a);
   expect(size).toBeGreaterThanOrEqual(10.999);
}

test('the highlighted parent line stays clear of the second parent at 80%', async ({ page }, testInfo) => {
   await page.setViewportSize(isMobileProject(testInfo) ? { width: 390, height: 844 } : { width: 1440, height: 900 });
   await page.unroute('**/generated/timeline/**');
   await gotoReady(page, '/timeline/genealogy?sel=rehoboam&lang=en');
   const canvas = page.locator('.gen-viewport');
   await page.getByRole('button', { name: 'Zoom out', exact: true }).click();
   await expect(canvas).not.toHaveAttribute('data-settling');
   await expectClearOfLine(canvas.locator('.gen-stub text', { hasText: '↖ Naamah' }),
      canvas.locator('path.gen-lit[data-from="solomon"][data-to="rehoboam"]:not([data-preview-link])'));
});

test('a late marriage turn clears the selected parent’s group', async ({ page }, testInfo) => {
   const mobile = isMobileProject(testInfo);
   await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 });
   await page.unroute('**/generated/timeline/**');
   await gotoReady(page, '/timeline/genealogy?sel=bath-sheba&lang=it');
   const canvas = page.locator('.gen-viewport');
   const group = canvas.locator('.gen-stub text', { hasText: '↓ Salomone,' });
   for (const step of [100, 80, 64]) {
      if (step < 100) await page.getByRole('button', { name: 'Riduci', exact: true }).click();
      await expect(canvas).not.toHaveAttribute('data-settling');
      if (mobile || step !== 80) {
         await expect(group).toBeVisible();
         expect(await groupStrokes(group)).not.toContain('protected');
         if (step < 100) {
            const marriage = canvas.locator('path.gen-spouse[data-from="david"][data-to="bath-sheba"]:not([data-preview-link])');
            for (const id of ['seth', 'enosh']) {
               await expectClearOfLine(canvas.locator(`[data-person="${id}"] text`), marriage);
            }
         }
      }
   }
});

test('desktop: the turn around Esau’s children clears Judith', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   await page.setViewportSize({ width: 1440, height: 900 });
   await page.unroute('**/generated/timeline/**');
   await gotoReady(page, '/timeline/genealogy?sel=esau&lang=it');
   const canvas = page.locator('.gen-viewport');
   await expectClearOfLine(canvas.locator('[data-person="judith"] text'),
      canvas.locator('path.gen-spouse[data-from="jacob"][data-to="leah"]:not([data-preview-link])'));
   const children = canvas.locator('.gen-stub text', { hasText: 'Ialam, Cora' });
   await expect(children).toBeVisible();
   expect(await groupStrokes(children)).not.toContain('protected');
});

test('phone: Rachel’s arrow clears Jacob and still points right at Keturah 80%', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   await page.setViewportSize({ width: 390, height: 844 });
   await page.unroute('**/generated/timeline/**');
   await gotoReady(page, '/timeline/genealogy?sel=keturah&lang=en');
   const canvas = page.locator('.gen-viewport');
   await page.getByRole('button', { name: 'Zoom out', exact: true }).click();
   await expect(canvas).not.toHaveAttribute('data-settling');
   const label = canvas.locator('.gen-stub').filter({ has: page.locator('[data-from="jacob"][data-to="rachel"]') }).locator('text');
   await expect(label).toHaveText('= Rachel ↗');
   await expectInside(canvas, label);
   const dot = await dotFor(canvas, 'Jacob').boundingBox();
   const text = await label.boundingBox();
   expect(text!.x + text!.width).toBeLessThan(dot!.x);
   expect(await groupStrokes(label)).not.toContain('protected');
});

test('phone: upward spouse labels leave the incoming column clear at 80%', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   await page.setViewportSize({ width: 390, height: 844 });
   await page.unroute('**/generated/timeline/**');
   const canvas = page.locator('.gen-viewport');
   for (const [id, arrow] of [['hagar', '↑'], ['bilhah', '↗']]) {
      await gotoReady(page, '/timeline/genealogy?sel=' + id + '&lang=en');
      await page.getByRole('button', { name: 'Zoom out', exact: true }).click();
      await expect(canvas).not.toHaveAttribute('data-settling');
      const label = canvas.locator('.gen-stub text', { hasText: '= Oholibamah ' + arrow });
      await expect(label).toBeVisible();
      expect(await groupStrokes(label)).toEqual([]);
   }
});

test('phone: tilted spouse arrows pass their dot without touching a line', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   await page.setViewportSize({ width: 390, height: 844 });
   await page.unroute('**/generated/timeline/**');
   const canvas = page.locator('.gen-viewport');
   // The head ends the text and reaches 4.6px above its middle, or 3.8px below it.
   for (const [id, name, from, to, rise] of [
      ['sarah', '= Zilpah ↗', 'rebekah', 'jacob', -4.6], ['ruth', '= Rachel ↘', 'rachel', 'benjamin', 3.8],
   ] as const) {
      await gotoReady(page, '/timeline/genealogy?sel=' + id + '&lang=en');
      await expect(canvas).not.toHaveAttribute('data-settling');
      const label = canvas.locator('.gen-stub text', { hasText: name });
      await expect(label).toBeVisible();
      const tip = await label.evaluate((el, rise) => {
         const box = el.getBoundingClientRect();
         return { x: box.right - 1, y: (box.top + box.bottom) / 2 + rise };
      }, rise);
      const path = canvas.locator(`path.gen-link[data-from="${from}"][data-to="${to}"]:not([data-preview-link])`);
      const distance = await path.evaluate((el, tip) => {
         const line = el as SVGGeometryElement, m = line.getScreenCTM()!;
         let near = Infinity;
         for (let at = 0, length = line.getTotalLength(); at < length; at += 0.5) {
            const { x, y } = line.getPointAtLength(at).matrixTransform(m);
            near = Math.min(near, Math.hypot(x - tip.x, y - tip.y));
         }
         return near;
      }, tip);
      expect(distance, id).toBeGreaterThan(1.5);
   }
});

test('phone: a link between others turns below a group of children at 80%', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   await page.setViewportSize({ width: 390, height: 844 });
   await page.unroute('**/generated/timeline/**');
   const canvas = page.locator('.gen-viewport');
   for (const [id, name, from, to] of [
      ['jacob', '↓ Benjamin, Joseph,', 'zilpah', 'asher'], ['david', '↓ Jerimoth, Amnon,', 'bath-sheba', 'shobab-son-of-david'],
   ]) {
      await gotoReady(page, '/timeline/genealogy?sel=' + id + '&lang=en');
      await page.getByRole('button', { name: 'Zoom out', exact: true }).click();
      await expect(canvas).not.toHaveAttribute('data-settling');
      await expectClearOfLine(canvas.locator('.gen-stub text', { hasText: name }),
         canvas.locator(`path.gen-link[data-from="${from}"][data-to="${to}"]:not([data-preview-link])`));
   }
});

test('desktop: David’s arrow keeps clear of the group of children under Bath-sheba', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   await page.unroute('**/generated/timeline/**');
   const canvas = page.locator('.gen-viewport');
   for (const width of [827, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await gotoReady(page, '/timeline/genealogy?sel=bath-sheba&lang=it');
      await page.getByRole('button', { name: 'Riduci', exact: true }).click();
      await expect(canvas).not.toHaveAttribute('data-settling');
      const spouse = await canvas.locator('.gen-stub text', { hasText: '= Davide ↙' }).evaluate(el => el.getBoundingClientRect().bottom);
      const children = await canvas.locator('.gen-stub text', { hasText: '↓ Salomone,' }).evaluate(el => el.getBoundingClientRect().top);
      expect(children - spouse).toBeGreaterThanOrEqual(3.5);
   }
});

test('phone: Leah keeps her spouse label at Esau’s edge in Italian', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   await page.setViewportSize({ width: 390, height: 844 });
   await page.unroute('**/generated/timeline/**');
   await gotoReady(page, '/timeline/genealogy?sel=esau&lang=it');
   const canvas = page.locator('.gen-viewport');
   await page.getByRole('button', { name: 'Riduci', exact: true }).click();
   await expect(canvas).not.toHaveAttribute('data-settling');
   await expect(canvas.locator('.gen-stub').filter({ has: page.locator('path[data-from="leah"][data-to="jacob"]') })
      .locator('text')).toHaveText('= Giacobbe ←');
   await expect(canvas.locator('path.gen-spouse[data-from="jacob"][data-to="leah"]:not([data-preview-link])')).toHaveCount(0);
});

test('desktop: the English spouse count stays full width and the diagonal clears the parent line', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   await page.setViewportSize({ width: 1440, height: 900 });
   await page.unroute('**/generated/timeline/**');
   const canvas = page.locator('.gen-viewport');
   const zoomOut = async () => {
      await page.getByRole('button', { name: 'Zoom out', exact: true }).click();
      await expect(canvas).not.toHaveAttribute('data-settling');
   };
   for (const width of [827, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await gotoReady(page, '/timeline/genealogy?sel=jacob&lang=en');
      await zoomOut();
      const label = canvas.locator('.gen-stub text', { hasText: '= Zilpah +1 ←' });
      await expectFullCount(label);
      const right = await label.evaluate(el => el.getBoundingClientRect().right);
      const dot = await canvas.locator('[data-person="jacob"] circle').first().evaluate(el => el.getBoundingClientRect());
      expect(right).toBeLessThan(dot.x + dot.width / 2);
      await expectClearOfLine(label, canvas.locator('path.gen-spouse[data-from="jacob"][data-to="leah"]:not([data-preview-link])'));
      await expectClearOfLine(label, canvas.locator('path.gen-link[data-from="rebekah"][data-to="esau"]:not([data-preview-link])'));
   }
   for (const id of ['jesus', 'david', 'abraham']) {
      await gotoReady(page, '/timeline/genealogy?sel=' + id + '&lang=en');
      await zoomOut();
      await zoomOut();
      await expect(page.locator('.gen-zoom')).toHaveText('64%');
      await expectReadableDiagonal(canvas);
      const name = await canvas.locator('[data-person="esau"] text').evaluate(el => el.getBoundingClientRect().top);
      const spouse = await canvas.locator('.gen-stub text', { hasText: '= Oholibamah ↖' })
         .evaluate(el => el.getBoundingClientRect().bottom);
      expect(name - spouse).toBeGreaterThanOrEqual(3.49);
   }
});

for (const lang of ['en', 'it']) test(`desktop: Jacob’s children and distant family links stay named in ${lang}`, async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   await page.setViewportSize({ width: 1440, height: 900 });
   await page.unroute('**/generated/timeline/**');
   await gotoReady(page, '/timeline/genealogy?sel=jacob&lang=' + lang);
   const canvas = page.locator('.gen-viewport');
   await expect(page.locator('.gen-zoom')).toHaveText('100%');
   await expectChildren(canvas, 'jacob', lang === 'it' ? 'Simeone' : 'Simeon', 7);
   await expect(canvas.locator('.gen-stub path[data-from="moses"][data-to="zipporah"]')).toHaveCount(1);
   await expectNamedEnds(canvas, 'rachel', 'joseph');
   await expectStroke(canvas, 'jacob', 'judah-son-of-jacob');
   await expectOverviewStrokes(canvas, 'jacob', [['rachel', 'joseph']]);
   await gotoReady(page, '/timeline/genealogy?sel=abraham&lang=' + lang);
   await expect(canvas.locator('.gen-stub path[data-from="moses"][data-to="zipporah"]')).toHaveCount(1);
   await expectNamedEnds(canvas, 'keturah', 'jokshan');
   await expectNamedEnds(canvas, 'rachel', 'joseph');
   await expectStroke(canvas, 'jacob', 'judah-son-of-jacob');
   await expectOverviewStrokes(canvas, 'abraham', [['keturah', 'jokshan'], ['rachel', 'joseph']]);
   await gotoReady(page, '/timeline/genealogy?sel=david&lang=' + lang);
   const marriage = canvas.locator('path[data-from="david"][data-to="bath-sheba"]:not([data-preview-link])');
   expect(await marriage.evaluate(el => el.getBoundingClientRect().height)).toBeLessThanOrEqual(4);
   const shobab = page.locator('path[data-from="bath-sheba"][data-to="shobab-son-of-david"]');
   await expect(canvas.locator('.gen-stub').filter({ has: shobab }).locator('text'))
      .toHaveText(lang === 'it' ? '↙ Sobab' : '↙ Shobab');
   await expect(canvas.locator('[data-person="ahinoam-wife-of-david"] text')).toHaveText(lang === 'it' ? 'Ahinoam di Izreel' : 'Ahinoam of Jezreel');
   const ahinoam = canvas.locator('[data-person="ahinoam-wife-of-david"]');
   const ring = (await ahinoam.locator('circle:last-of-type').boundingBox())!;
   const label = (await ahinoam.locator('text').boundingBox())!;
   expect(Math.abs(label.y + label.height / 2 - ring.y - ring.height / 2)).toBeLessThan(3);
   expect(Math.min(Math.abs(label.x - ring.x - ring.width), Math.abs(ring.x - label.x - label.width))).toBeLessThan(8);
   await page.getByRole('button', { name: lang === 'it' ? 'Riduci' : 'Zoom out', exact: true }).click();
   await expect(canvas).not.toHaveAttribute('data-settling');
   await expect(canvas.locator('.gen-stub path[data-from="ahaziah-king-of-judah"][data-to="athaliah-queen-of-judah"]')).toHaveCount(1);
   const esau = canvas.locator('.gen-stub path[data-from="esau"][data-to="oholibamah-wife-of-esau"]');
   await expect(esau).toHaveCount(1);
   await page.getByRole('button', { name: /^(Zoom out|Riduci)$/ }).click();
   await expect(page.locator('.gen-zoom')).toHaveText('64%');
   await expect(canvas).not.toHaveAttribute('data-settling');
   await expect(esau).toHaveCount(1);
   await expect(canvas.locator('[data-person="jehozadak-son-of-seraiah"] text')).toBeVisible();
   if (lang === 'en') await expect(canvas.locator('[data-person="jehozadak-son-of-seraiah"] text')).toHaveAttribute('text-anchor', 'start');
});

async function expectAchan(canvas: Locator, lang: string) {
   // The dashed continuation to Achan used to run through Merari's stub between Judah and Levi.
   const achan = 'path[data-from="judah-son-of-jacob"][data-to="achan"]';
   await expect(canvas.locator('.gen-stub').filter({ has: canvas.page().locator(achan) }).locator('text'))
      .toHaveText(lang === 'it' ? '↘ Acan' : '↘ Achan');
   await expect(canvas.locator(achan + '[data-track^="link/"][data-preview-link]')).toHaveAttribute('stroke-dasharray', /\d/);
   await expect(canvas.locator(achan + '[data-track^="link/"]:not([data-preview-link])')).toHaveCount(0);
}

test('phone: a wider fallback arrow keeps Achan named at 80%', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   await page.unroute('**/generated/timeline/**');
   // Instrument Sans lacks ↘. Supply only that glyph at about one em instead of the narrower local fallback.
   await page.addInitScript(() => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(`
         @font-face {
            font-family: WideArrow;
            src: local("FreeSans"), local("DejaVu Sans"), local("Segoe UI Symbol"), local("Apple Symbols");
            unicode-range: U+2198;
            size-adjust: 120%;
         }
         .gen-viewport { font-family: "Instrument Sans Variable", WideArrow, var(--font-sans); }
      `);
      document.adoptedStyleSheets.push(sheet);
   });
   await gotoReady(page, '/timeline/genealogy?sel=jacob&lang=en');
   const canvas = page.locator('.gen-viewport');
   const width = await canvas.evaluate(async el => {
      await document.fonts.load('11px WideArrow', '↘');
      const ctx = document.createElement('canvas').getContext('2d')!;
      ctx.font = 'italic 400 11px ' + getComputedStyle(el).fontFamily;
      return ctx.measureText('↘').width;
   });
   expect(width).toBeGreaterThan(10);
   await page.getByRole('button', { name: 'Zoom out', exact: true }).click();
   await expect(page.locator('.gen-zoom')).toHaveText('80%');
   await expect(canvas).not.toHaveAttribute('data-settling');
   await expectChildren(canvas, 'jacob', 'Benjamin', 10);
   await expectAchan(canvas, 'en');
});

for (const lang of ['en', 'it']) test(`phone: crowded reading steps name the trunk and David’s family in ${lang}`, async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   // Four page loads, each with two zoom steps: more than the usual 30s on a busy machine.
   test.setTimeout(60_000);
   await page.setViewportSize({ width: 390, height: 844 });
   await page.unroute('**/generated/timeline/**');
   for (const id of ['david', 'jesus', 'jacob', 'abraham']) {
      await gotoReady(page, '/timeline/genealogy?sel=' + id + '&lang=' + lang);
      const canvas = page.locator('.gen-viewport');
      const out = page.getByRole('button', { name: lang === 'it' ? 'Riduci' : 'Zoom out', exact: true });
      const name = (person: string) => canvas.locator(`[data-person="${person}"] text`);
      if (lang === 'en' && id === 'jacob') {
         await expectReadableDiagonal(canvas);
         await expectClearOfLine(canvas.locator('.gen-stub text', { hasText: '= Oholibamah ↖' }),
            canvas.locator('path[data-from="rebekah"][data-to="esau"]:not([data-preview-link])'));
      }
      for (const step of [80, 64]) {
         await out.click();
         await expect(canvas).not.toHaveAttribute('data-settling');
         if (lang === 'en' && id !== 'jacob' && (step === 64 || id !== 'jesus')) await expectReadableDiagonal(canvas);
         if (step === 80 && (id === 'david' || id === 'jacob')) {
            await expect(canvas.locator('[data-person="abihu"]')).toBeVisible();
            await expect(name('abihu')).toHaveCount(0);
            if (id === 'jacob') {
               await expect(name('laban')).toHaveText(lang === 'it' ? 'Labano' : 'Laban');
               const children = canvas.locator('.gen-stub').filter({ has: page.locator('path[data-from="leah"][data-to="issachar"]') });
               await expect(children.locator('text')).toHaveText(lang === 'it' ? '↘ Issacar, altri 4' : '↘ Issachar, 4 more');
               const strokes = await groupStrokes(children.locator('text'));
               expect(strokes).not.toContain('protected');
               expect(strokes.length).toBeLessThanOrEqual(2);
            } else {
               const son = page.locator('path[data-from="bath-sheba"][data-to="shammua-son-of-david"]');
               await expect(canvas.locator('.gen-stub').filter({ has: son }).locator('text'))
                  .toHaveText(lang === 'it' ? '↘ Sammua' : '↘ Shammua');
            }
         }
         if (step === 64) await expect(canvas.locator('.gen-stub path[data-from="moses"][data-to="zipporah"]')).toHaveCount(1);
         if (step === 80 && id !== 'david') {
            const michal = canvas.locator('.gen-stub').filter({ has: page.locator('.gen-spouse[data-from="david"][data-to="michal"]') });
            await expect(michal.locator('text')).toHaveText(lang === 'it' ? '= Mical ↖' : '= Michal ↖');
         }
         if (step === 64 && id !== 'david') await expect(name('meraioth-son-of-zerahiah')).toBeVisible();
         if (id === 'jacob' && step === 80) await expect(name('abijah-son-of-rehoboam')).toBeVisible();
         if (id === 'david') {
            const count = canvas.locator('.gen-stub').filter({ has: page.locator('[data-to="michal"]') });
            await expect(count.locator('text')).toHaveText(lang === 'it' ? '= Mical +1 →' : '= Michal +1 →');
            if (step === 64 && lang === 'en') await expectFullCount(count.locator('text'));
         }
         if (step === 64 && (id === 'jacob' || id === 'david')) await expectNamedEnds(canvas, 'esau', 'oholibamah-wife-of-esau');
         if (id === 'jacob' && step === 64) {
            await expectStubOwnership(canvas, id);
            const rachel = canvas.locator('.gen-stub').filter({ has: page.locator('.gen-spouse[data-from="jacob"][data-to="rachel"]') });
            await expect(rachel.locator('text')).toHaveText(lang === 'it' ? '= Rachele →' : '= Rachel →');
         }
         if (id === 'abraham') {
            await expectNamedEnds(canvas, 'esau', 'oholibamah-wife-of-esau');
            await expectStubOwnership(canvas, id);
            const children = canvas.locator('.gen-stub').filter({ has: page.locator('path[data-from="abraham"][data-peers~="zimran"]') });
            expect((await children.locator('text').boundingBox())!.y).toBeGreaterThan((await name(id).boundingBox())!.y);
            if (step === 64) {
               await expectChildren(canvas, id, 'Zimran', 4);
               await expect(name('ahab')).toBeVisible();
               if (lang === 'it') {
                  const enos = (await name('enosh').boundingBox())!;
                  const ieoram = (await name('jehoram-king-of-israel').boundingBox())!;
                  expect(Math.max(Math.abs(ieoram.y - enos.y), ieoram.x - enos.x - enos.width)).toBeGreaterThanOrEqual(7);
               }
               await expect(canvas.locator('.gen-stub path[data-from="esau"][data-to="oholibamah-wife-of-esau"]')).toHaveCount(1);
               await expect(canvas.locator('.gen-stub path[data-from="athaliah-queen-of-judah"][data-to="ahaziah-king-of-judah"]')).toHaveCount(1);
            }
            continue;
         }
         if (id === 'jacob' && step === 80) {
            await expectChildren(canvas, id, lang === 'it' ? 'Beniamino' : 'Benjamin', 10);
            await expectStubOwnership(canvas, id);
            const spouses = canvas.locator('.gen-stub').filter({ has: page.locator('.gen-spouse[data-from="jacob"]') });
            await expect(spouses).toHaveCount(2);
            await expect(spouses.filter({ has: page.locator('[data-peers~="bilhah"][data-peers~="zilpah"]') }).locator('text'))
               .toHaveText(lang === 'it' ? '= Zilpa, Bila ←' : '= Zilpah, Bilhah ←');
            await expect(spouses.filter({ has: page.locator('[data-to="rachel"]') }).locator('text'))
               .toHaveText(lang === 'it' ? '= Rachele →' : '= Rachel →');
            await expectAchan(canvas, lang);
         }
         if (id === 'david' && step === 80 || id === 'jesus' && step === 64) await expectRachelGap(canvas);
         if (id === 'david') {
            await expectStubOwnership(canvas, id);
            for (const king of ['rehoboam', 'abijah-son-of-rehoboam']) await expect(name(king)).toBeVisible();
            if (step === 80) for (const person of ['laban', 'bethuel']) await expect(name(person)).toBeVisible();
         }
         if (id === 'jesus') {
            if (step === 80) await expect(name('aaron')).toBeVisible();
            if (step === 64) await expect(name('nahor-son-of-terah')).toBeVisible();
            const joseph = canvas.locator('[data-person="joseph-husband-of-mary"]');
            expect((await joseph.locator('text').boundingBox())!.x).toBeGreaterThan((await joseph.locator('circle:last-of-type').boundingBox())!.x);
         }
         await expect(name('judah-son-of-jacob')).toHaveText(lang === 'it' ? 'Giuda' : 'Judah');
         if (step === 80 && id !== 'jesus') {
            await expect(name('arpachshad')).toHaveText(lang === 'it' ? 'Arpacsad' : 'Arpachshad');
            if (id === 'jacob') await expect(name('leah')).toHaveText(lang === 'it' ? 'Lea' : 'Leah');
         }
         if (id === 'jacob') continue;
         if (step === 64) {
            await expect(name('abraham')).toHaveText(lang === 'it' ? 'Abraamo' : 'Abraham');
            await expect(name('jacob')).toHaveText(lang === 'it' ? 'Giacobbe' : 'Jacob');
         }
         if (id === 'david' && step === 80) {
            const son = canvas.locator('[data-person="absalom"]');
            await expect(son.locator('text')).toBeVisible();
            expect(await son.evaluate(el => {
               const dot = el.querySelector('circle:last-of-type')!.getBoundingClientRect();
               const label = el.querySelector('text')!.getBoundingClientRect();
               return Math.abs(dot.y + dot.height / 2 - label.y - label.height / 2);
            })).toBeLessThan(12);
         }
         await expect(name('bath-sheba')).toHaveText(lang === 'it' ? 'Betsabea' : 'Bath-sheba');
         // Maacah is a minor shown as David's spouse only when his family is selected.
         if (id === 'jesus') await expect(canvas.locator('[data-person="maacah-wife-of-david"]')).toHaveCount(0);
         else await expect(name('maacah-wife-of-david')).toHaveText(lang === 'it' ? 'Maaca' : 'Maacah');
         if (id === 'jesus' && step === 64) {
            await expect(name('solomon')).toHaveText(lang === 'it' ? 'Salomone' : 'Solomon');
            await expect(name('rehoboam')).toHaveText(lang === 'it' ? 'Roboamo' : 'Rehoboam');
            await expect(canvas.locator('[data-person="rehoboam"] .gen-name-leader')).toHaveCount(0);
         }
         if (id === 'david' && step === 64) {
            if (lang === 'it') await expect(name('abel')).toHaveText('Abele');
            // The direct curve from Athaliah to Ahaziah ran behind five names on the trunk.
            for (const [from, to] of [['athaliah-queen-of-judah', 'ahaziah-king-of-judah'], ['ahaziah-king-of-judah', 'athaliah-queen-of-judah']]) {
               await expect(canvas.locator(`.gen-stub path[data-from="${from}"][data-to="${to}"]`)).toHaveCount(1);
            }
         }
         if (id === 'david') {
            const stub = canvas.locator('.gen-stub').filter({ has: page.locator('path[data-from="david"][data-peers~="amnon-son-of-david"]') });
            // Leave room for both kings below Solomon. Both languages account for the same children.
            const text = step === 80 ? ['Jerimoth, Amnon, 16 more', 'Ierimot, Amnon, altri 16'] :
               ['Amnon, 16 more', 'Amnon, altri 16'];
            await expect(stub.locator('text')).toHaveText('↓ ' + text[lang === 'it' ? 1 : 0]);
            expect((await stub.locator('path').getAttribute('data-peers'))!.split(' ')).toHaveLength(step === 80 ? 18 : 17);
         }
      }
      if (id === 'jesus' || id === 'david') {
         await out.click();
         await expect(canvas).not.toHaveAttribute('data-settling');
         await expect(page.locator('.gen-zoom')).toHaveText('51%');
         await expect(name('abraham')).toHaveText(lang === 'it' ? 'Abraamo' : 'Abraham');
         if (id === 'jesus' && lang === 'en') {
            await canvas.evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
            const header = (await page.locator('.sidebar').boundingBox())!;
            expect((await canvas.boundingBox())!.y).toBeGreaterThanOrEqual(header.y + header.height);
            expect((await name('athaliah-queen-of-judah').boundingBox())!.y).toBeGreaterThan(header.y + header.height);
         }
         for (const length of await canvas.locator('.gen-name-leader').evaluateAll(lines => lines.map(line => {
            const box = line.getBoundingClientRect();
            return Math.hypot(box.width, box.height);
         }))) expect(length).toBeLessThanOrEqual(84);
      }
   }
});

for (const lang of ['en', 'it']) test(`desktop: Jacob and Bath-sheba stay named in Jesus’s tree at 64% in ${lang}`, async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo));
   await page.setViewportSize({ width: 1440, height: 900 });
   await page.unroute('**/generated/timeline/**');
   await gotoReady(page, '/timeline/genealogy?sel=jesus&lang=' + lang);
   const out = page.getByRole('button', { name: lang === 'it' ? 'Riduci' : 'Zoom out', exact: true });
   await out.click();
   await out.click();
   await expect(page.locator('.gen-viewport')).not.toHaveAttribute('data-settling');
   await expect(page.locator('.gen-zoom')).toHaveText('64%');
   await expect(page.locator('[data-person="jacob"] text')).toHaveText(lang === 'it' ? 'Giacobbe' : 'Jacob');
   await expect(page.locator('[data-person="bath-sheba"] text')).toHaveText(lang === 'it' ? 'Betsabea' : 'Bath-sheba');
});

test('real data: highlighted names remain disjoint through the zoom ladder and Whole tree', async ({ page }, testInfo) => {
   await page.unroute('**/generated/timeline/**');
   for (const id of ['david', 'jesus']) {
      await gotoReady(page, '/timeline/genealogy?sel=' + id);
      const canvas = page.locator('.gen-viewport');
      await expect(canvas.locator('.gen-halo')).toBeAttached();
      await scrollTreeSection(canvas, isMobileProject(testInfo));
      const zoomOut = page.getByRole('button', { name: 'Zoom out' });
      const measure = () => canvas.evaluate(el => {
         const box = el.getBoundingClientRect();
         const names = [...el.querySelectorAll('.gen-person text, .gen-stub text')].map(n => n.getBoundingClientRect())
            .filter(r => r.right > box.left && r.left < box.right && r.bottom > box.top && r.top < box.bottom);
         return names.reduce((count, a, i) => count + names.slice(i + 1).filter(b =>
            Math.min(a.right, b.right, box.right) > Math.max(a.left, b.left, box.left) &&
            Math.min(a.bottom, b.bottom, box.bottom) > Math.max(a.top, b.top, box.top)).length, 0);
      });
      for (let step = 0; step < 7; step++) {
         expect(await measure(), id + ' step ' + step).toBe(0);
         if (step >= 3) await expect(canvas.locator('.gen-stub')).toHaveCount(0);
         if (await zoomOut.isDisabled()) break;
         await zoomOut.click();
         // (A step soon after another keeps the last names at the new scale until the tree settles.)
         await expect(canvas).not.toHaveAttribute('data-settling');
      }
      await page.getByRole('button', { name: 'Whole tree' }).click();
      await expect(canvas).not.toHaveAttribute('data-settling');
      expect(await measure(), id + ' Whole tree').toBe(0);
      await expect(canvas.locator('.gen-stub')).toHaveCount(0);
   }
});

test('real data: Whole tree keeps the two explicit lineage endpoints labelled', async ({ page }, testInfo) => {
   await page.unroute('**/generated/timeline/**');
   await page.goto('/timeline/genealogy?line=adam-to-jacob', { waitUntil: 'domcontentloaded' });
   const canvas = page.locator('.gen-viewport');
   await expect(canvas.locator('.gen-halo')).toBeAttached();
   await scrollTreeSection(canvas, isMobileProject(testInfo));
   await page.getByRole('button', { name: 'Whole tree' }).click();
   for (const name of ['Adam', 'Jacob']) {
      const label = dotFor(canvas, name).locator('..').locator('text');
      await expect(label).toHaveText(name);
      await expectInside(canvas, label);
   }
});

test('real data: Jesus’s Whole tree names his line from Abraham through David', async ({ page }, testInfo) => {
   test.skip(isMobileProject(testInfo), 'The census covers the phone; the line is named in one column on desktop.');
   await page.unroute('**/generated/timeline/**');
   await gotoReady(page, '/timeline/genealogy?sel=jesus');
   const canvas = page.locator('.gen-viewport');
   await expect(canvas.locator('.gen-halo')).toBeAttached();
   await mainOnly(page, false);
   await scrollTreeSection(canvas, false);
   await page.getByRole('button', { name: 'Whole tree' }).click();
   // The extra generations now leave room for Isaac at 1440 and Abraham at 1600.
   for (const width of [1440, 1600]) {
      if (width === 1600) {
         await page.setViewportSize({ width, height: 900 });
         await page.getByRole('button', { name: 'Whole tree' }).click();
      }
      for (const name of [width === 1440 ? 'Isaac' : 'Abraham', 'Jacob', 'Judah', 'Perez', 'David', 'Jesus']) {
         const label = dotFor(canvas, name).locator('..').locator('text');
         await expect(label).toHaveText(name);
         await expectInside(canvas, label);
      }
   }
});

test('real data: Ruth’s phone tree draws no solid line out of the box or through a name', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo), 'The 390 × 844 phone opening.');
   await page.setViewportSize({ width: 390, height: 844 });
   await page.unroute('**/generated/timeline/**');
   await gotoReady(page, '/timeline/genealogy?sel=ruth');
   const canvas = page.locator('.gen-viewport');
   const drawing = canvas.locator('[data-tree-drawing][data-selected="ruth"]');
   await expect(drawing.locator('.gen-halo')).toBeAttached({ timeout: 20_000 });
   await scrollTreeSection(canvas, true);
   await page.evaluate(() => document.fonts.ready);
   expect(await drawing.evaluate(el => {
      const box = el.closest('svg')!.getBoundingClientRect();
      const solid = [...el.querySelectorAll(['gen-link', 'gen-spouse']
         .map(kind => `path.${kind}:not(.gen-faint):not([data-preview-link])`).join(', '))]
         .filter(path => !path.closest('.gen-stub')) as SVGPathElement[];
      const names = [...el.querySelectorAll('.gen-person text')].map(text => [text, (text as SVGTextElement).getBBox()] as const);
      return solid.flatMap(path => {
         const length = path.getTotalLength(), m = path.getScreenCTM()!, problems: string[] = [];
         const name = `${path.getAttribute('data-from')} → ${path.getAttribute('data-to')}`;
         if (path.matches('.gen-spouse')) {
            // A marriage with one partner out of the box is a stub pair ("= Maacah ←"), not a gold line leaving it.
            const outside = [0, length].map(at => {
               const p = path.getPointAtLength(at), x = m.a * p.x + m.e, y = m.d * p.y + m.f;
               return x < box.left - .5 || x > box.right + .5 || y < box.top - .5 || y > box.bottom + .5;
            });
            if (outside[0] !== outside[1]) problems.push('out of box: ' + name);
         }
         const ends = [path.getAttribute('data-from'), path.getAttribute('data-to')];
         for (const [text, b] of names) {
            if (ends.includes(text.closest('.gen-person')!.getAttribute('data-person'))) continue;
            for (let at = 0; at <= length; at += 1) {
               const p = path.getPointAtLength(at);
               if (p.x > b.x + 1 && p.x < b.x + b.width - 1 && p.y > b.y + 1 && p.y < b.y + b.height - 1) {
                  problems.push(`${name} through ${text.textContent}`);
                  break;
               }
            }
         }
         return problems;
      });
   })).toEqual([]);
});

test('real data: David’s Whole tree keeps the nearby highlighted branches named', async ({ page }, testInfo) => {
   await page.unroute('**/generated/timeline/**');
   await gotoReady(page, '/timeline/genealogy?sel=david');
   const canvas = page.locator('.gen-viewport');
   await expect(canvas.locator('.gen-halo')).toBeAttached();
   await scrollTreeSection(canvas, isMobileProject(testInfo));
   // On the phone Ruth is just off screen and named by Boaz's marriage stub.
   const mobile = isMobileProject(testInfo);
   if (mobile) {
      const ruth = canvas.getByRole('button', { name: 'Spouse of Boaz: Ruth' });
      await expect(ruth.locator('text')).toHaveText('= Ruth →');
      await expectInside(canvas, ruth.locator('text'));
   } else {
      await expectInside(canvas, dotFor(canvas, 'Ruth'));
      await expectInside(canvas, dotFor(canvas, 'Uriah (the Hittite)'));
   }
   for (const name of ['David', 'Abraham', 'Judah', mobile ? 'Boaz' : 'Ruth', 'Jesse']) {
      const label = dotFor(canvas, name).locator('..').locator('text');
      await expect(label).toHaveText(name);
      await expectInside(canvas, label);
   }
   await page.getByRole('button', { name: 'Whole tree' }).click();
   for (const name of ['David', 'Isaac', 'Judah', 'Perez', 'Jesse', mobile ? 'Terah' : 'Boaz']) {
      const label = dotFor(canvas, name).locator('..').locator('text');
      await expect(label).toHaveText(name);
      await expectInside(canvas, label);
   }
   await expect(canvas.locator('.gen-person:not(.gen-lit) text')).toHaveCount(0);
   const marriage = canvas.locator('path.gen-spouse.gen-lit[data-from="boaz"][data-to="ruth"]');
   await expect(marriage).toHaveCSS('opacity', '1');
   await expect(marriage).toHaveCSS('stroke', await canvas.locator('ellipse.gen-spouse').first().evaluate(el => getComputedStyle(el).stroke));
});

test('real data: a long highlighted marriage keeps the ring colour even on a faint route', async ({ page }) => {
   // Jacob and Rachel remain highlighted on a long route from Adam’s opening.
   await page.unroute('**/generated/timeline/**');
   await gotoReady(page, '/timeline/genealogy?sel=adam');
   const canvas = page.locator('.gen-viewport');
   await expect(canvas.locator('.gen-halo')).toBeAttached();
   await page.getByRole('button', { name: 'Whole tree' }).click();
   const marriage = canvas.locator('path.gen-spouse.gen-faint.gen-lit[data-from="jacob"][data-to="rachel"]');
   await expect(marriage).toHaveCSS('opacity', '1');
   await expect(marriage).toHaveCSS('stroke', await canvas.locator('ellipse.gen-spouse').first().evaluate(el => getComputedStyle(el).stroke));
});

test('real data: a pinch on the largest tree only transforms the live drawing until release', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   await page.unroute('**/generated/timeline/**');
   await gotoReady(page, '/timeline/genealogy?sel=gaddiel');
   await page.getByRole('button', { name: /filters/i }).click();
   await page.getByRole('button', { name: 'All', exact: true }).click();
   await page.getByRole('button', { name: 'Done', exact: true }).click();
   // The select lists everyone loaded (review #14), so it no longer counts the people shown: the count in the sheet does.
   await page.getByRole('button', { name: 'Filters, 1 active' }).click();
   await expect(page.locator('.gen-count')).toHaveText(/^1,821 people shown$/);
   await page.getByRole('button', { name: 'Done', exact: true }).click();
   const canvas = page.locator('.gen-viewport'), layer = canvas.locator('[data-tree-drawing]');
   await scrollTreeSection(canvas, true);
   await page.evaluate(() => document.fonts.ready);
   const start = await layer.getAttribute('transform');
   const geometry = () => layer.evaluate(el => [...el.children].map(node => node.outerHTML).join(''));
   const original = await geometry();
   const box = (await canvas.boundingBox())!;
   const x = Math.round(box.x + box.width / 2), y = Math.round(box.y + box.height / 2);
   const touch = (distance: number) => [{ x: x - distance, y, id: 1 }, { x: x + distance, y, id: 2 }];
   const cdp = await page.context().newCDPSession(page);
   await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: touch(120) });
   for (const distance of [95, 70, 45, 20, 10]) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: touch(distance) });
   }
   await expect(layer).not.toHaveAttribute('transform', start!);
   await expect(layer).toHaveAttribute('data-tree-preview', '');
   expect(await geometry()).toBe(original);
   await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
   await expect(layer).not.toHaveAttribute('data-tree-preview');
   expect(await geometry()).not.toBe(original);
   await page.getByRole('button', { name: 'Whole tree' }).click();
   await expect(canvas.locator('.gen-stub')).toHaveCount(0);
});

for (const lang of ['en', 'it']) {
   test(`distant marriages have named ends beyond the featured trees in ${lang}`, async ({ page }, testInfo) => {
      const mobile = isMobileProject(testInfo);
      await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 });
      await page.unroute('**/generated/timeline/**');
      const selections = mobile ? ['bath-sheba', 'joseph', 'rachel'] : ['bath-sheba', 'joseph', 'keturah', 'moses'];
      for (const id of selections) {
         await gotoReady(page, '/timeline/genealogy?sel=' + id + '&lang=' + lang);
         const [from, to, name] = id === 'keturah' ? ['esau', 'oholibamah-wife-of-esau', lang === 'it' ? 'Oolibama' : 'Oholibamah'] :
            id === 'bath-sheba' ? ['bath-sheba', 'david', lang === 'it' ? 'Davide' : 'David'] :
            ['david', 'michal', lang === 'it' ? 'Mical' : 'Michal'];
         await expect(page.locator('.gen-zoom')).toHaveText('100%');
         const stub = page.locator('.gen-stub').filter({ has: page.locator(`.gen-spouse[data-from="${from}"][data-to="${to}"]`) });
         await expect(stub.locator('text')).toContainText(name);
         await expect(page.locator(`path.gen-spouse:not(.gen-stub-stem):not([data-preview-link]):is([data-from="${from}"][data-to="${to}"],[data-from="${to}"][data-to="${from}"])`)).toHaveCount(0);
         if (id === 'bath-sheba' && (!mobile || lang === 'en')) {
            await page.getByRole('button', { name: /^(Zoom out|Riduci)$/ }).click();
            await expect(page.locator('.gen-zoom')).toHaveText('80%');
            await expect(page.locator('.gen-viewport')).not.toHaveAttribute('data-settling');
            await expect(stub.locator('text')).toHaveText(`= ${name} ↙`);
         }
      }
      if (!mobile) {
         await gotoReady(page, '/timeline/genealogy?sel=isaac&lang=' + lang);
         const canvas = page.locator('.gen-viewport');
         for (const zoom of ['80%', '64%']) {
            await page.getByRole('button', { name: /^(Zoom out|Riduci)$/ }).click();
            await expect(page.locator('.gen-zoom')).toHaveText(zoom);
            await expect(canvas).not.toHaveAttribute('data-settling');
         }
         await expectNamedEnds(canvas, 'moses', 'zipporah');
      }
   });

   test(`tapping each visible child in Bath-sheba’s grouped stub selects that child in ${lang}`, async ({ page }, testInfo) => {
      test.skip(!isMobileProject(testInfo));
      await page.setViewportSize({ width: 390, height: 844 });
      await page.unroute('**/generated/timeline/**');
      for (const [id, name] of [['solomon', 'Salomone'], ['nathan-son-of-david', 'Natan'], ['shammua-son-of-david', 'Sammua']]) {
         await gotoReady(page, '/timeline/genealogy?sel=bath-sheba&lang=' + lang);
         const word = lang === 'it' ? name : id.split('-')[0];
         const part = page.locator('.gen-stub text tspan').filter({ hasText: word });
         await expect(part).toBeVisible();
         await part.tap();
         await expect(page.locator('[data-tree-drawing]')).toHaveAttribute('data-selected', id);
      }
   });
}

for (const lang of ['en', 'it']) test(`two people of one name read differently on the tree in ${lang}`, async ({ page }) => {
   await page.unroute('**/generated/timeline/**');
   // Jehoiachin's tree shows two Zedekiahs: his own son, and Josiah's, the last king.
   await gotoReady(page, '/timeline/genealogy?sel=jehoiachin&lang=' + lang);
   await expect(page.locator('.gen-viewport')).not.toHaveAttribute('data-settling');
   const people = await page.locator('.gen-person:has(text)').evaluateAll(nodes => nodes.map(node => ({
      title: node.querySelector('title')?.textContent ?? '', drawn: [...node.querySelectorAll('text')].map(text => text.textContent).join('') })));
   const name = lang === 'it' ? 'Sedechia' : 'Zedekiah', two = people.map(p => p.drawn).filter(drawn => drawn.startsWith(name));
   expect(two).toHaveLength(2);
   expect(two).toContainEqual(expect.stringMatching(lang === 'it' ? /^Sedechia \(figlio di (Giosia|Ioiachin)\)$/ : /^Zedekiah \(son of (Josiah|Jehoiachin)\)$/));
   for (const key of ['title', 'drawn'] as const) expect(new Set(people.map(p => p[key])).size, key).toBe(people.length);
   // Voice control needs the drawn text within the accessible name (WCAG 2.5.3).
   expect(people.filter(({ title, drawn }) => !title.includes(drawn))).toEqual([]);
   // All texts, a name and its own second line too, keep 2px apart.
   expect(await page.locator('.gen-person text, .gen-stub text').evaluateAll(texts => {
      const boxes = texts.map(el => ({ text: el.textContent, box: el.getBoundingClientRect() }));
      return boxes.flatMap(({ text, box: a }, i) => boxes.slice(0, i).filter(({ box: b }) =>
         Math.hypot(Math.max(0, b.left - a.right, a.left - b.right), Math.max(0, b.top - a.bottom, a.top - b.bottom)) < 2)
         .map(other => [text, other.text]));
   })).toEqual([]);
});

test('Tab into the tree clears the sticky header and reaches a visible marker', async ({ page }, testInfo) => {
   test.skip(!isMobileProject(testInfo));
   await page.setViewportSize({ width: 390, height: 844 });
   await page.unroute('**/generated/timeline/**');
   await gotoReady(page, '/timeline/genealogy?sel=bath-sheba&lang=it');
   const canvas = page.locator('.gen-viewport');
   await canvas.focus();
   await page.keyboard.press('Shift+Tab');
   await expect(page.locator('.ui-input:focus')).toBeVisible();
   await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
   const header = (await page.locator('.sidebar').boundingBox())!;
   const bottom = header.y + header.height;
   expect((await canvas.boundingBox())!.y).toBeLessThan(bottom);
   await page.keyboard.press('Tab');
   await expect(canvas).toBeFocused();
   await expect.poll(async () => (await canvas.boundingBox())!.y).toBeGreaterThanOrEqual(bottom);
   await page.keyboard.press('Tab');
   const marker = canvas.locator('.gen-pill:focus');
   await expect(marker).toBeInViewport({ ratio: 1 });
   expect((await marker.boundingBox())!.y).toBeGreaterThanOrEqual(bottom);
});
