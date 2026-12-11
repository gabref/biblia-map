import { translate, type Locale } from '../../../i18n';
import { txt } from '../../../timeline/format/text';
import type { DescentKind, Lineage, Person } from '../../../timeline/contract';

export type Highlight = 'anc' | 'desc' | 'both';
export type Level = 0 | 1 | 2;
export interface TreeNode {
   id: string; person: Person; row: number; lane: number; x: number; y: number; onTimeline: boolean; lit: boolean;
}
export interface TreeLink {
   from: string; to: string; kind: DescentKind; via: 'parent' | 'ancestor'; d: string; dash: string; lit: boolean; hiddenCount: number; detour?: boolean;
}
export interface TreePill {
   id: string; x: number; y: number; w: number; label: string; kind: 'gap' | 'hidden' | 'close'; run: string[];
   /** Full tooltip text. A merged canvas pill keeps the description of each run. */
   title: string; listText?: string;
   /** The people the run lies between: `parent` above it, `child` below. */
   child: string; parent: string; dash: string; side?: boolean; after?: TreePill;
}
export interface TreeLayout {
   width: number; height: number; rowH: number; colW: number; nodes: TreeNode[]; links: TreeLink[]; pills: TreePill[];
   /** Individual list entries, before grouping the canvas controls by child. */
   runs: TreePill[];
   spouses: Array<{ a: string; b: string; d: string }>;
}
interface Options {
   selected: string; level: Level; highlight: Highlight; line: Lineage | null; open: ReadonlySet<string>; locale?: Locale;
}
type People = ReadonlyMap<string, Person>;
type Edge = Pick<TreeLink, 'from' | 'to' | 'kind' | 'via'> & { run: string[] };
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

function parentEdges(p: Person, child: string, previous?: Edge): Edge[] {
   const run = previous ? [...previous.run, p.id] : [];
   return [...p.parents, ...p.ancestors].map((link, i) => ({
      from: link.person, to: child, run,
      kind: previous?.kind === 'legal' ? 'legal' : link.kind,
      via: i >= p.parents.length || previous?.via === 'ancestor' ? 'ancestor' : 'parent',
   }));
}

function branchKey(edge: Edge) { return [edge.from, edge.kind, edge.via].join('/'); }

function connections(people: People, visible: (id: string) => boolean, line: Lineage | null): Edge[] {
   const edges: Edge[] = [];
   const lineParent = new Map(line?.path.slice(1).map((id, i) => [id, line.path[i]]));
   for (const child of people.values()) {
      if (!visible(child.id)) continue;
      const parents = parentEdges(child, child.id);
      // Remember the compiled run to each hidden ancestor. If another branch meets it,
      // keep that run without changing the order of the child's distinct parent branches.
      const compiled = new Map<string, Edge>();
      let candidates = parents, next = lineParent.get(child.id);
      while (next !== undefined) {
         const edge = candidates.find(e => e.from === next);
         const ancestor = people.get(next);
         if (!edge || !ancestor || visible(next)) break;
         compiled.set(branchKey(edge), edge);
         candidates = parentEdges(ancestor, child.id, edge);
         next = lineParent.get(next);
      }
      const stack = parents.reverse();
      const visited = new Set<string>();
      while (stack.length) {
         const edge = stack.pop()!;
         const ancestor = people.get(edge.from);
         if (!ancestor || edge.from === child.id) continue;
         if (visible(edge.from)) edges.push(edge);
         else {
            const key = branchKey(edge);
            if (visited.has(key)) continue;
            visited.add(key);
            stack.push(...parentEdges(ancestor, child.id, compiled.get(key) ?? edge).reverse());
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
         // A visible link advances one generation row. Both known and unknown gaps have
         // a marker in that step, not extra rows for the people the link skips.
         child.row = Math.max(child.row, parent.row + 1);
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
         node.row = Math.min(...kids.map(e => nodes.get(e.to)!.row - 1));
      }
   }
   for (const node of nodes.values()) {
      if (!up.has(node.id) && !down.has(node.id)) {
         for (const spouse of node.person.spouses) node.row = Math.max(node.row, nodes.get(spouse)?.row ?? 0);
      }
   }
}

function assignLanes(people: People, nodes: Map<string, TreeNode>, { selected, line, highlight }: Options,
   up: Map<string, Edge[]>, down: Map<string, Edge[]>, onLine: (edge: Edge) => boolean) {
   // One parent owns the continuation at a junction. The compiled line wins even when it follows the second
   // recorded parent. The other parents keep their links, but cannot pull the same child into a second lane.
   const primary = new Map<string, Edge>();
   for (const [id, edges] of up) primary.set(id, edges.find(onLine) ?? edges[0]);
   const selectedLine = new Set<Edge>();
   let root = nodes.get(line?.from ?? selected)?.id;
   while (root !== undefined) {
      const edge = primary.get(root);
      if (!edge || nodes.get(edge.from)!.row >= nodes.get(root)!.row) break;
      if (line || highlight !== 'desc') selectedLine.add(edge);
      root = edge.from;
   }
   // Count distinct descendants in the pedigree, including those hidden by the current level.
   const allChildren = new Map<string, string[]>();
   for (const p of people.values()) for (const { person } of [...p.parents, ...p.ancestors]) {
      const kids = allChildren.get(person);
      if (kids) kids.push(p.id);
      else allChildren.set(person, [p.id]);
   }
   const totals = new Map<string, number>();
   function descendants(id: string) {
      const cached = totals.get(id);
      if (cached !== undefined) return cached;
      const seen = new Set([id]), pending = [id];
      for (let i = 0; i < pending.length; i++) {
         for (const to of allChildren.get(pending[i]) ?? []) {
            if (!seen.has(to)) { seen.add(to); pending.push(to); }
         }
      }
      totals.set(id, seen.size - 1);
      return seen.size - 1;
   }
   const children = new Map<string, Edge[]>();
   for (const [id, edges] of down) {
      const own = edges.filter(e => primary.get(e.to) === e && nodes.get(id)!.row < nodes.get(e.to)!.row);
      const priority = (e: Edge) => onLine(e) || selectedLine.has(e) ? 2 :
         !line && nodes.get(e.from)!.lit && nodes.get(e.to)!.lit ? 1 : 0;
      own.sort((a, b) => priority(b) - priority(a) || descendants(b.to) - descendants(a.to));
      children.set(id, own);
   }
   const reserved = new Map<number, Set<number>>();
   const occupied = new Map<number, Set<number>>();
   const placed = new Set<string>();
   function place(start: string, preferred: number) {
      const pending = [{ id: start, preferred }];
      while (pending.length) {
         const { id, preferred } = pending.pop()!;
         if (placed.has(id)) continue;
         const chain: TreeNode[] = [];
         for (let next: string | undefined = id; next !== undefined && !placed.has(next); next = children.get(next)?.[0]?.to) {
            chain.push(nodes.get(next)!);
         }
         const first = chain[0].row, last = chain.at(-1)!.row;
         let lane = preferred;
         // Reserve the entire trunk, including skipped rows, so a branch never breaks its vertical link.
         const rows = Array.from({ length: last - first + 1 }, (_, i) => first + i);
         while (rows.some(row => reserved.get(row)?.has(lane))) lane++;
         for (const row of rows) {
            const lanes = reserved.get(row) ?? new Set<number>();
            reserved.set(row, lanes.add(lane));
         }
         const branches: typeof pending = [];
         for (const node of chain) {
            placed.add(node.id);
            node.lane = lane;
            const lanes = occupied.get(node.row) ?? new Set<number>();
            occupied.set(node.row, lanes.add(lane));
            (children.get(node.id) ?? []).slice(1).forEach(({ to }, i) => branches.push({ id: to, preferred: lane + i + 1 }));
         }
         pending.push(...branches.reverse());
      }
   }
   if (root !== undefined) place(root, 0);
   // Put co-parents and their ancestors beside the trunks they connect to before unrelated families use those lanes.
   for (const node of nodes.values()) {
      if (!placed.has(node.id)) continue;
      for (const { from } of up.get(node.id) ?? []) {
         let ancestor = nodes.get(from)!;
         while (!placed.has(ancestor.id)) {
            const parent = primary.get(ancestor.id);
            if (!parent || nodes.get(parent.from)!.row >= ancestor.row) break;
            ancestor = nodes.get(parent.from)!;
         }
         place(ancestor.id, node.lane + 1);
      }
   }
   for (const node of nodes.values()) if (!primary.has(node.id)) {
      const spouse = node.person.spouses.find(id => placed.has(id));
      place(node.id, spouse === undefined ? 0 : nodes.get(spouse)!.lane + 1);
   }
   // A cycle or incomplete component still gets individually selectable dots.
   for (const node of nodes.values()) place(node.id, 0);
   const lanes = [...new Set([...nodes.values()].map(n => n.lane))].sort((a, b) => a - b);
   const compact = new Map(lanes.map((lane, i) => [lane, i]));
   for (const n of nodes.values()) n.lane = compact.get(n.lane)!;
   for (const [row, cells] of occupied) occupied.set(row, new Set([...cells].map(lane => compact.get(lane)!)));
   return occupied;
}

// Descent curves use a vertical tangent at both ends. Test their x range through
// each occupied row's dot/ring band, including the rows at the ends of the link.
const clearance = 11;
function descent(a: TreeNode, b: TreeNode, occupied: Map<number, Set<number>>, inset: number, colW: number, rowH: number) {
   const top = a.y <= b.y ? a : b, bottom = top === a ? b : a;
   const mid = (a.y + b.y) / 2;
   function xAt(y: number) {
      if (y <= top.y) return top.x;
      if (y >= bottom.y) return bottom.x;
      const v = (y - top.y) / (bottom.y - top.y);
      if (a.x === b.x) return a.x;
      let lo = 0, hi = 1;
      for (let i = 0; i < 16; i++) {
         const t = (lo + hi) / 2;
         if (t * (1.5 + t * (t - 1.5)) < v) lo = t;
         else hi = t;
      }
      const t = (lo + hi) / 2;
      return top.x + (bottom.x - top.x) * t * t * (3 - 2 * t);
   }
   for (let row = top.row; row <= bottom.row; row++) {
      const lanes = occupied.get(row);
      if (!lanes) continue;
      const y = top.y + (row - top.row) * rowH;
      const x1 = xAt(y - clearance), x2 = xAt(y + clearance);
      const first = Math.ceil((Math.min(x1, x2) - inset - clearance) / colW);
      const last = Math.floor((Math.max(x1, x2) - inset + clearance) / colW);
      for (let lane = first; lane <= last; lane++) {
         if (!lanes.has(lane) || (row === a.row && lane === a.lane) || (row === b.row && lane === b.lane)) continue;
         // Use the space between dots and rows. Keep the route just beside a
         // same-lane segment so the trunk still reads as a single vertical line.
         const step = (Math.sign(b.y - a.y) || -1) * rowH / 2;
         const gutter = a.x + (b.x < a.x ? -18 : 18);
         const departure = a.y + step, arrival = a.y === b.y ? departure : b.y - step;
         return { detour: true, d: `M${a.x},${a.y}V${departure}H${gutter}V${arrival}H${b.x}V${b.y}` };
      }
   }
   return { d: `M${a.x},${a.y}C${a.x},${mid},${b.x},${mid},${b.x},${b.y}` };
}

export function treeLayout(people: People, options: Options): TreeLayout {
   const { selected, level, line, highlight, open, locale = 'en' } = options;
   const path = new Set(line?.path);
   const basic = (id: string) => id === selected || id === line?.from || id === line?.to || rank[people.get(id)!.importance] <= level;
   const visible = (id: string) => basic(id) || open.has(id);
   const edges = connections(people, visible, line);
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
   const linePosition = new Map(line?.path.map((id, i) => [id, i]));
   function onLine(edge: Edge) {
      const position = linePosition.get(edge.from);
      return position !== undefined && [...edge.run].reverse().concat(edge.to)
         .every((id, i) => line!.path[position + i + 1] === id);
   }
   generations(nodes, up, down);
   const occupied = assignLanes(people, nodes, options, up, down, onLine);
   const list = [...nodes.values()];
   const lanes = Math.max(0, ...list.map(n => n.lane)) + 1;
   const maxRow = Math.max(0, ...list.map(n => n.row));
   const rowH = 28;
   const runs: TreePill[] = [];
   const yOffset = 14;
   function marker(edge: Edge, kind: TreePill['kind']): TreePill {
      const count = edge.run.length, child = nodes.get(edge.to)!;
      const label = kind === 'gap' ? '⋯' : translate(locale, kind === 'hidden' ? 'timeline.genealogy.hiddenShort' : 'timeline.genealogy.closeRun', { count });
      const title = kind === 'hidden' ? translate(locale, 'timeline.genealogy.hidden', { count }) : label;
      return { kind, run: edge.run, child: edge.to, parent: edge.from, label, title, w: kind === 'hidden' ? 32 : 24,
         x: 0, y: 26 + child.row * rowH - yOffset, id: [kind, edge.from, edge.to, runs.length].join('/'),
         dash: edge.kind === 'legal' ? '3 2' : 'none' };
   }
   const gaps = new Map<string, TreePill>();
   for (const edge of edges) {
      if (edge.run.length) runs.push(marker(edge, 'hidden'));
      if (edge.via === 'ancestor') {
         const previous = gaps.get(edge.to);
         if (!previous || previous.dash !== 'none') gaps.set(edge.to, marker(edge, 'gap'));
      }
   }
   if (open.size) {
      for (const edge of connections(people, basic, line)) {
         if (edge.run.length && edge.run.every(id => open.has(id))) runs.push(marker(edge, 'close'));
      }
   }
   const twins = twinRuns(runs);
   for (const p of runs) {
      const twin = twins.get(p.id);
      const via = twin && 'via' in twin ? people.get(twin.via) : undefined;
      const which = !twin ? '' : 'kind' in twin ? ' · ' + translate(locale, `timeline.genealogy.kind.${twin.kind}`)
         : via ? ' · ' + translate(locale, 'timeline.genealogy.via', { name: txt(via.name, locale) }) : '';
      const between = `${txt(people.get(p.parent)!.name, locale)} → ${txt(people.get(p.child)!.name, locale)}`;
      p.listText = `${between} · ${p.kind === 'hidden' ? p.run.length : p.label}${which}`;
      p.title = `${between} · ${p.title}${which}`;
   }
   function onLane(p: TreePill) {
      const a = nodes.get(p.parent)!, b = nodes.get(p.child)!;
      return a.lane === b.lane && a.row === b.row - 1;
   }
   function merge(group: TreePill[]): TreePill {
      const first = group[0];
      if (group.length === 1) return first;
      const unique = new Map(group.map(p => [JSON.stringify([...new Set(p.run)].sort()), p]));
      const run = [...new Set(group.flatMap(p => p.run))];
      const counts = [...unique.values()].map(p => p.label).join(' / ');
      const label = counts.length <= 9 ? counts : `${first.kind === 'close' ? '−' : '+'}${run.length}…`;
      return { ...first, label, title: group.map(p => p.title).join(' / '),
         w: Math.max(first.w, label.length * 6 + 8), run,
         dash: group.every(p => p.dash !== 'none') ? first.dash : 'none' };
   }
   const byChild = new Map<string, TreePill[]>();
   for (const run of [...runs, ...gaps.values()]) {
      const group = byChild.get(run.child) ?? [];
      if (!byChild.has(run.child)) byChild.set(run.child, group);
      group.push(run);
   }
   const pills: TreePill[] = [];
   for (const group of byChild.values()) {
      // Only a run from the dot immediately above the child can cover its lane.
      // Equivalent runs (e.g. both parents of Obed) need only one control.
      const inline = group.filter(onLane);
      const inlineKind = inline[0]?.kind;
      const inlineRuns = inline.filter(p => p.kind === inlineKind);
      const side = group.filter(p => !inlineRuns.includes(p));
      const key = (p: TreePill) => JSON.stringify([...new Set(p.run)].sort());
      const sameRun = side.filter(p => inlineRuns.some(q => q.kind === p.kind && key(q) === key(p)));
      let previous: TreePill | undefined;
      if (inlineRuns.length) {
         previous = merge([...inlineRuns, ...sameRun]);
         pills.push(previous);
      }
      for (const kind of ['hidden', 'close', 'gap'] as const) {
         const group = side.filter(p => p.kind === kind && !sameRun.includes(p));
         if (!group.length) continue;
         const pill = merge(group);
         const right = previous ? previous.x - previous.w / 2 - 4 : -10;
         previous = { ...pill, x: right - pill.w / 2, side: true, after: previous };
         pills.push(previous);
      }
   }
   const half = Math.max(0, ...pills.map(p => p.w / 2 - p.x));
   const right = Math.max(0, ...pills.map(p => p.x + p.w / 2));
   const inset = Math.max(16, half + 4);
   const colW = Math.max(104, Math.min(150, (800 - 30) / lanes), half + right + 4);
   const width = Math.max(800, 30 + lanes * colW, inset + (lanes - 1) * colW + right + 4);
   for (const n of list) {
      n.x = inset + n.lane * colW;
      n.y = 26 + n.row * rowH;
   }
   for (const p of pills) p.x += nodes.get(p.child)!.x;
   for (const p of runs) p.x = nodes.get(p.child)!.x;
   const links: TreeLink[] = [];
   for (const edge of edges) {
      const a = nodes.get(edge.from)!, b = nodes.get(edge.to)!;
      links.push({ from: a.id, to: b.id, via: edge.via, kind: edge.kind, hiddenCount: edge.run.length,
         ...descent(a, b, occupied, inset, colW, rowH),
         dash: edge.kind === 'legal' ? '3 2' : 'none', lit: line ? onLine(edge) : a.lit && b.lit });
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
   return { width, height: 26 + maxRow * rowH + 30, rowH, colW, nodes: list, links, pills, runs, spouses };
}

export function fitZoom(layout: TreeLayout, viewport: { w: number; h: number }): { fit: number; min: number; max: number } {
   const fit = Math.min(1, viewport.w / layout.width, viewport.h / layout.height);
   return { fit, min: Math.max(0.08, fit * 0.35), max: 3 };
}

/** Room above the topmost person when the tree opens: a pill or a gap marker can sit above a name. */
export const OPEN_TOP = 48;
/** Screen width of a name beside its dot, for `openView`'s band. */
const OPEN_LABEL = 140;
/**
 * The view the tree opens on. With other people highlighted (design review I-9) it frames as many of them as the box
 * holds, keeping the person in the middle third when possible. Each highlighted person is tried at each edge, and the
 * view holding the most wins; on a tie the one nearest to the person at 65% across when the highlighted people lie to
 * their left (35% to the right) and 60% down for ancestors (30% for descendants, then pulled into the middle third).
 * Nothing else highlighted: the person centred, and when the people in that vertical band would then start lower
 * than `OPEN_TOP` (a short family in a tall box leaves the top half empty), the view moves up until they start there;
 * the person stays in view because they are part of the band.
 */
export function openView(nodes: readonly Pick<TreeNode, 'x' | 'y'>[], target: Pick<TreeNode, 'x' | 'y'>, size: { w: number; h: number },
   k: number, highlight: Highlight = 'anc'): { x: number; y: number; k: number } {
   const lit = nodes.filter(node => (node as Partial<TreeNode>).lit);
   if (lit.length > 1) {
      const margin = 16, right = size.w - OPEN_LABEL, bottom = size.h - OPEN_TOP;
      const meanX = lit.reduce((sum, node) => sum + node.x, 0) / lit.length;
      const ax = (meanX < target.x ? 0.65 : 0.35) * size.w, ay = (highlight === 'desc' ? 0.3 : highlight === 'anc' ? 0.6 : 0.5) * size.h;
      // Try offsets that put a highlighted person on an edge, subject to the selected person's range.
      const fit = (v: number, length: number, end = length * 2 / 3) => Math.min(end, Math.max(length / 3, v));
      const trunk = lit.filter(n => n.x === target.x);
      const above = Math.max(0, ...trunk.map(n => (target.y - n.y) * k));
      const below = Math.max(0, ...nodes.filter(n => Math.abs(n.x - target.x) * k <= size.w / 2)
         .map(n => (n.y - target.y) * k));
      // When the selection ends a long vertical trunk, showing it lower can fill the box
      // with more of its ancestors instead of leaving unused space below it.
      const endY = above > size.h / 2 && below < OPEN_TOP ? Math.max(size.h * 2 / 3, bottom - below) : size.h * 2 / 3;
      const xs = [ ...new Set([ ax, ...lit.flatMap(n => [ margin, right ].map(edge => edge + (target.x - n.x) * k)) ].map(v => fit(v, size.w))) ];
      const ys = [ ...new Set([ ay, ...lit.flatMap(n => [ OPEN_TOP, bottom ].map(edge => edge + (target.y - n.y) * k)) ].map(v => fit(v, size.h, endY))) ];
      const inside = (set: readonly Pick<TreeNode, 'x' | 'y'>[], x: number, y: number) => {
         let count = 0;
         for (const n of set) {
            const px = n.x * k + x, py = n.y * k + y;
            if (px >= margin - 0.5 && px <= right + 0.5 && py >= OPEN_TOP - 0.5 && py <= bottom + 0.5) count++;
         }
         return count;
      };
      // Most highlighted people; then most people of any kind (the box is not left empty); then nearest the anchor.
      let best = { count: -1, all: -1, miss: Infinity, x: 0, y: 0 };
      for (const sx of xs) for (const sy of ys) {
         const x = sx - target.x * k, y = sy - target.y * k, count = inside(lit, x, y);
         if (count < best.count) continue;
         const all = inside(nodes, x, y), miss = Math.abs(sx - ax) + Math.abs(sy - ay);
         if (count > best.count || all > best.all || (all === best.all && miss < best.miss)) best = { count, all, miss, x, y };
      }
      return { x: best.x, y: best.y, k };
   }
   const x = size.w / 2 - target.x * k;
   // A name is drawn to the right of its dot: a person just off the left edge still shows theirs.
   const band = nodes.filter(node => node.x * k + x >= -OPEN_LABEL && node.x * k + x <= size.w);
   const top = Math.min(target.y, ...band.map(node => node.y));
   const y = Math.min(size.h / 2 - target.y * k, OPEN_TOP - top * k);
   return { x, y, k };
}

/**
 * Offset of the tree on one axis. A tree smaller than the viewport is centred. A larger one may
 * move until its edge reaches the middle of the viewport, so a person at the edge of the tree can
 * still be centred (design §5.11). `reach` lets its far edge come closer than the middle: the tree's
 * last generation can rise to the top of a tall box when the generations above it lie off to the side.
 */
export function limitOffset(value: number, available: number, scaled: number, reach = available / 2): number {
   const extra = available - scaled;
   return extra >= 0 ? extra / 2 : Math.max(Math.min(reach, available / 2) - scaled, Math.min(available / 2, value));
}
/** Vertical `reach` of `limitOffset`: the last generation may rise to this far from the top of the box. */
export const OPEN_REACH = 2 * OPEN_TOP;
/** The tree's box never shorter than this when it shrinks to a short tree (design review I-9, prototype `hv`). */
export const MIN_BOX = 420;
/** The tallest the box gets (the CSS clamp's top): the opening view is worked out for it before the box shrinks. */
export const MAX_BOX = 872;
/**
 * How tall the box needs to be for the view the tree opens on (design review I-9): the people across the box's width
 * at that view, top to bottom, with `OPEN_TOP` above and below; never under `MIN_BOX` nor over `MAX_BOX`. A line that
 * runs across rather than down then fills a short box instead of leaving most of a tall one empty.
 */
export function openHeight(nodes: readonly Pick<TreeNode, 'x' | 'y'>[], target: Pick<TreeNode, 'x' | 'y'>, width: number,
   highlight: Highlight = 'anc'): number {
   const view = openView(nodes, target, { w: width, h: MAX_BOX }, 1, highlight);
   const band = nodes.filter(node => (node as Partial<TreeNode>).lit !== false && node.x + view.x >= -OPEN_LABEL && node.x + view.x <= width).map(node => node.y);
   const extent = Math.max(...band, target.y) - Math.min(...band, target.y);
   return Math.max(MIN_BOX, Math.min(MAX_BOX, Math.ceil(extent + 3 * OPEN_TOP)));
}

/**
 * What tells apart runs between the same two people in the Hidden generations list (design re-review m-8): the kind
 * of descent when theirs differ, else the first person each one hides (the one under the upper person).
 */
export function twinRuns(pills: readonly Pick<TreePill, 'id' | 'parent' | 'child' | 'dash' | 'run'>[]):
   Map<string, { kind: 'blood' | 'legal' } | { via: string }> {
   const groups = new Map<string, typeof pills[number][]>();
   for (const p of pills) groups.set(p.parent + '>' + p.child, [ ...groups.get(p.parent + '>' + p.child) ?? [], p ]);
   const out = new Map<string, { kind: 'blood' | 'legal' } | { via: string }>();
   for (const group of groups.values()) {
      if (group.length < 2) continue;
      const kinds = new Set(group.map(p => p.dash));
      for (const p of group) {
         if (kinds.size > 1) out.set(p.id, { kind: p.dash === 'none' ? 'blood' : 'legal' });
         else if (p.run.length) out.set(p.id, { via: p.run.at(-1)! });
      }
   }
   return out;
}

interface PillBox { left: number; w: number; y: number; fixed?: boolean }
/**
 * Place fixed child anchors first. Auxiliary markers may move right to make room.
 * When a marker cannot fit close to its link at this zoom, the list still exposes the run.
 */
export function packPills(pills: readonly PillBox[], names: ReadonlyArray<{ left: number; right: number; top: number; bottom: number }>,
   height: number, gap = 4, maxShift = Infinity): Array<number | null> {
   const order = pills.map((_, i) => i).sort((a, b) => Number(!!pills[b].fixed) - Number(!!pills[a].fixed) || pills[a].left - pills[b].left);
   const placed: Array<{ left: number; right: number; top: number; bottom: number }> = [];
   const lefts: Array<number | null> = pills.map(p => p.left);
   for (const i of order) {
      const { w, y } = pills[i], top = y - height / 2, bottom = y + height / 2;
      const obstacles = [ ...placed.map(box => ({ ...box, pad: gap })),
         ...names.map(box => ({ ...box, pad: pills[i].fixed ? 0 : gap })) ].filter(box => box.bottom > top && box.top < bottom);
      let left = pills[i].left;
      for (let moved = true, guard = 0; moved && guard < 50; guard++) {
         moved = false;
         for (const box of obstacles) if (box.right + box.pad > left && box.left - box.pad < left + w) {
            left = box.right + box.pad;
            moved = true;
         }
      }
      if (left - pills[i].left > (pills[i].fixed ? 0 : maxShift)) { lefts[i] = null; continue; }
      lefts[i] = left;
      placed.push({ left, right: left + w, top, bottom });
   }
   return lefts;
}

/**
 * Filters that differ from the view's defaults (design §4.1.1): Show ≠ "Main and secondary",
 * Light up ≠ "Ancestors", any opened hidden generations (1), and the "Verified only" set (1).
 */
export function filterCount({ level, highlight, open, checked }: {
   level: Level; highlight: Highlight; open: ReadonlySet<string>; checked: boolean;
}): number {
   return Number(level !== 1) + Number(highlight !== 'anc') + Number(open.size > 0) + Number(checked);
}
