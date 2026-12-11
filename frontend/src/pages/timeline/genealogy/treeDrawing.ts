import { bisector } from 'd3-array';
import { txt } from '../../../timeline/format/text';
import { textWidth } from '../../../timeline/scale/packing';
import type { Locale } from '../../../i18n';
import type { TreeLayout, TreeLink, TreeNode } from './treeLayout';
import { Bands, bends, bounds, chords, hitsBox, inLinkRange, linkBend, linkGaps, linkLength, linkOrder, marriageLines, overlaps, path, point,
   sharesTrack, turn, type Box, type Point, type Span } from './treeTracks';

export type MeasureName = (text: string, px: number, bold: boolean, italic?: boolean) => { width: number; height: number };

interface Label extends Box { name: string; x: number; y: number; anchor: 'start' | 'end'; leader?: string }
interface Ink { lit: boolean; dash: string }
interface Stroke extends Ink {
   id: string; d: string; from: string; to?: string; routed?: boolean; faint?: boolean; preview?: boolean;
}
interface Stub extends Ink {
   id: string; label: Label; d: string; node: TreeNode; peer: TreeNode; link?: TreeLink;
   length: ReturnType<typeof linkLength>;
}
const directDash = (link: TreeLink) => link.via === 'ancestor' || link.hiddenCount > 0 ?
   (link.kind === 'legal' ? '1 3' : '5 3') : link.dash;
const firstRow = bisector(([y]: [number, TreeNode[]]) => y).left;
const firstDot = bisector((n: TreeNode) => n.x).left;

export function drawTree(layout: TreeLayout, index: ReadonlyMap<string, TreeNode>, target: TreeNode, locale: Locale,
   viewport: Box, coverage: Box, k: number, phone: boolean, measure?: MeasureName) {
   const font = phone && k > 0.2 ? 11 / k : Math.max(11, 8.5 / k);
   const stubFont = font * 0.85;
   const declutter = phone && layout.rowH * k < 13.2;
   const overview = !phone && k < 0.6;
   const subpixelRows = layout.rowH * k < 1;
   const pillHeight = declutter ? 14 : Math.min(16, Math.max(14, font + 2));
   const pillOffset = declutter ? layout.rowH / 2 :
      Math.max(layout.rowH / 2, pillHeight / 2 + font * 0.6 + 0.25);
   const canStub = k >= 0.6 && stubFont * k >= 9;
   const inView = (b: Box) => overlaps(coverage, b);
   const inBox = (b: Box) => b.left >= viewport.left + 2 / k && b.right <= viewport.right - 2 / k &&
      b.top >= viewport.top && b.bottom <= viewport.bottom;
   const seen = (n: Point) => n.x >= viewport.left && n.x <= viewport.right && n.y >= viewport.top && n.y <= viewport.bottom;
   const dotBox = (n: Point, rx: number, ry = rx): Box =>
      ({ left: n.x - rx, top: n.y - ry, right: n.x + rx, bottom: n.y + ry });
   const visible = new Set(layout.nodes.filter(n => inView(dotBox(n, 10))).map(n => n.id));
   const pairs = layout.spouses.filter(({ a, b }) => inView(bounds([index.get(a)!, index.get(b)!])) ||
      visible.has(a) || visible.has(b)).sort((a, b) =>
      Number(b.a === target.id || b.b === target.id) - Number(a.a === target.id || a.b === target.id));
   const married = new Set(pairs.flatMap(pair => [pair.a, pair.b]));
   const dots = new Bands<TreeNode>(), pillDots = new Bands<string>(), names = new Bands<Label>(), markers = new Bands<string>();
   // Every drawn span, for shared-track checks; then the ones names must avoid (pill stems, leaders, stubs) and the
   // family lines, which a name avoids when it can and otherwise covers with its halo.
   const tracks = new Bands<Span>(), fixed = new Bands<Span>(), lines = new Bands<Span>();
   const dotsByY = new Map<number, TreeNode[]>();
   // The full index also protects against dots just beyond the culled drawing.
   for (const n of layout.nodes) {
      dots.add(dotBox(n, 10), n);
      pillDots.add(dotBox(n, married.has(n.id) ? 8 : 6, 6), n.id);
      const row = dotsByY.get(n.y);
      if (row) row.push(n);
      else dotsByY.set(n.y, [n]);
   }
   const rows = [...dotsByY].sort(([a], [b]) => a - b);
   for (const [, dots] of rows) dots.sort((a, b) => a.x - b.x);
   function clearsDots(s: Span, a: string, b?: string) {
      const radius = 10.25;
      // Each chord inspects only the dots alongside it, so a long bend stays cheap.
      for (const chord of chords(s)) {
         const area = bounds(chord);
         for (let i = firstRow(rows, area.top - radius); i < rows.length && rows[i][0] <= area.bottom + radius; i++) {
            const [, row] = rows[i];
            for (let j = firstDot(row, area.left - radius); j < row.length && row[j].x <= area.right + radius; j++) {
               const n = row[j];
               if (n.id !== a && n.id !== b && hitsBox(chord, dotBox(n, radius))) return false;
            }
         }
      }
      return true;
   }
   const clear = (s: Span, a: string, b?: string, pill?: string) => {
      const area = bounds(s);
      return clearsDots(s, a, b) &&
         !names.some(area, 1, (_, box) => hitsBox(s, box, 1)) &&
         !markers.some(area, 1, (id, box) => hitsBox(s, box, id === pill ? 0 : 1)) &&
         !tracks.some(area, 1, other => sharesTrack(s, other));
   };
   const reserve = (route: Span[], kind = fixed) => route.forEach(s => {
      const box = bounds(s);
      tracks.add(box, s);
      kind.add(box, s);
   });
   const links: Stroke[] = [], spouses: Stroke[] = [];
   const pillPlacements = new Map<string, { box: Box; entry: Point; d: string }>();
   const incoming = new Map<string, TreeLink[]>();
   for (const link of layout.links) {
      const list = incoming.get(link.to);
      if (list) list.push(link);
      else incoming.set(link.to, [link]);
   }
   const pills = overview ? [] : layout.pills.flatMap(p => {
      const child = index.get(p.child)!;
      // Preserve the established anchors, including the chain of side markers. When wider
      // zoom-specific boxes no longer fit, move the pill together with its own local stem.
      const w = declutter ? p.w : Math.max(p.w, textWidth(p.label, font) + 10);
      const y = p.y + layout.rowH / 2 - pillOffset, top = y - pillHeight / 2;
      const left = p.side ? Math.min(child.x - 10, (p.after ? pillPlacements.get(p.after.id)?.box.left ?? Infinity : Infinity) - 4) - w
         : child.x - w / 2;
      if (!inView({ left: Math.min(left, coverage.right), right: Math.max(left + w, child.x),
         top: Math.min(top, child.y), bottom: Math.max(top + pillHeight, child.y) }) && !visible.has(child.id)) return [];
      function placement(dx: number, dy: number) {
         const box = { left: left + dx, right: left + dx + w, top: top + dy, bottom: top + dy + pillHeight };
         if (markers.some(box, 3, () => true) || pillDots.some(box, 0, () => true) ||
            tracks.some(box, 1, s => hitsBox(s, box, 1))) return;
         const centre = (box.left + box.right) / 2;
         for (const exitX of [Math.min(box.right - 4, Math.max(box.left + 4, child.x)), centre, box.left + 4]) {
            const exit = point(exitX, box.bottom);
            const stem = bends([exit, child]);
            if (stem.every(s => !hitsBox(s, box) && clear(s, child.id))) {
               return { box, stem, entry: point(p.side ? exitX : centre, box.top) };
            }
         }
      }
      let place = placement(0, 0);
      // A finite set of nearby row gaps first, then an outward horizontal scan.
      for (let step = 1; !place && step <= 16; step++) {
         for (const direction of p.side ? [-1, 1] : [1, -1]) {
            place = placement(direction * step * 6, 0) ?? placement(direction * step * 6, 3) ??
               placement(direction * step * 6, -3);
            if (place) break;
         }
      }
      if (!place) {
         // The control remains visible even in a dense/cyclic pedigree with no local exit.
         // Move it into a free cell rather than silently dropping it.
         let box = { left, right: left + w, top, bottom: top + pillHeight };
         while (markers.some(box, 3, () => true) || pillDots.some(box, 0, () => true) || tracks.some(box, 1, s => hitsBox(s, box, 1))) {
            box = { ...box, left: box.left + 8, right: box.right + 8 };
         }
         place = { box, stem: [], entry: point((box.left + box.right) / 2, box.top) };
      }
      const relevant = incoming.get(p.child)?.filter(l => (p.parents ?? [p.parent]).includes(l.from) &&
         (p.kind !== 'gap' || l.via === 'ancestor')) ?? [];
      const ink = { lit: relevant.some(l => l.lit), dash: p.dash };
      const { box, stem, entry } = place;
      const d = path(stem);
      pillPlacements.set(p.id, { box, entry, d });
      markers.add(box, p.id);
      reserve(stem);
      if (d) links.push({ id: p.id, d, ...ink, from: p.parent, to: p.child });
      return [{ p, box, left: box.left, w, y: (box.top + box.bottom) / 2 }];
   });
   const pillForChild = new Map<string, typeof pills>();
   for (const item of pills) {
      const list = pillForChild.get(item.p.child);
      if (list) list.push(item);
      else pillForChild.set(item.p.child, [item]);
   }
   // Marriages (prototype rule): on one row and at most two lanes apart, a double gold line, arched over a person
   // between them. Any other couple gets named stubs, or a faint arc, once the names are placed.
   const cells = new Set(layout.nodes.map(n => n.row + ':' + n.lane));
   const marriageFallbacks: Array<{ from: TreeNode; to: TreeNode; stroke: Omit<Stroke, 'd'> }> = [];
   for (const { a, b } of pairs) {
      const from = index.get(a)!, to = index.get(b)!, lanes = Math.abs(to.lane - from.lane);
      const stroke = { id: a + '/' + b, from: a, to: b, lit: from.lit && to.lit, dash: '' };
      if (from.row !== to.row || lanes > 2) {
         marriageFallbacks.push({ from, to, stroke });
         continue;
      }
      const over = lanes === 2 && cells.has(from.row + ':' + (Math.min(from.lane, to.lane) + 1));
      const route = marriageLines(from, to, over ? layout.rowH * 0.62 : 0, layout.colW * 0.35);
      reserve(route, lines);
      spouses.push({ ...stroke, d: path(route) });
   }

   // Parent links (prototype `bend`): straight down the parent's lane, one S-bend across one generation gap, straight
   // down into the child. The gap is the only choice: below the parent first (where a branch's own lane starts), then
   // above the child. No route ever detours around a name or a pill; a link that would cross another person's dot or
   // run along another line is shown by its pill or by named stubs instead.
   const undrawn: TreeLink[] = [];
   const edgeRoutes = new Map<TreeLink, Span[]>();
   const usedPills = new Set<string>();
   const painted = new Set<string>();
   function cost(route: Span[], a: string, b: string) {
      let total = 0;
      for (const s of route) {
         if (!clearsDots(s, a, b)) total += 1000;
         // Below a pixel per generation shared runs and pills cannot be told apart.
         if (subpixelRows) continue;
         const area = bounds(s);
         if (tracks.some(area, 1, other => sharesTrack(s, other))) total += 100;
         if (markers.some(area, 1, (_, box) => hitsBox(s, box, 1))) total += 1;
      }
      return total;
   }
   for (const link of [...layout.links].sort((a, b) => linkOrder(a, b, index))) {
      const a = index.get(link.from)!, b = index.get(link.to)!;
      if (!visible.has(a.id) && !visible.has(b.id) && !inView(bounds([a, b]))) continue;
      const matching = pillForChild.get(b.id)?.filter(({ p }) => (p.parents ?? [p.parent]).includes(a.id) &&
         (p.kind !== 'gap' || link.via === 'ancestor'));
      const own = matching?.find(({ p }) => p.kind !== 'hidden' || link.hiddenCount > 0);
      const marker = own && pillPlacements.get(own.p.id);
      // A detached or out-of-box marker alone cannot stand in for a visible relationship.
      const hasPill = matching?.some(({ p, box }) => inBox(box) && !!pillPlacements.get(p.id)?.d);
      const key = [a.id, b.id, link.kind, link.via, own?.p.id ?? link.hiddenCount].join('/');
      if (painted.has(key)) continue;
      painted.add(key);
      // A pill in the child's lane sits on the link: the line runs into its top, its stem on into the child.
      // A side pill keeps its own stem and names the far parent itself; only a short or highlighted link also
      // runs dot to dot beside it (no long line across the tree for each hidden run).
      // (A child in the box whose pill is cut off by its edge gets a named stub instead.)
      const inline = own && !own.p.side && marker?.d && (inBox(marker.box) || !seen(b)) ? own.p.id : undefined;
      if (inline && usedPills.has(inline)) {
         if (!hasPill) undrawn.push(link);
         continue;
      }
      if (hasPill && !inline && !link.lit && linkLength(a, b) !== 'short') continue;
      // A long link gets named stubs (or its pill stands for it).
      if (!inLinkRange(a, b)) {
         if (!hasPill) undrawn.push(link);
         continue;
      }
      const end = inline ? marker!.entry : b;
      let best: Span[] | undefined, low = Infinity;
      // Names sit to the right of the dots. A bend into the next lane first leaves them room: it drops below a parent
      // before turning right, and reaches the child's lane above a child it comes to from the right. A wider bend
      // keeps the whole gap (or it would flatten into a rail), and takes that room only to pass a neighbour's dot.
      const right = end.x > a.x, room = font * 0.65 + 2 / k, near: Array<[number, number]> = [[right ? room : 0, right ? 0 : room], [0, 0]];
      const rooms = subpixelRows ? [[0, 0]] : Math.abs(end.x - a.x) <= layout.colW * 1.01 ? near :
         [[0, 0], [room, 0], [0, room], [room, room]];
      search: for (const gap of subpixelRows ? [0] : linkGaps(a, end, layout.rowH)) for (const [head, tail] of rooms) {
         const route = linkBend(a, end, layout.rowH, gap, head, tail), score = cost(route, a.id, b.id);
         if (score < low) [best, low] = [route, score];
         if (!low) break search;
      }
      if (low >= 100) {
         if (!hasPill) undrawn.push(link);
         continue;
      }
      // A link to someone outside the box gets named stubs too; where they do not fit, this bend is drawn.
      if (!inline && canStub && seen(a) !== seen(b)) {
         edgeRoutes.set(link, best!);
         for (const s of best!) tracks.add(bounds(s), s);
         if (!hasPill) undrawn.push(link);
         continue;
      }
      if (inline) usedPills.add(inline);
      reserve(best!, lines);
      links.push({ ...inline ? link : { ...link, dash: directDash(link) }, id: `link/${links.length}`, d: path(best!),
         routed: a.x !== end.x || !!inline });
   }
   // Leave the continuation side open when a highlighted relationship points
   // across the tree to an offscreen person. The dot still gets its own name first.
   const preferLeft = new Set<string>(), preferRight = new Set<string>();
   for (const { a, b } of pairs) {
      const left = index.get(a)!, right = index.get(b)!;
      if (left.row !== right.row || right.lane - left.lane < 1 || right.lane - left.lane > 2) continue;
      if (!preferRight.has(a)) preferLeft.add(a);
      if (!preferLeft.has(b)) preferRight.add(b);
   }
   if (k >= 0.6) for (const link of layout.links) {
      if (!link.lit) continue;
      const a = index.get(link.from)!, b = index.get(link.to)!;
      if (linkLength(a, b) !== 'long') continue;
      const [left, right] = a.lane < b.lane ? [a, b] : [b, a];
      if (left.lane < right.lane && seen(left) && !seen(right) && !preferRight.has(left.id)) preferLeft.add(left.id);
   }
   const labels = new Map<string, Label>();
   const labelMetrics = new Map<string, { width: number; height: number }>();
   function labelBox(name: string, x: number, y: number, anchor: Label['anchor'], bold: boolean, px = font, italic = false): Label {
      const key = `${px}/${Number(bold)}${Number(italic)}/${name}`;
      let metric = labelMetrics.get(key);
      if (!metric) {
         metric = measure?.(name, px, bold, italic) ?? { width: textWidth(name, px, bold ? 650 : 400), height: 0 };
         labelMetrics.set(key, metric);
      }
      const w = metric.width + 1 / k, half = Math.max(px * 0.65, metric.height / 2 + 0.5 / k);
      // SVG glyphs can overhang the anchor itself (especially at fit scale).
      return { name, x, y, anchor, left: anchor === 'end' ? x - w : x - 1 / k, right: anchor === 'end' ? x + 1 / k : x + w,
         top: y - half, bottom: y + half };
   }
   // A name stays off the family lines while it can (k ≥ 0.6); after that its halo covers them. Between two rows of
   // pills it may touch their edges: its box is the full line height, taller than the glyphs.
   let overLines = k < 0.6, touchPills = false;
   const pillGap = (b: Box): Box => touchPills ? { ...b, top: b.top + 1.5 / k, bottom: b.bottom - 1.5 / k } : b;
   const freeName = (b: Label, namePad = 2 / k) => !names.some(b, namePad, () => true) &&
      !markers.some(pillGap(b), touchPills ? 0 : 1 / k, () => true) &&
      !fixed.some(b, 1, s => hitsBox(s, b, 1)) && (overLines || !lines.some(b, 1, s => hitsBox(s, b, 1)));
   const lit = layout.nodes.filter(n => n.lit);
   const ends = layout.ends?.map(id => index.get(id)) ?? [
      lit.reduce<TreeNode | undefined>((a, n) => !a || n.row < a.row ? n : a, undefined),
      lit.reduce<TreeNode | undefined>((a, n) => !a || n.row > a.row ? n : a, undefined),
   ];
   const priority = new Set([target, ...ends]);
   const distance = (n: TreeNode) => Math.abs(n.row - target.row);
   const nearbyBranch = (n: TreeNode) => distance(n) <= 8 && (n.person.children.length > 1 || n.person.importance === 'major');
   const sideParent = (n: TreeNode) => Number(n.person.sex === 'female' && n.person.importance !== 'major');
   const directFamily = new Set(layout.links.filter(l => l.lit && (l.from === target.id || l.to === target.id))
      .map(l => l.from === target.id ? l.to : l.from));
   // Fit scale has room for only part of the highlight. Give nearby branches
   // and the selected person's immediate family first claim on that space.
   if (k < 0.6) lit.sort((a, b) =>
      Number(directFamily.has(b.id)) - Number(directFamily.has(a.id)) ||
      (layout.ends ? 0 : sideParent(a) - sideParent(b) ||
         Number(nearbyBranch(b)) - Number(nearbyBranch(a)) ||
         Number(b.person.children.length > 1) - Number(a.person.children.length > 1) ||
         (nearbyBranch(a) && nearbyBranch(b) ? txt(b.person.name, locale).length - txt(a.person.name, locale).length : 0)) ||
      distance(a) - distance(b));
   const order = new Set([...priority, ...lit, ...layout.nodes]);
   // Measure to the name's centreline. At fit scale the text can be taller
   // than a generation gap, even when it is aligned with the right row.
   const nameDistance = (b: Label, n: Point) =>
      Math.hypot(Math.max((b.anchor === 'start' ? b.x : b.left) - n.x, 0,
         n.x - (b.anchor === 'end' ? b.x : b.right)), n.y - b.y);
   function ownsName(n: TreeNode, b: Label, sideGutter = k >= 0.6) {
      if (sideGutter && b.right <= n.x && dots.some({ ...b, left: b.left - 60 / k, right: n.x, top: n.y - 1, bottom: n.y + 1 },
         0, other => other !== n && other.row === n.row && other.x < n.x && other.x >= b.left - 60 / k)) return false;
      const nearest = nameDistance(b, n);
      const margin = (k < 0.6 ? 0.005 : 0.04) / k;
      return !dots.some(b, nearest + margin, other => other !== n && nameDistance(b, other) < nearest + margin);
   }
   function labelWithLeader(n: TreeNode, variants: string[]): Label | undefined {
      // Use the row gap until the leader reaches space for the label. This
      // gives a boxed-in highlight an explicit attachment at whole-tree scale.
      for (const gap of [20, 36, 52, 68, 84, 108, 132, 156, 180]) for (const side of [-1, 1]) {
         for (const dy of [0, -1, 1, -2, 2, -3, 3]) {
            const label = labelBox(variants.at(-1)!, n.x + side * gap / k, n.y + dy * font,
               side < 0 ? 'end' : 'start', n.lit);
            if (!inBox(label) || !freeName(label) || dots.some(label, 0, () => true)) continue;
            const tip = point(label.x - side * 3 / k, label.y);
            function attach(route: Span[]) {
               if (!route.every(s => clear(s, n.id))) return;
               reserve(route);
               return { ...label, leader: path(route) };
            }
            for (const row of [-1, 1]) {
               const y = n.y + row * layout.rowH / 2;
               const shoulder = point(n.x + side * 12, y), across = point(tip.x - side * 10 / k, y);
               const placed = attach([turn(n, shoulder, 'y'), ...bends([shoulder, across, tip], 'x')]);
               if (placed) return placed;
            }
            const rise = Math.sign(tip.y - n.y);
            if (Math.abs(tip.y - n.y) <= layout.rowH) continue;
            // Where a pill blocks the row gap, follow an inter-lane gutter
            // until there is vertical space to turn towards the label.
            for (const fraction of [0.2, 0.35, 0.5, 0.65, 0.8]) {
               const x = n.x + side * layout.colW * fraction;
               const shoulder = point(x, n.y + rise * layout.rowH / 2);
               const corner = point(x, tip.y - rise * 7), across = point(x + side * 12, tip.y);
               if ((tip.x - across.x) * side <= 0) continue;
               const placed = attach([...bends([n, shoulder, corner]), turn(corner, across, 'y'), [across, tip]]);
               if (placed) return placed;
            }
         }
      }
   }
   let overviewMisses = 0;
   const overviewDeadline = k < 0.6 ? performance.now() + 25 : Infinity;
   for (const n of order) {
      if (!n || !inView(dotBox(n, layout.colW, layout.rowH))) continue;
      const essential = priority.has(n), isSeen = seen(n);
      if (k < 0.6 && !n.lit && !essential) continue;
      // Keep trying each name on its own row after the extra search runs out
      // of time or hits a run of misses. Priority names get the full search.
      const search = k >= 0.6 || essential || !subpixelRows && overviewMisses < 40 && performance.now() < overviewDeadline;
      const full = txt(n.person.name, locale), short = txt(n.person.short, locale);
      const bare = full.replace(/ \([^()]+\)$/, '');
      const variants = [...new Set([full, short || bare].filter(Boolean))];
      const dx = n === target && k >= 0.6 ? Math.max(12, 12 / k) : 11;
      const sides = preferLeft.has(n.id) ? [true, false] : [false, true];
      const choices = (y: number) => sides.flatMap(left => variants.map(name =>
         labelBox(name, n.x + (left ? -dx : dx), y, left ? 'end' : 'start', n.lit)));
      const free = (b: Label, sideGutter = k >= 0.6) =>
         freeName(b, (k < 0.6 ? 0.75 : 2) / k) && !dots.some(b, 0, other => other !== n) && ownsName(n, b, sideGutter);
      const near = choices(n.y);
      overLines = k < 0.6;
      let label = near.find(b => inBox(b) && free(b));
      if (!overLines) {
         overLines = true;
         label ??= near.find(b => inBox(b) && free(b));
         touchPills = true;
         label ??= near.find(b => inBox(b) && free(b));
         touchPills = false;
      }
      if (!label && search && k < 0.6 && isSeen) {
         // Stagger overview names into the side gutter on the same row. This
         // keeps their dot association even when generations are very close.
         for (let gap = 4; gap <= 112 && !label; gap += 2) {
            label = variants.map(name => labelBox(name, n.x - gap / k, n.y, 'end', n.lit))
               .find(b => inBox(b) && free(b));
         }
      }
      if (!label && search && isSeen) {
         // Let a name slide around a pill or around the viewport edge.
         // Every fallback still uses the same collision checks.
         const nudged = near.flatMap(b => {
            const offsets: number[] = [];
            markers.some(b, 1 / k, (_, box) => {
               offsets.push(b.anchor === 'end' ? box.left - 2 / k : box.right + 2 / k);
               return false;
            });
            return offsets.map(x => labelBox(b.name, x, b.y, b.anchor, n.lit));
         });
         label = nudged.find(b => Math.abs(b.x - n.x) < layout.colW / 2 && inBox(b) && free(b));
      }
      if (!label && search && (essential || n.lit) && isSeen) {
         const moved = near.map(b => {
            const left = Math.max(viewport.left + 2 / k, Math.min(b.left, viewport.right - 2 / k - (b.right - b.left)));
            return labelBox(b.name, b.x + left - b.left, b.y, b.anchor, n.lit);
         });
         const noOwnDot = (b: Label) => !overlaps(b, dotBox(n, n === target ? 10 : 5));
         label = moved.find(b => inBox(b) && noOwnDot(b) && free(b));
         if (!label) {
            for (const offset of [-0.5, 0.5, -0.85, 0.85]) {
               label = choices(n.y + offset * font).find(b => inBox(b) && noOwnDot(b) && free(b));
               if (label) break;
            }
         }
         if (!label && essential) {
            // At fit scale several rows can sit inside a single screen-space name.
            // Look beyond the immediate dot band for the selection and the line ends.
            const name = variants.at(-1)!;
            outer: for (let ring = 1; ring <= 8; ring++) {
               for (let dx = -ring; dx <= ring; dx++) for (let dy = -ring; dy <= ring; dy++) {
                  if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
                  const candidate = labelBox(name, n.x + dx * font, n.y + dy * font,
                     dx < 0 ? 'end' : 'start', n.lit);
                  if (inBox(candidate) && noOwnDot(candidate) && free(candidate)) {
                     label = candidate;
                     break outer;
                  }
               }
            }
         }
      }
      if (!label && search && k < 0.6 && isSeen && (essential || directFamily.has(n.id) || n.lit && nearbyBranch(n))) {
         label = labelWithLeader(n, variants);
      }
      if (!label && isSeen && k >= 0.6) {
         // The row may be blocked on both sides by pills or neighbouring names.
         // Keep the shortest label close to the dot and retry on either side.
         const name = variants.at(-1)!;
         for (const dy of [4, -4, 7, -7, 10, -10]) {
            label = sides.map(left => labelBox(name, n.x + (left ? -dx : dx), n.y + dy,
               left ? 'end' : 'start', n.lit)).find(b => inBox(b) && free(b));
            if (label) break;
         }
         if (!label && n.lit) label = near.find(b => inBox(b) && free(b, false));
      }
      if (!label && !isSeen) label = near.find(b => inView(b) && free(b));
      if (k < 0.6 && !essential && isSeen && search) overviewMisses = label ? 0 : overviewMisses + 1;
      if (!label) continue;
      labels.set(n.id, label);
      names.add(label, label);
   }
   overLines = k < 0.6;
   const stubs: Stub[] = [];
   const reservedNameSlots = new Bands<string>();
   const offscreenPeers = new Map<string, Set<string>>();
   const offscreenOrigin = new Map<TreeLink, string>();
   if (canStub) for (const link of undrawn) {
      const a = index.get(link.from)!, b = index.get(link.to)!;
      if (seen(a) === seen(b)) continue;
      const [n, peer] = seen(a) ? [a, b] : [b, a];
      const peers = offscreenPeers.get(n.id) ?? new Set<string>();
      peers.add(peer.id);
      offscreenPeers.set(n.id, peers);
      offscreenOrigin.set(link, n.id);
   }
   if ((undrawn.length || marriageFallbacks.length) && canStub) for (const n of layout.nodes) {
      reservedNameSlots.add({ left: n.x + 8, right: n.x + 60, top: n.y - font / 2, bottom: n.y + font / 2 }, n.id);
   }
   function placeStub(n: TreeNode, peer: TreeNode, lit: boolean, marriage: boolean, other?: { label: Label; stem: Span[] }) {
      const dx = Math.sign(peer.lane - n.lane), rowDir = Math.sign(peer.row - n.row), dy = rowDir || -1;
      const offscreen = !seen(peer);
      const arrow = marriage && !rowDir ? dx < 0 ? '←' : '→' :
         dy < 0 ? dx < 0 ? '↖' : dx > 0 ? '↗' : '↑' : dx < 0 ? '↙' : dx > 0 ? '↘' : '↓';
      const full = txt(peer.person.name, locale);
      const short = txt(peer.person.short, locale) || full.replace(/ \([^()]+\)$/, '');
      const offsets = dx ? [[Math.sqrt(527), 7], [Math.sqrt(407), 13], [Math.sqrt(215), 19],
         [30, 7], [16, 10], [12, 14], [10, 21], [27, 16], [24, 21],
         // Bend just past a pill above the dot before heading further up.
         [27, 14, 18, 5], [30, 15, 21, 5], [33, 16, 24, 5]] : [[0, 16], [0, 22], [0, 24]];
      // When the continuation is off screen the text can sit on either side
      // of the dot. Its arrow still points toward the actual destination.
      const directions = [[dx, dy], ...marriage || offscreen ? [[dx, -dy], [-dx, dy], [-dx, -dy]] : []];
      function attempt(name: string, way: number, riseDir: number, [run, rise, bendX, bendY]: number[]) {
         const tip = point(n.x + way * run, n.y + riseDir * rise);
         const stem = bends(bendX ? [n, point(n.x + way * bendX, n.y + riseDir * bendY), tip] : [n, tip], bendX && bendY <= 0 ? 'x' : 'y');
         if (stem.some(s => !seen(s[0]) || !seen(s[1]) || !clear(s, n.id))) return;
         for (const side of way ? [way] : [1, -1]) {
            const copy = marriage ? `= ${name} ${arrow}` : `${arrow} ${name}`;
            const label = labelBox(copy, tip.x + side * 3 / k, tip.y, side < 0 ? 'end' : 'start', lit, stubFont, true);
            if (!inBox(label) || !freeName(label, 0.25 / k) || reservedNameSlots.some(label, 0, id => !labels.has(id)) ||
               dots.some(label, 1 / k, () => true) || stem.some(s => hitsBox(s, label, 1)) ||
               other && (overlaps(label, other.label, 0.25 / k) || other.stem.some(s => hitsBox(s, label, 1)) ||
                  stem.some(s => hitsBox(s, other.label, 1) || other.stem.some(t => sharesTrack(s, t))))) continue;
            return { label, stem, node: n, peer };
         }
      }
      for (const name of new Set([short || full, full])) {
         if (!name) continue;
         for (const [way, riseDir] of directions) for (const [run, rise, bendX, bendY] of [
            ...offsets, ...way && offscreen ? [[18, 0], [25, 3], [36, 5], [39, 10], [35, 18], [45, 23],
               [49, 3], [64, 0], [64, 6], [64, 12], [64, 18], [64, 24]] : [],
         ]) {
            const stub = attempt(name, way, riseDir, [run, rise, bendX, bendY]);
            if (stub) return stub;
         }
      }
      if (!marriage && offscreen && (offscreenPeers.get(n.id)?.size ?? 0) > 1 && (short || full)) {
         // A fan of off-screen relationships can need more than the first
         // row gap. Fan into a nearby gutter with distinct, checked leads.
         for (const run of [78, 105, 127, 150, 172]) for (const rise of [8, 20, 32, 44, 56, 68, 80]) {
            for (const way of [dx || 1, -(dx || 1)]) for (const riseDir of [dy, -dy]) {
               for (const [bendX, bendY] of [[0, 0], [34, 4], [55, 3], [68, 0], [75, 2], [84, 1], [92, 3],
                  [100, 4], [97, -2], [93, 1], [108, 2], [110, -1], [116, 5]]) {
                  if (bendX >= run) continue;
                  const stub = attempt(short || full, way, riseDir, [run, rise, bendX, bendY]);
                  if (stub) return stub;
               }
            }
         }
      }
   }
   function drawStubs(a: TreeNode, b: TreeNode, lit: boolean, link?: TreeLink) {
      const aSeen = seen(a), bSeen = seen(b);
      const end = bSeen ? placeStub(b, a, lit, !link) : undefined;
      const start = aSeen ? placeStub(a, b, lit, !link, end) : undefined;
      // Never replace a two-in-box relationship with a stub at just one end.
      if (aSeen && !start || bSeen && !end || !start && !end) return false;
      for (const stub of [end, start]) {
         if (!stub) continue;
         const { label, stem, node, peer } = stub;
         reserve(stem);
         names.add(label, label);
         stubs.push({ id: (link ? 'parent/' : 'spouse/') + node.id + '/' + peer.id,
            label, d: path(stem), node, peer, link, lit, dash: '3 2', length: linkLength(a, b) });
      }
      return true;
   }
   const atTarget = (link: TreeLink) => link.from === target.id || link.to === target.id;
   const bundleSize = (link: TreeLink) => offscreenPeers.get(offscreenOrigin.get(link) ?? '')?.size ?? 0;
   undrawn.sort((a, b) => Number(b.lit) - Number(a.lit) || bundleSize(b) - bundleSize(a));
   const stubPairs = new Set<string>();
   function drawParentFallback(link: TreeLink) {
      const a = index.get(link.from)!, b = index.get(link.to)!;
      const aSeen = seen(a), bSeen = seen(b), length = linkLength(a, b);
      const id = a.id + '/' + b.id;
      if (stubPairs.has(id)) return;
      // Faint ink may pass behind names and pills; it takes the gap that misses other people's dots when one does.
      const options = linkGaps(a, b, layout.rowH).slice(0, 2).map(gap => linkBend(a, b, layout.rowH, gap));
      // Below a pixel per generation the choice cannot be seen.
      const route = edgeRoutes.get(link) ??
         (subpixelRows ? options[0] : options.find(lines => lines.every(s => clearsDots(s, a.id, b.id))) ?? options[0]);
      const faint = { ...link, id: `link/${links.length}`, dash: directDash(link), d: path(route), faint: true };
      const stubbed = canStub && (aSeen !== bSeen || length === 'long') && drawStubs(a, b, link.lit, link);
      if (stubbed) stubPairs.add(id);
      else if (edgeRoutes.has(link)) {
         links.push({ ...faint, faint: undefined, routed: a.x !== b.x });
         return;
      }
      // Stale stub text is hidden during a drag or pinch. Keep the link visible. A long link between two people
      // outside the box tells nothing about either: it shows only while the tree is dragged.
      links.push(stubbed || !aSeen && !bSeen && length === 'long' ? { ...faint, preview: true } : faint);
   }
   undrawn.filter(atTarget).forEach(drawParentFallback);
   for (const { from, to, stroke } of marriageFallbacks) {
      const stubbed = canStub && drawStubs(from, to, stroke.lit);
      // A faint arc that clears every other person's dot: along the row gap above or below, or bowed to one side.
      // Far apart across rows, the last resort turns through the gaps between rows and lanes.
      const lifts = from.x === to.x ? [0.45, -0.45, 0.8, -0.8].map(f => f * layout.colW) :
         [...from.row === to.row ? [] : [0], ...[0.62, -0.62, 1.1, -1.1].map(f => f * layout.rowH)];
      const options = lifts.map(lift => marriageLines(from, to, lift, layout.colW * 0.35));
      const route = subpixelRows ? options[0] : options.find(lines => lines.every(s => clearsDots(s, from.id, to.id))) ??
         [-2, 2].flatMap(offset => {
            const dx = to.x - from.x, dy = to.y - from.y, sign = Math.sign(dy) || -1, half = layout.rowH / 2;
            const gutter = from.x + (dx ? 1 : seen(point(from.x + layout.colW / 2, from.y)) ? 1 : -1) * (layout.colW / 2 + offset);
            const start = point(from.x + offset, from.y), end = point(to.x + offset, to.y);
            if (!dx) return bends([start, point(gutter, from.y + sign * half), point(gutter, to.y - sign * half), end]);
            const y = to.y - sign * half + offset, across = point(gutter, y), tip = point(end.x - layout.colW / 3, y);
            const departure = point(start.x + layout.colW / 3, from.y + sign * half), rise = point(departure.x, y - sign * 4);
            const head = Math.abs(dy) <= layout.rowH ? [turn(start, across, 'y')] : [...bends([start, departure, rise]), turn(rise, across, 'y')];
            return [...head, ...bends([across, tip]), turn(tip, end, 'x')];
         });
      spouses.push({ ...stroke, d: path(route), faint: true, preview: stubbed || undefined });
   }
   undrawn.filter(link => !atTarget(link)).forEach(drawParentFallback);
   // The highlighted line is painted over the others where they cross.
   links.sort((a, b) => Number(a.lit) - Number(b.lit));
   return { labels, pills, pillHeight, font, stubFont, declutter,
      links, married, spouses, visible, stubs };
}
