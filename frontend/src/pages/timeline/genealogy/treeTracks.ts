import type { TreeLink, TreeNode } from './treeLayout';

export interface Point { x: number; y: number }
export interface Box { left: number; top: number; right: number; bottom: number }
export type Segment = readonly [Point, Point];

export const point = (x: number, y: number): Point => ({ x, y });
export const bounds = ([a, b]: Segment): Box => ({
   left: Math.min(a.x, b.x), right: Math.max(a.x, b.x), top: Math.min(a.y, b.y), bottom: Math.max(a.y, b.y),
});
export const overlaps = (a: Box, b: Box, pad = 0): boolean =>
   a.right + pad > b.left && b.right + pad > a.left && a.bottom + pad > b.top && b.bottom + pad > a.top;
export const segments = (points: readonly Point[]): Segment[] =>
   points.slice(1).flatMap((b, i) => points[i].x === b.x && points[i].y === b.y ? [] : [[points[i], b]]);
export const path = (lines: readonly Segment[]): string =>
   lines.map(([a, b], i) => (i && a === lines[i - 1][1] ? '' : `M${a.x},${a.y}`) + `L${b.x},${b.y}`).join('');

export function hitsBox([a, b]: Segment, box: Box, pad = 0): boolean {
   let start = 0, end = 1;
   for (const [at, d, min, max] of [
      [a.x, b.x - a.x, box.left - pad, box.right + pad],
      [a.y, b.y - a.y, box.top - pad, box.bottom + pad],
   ]) {
      if (!d) { if (at <= min || at >= max) return false; }
      else {
         const left = (min - at) / d, right = (max - at) / d;
         start = Math.max(start, Math.min(left, right));
         end = Math.min(end, Math.max(left, right));
         if (end - start < 1e-8) return false;
      }
   }
   return true;
}

/** A crossing at a point isn't a shared track. A collinear segment of any positive length is. */
export function sharesTrack([a, b]: Segment, [c, d]: Segment): boolean {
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
export function findSiblingBus(parent: TreeNode, children: TreeNode[], clear: (s: Segment, child?: TreeNode) => boolean) {
   let best: { rail: Segment[]; taps: Map<TreeNode, Segment[]> } | undefined;
   const middle = (parent.y + children[0].y) / 2;
   for (const offset of [0, -3, 3, -6, 6, -8, 8]) for (const lead of [0, 6, -6, 9, -9]) {
      const y = middle + offset, root = point(parent.x + lead, y);
      if (!clear([parent, root])) continue;
      const taps = new Map<TreeNode, Segment[]>();
      let left = root.x, right = root.x;
      for (const child of children) {
         // Approach from the right first: the side pill above a child is on its left.
         for (const dx of [9, 6, 3, 0, -6, -9, 14, -14]) {
            const tip = point(child.x + dx, y);
            const extension = tip.x < left ? [point(left, y), tip] as const :
               tip.x > right ? [point(right, y), tip] as const : undefined;
            if (extension && !clear(extension)) continue;
            const drop: Segment = [tip, child];
            if (!clear(drop, child) || [...taps.values()].some(tap => tap.some(s => sharesTrack(s, drop)))) continue;
            left = Math.min(left, tip.x);
            right = Math.max(right, tip.x);
            taps.set(child, [drop]);
            break;
         }
      }
      if (taps.size < 2 || taps.size <= (best?.taps.size ?? 0)) continue;
      best = { rail: [[parent, root], ...segments([point(left, y), point(right, y)])], taps };
      if (taps.size === children.length) return best;
   }
   return best;
}

/** Try the direct path, then distinct between-row approaches to gutters on the outside of names.
 * The caller reserves successful tracks and rejects any candidate touching an obstacle.
 */
export function findTrack(a: TreeNode, b: TreeNode, clear: (s: Segment, stop?: boolean) => boolean, pill?: TrackPill): Segment[] | undefined {
   if (!inLinkRange(a, b)) return;
   const end = pill?.entry ?? b;
   const sign = Math.sign(end.y - a.y) || 1;
   function attempt(points: Point[]) {
      const lines = segments(points);
      return lines.length && lines.every((line, i) => clear(line, !!pill && i === lines.length - 1)) ? lines : undefined;
   }
   const direct = attempt([a, end]);
   if (direct) return direct;
   for (const offset of [14, 17, 11]) {
      const y1 = a.y + sign * offset, y2 = end.y - (pill ? 3 : sign * offset);
      if ((y2 - y1) * sign <= 0) {
         // Two diagonal leads into a rail in the same row gap.
         const y = (a.y + end.y) / 2 + offset - 14;
         const way = Math.sign(end.x - a.x) || -1;
         const limit = Math.abs(end.x - a.x) / 3;
         if (limit > 0) {
            // A short final lead fits between the child dot and the start of its name.
            const reaches = [...new Set([9, 6, 3, 0, 20].map(reach => Math.min(reach, limit)))];
            for (const to of reaches) for (const from of reaches) {
               const route = attempt([a, point(a.x + from * way, y), point(end.x - to * way, y), end]);
               if (route) return route;
            }
         }
         continue;
      }
      // Prefer the child's or parent's left gutter. The right of a dot is label territory.
      for (const gutter of [a.x, b.x].flatMap(x => [22, 30, 40].map(dx => x - dx))) {
         const route = attempt([a, point(gutter, y1), point(gutter, y2), end]);
         if (route) return route;
      }
   }
   if (!pill && linkLength(a, b) === 'short' && a.row !== b.row) {
      // If the row gaps differ in width, use independent approaches from both dots.
      // Keep the search inside the two nearby lanes (plus a short outer gutter).
      const approaches = (n: Point, toward: number) => [14, 11, 17, 8, 20, 5, 23, 3, 0, -3, -6, -11, -16].flatMap(dy =>
         [0, -6, 6, -9, 9].filter(dx => dx || dy)
            .map(dx => point(n.x + dx, n.y + toward * dy)).filter(p => clear([n, p])));
      const from = approaches(a, sign), to = approaches(b, -sign);
      const middle = (a.x + b.x) / 2;
      const gutters = [...new Set([middle, a.x, b.x].flatMap(x => [-22, 22, -32, 32, -50, 50, 0, -5, 5, -8, 8, -12, 12].map(dx => x + dx)))];
      for (const x of gutters) {
         const head = from.map(p => [p, point(x, p.y)] as const).filter(s => s[0].x === x || clear(s));
         if (!head.length) continue;
         const tail = to.map(p => [point(x, p.y), p] as const).filter(s => s[1].x === x || clear(s));
         for (const [p, u] of head) for (const [v, q] of tail) {
            if (u.y !== v.y && !clear([u, v])) continue;
            const route = attempt([a, p, u, v, q, b]);
            if (route) return route;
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
