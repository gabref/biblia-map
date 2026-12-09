/* Screenshots of the email samples at 375 px and 700 px, plus 375 px with Chromium's forced dark
 * mode (a stand-in for the automatic darkening of Gmail and other clients), from the installed
 * frontend Playwright:
 * flock /tmp/claude-1000/bibliamap-perf.lock node docs/design/emails/screenshots.js
 * Write the samples first: UPDATE_EMAIL_SAMPLES=1 cargo test -p bibliamap-submissions --offline --test email_samples
 */
const { createRequire } = require('node:module');
const { mkdir, readdir } = require('node:fs/promises');
const { resolve, join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = createRequire(resolve(__dirname, '../../../frontend/package.json'))('@playwright/test');

const shots = [
   { suffix: '375', width: 375, dark: false },
   { suffix: '700', width: 700, dark: false },
   { suffix: '375-dark', width: 375, dark: true },
];
const remote = [];

async function capture(names, out, dark, list) {
   const browser = await chromium.launch(dark ? { args: ['--blink-settings=forceDarkModeEnabled=true'] } : {});
   try {
      for (const { suffix, width } of list) {
         const context = await browser.newContext({ viewport: { width, height: 800 }, deviceScaleFactor: 1, colorScheme: dark ? 'dark' : 'light' });
         // The samples load nothing remote; fail if one ever tries.
         await context.route(url => url.protocol !== 'file:', route => {
            remote.push(route.request().url());
            return route.abort();
         });
         const page = await context.newPage();
         for (const name of names) {
            await page.goto(pathToFileURL(join(__dirname, `${name}.html`)).href);
            await page.screenshot({ path: join(out, `${name}-${suffix}.png`), fullPage: true });
         }
         await context.close();
      }
   } finally {
      await browser.close();
   }
}

(async () => {
   const names = (await readdir(__dirname)).filter(f => f.endsWith('.html') && f !== 'index.html').map(f => f.slice(0, -5)).sort();
   const out = join(__dirname, 'screenshots');
   await mkdir(out, { recursive: true });
   await capture(names, out, false, shots.filter(s => !s.dark));
   await capture(names, out, true, shots.filter(s => s.dark));
   if (remote.length) throw new Error(`remote loads: ${remote.join(', ')}`);
   console.log(`${names.length * shots.length} screenshots in ${out}`);
})().catch(err => {
   console.error(err);
   process.exit(1);
});
