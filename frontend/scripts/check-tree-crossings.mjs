// Run from frontend with Node 24+: node scripts/check-tree-crossings.mjs [main 0d4d6abe worktree]
// Compare historical layout code against the same compiled data without checking out another branch.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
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
      // Count the review's strictly intermediate same-lane dots only when the
      // drawn path stays on that lane, regardless of the router's metadata.
      if (from.x === to.x && path.every(([command, points]) =>
         command === 'V' || points.every((v, i) => i % 2 !== 0 || Math.abs(v - from.x) < 0.001))) {
         for (let row = Math.min(from.row, to.row) + 1; row < Math.max(from.row, to.row); row++) {
            if (cells.has(row * 10000 + from.lane)) { vertical++; break; }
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

const results = [];
for (const ref of process.argv.slice(2).length ? process.argv.slice(2) : ['main', '0d4d6abe', 'worktree']) {
   const treeLayout = await load(ref);
   const totals = { ref, layouts: 0, verticalLayouts: 0, verticalLinks: 0, anyLayouts: 0, anyLinks: 0 };
   for (const selected of selections) for (const level of [0, 1]) for (const highlight of ['anc', 'desc']) {
      const { vertical, any } = crossings(treeLayout(people, { selected, level, highlight, line: null, open: new Set() }));
      totals.layouts++;
      totals.verticalLayouts += Number(vertical > 0);
      totals.verticalLinks += vertical;
      totals.anyLayouts += Number(any > 0);
      totals.anyLinks += any;
   }
   results.push(totals);
}
console.table(results);
if (results.some(r => r.ref === 'worktree' && (r.verticalLinks || r.anyLinks))) process.exitCode = 1;
