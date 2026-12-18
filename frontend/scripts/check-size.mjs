// Performance budget check for the production build (run after `npm run build`).
// Budgets are documented in docs/performance/performance-report.md; keep both in sync.
// Usage: node scripts/check-size.mjs [distDir]
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

const budgetsKb = {
   // JS loaded by index.html before any route chunk (entry + react vendor). React 19 alone is ~66 KB;
   // raised from 90 on 2026-12-10 together with firstRenderJs, which now counts the awaited dictionary.
   initialJs: 95,
   // What the first paint really waits for: initialJs + the larger core dictionary (main.tsx awaits initI18n()).
   firstRenderJs: 100, // 105 until the per-route dictionary split (2026-12-10) brought it to ~95
   initialCss: 20, // design system (tokens, ui, shell, pages) as of Sprint 1
   // GenealogyView grew to 26,862 B gzip (26,624 B cap) for stub ownership, directional spouse groups
   // and marker-safe routing. With highlighted strokes protected it uses 27,261 of 27,648 B.
   routeChunk: 27,
   // Raised for the Timeline (7 views, research, review), then 400 -> 425 -> 440 for its design pass (~428 once merged), 440 -> 450 for the Astra review fixes:
   // lazy view chunks, never on the first render; initialJs, firstRenderJs and routeChunk still guard what a reader downloads.
   totalJs: 450,
};

const distDir = path.resolve(process.argv[2] ?? 'dist');
const assetsDir = path.join(distDir, 'assets');
const gzKb = (buffer) => gzipSync(buffer, { level: 9 }).length / 1024;

const html = await readFile(path.join(distDir, 'index.html'), 'utf8');
const initialFiles = new Set(
   [ ...html.matchAll(/(?:src|href)="\/assets\/([^"]+)"/g) ].map((match) => match[1]),
);
const files = (await readdir(assetsDir)).filter((file) => /\.(?:js|css)$/.test(file));

// Core dictionary chunks, named by scripts/vite-plugin-i18n-parts.mjs (`i18n-<locale>-core-<hash>.js`).
const coreDictionary = /^i18n-[a-z]+-core-[\w-]+\.js$/;

let initialJs = 0;
let initialCss = 0;
let totalJs = 0;
let coreDictionaryJs = 0;
const rows = [];
const failures = [];

for (const file of files) {
   const size = gzKb(await readFile(path.join(assetsDir, file)));
   const initial = initialFiles.has(file);
   rows.push({ file, gzKb: +size.toFixed(1), initial });

   if (file.endsWith('.js')) {
      totalJs += size;

      if (coreDictionary.test(file)) {
         coreDictionaryJs = Math.max(coreDictionaryJs, size);
      }

      if (initial) {
         initialJs += size;
      } else if (size > budgetsKb.routeChunk) {
         failures.push(`${file}: ${size.toFixed(1)} KB gz > ${budgetsKb.routeChunk} KB route chunk budget`);
      }
   } else if (initial) {
      initialCss += size;
   }
}

rows.sort((left, right) => right.gzKb - left.gzKb);
console.table(rows);

if (coreDictionaryJs === 0) {
   failures.push('no core dictionary chunk (i18n-<locale>-core-*.js) found: firstRenderJs cannot be measured');
}

const firstRenderJs = initialJs + coreDictionaryJs;

for (const [ name, value ] of Object.entries({ initialJs, firstRenderJs, initialCss, totalJs })) {
   const status = value > budgetsKb[name] ? 'OVER' : 'ok';
   console.log(`${status.padEnd(4)} ${name}: ${value.toFixed(1)} KB gz (budget ${budgetsKb[name]} KB)`);

   if (status === 'OVER') {
      failures.push(`${name}: ${value.toFixed(1)} KB gz > ${budgetsKb[name]} KB`);
   }
}

if (failures.length > 0) {
   console.error(`\nPerformance budget exceeded:\n- ${failures.join('\n- ')}`);
   process.exit(1);
}
