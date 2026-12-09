/* Run against a local preview using the installed frontend Playwright:
 * flock /tmp/claude-1000/bibliamap-perf.lock node docs/design/mobile/audit.js http://127.0.0.1:5197 /tmp/bibliamap-after
 * Keep the JSON outside the repo. Only the English 390px PNGs and one landscape Spiral capture are kept.
 */
const { createRequire } = require('node:module');
const { mkdir, writeFile } = require('node:fs/promises');
const { resolve, join } = require('node:path');
const { chromium, devices } = createRequire(resolve(__dirname, '../../../frontend/package.json'))('@playwright/test');

const PHASE = 'after';
const base = process.argv[2] ?? 'http://127.0.0.1:5197';
const out = process.argv[3] ?? '/tmp/bibliamap-' + PHASE;
const captures = process.argv[4] ?? join(__dirname, PHASE);
const sizes = [[360, 800], [390, 844], [414, 896], [768, 1024], [844, 390]];
const only = process.argv[5]?.split(',');
const routes = [
   ['home', '/'], ['about', '/about'], ['read', '/read/john/3'], ['verse', '/verse/john/3/16'],
   ['study', '/study'], ['insights', '/insights'], ['insights-chord', '/insights?tab=chord'],
   ['insights-clusters', '/insights?tab=clusters'], ['book', '/book/john'], ['research', '/research'],
   ['timeline-main', '/timeline'], ['timeline-regions', '/timeline/regions'], ['timeline-map', '/timeline/map'],
   ['timeline-genealogy', '/timeline/genealogy'], ['timeline-spiral', '/timeline/spiral'],
   ['timeline-prophecies', '/timeline/prophecies'], ['timeline-review', '/timeline/review'], ['styleguide', '/styleguide'],
].filter(([name]) => !only || only.includes(name));

async function measure(page) {
   return page.evaluate(() => {
      const root = document.documentElement;
      const key = el => el.tagName.toLowerCase() + [...el.classList].slice(0, 3).map(c => '.' + c).join('');
      const visible = el => {
         const box = el.getBoundingClientRect();
         return box.width > 0 && box.height > 0 && el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
      };
      const add = (bucket, el, value) => {
         const id = key(el);
         bucket[id] ??= { count: 0, min: value, example: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 90) };
         bucket[id].count++;
         if (Array.isArray(value)) bucket[id].min = value.map((v, i) => Math.min(v, bucket[id].min[i]));
         else bucket[id].min = Math.min(bucket[id].min, value);
      };
      const tiny = {}, small = {}, focusRegions = {};
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
         const node = walker.currentNode, el = node.parentElement;
         if (!node.nodeValue.trim() || !visible(el) || el.closest('.visually-hidden,.sr-only,script,style,title')) continue;
         const style = getComputedStyle(el);
         if (style.clipPath !== 'none') continue;
         const matrix = el instanceof SVGGraphicsElement ? el.getScreenCTM() : null;
         const px = parseFloat(style.fontSize) * (matrix ? Math.hypot(matrix.c, matrix.d) : 1);
         // Ignore subpixel CSS rounding at an exact 11px token.
         if (px < 10.99) add(tiny, el, +px.toFixed(2));
      }
      const probe = document.createElement('span');
      probe.style.cssText = 'position:absolute; visibility:hidden; width:var(--tap-min)';
      document.body.append(probe);
      const target = probe.getBoundingClientRect().width;
      probe.remove();
      const tapSelectors = [
         'a[href]', 'button', 'input:not([type=hidden])', 'select', 'textarea', 'summary',
         '[role=button]', '[role=tab]', '[role=slider]', '[role=option]', '[role=separator][tabindex]', '[tabindex="0"]',
      ];
      for (const el of document.querySelectorAll(tapSelectors.join(','))) {
         if (!visible(el) || el.matches(':disabled') || el.closest('[inert], .visually-hidden, .sr-only')) continue;
         // A visible associated label also activates its checkbox/radio. Measure that target
         // instead of the native square when the label supplies a larger clickable box.
         const label = el.matches('input[type=checkbox], input[type=radio]') ? [...el.labels].find(visible) : null;
         const targetBox = label?.getBoundingClientRect() ?? el.getBoundingClientRect();
         const style = getComputedStyle(el);
         if (el.matches('a') && style.display === 'inline' && !(el instanceof SVGElement)) continue;
         let { left, right, top, bottom } = targetBox;
         // Measure positioned pseudo hit areas as well as painted boxes. Account for clipping
         // ancestors, but not scroll viewports (their contents can be scrolled into reach).
         for (const pseudo of ['::before', '::after']) {
            const s = getComputedStyle(el, pseudo);
            if (s.content !== 'none' && s.position === 'absolute' && s.pointerEvents !== 'none' &&
               [s.left, s.right, s.top, s.bottom].every(v => v.endsWith('px'))) {
               left = Math.min(left, el.getBoundingClientRect().left + parseFloat(s.left));
               right = Math.max(right, el.getBoundingClientRect().right - parseFloat(s.right));
               top = Math.min(top, el.getBoundingClientRect().top + parseFloat(s.top));
               bottom = Math.max(bottom, el.getBoundingClientRect().bottom - parseFloat(s.bottom));
            }
         }
         for (let parent = el.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
            const s = getComputedStyle(parent);
            if (!['clip', 'hidden'].includes(s.overflowX) && !['clip', 'hidden'].includes(s.overflowY)) continue;
            const r = parent.getBoundingClientRect();
            if (['clip', 'hidden'].includes(s.overflowX)) { left = Math.max(left, r.left); right = Math.min(right, r.right); }
            if (['clip', 'hidden'].includes(s.overflowY)) { top = Math.max(top, r.top); bottom = Math.min(bottom, r.bottom); }
         }
         const w = right - left, h = bottom - top;
         if (w <= 0 || h <= 0) continue;
         if (w < target - 0.5 || h < target - 0.5) {
            // A focusable chart/scroller surface is not itself a button sized as a tap target.
            const bucket = el.matches('[role=group], [role=region], [role=img], [tabindex]:not([role],button,a)') ? focusRegions : small;
            add(bucket, el, [Math.round(w), Math.round(h)]);
         }
      }
      return { scrollWidth: root.scrollWidth, clientWidth: root.clientWidth, height: root.scrollHeight,
         theme: root.dataset.theme, lang: root.lang, coarse: matchMedia('(pointer: coarse)').matches,
         tiny, small, focusRegions, errors: [...document.querySelectorAll('main [role=alert]')].filter(visible).map(el => el.textContent.trim().slice(0, 180)) };
   });
}

const chartSelectors = {
   'timeline-main': '.main-drawing',
   'timeline-map': '.map-interaction', 'timeline-genealogy': '.gen-viewport',
   'timeline-spiral': '.spiral-drawing', 'timeline-prophecies': '.pf-drawing',
};

async function focusedChecks(page, name, capture) {
   const result = {};
   if (name === 'home') {
      result.topbar = await page.locator('.sidebar').evaluate(async bar => {
         const normal = bar.getBoundingClientRect().height;
         const text = bar.querySelector(matchMedia('(max-width: 760px)').matches ? '.search-trigger__short' : '.brand-title');
         text.style.fontSize = parseFloat(getComputedStyle(text).fontSize) * 2 + 'px';
         await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
         const box = bar.getBoundingClientRect(), contents = text.getBoundingClientRect();
         const offset = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--topbar-h'));
         const enlarged = { normal, zoomed: box.height, offset, contained: contents.top >= box.top && contents.bottom <= box.bottom };
         text.style.removeProperty('font-size');
         return enlarged;
      });
   } else if (name === 'timeline-map') {
      const show = page.locator('.map-lens-show');
      if (await show.isVisible()) await show.tap();
      await page.locator('.map-lens-head').scrollIntoViewIfNeeded();
      result.map = await page.evaluate(() => {
         const smallest = selector => {
            const sizes = [...document.querySelectorAll(selector)].map(node => {
               const matrix = node.getScreenCTM();
               return parseFloat(getComputedStyle(node).fontSize) * Math.hypot(matrix.c, matrix.d);
            });
            return sizes.length ? +Math.min(...sizes).toFixed(2) : null;
         };
         const buttons = [...document.querySelectorAll('.map-lens-head button')].map(button => {
            const box = button.getBoundingClientRect();
            const hits = [2, box.width - 2].every(dx => [2, box.height - 2].every(dy =>
               document.elementFromPoint(box.left + dx, box.top + dy)?.closest('button') === button));
            return { width: box.width, height: box.height, hits };
         });
         return { main: smallest('.map-interaction svg text'), lens: smallest('.map-lens svg text'),
            headHeight: document.querySelector('.map-lens-head').getBoundingClientRect().height, buttons };
      });
   } else if (name === 'timeline-spiral') {
      const trigger = page.locator('.tl-filters-button');
      await trigger.tap();
      const close = page.locator('dialog[open] .ui-sheet__close');
      await close.waitFor();
      result.sheetClose = await close.evaluate(button => ({ width: button.offsetWidth, height: button.offsetHeight }));
      await close.tap();
      result.expandedEras = await page.locator('.spiral-eras [aria-expanded=true]').count();
   } else if (name === 'verse') {
      const bar = page.locator('.vs-studied__bar');
      const note = bar.getByRole('button', { name: /^(Add a note|Aggiungi una nota)$/ });
      await note.focus();
      await page.keyboard.press('Shift+Tab');
      const closedOrder = await page.evaluate(() => document.activeElement?.matches('a[href^="https://www.jw.org/finder"]'));
      await note.tap();
      await bar.locator('textarea').waitFor();
      await bar.locator('textarea').focus();
      await page.keyboard.press('Shift+Tab');
      const openOrder = await page.evaluate(() => document.activeElement?.matches('button:has(.lucide-a-arrow-up)'));
      const editorLast = await bar.evaluate(el => el.lastElementChild.matches('.vs-studied__note')
         && el.lastElementChild.getBoundingClientRect().top >= [...el.querySelectorAll(':scope > button')]
            .at(-1).getBoundingClientRect().bottom);
      result.verseActions = { closedOrder, openOrder, editorLast, gap: await bar.evaluate(el => getComputedStyle(el).columnGap) };
      if (capture) {
         await bar.scrollIntoViewIfNeeded();
         await capture('verse-390-detail.png');
      }
   }
   return result;
}

async function run() {
   await mkdir(out, { recursive: true });
   await mkdir(captures, { recursive: true });
   const browser = await chromium.launch();
   const checks = [];
   try {
      for (const [width, height] of sizes) for (const theme of ['dark', 'light']) for (const lang of ['en', 'it']) {
         const context = await browser.newContext({ ...devices['Pixel 7'], viewport: { width, height }, screen: { width, height },
            deviceScaleFactor: 1, reducedMotion: 'reduce', serviceWorkers: 'block' });
         await context.addInitScript(({ theme, lang }) => {
            localStorage.setItem('bibliamap-theme', theme);
            localStorage.setItem('bibliamap-lang', lang);
         }, { theme, lang });
         const page = await context.newPage();
         page.setDefaultTimeout(5_000);
         for (const [name, path] of routes) {
            await page.goto(base + path, { waitUntil: 'load' });
            await page.locator('main h1').first().waitFor({ timeout: 15_000 });
            await page.locator('main .loading-shimmer').first().waitFor({ state: 'hidden', timeout: 15_000 });
            await page.evaluate(async () => {
               await document.fonts.ready;
               await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            });
            const result = await measure(page);
            if (result.theme !== theme || result.lang !== lang || !result.coarse) throw new Error('Wrong audit profile');
            const capture = width === 390 && lang === 'en'
               ? file => page.screenshot({
                  path: join(captures, theme === 'light' ? file.replace(/\.png$/, '-light.png') : file), animations: 'disabled',
               }) : null;
            if (capture) await capture(name + '-390.png');
            if (name === 'timeline-spiral' && width === 844 && theme === 'dark' && lang === 'en') {
               await page.locator('.spiral-overview').evaluate(el => {
                  const bar = document.querySelector('.sidebar').getBoundingClientRect();
                  window.scrollTo({ top: window.scrollY + el.getBoundingClientRect().top - bar.height, behavior: 'instant' });
               });
               await page.screenshot({ path: join(captures, 'timeline-spiral-844x390.png'), animations: 'disabled' });
            }
            const check = { name, width, viewportHeight: height, ...result };
            checks.push(check);
            try {
               Object.assign(check, await focusedChecks(page, name, capture));
            } catch (error) {
               check.focusedError = error.message.split('\n')[0];
            }
            if (capture && chartSelectors[name]) {
               const chart = page.locator(chartSelectors[name]).first();
               if (await chart.isVisible()) {
                  await chart.evaluate(el => el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }));
                  await capture(name + '-390-chart.png');
               }
            }
         }
         await context.close();
         console.log(`${width}×${height} ${theme} ${lang}: ${routes.length} pages`);
      }
   } finally {
      await browser.close();
      await writeFile(join(out, 'measurements.json'), JSON.stringify(checks, null, 2) + '\n');
   }
   const count = test => checks.filter(test).length;
   console.log(`${checks.length} page checks: ${count(x => x.scrollWidth !== x.clientWidth)} horizontal overflow, ${count(x => Object.keys(x.tiny).length)} with text flags, ${count(x => Object.keys(x.small).length)} with tap flags, ${count(x => x.errors.length)} with page alerts`);
}

run().catch(error => { console.error(error); process.exitCode = 1; });
