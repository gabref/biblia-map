import type { TreeLink, TreeNode } from './treeLayout';

export interface Point { x: number; y: number }
export interface Box { left: number; top: number; right: number; bottom: number }
export type Segment = readonly [Point, Point];
export type Span = Segment | readonly [Point, Point, Point, Point];

export const point = (x: number, y: number): Point => ({ x, y });
/** The box of a span. A cubic lies inside the box of its four points. */
export function bounds(span: Span): Box {
   const box = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
   for (const { x, y } of span) {
      box.left = Math.min(box.left, x);
      box.right = Math.max(box.right, x);
      box.top = Math.min(box.top, y);
      box.bottom = Math.max(box.bottom, y);
   }
   return box;
}
export const overlaps = (a: Box, b: Box, pad = 0): boolean =>
   a.right + pad > b.left && b.right + pad > a.left && a.bottom + pad > b.top && b.bottom + pad > a.top;
/** One S-bend with parallel tangents at the two straight runs. */
export function bend(a: Point, b: Point, axis: 'y' | 'x' = 'y'): Span {
   if (a.x === b.x || a.y === b.y) return [a, b];
   const reach = (b[axis] - a[axis]) / 2;
   return [a, b, { ...a, [axis]: a[axis] + reach }, { ...b, [axis]: b[axis] - reach }];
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
/** The straight chords a span is checked with: the span itself, or its sampled cubic. */
export function chords(span: Span): readonly Segment[] {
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
   /** A copy that can be added to without changing this one. */
   clone(): Bands<T> {
      const copy = new Bands<T>();
      for (const [i, list] of this.rows) copy.rows.set(i, [...list]);
      return copy;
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

/**
 * The prototype's link (Genealogy.dc.html `bend`): straight down the parent's lane, one S-bend across a single
 * generation gap, then straight down into the child. `gap` 0 bends just below the parent (the child's lane is free
 * from there); the last gap is the prototype's `nearChild`, which ends in the child's dot. `head` drops straight below
 * the parent before the bend, and `tail` reaches the child's lane that far above the child: room for the names beside
 * the two dots, or for the dots next to them.
 */
export function linkBend(a: Point, b: Point, rowH: number, gap = 0, head = 0, tail = 0): Span[] {
   if (a.x === b.x || b.y <= a.y) return [bend(a, b)];
   const rows = Math.max(1, Math.round((b.y - a.y) / rowH)), g = Math.max(0, Math.min(gap, rows - 1));
   let top = a.y + g * rowH + (g ? 2 : head);
   let bottom = g === rows - 1 ? b.y - tail : a.y + (g + 1) * rowH - 4;
   if (bottom - top < rowH / 2) [top, bottom] = [a.y, b.y];
   const start = top > a.y ? point(a.x, top) : a, end = bottom < b.y ? point(b.x, bottom) : b;
   return [...start !== a ? [[a, start] as const] : [], bend(start, end), ...end !== b ? [[end, b] as const] : []];
}

/** The gaps a link may bend in, in order of preference: below the parent, above the child, then those between. */
export function linkGaps(a: Point, b: Point, rowH: number): number[] {
   const rows = Math.max(1, Math.round((b.y - a.y) / rowH));
   return [...new Set([0, rows - 1, ...Array.from({ length: rows }, (_, i) => i)])];
}

/**
 * A marriage: two gold strokes 2px apart. `lift` arches them over the people between (the prototype lifts them by
 * 0.62 of a row over an occupied cell, rising within `reach` of each dot); a negative lift arches below, and spouses
 * in one lane bow out by `lift`.
 */
export function marriageLines(a: Point, b: Point, lift = 0, reach = Infinity): Span[] {
   return [-2, 2].map((offset): Span => {
      if (a.x === b.x) {
         const start = point(a.x + offset, a.y), end = point(b.x + offset, b.y), bow = start.x + lift;
         return [start, end, point(bow, a.y), point(bow, b.y)];
      }
      const start = point(a.x, a.y + offset), end = point(b.x, b.y + offset);
      if (!lift) return a.y === b.y ? [start, end] : bend(start, end);
      const dx = Math.sign(b.x - a.x) * Math.min(Math.abs(b.x - a.x) * 0.35, reach);
      const y = (lift > 0 ? Math.min(a.y, b.y) : Math.max(a.y, b.y)) - lift + offset;
      return [start, end, point(a.x + dx, y), point(b.x - dx, y)];
   });
}

/**
 * A far marriage, as a faint fallback: each stroke rises from its dot within half a lane to the middle of the row
 * gap (`side` −1 above, 1 below), runs along it and comes down within half a lane of the other dot, so it passes no
 * one's dot on either row. To another row it bends softly down to the gap beside the other dot, and comes into it
 * from that row's gap.
 */
export function marriageArc(a: Point, b: Point, rowH: number, colW: number, side: number): Span[] {
   const dir = Math.sign(b.x - a.x) || 1, down = Math.sign(b.y - a.y);
   return [-2, 2].flatMap(offset => {
      const start = point(a.x, a.y + offset), end = point(b.x, b.y + offset), y = a.y + side * rowH / 2 + offset;
      const rise = point(a.x + dir * colW / 2, y);
      if (!down) {
         const fall = point(b.x - dir * colW / 2, y);
         return [bend(start, rise, 'x'), [rise, fall] as const, bend(fall, end, 'x')];
      }
      // The two strokes keep their sides. From the row gap one soft S-bend reaches the other row's gap, never a
      // straight run up or down the tree (owner rule: no straight polylines).
      const x = b.x - dir * colW / 2 - dir * down * offset;
      const foot = point(x, b.y - down * rowH / 2 + offset);
      return [bend(start, rise, 'x'), bend(rise, foot), bend(foot, end, 'x')];
   });
}

export const linkOrder = (a: TreeLink, b: TreeLink, nodes: ReadonlyMap<string, TreeNode>): number => {
   const adjacent = ({ from, to }: TreeLink) => {
      const a = nodes.get(from)!, b = nodes.get(to)!;
      return Number(a.lane === b.lane && b.row - a.row === 1);
   };
   const short = ({ from, to }: TreeLink) => Number(linkLength(nodes.get(from)!, nodes.get(to)!) === 'short');
   return adjacent(b) - adjacent(a) || short(b) - short(a) || Number(b.lit) - Number(a.lit);
};
