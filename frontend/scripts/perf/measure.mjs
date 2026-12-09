// Repeatable performance harness (method: docs/performance/measurements.md § Method).
//   npm run perf:measure -- --profile mobile --out /tmp/mobile.json
//   --baseline-dist /absolute/path alternates that production build with dist/ for every sample.
//   options: --profile mobile|desktop   --only id,id (see --list)   --runs N (median of N, default 1)   --out file.json   --build   --list
// Needs dist/ (npm run build + node scripts/precompress.mjs dist); --build does both.
// Serves dist/ with scripts/perf/serve.mjs, drives the installed Chromium with Playwright, one fresh
// context per scenario (cold HTTP cache, service workers blocked).
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { startServer } from './serve.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : fallback; };
const profileName = opt('profile', 'mobile');
const only = opt('only')?.split(',').map(s => s.trim()).filter(Boolean);
const outFile = opt('out');
const baselineDist = opt('baseline-dist');
const runs = Math.max(1, Number(opt('runs', '1')));
if (![ 'mobile', 'desktop' ].includes(profileName)) throw new Error('--profile must be mobile or desktop');
const mobile = profileName === 'mobile';

const SETTLE_MS = 2500;
const PROFILES = {
   mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
   desktop: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
};

// ---- in-page observers (installed before any script runs) ----
const INIT = () => {
   const w = window;
   w.__perf = { paint: {}, lcp: 0, cls: 0, tasks: [], frames: [] };
   const po = (type, fn) => { try { new PerformanceObserver(l => l.getEntries().forEach(fn)).observe({ type, buffered: true }); } catch { /* unsupported */ } };
   po('paint', e => { w.__perf.paint[e.name] = e.startTime; });
   po('largest-contentful-paint', e => { w.__perf.lcp = e.startTime; });
   po('layout-shift', e => { if (!e.hadRecentInput) w.__perf.cls += e.value; });
   po('longtask', e => { w.__perf.tasks.push([ e.startTime, e.duration ]); });
   w.__frameLoop = false;
   w.__startFrames = () => {
      w.__perf.frames = []; w.__frameLoop = true; let last = performance.now();
      const tick = t => { if (!w.__frameLoop) return; w.__perf.frames.push(t - last); last = t; requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
   };
   w.__stopFrames = () => { w.__frameLoop = false; };
   w.__mark = () => (w.__t0 = performance.now());
   w.__twoRaf = () => new Promise(res => requestAnimationFrame(() => requestAnimationFrame(() => res(performance.now() - w.__t0))));
};

const round = (n, d = 0) => (n == null || Number.isNaN(n) ? null : Number(n.toFixed(d)));

async function newPage(browser, base) {
   const context = await browser.newContext({ ...PROFILES[profileName], serviceWorkers: 'block', baseURL: base });
   await context.route(/umami|analytics/i, r => r.abort());
   await context.addInitScript(INIT);
   const page = await context.newPage();
   const cdp = await context.newCDPSession(page);
   if (mobile) {
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await cdp.send('Network.enable');
      await cdp.send('Network.emulateNetworkConditions', { offline: false, downloadThroughput: 9_000_000 / 8, uploadThroughput: 1_500_000 / 8, latency: 70 });
   }
   return { context, page, cdp };
}

async function settle(page) {
   await page.waitForLoadState('networkidle').catch(() => {});
   await page.waitForTimeout(SETTLE_MS);
}

function summarizeTasks(tasks, after = 0) {
   const t = tasks.filter(([ s, d ]) => s + d > after);
   const total = t.reduce((a, [ , d ]) => a + d, 0);
   return {
      n: t.length, totalMs: round(total), maxMs: round(Math.max(0, ...t.map(([ , d ]) => d))),
      tbtMs: round(t.reduce((a, [ , d ]) => a + Math.max(0, d - 50), 0)), lastEndMs: round(Math.max(0, ...t.map(([ s, d ]) => s + d))),
   };
}

/** Page-load scenario: metrics + bytes. */
async function loadMetrics(browser, base, url) {
   const { context, page, cdp } = await newPage(browser, base);
   await page.goto(url, { waitUntil: 'load' });
   await settle(page);
   const perf = await page.evaluate(() => {
      const kind = e => /\.(js|mjs)(\?|$)/.test(e.name) ? 'js' : /\.css(\?|$)/.test(e.name) ? 'css' : /\.woff2?(\?|$)/.test(e.name) ? 'font' : /\.json(\?|$)/.test(e.name) ? 'json' : 'other';
      const bytes = { js: [ 0, 0, 0 ], css: [ 0, 0, 0 ], json: [ 0, 0, 0 ], font: [ 0, 0, 0 ], other: [ 0, 0, 0 ] };
      let n = 0, wire = 0, decoded = 0;
      for (const e of performance.getEntriesByType('resource')) {
         if (!e.name.startsWith(location.origin)) continue;
         const b = bytes[kind(e)]; b[0]++; b[1] += e.transferSize; b[2] += e.decodedBodySize; n++; wire += e.transferSize; decoded += e.decodedBodySize;
      }
      return { ...window.__perf, bytes, requests: n, wire, decoded, dom: document.getElementsByTagName('*').length, svg: document.querySelectorAll('svg, svg *').length };
   });
   const heap = await cdp.send('Performance.getMetrics').catch(() => null);
   await cdp.send('HeapProfiler.collectGarbage').catch(() => {});
   const m = await cdp.send('Performance.getMetrics').catch(() => ({ metrics: [] }));
   void heap;
   const heapMb = (m.metrics.find(x => x.name === 'JSHeapUsedSize')?.value ?? 0) / 1048576;
   await context.close();
   const kb = n => round(n / 1024);
   return {
      fcp: round(perf.paint['first-contentful-paint']), lcp: round(perf.lcp), cls: round(perf.cls, 3),
      ...summarizeTasks(perf.tasks), requests: perf.requests, wireKB: kb(perf.wire), decodedKB: kb(perf.decoded),
      jsWireKB: kb(perf.bytes.js[1]), jsDecodedKB: kb(perf.bytes.js[2]), jsN: perf.bytes.js[0], jsonWireKB: kb(perf.bytes.json[1]), jsonDecodedKB: kb(perf.bytes.json[2]),
      heapMB: round(heapMb, 1), dom: perf.dom, svg: perf.svg,
   };
}

/**
 * Interaction: open `url`, settle, run `prepare` (not measured), then `action` while recording
 * rAF frames and long tasks, plus 700 ms settle. toRaf = action start -> second animation frame.
 */
async function interaction(browser, base, url, prepare, action) {
   const { context, page } = await newPage(browser, base);
   await page.goto(url, { waitUntil: 'load' });
   await settle(page);
   if (prepare) { await prepare(page); await page.waitForTimeout(1200); }
   await page.evaluate(() => window.__startFrames());
   const t0 = await page.evaluate(() => window.__mark());
   await action(page);
   const toRaf = await page.evaluate(() => window.__twoRaf());
   await page.waitForTimeout(700);
   const res = await page.evaluate(() => { window.__stopFrames(); return { tasks: window.__perf.tasks, frames: window.__perf.frames }; });
   await context.close();
   const frames = res.frames.slice().sort((a, b) => a - b);
   return {
      toRafMs: round(toRaf), ...summarizeTasks(res.tasks, t0), lastEndMs: undefined,
      slowFrames: res.frames.filter(f => f > 50).length, maxFrameMs: round(Math.max(0, ...res.frames)), p95FrameMs: round(frames[Math.floor(frames.length * 0.95)] ?? 0),
   };
}

/**
 * Forced layout (PeriodStrip clientWidth read): Chrome trace of the Main load; Layout / UpdateLayoutTree events
 * that carry a JS stack. periodStripChunkMs = those whose top frame is in the ZoomBar chunk (holds PeriodStrip).
 * Wall time on the throttled thread, so it includes the layout of the whole chart, which is what the study measured.
 */
async function forcedLayout(browser, base) {
   const { context, page, cdp } = await newPage(browser, base);
   const events = [];
   cdp.on('Tracing.dataCollected', e => events.push(...e.value));
   await cdp.send('Tracing.start', { categories: 'devtools.timeline,disabled-by-default-devtools.timeline,disabled-by-default-devtools.timeline.stack', transferMode: 'ReportEvents' });
   await page.goto('/timeline', { waitUntil: 'load' });
   await settle(page);
   const done = new Promise(r => cdp.once('Tracing.tracingComplete', r));
   await cdp.send('Tracing.end');
   await done;
   await context.close();
   const rendererPid = events.find(e => e.name === 'FrameCommittedInBrowser')?.args?.data?.processId;
   let total = 0, n = 0, strip = 0; const by = {};
   for (const e of events) {
      if (e.ph !== 'X' || (e.name !== 'Layout' && e.name !== 'UpdateLayoutTree')) continue;
      if (rendererPid && e.pid !== rendererPid) continue;
      const stack = e.args?.beginData?.stackTrace ?? e.args?.stackTrace;
      if (!stack?.length) continue;
      const ms = e.dur / 1000; total += ms; n++;
      const top = stack[0];
      if (/ZoomBar-/.test(String(top.url))) strip += ms; const key = `${top.functionName || '(anon)'} ${String(top.url ?? '').split('/').pop()}:${top.lineNumber}`;
      by[key] = (by[key] ?? 0) + ms;
   }
   const top = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([ k, v ]) => `${k} ${round(v, 1)}ms`);
   // Trace durations are wall time on the throttled thread, so at 4x they correspond to the study's "self time" numbers.
   return { forcedLayoutMs: round(total, 1), forcedLayoutN: n, periodStripChunkMs: round(strip, 1), top };
}

// ---- scenarios ----
const sheet = async page => { if (mobile) { await page.getByRole('button', { name: /^Filters/ }).click(); await page.waitForTimeout(500); } };
const sheetDone = async page => { if (mobile) await page.getByRole('button', { name: 'Done', exact: true }).click(); };
// SPA navigation through history (the view tabs are hidden behind a menu on a phone).
const nav = (page, to) => page.evaluate(p => { history.pushState({}, '', p); window.dispatchEvent(new PopStateEvent('popstate')); }, to);
const dragChart = async (page, n = 25) => {
   const box = await page.locator('main svg[role="img"]').first().boundingBox();
   const x0 = Math.max(20, box.x + box.width * 0.6), y = Math.min(box.y + box.height / 2, mobile ? 700 : 600);
   await page.mouse.move(x0, y); await page.mouse.down();
   for (let i = 1; i <= n; i++) { await page.mouse.move(x0 - i * 6, y + (i % 3)); await page.waitForTimeout(16); }
   await page.mouse.up();
};

/** Real two-finger Chromium input. Exclude touchEnd so release/layout is not counted as a pinch frame. */
async function pinchChart(browser, base, url, selector) {
   const { context, page, cdp } = await newPage(browser, base);
   try {
      await page.goto(url, { waitUntil: 'load' });
      await settle(page);
      const chart = page.locator(selector).first();
      await chart.evaluate(el => el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }));
      const { x, y } = await chart.evaluate(el => {
         const box = el.getBoundingClientRect();
         const clip = el.closest('.tl-chart-scroll').getBoundingClientRect();
         const left = Math.max(box.left, clip.left, 0), right = Math.min(box.right, clip.right, innerWidth);
         const x = Math.round(left + (right - left) * 0.6);
         for (let y = Math.max(130, Math.round(box.top + 55)); y < Math.min(box.bottom - 5, innerHeight - 80); y += 14) {
            if (![x - 20, x + 20].every(px => el.contains(document.elementFromPoint(px, y)))) continue;
            // Keep the touch target mounted when the original build removes/moves lanes or marks mid-pinch.
            // This has no layout or paint and bubbles to the real chart handlers from a blank chart surface.
            const surface = document.createElement('span');
            surface.setAttribute('aria-hidden', 'true');
            Object.assign(surface.style, { position: 'absolute', zIndex: '1', width: '46px', height: '6px',
               left: `${x - box.left - 23}px`, top: `${y - box.top - 3}px` });
            el.append(surface);
            if ([x - 20, x + 20].every(px => document.elementFromPoint(px, y) === surface)) return { x, y };
            surface.remove();
         }
         throw new Error('No visible chart surface for two-finger input');
      });
      const originalWindow = new URL(page.url()).searchParams.get('win');
      await page.evaluate(() => {
         window.__pinchAccepted = 0;
         window.__pinchSpan = 0;
         window.addEventListener('touchmove', event => {
            if (event.touches.length === 2 && event.defaultPrevented) {
               window.__pinchAccepted++;
               const [a, b] = event.touches;
               window.__pinchSpan = Math.abs(a.clientX - b.clientX);
            }
         }, { passive: true });
      });
      const points = distance => [{ id: 1, x: x - distance, y }, { id: 2, x: x + distance, y }];
      const send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
      await send('touchStart', points(20));
      const t0 = await page.evaluate(() => { window.__startFrames(); return window.__mark(); });
      for (let i = 1; i <= 25; i++) {
         await send('touchMove', points(20 + i * 3));
         await page.waitForTimeout(16);
      }
      const during = await page.evaluate(async () => {
         // Give the last movement a frame before ending the measurement, still with both fingers down.
         await new Promise(resolve => requestAnimationFrame(resolve));
         window.__stopFrames();
         return { stop: performance.now(), frames: window.__perf.frames, accepted: window.__pinchAccepted, span: window.__pinchSpan };
      });
      await send('touchEnd', []);
      // Chromium can deliver one event per moving contact, so count the final span too.
      if (during.accepted < 25 || Math.abs(during.span - 190) > 1)
         throw new Error(`Incomplete chart pinch: ${during.accepted} accepted moves, final span ${during.span}px (expected 190px)`);
      await page.waitForFunction(original => new URLSearchParams(location.search).get('win') !== original, originalWindow);
      const tasks = await page.evaluate(() => window.__perf.tasks);
      const frames = during.frames.sort((a, b) => a - b);
      return {
         duringMs: round(during.stop - t0), ...summarizeTasks(tasks.filter(([s]) => s < during.stop), t0),
         slowFrames: frames.filter(f => f > 50).length, maxFrameMs: round(Math.max(0, ...frames)),
         p95FrameMs: round(frames[Math.floor(frames.length * 0.95)] ?? 0),
      };
   } finally { await context.close(); }
}

const PAGES = { home: '/', read: '/read/john/3', verse: '/verse/john/3/16', study: '/study', insights: '/insights', research: '/research',
   'tl-main': '/timeline', 'tl-regions': '/timeline/regions', 'tl-map': '/timeline/map', 'tl-genealogy': '/timeline/genealogy',
   'tl-spiral': '/timeline/spiral', 'tl-prophecies': '/timeline/prophecies', 'tl-review': '/timeline/review' };

const SCENARIOS = [
   ...Object.entries(PAGES).map(([ id, url ]) => ({ id, kind: 'load', run: (b, base) => loadMetrics(b, base, url) })),
   { id: 'main-forced-layout', kind: 'layout', run: forcedLayout },
   { id: 'main-tap', kind: 'interaction', run: (b, base) => interaction(b, base, '/timeline', null,
      page => page.locator('.main-drawing g[data-chapter="daniel-9"]').first().click({ force: true })) },
   { id: 'main-set-checked', kind: 'interaction', run: (b, base) => interaction(b, base, '/timeline', sheet,
      page => page.getByRole('button', { name: /^Verified only/ }).click()) },
   { id: 'main-set-complete', kind: 'interaction', run: (b, base) => interaction(b, base, '/timeline?set=checked',
      null, page => page.getByRole('button', { name: /^(Complete|Show the complete data)/ }).first().click()) },
   { id: 'main-zoom-in', kind: 'interaction', run: (b, base) => interaction(b, base, '/timeline', null,
      page => page.getByRole('button', { name: 'Zoom in', exact: true }).first().click()) },
   { id: 'main-zoom-out', kind: 'interaction', run: (b, base) => interaction(b, base, '/timeline?win=-1500..-500', null,
      page => page.getByRole('button', { name: 'Zoom out', exact: true }).first().click()) },
   { id: 'main-view-return', kind: 'interaction', run: (b, base) => interaction(b, base, '/timeline', async page => { await nav(page, '/timeline/regions'); await page.waitForTimeout(2500); },
      page => nav(page, '/timeline')) },
   { id: 'main-pinch', kind: 'pinch', profile: 'mobile', run: (b, base) => pinchChart(b, base, '/timeline', '.main-drawing') },
   { id: 'regions-pinch', kind: 'pinch', profile: 'mobile', run: (b, base) => pinchChart(b, base, '/timeline/regions?win=-900..-500', '.regions-chart') },
   { id: 'prophecies-drag', kind: 'interaction', run: (b, base) => interaction(b, base, '/timeline/prophecies', null, page => dragChart(page)) },
   { id: 'map-first-use', kind: 'interaction', run: (b, base) => interaction(b, base, '/timeline', null, async page => { await nav(page, '/timeline/map'); await page.getByRole('img', { name: /^Map in / }).waitFor({ timeout: 20000 }); }) },
   { id: 'map-zoom-3', kind: 'interaction', run: (b, base) => interaction(b, base, '/timeline/map', null, async page => {
      for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Zoom in', exact: true }).first().click(); }) },
];

/** Field-wise median of numeric fields over the runs (non-numeric fields come from the median-ordered middle run). */
function median(all) {
   if (all.length === 1) return all[0];
   const out = { ...all[Math.floor(all.length / 2)] };
   for (const key of Object.keys(out)) {
      if (typeof out[key] !== 'number') continue;
      const v = all.map(r => r[key]).filter(x => typeof x === 'number').sort((a, b) => a - b);
      out[key] = v[Math.floor(v.length / 2)];
   }
   return out;
}

// ---- run ----
if (args.includes('--list')) { console.log(SCENARIOS.map(s => s.id).join('\n')); process.exit(0); }
const dist = path.join(root, 'dist');
if (args.includes('--build') || !existsSync(path.join(dist, 'index.html'))) {
   execFileSync('npm', [ 'run', 'build' ], { cwd: root, stdio: 'inherit' });
   execFileSync(process.execPath, [ 'scripts/precompress.mjs', 'dist' ], { cwd: root, stdio: 'inherit' });
}
const wanted = SCENARIOS.filter(s => (!only || only.includes(s.id)) && (!s.profile || s.profile === profileName));
if (only) for (const id of only) if (!wanted.some(s => s.id === id)) throw new Error(`scenario ${id} is not available on ${profileName} (see --list)`);

const builds = baselineDist ? { before: baselineDist, after: dist } : { after: dist };
const servers = {};
let browser, version;
const summaries = { before: {}, after: {} }, samples = { before: {}, after: {} };
try {
   for (const [label, dir] of Object.entries(builds)) servers[label] = await startServer(dir, 0);
   browser = await chromium.launch();
   version = browser.version();
   for (const s of wanted) {
      process.stderr.write(`${profileName} ${s.id}... `);
      const measured = { before: [], after: [] };
      try {
         for (let i = 0; i < runs; i++) {
            const order = Object.keys(builds);
            if (i % 2) order.reverse();
            for (const label of order) measured[label].push(await s.run(browser, `http://127.0.0.1:${servers[label].port}`));
         }
         for (const label of Object.keys(builds)) {
            samples[label][s.id] = measured[label];
            summaries[label][s.id] = { kind: s.kind, ...median(measured[label]), ...(runs > 1 ? { runs } : {}) };
         }
         process.stderr.write('ok\n');
      } catch (e) {
         const error = String(e.message).split('\n')[0];
         for (const label of Object.keys(builds)) summaries[label][s.id] = { kind: s.kind, error };
         process.stderr.write(`FAILED ${error}\n`);
      }
   }
} finally {
   await browser?.close();
   for (const server of Object.values(servers)) await server.close();
}

const results = summaries.after;
const out = { profile: profileName, date: new Date().toISOString().slice(0, 10), chromium: version, commit: (() => { try { return execFileSync('git', [ 'rev-parse', '--short', 'HEAD' ], { cwd: root, encoding: 'utf8' }).trim(); } catch { return null; } })(), results,
   ...(baselineDist ? { baseline: summaries.before, samples } : {}) };
if (outFile) await writeFile(outFile, JSON.stringify(out, null, 2) + '\n');

const pad = (v, w) => String(v ?? '-').padEnd(w);
console.log(`\n${profileName} (chromium ${version})`);
console.log(pad('page', 20) + [ 'FCP', 'LCP', 'CLS', 'LT n/ms', 'TBT', 'lastLT', 'KB wire', 'req', 'SVG' ].map(h => pad(h, 9)).join(''));
for (const [ id, r ] of Object.entries(results).filter(([ , r ]) => r.kind === 'load'))
   console.log(r.error ? `${pad(id, 20)}ERROR ${r.error}` : pad(id, 20) + [ r.fcp, r.lcp, r.cls, `${r.n}/${r.totalMs}`, r.tbtMs, r.lastEndMs, r.wireKB, r.requests, r.svg ].map(v => pad(v, 9)).join(''));
console.log('\n' + pad('interaction', 20) + [ 'to2rAF', 'LT n/tot/max', 'slow fr', 'p95 fr' ].map(h => pad(h, 14)).join(''));
for (const [ id, r ] of Object.entries(results).filter(([ , r ]) => r.kind === 'interaction'))
   console.log(r.error ? `${pad(id, 20)}ERROR ${r.error}` : pad(id, 20) + [ r.toRafMs, `${r.n}/${r.totalMs}/${r.maxMs}`, r.slowFrames, r.p95FrameMs ].map(v => pad(v, 14)).join(''));
for (const [ id, r ] of Object.entries(results).filter(([ , r ]) => r.kind === 'layout'))
   console.log(r.error ? `\n${id}: ERROR ${r.error}` : `\n${id}: forced layout ${r.forcedLayoutMs} ms in ${r.forcedLayoutN} layouts (PeriodStrip chunk ${r.periodStripChunkMs} ms); top: ${r.top.join('; ') || 'none'}`);


for (const [id, r] of Object.entries(results).filter(([, r]) => r.kind === 'pinch')) {
   const row = row => `${row.n} long tasks / ${row.totalMs} ms, p95 ${row.p95FrameMs} ms, ${row.slowFrames} slow frames`;
   console.log(r.error ? `${id}: ERROR ${r.error}` :
      `${id}: ${baselineDist ? row(summaries.before[id]) + ' → ' : ''}${row(r)}`);
}
