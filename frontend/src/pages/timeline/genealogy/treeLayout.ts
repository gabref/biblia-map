import { linkVertical } from 'd3-shape';
import { translate, type Locale } from '../../../i18n';
import type { DescentKind, Lineage, Person } from '../../../timeline/contract';

export type Highlight = 'anc' | 'desc' | 'both';
export type Level = 0 | 1 | 2;
export interface TreeNode {
   id: string; person: Person; row: number; lane: number; x: number; y: number; onTimeline: boolean; lit: boolean;
}
export interface TreeLink {
   from: string; to: string; kind: DescentKind; via: 'parent' | 'ancestor'; d: string; dash: string; lit: boolean; hiddenCount: number;
}
export interface TreePill {
   id: string; x: number; y: number; w: number; label: string; kind: 'gap' | 'hidden' | 'close'; run: string[];
   child: string; dash: string;
}
export interface TreeLayout {
   width: number; height: number; rowH: number; colW: number; nodes: TreeNode[]; links: TreeLink[]; pills: TreePill[];
   spouses: Array<{ a: string; b: string; d: string }>;
}
interface Options {
   selected: string; level: Level; highlight: Highlight; line: Lineage | null; open: ReadonlySet<string>; locale?: Locale;
}
type People = ReadonlyMap<string, Person>;
type Edge = Pick<TreeLink, 'from' | 'to' | 'kind' | 'via'> & { run: string[] };
const descentPath = linkVertical();
const rank = { major: 0, normal: 1, minor: 2 };

export function relatives(people: People, selected: string, direction: 'anc' | 'desc'): Set<string> {
   const seen = new Set([selected]);
   const queue = [selected];
   for (let i = 0; i < queue.length; i++) {
      const p = people.get(queue[i]);
      if (!p) continue;
      const kin = direction === 'anc' ? [...p.parents, ...p.ancestors] : [...p.children, ...p.descendants];
      for (const { person } of kin) {
         if (!seen.has(person) && people.has(person)) {
            seen.add(person);
            queue.push(person);
         }
      }
   }
   seen.delete(selected);
   return seen;
}

// Follow each recorded branch to the next visible ancestor. Keep the actual hidden
// people so opening a pill can restore their individual links and generations.
function connections(people: People, visible: (id: string) => boolean): Edge[] {
   const edges: Edge[] = [];
   for (const child of people.values()) {
      if (!visible(child.id)) continue;
      const stack: Edge[] = [];
      function addParents(p: Person, run: string[], previous?: Edge) {
         const kin = [...p.parents, ...p.ancestors];
         for (let i = kin.length - 1; i >= 0; i--) {
            const link = kin[i];
            stack.push({ from: link.person, to: child.id, run,
               kind: previous?.kind === 'legal' ? 'legal' : link.kind,
               via: i >= p.parents.length || previous?.via === 'ancestor' ? 'ancestor' : 'parent' });
         }
      }
      addParents(child, []);
      const visited = new Set<string>();
      while (stack.length) {
         const edge = stack.pop()!;
         const ancestor = people.get(edge.from);
         if (!ancestor || edge.from === child.id) continue;
         if (visible(edge.from)) edges.push(edge);
         else {
            const key = [edge.from, edge.kind, edge.via].join('/');
            if (visited.has(key)) continue;
            visited.add(key);
            addParents(ancestor, [...edge.run, ancestor.id], edge);
         }
      }
   }
   return edges;
}

function byEndpoint(edges: Edge[], end: 'from' | 'to'): Map<string, Edge[]> {
   const index = new Map<string, Edge[]>();
   for (const edge of edges) {
      const list = index.get(edge[end]);
      if (list) list.push(edge);
      else index.set(edge[end], [edge]);
   }
   return index;
}

function generations(nodes: Map<string, TreeNode>, up: Map<string, Edge[]>, down: Map<string, Edge[]>) {
   const remaining = new Map<string, number>();
   const queue: TreeNode[] = [];
   for (const node of nodes.values()) {
      const count = up.get(node.id)?.length ?? 0;
      remaining.set(node.id, count);
      if (!count) queue.push(node);
   }
   for (let i = 0; i < queue.length; i++) {
      const parent = queue[i];
      for (const edge of down.get(parent.id) ?? []) {
         const child = nodes.get(edge.to)!;
         child.row = Math.max(child.row, parent.row + (edge.via === 'ancestor' ? 2 : 1));
         const left = remaining.get(child.id)! - 1;
         remaining.set(child.id, left);
         if (!left) queue.push(child);
      }
   }
   // A parent with no earlier generation of their own can sit beside a co-parent.
   for (let i = queue.length - 1; i >= 0; i--) {
      const node = queue[i];
      const kids = down.get(node.id);
      if (!up.has(node.id) && kids?.length) {
         node.row = Math.min(...kids.map(e => nodes.get(e.to)!.row - (e.via === 'ancestor' ? 2 : 1)));
      }
   }
   for (const node of nodes.values()) {
      if (!up.has(node.id) && !down.has(node.id)) {
         for (const spouse of node.person.spouses) node.row = Math.max(node.row, nodes.get(spouse)?.row ?? 0);
      }
   }
}

function assignLanes(nodes: Map<string, TreeNode>, selected: string, up: Map<string, Edge[]>, down: Map<string, Edge[]>) {
   const occupied = new Map<number, Set<number>>();
   const placed = new Set<string>();
   function place(id: string, preferred: number): TreeNode | undefined {
      const node = nodes.get(id);
      if (!node || placed.has(id)) return;
      const row = occupied.get(node.row) ?? new Set<number>();
      let lane = preferred;
      while (row.has(lane)) lane++;
      occupied.set(node.row, row.add(lane));
      placed.add(id);
      node.lane = lane;
      return node;
   }
   function walk(start: string) {
      const first = place(start, 0);
      if (!first) return;
      const stack = [first];
      while (stack.length) {
         const node = stack.pop()!;
         const relatives: TreeNode[] = [];
         function reserve(id: string, lane: number) {
            const next = place(id, lane);
            if (next) relatives.push(next);
         }
         // Reserve siblings and co-parents together before exploring another branch.
         const parents = up.get(node.id) ?? [];
         parents.forEach((e, i) => reserve(e.from,
            parents.length === 1 && node.id !== selected ? node.lane : node.lane - parents.length + i));
         (down.get(node.id) ?? []).forEach((e, i) => reserve(e.to, node.lane + i));
         node.person.spouses.forEach(id => reserve(id, node.lane + 1));
         stack.push(...relatives.reverse());
      }
   }
   walk(selected);
   for (const node of nodes.values()) walk(node.id);
   return occupied;
}

export function treeLayout(people: People, options: Options): TreeLayout {
   const { selected, level, line, highlight, open, locale = 'en' } = options;
   const path = new Set(line?.path);
   const basic = (id: string) => id === selected || id === line?.from || id === line?.to || rank[people.get(id)!.importance] <= level;
   const visible = (id: string) => basic(id) || open.has(id);
   const edges = connections(people, visible);
   const up = byEndpoint(edges, 'to'), down = byEndpoint(edges, 'from');
   const ancestors = relatives(people, selected, 'anc'), descendants = relatives(people, selected, 'desc');
   const nodes = new Map<string, TreeNode>();
   for (const person of people.values()) {
      const id = person.id;
      if (!visible(id) || (id !== selected && !path.has(id) && !up.has(id) && !down.has(id) &&
         !person.spouses.some(s => people.has(s) && visible(s)))) continue;
      nodes.set(id, { id, person, x: 0, y: 0, row: 0, lane: 0,
         onTimeline: !!(person.born || person.died || person.periods.length),
         lit: line ? path.has(id) : id === selected || (highlight !== 'desc' && ancestors.has(id)) ||
            (highlight !== 'anc' && descendants.has(id)) });
   }
   generations(nodes, up, down);
   const occupied = assignLanes(nodes, selected, up, down);
   const list = [...nodes.values()];
   const minLane = Math.min(0, ...list.map(n => n.lane));
   const lanes = Math.max(0, ...list.map(n => n.lane)) - minLane + 1;
   const maxRow = Math.max(0, ...list.map(n => n.row));
   const width = Math.max(800, 30 + lanes * 104);
   const colW = Math.max(84, Math.min(150, (width - 30) / lanes));
   const rowH = maxRow > 44 ? 24 : maxRow > 34 ? 27 : 30;
   for (const n of list) {
      n.x = 16 + (n.lane - minLane) * colW;
      n.y = 26 + n.row * rowH;
   }

   const links: TreeLink[] = [], pills: TreePill[] = [];
   function pill(edge: Edge, kind: TreePill['kind'], x: number, y: number) {
      const count = edge.run.length;
      const label = kind === 'gap' ? '⋯' : translate(locale, kind === 'hidden' ? 'timeline.genealogy.hidden' : 'timeline.genealogy.closeRun', { count });
      const w = kind === 'hidden' ? 32 : 24;
      pills.push({ kind, run: edge.run, child: edge.to, label, w, x, y,
         id: [kind, edge.from, edge.to, pills.length].join('/'), dash: edge.kind === 'legal' ? '3 2' : 'none' });
   }
   const linePosition = new Map(line?.path.map((id, i) => [id, i]));
   for (const edge of edges) {
      const a = nodes.get(edge.from)!, b = nodes.get(edge.to)!;
      const y = (a.y + b.y) / 2, x = (a.x + b.x) / 2;
      const position = linePosition.get(a.id);
      const onLine = position !== undefined && [...edge.run].reverse().concat(b.id)
         .every((id, i) => line!.path[position + i + 1] === id);
      links.push({ from: a.id, to: b.id, via: edge.via, kind: edge.kind, hiddenCount: edge.run.length,
         d: descentPath({ source: [a.x, a.y], target: [b.x, b.y] })!,
         dash: edge.kind === 'legal' ? '3 2' : 'none', lit: line ? onLine : a.lit && b.lit });
      if (edge.via === 'ancestor') pill(edge, 'gap', x + (edge.run.length ? 32 : 0), y);
      if (edge.run.length) pill(edge, 'hidden', x, y);
   }
   if (open.size) {
      for (const edge of connections(people, basic)) {
         if (!edge.run.length || !edge.run.every(id => open.has(id))) continue;
         const last = nodes.get(edge.run[0])!, child = nodes.get(edge.to)!;
         pill(edge, 'close', (last.x + child.x) / 2, (last.y + child.y) / 2);
      }
   }
   const spouses: TreeLayout['spouses'] = [];
   for (const a of list) {
      for (const id of a.person.spouses) {
         const b = nodes.get(id);
         if (!b || b.lane <= a.lane || b.row !== a.row || b.lane - a.lane > 2) continue;
         const between = b.lane - a.lane === 2 && occupied.get(a.row)?.has(a.lane + 1);
         const d = [-2, 2].map(off => {
            const y = a.y + off;
            const end = between ? `Q${(a.x + b.x) / 2} ${y - rowH} ${b.x} ${y}` : `H${b.x}`;
            return `M${a.x} ${y} ${end}`;
         }).join(' ');
         spouses.push({ a: a.id, b: b.id, d });
      }
   }
   return { width, height: 26 + maxRow * rowH + 30, rowH, colW, nodes: list, links, pills, spouses };
}

export function fitZoom(layout: TreeLayout, viewport: { w: number; h: number }): { fit: number; min: number; max: number } {
   const fit = Math.min(1, viewport.w / layout.width, viewport.h / layout.height);
   return { fit, min: Math.max(0.08, fit * 0.35), max: 3 };
}
