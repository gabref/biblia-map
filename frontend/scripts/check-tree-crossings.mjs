// Run from frontend with Node 24+: node scripts/check-tree-crossings.mjs [main bf6c4bfb worktree]
// Compare historical layout code against the same compiled data without checking out another branch.
// Ceilings (scripts/tree-crossing-ceilings.json) are exact per-view ratchets. After a change that lowers a count,
// re-baseline: TREE_CENSUS_CEILINGS=1 node scripts/check-tree-crossings.mjs worktree prints today's JSON; paste it in
// whole. Never raise a ceiling to make a run pass without saying why in the commit. Every worktree view needs a key.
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
// Who each person's recorded parents and remote ancestors are, for the census's own descent check.
const parentsOf = Object.fromEntries([...people].map(([id, person]) =>
   [id, [...person.parents ?? [], ...person.ancestors ?? []].map(link => link.person)]));

// Use real English texts and pill widths. Only the simple count/name substitutions
// matter for geometry, so the sweep doesn't need to load the React dictionary runtime.
const translated = ts => ts.replace(/^import .* from '\.\.\/\.\.\/\.\.\/i18n';$/m,
   `import { en } from ${JSON.stringify(new URL('../src/i18n/en.ts', import.meta.url).href)}; const translate = (_, key, vars) =>
      (en[key] ?? key).replaceAll('{count}', vars?.count).replaceAll('{name}', vars?.name);`);

async function load(ref) {
   const ts = ref === 'worktree' ? readFileSync(new URL('../' + source, import.meta.url), 'utf8') :
      execFileSync('git', ['show', `${ref}:frontend/${source}`], { encoding: 'utf8' });
   const js = stripTypeScriptTypes(translated(ts)
      .replace(/^import .* from '\.\.\/\.\.\/\.\.\/timeline\/format\/text';$/m, 'const txt = value => value?.en ?? "";')
      .replace("'./treeUtils'", JSON.stringify(utilsURL))
      .replace("'./treeNames'", JSON.stringify(namesURL))
      .replace("'./treeTracks'", JSON.stringify(tracksURL))
      .replace("'../../../timeline/person'", JSON.stringify(new URL('src/timeline/person.ts', folder).href))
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
   const min = nodes[0], rowOf = y => 2 * (y - min.y) / rowH, laneOf = x => min.lane + (x - min.x) / colW;
   // Index by half-rows. Continuations can add 1 or 1½ rows of space.
   const cells = new Map(nodes.map(n => [rowOf(n.y) * 10000 + n.lane, n]));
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
            const steps = Math.max(6, Math.ceil((Math.abs(x - e) + Math.abs(y - f)) / 4));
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
const utilsURL = new URL('src/pages/timeline/genealogy/treeUtils.ts', folder).href;
const tracksSource = new URL('../src/pages/timeline/genealogy/treeTracks.ts', import.meta.url);
const tracksURL = 'data:text/javascript,' + encodeURIComponent(stripTypeScriptTypes(readFileSync(tracksSource, 'utf8')));
const textURL = new URL('src/timeline/format/text.ts', folder).href;
const namesSource = new URL('../src/pages/timeline/genealogy/treeNames.ts', import.meta.url);
// (A passage's label would load the app's routes; its number does here.)
const namesURL = 'data:text/javascript,' + encodeURIComponent(stripTypeScriptTypes(translated(readFileSync(namesSource, 'utf8'))
   .replace(/^import .* from '\.\.\/\.\.\/\.\.\/timeline\/format\/verses';$/m, 'const verseRangeLabel = ([start]) => String(start);')
   .replace("'../../../timeline/format/text'", JSON.stringify(textURL))
   .replace("'./treeUtils'", JSON.stringify(utilsURL))));
const { drawTree } = await import('data:text/javascript,' + encodeURIComponent(stripTypeScriptTypes(
   readFileSync(drawingSource, 'utf8')
      .replace("'../../../i18n/locales'", JSON.stringify(new URL('src/i18n/locales.ts', folder).href))
      .replace("'../../../timeline/person'", JSON.stringify(new URL('src/timeline/person.ts', folder).href))
      .replace("'d3-array'", JSON.stringify(import.meta.resolve('d3-array')))
      .replace("'./treeUtils'", JSON.stringify(utilsURL))
      .replace("'./treeNames'", JSON.stringify(namesURL))
      .replace("'./treeTracks'", JSON.stringify(tracksURL))
      .replace("'../../../timeline/format/text'", JSON.stringify(textURL))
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
const marriages = ['bath-sheba', 'rachel', 'joseph', 'keturah'];
const profiles = [
   ['desktop', desktop, 'en', 'light', [...featured, ...marriages]],
   // A narrow mouse window with a 750 × 700 drawing. Check both reading steps for each selection.
   ['narrow', { viewport: { width: 827, height: 942 } }, 'en', 'light', ['ahaziah-king-of-judah', 'jesus', 'jacob', 'david']],
   ['phone', mobile, 'en', 'light', [...featured, ...marriages]],
   ['desktop', desktop, 'en', 'dark', ['david', 'jesus']],
   ['desktop', desktop, 'it', 'light', ['david', 'jesus', 'jacob', ...marriages]],
   ['phone', mobile, 'it', 'dark', [...featured, ...marriages]],
   // Openings in narrower and wider phones' drawings (about 307 and 377px across), where David's family competes with
   // his grouped stub (Codex round 3 #2).
   ...[[360, 800], [430, 932]].flatMap(([width, height]) => ['en', 'it'].map(lang => [`phone-${width}`,
      { ...mobile, viewport: { width, height }, screen: { width, height } }, lang, lang === 'en' ? 'light' : 'dark', featured, true])),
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

function inspectTree(parentsOf) {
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
   const texts = [...layer.querySelectorAll('.gen-person text, .gen-stub text')].filter(el => valid(clip(box(el))));
   const names = texts.map(el => clip(box(el)));
   // Use actual browser font fallback, SVG shaping and the translated group, including arrows.
   let compressed = 0, closeLabels = 0;
   const boxes = texts.map(el => el.getBoundingClientRect());
   for (const [i, el] of texts.entries()) {
      if (el.hasAttribute('textLength')) {
         const copy = el.cloneNode(true);
         copy.removeAttribute('textLength');
         copy.removeAttribute('lengthAdjust');
         el.parentNode.append(copy);
         if (Number(el.getAttribute('textLength')) < 0.8 * copy.getComputedTextLength()) compressed++;
         copy.remove();
      }
      const a = boxes[i];
      for (let j = 0; j < i; j++) {
         const b = boxes[j];
         if (Math.hypot(Math.max(0, b.left - a.right, a.left - b.right),
            Math.max(0, b.top - a.bottom, a.top - b.bottom)) < 2) closeLabels++;
      }
   }
   const pills = [...layer.querySelectorAll('.gen-pill rect')].map(el => clip(box(el))).filter(valid);
   const paths = [...layer.querySelectorAll('path.gen-link, path.gen-spouse')].map(el => ({
      el, segments: parse(el.getAttribute('d')),
      routed: el.hasAttribute('data-routed') || /[HV]/.test(el.getAttribute('d')),
      faint: el.classList.contains('gen-faint'),
   }));
   const links = paths.filter(({ el }) => !el.hasAttribute('data-preview-link'));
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
   function cuts([[x, y], [a, b]], r, extent) {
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
      if (extent) extent.push(y + start * (b - y), y + end * (b - y));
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
   // Count each continuation label once per kind of ink, including the
   // full bounds of every arrow and every name in a translated group.
   const stubHits = strokes => stubs.filter(stub => {
      const b = box(stub.querySelector('text'));
      return strokes.some(({ segments }) => segments.some(s => cuts(s, b)));
   }).length;
   const highlightedStubHits = stubHits(links.filter(({ el, faint }) =>
      el.matches('.gen-lit') || !faint && el.matches('.gen-spouse')));
   const faintGoldStubHits = stubHits(links.filter(({ el, faint }) => faint && el.matches('.gen-spouse')));
   const dots = [...layer.querySelectorAll('.gen-person')].flatMap(el => {
      const dot = el.querySelector('circle:last-of-type');
      return dot ? [{ el, x: dot.cx.baseVal.value, y: dot.cy.baseVal.value }] : [];
   });
   const openingDots = dots.filter(({ x, y }) => x >= view.l && x <= view.r && y >= view.t && y <= view.b);
   const nameDistance = ({ x, y }, b, baseline) => Math.hypot(Math.max(b.l - x, 0, x - b.r), y - baseline);
   const misownedNames = dots.filter(dot => {
      const text = dot.el.querySelector('text');
      if (!text || !valid(clip(box(text)))) return false;
      const b = box(text), baseline = text.y.baseVal.getItem(0).value, own = nameDistance(dot, b, baseline);
      const leader = dot.el.querySelector('.gen-name-leader');
      if (leader) {
         const segments = parse(leader.getAttribute('d')), start = segments[0]?.[0], end = segments.at(-1)?.[1];
         const anchor = text.x.baseVal.getItem(0).value;
         const tip = anchor + (text.getAttribute('text-anchor') === 'end' ? 3 : -3) / m.a;
         return !start || !end || Math.hypot(start[0] - dot.x, start[1] - dot.y) > 0.1 ||
            Math.hypot(end[0] - tip, end[1] - baseline) > 0.1 || segments.some(s => names.some(name => cuts(s, name)));
      }
      return dots.some(other => other !== dot && nameDistance(other, b, baseline) < own - .1 / m.a);
   }).length;
   // Nearest-dot checks alone miss a second name between a displaced label and its dot.
   const textBoxes = [...layer.querySelectorAll('.gen-person text, .gen-stub text')].map(el => [el, box(el)]);
   const interveningLabels = openingDots.filter(({ el, x, y }) => {
      const text = el.querySelector('text');
      if (!text || el.querySelector('.gen-name-leader')) return false;
      const b = box(text);
      const toward = [[x, y], [Math.min(b.r, Math.max(x, b.l)), text.y.baseVal.getItem(0).value]];
      return textBoxes.some(([other, bounds]) => other !== text && cuts(toward, bounds));
   }).length;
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
      const idAt = new Map(layout.nodes.map(n => [n.x + ',' + n.y, n.id]));
      const selected = nodes.get(layer.dataset.selected);
      const left = n => n.x < selected.x;
      const right = n => n.x > selected.x;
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
      const tall = [];
      const lines = new Map(), marriages = new Map(), stubEnds = new Map(), marriageEnds = new Map(), markers = new Set();
      const onSegment = ([[x, y], [a, b]], dot, radius) => {
         const dx = a - x, dy = b - y;
         const t = Math.max(0, Math.min(1, ((dot.x - x) * dx + (dot.y - y) * dy) / (dx * dx + dy * dy || 1)));
         return Math.hypot(dot.x - x - t * dx, dot.y - y - t * dy) <= radius;
      };
      const near = (p, dot, tolerance = .1) => !!p && !!dot && Math.hypot(p[0] - dot.x, p[1] - dot.y) <= tolerance;
      const nearEdge = ([x, y], b) => x >= b.l - .1 && x <= b.r + .1 && y >= b.t - .1 && y <= b.b + .1 &&
         Math.min(Math.abs(x - b.l), Math.abs(x - b.r), Math.abs(y - b.t), Math.abs(y - b.b)) <= .1;
      const byTrack = new Map(paths.filter(({ el }) => el.dataset.track).map(path => [path.el.dataset.track, path]));
      const byPill = new Map((layout.pills ?? []).flatMap(pill => {
         const marker = layer.querySelector(`.gen-pill[data-marker="${CSS.escape(pill.id)}"] rect`);
         return marker ? [[pill.id, { pill, marker: box(marker) }]] : [];
      }));
      const starts = s => s[0]?.[0], endsAt = s => s.at(-1)?.[1];
      const continuous = parts => parts.length > 0 && parts.every((s, i) => {
         if (!s.length) return false;
         if (i === 0) return true;
         const tip = endsAt(parts[i - 1]);
         return near(starts(s), { x: tip[0], y: tip[1] });
      });
      const startsAtDot = (s, id) => near(starts(s), nodes.get(id));
      const endsAtDot = (s, id) => near(endsAt(s), nodes.get(id));
      const atPill = (p, id, child) => {
         const marker = byPill.get(id)?.marker;
         const stem = byTrack.get(id)?.segments;
         return marker && stem?.length && nearEdge(p, marker) && nearEdge(starts(stem), marker) && endsAtDot(stem, child);
      };
      let badEndpoints = 0, marriageDotHits = 0, offscreenFaint = 0, longOffscreenFaint = 0, solidDotHits = 0, faintDotHits = 0;
      for (const { el, segments, faint } of paths) {
         const { from, to, track } = el.dataset;
         const fromDot = nodes.get(from), toDot = nodes.get(to);
         const stub = el.closest('.gen-stub'), spouse = el.matches('.gen-spouse');
         const subpaths = el.getAttribute('d').split(/(?=M)/).filter(Boolean).map(parse);
         if (spouse && !stub) {
            // Use the dot radius in drawing coordinates so it scales with the
            // dots. Check preview paths too, including the overscanned area.
            marriageDotHits += Number(dots.some(dot =>
               !near([dot.x, dot.y], fromDot) && !near([dot.x, dot.y], toDot) &&
               segments.some(s => onSegment(s, dot, 5.5))));
            if (subpaths.length !== 2 || subpaths.some(s => !near(starts(s), fromDot, 2.1) || !near(endsAt(s), toDot, 2.1))) badEndpoints++;
         } else if (stub) {
            const text = stub.querySelector('text'), tip = endsAt(segments);
            const x = Number(text.getAttribute('x')), y = Number(text.getAttribute('y'));
            const anchor = text.getAttribute('text-anchor');
            const expected = anchor === 'middle' ? { x: fromDot.x + Math.sign(x - fromDot.x) * 2.5 / m.a, y: y + Math.sign(fromDot.y - y) * 10 / m.a } :
               { x: x + (anchor === 'end' ? 3 : -3) / m.a, y };
            if (!toDot || subpaths.length !== 1 || !startsAtDot(segments, from) || !near(tip, expected)) badEndpoints++;
         } else if (byPill.has(track)) {
            if (subpaths.length !== 1 || !starts(segments) || to !== byPill.get(track).pill.child ||
               !atPill(starts(segments), track, to)) badEndpoints++;
         } else if (from && to) {
            const tip = endsAt(segments);
            if (!continuous(subpaths) || !startsAtDot(segments, from) ||
               !endsAtDot(segments, to) && !(tip && [...byPill].some(([id, { pill }]) => pill.child === to &&
                  (pill.parents ?? [pill.parent]).includes(from) && atPill(tip, id, to)))) badEndpoints++;
         } else if (layer.hasAttribute('data-selected')) badEndpoints++;
         if (!spouse && fromDot) {
            // A family line never runs through another person's dot. Faint fallbacks take the gap over the fewest
            // dots, and are counted; a link shown only while dragging is not.
            const peers = new Set([from, to, ...(el.dataset.peers?.split(' ') ?? [])]);
            const hits = dots.some(dot => !peers.has(idAt.get(dot.x + ',' + dot.y)) && segments.some(s => onSegment(s, dot, 4.5)));
            if (hits && !el.hasAttribute('data-preview-link')) {
               if (faint) faintDotHits++;
               else solidDotHits++;
            }
         }
         if (faint && !el.hasAttribute('data-preview-link') && fromDot && toDot && inBox(from) !== inBox(to)) {
            offscreenFaint++;
            if (Math.hypot(fromDot.x - toDot.x, fromDot.y - toDot.y) * m.a > 400) longOffscreenFaint++;
         }
      }
      for (const { el, faint, segments } of links) {
         const { from, to, track } = el.dataset;
         if (!from || !to || !segments.some(s => cuts(s, view))) continue;
         if (el.closest('.gen-stub')) {
            const map = el.matches('.gen-spouse') ? marriageEnds : stubEnds;
            // A grouped stub names several relatives the same way.
            for (const peer of el.dataset.peers?.split(' ') ?? [to]) {
               const key = unordered(from, peer), ends = map.get(key) ?? new Set();
               ends.add(from);
               map.set(key, ends);
            }
         } else if (el.matches('.gen-spouse')) {
            // Clip both dimensions. A long arc can leave through a side before it gets tall.
            if ([80, 100].includes(Math.round(m.a * 100))) {
               const ys = [];
               for (const s of segments) cuts(s, view, ys);
               if (Math.max(...ys) - Math.min(...ys) > (view.b - view.t) / 2) tall.push(unordered(from, to));
            }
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
      for (const category of ['line', 'faint', 'pillOnly', 'stub', 'covered', 'unshown', 'childrenMissingParent',
         'marriageLine', 'marriageFaint', 'marriageStub', 'marriageUnshown', 'couplesDisconnected', 'outsideStub', 'oneEndedStub', 'clippedStubs', 'tinyStubs']) {
         routeCounts[category] = 0;
         for (const suffix of ['Short', 'Medium', 'Long']) routeCounts[category + suffix] = 0;
      }
      const count = (category, a, b) => {
         routeCounts[category]++;
         routeCounts[category + length(a, b)]++;
      };
      const missing = new Set(), loose = new Set(), connected = new Set(), counted = new Set();
      const categoryOf = ({ from, to }) => lines.get(edge(from, to)) ??
         (markers.has(edge(from, to)) ? 'pillOnly' : stubEnds.get(unordered(from, to)) ? 'stub' : 'unshown');
      // A remote ancestor's dashed link at the box's edge is covered when a nearer parent of the same person is shown
      // and that parent descends from the ancestor (Terah's link to Jacob's sons, when Jacob's is drawn or named; not
      // Lois's to Timothy through Eunice, whose parents are unrecorded). Descent is worked out here from the
      // compiled people files the census reads, not taken from the drawing code.
      const descends = (id, ancestor) => {
         const queue = [id], met = new Set(queue);
         for (let i = 0; i < queue.length && i < 5000; i++) for (const parent of parentsOf[queue[i]] ?? []) {
            if (parent === ancestor) return true;
            if (!met.has(parent)) { met.add(parent); queue.push(parent); }
         }
         return false;
      };
      const skips = link => link.via === 'ancestor' || link.hiddenCount > 0;
      const rank = link => [-nodes.get(link.from).row, Number(skips(link)),
         Math.abs(nodes.get(link.from).lane - nodes.get(link.to).lane)];
      const before = (x, y) => { const i = x.findIndex((v, j) => v !== y[j]); return i >= 0 && x[i] < y[i]; };
      const covered = link => skips(link) &&
         layout.links.some(m => m !== link && m.to === link.to && nodes.has(m.from) && (inBox(m.from) || inBox(m.to)) &&
            before(rank(m), rank(link)) && categoryOf(m) !== 'unshown' && descends(m.from, link.from));
      for (const link of layout.links) {
         const { from, to } = link;
         if (!inBox(from) && !inBox(to) || counted.has(edge(from, to))) continue;
         counted.add(edge(from, to));
         const ends = stubEnds.get(unordered(from, to));
         let category = categoryOf(link);
         if (category === 'unshown' && covered(link)) category = 'covered';
         count(category, from, to);
         if (inBox(to)) loose.add(to);
         if (category !== 'unshown' && category !== 'covered') {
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
         const ends = marriageEnds.get(key);
         const marriage = marriages.get(key) ?? (ends && (!inBox(n.id) || ends.has(n.id)) &&
            (!inBox(id) || ends.has(id)) ? 'marriageStub' : undefined);
         count(marriage ?? 'marriageUnshown', n.id, id);
         if (!marriage && inBox(n.id) && inBox(id)) count('couplesDisconnected', n.id, id);
      }
      for (const [key, ends] of [...stubEnds, ...marriageEnds]) {
         const [a, b] = key.split('/');
         if (inBox(a) && inBox(b) && ends.size !== 2) count('oneEndedStub', a, b);
      }
      let misownedStubs = 0, ambiguousStubs = 0;
      for (const stub of stubs) {
         const { from, to } = stub.querySelector('path').dataset;
         if (!nodes.has(from) || !nodes.has(to)) continue;
         if (!inBox(from)) count('outsideStub', from, to);
         const text = stub.querySelector('text'), b = box(text);
         // Compare the entire line of text, just as for a person's name. A long label
         // has its arrow at the near end, so the centre of its box is not its anchor.
         const baseline = text.y.baseVal.getItem(0).value;
         const own = nameDistance(nodes.get(from), b, baseline);
         if (openingDots.some(d => nameDistance(d, b, baseline) < own - .1 / m.a)) misownedStubs++;
         // A stub ambiguous between two dots can still pass the baseline check.
         // Measure each centre to the nearest point of the rendered SVG text.
         const distance = ({ x, y }) => Math.hypot(Math.max(0, b.l - x, x - b.r), Math.max(0, b.t - y, y - b.b));
         const source = nodes.get(from), min = 1.5 * distance(source);
         if (dots.some(d => d.el.dataset.person !== from && distance(d) < min)) ambiguousStubs++;
         if (b.l < view.l - .1 || b.r > view.r + .1 || b.t < view.t - .1 || b.b > view.b + .1) count('clippedStubs', from, to);
         if (Number(text.getAttribute('font-size')) * m.a < 9 - .01) count('tinyStubs', from, to);
      }
      // Whole tree: the highlighted names read top to bottom in generation order.
      const named = openingDots.filter(({ el }) => el.matches('.gen-lit') && el.querySelector('text')).map(dot => ({
         y: dot.el.querySelector('text').y.baseVal.getItem(0).value, row: nodes.get(idAt.get(dot.x + ',' + dot.y))?.row }));
      const nameOrder = named.reduce((sum, a) => sum + named.filter(b => a.row < b.row && a.y > b.y + .01).length, 0);
      const leaders = [...layer.querySelectorAll('.gen-name-leader')].map(el => parse(el.getAttribute('d'))[0]);
      const side = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
      const leaderCrossings = leaders.reduce((sum, [a, b], i) => sum + leaders.slice(i + 1).filter(([c, e]) =>
         side(a, b, c) * side(a, b, e) < 0 && side(c, e, a) * side(c, e, b) < 0).length, 0);
      // From 60% a name's hairline passes no one else's dot: it would read as theirs (Codex round 2 #2).
      const leaderDotHits = m.a < 0.6 ? 0 : dots.filter(dot => {
         const leader = dot.el.querySelector('.gen-name-leader');
         return leader && parse(leader.getAttribute('d')).some(s => dots.some(other => other !== dot && onSegment(s, other, 4.5)));
      }).length;
      // A displaced name near another bare dot on the same row can read as that person's name.
      const ambiguousLeaders = m.a < 0.6 ? 0 : openingDots.filter(({ el }) => {
         if (!el.querySelector('.gen-name-leader')) return false;
         const text = el.querySelector('text'), b = box(text), w = b.r - b.l;
         return unnamed.some(dot => Math.abs(dot.y - text.y.baseVal.getItem(0).value) < layout.rowH * 0.49 &&
            dot.x >= b.l - w && dot.x <= b.r + w);
      }).length;
      // The selected person's parents, spouses and children are named wherever their dot shows at reading scale
      // (Astra review #3: present is not enough, they must read).
      const family = new Set([
         ...layout.links.filter(l => !l.hiddenCount && l.via !== 'ancestor' && (l.from === selected?.id || l.to === selected?.id))
            .map(l => l.from === selected.id ? l.to : l.from),
         ...(selected?.person.spouses ?? []).filter(id => nodes.has(id))]);
      const hasName = id => !!layer.querySelector(`.gen-person[data-person="${CSS.escape(id)}"] text`);
      // Count distinct offscreen relatives at reading scales. A group represents
      // every peer in its list, including the ones in the localized count.
      const familyWithoutStub = m.a < 0.6 || !selected || !inBox(selected.id) ? 0 : [...family].filter(id => {
         const key = unordered(selected.id, id);
         return !inBox(id) && !stubEnds.get(key)?.has(selected.id) && !marriageEnds.get(key)?.has(selected.id);
      }).length;
      // Every visible highlighted ancestor has priority over ordinary side names.
      const sideNamed = layout.nodes.some(n => !n.lit && n.id !== selected?.id && !family.has(n.id) && inBox(n.id) && hasName(n.id));
      const trunkUnnamedWithSide = sideNamed ? layout.nodes.filter(n => n.lit && inBox(n.id) && !hasName(n.id)).length : 0;
      const selectedFamilyUnnamed = m.a < 0.6 ? 0 : [...family].filter(id => inBox(id) && !hasName(id)).length;
      // A marriage is a soft bend or a level double line, never a straight run up or down the tree (owner rule).
      // (A marriage stub's short stem, like a family stub's, may rise straight from the ring to its name.)
      const straightMarriages = [...layer.querySelectorAll('path.gen-spouse:not(.gen-stub-stem)')].filter(el => {
         if (el.hasAttribute('data-preview-link')) return false;
         let y;
         for (const [, cmd, args] of el.getAttribute('d').matchAll(/([MLCHVQ])([^MLCHVQ]*)/g)) {
            const v = (args.match(/-?(?:\d*\.\d+|\d+\.?\d*)(?:e[+-]?\d+)?/gi) ?? []).map(Number);
            const end = cmd === 'H' ? y : v.at(-1);
            if ((cmd === 'L' || cmd === 'V') && Math.abs(end - y) > 0.5) return true;
            y = end;
         }
         return false;
      }).length;
      return { tall, named: [...marriageEnds.keys()], ...routeCounts, badEndpoints, marriageDotHits, offscreenFaint, longOffscreenFaint, solidDotHits, faintDotHits,
         nameOrder, leaderCrossings, leaderDotHits, ambiguousLeaders, misownedStubs, ambiguousStubs, familyWithoutStub, trunkUnnamedWithSide, selectedFamilyUnnamed, straightMarriages,
         ...(selected && {
            leftNodes: layout.nodes.filter(left).length,
            rightNodes: layout.nodes.filter(right).length,
            visibleLeftNodes: openingDots.filter(left).length,
            visibleRightNodes: openingDots.filter(right).length,
         }),
         looseChildren: [...loose].filter(id => !connected.has(id)).length };
   }
   return {
      ...inspectRelationships(), compressed, closeLabels,
      misownedNames, interveningLabels,
      clippedMarkers: [...layer.querySelectorAll('.gen-pill rect, .gen-pill text')].map(box).filter(b => valid(clip(b)) &&
         (b.l < view.l - .1 || b.t < view.t - .1 || b.r > view.r + .1 || b.b > view.b + .1)).length,
      faintPaths: links.filter(link => link.faint && link.segments.some(s => cuts(s, view))).length,
      highlightedNames: openingDots.filter(({ el }) => el.matches('.gen-lit') && el.querySelector('text')).length,
      sideNames: openingDots.filter(({ el }) => !el.matches('.gen-lit') && el.querySelector('text')).length,
      unnamed: unnamed.length,
      // Highlighted people whose dot is in the box but who have no name.
      litUnnamed: unnamed.filter(({ el }) => el.matches('.gen-lit')).length,
      links: drawn.length, routed: routed.length, stubs: layer.querySelectorAll('.gen-stub').length,
      highlightedStubHits, faintGoldStubHits,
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

// Links may pass under a name or a pill where the layout leaves no other way (labels keep their halo); a dashed
// link may run out of the box or past a dot. Those counts may not rise above the ceilings below (a ratchet: lower
// them when a change improves a view; TREE_CENSUS_CEILINGS=1 prints today's counts). A view with no ceiling fails.
// Everything in `failures` fails the census.
const ceilings = JSON.parse(readFileSync(new URL('./tree-crossing-ceilings.json', import.meta.url), 'utf8'));
// (A phone may name a link at one end only, where its line could only run over other people's dots: design round 2
// I-B. On a desktop that fails, as `oneEndedStub`.)
const ratchets = ['labelHits', 'faintGoldStubHits', 'pillHits', 'offscreenFaint', 'faintDotHits', 'litUnnamed', 'selectedFamilyUnnamed', 'phoneOneEndedStub', 'familyWithoutStub'];
const measured = {};
const failures = ['compressed', 'closeLabels', 'tallMarriages', 'overlaps', 'shared', 'detached', 'clippedStubs', 'unshown',
   'childrenMissingParent', 'marriageUnshown', 'couplesDisconnected', 'outsideStub', 'oneEndedStub', 'tinyStubs',
   'looseChildren', 'badEndpoints', 'marriageDotHits', 'misownedNames', 'misownedStubs', 'ambiguousStubs', 'highlightedStubHits', 'interveningLabels', 'trunkUnnamedWithSide', 'solidDotHits', 'leaderCrossings', 'leaderDotHits',
   'ambiguousLeaders', 'clippedMarkers', 'nameOrder', 'noLeftBranch', 'missingCeiling', 'straightMarriages', 'openingFamilyUnnamed',
   ...ratchets.map(key => key + 'OverCeiling')];
const browser = await chromium.launch({ headless: true });
try {
   // The named ends on main are the baseline even in a worktree-only run.
   const namedOnMain = new Map();
   for (const ref of refs.includes('worktree') ? new Set(['main', ...refs]) : refs) {
      const server = await revision(ref);
      try {
         const groups = new Map();
         for (const [form, device, lang, theme, selections, openingOnly] of profiles) {
            const phone = form.startsWith('phone');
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
                  const counts = await page.evaluate(inspectTree, parentsOf);
                  // Both sides of the trunk carry branches in the two largest trees.
                  counts.noLeftBranch = Number(form === 'desktop' && zoom === 'opening' && ['?sel=david', '?sel=jesus'].includes(url) &&
                     counts.visibleLeftNodes === 0);
                  // The selected person's family is named in every opening view, in both languages (design round 2 I-A).
                  counts.openingFamilyUnnamed = zoom === 'opening' ? counts.selectedFamilyUnnamed ?? 0 : 0;
                  counts.phoneOneEndedStub = phone ? counts.oneEndedStub ?? 0 : 0;
                  if (phone) counts.oneEndedStub = 0;
                  const name = [form, lang, theme, url, zoom].join(' '), ceiling = ceilings[name];
                  if (ref === 'main') namedOnMain.set(name, new Set(counts.named));
                  if (ref === 'worktree' && !namedOnMain.has(name)) throw Error('Missing main view ' + name);
                  counts.tallMarriages = (counts.tall ?? []).filter(pair => namedOnMain.get(name)?.has(pair)).length;
                  delete counts.tall;
                  delete counts.named;
                  if (ref === 'worktree') measured[name] = Object.fromEntries(ratchets.map(key => [key, counts[key]]));
                  // Other refs are compared, not gated.
                  counts.missingCeiling = Number(ref === 'worktree' && ratchets.some(key => typeof ceiling?.[key] !== 'number'));
                  for (const key of ratchets) counts[key + 'OverCeiling'] = ref === 'worktree' ?
                     Math.max(0, counts[key] - (ceiling?.[key] ?? 0)) : 0;
                  if (counts.missingCeiling) console.log('no ceiling for', JSON.stringify(name));
                  const key = form + ' ' + (zoom.startsWith('zoom-') ? 'ladder' : zoom);
                  const group = groups.get(key) ?? { ref, view: key, cases: 0 };
                  group.cases++;
                  for (const [metric, count] of Object.entries(counts)) group[metric] = (group[metric] ?? 0) + count;
                  groups.set(key, group);
                  if (process.env.TREE_CENSUS_VERBOSE || ref === 'worktree' &&
                     failures.some(key => counts[key])) {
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
               if (openingOnly) continue;
               // The zoom ladder in English; in Italian its first two steps (80% and 64%), where the longer names are
               // the tightest fit (Codex round 2, census).
               const steps = form === 'narrow' ? 2 : lang === 'en' && theme === 'light' ? 5 : lang === 'it' ? 2 : 0;
               const familySteps = marriages.includes(url.slice(5)) || form === 'phone' && ['?sel=jacob', '?sel=abraham'].includes(url);
               if (steps && (familySteps || form === 'narrow' || ['?sel=david', '?sel=jesus'].includes(url))) {
                  const zoomOut = page.getByRole('button', { name: lang === 'it' ? 'Riduci' : 'Zoom out', exact: true });
                  for (let step = 1; step <= (familySteps ? 2 : steps) && await zoomOut.isEnabled(); step++) {
                     await zoomOut.click();
                     // (A step soon after another one keeps the last names until the tree settles.)
                     await page.locator('.gen-viewport:not([data-settling])').waitFor();
                     await checkView('zoom-' + (await page.locator('.gen-zoom').innerText()).trim());
                  }
               }
               await page.getByRole('button', { name: /Whole tree|Tutto l.albero/i }).click();
               await page.locator('.gen-viewport:not([data-settling])').waitFor();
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
   marriageLine, marriageFaint, marriageStub, marriageUnshown, couplesDisconnected, marriageDotHits, misownedNames, badEndpoints,
   labelHits, pillHits, offscreenFaint, faintDotHits, ...row }) => ({
   ref, view, cases, line, faint, pillOnly, stub, covered: row.covered, unshown, childrenMissingParent, marriageLine, marriageFaint,
   marriageStub, marriageUnshown, couplesDisconnected, marriageDotHits, misownedNames, badEndpoints, labelHits, pillHits,
   offscreenFaint, faintDotHits, geometryIssues: ['overlaps', 'shared', 'detached',
      'clippedStubs', 'outsideStub', 'oneEndedStub', 'tinyStubs'].reduce((sum, key) => sum + (row[key] ?? 0), 0),
   compressed: row.compressed, closeLabels: row.closeLabels, tallMarriages: row.tallMarriages,
   highlightedStubHits: row.highlightedStubHits, faintGoldStubHits: row.faintGoldStubHits,
   misownedStubs: row.misownedStubs, ambiguousStubs: row.ambiguousStubs, familyWithoutStub: row.familyWithoutStub,
   interveningLabels: row.interveningLabels, trunkUnnamedWithSide: row.trunkUnnamedWithSide,
   solidDotHits: row.solidDotHits, nameOrder: row.nameOrder, leaderCrossings: row.leaderCrossings,
   noLeftBranch: row.noLeftBranch, missingCeiling: row.missingCeiling,
   overCeiling: ratchets.reduce((sum, key) => sum + (row[key + 'OverCeiling'] ?? 0), 0),
})));
if (process.env.TREE_CENSUS_CEILINGS) console.log(JSON.stringify(measured, null, 1));
// The verbose census emits every representation/category and length count for each view.
if (browserRows.some(row => row.ref === 'worktree' && failures.some(key => row[key]))) process.exitCode = 1;
