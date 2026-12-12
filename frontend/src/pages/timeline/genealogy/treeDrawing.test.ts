// @vitest-environment node
import { expect, it } from 'vitest';
import mainPeople from '../../../../public/generated/timeline/all/people.json';
import minorPeople from '../../../../public/generated/timeline/all/people-minor.json';
import type { Person } from '../../../timeline/contract';
import type { Box } from './treeTracks';
import { descendsFrom, drawTree } from './treeDrawing';
import { fitZoom, limitOffset, OPEN_REACH, treeLayout, type TreeNode } from './treeLayout';

type CpuTime = { user: number; system: number };
const { process: runtime } = globalThis as unknown as {
   process: { env: { CI?: string }; threadCpuUsage(previous?: CpuTime): CpuTime };
};

it('draws Adam’s whole tree with all descendants within the overview budget', () => {
   const roster = [...mainPeople.people, ...minorPeople.people] as Person[];
   const people = new Map(roster.map(person => [person.id, person]));
   const layout = treeLayout(people, { selected: 'adam', level: 2, highlight: 'desc', line: null, open: new Set() });
   const byId = new Map(layout.nodes.map(n => [n.id, n])), target = byId.get('adam')!;
   expect(layout.nodes.length).toBeGreaterThan(1500);
   const { w, h } = { w: 390, h: 600 };
   const { fit } = fitZoom(layout, { w, h });
   const k = Math.min(fit, (w - Math.min(144, w * 0.37)) / layout.width);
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
   expect(elapsed, `Adam / All / Descendants: ${elapsed.toFixed(1)} ms CPU`).toBeLessThan(runtime.env.CI ? 450 : 150);
   expect(result.labels.has(target.id)).toBe(true);
   expect(result.labels.has('jesus')).toBe(true); // The far end of this highlighted tree.
});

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
// The stubs that name someone, from either end.
const naming = (stubs: ReturnType<typeof drawTree>['stubs'], id: string) =>
   stubs.filter(s => [s.node.id, s.peer.id, ...s.group?.peers.map(p => p.id) ?? []].includes(id));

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

it('drops a remote ancestor’s link that a nearer parent descending from him shows (Terah → Jacob’s sons)', () => {
   expect(descendsFrom(everyone, 'jacob', 'terah')).toBe(true);
   // Terah's and Jacob's rows in the box, Jacob's sons just below it.
   const result = drawAround('david', 1, byId => {
      const terah = byId.get('terah')!, jacob = byId.get('jacob')!, issachar = byId.get('issachar')!;
      expect(issachar.y).toBeGreaterThan(jacob.y + 20);
      return { left: terah.x - 240, right: terah.x + 240, top: terah.y - 20, bottom: jacob.y + 20 };
   });
   expect(naming(result.stubs, 'issachar').length).toBeGreaterThan(0);
   expect(naming(result.stubs, 'issachar').filter(s => s.node.id === 'terah' || s.peer.id === 'terah')).toEqual([]);
});
