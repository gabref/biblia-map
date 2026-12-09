/* Screenshots of the email samples at 375 px and 700 px, from the installed frontend Playwright:
 * flock /tmp/claude-1000/bibliamap-perf.lock node docs/design/emails/screenshots.js
 * Write the samples first: UPDATE_EMAIL_SAMPLES=1 cargo test -p bibliamap-submissions --offline --test email_samples
 */
const { createRequire } = require('node:module');
const { mkdir, readdir } = require('node:fs/promises');
const { resolve, join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = createRequire(resolve(__dirname, '../../../frontend/package.json'))('@playwright/test');

const widths = [375, 700];
const remote = [];

(async () => {
   const names = (await readdir(__dirname)).filter(f => f.endsWith('.html') && f !== 'index.html').map(f => f.slice(0, -5)).sort();
   const out = join(__dirname, 'screenshots');
   await mkdir(out, { recursive: true });
   const browser = await chromium.launch();
   try {
      for (const width of widths) {
         const context = await browser.newContext({ viewport: { width, height: 800 }, deviceScaleFactor: 1, colorScheme: 'light' });
         // The samples load nothing remote; fail if one ever tries.
         await context.route(url => url.protocol !== 'file:', route => {
            remote.push(route.request().url());
            return route.abort();
         });
         const page = await context.newPage();
         for (const name of names) {
            await page.goto(pathToFileURL(join(__dirname, `${name}.html`)).href);
            await page.screenshot({ path: join(out, `${name}-${width}.png`), fullPage: true });
         }
         await context.close();
      }
   } finally {
      await browser.close();
   }
   if (remote.length) throw new Error(`remote loads: ${remote.join(', ')}`);
   console.log(`${names.length * widths.length} screenshots in ${out}`);
})().catch(err => {
   console.error(err);
   process.exit(1);
});
