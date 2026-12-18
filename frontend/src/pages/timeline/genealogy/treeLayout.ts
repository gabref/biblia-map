import { translate, type Locale } from '../../../i18n';
import { txt } from '../../../timeline/format/text';
import type { DescentKind, Lineage, Person } from '../../../timeline/contract';

export type Highlight = 'anc' | 'desc' | 'both';
export type Level = 0 | 1 | 2;
export interface TreeNode {
   id: string; person: Person; row: number; lane: number; x: number; y: number; onTimeline: boolean; lit: boolean;
}
export interface TreeLink {
   from: string; to: string; kind: DescentKind; via: 'parent' | 'ancestor'; dash: string; lit: boolean; hiddenCount: number;
}
export interface TreePill {
   id: string; x: number; y: number; w: number; label: string; kind: 'gap' | 'hidden' | 'close'; run: string[];
   /** Full tooltip text. A merged canvas pill keeps the description of each run. */
   title: string; listText?: string;
   /** The people the run lies between: `parent` above it, `child` below. */
   child: string; parent: string; dash: string; side?: boolean; after?: TreePill;
   /** Parents represented by this canvas marker (including the revealed parent for a close control). */
   parents?: string[];
   /** A marker for several distinct runs: each one, named in the marker's card (review #5). */
   parts?: TreePill[];
}
export interface TreeLayout {
   width: number; height: number; rowH: number; colW: number; nodes: TreeNode[]; links: TreeLink[]; pills: TreePill[];
   ends?: readonly [string, string];
   /** Individual list entries, before grouping the canvas controls by child. */
   runs: TreePill[];
   spouses: Array<{ a: string; b: string }>;
   /** Everyone loaded, so the drawing can ask who descends from whom past the people shown. */
   people?: People;
}
interface Options {
   selected: string; level: Level; highlight: Highlight; line: Lineage | null; open: ReadonlySet<string>; locale?: Locale; phone?: boolean;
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

/** The person's recorded parents, spouses and children (direct links only, not remote ancestors or descendants). */
export function immediateFamily(people: People, id: string): Set<string> {
   const person = people.get(id);
   const family = new Set<string>();
   if (!person) return family;
   for (const { person: other } of [...person.parents, ...person.children]) if (people.has(other)) family.add(other);
   for (const other of person.spouses) if (people.has(other)) family.add(other);
   family.delete(id);
   return family;
}

/**
 * Which way "Light up" starts for a person (review #3): their ancestors, unless none are recorded and some descendants
 * are, then their descendants (Ruth). A direction the student chose stays.
 */
export function startHighlight(people: People, id: string): Highlight {
   const person = people.get(id);
   if (!person) return 'anc';
   const up = person.parents.length + person.ancestors.length, down = person.children.length + person.descendants.length;
   return !up && down ? 'desc' : 'anc';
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
   const placed = new Set<string>();
   // Branches take the nearest free lane on the right first, a co-parent who joins a placed child from the side on
   // the left first: the names beside the dots are on the right, so a mother's bend then reaches her child's dot
   // from the side away from the child's name (prototype; kings' names stay right of the trunk).
   function place(start: string, preferred: number, leftFirst = false) {
      const pending = [{ id: start, preferred }];
      while (pending.length) {
         const { id, preferred } = pending.pop()!;
         if (placed.has(id)) continue;
         const chain: TreeNode[] = [];
         for (let next: string | undefined = id; next !== undefined && !placed.has(next); next = children.get(next)?.[0]?.to) {
            chain.push(nodes.get(next)!);
         }
         const parent = primary.get(id);
         const first = parent && placed.has(parent.from) ? Math.min(chain[0].row, nodes.get(parent.from)!.row + 1) : chain[0].row;
         const last = chain.at(-1)!.row;
         // Reserve the entire trunk, including skipped rows, so a branch never breaks its vertical link.
         const rows = Array.from({ length: last - first + 1 }, (_, i) => first + i);
         const free = (lane: number) => rows.every(row => !reserved.get(row)?.has(lane));
         let lane = preferred;
         const way = leftFirst && id === start ? -1 : 1;
         for (let distance = 1; !free(lane); distance++) {
            lane = free(preferred + way * distance) ? preferred + way * distance : preferred - way * distance;
         }
         for (const row of rows) {
            const lanes = reserved.get(row) ?? new Set<number>();
            reserved.set(row, lanes.add(lane));
         }
         const branches: typeof pending = [];
         for (const node of chain) {
            placed.add(node.id);
            node.lane = lane;
            (children.get(node.id) ?? []).slice(1).forEach(({ to }) => branches.push({ id: to, preferred: lane }));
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
         place(ancestor.id, node.lane, ancestor.row === node.row - 1);
      }
   }
   for (const node of nodes.values()) if (!primary.has(node.id)) {
      const spouse = node.person.spouses.find(id => placed.has(id));
      place(node.id, spouse === undefined ? 0 : nodes.get(spouse)!.lane);
   }
   // A cycle or incomplete component still gets individually selectable dots.
   for (const node of nodes.values()) place(node.id, 0);
   const lanes = [...new Set([...nodes.values()].map(n => n.lane))].sort((a, b) => a - b);
   const compact = new Map(lanes.map((lane, i) => [lane, i]));
   for (const n of nodes.values()) n.lane = compact.get(n.lane)!;
}

export function treeLayout(people: People, options: Options): TreeLayout {
   const { selected, level, line, highlight, open, locale = 'en' } = options;
   const path = new Set(line?.path);
   // The selected person's own parents, spouses and children are always shown, whatever the level (review #3: Ruth's
   // son Obed and first husband Mahlon are "minor"). Further relatives follow the level.
   const family = immediateFamily(people, selected);
   const basic = (id: string) => id === selected || family.has(id) || id === line?.from || id === line?.to ||
      rank[people.get(id)!.importance] <= level;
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
   assignLanes(people, nodes, options, up, down, onLine);
   const list = [...nodes.values()];
   const lanes = Math.max(0, ...list.map(n => n.lane)) + 1;
   const maxRow = Math.max(0, ...list.map(n => n.row));
   const rowH = 28;
   // A large family needs space on either side of the selected generation for
   // continuations. Keep the generation numbers intact for link and kinship tests.
   const focus = nodes.get(selected);
   const bands = new Map<number, number>();
   const { phone } = options;
   // Extra space in layout pixels. At 64% two rows alone leave less than
   // 36px for two names, the intervening stub and its ownership margin.
   if (focus && focus.person.children.length > 5) {
      bands.set(focus.row, phone ? 30 : rowH);
      bands.set(focus.row - 1, phone && focus.person.spouses.length > 4 ? 31 : rowH);
   }
   for (const e of edges) {
      const n = nodes.get(e.to)!;
      if (!n.person.spouses.some(id => n.row - (nodes.get(id)?.row ?? n.row) > 12)) continue;
      // A marker takes the gap above a distant spouse. Otherwise use the
      // existing two-row gap above, with a little more room for the label.
      if (e.run.length || e.to === selected) bands.set(n.row, phone ? 39 : 42);
      else if (phone && n.row - nodes.get(e.from)!.row === 2 && !bands.has(n.row - 1)) bands.set(n.row - 1, 3);
   }
   const yAt = (row: number) => 26 + row * rowH + [...bands].reduce((sum, [i, extra]) => i < row ? sum + extra : sum, 0);
   const runs: TreePill[] = [];
   const yOffset = rowH / 2;
   function marker(edge: Edge, kind: TreePill['kind']): TreePill {
      const count = edge.run.length, child = nodes.get(edge.to)!;
      const label = kind === 'gap' ? '⋯' : translate(locale, kind === 'hidden' ? 'timeline.genealogy.hiddenShort' : 'timeline.genealogy.closeRun', { count });
      const title = kind === 'hidden' ? translate(locale, 'timeline.genealogy.hidden', { count }) : label;
      return { kind, run: edge.run, child: edge.to, parent: edge.from, label, title, w: kind === 'hidden' ? 32 : 24,
         x: 0, y: yAt(child.row) - yOffset, id: [kind, edge.from, edge.to, runs.length].join('/'),
         dash: edge.kind === 'legal' ? '3 2' : 'none', parents: [kind === 'close' ? edge.run[0] : edge.from] };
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
      // One number (review #5): the people the marker hides (or shows), each once; "+4 / +5" read as a range. The
      // runs are named in its card. A gap marker stays "⋯".
      const label = first.kind === 'gap' ? first.label : translate(locale,
         first.kind === 'close' ? 'timeline.genealogy.closeRun' : 'timeline.genealogy.hiddenShort', { count: run.length });
      return { ...first, label, title: group.map(p => p.title).join(' / '),
         w: Math.max(first.w, label.length * 6 + 8), run, parents: group.flatMap(p => p.parents ?? [p.parent]),
         dash: group.every(p => p.dash !== 'none') ? first.dash : 'none',
         parts: unique.size > 1 && first.kind !== 'gap' ? [...unique.values()] : undefined };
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
      if (phone && focus && n.row === focus.row && focus.person.spouses.length > 2) {
         if (n.lane < focus.lane) n.x -= Math.min(44, inset - 8);
         if (n.lane > focus.lane && focus.person.spouses.length > 4) n.x += 20;
      }
      n.y = yAt(n.row);
   }
   for (const p of pills) p.x += nodes.get(p.child)!.x;
   for (const p of runs) p.x = nodes.get(p.child)!.x;
   const links: TreeLink[] = [];
   for (const edge of edges) {
      const a = nodes.get(edge.from)!, b = nodes.get(edge.to)!;
      links.push({ from: a.id, to: b.id, via: edge.via, kind: edge.kind, hiddenCount: edge.run.length,
         dash: edge.kind === 'legal' ? '3 2' : 'none', lit: line ? onLine(edge) : a.lit && b.lit });
   }
   const spouses: TreeLayout['spouses'] = [];
   for (const a of list) {
      for (const id of a.person.spouses) {
         const b = nodes.get(id);
         if (!b || a === b) continue;
         const [left, right] = a.x < b.x || a.x === b.x && a.y < b.y ? [a, b] : [b, a];
         if (a === left || !b.person.spouses.includes(a.id)) spouses.push({ a: left.id, b: right.id });
      }
   }
   return { width, height: yAt(maxRow) + 30, rowH, colW, nodes: list, links, pills, runs, spouses,
      ends: line ? [line.from, line.to] : undefined, people };
}

export function fitZoom(layout: TreeLayout, viewport: { w: number; h: number }): { fit: number; min: number; max: number } {
   const fit = Math.min(1, viewport.w / layout.width, viewport.h / layout.height);
   return { fit, min: Math.max(0.08, fit * 0.35), max: 3 };
}

/** Room above the topmost person when the tree opens: a pill or a gap marker can sit above a name. */
export const OPEN_TOP = 48;
/** Screen width of a name beside its dot, for `openView`'s band. */
const OPEN_LABEL = 140;
/** Room for a short 12px name right of a dot ("Sarah"): a highlighted dot closer to the right edge reads as unnamed. */
const EDGE_NAME = 48;
/** The same for the selected person's family, whose names may be longer ("Ishmael"): they are always named. */
const EDGE_FAMILY = 72;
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
   k: number, highlight: Highlight = 'anc', family: readonly Pick<TreeNode, 'x' | 'y'>[] = []): { x: number; y: number; k: number } {
   const lit = nodes.filter(node => (node as Partial<TreeNode>).lit);
   if (lit.length > 1) {
      const margin = 16, right = size.w - OPEN_LABEL;
      const meanX = lit.reduce((sum, node) => sum + node.x, 0) / lit.length;
      const ax = (meanX < target.x ? 0.65 : 0.35) * size.w, ay = (highlight === 'desc' ? 0.3 : highlight === 'anc' ? 0.6 : 0.5) * size.h;
      // Try offsets that put a highlighted person on an edge, subject to the selected person's range.
      const fit = (v: number, length: number, end = length * 2 / 3) => Math.min(end, Math.max(length / 3, v));
      const trunk = lit.filter(n => n.x === target.x);
      const above = Math.max(0, ...trunk.map(n => (target.y - n.y) * k));
      const below = Math.max(0, ...nodes.filter(n => Math.abs(n.x - target.x) * k <= size.w / 2)
         .map(n => (n.y - target.y) * k));
      // A trunk ending at the last generation needs no space for a row of child
      // markers below it. On a tall phone use that room for another ancestor.
      const bottom = size.h - (size.h >= 2 * size.w && !below ? OPEN_TOP / 2 : OPEN_TOP);
      // When the selection ends a long vertical trunk, showing it lower can fill the box
      // with more of its ancestors instead of leaving unused space below it.
      const endY = size.h > 2 * size.w && above < size.h && below > size.h / 2 && family.length > 5 ? size.h * 0.6 :
         above > size.h / 2 && below < OPEN_TOP ? Math.max(size.h * 2 / 3, bottom - below) : size.h * 2 / 3;
      // (Or one full dot clearance past the right edge: a highlighted dot there with no room for its name reads as unnamed.)
      const xs = [ ...new Set([ ax, ...lit.flatMap(n => [ margin, right, size.w + 10, size.w - EDGE_NAME - 1 ].map(edge => edge + (target.x - n.x) * k)) ]
         .map(v => fit(v, size.w))) ];
      const ys = [ ...new Set([ ay, ...lit.flatMap(n => [ OPEN_TOP, bottom ].map(edge => edge + (target.y - n.y) * k)) ].map(v => fit(v, size.h, endY))) ];
      const inside = (set: readonly Pick<TreeNode, 'x' | 'y'>[], x: number, y: number) => {
         // On a wide tree a short highlighted name fits beside the last
         // lane. Count it before trading that entire branch for side names.
         const limit = set === lit && size.w >= 4 * OPEN_LABEL ? size.w - EDGE_NAME : right;
         let count = 0;
         for (const n of set) {
            const px = n.x * k + x, py = n.y * k + y;
            if (px >= margin - 0.5 && px <= limit + 0.5 && py >= OPEN_TOP - 0.5 && py <= bottom + 0.5) count++;
         }
         return count;
      };
      // Highlighted dots in the strip at the right edge too narrow for a name (a phone's tools take a column), and the
      // selected person's family in a wider one.
      const strip = (set: readonly Pick<TreeNode, 'x' | 'y'>[], width: number, x: number, y: number) => set.filter(n => {
         const px = n.x * k + x, py = n.y * k + y;
         return px > size.w - width && px <= size.w && py >= 0 && py <= size.h;
      }).length;
      const edge = (x: number, y: number) => strip(lit, EDGE_NAME, x, y) + strip(family, EDGE_FAMILY, x, y);
      // Most highlighted people; then fewest of them unnamed at the right edge; then most people of any kind (the box
      // is not left empty); then nearest the anchor.
      let best = { count: -1, edge: Infinity, all: -1, miss: Infinity, x: 0, y: 0 };
      const search = (xs: readonly number[]) => {
         for (const sx of xs) for (const sy of ys) {
            const x = sx - target.x * k, y = sy - target.y * k, count = inside(lit, x, y);
            if (count < best.count) continue;
            const cut = edge(x, y);
            if (count === best.count && cut > best.edge) continue;
            const all = inside(nodes, x, y), miss = Math.abs(sx - ax) + Math.abs(sy - ay);
            if (count > best.count || cut < best.edge || all > best.all || (all === best.all && miss < best.miss)) {
               best = { count, edge: cut, all, miss, x, y };
            }
         }
      };
      search(xs);
      // Someone of the family in the strip at the right edge: also the views with them just inside it, where their
      // names fit (Ishmael on Abraham's phone tree, design round 2 I-A).
      if (strip(family, EDGE_FAMILY, best.x, best.y)) {
         search([ ...new Set(family.map(n => fit(size.w - EDGE_FAMILY - 1 + (target.x - n.x) * k, size.w))) ]);
      }
      return { x: best.x, y: clearEdges(nodes, target, size, k, best.x, best.y), k };
   }
   const x = size.w / 2 - target.x * k;
   // A name is drawn to the right of its dot: a person just off the left edge still shows theirs.
   const band = nodes.filter(node => node.x * k + x >= -OPEN_LABEL && node.x * k + x <= size.w);
   const top = Math.min(target.y, ...band.map(node => node.y));
   const y = Math.min(size.h / 2 - target.y * k, OPEN_TOP - top * k);
   return { x, y: clearEdges(nodes, target, size, k, x, y), k };
}

/** Rows are this far apart (`treeLayout`'s rowH): half of it moves the rows off a box edge. */
const ROW = 28;
/**
 * The opening view's vertical offset, moved half a row when a dot in the box's width sits on its top or bottom edge
 * (within 6px). Such a person is both in the box and out of it: no room for a name, and no room for the stub that
 * names a parent beyond the edge (Ruth at 1440 × 900: the box is 27 rows tall and her place at a third of it put
 * Peleg on the top edge and Amon on the bottom one). The way that clears both edges and keeps the person in wins.
 */
function clearEdges(nodes: readonly Pick<TreeNode, 'x' | 'y'>[], target: Pick<TreeNode, 'x' | 'y'>, size: { w: number; h: number },
   k: number, x: number, y: number): number {
   // (Zoomed out, every edge has a row near it and names are sparse: nothing to gain.)
   if (ROW * k < 20) return y;
   const across = nodes.filter(n => n.x * k + x >= -OPEN_LABEL && n.x * k + x <= size.w);
   const onEdge = (v: number) => across.some(n => [0, size.h].some(edge => Math.abs(n.y * k + v - edge) < 6));
   if (!onEdge(y)) return y;
   const half = ROW * k / 2;
   const inside = (v: number) => target.y * k + v >= OPEN_TOP / 2 && target.y * k + v <= size.h - OPEN_TOP / 2;
   // A half-row shift can put the opposite edge on another dot. Try just clearing the six-pixel margin.
   return [y + half, y - half, y + 6, y - 6].find(v => !onEdge(v) && inside(v)) ?? [y + half, y - half].find(inside) ?? y;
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

/**
 * Filters that differ from the view's defaults (design §4.1.1): Show ≠ "Main and secondary",
 * Light up ≠ the person's starting direction (`start`, see `startHighlight`), any opened hidden generations (1), and
 * the "Verified only" set (1).
 */
export function filterCount({ level, highlight, open, checked, start = 'anc' }: {
   level: Level; highlight: Highlight; open: ReadonlySet<string>; checked: boolean; start?: Highlight;
}): number {
   return Number(level !== 1) + Number(highlight !== start) + Number(open.size > 0) + Number(checked);
}
