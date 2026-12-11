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
      if (!from) continue;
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
      const straight = from.x === to?.x && path.every(([command, points]) =>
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
   for (const selected of selections) for (const level of [0, 1]) for (const highlight of ['anc', 'desc']) {
      const layout = treeLayout(people, { selected, level, highlight, line: null, open: new Set() });
      if (layout.links.some(link => link.d === undefined)) {
         const byId = new Map(layout.nodes.map(n => [n.id, n]));
         const box = { left: 0, right: layout.width, top: 0, bottom: layout.height };
         const drawing = drawTree(layout, byId, byId.get(selected), 'en', box, box, 1, false);
         // Faint lines intentionally run beneath the dots, labels and pills.
         layout.links = drawing.links.concat(drawing.spouses).filter(s => !s.faint).concat(
            drawing.stubs.map(s => ({ d: s.d, from: s.node.id, to: s.peer.id })));
      }
      const { vertical, any } = crossings(layout);
      totals.layouts++;
      totals.verticalLayouts += Number(vertical > 0);
      totals.verticalLinks += vertical;
      totals.anyLayouts += Number(any > 0);
      totals.anyLinks += any;
   }
   results.push(totals);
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
   const viewport = document.querySelector('.gen-viewport');
   const svg = viewport.querySelector('svg'), layer = svg.querySelector('[data-tree-drawing]') ?? svg.querySelector('g');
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
   const links = [...layer.querySelectorAll('.gen-link:not([data-preview-link]), path.gen-spouse')].map(el => ({
      el, segments: parse(el.getAttribute('d')),
      routed: el.hasAttribute('data-routed') || /[HV]/.test(el.getAttribute('d')),
      faint: el.classList.contains('gen-faint'),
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
   const drawn = links.filter(link => !link.faint).map(link => ({ ...link, segments: link.segments.filter(s => cuts(s, view)) })).filter(link => link.segments.length);
   const routed = drawn.filter(link => link.routed);
   const side = [...layer.querySelectorAll('.gen-pill[data-side]')].filter(el => valid(clip(box(el.querySelector('rect')))));
   const stubs = [...layer.querySelectorAll('.gen-stub')];
   const openingDots = [...layer.querySelectorAll('.gen-person')].map(el => {
      const dot = el.querySelector('circle:last-of-type');
      return { el, x: dot?.cx.baseVal.value, y: dot?.cy.baseVal.value };
   }).filter(({ x, y }) => x >= view.l && x <= view.r && y >= view.t && y <= view.b);
   const unnamed = openingDots.filter(({ el }) => !el.querySelector('text'));
   function inspectRelationships() {
      // Old comparisons predate endpoint metadata. Audit only their geometry.
      if (!layer.hasAttribute('data-selected') && !layer.hasAttribute('data-link-unshown')) return {};
      // Audit against the actual layout, separately from the drawing pass. This
      // works with the round-three SVG too, where missing links left no path.
      let fiber = viewport[Object.keys(viewport).find(key => key.startsWith('__reactFiber$'))];
      let layout;
      for (; fiber; fiber = fiber.return) {
         if (fiber.memoizedProps?.layout?.links) {
            layout = fiber.memoizedProps.layout;
            break;
         }
      }
      if (!layout) throw new Error('Cannot read layout for relationship census');
      const nodes = new Map(layout.nodes.map(n => [n.id, n]));
      const inBox = id => {
         const n = nodes.get(id);
         return n && n.x >= view.l && n.x <= view.r && n.y >= view.t && n.y <= view.b;
      };
      const length = (a, b) => {
         const rows = Math.abs(nodes.get(a).row - nodes.get(b).row), lanes = Math.abs(nodes.get(a).lane - nodes.get(b).lane);
         return rows <= 2 && lanes <= 1 ? 'Short' : rows <= 4 && lanes <= 3 ? 'Medium' : 'Long';
      };
      const edge = (a, b) => a + '/' + b;
      const unordered = (a, b) => a < b ? edge(a, b) : edge(b, a);
      const lines = new Map(), marriages = new Map(), stubEnds = new Map(), markers = new Set();
      const visibleRails = new Set(drawn.filter(({ el }) => el.dataset.track?.startsWith('bus/')).map(({ el }) => el.dataset.track));
      for (const { el, faint, segments } of links) {
         const { from, to, track, bus } = el.dataset;
         if (!from || !to || !segments.some(s => cuts(s, view)) && !visibleRails.has(bus)) continue;
         if (el.closest('.gen-stub')) {
            const key = unordered(from, to), ends = stubEnds.get(key) ?? new Set();
            ends.add(from);
            stubEnds.set(key, ends);
         } else if (el.matches('.gen-spouse')) {
            marriages.set(unordered(from, to), faint ? 'marriageFaint' : 'marriageLine');
         } else if (!track || track.startsWith('link/')) {
            const key = edge(from, to);
            if (!lines.has(key) || !faint) lines.set(key, faint ? 'faint' : 'line');
         }
      }
      for (const [id, pill] of (layout.pills ?? []).map(p => [p.id, p])) {
         const marker = layer.querySelector(`.gen-pill[data-marker="${CSS.escape(id)}"] rect`);
         const stem = layer.querySelector(`[data-track="${CSS.escape(id)}"]`);
         if (!marker || !stem) continue;
         const b = box(marker);
         if (b.l < view.l - .1 || b.t < view.t - .1 || b.r > view.r + .1 || b.b > view.b + .1) continue;
         for (const from of pill.parents ?? [pill.parent]) markers.add(edge(from, pill.child));
      }
      const routeCounts = {};
      for (const category of ['line', 'faint', 'pillOnly', 'stub', 'unshown', 'childrenMissingParent',
         'marriageLine', 'marriageFaint', 'marriageUnshown', 'couplesWithoutLine', 'outsideStub', 'oneEndedStub', 'clippedStubs', 'tinyStubs']) {
         routeCounts[category] = 0;
         for (const suffix of ['Short', 'Medium', 'Long']) routeCounts[category + suffix] = 0;
      }
      const count = (category, a, b) => {
         routeCounts[category]++;
         routeCounts[category + length(a, b)]++;
      };
      const missing = new Set(), loose = new Set(), connected = new Set(), counted = new Set();
      for (const { from, to } of layout.links) {
         if (!inBox(from) && !inBox(to) || counted.has(edge(from, to))) continue;
         counted.add(edge(from, to));
         const ends = stubEnds.get(unordered(from, to));
         const category = lines.get(edge(from, to)) ?? (markers.has(edge(from, to)) ? 'pillOnly' : ends ? 'stub' : 'unshown');
         count(category, from, to);
         if (inBox(to)) loose.add(to);
         if (category !== 'unshown') {
            // A parent-end-only stub does not tell a reader looking at the child who their parent is.
            if (category === 'stub' ? ends.has(to) : category !== 'pillOnly' || inBox(to)) connected.add(to);
         }
         if (inBox(from) && inBox(to) && (category === 'unshown' || category === 'stub' && !ends.has(to))) {
            const key = to + '/' + length(from, to);
            if (!missing.has(key)) routeCounts['childrenMissingParent' + length(from, to)]++;
            missing.add(key);
         }
      }
      routeCounts.childrenMissingParent = new Set([...missing].map(key => key.slice(0, key.lastIndexOf('/')))).size;
      const couples = new Set();
      for (const n of layout.nodes) for (const id of n.person.spouses) {
         if (!nodes.has(id) || n.id === id || !inBox(n.id) && !inBox(id)) continue;
         const key = unordered(n.id, id);
         if (couples.has(key)) continue;
         couples.add(key);
         const marriage = marriages.get(key);
         count(marriage ?? 'marriageUnshown', n.id, id);
         if (!marriage && inBox(n.id) && inBox(id)) count('couplesWithoutLine', n.id, id);
      }
      for (const [key, ends] of stubEnds) {
         const [a, b] = key.split('/');
         if (inBox(a) && inBox(b) && ends.size !== 2) count('oneEndedStub', a, b);
      }
      for (const stub of stubs) {
         const { from, to } = stub.querySelector('path').dataset;
         if (!nodes.has(from) || !nodes.has(to)) continue;
         if (!inBox(from)) count('outsideStub', from, to);
         const text = stub.querySelector('text'), b = box(text);
         if (b.l < view.l - .1 || b.r > view.r + .1 || b.t < view.t - .1 || b.b > view.b + .1) count('clippedStubs', from, to);
         if (Number(text.getAttribute('font-size')) * m.a < 9 - .01) count('tinyStubs', from, to);
      }
      return { ...routeCounts, looseChildren: [...loose].filter(id => !connected.has(id)).length };
   }
   return {
      ...inspectRelationships(),
      faintPaths: links.filter(link => link.faint && link.segments.some(s => cuts(s, view))).length,
      busRails: drawn.filter(({ el }) => el.dataset.track?.startsWith('bus/')).length,
      highlightedNames: openingDots.filter(({ el }) => el.matches('.gen-lit') && el.querySelector('text')).length,
      sideNames: openingDots.filter(({ el }) => !el.matches('.gen-lit') && el.querySelector('text')).length,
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

const failures = ['labelHits', 'pillHits', 'overlaps', 'shared', 'detached', 'clippedStubs', 'unshown',
   'childrenMissingParent', 'marriageUnshown', 'couplesWithoutLine', 'outsideStub', 'oneEndedStub', 'tinyStubs', 'looseChildren'];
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
               const checkView = async zoom => {
                  const counts = await page.evaluate(inspectTree);
                  if (ref === 'worktree' && zoom === 'opening' && lang === 'en' && theme === 'light' &&
                     url.startsWith('?sel=') && counts.stubShort) process.exitCode = 1;
                  const key = form + ' ' + (zoom.startsWith('zoom-') ? 'ladder' : zoom);
                  const group = groups.get(key) ?? { ref, view: key, cases: 0 };
                  group.cases++;
                  for (const [metric, count] of Object.entries(counts)) group[metric] = (group[metric] ?? 0) + count;
                  groups.set(key, group);
                  if (process.env.TREE_CENSUS_VERBOSE || ref === 'worktree' &&
                     (failures.some(key => counts[key]) || counts.stubShort)) {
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
               };
               await checkView('opening');
               if (lang === 'en' && theme === 'light' && ['?sel=david', '?sel=jesus'].includes(url)) {
                  const zoomOut = page.getByRole('button', { name: 'Zoom out' });
                  for (let step = 1; step <= 5 && await zoomOut.isEnabled(); step++) {
                     await zoomOut.click();
                     await checkView('zoom-' + (await page.locator('.gen-zoom').innerText()).trim());
                  }
               }
               await page.getByRole('button', { name: /Whole tree|Tutto l.albero/i }).click();
               await checkView('whole');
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
console.table(browserRows.map(({ ref, view, cases, line, faint, pillOnly, stub, unshown, childrenMissingParent,
   marriageLine, marriageFaint, marriageUnshown, couplesWithoutLine, ...row }) => ({
   ref, view, cases, line, faint, pillOnly, stub, unshown, childrenMissingParent, marriageLine, marriageFaint,
   marriageUnshown, couplesWithoutLine, geometryIssues: ['labelHits', 'pillHits', 'overlaps', 'shared', 'detached',
      'clippedStubs', 'outsideStub', 'oneEndedStub', 'tinyStubs'].reduce((sum, key) => sum + (row[key] ?? 0), 0),
})));
// The verbose census emits every representation/category and length count for each view.
if (browserRows.some(row => row.ref === 'worktree' && failures.some(key => row[key]))) process.exitCode = 1;
