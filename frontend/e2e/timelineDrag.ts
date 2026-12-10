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
