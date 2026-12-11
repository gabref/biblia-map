// Run from frontend with Node 24+: node scripts/check-tree-crossings.mjs [main bf6c4bfb worktree]
// Compare historical layout code against the same compiled data without checking out another branch.
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from '@playwright/test';
import { stripTypeScriptTypes } from 'node:module';

const source = 'src/pages/timeline/genealogy/treeLayout.ts';
const people = new Map(['people', 'people-minor'].flatMap(file =>
   JSON.parse(readFileSync(new URL(`../public/generated/timeline/all/${file}.json`, import.meta.url))).people
      .map(person => [person.id, person])));
const selections = [...people.keys()].filter((_, i) => i % 7 === 0);

async function load(ref) {
   const ts = ref === 'worktree' ? readFileSync(new URL('../' + source, import.meta.url), 'utf8') :
      execFileSync('git', ['show', `${ref}:frontend/${source}`], { encoding: 'utf8' });
   // Use real English pill widths. Only the simple count/name substitutions
   // matter for geometry, so the sweep doesn't need to load the React dictionary runtime.
   const dictionary = JSON.stringify(new URL('../src/i18n/en.ts', import.meta.url).href);
   const js = stripTypeScriptTypes(ts.replace(/^import .* from '\.\.\/\.\.\/\.\.\/i18n';$/m,
      `import { en } from ${dictionary}; const translate = (_, key, vars) =>
         (en[key] ?? key).replaceAll('{count}', vars?.count).replaceAll('{name}', vars?.name);`)
      .replace(/^import .* from '\.\.\/\.\.\/\.\.\/timeline\/format\/text';$/m, 'const txt = value => value?.en ?? "";')
      .replace("'d3-shape'", JSON.stringify(import.meta.resolve('d3-shape'))));
   return (await import('data:text/javascript,' + encodeURIComponent(js))).treeLayout;
}

const radius = 10;
const distance2 = (x, y, a, b, px, py) => {
   const dx = a - x, dy = b - y;
   const t = Math.max(0, Math.min(1, ((px - x) * dx + (py - y) * dy) / (dx * dx + dy * dy || 1)));
   return (px - x - t * dx) ** 2 + (py - y - t * dy) ** 2;
};

function crossings({ nodes, links, colW, rowH }) {
   const byId = new Map(nodes.map(n => [n.id, n]));
   const cells = new Map(nodes.map(n => [n.row * 10000 + n.lane, n]));
   const min = nodes[0], rowOf = y => min.row + (y - min.y) / rowH, laneOf = x => min.lane + (x - min.x) / colW;
   let vertical = 0, any = 0;
   for (const link of links) {
      const from = byId.get(link.from), to = byId.get(link.to);
      const hit = (x, y, a, b) => {
         for (let r = Math.ceil(rowOf(Math.min(y, b) - radius)); r <= rowOf(Math.max(y, b) + radius); r++) {
            for (let l = Math.ceil(laneOf(Math.min(x, a) - radius)); l <= laneOf(Math.max(x, a) + radius); l++) {
               const dot = cells.get(r * 10000 + l);
               if (dot && dot !== from && dot !== to && distance2(x, y, a, b, dot.x, dot.y) <= radius ** 2) return true;
            }
         }
         return false;
      };
      const path = [...link.d.matchAll(/([MCVHL])([^MCVHL]*)/g)]
         .map(([, command, args]) => [command, args.trim().split(/[ ,]+/).map(Number)]);
      let x, y, crossed = false;
      const straight = from.x === to.x && path.every(([command, points]) =>
         command === 'V' || command !== 'H' && points.every((v, i) => i % 2 !== 0 || Math.abs(v - from.x) < 0.001));
      const ys = path.flatMap(([command, points]) => command === 'V' ? points : points.filter((_, i) => i % 2 === 1));
      if (straight) {
         for (let row = Math.ceil(rowOf(Math.min(...ys))); row <= Math.floor(rowOf(Math.max(...ys))); row++) {
            const found = cells.get(row * 10000 + from.lane);
            if (found && found !== from && found !== to) { vertical++; break; }
         }
      }
      for (const [command, v] of path) {
         if (command === 'M') [x, y] = v;
         else if (command === 'C') {
            const [a, b, c, d, e, f] = v;
            const steps = Math.max(4, Math.ceil((Math.abs(x - e) + Math.abs(y - f)) / 6));
            let px = x, py = y;
            for (let i = 1; i <= steps && !crossed; i++) {
               const t = i / steps, u = 1 - t;
               const qx = u ** 3 * x + 3 * u ** 2 * t * a + 3 * u * t ** 2 * c + t ** 3 * e;
               const qy = u ** 3 * y + 3 * u ** 2 * t * b + 3 * u * t ** 2 * d + t ** 3 * f;
               crossed = hit(px, py, qx, qy);
               px = qx;
               py = qy;
            }
            x = e;
            y = f;
         } else {
            const a = command === 'V' ? x : v[0], b = command === 'H' ? y : v.at(-1);
            crossed = hit(x, y, a, b);
            x = a;
            y = b;
         }
         if (crossed) break;
      }
      any += Number(crossed);
   }
   return { vertical, any };
}

const args = process.argv.slice(2).filter(arg => arg !== '--browser-only');
const refs = args.length ? args : ['main', 'bf6c4bfb', 'worktree'];
const folder = new URL('../', import.meta.url);
const drawingSource = new URL('../src/pages/timeline/genealogy/treeDrawing.ts', import.meta.url);
const tracksSource = new URL('../src/pages/timeline/genealogy/treeTracks.ts', import.meta.url);
const tracksURL = 'data:text/javascript,' + encodeURIComponent(stripTypeScriptTypes(readFileSync(tracksSource, 'utf8')));
const { drawTree } = await import('data:text/javascript,' + encodeURIComponent(stripTypeScriptTypes(
   readFileSync(drawingSource, 'utf8')
      .replace("'./treeTracks'", JSON.stringify(tracksURL))
      .replace("'../../../timeline/format/text'", JSON.stringify(new URL('src/timeline/format/text.ts', folder).href))
      .replace("'../../../timeline/scale/packing'", JSON.stringify(new URL('src/timeline/scale/packing.ts', folder).href))
)));
const results = [];
for (const ref of process.argv.includes('--browser-only') ? [] : refs) {
   const treeLayout = await load(ref);
   const totals = { ref, layouts: 0, verticalLayouts: 0, verticalLinks: 0, anyLayouts: 0, anyLinks: 0 };
   const routes = { lines: 0, pillsOnly: 0, short: 0, medium: 0, long: 0, unshown: 0 };
   for (const selected of selections) for (const level of [0, 1]) for (const highlight of ['anc', 'desc']) {
      const layout = treeLayout(people, { selected, level, highlight, line: null, open: new Set() });
      if (layout.links.some(link => link.d === undefined)) {
         const byId = new Map(layout.nodes.map(n => [n.id, n]));
         const box = { left: 0, right: layout.width, top: 0, bottom: layout.height };
         const drawing = drawTree(layout, byId, byId.get(selected), 'en', box, box, 1, false);
         for (const key of Object.keys(routes)) routes[key] += drawing.linkCounts[key];
         layout.links = drawing.links.concat(drawing.spouses,
            drawing.stubs.map(s => ({ d: s.d, from: s.node.id, to: s.peer.id })));
      }
      const { vertical, any } = crossings(layout);
      totals.layouts++;
      totals.verticalLayouts += Number(vertical > 0);
      totals.verticalLinks += vertical;
      totals.anyLayouts += Number(any > 0);
      totals.anyLinks += any;
   }
   const stubbed = routes.short + routes.medium + routes.long;
   const considered = stubbed + routes.lines + routes.pillsOnly + routes.unshown;
   results.push(considered ? { ...totals, ...routes, considered, stubPct: +(100 * stubbed / considered).toFixed(2) } : totals);
}
if (results.length) console.table(results);
if (results.some(r => r.ref === 'worktree' && (r.verticalLinks || r.anyLinks))) process.exitCode = 1;

// Browser census uses actual SVG text bounds, not a reconstruction of past label placement.
// Both historical revisions are served from clean temporary archives against the same
// Chromium and at the same viewport sizes; the worktree is served as-is.
const desktop = { viewport: { width: 1440, height: 900 } };
const mobile = { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 } };
const featured = ['david', 'jesus', 'abraham', 'jacob', 'ruth', 'moses', 'paul', 'noah'];
const profiles = [
   ['desktop', desktop, 'en', 'light', featured],
   ['phone', mobile, 'en', 'light', featured],
   ['desktop', desktop, 'en', 'dark', ['david', 'jesus']],
   ['desktop', desktop, 'it', 'light', ['david', 'jesus']],
   ['phone', mobile, 'it', 'dark', ['jesus']],
];
const browserRows = [];

async function freePort() {
   const server = createServer();
   return new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', () => { const { port } = server.address(); server.close(() => resolve(port)); });
   });
}

async function revision(ref) {
   const root = fileURLToPath(folder);
   const cwd = mkdtempSync(join(tmpdir(), 'biblia-tree-census-'));
   const sources = ['src', 'scripts/vite-plugin-i18n-parts.mjs', 'index.html', 'package.json', 'vite.config.ts'];
   let child;
   try {
      if (ref === 'worktree') {
         for (const file of sources) cpSync(join(root, file), join(cwd, file), { recursive: true, filter: source => !/(^|\/)\.env(?:\.|$)/.test(source) });
      } else {
         // Only export source and the build entry points, never a developer's environment files.
         const paths = sources.map(file => 'frontend/' + file);
         const tracked = execFileSync('git', ['-C', join(root, '..'), 'ls-tree', '-r', '--name-only', ref, ...paths], { encoding: 'utf8' });
         if (tracked.split('\n').some(name => /(^|\/)\.env(?:\.|$)/.test(name))) {
            throw new Error(`The comparison revision ${ref} tracks environment files in the exported source`);
         }
         const archive = join(cwd, 'frontend.tar');
         execFileSync('git', ['-C', join(root, '..'), 'archive', '-o', archive, ref, ...paths]);
         execFileSync('tar', ['-xf', archive, '--strip-components=1', '-C', cwd]);
         rmSync(archive);
      }
      symlinkSync(join(root, 'node_modules'), join(cwd, 'node_modules'), 'dir');
      mkdirSync(join(cwd, 'public/generated'), { recursive: true });
      cpSync(join(root, 'public/generated/timeline'), join(cwd, 'public/generated/timeline'), { recursive: true });
      cpSync(join(root, 'public/generated/datasets.json'), join(cwd, 'public/generated/datasets.json'));
      const port = await freePort();
      const vite = join(root, 'node_modules/vite/bin/vite.js'), output = join(cwd, 'built');
      execFileSync(process.execPath, [vite, 'build', '--outDir', output, '--logLevel', 'warn'], { cwd });
      child = spawn(process.execPath, [vite, 'preview', '--outDir', output, '--host', '127.0.0.1',
         '--port', String(port), '--strictPort', '--bypass-lock'], { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
      const base = `http://127.0.0.1:${port}`;
      await new Promise((resolve, reject) => {
         let log = '';
         const timer = setTimeout(() => reject(new Error(`Vite did not start for ${ref}\n${log}`)), 25_000);
         child.on('error', error => { clearTimeout(timer); reject(error); });
         child.on('exit', code => { clearTimeout(timer); reject(new Error(`Vite exited (${code}) for ${ref}\n${log}`)); });
         for (const stream of [child.stdout, child.stderr]) stream.on('data', chunk => {
            log += chunk;
            if (log.includes(base)) { clearTimeout(timer); resolve(); }
         });
      });
      return { base, close: async () => {
         if (child.exitCode === null) await new Promise(resolve => { child.once('exit', resolve); child.kill(); });
         rmSync(cwd, { recursive: true, force: true });
      } };
   } catch (error) {
      child?.kill();
      rmSync(cwd, { recursive: true, force: true });
      throw error;
   }
}

function inspectTree() {
   const svg = document.querySelector('.gen-viewport svg'), layer = svg.querySelector('[data-tree-drawing]') ?? svg.querySelector('g');
   const m = layer.getScreenCTM(), frame = svg.getBoundingClientRect();
   const rect = (l, t, r, b) => ({ l, t, r, b });
   const view = rect((frame.left - m.e) / m.a, (frame.top - m.f) / m.d, (frame.right - m.e) / m.a, (frame.bottom - m.f) / m.d);
   const clip = b => rect(Math.max(view.l, b.l), Math.max(view.t, b.t), Math.min(view.r, b.r), Math.min(view.b, b.b));
   const valid = b => b.r - b.l > 0.1 && b.b - b.t > 0.1;
   const box = el => {
      const b = el.getBBox();
      return rect(b.x, b.y, b.x + b.width, b.y + b.height);
   };
   const names = [...layer.querySelectorAll('.gen-person text, .gen-stub text')].map(el => clip(box(el))).filter(valid);
   const pills = [...layer.querySelectorAll('.gen-pill rect')].map(el => clip(box(el))).filter(valid);
   const links = [...layer.querySelectorAll('.gen-link, path.gen-spouse')].map(el => ({
      el, segments: parse(el.getAttribute('d')),
      routed: el.hasAttribute('data-routed') || /[HV]/.test(el.getAttribute('d')),
   }));
   function parse(d) {
      const lines = [];
      let x, y;
      for (const [, cmd, args] of d.matchAll(/([MLCHVQ])([^MLCHVQ]*)/g)) {
         const v = (args.match(/-?(?:\d*\.\d+|\d+\.?\d*)(?:e[+-]?\d+)?/gi) ?? []).map(Number);
         const end = [cmd === 'V' ? x : v.at(cmd === 'H' ? -1 : -2), cmd === 'H' ? y : v.at(-1)];
         if (cmd === 'C' || cmd === 'Q') {
            const [a, b, c, e] = v, [ex, ey] = end;
            const steps = Math.max(6, Math.ceil((Math.abs(x - ex) + Math.abs(y - ey)) / 4));
            let prev = [x, y];
            for (let i = 1; i <= steps; i++) {
               const t = i / steps, u = 1 - t;
               const p = cmd === 'C' ? [u ** 3 * x + 3 * u ** 2 * t * a + 3 * u * t ** 2 * c + t ** 3 * ex,
                  u ** 3 * y + 3 * u ** 2 * t * b + 3 * u * t ** 2 * e + t ** 3 * ey] :
                  [u ** 2 * x + 2 * u * t * a + t ** 2 * ex, u ** 2 * y + 2 * u * t * b + t ** 2 * ey];
               lines.push([prev, p]);
               prev = p;
            }
         } else if (cmd !== 'M') {
            lines.push([[x, y], end]);
         }
         [x, y] = end;
      }
      return lines;
   }
   function cuts([[x, y], [a, b]], r) {
      let start = 0, end = 1;
      for (const [at, d, min, max] of [[x, a - x, r.l + 0.12, r.r - 0.12], [y, b - y, r.t + 0.12, r.b - 0.12]]) {
         if (!d) { if (at <= min || at >= max) return false; }
         else {
            const one = (min - at) / d, two = (max - at) / d;
            start = Math.max(start, Math.min(one, two));
            end = Math.min(end, Math.max(one, two));
            if (end <= start) return false;
         }
      }
      return true;
   }
   function shared([[x, y], [a, b]], [p, q]) {
      const dx = a - x, dy = b - y;
      if ([p, q].some(([px, py]) => Math.abs((px - x) * dy - (py - y) * dx) > 1e-6)) return false;
      const i = Math.abs(dx) >= Math.abs(dy) ? 0 : 1, first = i ? y : x, last = i ? b : a;
      return Math.min(Math.max(first, last), Math.max(p[i], q[i])) - Math.max(Math.min(first, last), Math.min(p[i], q[i])) > 1e-6;
   }
   const drawn = links.map(link => ({ ...link, segments: link.segments.filter(s => cuts(s, view)) })).filter(link => link.segments.length);
   const routed = drawn.filter(link => link.routed);
   const side = [...layer.querySelectorAll('.gen-pill[data-side]')].filter(el => valid(clip(box(el.querySelector('rect')))));
   const stubs = [...layer.querySelectorAll('.gen-stub')];
   const openingDots = [...layer.querySelectorAll('.gen-person')].map(el => {
      const dot = el.querySelector('circle:last-of-type');
      return { el, x: dot?.cx.baseVal.value, y: dot?.cy.baseVal.value };
   }).filter(({ x, y }) => x >= view.l && x <= view.r && y >= view.t && y <= view.b);
   const unnamed = openingDots.filter(({ el }) => !el.querySelector('text'));
   const routeCounts = Object.fromEntries(['shortStubs', 'mediumStubs', 'longStubs', 'linkLines', 'linkPillsOnly', 'linkUnshown']
      .map(key => [key, Number(layer.dataset[key]) || 0]));
   return {
      ...routeCounts,
      clippedStubs: stubs.filter(el => {
         const b = box(el.querySelector('text'));
         return valid(clip(b)) && (b.l < view.l - .1 || b.r > view.r + .1 || b.t < view.t - .1 || b.b > view.b + .1);
      }).length,
      unnamed: unnamed.length,
      links: drawn.length, routed: routed.length, stubs: layer.querySelectorAll('.gen-stub').length,
      labelHits: drawn.filter(link => link.segments.some(seg => names.some(b => cuts(seg, b)))).length,
      pillHits: drawn.filter(link => link.segments.some(seg => pills.some(b => cuts(seg, b)))).length,
      overlaps: names.reduce((n, a, i) => n + names.slice(i + 1).filter(b =>
         Math.min(a.r, b.r) - Math.max(a.l, b.l) > 0.1 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 0.1).length, 0),
      shared: drawn.reduce((n, a, i) => n + drawn.slice(i + 1).filter(b => (a.routed || b.routed) &&
         a.segments.some(seg => b.segments.some(other => shared(seg, other)))).length, 0),
      detached: side.filter(el => {
         const stem = layer.querySelector(`[data-track="${CSS.escape(el.dataset.marker)}"]`);
         const r = box(el.querySelector('rect'));
         return !stem || !parse(stem.getAttribute('d')).flat().some(([x, y]) =>
            x >= r.l - 0.1 && x <= r.r + 0.1 && y >= r.t - 0.1 && y <= r.b + 0.1 &&
            Math.min(Math.abs(x - r.l), Math.abs(x - r.r), Math.abs(y - r.t), Math.abs(y - r.b)) < 0.1);
      }).length,
   };
}

const browser = await chromium.launch();
try {
   for (const ref of refs) {
      const server = await revision(ref);
      try {
         const groups = new Map();
         for (const [form, device, lang, theme, selections] of profiles) {
            const context = await browser.newContext({ ...device, locale: lang === 'it' ? 'it-IT' : 'en-US', colorScheme: theme });
            await context.addInitScript(({ lang, theme }) => {
               localStorage.setItem('bibliamap-lang', lang);
               localStorage.setItem('bibliamap-theme', theme);
            }, { lang, theme });
            const page = await context.newPage();
            for (const url of selections.map(sel => '?sel=' + sel).concat(
               form === 'desktop' && lang === 'en' && theme === 'light'
                  ? ['?line=adam-to-jacob'] : [])) {
               try {
                  await page.goto(server.base + '/timeline/genealogy' + url);
                  await page.locator('.gen-halo').waitFor({ state: 'attached', timeout: 25_000 });
               } catch {
                  // A fresh navigation recovers a transient launch/asset-load failure.
                  await page.goto(server.base + '/timeline/genealogy' + url);
                  await page.locator('.gen-halo').waitFor({ state: 'attached', timeout: 25_000 }).catch(async error => {
                     throw new Error(`${ref} ${form} ${url}: ${(await page.locator('body').innerText()).slice(0, 1000)}`, { cause: error });
                  });
               }
               await page.evaluate(async () => {
                  await document.fonts.ready;
                  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
               });
               for (const zoom of ['opening', 'whole']) {
                  if (zoom === 'whole') await page.getByRole('button', { name: /Whole tree|Tutto l.albero/i }).click();
                  const counts = await page.evaluate(inspectTree);
                  if (ref === 'worktree' && zoom === 'opening' && lang === 'en' && theme === 'light' &&
                     url.startsWith('?sel=') && counts.shortStubs) process.exitCode = 1;
                  const key = form + ' ' + zoom;
                  const group = groups.get(key) ?? { ref, view: key, cases: 0 };
                  group.cases++;
                  for (const [metric, count] of Object.entries(counts)) group[metric] = (group[metric] ?? 0) + count;
                  groups.set(key, group);
                  if (process.env.TREE_CENSUS_VERBOSE || ref === 'worktree' &&
                     (counts.labelHits || counts.pillHits || counts.overlaps || counts.shared || counts.detached || counts.clippedStubs || counts.shortStubs)) {
                     console.log(ref, form, lang, theme, url, zoom, JSON.stringify(counts));
                     if (ref === 'worktree' && zoom === 'opening' && counts.unnamed && process.env.TREE_CENSUS_VERBOSE) {
                        console.log('  unnamed:', (await page.locator('.gen-person').evaluateAll(nodes => nodes.flatMap(el => {
                           const r = el.closest('svg').getBoundingClientRect(), dot = el.querySelector('circle:last-of-type');
                           if (!dot || el.querySelector('text')) return [];
                           const d = dot.getBoundingClientRect(), x = d.x + d.width / 2, y = d.y + d.height / 2;
                           return x >= r.x && x <= r.right && y >= r.y && y <= r.bottom ? [el.querySelector('title').textContent] : [];
                        }))).join(', '));
                     }
                  }
               }
            }
            await context.close();
         }
         browserRows.push(...groups.values());
      } finally {
         await server.close();
      }
   }
} finally {
   await browser.close();
}
console.table(browserRows);
if (browserRows.some(r => r.ref === 'worktree' && (r.labelHits || r.pillHits || r.overlaps || r.shared || r.detached || r.clippedStubs))) process.exitCode = 1;
