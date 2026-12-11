// @vitest-environment node
import { expect, it } from 'vitest';
import mainPeople from '../../../../public/generated/timeline/all/people.json';
import minorPeople from '../../../../public/generated/timeline/all/people-minor.json';
import type { Person } from '../../../timeline/contract';
import { drawTree } from './treeDrawing';
import { fitZoom, limitOffset, OPEN_REACH, treeLayout } from './treeLayout';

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
