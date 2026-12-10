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
   /** The pill's full name for its tooltip and screen readers ("18 hidden generations"); `label` is the short "+18". */
   title: string;
   /** The people the run lies between: `parent` above it, `child` below. */
   child: string; parent: string; dash: string; after?: TreePill;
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
   // Finish each ancestor subtree in recorded parent order before starting the next.
   // A single-parent chain can share a lane; each new branch needs its own space.
   const ancestors: TreeNode[] = [];
   const pending: Array<{ id: string; firstLane?: number }> = [{ id: selected }];
   const seen = new Set<string>();
   let nextLane = 0;
   while (pending.length) {
      const { id, firstLane } = pending.pop()!;
      const parents = up.get(id) ?? [];
      if (firstLane !== undefined) {
         const lane = parents.length === 1 && id !== selected ? Math.max(firstLane, nodes.get(parents[0].from)!.lane) : nextLane;
         const node = place(id, lane)!;
         ancestors.push(node);
         nextLane = Math.max(nextLane, node.lane + 1);
      } else if (nodes.has(id) && !seen.has(id)) {
         seen.add(id);
         pending.push({ id, firstLane: nextLane });
         for (let i = parents.length - 1; i >= 0; i--) pending.push({ id: parents[i].from });
      }
   }
   function walk(stack: TreeNode[]) {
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
   walk(ancestors);
   for (const node of nodes.values()) {
      const start = place(node.id, 0);
      if (start) walk([start]);
   }
   return occupied;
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
   function pill(edge: Edge, kind: TreePill['kind'], x: number, y: number, after?: TreePill) {
      const count = edge.run.length;
      // On the canvas "+18", the full "18 hidden generations" in its title and in the Hidden generations list (I-10).
      const label = kind === 'gap' ? '⋯' : translate(locale, kind === 'hidden' ? 'timeline.genealogy.hiddenShort' : 'timeline.genealogy.closeRun', { count });
      const title = kind === 'hidden' ? translate(locale, 'timeline.genealogy.hidden', { count }) : label;
      const w = kind === 'hidden' ? 32 : 24;
      const marker = { kind, run: edge.run, child: edge.to, parent: edge.from, label, title, w, x, y, after,
         id: [kind, edge.from, edge.to, pills.length].join('/'), dash: edge.kind === 'legal' ? '3 2' : 'none' };
      pills.push(marker);
      return marker;
   }
   const linePosition = new Map(line?.path.map((id, i) => [id, i]));
   for (const edge of edges) {
      const a = nodes.get(edge.from)!, b = nodes.get(edge.to)!;
      const position = linePosition.get(a.id);
      const onLine = position !== undefined && [...edge.run].reverse().concat(b.id)
         .every((id, i) => line!.path[position + i + 1] === id);
      links.push({ from: a.id, to: b.id, via: edge.via, kind: edge.kind, hiddenCount: edge.run.length,
         d: descentPath({ source: [a.x, a.y], target: [b.x, b.y] })!,
         dash: edge.kind === 'legal' ? '3 2' : 'none', lit: line ? onLine : a.lit && b.lit });
      // At the child's end of the link, half a row above them (design re-review N-4): a pill reads as belonging to
      // the person below it, and pills into different children sit in different columns.
      const hidden = edge.run.length ? pill(edge, 'hidden', b.x, b.y - rowH / 2) : undefined;
      if (edge.via === 'ancestor') pill(edge, 'gap', b.x, b.y - rowH / 2, hidden);
   }
   if (open.size) {
      for (const edge of connections(people, basic, line)) {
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

/** Room above the topmost person when the tree opens: a pill or a gap marker can sit above a name. */
export const OPEN_TOP = 48;
/** Screen width of a name beside its dot, for `openView`'s band. */
const OPEN_LABEL = 140;
/**
 * The view the tree opens on. With other people highlighted (design review I-9) it frames as many of them as the box
 * holds, the person always in its middle third: each highlighted person is tried at each edge of the box, and the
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
      // Where the person may sit on screen: the middle third. Offsets that put a highlighted person on an edge.
      const fit = (v: number, length: number) => Math.min(length * 2 / 3, Math.max(length / 3, v));
      const xs = [ ...new Set([ ax, ...lit.flatMap(n => [ margin, right ].map(edge => edge + (target.x - n.x) * k)) ].map(v => fit(v, size.w))) ];
      const ys = [ ...new Set([ ay, ...lit.flatMap(n => [ OPEN_TOP, bottom ].map(edge => edge + (target.y - n.y) * k)) ].map(v => fit(v, size.h))) ];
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
export const MAX_BOX = 960;
/**
 * How tall the box needs to be for the view the tree opens on (design review I-9): the people across the box's width
 * at that view, top to bottom, with `OPEN_TOP` above and below; never under `MIN_BOX` nor over `MAX_BOX`. A line that
 * runs across rather than down then fills a short box instead of leaving most of a tall one empty.
 */
export function openHeight(nodes: readonly Pick<TreeNode, 'x' | 'y'>[], target: Pick<TreeNode, 'x' | 'y'>, width: number,
   highlight: Highlight = 'anc'): number {
   const view = openView(nodes, target, { w: width, h: MAX_BOX }, 1, highlight);
   const band = nodes.filter(node => node.x + view.x >= -OPEN_LABEL && node.x + view.x <= width).map(node => node.y);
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

interface PillBox { left: number; w: number; y: number }
/**
 * Pills that would print over each other or over a name (design review I-10): each pill, in order across, moves right
 * until it is `gap` clear of the pills already placed and of every name box on its line. A pill that would move more
 * than `maxShift` from its link is dropped (null): it would read as another link's; it stays in its title's place, the
 * Hidden generations list (code re-review m-3). Returns the new lefts.
 */
export function packPills(pills: readonly PillBox[], names: ReadonlyArray<{ left: number; right: number; top: number; bottom: number }>,
   height: number, gap = 4, maxShift = Infinity): Array<number | null> {
   const order = pills.map((_, i) => i).sort((a, b) => pills[a].left - pills[b].left);
   const placed: Array<{ left: number; right: number; top: number; bottom: number }> = [];
   const lefts: Array<number | null> = pills.map(p => p.left);
   for (const i of order) {
      const { w, y } = pills[i], top = y - height / 2, bottom = y + height / 2;
      const obstacles = [ ...placed, ...names ].filter(box => box.bottom > top && box.top < bottom);
      let left = pills[i].left;
      for (let moved = true, guard = 0; moved && guard < 50; guard++) {
         moved = false;
         for (const box of obstacles) if (box.right + gap > left && box.left - gap < left + w) { left = box.right + gap; moved = true; }
      }
      if (left - pills[i].left > maxShift) { lefts[i] = null; continue; }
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
