import { expect, type Locator, type Page } from '@playwright/test';

/** Check paint attributes and real screen positions during a drag, before committing any layout. */
export async function checkTimelineDrag(page: Page, host: Locator, fixed: Locator, offsetX = 180, offsetY = 75, checkDuring?: (transform: string) => Promise<void>,
   /** How far the pointer moves; a chart that snaps to whole items (the canon band's chapters) needs more than half of one. */
   dragX = 70) {
   await host.scrollIntoViewIfNeeded();
   const bounds = (await host.boundingBox())!;
   const x = Math.max(bounds.x, 0) + offsetX;
   const y = await host.evaluate((el, { x, offsetY }) => {
      const bounds = el.getBoundingClientRect();
      // On phones the sticky strip can overlap the top of a tall drawing after scrollIntoView.
      for (let y = Math.max(bounds.top, 0) + offsetY; y < Math.min(bounds.bottom, innerHeight); y += 12) {
         const hit = document.elementFromPoint(x, y);
         if (hit && el.contains(hit) && !hit.closest('.tl-zone-handle')) return y;
      }
      throw new Error('No exposed chart surface for the drag');
   }, { x, offsetY });
   const track = host.locator('[data-window-track]').first();
   const clip = host.locator('[data-window-clip]').first();
   const xBefore = await fixed.evaluate(el => el.getBoundingClientRect().x);
   const url = page.url();
   await expect(track).toHaveCSS('transform', 'none');
   await expect(clip).toHaveCSS('clip-path', 'none');
   await page.mouse.move(x, y);
   await page.mouse.down();
   try {
      await page.mouse.move(x + dragX, y, { steps: 5 });
      await expect(track).toHaveCSS('transform', /^matrix\(1, 0, 0, 1, [1-9]/);
      await expect(clip).toHaveCSS('clip-path', /inset\(/);
      if (checkDuring) await checkDuring(await track.evaluate(el => getComputedStyle(el).transform));
      expect(await fixed.evaluate(el => el.getBoundingClientRect().x)).toBeCloseTo(xBefore, 2);
      await expect(page).toHaveURL(url);
   } finally { await page.mouse.up(); }
   await expect(track).toHaveCSS('transform', 'none');
   await expect(clip).toHaveCSS('clip-path', 'none');
}

export async function checkLivePeriodPan(page: Page, host: Locator, fixed: Locator, offsetX?: number, offsetY?: number,
   checkDuring?: (transform: string) => Promise<void>) {
   const strip = page.getByRole('group', { name: /Period shown/ });
   const box = strip.locator('.tl-period-window');
   const left = await box.evaluate(el => el.style.left);
   const range = () => strip.getByRole('slider').evaluateAll(grips => grips.map(el => el.getAttribute('aria-valuenow')).join('..'));
   const before = new URL(page.url()).searchParams.get('win');
   const writes = await page.evaluateHandle(initialWindow => {
      const windows: (string | null)[] = [];
      for (const method of ['pushState', 'replaceState'] as const) {
         const write = history[method].bind(history);
         history[method] = (...args) => {
            write(...args);
            const win = new URL(location.href).searchParams.get('win');
            if (win !== initialWindow) windows.push(win);
         };
      }
      return windows;
   }, before);
   let live: string | undefined;
   try {
      await checkTimelineDrag(page, host, fixed, offsetX, offsetY, async transform => {
         await expect.poll(() => box.evaluate(el => el.style.left)).not.toBe(left);
         live = await range();
         expect(live).not.toBe(before);
         expect(await writes.jsonValue()).toEqual([]);
         await checkDuring?.(transform);
      }, 200);
      await expect(page).toHaveURL(url => url.searchParams.get('win') === live && url.searchParams.getAll('win').length === 1);
      await expect.poll(range).toBe(live);
      expect(await writes.jsonValue()).toEqual([live]);
   } finally { await writes.dispose(); }
}

/** Native horizontal scrolling changes the visible band, not the selected date window. */
export async function checkPeriodWheel(page: Page, host: Locator) {
   const scroller = host.locator('..');
   const strip = page.getByRole('group', { name: /Period shown/ });
   const band = strip.locator('.tl-period-visible');
   await scroller.hover();
   await expect(band).toBeAttached();
   const url = page.url();
   const before = await band.evaluate(el => el.style.left + '/' + el.style.width);
   const scroll = await scroller.evaluate(el => ({ left: el.scrollLeft, max: el.scrollWidth - el.clientWidth }));
   await page.mouse.wheel(scroll.left < scroll.max / 2 ? 200 : -200, 0);
   await expect.poll(() => scroller.evaluate(el => el.scrollLeft)).not.toBe(scroll.left);
   await expect.poll(() => band.evaluate(el => el.style.left + '/' + el.style.width)).not.toBe(before);
   await expect(page).toHaveURL(url);
}
