import type { TreeLink, TreeNode } from './treeLayout';

/** Beyond this many generations, reserve space for a distant spouse's name. */
export const MAX_SPOUSE_ROWS = 12;

export interface Point { x: number; y: number }
export interface Box { left: number; top: number; right: number; bottom: number }
export type Segment = readonly [Point, Point];
export type Span = Segment | readonly [Point, Point, Point, Point];

/** Keep a position inside the available interval, favouring the start if it is too short. */
export const clampPosition = (value: number, start: number, end: number) => Math.max(start, Math.min(value, end));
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
   return axis === 'y'
      ? [a, b, point(a.x, a.y + reach), point(b.x, b.y - reach)]
      : [a, b, point(a.x + reach, a.y), point(b.x - reach, b.y)];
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

const samples = new WeakMap<Span, Point[]>();
/** Adjacent points form the collision chords. Store each sample only once. */
export function samplesOf(span: Span): readonly Point[] {
   if (span.length === 2) return span;
   const cached = samples.get(span);
   if (cached) return cached;
   const [a, b, c, d] = span;
   // Match the sampling resolution of the SVG census, with at least six steps per bend.
   const steps = Math.max(6, Math.ceil((Math.abs(b.x - a.x) + Math.abs(b.y - a.y)) / 4));
   const points = [a];
   for (let i = 1; i < steps; i++) {
      const t = i / steps, u = 1 - t;
      const au = u * u * u, cu = 3 * (u * u) * t, dt = 3 * u * (t * t), bt = t * t * t;
      points.push(point(au * a.x + cu * c.x + dt * d.x + bt * b.x,
         au * a.y + cu * c.y + dt * d.y + bt * b.y));
   }
   points.push(b);
   samples.set(span, points);
   return points;
}

export function hitsBox(span: Span, box: Box, pad = 0): boolean {
   const points = samplesOf(span);
   for (let i = 1; i < points.length; i++) if (cutsBox(points[i - 1], points[i], box, pad)) return true;
   return false;
}

function cutsBox(a: Point, b: Point, box: Box, pad: number): boolean {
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
   if (a.length === 2 && b.length === 2) return collinear(a[0], a[1], b[0], b[1]);
   // The cubic advances monotonically on both axes. It can only share a sampled
   // track where the chords overlap along x and y.
   if (a[0].x === a[1].x || b[0].x === b[1].x || a[0].y === a[1].y || b[0].y === b[1].y) return false;
   if (!overlaps(bounds(a), bounds(b))) return false;
   const left = samplesOf(a), right = samplesOf(b);
   const di = a[0].x < a[1].x ? 1 : -1, dj = b[0].x < b[1].x ? 1 : -1;
   let i = di > 0 ? 0 : left.length - 1, j = dj > 0 ? 0 : right.length - 1;
   while (left[i + di] && right[j + dj]) {
      if (collinear(left[i], left[i + di], right[j], right[j + dj])) return true;
      if (left[i + di].x < right[j + dj].x) i += di;
      else j += dj;
   }
   return false;
}

function collinear(a: Point, b: Point, c: Point, d: Point): boolean {
   const dx = b.x - a.x, dy = b.y - a.y;
   const cross = (p: Point) => (p.x - a.x) * dy - (p.y - a.y) * dx;
   if (Math.abs(cross(c)) > 1e-6 || Math.abs(cross(d)) > 1e-6) return false;
   const axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
   return Math.min(Math.max(a[axis], b[axis]), Math.max(c[axis], d[axis])) -
      Math.max(Math.min(a[axis], b[axis]), Math.min(c[axis], d[axis])) > 1e-6;
}

/** Index by vertical band. Routes and label placement only inspect the bands they touch. */
export class Bands<T> {
   private readonly rows = new Map<number, Array<{ box: Box; item: T; first: number }>>();
   private readonly height: number;
   constructor(height = 28) { this.height = height; }
   private range(box: Box, pad: number) {
      return [Math.floor((box.top - pad) / this.height), Math.floor((box.bottom + pad) / this.height)];
   }
   add(box: Box, item: T) {
      const [first, last] = this.range(box, 0), entry = { box, item, first };
      for (let i = first; i <= last; i++) {
         const list = this.rows.get(i);
         if (list) list.push(entry);
         else this.rows.set(i, [entry]);
      }
   }
   remove(item: T) {
      for (const [i, list] of this.rows) this.rows.set(i, list.filter(entry => entry.item !== item));
   }
   // Negative padding shrinks the exact test only, never the band lookup.
   hasSpanHitting(this: Bands<Span>, box: Box, pad = 1) {
      return this.some(box, Math.max(0, pad), span => hitsBox(span, box, pad));
   }
   hasBoxHitBy(span: Span, pad = 1, area = bounds(span)) {
      return this.some(area, Math.max(0, pad), (_, box) => hitsBox(span, box, pad));
   }
   some(box: Box, pad: number, test: (item: T, stored: Box) => boolean = () => true): boolean {
      const [first, last] = this.range(box, pad);
      for (let i = first; i <= last; i++) {
         const row = this.rows.get(i);
         if (!row) continue;
         for (const entry of row) {
            // A tall item is indexed in every band it spans. Test it only on first encounter.
            if (i !== first && entry.first < i) continue;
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

const rowCount = (a: Point, b: Point, rowH: number) => Math.max(1, Math.round((b.y - a.y) / rowH));

/**
 * The prototype's link (Genealogy.dc.html `bend`): straight down the parent's lane, one S-bend across a single
 * generation gap, then straight down into the child. `gap` 0 bends just below the parent (the child's lane is free
 * from there); the last gap is the prototype's `nearChild`, which ends in the child's dot. `head` drops straight below
 * the parent before the bend, and `tail` reaches the child's lane that far above the child: room for the names beside
 * the two dots, or for the dots next to them.
 */
export function linkBend(a: Point, b: Point, rowH: number, gap = 0, head = 0, tail = 0): Span[] {
   if (a.x === b.x || b.y <= a.y) return [bend(a, b)];
   const rows = rowCount(a, b, rowH), g = clampPosition(gap, 0, rows - 1);
   let top = a.y + g * rowH + (g ? 2 : head);
   let bottom = g === rows - 1 ? b.y - tail : a.y + (g + 1) * rowH - 4;
   if (bottom - top < rowH / 2) [top, bottom] = [a.y, b.y];
   const start = top > a.y ? point(a.x, top) : a, end = bottom < b.y ? point(b.x, bottom) : b;
   return [...start !== a ? [[a, start] as const] : [], bend(start, end), ...end !== b ? [[end, b] as const] : []];
}

/** The gaps a link may bend in, in order of preference: below the parent, above the child, then those between. */
export function linkGaps(a: Point, b: Point, rowH: number): number[] {
   const rows = rowCount(a, b, rowH);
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
      if (!lift) return bend(start, end);
      const dx = Math.sign(b.x - a.x) * Math.min(Math.abs(b.x - a.x) * 0.35, reach);
      const y = (lift > 0 ? Math.min(a.y, b.y) : Math.max(a.y, b.y)) - lift + offset;
      return [start, end, point(a.x + dx, y), point(b.x - dx, y)];
   });
}

/** Travel along a row gap, then change generations within a single lane gap.
 * Keep horizontal tangents and offset the two marriage strokes on both axes. */
export function marriageArc(a: Point, b: Point, rowH: number, colW: number, side: number, detour = false): Span[] {
   const dir = Math.sign(b.x - a.x) || 1, down = Math.sign(b.y - a.y);
   return [-2, 2].flatMap(offset => {
      const start = point(a.x, a.y + offset), end = point(b.x, b.y + offset);
      const y = start.y + side * rowH / 2;
      const gap = b.x - dir * (colW / 2 + down * offset);
      const rise = point(a.x + dir * colW / 2, y);
      if (!down) return bends([start, rise, point(gap, y), end], 'x');
      // Keep the entire turn in the gap beside the partner. A single curve
      // across several lanes can cut through unrelated people between rows.
      const run = dir * colW / 8;
      const turn = point(gap - run, y), foot = point(gap + run, end.y - down * rowH / 2);
      const approach = () => bends([start, ...Math.abs(b.x - a.x) > colW ? [rise] : [], turn], 'x');
      // Keep the corner radius independent of the number of generations crossed.
      // One cubic for a tall turn would flatten both corners against the vertical.
      if (Math.abs(foot.y - y) <= rowH) return [...approach(), ...bends([turn, foot, end], 'x')];
      const radius = down * rowH / 2;
      const top = point(gap - run / 4, y + radius), bottom = point(gap + run / 4, foot.y - radius);
      // For a group just below the first partner, take the neighbouring
      // lane only past that label, then return to the original gap.
      let before: Span[];
      // Swap the stroke offsets on the return to keep the outer stroke outside.
      // Its quarter-row turn must end before the bottom of the lane.
      const back = a.y + down * rowH * 1.53 - offset;
      if (detour && down * (bottom.y - back) > rowH / 4) {
         const x = a.x + dir * (colW * 0.84 - down * offset);
         const outer = point(x, start.y), shoulder = point(x, y), corner = point(x, back);
         // Ease out of the horizontal return and enter the long bend vertically.
         // Enter the lane nearer the first partner, away from the names that end
         // in the partner's half of the gap. A fifth of the run is as far as the
         // lane can go and still pass beside that partner's group of children.
         const lane = top.x - run / 5;
         const returning = point(lane + run, back), join = point(lane, back + radius / 2);
         before = [[start, outer, shoulder, shoulder], [outer, returning, corner, corner],
            [returning, join, point(lane + run / 3, back), point(lane, back + radius / 6)], bend(join, bottom)];
      } else {
         before = approach();
         before.push([turn, top, point(gap - run / 3, y), point(top.x, y + radius / 3)], bend(top, bottom));
      }
      return [...before,
         [bottom, foot, point(bottom.x, foot.y - radius / 3), point(gap + run / 3, foot.y)],
         bend(foot, end, 'x')];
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
