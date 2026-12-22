// @vitest-environment node
import { expect, it } from 'vitest';
import mainPeople from '../../../../public/generated/timeline/all/people.json';
import minorPeople from '../../../../public/generated/timeline/all/people-minor.json';
import type { Person } from '../../../timeline/contract';
import { textWidth } from '../../../timeline/scale/packing';
import { hitsBox, sharesTrack, type Box, type Span } from './treeTracks';
import { descendsFrom, drawTree } from './treeDrawing';
import { fitZoom, limitOffset, openView, OPEN_REACH, treeLayout, type TreeNode } from './treeLayout';
import { nameInTree } from './treeNames';

type CpuTime = { user: number; system: number };
const { process: runtime, console: output } = globalThis as unknown as {
   console: { log(text: string): void };
   process: { env: { CI?: string; TREE_TIMING?: string }; threadCpuUsage(previous?: CpuTime): CpuTime };
};

it('draws Adam’s whole tree with all descendants within the overview budget', () => {
   const roster = [...mainPeople.people, ...minorPeople.people] as Person[];
   const people = new Map(roster.map(person => [person.id, person]));
   const layout = treeLayout(people, { selected: 'adam', level: 2, highlight: 'desc', line: null, open: new Set() });
   const byId = new Map(layout.nodes.map(n => [n.id, n])), target = byId.get('adam')!;
   expect(layout.nodes.length).toBeGreaterThan(1500);
   const { w, h } = { w: 390, h: 600 };
   const { fit } = fitZoom(layout, { w, h });
   const k = Math.min(fit, (w - Math.min(144, w * 0.29)) / layout.width);
   const x = Math.max(limitOffset(w / 2 - target.x * k, w, layout.width * k), w - layout.width * k - 20);
   const y = limitOffset(h / 2 - target.y * k, h, layout.height * k, OPEN_REACH);
   const box = (m: number) => ({ left: (-x - w * m) / k, right: (w * (1 + m) - x) / k,
      top: (-y - h * m) / k, bottom: (h * (1 + m) - y) / k });
   const viewport = box(0), coverage = box(1);
   const draw = () => drawTree(layout, byId, target, 'en', viewport, coverage, k, true);
   draw(); // Warm the Node code path once, as the browser does before repeated gesture commits.
   // Measure the draw, not time spent descheduled while the other Vitest workers run.
   const start = runtime.threadCpuUsage();
   const result = draw();
   const { user, system } = runtime.threadCpuUsage(start);
   const elapsed = (user + system) / 1000;
   const timing = `Adam / All / Descendants: ${elapsed.toFixed(1)} ms CPU`;
   if (runtime.env.TREE_TIMING) output.log(timing);
   expect(elapsed, timing).toBeLessThan(runtime.env.CI ? 450 : 150);
   expect(result.labels.has(target.id)).toBe(true);
   expect(result.labels.has('jesus')).toBe(true); // The far end of this highlighted tree.
});

it('places the names of the largest phone trees at 80% and 64% within the zoom-step budget', () => {
   // David, Jacob and Abraham as they open on a phone, one and two steps out: the settled placement after a zoom step
   // (design round 3 I-1, Codex round 3 #3: no slower than main + 25% in the browser; this is its Node guard).
   const rows: string[] = [];
   for (const selected of ['david', 'jacob', 'abraham']) for (const steps of [1, 2]) {
      const view = phoneView(selected, steps);
      const draw = () => drawView(view, true);
      draw(); // Warm, as above.
      const start = runtime.threadCpuUsage();
      draw();
      const { user, system } = runtime.threadCpuUsage(start);
      const elapsed = (user + system) / 1000;
      rows.push(`${selected} ${Math.round(view.k * 100)}%: ${elapsed.toFixed(1)} ms CPU`);
      expect(elapsed, rows.at(-1)).toBeLessThan(runtime.env.CI ? ZOOM_BUDGET * 3 : ZOOM_BUDGET);
   }
   if (runtime.env.TREE_TIMING) output.log(rows.join('\n'));
}, 60_000);

const everyone = new Map(([...mainPeople.people, ...minorPeople.people] as Person[]).map(person => [person.id, person]));
// Draw at 100 % with the box's top-left corner at (left, top), placed by one of the people shown.
function drawAround(selected: string, level: 0 | 1 | 2, place: (byId: Map<string, TreeNode>) => Box, pills = true) {
   const full = treeLayout(everyone, { selected, level, highlight: 'anc', line: null, open: new Set() });
   const layout = pills ? full : { ...full, pills: [], runs: [] };
   const byId = new Map(layout.nodes.map(n => [n.id, n]));
   const viewport = place(byId), w = viewport.right - viewport.left, h = viewport.bottom - viewport.top;
   const coverage = { left: viewport.left - w, right: viewport.right + w, top: viewport.top - h, bottom: viewport.bottom + h };
   return drawTree(layout, byId, byId.get(selected)!, 'en', viewport, coverage, 1, false);
}
// A zoom step's placement in Node, per view (ms CPU; three times that on CI, as for Adam's tree).
const ZOOM_BUDGET = 150;
// The phone tree's drawing as it opens on someone (box 337×718, as on a 390×844 phone), panned by `dx` screen pixels
// and zoomed `steps` times by 0.8 around the − button’s pivot (two thirds down on phones).
const PHONE_BOX = { w: 337, h: 718 };
// (Negative steps zoom in. dx and dy pan it, in screen pixels.)
function phoneView(selected: string, steps = 0, dx = 0, box = PHONE_BOX, locale: 'en' | 'it' = 'en', dy = 0) {
   // (The tree as the page first shows it: level 1.)
   const layout = treeLayout(everyone, { selected, level: 1, highlight: 'anc', line: null, open: new Set(), locale, phone: box === PHONE_BOX });
   const byId = new Map(layout.nodes.map(n => [n.id, n])), target = byId.get(selected)!;
   const ids = new Set([...layout.links.filter(l => !l.hiddenCount && l.via !== 'ancestor' && (l.from === selected || l.to === selected))
      .map(l => l.from === selected ? l.to : l.from), ...layout.spouses.flatMap(({ a, b }) => a === selected ? [b] : b === selected ? [a] : [])]);
   let v = openView(layout.nodes, target, box, 1, 'anc', layout.nodes.filter(n => ids.has(n.id) && n.id !== selected && !n.lit));
   for (let i = 0; i < Math.abs(steps); i++) {
      const by = steps > 0 ? 0.8 : 1.25, k = v.k * by, cx = box.w / 2, cy = box === PHONE_BOX ? box.h * 2 / 3 : box.h / 2;
      v = { k, x: limitOffset(cx - (cx - v.x) * by, box.w, layout.width * k),
         y: limitOffset(cy - (cy - v.y) * by, box.h, layout.height * k, OPEN_REACH) };
   }
   const x = v.x + dx, y = v.y + dy, k = v.k, area = (m: number) => ({ left: (-x - box.w * m) / k, right: (box.w * (1 + m) - x) / k,
      top: (-y - box.h * m) / k, bottom: (box.h * (1 + m) - y) / k });
   return { layout, byId, target, viewport: area(0), coverage: area(1), k, locale };
}
// The people whose dots a drawn line, shown at rest, passes over (other than its own two ends), as "from>to: id".
function linesOverDots(result: ReturnType<typeof drawTree>, view: Pick<ReturnType<typeof phoneView>, 'byId' | 'viewport'>) {
   const { byId, viewport } = view, hits: string[] = [];
   const seen = [...byId.values()].filter(n => n.x >= viewport.left && n.x <= viewport.right && n.y >= viewport.top && n.y <= viewport.bottom);
   for (const link of result.links.filter(l => !l.preview)) {
      const points: Array<{ x: number; y: number }> = [];
      let at = { x: 0, y: 0 };
      for (const [, op, args] of link.d.matchAll(/([MLC])([^MLC]*)/g)) {
         const n = args.split(/[ ,]+/).filter(Boolean).map(Number);
         if (op === 'C') {
            const [c, d, b] = [0, 2, 4].map(i => ({ x: n[i], y: n[i + 1] }));
            for (let t = 0; t <= 1; t += 1 / 64) {
               const u = 1 - t;
               points.push({ x: u ** 3 * at.x + 3 * u * u * t * c.x + 3 * u * t * t * d.x + t ** 3 * b.x,
                  y: u ** 3 * at.y + 3 * u * u * t * c.y + 3 * u * t * t * d.y + t ** 3 * b.y });
            }
            at = b;
         } else {
            const b = { x: n[0], y: n[1] };
            if (op === 'L') for (let t = 0; t <= 1; t += 1 / 64) points.push({ x: at.x + (b.x - at.x) * t, y: at.y + (b.y - at.y) * t });
            at = b;
         }
      }
      for (const n of seen) if (n.id !== link.from && n.id !== link.to &&
         points.some(p => p.x >= viewport.left && p.x <= viewport.right && p.y >= viewport.top && p.y <= viewport.bottom &&
            Math.hypot(p.x - n.x, p.y - n.y) < 4.5)) hits.push(`${link.from}>${link.to}: ${n.id}`);
   }
   return hits;
}
const drawView = (view: ReturnType<typeof phoneView>, phone: boolean, narrow = phone) =>
   drawTree(view.layout, view.byId, view.target, view.locale, view.viewport, view.coverage, view.k, phone, undefined,
      count => view.locale === 'en' ? `${count} more` : count === 1 ? 'altro 1' : 'altri ' + count, narrow);

it('moves a bend past a third dot only when the sampled curve hits it, in either lane direction', () => {
   const viewport = { left: 0, top: 0, right: 500, bottom: 400 };
   for (const dir of [-1, 1]) {
      const node = (id: string, lane: number, row: number): TreeNode => ({
         id, person: everyone.get(id)!, lane, row, x: 200 + lane * 104, y: 80 + row * 28, lit: false, onTimeline: false,
      });
      const draw = (row: number) => {
         const nodes = [node('isaac', 0, 0), node('jacob', dir, 3), node('esau', dir / 2, row)];
         const byId = new Map(nodes.map(n => [n.id, n]));
         const result = drawTree({ width: 500, height: 400, rowH: 28, colW: 104, nodes, pills: [], runs: [], spouses: [],
            links: [{ from: 'isaac', to: 'jacob', via: 'parent', kind: 'blood', hiddenCount: 0, dash: '', lit: false }],
         }, byId, nodes[0], 'en', viewport, viewport, 1, true);
         expect(linesOverDots(result, { byId, viewport })).toEqual([]);
         return result.links.find(l => !l.preview)!.d;
      };
      // With the first gap blocked the vertical extends to the last gap, 58 px below Isaac.
      expect(draw(0.5)).toContain('L200,138C');
      expect(draw(2.5)).not.toContain('L200,138C');
   }
});

it('keeps level phone spouse arrows clear of their dot and tilts toward the partner or same-row slot', () => {
   for (const id of ['keturah', 'hagar', 'joseph', 'bath-sheba', 'isaac', 'aaron']) {
      const view = phoneView(id, 1);
      const spouses = drawView(view, true).stubs.filter(s => !s.link);
      if (id === 'bath-sheba') {
         const david = spouses.find(s => s.node.id === id && s.peer.id === 'david')!;
         expect(david.label.name).toBe('= David ↙');
         expect(david.label.y).toBeGreaterThan(david.node.y);
         // Leave just enough room for the original level slot at the bottom edge.
         const bottom = david.label.bottom - 1 / view.k;
         const clipped = drawView({ ...view, viewport: { ...view.viewport, bottom } }, true);
         const kept = clipped.stubs.find(s => s.node.id === id && s.peer.id === 'david')!;
         expect(kept.label.name).toContain('David');
         expect(kept.label.y).toBe(kept.node.y);
      }
      for (const { node, peer, label } of spouses) {
         const arrow = label.name.slice(-1), offset = label.y - node.y;
         if (Math.abs(offset * view.k) < 7) {
            if (arrow === '←') expect(label.left).toBeLessThan(node.x);
            if (arrow === '→') expect(label.right).toBeGreaterThan(node.x);
         }
         // Holds where the partner's side is free, as in all six views. The fallback may tilt the other way.
         if ('↖↗↙↘'.includes(arrow)) {
            const tilt = '↖↗'.includes(arrow) ? -1 : 1;
            expect(tilt).toBe(Math.sign(peer.y - node.y || offset || -1));
         }
      }
   }
});

it('narrow: no line shown at rest runs over another person’s dot, even where its stubs find no room (Codex round 3 #1)', () => {
   // Abraham's phone tree panned 40px right: Athaliah's line to Ahaziah ran down through Sarah, Ishmael and Levi.
   const panned = phoneView('abraham', 0, 40);
   expect(linesOverDots(drawView(panned, true), panned)).toEqual([]);
   // David at 80% with a fine pointer. Both desktop and narrow fallbacks must now
   // turn away from the trunk when there is no clear direct path to Solomon.
   const fine = phoneView('david', 1, 0, { w: 820, h: 700 });
   expect(linesOverDots(drawView(fine, false, false), fine)).toEqual([]);
   expect(linesOverDots(drawView(fine, false, true), fine)).toEqual([]);
}, 60_000);

const ahaziah = 'ahaziah-king-of-judah', athaliah = 'athaliah-queen-of-judah';
it.each([[ahaziah, 1], [ahaziah, 2], ['jesus', 1], ['jesus', 2], ['jacob', 2]] as const)(
   'narrow mouse: keeps Athaliah → Ahaziah visible without crossing dots for %s after %i zoom steps', (selected, steps) => {
      const view = phoneView(selected, steps, 0, { w: 750, h: 700 });
      const drawing = drawView(view, false, true);
      // A preview-only path disappears at rest. The child needs a readable replacement naming his mother.
      expect(naming(drawing.stubs, athaliah).some(s => s.node.id === ahaziah)).toBe(true);
      expect(drawing.stubFont * view.k).toBeCloseTo(11);
      expect(linesOverDots(drawing, view)).toEqual([]);
   });

it.each([3, 4, 5])('phone overview keeps Athaliah’s link clear of dots after %i zoom steps', steps => {
   const view = phoneView('david', steps);
   const drawing = drawView(view, true);
   expect(drawing.links.some(l => l.from === athaliah && l.to === ahaziah && !l.preview)).toBe(true);
   expect(linesOverDots(drawing, view)).toEqual([]);
});

it.each([
   ['jesus', 0, 'ithamar', '+4', false],
   ['david', 1, 'abiram-son-of-eliab', '+2', false],
   ['david', 1, 'muppim', '+1', true],
] as const)('%s step %i keeps %s’s %s marker inside the drawing with its stem', (id, steps, child, count, phone) => {
   const view = phoneView(id, steps, 0, phone ? PHONE_BOX : { w: 699, h: 756 });
   const { viewport, k } = view;
   const { pills, links } = drawView(view, phone);
   const marker = pills.find(({ p }) => p.child === child && p.label === count)!;
   expect(links.some(link => link.id === marker.p.id && link.to === child && !link.preview)).toBe(true);
   const { left, top, right, bottom } = marker.box;
   expect(Math.min(left - viewport.left, viewport.right - right) * k).toBeGreaterThanOrEqual(1);
   expect(Math.min(top - viewport.top, viewport.bottom - bottom)).toBeGreaterThanOrEqual(1);
});

// The stubs that name someone, from either end.
const naming = (stubs: ReturnType<typeof drawTree>['stubs'], id: string) =>
   stubs.filter(s => [s.node.id, s.peer.id, ...s.group?.peers.map(p => p.id) ?? []].includes(id));

it('uses the same child ID in both languages when tier and score tie', () => {
   const son = (locale: 'en' | 'it') => {
      const { layout, byId, target, viewport, coverage, k } = phoneView('david', 1, 0, PHONE_BOX, locale);
      const drawing = drawTree(layout, byId, target, locale, viewport, coverage, k, true,
         (text, px, bold) => ({ width: textWidth(text, px, bold ? 650 : 400), height: 14 }));
      return drawing.stubs.find(s => s.node.id === 'bath-sheba' && s.link)?.peer.id;
   };
   const chosen = son('en');
   expect(chosen).toBe('shammua-son-of-david');
   expect(son('it')).toBe(chosen);
});

it('uses the continuous score before the ID for two major children', () => {
   const drawing = drawView(phoneView('zipporah'), true);
   expect(drawing.stubs.find(s => s.link?.from === 'isaac' && s.node.id === 'isaac')?.peer.id).toBe('jacob');
});

it('switches to the other child only when neither spelling of the first fits', () => {
   const { layout, byId, target, viewport, coverage, k } = phoneView('david', 1);
   const sons = (tooWide: RegExp) => drawTree(layout, byId, target, 'en', viewport, coverage, k, true,
      (text, px, bold) => ({ width: tooWide.test(text) ? 400 : textWidth(text, px, bold ? 650 : 400), height: 14 }),
      count => count + ' more').stubs.filter(s => s.node.id === 'bath-sheba' && s.link).map(s => s.peer.id);
   expect(sons(/Shammua/)).not.toContain('shobab-son-of-david');
   expect(sons(/Shammua|Sammua/)).toContain('shobab-son-of-david');
});

it('keeps continuation boxes and stems fixed across arrow fallback widths', () => {
   const { layout, byId, target, viewport, coverage, k } = phoneView('jacob', 1);
   const draw = (arrowWidth: number) => drawTree(layout, byId, target, 'en', viewport, coverage, k, true,
      (text, px, bold) => ({
         width: textWidth(text.replace(/[←→↖-↙]/, ''), px, bold ? 650 : 400) + (/[←→↖-↙]/.test(text) ? arrowWidth : 0),
         height: 14,
      })).stubs.map(({ label, d }) => ({ label, d }));
   const narrow = draw(7);
   expect(narrow.some(({ label }) => /[↖-↙]/.test(label.name))).toBe(true);
   expect(narrow.some(({ label }) => /[←→]/.test(label.name))).toBe(true);
   for (const { label } of narrow) expect(label.textLength).toBeCloseTo(label.right - label.left - 2 / k);
   expect(draw(12)).toEqual(narrow);
});

it.each([['jacob', 1], ['abraham', 2], ['david', 0]] as const)(
   '%s’s offscreen children and spouses have nearby stubs owned by a named dot (step %i)', (id, steps) => {
      const view = phoneView(id, steps);
      const { byId, viewport: v, target, k } = view;
      const inside = (n: TreeNode) => n.x >= v.left && n.x <= v.right && n.y >= v.top && n.y <= v.bottom;
      const dots = [...byId.values()].filter(inside);
      const { labels, stubs } = drawView(view, true);
      const peers = new Set<string>();
      for (const { node, peer, label, group } of stubs) {
         expect(labels.has(node.id), node.id).toBe(true);
         const distance = (n: TreeNode) => Math.hypot(n.y - label.y, Math.max(0, label.left - n.x, n.x - label.right));
         for (const dot of dots) expect(distance(node), label.name).toBeLessThanOrEqual(distance(dot));
         const toEdge = (n: TreeNode) => Math.hypot(Math.max(0, label.left + 1 / k - n.x, n.x - label.right + 1 / k),
            Math.max(0, label.top - n.y, n.y - label.bottom));
         for (const dot of dots) if (dot !== node) expect(toEdge(dot), label.name).toBeGreaterThanOrEqual(1.5 * toEdge(node));
         if (node !== target) continue;
         if (group?.kind === 'children') expect(label.top).toBeGreaterThan(node.y);
         if (group?.kind === 'spouses') for (const spouse of group.peers) {
            expect(label.name.endsWith(spouse.x < node.x ? '←' : '→')).toBe(true);
         }
         expect(distance(node) * k).toBeLessThanOrEqual(40);
         for (const p of group?.peers ?? [peer]) peers.add(p.id);
      }
      for (const p of [...target.person.spouses, ...target.person.children.map(child => child.person)]) {
         const n = byId.get(p);
         if (n && !inside(n)) expect(peers.has(p), p).toBe(true);
      }
   });

it('keeps continuation labels distinct from generation counts and attaches marriage stubs to named people', () => {
   const drawing = drawView(phoneView('david'), true);
   const names = new Set<string>();
   expect(drawing.stubs.some(s => s.group && s.group.peers.length > 10)).toBe(true);
   for (const stub of drawing.stubs) {
      if (!stub.link) expect(drawing.labels.has(stub.node.id)).toBe(true);
      // A spouse count follows the first name. It never replaces a name as a marker would.
      if (stub.group?.kind === 'spouses' && stub.peer.id === 'michal') {
         expect(stub.label.name).toBe('= Michal +2 →');
         expect(stub.group.peers).toHaveLength(3);
      } else expect(stub.label.name).not.toMatch(/\+\d|…/);
      const shown = stub.group ? stub.group.parts.filter(p => !p.text.endsWith(' more')).map(p => p.peer.id) : [stub.peer.id];
      for (const id of shown) {
         expect(names.has(id), id).toBe(false);
         names.add(id);
      }
   }
});

it('phone: names 12px, 11px below 75%; stubs 11px at every reading zoom, never smaller (Codex round 2 #4)', () => {
   const layout = treeLayout(everyone, { selected: 'david', level: 2, highlight: 'anc', line: null, open: new Set() });
   const byId = new Map(layout.nodes.map(n => [n.id, n])), david = byId.get('david')!;
   for (const [k, name] of [[1, 12], [0.8, 12], [0.64, 11]] as const) {
      const w = 337 / k, h = 718 / k;
      const viewport = { left: david.x - w / 2, right: david.x + w / 2, top: david.y - h / 2, bottom: david.y + h / 2 };
      const coverage = { left: viewport.left - w, right: viewport.right + w, top: viewport.top - h, bottom: viewport.bottom + h };
      const result = drawTree(layout, byId, david, 'en', viewport, coverage, k, true);
      expect(result.font * k).toBeCloseTo(name, 6);
      expect(result.stubFont * k).toBeCloseTo(11, 6);
      expect(result.stubs.length).toBeGreaterThan(0);
   }
   // (Three of David's phone drawings with every stub: a few seconds alone, more beside the whole suite.)
}, 60_000);

it('keeps a grandmother’s link when the parent shown does not descend from her (Timothy ← Lois)', () => {
   expect(descendsFrom(everyone, 'eunice', 'lois')).toBe(false);
   // Timothy and Eunice in the box, Lois one lane to the left of it, with no pill to stand for the link (as when
   // the pill is cut off by the box's edge).
   const result = drawAround('timothy', 2, byId => {
      const timothy = byId.get('timothy')!;
      expect(byId.get('lois')!.x).toBeLessThan(timothy.x - 40);
      return { left: timothy.x - 40, right: timothy.x + 440, top: 0, bottom: 260 };
   }, false);
   expect(result.links.some(l => l.from === 'lois' && l.to === 'timothy' && !l.preview) ||
      naming(result.stubs, 'lois').some(s => s.node.id === 'timothy')).toBe(true);
});

it('counts visited people when limiting an ancestry search', () => {
   expect(descendsFrom(everyone, 'jacob', 'isaac', 0)).toBe(false);
   expect(descendsFrom(everyone, 'jacob', 'isaac', 1)).toBe(true);
   expect(descendsFrom(everyone, 'jacob', 'terah', 1)).toBe(false);
   expect(descendsFrom(everyone, 'jacob', 'jacob')).toBe(false);
});

it('drops a remote ancestor’s link that a nearer parent descending from him shows (Terah → Jacob’s sons)', () => {
   expect(descendsFrom(everyone, 'jacob', 'terah')).toBe(true);
   // Terah's and Jacob's rows in the box, Jacob's sons just below it.
   const result = drawAround('jacob', 1, byId => {
      const terah = byId.get('terah')!, jacob = byId.get('jacob')!, issachar = byId.get('issachar')!;
      expect(issachar.y).toBeGreaterThan(jacob.y + 20);
      return { left: terah.x - 240, right: terah.x + 240, top: terah.y - 20, bottom: jacob.y + 20 };
   });
   expect(naming(result.stubs, 'issachar').length).toBeGreaterThan(0);
   expect(naming(result.stubs, 'issachar').filter(s => s.node.id === 'terah' || s.peer.id === 'terah')).toEqual([]);
});

// Small, uncrowded layouts isolate the distance and priority rules from the
// particular people and marker positions in the full timeline.
function junction(x: number, rows: number, spouse: boolean, width = 900, trunk = 40, lit?: boolean, height = 900, phone = false) {
   const node = (id: string, x: number, row: number): TreeNode => ({
      id, person: everyone.get(id)!, x, row, y: 120 + 28 * row, lane: Math.round(x / 104), onTimeline: false, lit: id === 'noah',
   });
   const first = node('laban', 140, 0), second = node('rachel', x, rows), target = node('noah', trunk, 22);
   const nodes = [target, first, second];
   if (lit !== undefined) {
      first.lit = second.lit = true;
      nodes.push(node('jacob', 340, 0));
   }
   const frame = { left: 0, right: width, top: 0, bottom: height };
   return drawTree({
      nodes, width: 1200, height: 900, rowH: 28, colW: 104, pills: [], runs: [],
      links: spouse ? [] : [{ from: first.id, to: second.id, via: 'parent', kind: 'blood', hiddenCount: 0, dash: '', lit: !!lit }],
      spouses: spouse || lit !== undefined ? [{ a: spouse ? first.id : 'jacob', b: second.id }] : [],
   }, new Map(nodes.map(n => [n.id, n])), target, 'en', frame, frame, 1, phone);
}

it.each([false, true])('draws a visible pair through half the frame height (marriage %s)', spouse => {
   const limit = 2 * 12 * 28;
   const pair = (height: number) => junction(556, 12, spouse, 900, 40, undefined, height);
   const near = pair(limit + 1);
   const far = pair(limit - 1);
   expect(pair(limit).stubs).toHaveLength(0);
   // A long but nearly horizontal connection stays continuous.
   expect(junction(556, 1, spouse, 2 * Math.hypot(416, 28) - 1).stubs).toHaveLength(0);
   expect(near.stubs).toHaveLength(0);
   expect((spouse ? near.spouses : near.links).filter(s => !s.preview)).toHaveLength(1);
   expect(far.stubs.map(s => s.node.id).sort()).toEqual(['laban', 'rachel']);
   expect((spouse ? far.spouses : far.links).filter(s => !s.preview)).toHaveLength(0);
});

it('keeps named ends on opposite sides of the trunk even below the distance cutoff', () => {
   expect(junction(556, 1, false, 900, 348).stubs).toHaveLength(2);
});

it('reserves named marriage ends beyond twelve rows on a phone', () => {
   const near = junction(244, 12, true, 390, 40, undefined, 900, true);
   expect(near.spouses.filter(s => !s.preview)).toHaveLength(1);
   expect(near.stubs).toHaveLength(0);
   expect(junction(244, 13, true, 390, 40, undefined, 900, true).stubs).toHaveLength(2);
});

it.each([true, false])('only a highlighted parent preempts a distant spouse for the same offscreen relative (lit %s)', lit => {
   const drawing = junction(972, 13, false, 900, 40, lit);
   expect(drawing.stubs.map(s => [s.node.id, s.peer.id])).toEqual([[lit ? 'laban' : 'jacob', 'rachel']]);
});

it('keeps a thirteen-row marriage continuous when it fits a tall desktop', () => {
   // The phone's twelve-row cutoff does not force stubs on a tall desktop.
   const scene = junction(244, 13, true);
   expect(scene.stubs).toHaveLength(0);
   expect(scene.spouses.filter(s => !s.preview)).toHaveLength(1);
});

it('retries a level marriage with named ends when every bow crosses another dot', () => {
   const node = (id: string, lane: number, row = 1): TreeNode => ({
      id, person: everyone.get(id)!, x: 104 * lane, y: 120 + 24 * row, lane, row, lit: false, onTimeline: false,
   });
   const target = node('jacob', 1);
   const nodes = [target, node('rachel', 5), node('isaac', 3, 0), node('esau', 3), node('joseph', 3, 2)];
   const frame = { top: 0, bottom: 400, left: 0, right: 650 };
   const drawing = drawTree({ width: 650, height: 400, rowH: 24, colW: 104, nodes, links: [], pills: [], runs: [],
      spouses: [{ a: 'jacob', b: 'rachel' }] }, new Map(nodes.map(n => [n.id, n])), target, 'en', frame, frame, 1, false);
   expect(drawing.stubs.map(s => [s.node.id, s.peer.id])).toEqual([['rachel', 'jacob'], ['jacob', 'rachel']]);
   expect(drawing.spouses).toHaveLength(0);
});

it('names both ends of a thirteen-row marriage spanning exactly half the desktop', () => {
   const scene = junction(244, 13, true, 900, 40, undefined, 2 * 13 * 28);
   expect(scene.stubs.map(s => s.node.id).sort()).toEqual(['laban', 'rachel']);
   expect(scene.spouses.filter(s => !s.preview)).toHaveLength(0);
});

it('uses the elevated desktop parent slot at 64% and the side slot above a selected marriage', () => {
   const view = phoneView('jacob', 2, 0, { w: 699, h: 676 });
   const parent = drawView(view, false).stubs.find(s => s.node.id === 'joseph' && s.peer.id === 'rachel')!;
   expect(parent.label.name).toBe('↗ Rachel');
   expect((parent.node.y - parent.label.y) * view.k).toBeCloseTo(35.5);
   const spouse = drawView(phoneView('david'), true).stubs.find(s => s.node.id === 'david' && s.peer.id === 'michal')!;
   expect(spouse.label.x - spouse.node.x).toBeCloseTo(9);
   expect(spouse.node.y - spouse.label.y).toBeCloseTo(22);
});

it('names Jehoiachin and Zerubbabel once per visible end across blood and legal links', () => {
   const layout = treeLayout(everyone, { selected: 'jesus', level: 0, highlight: 'anc', line: null, open: new Set() });
   const links = layout.links.filter(l => l.from === 'jehoiachin' && l.to === 'zerubbabel');
   expect(links.map(l => l.kind).sort()).toEqual(['blood', 'legal']);

   // Isolate this pair across a wide gap, first with Jehoiachin outside the viewport.
   const node = (id: string, x: number, y: number, row: number, lane: number): TreeNode =>
      ({ id, person: everyone.get(id)!, x, y, row, lane, lit: true, onTimeline: false });
   const target = node('jesus', 370, 220, 7, 3);
   const box = { left: 0, top: 0, right: 800, bottom: 400 };
   for (const x of [-200, 120]) {
      const nodes = [node('jehoiachin', x, 70, 1, 1), node('zerubbabel', 620, 340, 10, 6), target];
      const pair = { ...layout, nodes, links, pills: [], runs: [], spouses: [] };
      const drawing = drawTree(pair, new Map(nodes.map(n => [n.id, n])), target, 'en', box, box, 1, false);
      const stubs = drawing.stubs.map(stub => stub.id);
      const expected = ['parent/zerubbabel/jehoiachin'];
      if (x >= box.left) expected.push('parent/jehoiachin/zerubbabel');
      expect(stubs).toEqual(expected);
      // Preview paths only appear during gestures. A second resting line would duplicate the stubs.
      expect(drawing.links.filter(link => !link.preview)).toEqual([]);
      const keys = [...stubs, ...drawing.links.map(link => link.id)];
      expect(new Set(keys).size).toBe(keys.length);
   }
});

// The grouped spouse count and Oolibama both use a centred text anchor.
// Measure the run to the edge of the text, inside the one-pixel box gutter.
it('keeps the Zilpah group in slot [3, 27] beside Jacob at desktop 80%', () => {
   const view = phoneView('jacob', 1, 0, { w: 699, h: 676 });
   const stub = drawView(view, false).stubs.find(s => s.node.id === 'jacob' && s.peer.id === 'zilpah')!;
   expect(stub.label.name).toBe('= Zilpah +1 ←');
   expect((stub.node.x - stub.label.right) * view.k + 1).toBeCloseTo(3);
   expect((stub.node.y - stub.label.y) * view.k).toBeCloseTo(27);
});

it('fits Oolibama in slot [0.5, 14] beside Esau at desktop 64%', () => {
   const view = phoneView('jesus', 2, 0, { w: 699, h: 756 }, 'it');
   const { k } = view;
   const drawing = drawView(view, false);
   const stub = drawing.stubs.find(s => s.node.id === 'esau' && s.peer.id === 'oholibamah-wife-of-esau')!;
   expect(stub.label.name).toBe('= Oolibama ↖');
   expect((stub.node.x - stub.label.right) * k + 1).toBeCloseTo(0.5);
   expect((stub.node.y - stub.label.y) * k).toBeCloseTo(14);
});

it.each(['david', 'jacob'])('leaves the Abiu dot unnamed over a protected marriage at phone 80%% for %s', selected => {
   const view = phoneView(selected, 1, 0, PHONE_BOX, 'it');
   const { layout, byId, viewport } = view;
   const drawing = drawView(view, true);
   const dot = byId.get('abihu')!;
   expect(drawing.visible.has(dot.id)).toBe(true);
   expect(dot.x).toBeGreaterThan(viewport.left);
   expect(dot.x).toBeLessThan(viewport.right);
   expect(dot.y).toBeGreaterThan(viewport.top);
   expect(dot.y).toBeLessThan(viewport.bottom);
   expect(drawing.labels.has(dot.id)).toBe(false);

   // Both marriages cross this slot on David's tree. With the lines removed the low slot fits.
   const spouses = layout.spouses.filter(({ a, b }) =>
      !(a === 'boaz' && b === 'ruth') && !(a === 'elkanah-father-of-samuel' && b === 'hannah'));
   const clear = drawView({ ...view, layout: { ...layout, spouses } }, true);
   const label = clear.labels.get(dot.id)!;
   expect(label.name).toBe('Abiu');
   expect((label.y - dot.y) * view.k).toBeCloseTo(8);
});

it('names Labano with a leader at Jacob phone 80%', () => {
   const view = phoneView('jacob', 1, 0, PHONE_BOX, 'it');
   const { byId } = view;
   const drawing = drawView(view, true);
   const label = drawing.labels.get('laban')!;
   expect(label).toMatchObject({ name: 'Labano', anchor: 'end' });
   expect(label.right).toBeLessThan(byId.get('laban')!.x);
   expect(label.leader).toBeDefined();
});

it('draws a one-lane exit faintly but keeps a vertical exit solid on a spread phone row', () => {
   const node = (id: string, lane: number, row: number): TreeNode => ({
      id, person: everyone.get(id)!, x: 104 * lane, y: 80 + row * 28, row, lane, lit: false, onTimeline: false,
   });
   const target = node('david', 1, 0);
   const nodes = [target, node('isaac', 1, 1), node('jacob', 2, 2), node('jesse', 3, 1), node('solomon', 3, 2)];
   const links = [['isaac', 'jacob'], ['jesse', 'solomon']].map(([from, to]) => ({
      from, to, via: 'parent' as const, kind: 'blood' as const, hiddenCount: 0, dash: '', lit: false,
   }));
   const frame = { top: 0, bottom: 110, left: 0, right: 350 };
   const drawing = drawTree({ width: 800, height: 900, rowH: 28, colW: 104, nodes, links, pills: [], runs: [], spouses: [] },
      new Map(nodes.map(n => [n.id, n])), target, 'en', frame, frame, 1, true);
   const ink = drawing.links.filter(l => !l.preview);
   expect(ink.find(l => l.from === 'isaac')).toMatchObject({ faint: true });
   expect(ink.find(l => l.from === 'jesse')).toBeDefined();
   expect(ink.find(l => l.from === 'jesse')!.faint).toBeFalsy();
});

it('keeps at least two screen pixels between stub text and all other text in crowded families', () => {
   for (const id of ['david', 'abraham', 'jacob']) for (const step of [0, 1, 2]) {
      const { layout, byId, target, viewport, coverage, k } = phoneView(id, step);
      // Supply known glyph bounds. The collision boxes already include half
      // a pixel above and below each text run, and one at each horizontal end.
      const { stubs, labels } = drawTree(layout, byId, target, 'en', viewport, coverage, k, true,
         (text, px, bold) => ({ width: textWidth(text, px, bold ? 650 : 400), height: 14 }), n => n + ' more');
      expect(stubs.length).toBeGreaterThan(0);
      const texts = [...labels.values(), ...stubs.map(s => s.label)];
      for (const { label: a } of stubs) for (const b of texts) {
         if (a === b) continue;
         const x = Math.max(0, Math.max(a.left - b.right, b.left - a.right) * k + 2);
         const y = Math.max(0, Math.abs(a.y - b.y) * k - 14);
         expect(Math.hypot(x, y), a.name + ' / ' + b.name).toBeGreaterThanOrEqual(2);
      }
   }
});

// A drawn line as the spans it was built from.
function spansOf(d: string): Span[] {
   const spans: Span[] = [];
   let at = { x: 0, y: 0 };
   for (const [, op, args] of d.matchAll(/([MLC])([^MLC]*)/g)) {
      const n = args.split(/[ ,]+/).filter(Boolean).map(Number), end = { x: n.at(-2)!, y: n.at(-1)! };
      if (op === 'C') spans.push([at, end, { x: n[0], y: n[1] }, { x: n[2], y: n[3] }]);
      else if (op === 'L') spans.push([at, end]);
      at = end;
   }
   return spans;
}
// The lines shown at rest within `pad` screen pixels of a box, as "from>to".
function linesNear(drawing: ReturnType<typeof drawTree>, box: Box, k: number, pad: number) {
   return [...drawing.links, ...drawing.spouses].filter(l => !l.preview &&
      spansOf(l.d).some(s => hitsBox(s, box, pad / k))).map(l => `${l.from}>${l.to}`);
}
const DESKTOP_BOX = { w: 699, h: 676 };
// As in the browser, where the text is measured. `height` is the line height of the glyphs.
const drawMeasured = (view: ReturnType<typeof phoneView>, phone: boolean, height = 14) =>
   drawTree(view.layout, view.byId, view.target, view.locale, view.viewport, view.coverage, view.k, phone,
      (text, px, bold) => ({ width: textWidth(text, px, bold ? 650 : 400), height }),
      count => view.locale === 'en' ? `${count} more` : 'altri ' + count, phone);

it('tilts a level spouse arrow that would point past its dot, and keeps the head clear of lines', () => {
   for (const [selected, node, peer] of [['isaac', 'abraham', 'hagar'], ['sarah', 'jacob', 'zilpah']]) {
      const view = phoneView(selected), { k } = view, drawing = drawMeasured(view, true);
      const { label } = drawing.stubs.find(s => !s.link && s.node.id === node && s.peer.id === peer)!;
      expect(label.name.slice(-1), selected).toBe('↗');
      // The outer end of an 11px arrowhead at the right end of the text.
      const x = label.right - 0.5 / k, y = label.y - 4.6 / k;
      expect(linesNear(drawing, { left: x, right: x, top: y, bottom: y }, k, 1.5), selected).toEqual([]);
   }
});

it('leaves an arrow level where the partner lies the other way from the label', () => {
   const { label, node, peer } = drawMeasured(phoneView('bath-sheba'), true).stubs
      .find(s => s.node.id === 'bath-sheba' && s.peer.id === 'david')!;
   expect(label.y).toBeLessThan(node.y);
   expect(peer.y).toBeGreaterThan(node.y);
   expect(label.name).toBe('= David ←');
});

it('moves a label up when its downward arrowhead crowds the group on the next row', () => {
   const view = phoneView('bath-sheba', 1, 0, DESKTOP_BOX, 'it');
   const { stubs } = drawMeasured(view, false, 15);
   const { label } = stubs.find(s => !s.link && s.node.id === 'bath-sheba')!;
   const children = stubs.find(s => s.group?.kind === 'children' && s.node.id === 'bath-sheba')!.label;
   expect(label.name).toBe('= Davide ↙');
   // The head reaches 3.8px below the middle of the text.
   expect((children.top - label.y) * view.k - 3.8).toBeGreaterThanOrEqual(6.5);
});

it.each([
   ['jacob', false, 'spouses', 'rebekah>esau'], ['jacob', true, 'spouses', 'rebekah>esau'],
   ['jacob', true, 'children', 'zilpah>asher'], ['david', true, 'children', 'bath-sheba>shobab-son-of-david'],
] as const)('turns a link between others clear of a group label (%s, phone %s, %s: %s)', (selected, phone, kind, link) => {
   const view = phoneView(selected, 1, 0, phone ? PHONE_BOX : DESKTOP_BOX), drawing = drawMeasured(view, phone);
   const { label } = drawing.stubs.find(s => s.node.id === selected && s.group?.kind === kind && (kind === 'children' || s.peer.x < s.node.x))!;
   expect(drawing.links.some(l => !l.preview && `${l.from}>${l.to}` === link)).toBe(true);
   expect(linesNear(drawing, label, view.k, 0)).not.toContain(link);
   expect(linesOverDots(drawing, view)).toEqual([]);
});

it.each([['jacob', 0], ['jacob', 1], ['esau', 0], ['david', 1], ['leah', 0]] as const)('never turns a link onto the lane of an unrelated line (%s, step %i)', (selected, step) => {
   for (const phone of [true, false]) {
      const view = phoneView(selected, step, 0, phone ? PHONE_BOX : DESKTOP_BOX);
      const lines = drawMeasured(view, phone).links.filter(l => !l.preview).map(l => ({ ...l, spans: spansOf(l.d) }));
      // A faint line may leave its parent, or reach its child, along that person's own lane.
      expect(lines.flatMap((a, i) => lines.slice(i + 1).filter(b => !((a.faint || b.faint) && (a.from === b.from || a.to === b.to)) &&
         a.spans.some(s => b.spans.some(other => sharesTrack(s, other)))).map(b => `${a.from}>${a.to} ${b.from}>${b.to}`))).toEqual([]);
   }
});

it('rounds both corners of a link only where each has room and the selection ring stays clear', () => {
   let turned = 0;
   for (const [selected, step, locale] of [['jacob', 1, 'en'], ['jacob', 2, 'en'], ['jacob', 1, 'it'], ['jacob', 2, 'it'], ['leah', 1, 'it']] as const) {
      const view = phoneView(selected, step, 0, PHONE_BOX, locale), { k, target } = view;
      for (const link of drawMeasured(view, true).links.filter(l => ['rebekah>esau', 'rachel>joseph'].includes(`${l.from}>${l.to}`))) {
         const spans = spansOf(link.d);
         if (link.preview || spans.length !== 2 || spans.some(s => s.length === 2)) continue;
         const [[a, turn], [, b]] = spans;
         turned++;
         expect(Math.min(turn.y - a.y, b.y - turn.y) * k, `${selected} ${link.from}>${link.to}`).toBeGreaterThanOrEqual(8 - 1e-6);
         expect(spans.some(s => hitsBox(s, { left: target.x, right: target.x, top: target.y, bottom: target.y }, 10 + 2.9 / k))).toBe(false);
      }
   }
   expect(turned).toBeGreaterThan(1);
});

// The outer end of a tilted arrowhead, as measured in the browser at 11px.
const headOf = (label: Box & { name: string; y: number }, px: number) => {
   const [x, y] = { '↖': [-7, -4.6], '↗': [-0.5, -4.6], '↙': [-9.5, 3.8], '↘': [-2, 3.8] }[label.name.slice(-1)]!.map(n => n * px / 11);
   return { left: label.right + x, right: label.right + x, top: label.y + y, bottom: label.y + y };
};

it.each([
   ['eglah', 0, true, 'en', 'david', 'bath-sheba', '→'], ['jesse', 0, true, 'it', 'david', 'bath-sheba', '←'],
   ['jesse', -1, false, 'en', 'david', 'bath-sheba', '←'], ['shem', -2, false, 'en', 'jacob', 'leah', '↗'],
] as const)('keeps a tilted arrowhead off faint lines, and at 125% and 156% too (%s, step %i, phone %s)', (selected, step, phone, locale, node, peer, arrow) => {
   const view = phoneView(selected, step, 0, phone ? PHONE_BOX : DESKTOP_BOX, locale), drawing = drawMeasured(view, phone);
   const { label } = drawing.stubs.find(s => !s.link && s.node.id === node && s.peer.id === peer)!;
   // An arrow with no clear place stays level; a tilted one ends clear of every line.
   expect(label.name.slice(-1)).toBe(arrow);
   if (!/[←→]/.test(arrow)) expect(linesNear(drawing, headOf(label, drawing.stubFont), view.k, 1.7)).toEqual([]);
});

it.each(['sarah', 'laban'])('does not move a label in larger text onto one more line for its arrow (%s at 125%)', selected => {
   const view = phoneView(selected, -1, 0, DESKTOP_BOX), drawing = drawMeasured(view, false);
   const { label } = drawing.stubs.find(s => !s.link && s.node.id === 'jacob' && s.peer.id === 'bilhah')!;
   // (A label's letters start 3px inside its box.)
   expect(linesNear(drawing, label, view.k, -3)).toHaveLength(1);
});

it('keeps a label that makes room for its arrow inside the box, however the tree is panned', () => {
   for (const [selected, step] of [['sarah', 0], ['reuben', -1]] as const) for (let dy = 100; dy < 260; dy++) {
      const view = phoneView(selected, step, 0, PHONE_BOX, 'en', dy), { top, bottom } = view.viewport;
      expect(drawMeasured(view, true).stubs.filter(s => s.label.top < top || s.label.bottom > bottom).map(s => `${dy} ${s.label.name}`)).toEqual([]);
   }
}, 60_000);

// What each person on a drawing reads as, beside their dot or on a stub of their own (without its arrow).
const readings = ({ labels, stubs }: ReturnType<typeof drawTree>) => [...labels.entries(),
   ...stubs.filter(s => !s.group || s.group.peers.length === 1).map(s => [s.peer.id, s.label] as const)]
   .map(([id, { name, note }]) => ({ id, text: name.replace(/^(= |[←→↑↓↖-↙] )| [←→↑↓↖-↙]$/g, '') + (note ? ' ' + note.name : '') }));
const readingsOf = (drawing: ReturnType<typeof drawTree>, ids: string[]) =>
   Object.fromEntries(readings(drawing).filter(r => ids.includes(r.id)).map(r => [r.id, r.text]));

it.each([
   // Full names that differ, both drawn in the short form.
   ['david', false, 'en', { 'eleazar-son-of-aaron': 'Eleazar', 'eleazar-son-of-mahli': 'Eleazar (who had no sons)' }],
   ['david', false, 'it', { 'eleazar-son-of-aaron': 'Eleazaro', 'eleazar-son-of-mahli': 'Eleazaro (senza figli maschi)' }],
   ['abijah-wife-of-hezron', false, 'en', { 'abijah-wife-of-hezron': 'Abijah', 'abijah-son-of-rehoboam': 'Abijah (king of Judah)' }],
   ['abijah-wife-of-hezron', false, 'it', { 'abijah-wife-of-hezron': 'Abia', 'abijah-son-of-rehoboam': 'Abia (re di Giuda)' }],
   // The same full name in the data.
   ['jehoiachin', true, 'en', { 'zedekiah': 'Zedekiah (son of Josiah)', 'zedekiah-son-of-jeconiah': 'Zedekiah' }],
   ['jehoiachin', true, 'it', { 'zedekiah': 'Sedechia (figlio di Giosia)', 'zedekiah-son-of-jeconiah': 'Sedechia' }],
   ['jehoiachin', false, 'it', { 'zedekiah': 'Sedechia (figlio di Giosia)', 'zedekiah-son-of-jeconiah': 'Sedechia' }],
   ['mahli-son-of-merari', false, 'en', { 'eleazar-son-of-aaron': 'Eleazar (son of Aaron)' }],
   // A relative outside the box, on a stub.
   ['eldaah', false, 'en', { 'ahaziah-king-of-israel': 'Ahaziah', 'ahaziah-king-of-judah': 'Ahaziah (son of Jehoram)' }],
   ['eldaah', false, 'it', { 'ahaziah-king-of-israel': 'Acazia', 'ahaziah-king-of-judah': 'Acazia (figlio di Ieoram)' }],
] as const)('draws two people of one name so that they read differently (%s, phone %s, %s)', (selected, phone, locale, texts) => {
   const view = phoneView(selected, 0, 0, phone ? PHONE_BOX : DESKTOP_BOX, locale), { k, layout, byId } = view, drawing = drawMeasured(view, phone);
   expect(readingsOf(drawing, Object.keys(texts))).toEqual(texts);
   for (const { id, text } of readings(drawing)) expect(nameInTree(layout, byId.get(id)!, locale)).toContain(text);
   // A second line keeps clear of all other text, its own name included, and of the lines (2px in, as names do).
   const boxes = [...drawing.labels.values(), ...drawing.stubs.map(s => s.label)].flatMap(label => label.note ? [label, label.note] : [label]);
   for (const { note } of boxes) if (note) {
      expect(boxes.filter(b => b !== note && b.left < note.right && b.right > note.left && b.top < note.bottom && b.bottom > note.top)).toEqual([]);
      expect(linesNear(drawing, note, k, -2)).toEqual([]);
   }
   // It stands under the middle of its name, nearer its own dot than any other.
   for (const [id, { left, right, note }] of drawing.labels) if (note) {
      const gap = ({ x, y }: TreeNode) => Math.hypot(Math.max(0, note.left - x, x - note.right), Math.max(0, note.top - y, y - note.bottom));
      expect(layout.nodes.filter(n => gap(n) < gap(byId.get(id)!) - 0.01).map(n => n.id), note.name).toEqual([]);
      expect(note.left < (left + right) / 2 && note.right > (left + right) / 2, note.name).toBe(true);
   }
});

it('tells Esau’s two wives called Basemath apart at 64%, where a second line as small as the names still fits', () => {
   const { labels } = drawMeasured(phoneView('esau', 2, 0, DESKTOP_BOX), false);
   expect(['basemath-daughter-of-elon', 'basemath-daughter-of-ishmael'].map(id => labels.get(id)?.note?.name)).toEqual(['(daughter of Elon)', undefined]);
});

// Two invented cousins of one name, side by side: of one only the mother is recorded, and no sex. The other is
// selected. The box is one row high and ends beside them, or has room all round.
function cousins(locale: 'en' | 'it', room: boolean) {
   const base = everyone.get('david')!, links = (ids: string[]) => ids.map(person => ({ ...base.parents[0], person }));
   const family: Record<string, [string, Person['sex'], ...string[]]> = { old: ['Machir', 'male'], mother: ['Hammolecheth', 'female', 'old'], father: ['Zelophehad', 'male', 'old'],
      hers: ['Abijah', null, 'mother'], his: ['Abijah', 'male', 'father'] };
   const people = new Map(Object.entries(family).map(([id, [name, sex, ...parents]]): [string, Person] => [id, { ...base, id, name: { en: name, it: name },
      short: null, sex, importance: 'major', spouses: [], ancestors: [], descendants: [], parents: links(parents),
      children: links(Object.keys(family).filter(child => family[child].includes(id, 2))) }]));
   const layout = treeLayout(people, { selected: 'his', level: 2, highlight: 'anc', line: null, open: new Set(), locale });
   const byId = new Map(layout.nodes.map(n => [n.id, n])), hers = byId.get('hers')!, his = byId.get('his')!;
   expect(hers.y).toBe(his.y);
   const [side, above] = room ? [200, 50] : [60, 14];
   const box = { left: Math.min(hers.x, his.x) - side, right: Math.max(hers.x, his.x) + side, top: his.y - above, bottom: his.y + above };
   return { drawn: readingsOf(drawTree(layout, byId, his, locale, box, box, 1, false), ['hers', 'his']),
      accessible: { hers: nameInTree(layout, hers, locale), his: nameInTree(layout, his, locale) } };
}
const COUSINS = [['en', 'child of Hammolecheth', 'son of Zelophehad'], ['it', 'figlio o figlia di Hammolecheth', 'figlio di Zelophehad']] as const;

it.each(COUSINS)('names the mother where only she is recorded, and leaves the selected namesake alone (%s)', (locale, hers) => {
   expect(cousins(locale, true).drawn).toEqual({ hers: `Abijah (${hers})`, his: 'Abijah' });
});

it.each(COUSINS)('keeps both names where nothing longer fits, and tells them apart in the accessible names (%s)', (locale, hers, his) => {
   expect(cousins(locale, false)).toEqual({ drawn: { hers: 'Abijah', his: 'Abijah' }, accessible: { hers: `Abijah (${hers})`, his: `Abijah (${his})` } });
});
