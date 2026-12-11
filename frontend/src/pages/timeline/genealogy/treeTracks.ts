import type { TreeLink, TreeNode } from './treeLayout';

export interface Point { x: number; y: number }
export interface Box { left: number; top: number; right: number; bottom: number }
export type Segment = readonly [Point, Point];
export type Span = Segment | readonly [Point, Point, Point, Point];

export const point = (x: number, y: number): Point => ({ x, y });
export const bounds = ([a, b]: Span): Box => ({
   left: Math.min(a.x, b.x), right: Math.max(a.x, b.x), top: Math.min(a.y, b.y), bottom: Math.max(a.y, b.y),
});
export const overlaps = (a: Box, b: Box, pad = 0): boolean =>
   a.right + pad > b.left && b.right + pad > a.left && a.bottom + pad > b.top && b.bottom + pad > a.top;
/** One S-bend with parallel tangents at the two straight runs. */
export function bend(a: Point, b: Point, axis: 'y' | 'x' = 'y', weight = 0.5): Span {
   if (a.x === b.x || a.y === b.y) return [a, b];
   const reach = (b[axis] - a[axis]) * weight;
   return [a, b, { ...a, [axis]: a[axis] + reach }, { ...b, [axis]: b[axis] - reach }];
}

/** A smooth transition where a vertical lead meets a horizontal rail (or vice versa). */
export function turn(a: Point, b: Point, from: 'x' | 'y'): Span {
   if (a.x === b.x || a.y === b.y) return [a, b];
   return from === 'y' ? [a, b, point(a.x, (a.y + b.y) / 2), point((a.x + b.x) / 2, b.y)] :
      [a, b, point((a.x + b.x) / 2, a.y), point(b.x, (a.y + b.y) / 2)];
}

export function bends(points: readonly Point[], axis: 'y' | 'x' = 'y'): Span[] {
   const route: Span[] = [];
   let a = points[0];
   for (const b of points.slice(1)) {
      if (a.x === b.x && a.y === b.y) continue;
      route.push(bend(a, b, axis));
      a = b;
   }
   return route;
}
export const path = (lines: readonly Span[]): string =>
   lines.map((span, i) => {
      const [a, b] = span;
      const start = i && a === lines[i - 1][1] ? '' : `M${a.x},${a.y}`;
      if (span.length === 2) return start + `L${b.x},${b.y}`;
      const [, , c, d] = span;
      return start + `C${c.x},${c.y} ${d.x},${d.y} ${b.x},${b.y}`;
   }).join('');

const samples = new WeakMap<Span, Segment[]>();
function chords(span: Span): readonly Segment[] {
   if (span.length === 2) return [span];
   const cached = samples.get(span);
   if (cached) return cached;
   const [a, b, c, d] = span;
   // Match the sampling resolution of the SVG census, with at least six steps per bend.
   const steps = Math.max(6, Math.ceil((Math.abs(b.x - a.x) + Math.abs(b.y - a.y)) / 4));
   const lines: Segment[] = [];
   let start = a;
   for (let i = 1; i < steps; i++) {
      const t = i / steps, u = 1 - t;
      const au = u ** 3, cu = 3 * u ** 2 * t, dt = 3 * u * t ** 2, bt = t ** 3;
      const end = point(au * a.x + cu * c.x + dt * d.x + bt * b.x,
         au * a.y + cu * c.y + dt * d.y + bt * b.y);
      lines.push([start, end]);
      start = end;
   }
   lines.push([start, b]);
   samples.set(span, lines);
   return lines;
}

export function hitsBox(span: Span, box: Box, pad = 0): boolean {
   return span.length === 2 ? cutsBox(span, box, pad) : chords(span).some(s => cutsBox(s, box, pad));
}

function cutsBox([a, b]: Segment, box: Box, pad: number): boolean {
   const left = box.left - pad, right = box.right + pad, top = box.top - pad, bottom = box.bottom + pad;
   if (Math.max(a.x, b.x) <= left || Math.min(a.x, b.x) >= right ||
      Math.max(a.y, b.y) <= top || Math.min(a.y, b.y) >= bottom) return false;
   if (a.x === b.x || a.y === b.y) return true;
   const dx = b.x - a.x, dy = b.y - a.y;
   const x1 = (left - a.x) / dx, x2 = (right - a.x) / dx;
   const y1 = (top - a.y) / dy, y2 = (bottom - a.y) / dy;
   return Math.min(1, Math.max(x1, x2), Math.max(y1, y2)) - Math.max(0, Math.min(x1, x2), Math.min(y1, y2)) >= 1e-8;
}

/** A crossing at a point isn't a shared track. A collinear segment of any positive length is. */
export function sharesTrack(a: Span, b: Span): boolean {
   if (a.length === 2 && b.length === 2) return collinear(a, b);
   // The cubic advances monotonically on both axes. It can only share a sampled
   // track where the chords overlap along x and y.
   if (a[0].x === a[1].x || b[0].x === b[1].x || a[0].y === a[1].y || b[0].y === b[1].y) return false;
   if (!overlaps(bounds(a), bounds(b))) return false;
   const ordered = (span: Span) => {
      const lines = chords(span);
      return span[0].x < span[1].x ? lines : [...lines].reverse();
   };
   const left = ordered(a), right = ordered(b);
   for (let i = 0, j = 0; i < left.length && j < right.length;) {
      const s = left[i], t = right[j];
      if (collinear(s, t)) return true;
      if (Math.max(s[0].x, s[1].x) < Math.max(t[0].x, t[1].x)) i++;
      else j++;
   }
   return false;
}

function collinear([a, b]: Segment, [c, d]: Segment): boolean {
   const dx = b.x - a.x, dy = b.y - a.y;
   const cross = (p: Point) => (p.x - a.x) * dy - (p.y - a.y) * dx;
   if (Math.abs(cross(c)) > 1e-6 || Math.abs(cross(d)) > 1e-6) return false;
   const axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
   return Math.min(Math.max(a[axis], b[axis]), Math.max(c[axis], d[axis])) -
      Math.max(Math.min(a[axis], b[axis]), Math.min(c[axis], d[axis])) > 1e-6;
}

/** Index by generation band. Routes and label placement only inspect the bands they touch. */
export class Bands<T> {
   private readonly rows = new Map<number, Array<{ box: Box; item: T }>>();
   private range(box: Box, pad: number) {
      return [Math.floor((box.top - pad) / 28), Math.floor((box.bottom + pad) / 28)];
   }
   add(box: Box, item: T) {
      const [first, last] = this.range(box, 0), entry = { box, item };
      for (let i = first; i <= last; i++) {
         const list = this.rows.get(i);
         if (list) list.push(entry);
         else this.rows.set(i, [entry]);
      }
   }
   some(box: Box, pad: number, test: (item: T, stored: Box) => boolean): boolean {
      const [first, last] = this.range(box, pad);
      for (let i = first; i <= last; i++) {
         for (const entry of this.rows.get(i) ?? []) {
            if (overlaps(box, entry.box, pad) && test(entry.item, entry.box)) return true;
         }
      }
      return false;
   }
}

export const inLinkRange = (a: TreeNode, b: TreeNode): boolean =>
   Math.abs(a.row - b.row) <= 4 && Math.abs(a.lane - b.lane) <= 3;
export const linkLength = (a: TreeNode, b: TreeNode) =>
   Math.abs(a.row - b.row) <= 2 && Math.abs(a.lane - b.lane) <= 1 ? 'short' :
      inLinkRange(a, b) ? 'medium' : 'long';

export interface TrackPill {
   box: Box;
   entry: Point;
}

/** A single parent lead and rail, with a separate tap at each child. Pick the
 * row-gap track that reaches the most siblings without using someone else's track. */
export function findSiblingBus(parent: TreeNode, children: TreeNode[], clear: (s: Span, child?: TreeNode) => boolean, refine = true) {
   let best: { rail: Span[]; taps: Map<TreeNode, Span[]> } | undefined;
   const middle = (parent.y + children[0].y) / 2;
   const offsets = refine ? [0, -3, 3, -6, 6, -8, 8] : [0], leads = refine ? [0, 6, -6, 9, -9] : [0];
   for (const offset of offsets) for (const lead of leads) {
      const y = middle + offset, root = point(parent.x + lead, y);
      const leadIn = turn(parent, root, 'y');
      if (!clear(leadIn)) continue;
      const taps = new Map<TreeNode, Span[]>();
      let left = root.x, right = root.x;
      for (const child of children) {
         // Approach from the right first: the side pill above a child is on its left.
         for (const dx of child.x === parent.x ? [0, 6, -6] : [9, 6, 3, 0, -6, -9, 14, -14]) {
            const tip = point(child.x + dx, y);
            const drop = turn(tip, child, 'x');
            // Taps stay inside their child's lane, below the parent's lead.
            if (!clear(drop, child)) continue;
            const extension = tip.x < left ? [point(left, y), tip] as const :
               tip.x > right ? [point(right, y), tip] as const : undefined;
            if (extension && !clear(extension)) continue;
            left = Math.min(left, tip.x);
            right = Math.max(right, tip.x);
            taps.set(child, [drop]);
            break;
         }
      }
      if (taps.size < 2 || taps.size <= (best?.taps.size ?? 0)) continue;
      best = { rail: [leadIn, ...bends([point(left, y), point(right, y)])], taps };
      if (taps.size === children.length) return best;
   }
   return best;
}

/** A long link changes lanes in one row gap, with vertical runs on either end. */
export function rowBend(a: Point, b: Point, rowH: number, at = (a.y + b.y) / 2): Span[] {
   const dy = b.y - a.y;
   if (a.x === b.x || Math.abs(dy) <= rowH) return bends([a, b]);
   const start = Math.max(Math.min(a.y, b.y), Math.min(at - rowH / 2, Math.max(a.y, b.y) - rowH));
   const [y1, y2] = dy > 0 ? [start, start + rowH] : [start + rowH, start];
   return bends([a, point(a.x, y1), point(b.x, y2), b]);
}

/** Find space for the bend itself and its vertical approach to either dot. */
export function findTrack(a: TreeNode, b: TreeNode, clear: (s: Span, stop?: boolean) => boolean, pill?: TrackPill): Span[] | undefined {
   if (!inLinkRange(a, b)) return;
   const end = pill?.entry ?? b;
   const dy = end.y - a.y, sign = Math.sign(dy), height = Math.abs(dy);
   const rowH = Math.abs(b.y - a.y) / (Math.abs(b.row - a.row) || 1) || 28;
   const clearRoute = (route: Span[]) =>
      route.length && route.every((s, i) => clear(s, !!pill && i === route.length - 1)) ? route : undefined;
   if (dy === 0) return clearRoute(bends([a, end]));
   const direct = clearRoute(rowBend(a, end, rowH * 0.92, a.y + sign * rowH / 2));
   if (direct) return direct;
   if (a.x !== end.x && height <= rowH * 1.25) {
      // The names and side pills leave different amounts of room above and below each dot.
      for (const weight of [0.5, 0.8]) for (const head of [0, 3, 6, 9, 12, 15, 18]) {
         for (const tail of [0, 3, 6, 9, 12, 15, 18]) {
            if (head + tail > height - 4 || !head && !tail && weight === 0.5) continue;
            const start = head ? point(a.x, a.y + sign * head) : a;
            const tip = tail ? point(end.x, end.y - sign * tail) : end;
            const route = [...bends([a, start]), bend(start, tip, 'y', weight), ...bends([tip, end])];
            const found = clearRoute(route);
            if (found) return found;
         }
      }
   } else if (a.x !== end.x) {
      for (const at of [end.y - sign * rowH / 2, (a.y + end.y) / 2]) {
         const found = clearRoute(rowBend(a, end, rowH * 0.86, at));
         if (found) return found;
      }
   }
   for (const offset of [14, 17, 11]) {
      const y1 = a.y + sign * offset, y2 = end.y - sign * (pill ? 3 : offset);
      if ((y2 - y1) * sign < 0) continue;
      for (const gutter of [a.x, b.x].flatMap(x => [-22, -30, -40, 22, 30, 40].map(dx => x + dx))) {
         const found = clearRoute(bends([a, point(gutter, y1), point(gutter, y2), end]));
         if (found) return found;
      }
   }
   if (!pill && linkLength(a, b) === 'short' && a.x !== b.x) {
      // Nearby names and side pills can leave staggered gaps. Join the two
      // gaps with a short horizontal-tangent bend in the gutter between them.
      const way = Math.sign(b.x - a.x);
      const approaches = (n: Point, side: number, toward: number) => [14, 11, 17, 8, 20, 5, 23, 3, -3, -6, -11, -16]
         .flatMap(dy => [6, 9, 3].map(dx => point(n.x + side * dx, n.y + toward * dy)));
      const heads = approaches(a, way, sign).map(p => turn(a, p, 'y')).filter(s => clear(s));
      const tails = approaches(b, -way, -sign).map(p => turn(p, b, 'x')).filter(s => clear(s));
      const middle = (a.x + b.x) / 2;
      const gutters = [middle, a.x, b.x].flatMap(x => [0, -5, 5, -12, 12, -22, 22, -32, 32, -40, 40].map(dx => x + dx));
      for (const x of gutters) for (const half of [6, 3]) {
         const entry = x - way * half, exit = x + way * half;
         const leads = heads.filter(([, p]) => (entry - p.x) * way > 0).flatMap(head => {
            const s = [head[1], point(entry, head[1].y)] as const;
            return clear(s) ? [{ head, s }] : [];
         });
         if (!leads.length) continue;
         const drops = tails.filter(([q]) => (q.x - exit) * way > 0).flatMap(tail => {
            const s = [point(exit, tail[0].y), tail[0]] as const;
            return clear(s) ? [{ tail, s }] : [];
         });
         for (const lead of leads) for (const drop of drops) {
            const join = bend(lead.s[1], drop.s[0], 'x');
            if (clear(join)) return [lead.head, lead.s, join, drop.s, drop.tail];
         }
      }
   }
}

export const linkOrder = (a: TreeLink, b: TreeLink, nodes: ReadonlyMap<string, TreeNode>): number => {
   const adjacent = ({ from, to }: TreeLink) => {
      const a = nodes.get(from)!, b = nodes.get(to)!;
      return Number(a.lane === b.lane && b.row - a.row === 1);
   };
   const short = ({ from, to }: TreeLink) => Number(linkLength(nodes.get(from)!, nodes.get(to)!) === 'short');
   return adjacent(b) - adjacent(a) || short(b) - short(a) || Number(b.lit) - Number(a.lit);
};
