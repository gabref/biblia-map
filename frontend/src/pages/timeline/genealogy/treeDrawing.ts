import { txt } from '../../../timeline/format/text';
import { textWidth } from '../../../timeline/scale/packing';
import type { Locale } from '../../../i18n';
import type { TreeLayout, TreeLink, TreeNode } from './treeLayout';
import { Bands, bounds, findSiblingBus, findTrack, hitsBox, linkLength, linkOrder, overlaps, path, point, segments, sharesTrack,
   type Box, type Point, type Segment } from './treeTracks';

export type MeasureName = (text: string, px: number, bold: boolean, italic?: boolean) => { width: number; height: number };

interface Label extends Box { name: string; x: number; y: number; anchor: 'start' | 'end' }
interface Ink { lit: boolean; dash: string }
interface Stroke extends Ink {
   id: string; d: string; from: string; to?: string; routed?: boolean; faint?: boolean; bus?: string; preview?: boolean;
}
interface Jump { peer: TreeNode; link: TreeLink }
interface Stub extends Ink {
   id: string; label: Label; d: string; node: TreeNode; peer: TreeNode; link: TreeLink;
   length: ReturnType<typeof linkLength>;
}
const directDash = (link: TreeLink) => link.via === 'ancestor' || link.hiddenCount > 0 ?
   (link.kind === 'legal' ? '1 3' : '5 3') : link.dash;

export function drawTree(layout: TreeLayout, index: ReadonlyMap<string, TreeNode>, target: TreeNode, locale: Locale,
   viewport: Box, coverage: Box, k: number, phone: boolean, measure?: MeasureName) {
   const font = phone ? 11 / k : Math.max(11, 8.5 / k);
   const stubFont = font * 0.85;
   const declutter = phone && layout.rowH * k < 13.2;
   const overview = !phone && k < 0.6;
   const pillHeight = declutter ? 14 : Math.min(16, Math.max(14, font + 2));
   const pillOffset = declutter ? layout.rowH / 2 :
      Math.max(layout.rowH / 2, pillHeight / 2 + font * 0.6 + 0.25);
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
   const dots = new Bands<string>(), pillDots = new Bands<string>(), names = new Bands<Label>(), markers = new Bands<string>(), tracks = new Bands<Segment>();
   // The full index also protects against dots just beyond the culled drawing.
   for (const n of layout.nodes) {
      dots.add(dotBox(n, 10), n.id);
      pillDots.add(dotBox(n, married.has(n.id) ? 8 : 6, 6), n.id);
   }
   const clear = (s: Segment, a: string, b?: string, pill?: string) => {
      const area = bounds(s);
      return !dots.some(area, 1, (id, box) => id !== a && id !== b && hitsBox(s, box, 0.25)) &&
         !names.some(area, 1, (_, box) => hitsBox(s, box, 1)) &&
         !markers.some(area, 1, (id, box) => hitsBox(s, box, id === pill ? 0 : 1)) &&
         !tracks.some(area, 1, other => sharesTrack(s, other));
   };
   const reserve = (lines: Segment[]) => lines.forEach(s => tracks.add(bounds(s), s));
   const links: Stroke[] = [], spouses: Stroke[] = [];
   const pillPlacements = new Map<string, { box: Box; entry: Point; d: string }>();
   const incoming = new Map<string, TreeLink[]>();
   const familyRows = new Map<string, Set<string>>();
   const familyKey = (link: TreeLink) => {
      const a = index.get(link.from)!, b = index.get(link.to)!;
      return link.via === 'parent' && link.hiddenCount === 0 && b.row === a.row + 1
         ? [a.id, b.row, link.kind, link.lit].join('/') : undefined;
   };
   for (const link of layout.links) {
      const list = incoming.get(link.to);
      if (list) list.push(link);
      else incoming.set(link.to, [link]);
      const key = familyKey(link);
      if (key) {
         const children = familyRows.get(key) ?? new Set<string>();
         children.add(link.to);
         familyRows.set(key, children);
      }
   }
   const busRows = new Set([...familyRows.values()].filter(children => children.size >= 3).flatMap(children => [...children]));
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
            const stem = segments([exit, child]);
            if (stem.every(s => !hitsBox(s, box) && clear(s, child.id))) {
               return { box, stem, entry: point(p.side ? exitX : centre, box.top) };
            }
         }
      }
      // Leave a gap just above the dots for a busy sibling row's rail.
      const busLift = p.side && busRows.has(p.child) ? Math.min(0, pillOffset - pillHeight / 2 - 12) : 0;
      let place = placement(0, busLift) ?? placement(0, 0);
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
   // Leave the continuation side open when a highlighted relationship points
   // across the tree to an offscreen person. The dot still gets its own name first.
   const preferLeft = new Set<string>(), preferRight = new Set<string>();
   for (const { a, b } of pairs) {
      const left = index.get(a)!, right = index.get(b)!;
      if (left.row !== right.row || right.lane - left.lane !== 1) continue;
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
   function labelBox(name: string, x: number, y: number, anchor: Label['anchor'], bold: boolean, px = font, italic = false): Label {
      const measured = measure?.(name, px, bold, italic);
      const w = (measured?.width ?? textWidth(name, px, bold ? 650 : 400)) + 1 / k;
      const half = Math.max(px * 0.65, (measured?.height ?? 0) / 2 + 0.5 / k);
      return { name, x, y, anchor, left: anchor === 'end' ? x - w : x, right: anchor === 'end' ? x : x + w,
         top: y - half, bottom: y + half };
   }
   const freeName = (b: Label, namePad = 2 / k) => !names.some(b, namePad, () => true) && !markers.some(b, 1 / k, () => true) &&
      !tracks.some(b, 1, s => hitsBox(s, b, 1));
   const lit = layout.nodes.filter(n => n.lit);
   const ends = layout.ends?.map(id => index.get(id)) ?? [
      lit.reduce<TreeNode | undefined>((a, n) => !a || n.row < a.row ? n : a, undefined),
      lit.reduce<TreeNode | undefined>((a, n) => !a || n.row > a.row ? n : a, undefined),
   ];
   const priority = new Set([target, ...ends]);
   const order = new Set([...priority, ...lit, ...layout.nodes]);
   for (const n of order) {
      if (!n || !inView(dotBox(n, layout.colW, layout.rowH))) continue;
      if (k < 0.6 && !n.lit && !priority.has(n)) continue;
      const full = txt(n.person.name, locale), short = txt(n.person.short, locale);
      const bare = full.replace(/ \([^()]+\)$/, '');
      const variants = [...new Set([full, short || bare].filter(Boolean))];
      const dx = n === target ? Math.max(12, 12 / k) : 11;
      const sides = preferLeft.has(n.id) ? [true, false] : [false, true];
      const choices = (y: number) => sides.flatMap(left => variants.map(name =>
         labelBox(name, n.x + (left ? -dx : dx), y, left ? 'end' : 'start', n.lit)));
      const free = (b: Label) => freeName(b) && !dots.some(b, 0, id => id !== n.id);
      const near = choices(n.y);
      let label = near.find(b => inBox(b) && free(b));
      if (!label && seen(n)) {
         // Let a priority name slide around a pill or around the viewport edge.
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
      if (!label && (priority.has(n) || n.lit) && seen(n)) {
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
         if (!label && priority.has(n)) {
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
      if (!label && seen(n) && k >= 0.6) {
         // The row may be blocked on both sides by pills or neighbouring names.
         // Keep the shortest label close to the dot and retry on either side.
         const name = variants.at(-1)!;
         for (const dy of [4, -4, 7, -7, 10, -10]) {
            label = sides.map(left => labelBox(name, n.x + (left ? -dx : dx), n.y + dy,
               left ? 'end' : 'start', n.lit)).find(b => inBox(b) && free(b));
            if (label) break;
         }
      }
      if (!label && !seen(n)) label = near.find(b => inView(b) && free(b));
      if (!label) continue;
      labels.set(n.id, label);
      names.add(label, label);
   }
   const pillForChild = new Map<string, typeof pills>();
   for (const item of pills) {
      const list = pillForChild.get(item.p.child);
      if (list) list.push(item);
      else pillForChild.set(item.p.child, [item]);
   }
   // Reserve marriages before the parent tracks, especially the selected couple.
   for (const { a, b } of pairs) {
      const from = index.get(a)!, to = index.get(b)!;
      const dx = to.x - from.x, dy = to.y - from.y, length = Math.hypot(dx, dy);
      const marriage = (lead: number, bow: number) => [-2, 2].map(offset => {
         const x = -offset * dy / length, y = offset * dx / length;
         return segments([point(from.x + x, from.y + y), ...lead ? [
            point(from.x + lead, from.y + y + bow), point(to.x - lead, to.y + y + bow),
         ] : [], point(to.x + x, to.y + y)]);
      });
      const direct = marriage(0, 0);
      const candidates = dy === 0 && dx <= layout.colW * 2 ?
         [direct, ...[[15, -12], [15, 12], [20, -17], [20, 17], [30, -14], [30, 14]].map(([lead, bow]) => marriage(lead, bow))] : [direct];
      const route = candidates.find(lines => lines.every(line => line.every(s => clear(s, a, b))));
      route?.forEach(reserve);
      spouses.push({ id: a + '/' + b, from: a, to: b, lit: !route && from.lit && to.lit,
         dash: '', d: (route ?? direct).map(path).join(''), faint: !route });
   }

   const undrawn: TreeLink[] = [];
   const usedPills = new Set<string>();
   const painted = new Set<string>();
   const busLinks = new Set<TreeLink>();
   const candidates = [...layout.links].sort((a, b) => linkOrder(a, b, index)).flatMap(link => {
      const a = index.get(link.from)!, b = index.get(link.to)!;
      if (!visible.has(a.id) && !visible.has(b.id) && !inView(bounds([a, b]))) return [];
      const matching = pillForChild.get(b.id)?.filter(({ p }) => (p.parents ?? [p.parent]).includes(a.id) &&
         (p.kind !== 'gap' || link.via === 'ancestor'));
      const own = matching?.find(({ p }) => p.kind !== 'hidden' || link.hiddenCount > 0);
      const marker = own && pillPlacements.get(own.p.id);
      // A detached or out-of-box marker alone cannot stand in for a visible relationship.
      const hasPill = matching?.some(({ p, box }) => inBox(box) && !!pillPlacements.get(p.id)?.d);
      // A close control may represent a revealed parent from another lane. It
      // does not prevent finding a separate route to the child's own dot.
      const viaPill = marker?.d && inBox(marker.box) ? { marker, id: own!.p.id } : undefined;
      const key = [a.id, b.id, link.kind, link.via, own?.p.id ?? link.hiddenCount].join('/');
      if (painted.has(key)) return [];
      painted.add(key);
      return [{ link, a, b, viaPill, hasPill }];
   });
   const siblings = new Map<string, typeof candidates>();
   for (const pair of candidates) {
      const key = familyKey(pair.link);
      if (!key || pair.viaPill) continue;
      const group = siblings.get(key);
      if (group) group.push(pair);
      else siblings.set(key, [pair]);
   }
   function drawLink(link: TreeLink, lines: Segment[], routed: boolean, bus?: string) {
      reserve(lines);
      links.push({ ...link, id: `link/${links.length}`, d: path(lines), routed, bus });
   }
   for (const group of siblings.values()) {
      if (group.length < 2) continue;
      const { a, link } = group[0];
      const children = [...new Set(group.map(({ b }) => b))];
      if (children.length < 2) continue;
      const bus = findSiblingBus(a, children, (s, child) => clear(s, a.id, child?.id));
      if (!bus) continue;
      reserve(bus.rail);
      // Paint the common lead and rail once, so opacity and dash do not stack.
      const id = `bus/${links.length}`;
      links.push({ from: a.id, lit: link.lit, dash: link.dash, id, d: path(bus.rail), routed: true });
      const drawn = new Set<TreeNode>();
      for (const { b, link } of group) {
         const tap = bus.taps.get(b);
         if (!tap) continue;
         if (!drawn.has(b)) drawLink(link, tap, true, id);
         drawn.add(b);
         busLinks.add(link);
      }
   }
   for (const { link, a, b, viaPill, hasPill } of candidates) {
      if (busLinks.has(link)) continue;
      let route: Segment[] | undefined;
      if (viaPill && !usedPills.has(viaPill.id)) {
         route = findTrack(a, b, (s, stop) => clear(s, a.id, b.id, stop ? viaPill.id : undefined), viaPill.marker);
         if (route) usedPills.add(viaPill.id);
      }
      if (!route && !viaPill) {
         const clearLink = (s: Segment) => clear(s, a.id, b.id);
         route = findTrack(a, b, clearLink);
         if (!route && k < 0.6) {
            const direct = segments([a, b]);
            if (direct.length && direct.every(clearLink)) route = direct;
         }
      }
      if (route) drawLink(viaPill ? link : { ...link, dash: directDash(link) }, route, a.x !== b.x || route.length > 1 || !!viaPill);
      else if (!hasPill) undrawn.push(link);
   }
   const stubs: Stub[] = [];
   const reservedNameSlots = new Bands<string>();
   if (undrawn.length && k >= 0.6 && stubFont * k >= 9) for (const n of layout.nodes) {
      reservedNameSlots.add({ left: n.x + 8, right: n.x + 60, top: n.y - font / 2, bottom: n.y + font / 2 }, n.id);
   }
   function placeStub(n: TreeNode, { peer, link }: Jump, other?: { label: Label; stem: Segment[] }) {
      const dx = Math.sign(peer.lane - n.lane), dy = Math.sign(peer.row - n.row) || -1;
      const arrow = dy < 0 ? dx < 0 ? '↖' : dx > 0 ? '↗' : '↑' : dx < 0 ? '↙' : dx > 0 ? '↘' : '↓';
      const full = txt(peer.person.name, locale);
      const short = txt(peer.person.short, locale) || full.replace(/ \([^()]+\)$/, '');
      const offsets = dx ? [[Math.sqrt(527), 7], [Math.sqrt(407), 13], [Math.sqrt(215), 19],
         [30, 7], [16, 10], [12, 14], [10, 21], [27, 16], [24, 21],
         // Bend just past a pill above the dot before heading further up.
         [27, 14, 18, 5], [30, 15, 21, 5], [33, 16, 24, 5]] : [[0, 16], [0, 22], [0, 24]];
      for (const name of new Set([short || full, full])) {
         if (!name) continue;
         for (const [run, rise, bendX, bendY] of offsets) {
            const tip = point(n.x + dx * run, n.y + dy * rise);
            for (const side of dx ? [dx] : [1, -1]) {
               const label = labelBox(`${arrow} ${name}`, tip.x + side * 3 / k, tip.y,
                  side < 0 ? 'end' : 'start', link.lit, stubFont, true);
               const stem = segments(bendX ? [n, point(n.x + dx * bendX, n.y + dy * bendY), tip] : [n, tip]);
               if (!inBox(label) || !freeName(label, 0.25 / k) ||
                  reservedNameSlots.some(label, 0, id => id !== n.id || !labels.has(id)) ||
                  dots.some(label, 1 / k, () => true) || stem.some(s => !s.every(seen) || !clear(s, n.id) || hitsBox(s, label, 1)) ||
                  other && (overlaps(label, other.label, 0.25 / k) || other.stem.some(s => hitsBox(s, label, 1)) ||
                     stem.some(s => hitsBox(s, other.label, 1) || other.stem.some(t => sharesTrack(s, t))))) continue;
               return { label, stem, node: n, peer };
            }
         }
      }
   }
   undrawn.sort((a, b) => Number(b.lit) - Number(a.lit) ||
      Number(b.to === target.id) - Number(a.to === target.id) || Number(b.from === target.id) - Number(a.from === target.id));
   const stubPairs = new Set<string>();
   for (const link of undrawn) {
      const a = index.get(link.from)!, b = index.get(link.to)!;
      const aSeen = seen(a), bSeen = seen(b), length = linkLength(a, b);
      const id = a.id + '/' + b.id;
      if (stubPairs.has(id)) continue;
      const faint = { ...link, id: `link/${links.length}`, dash: directDash(link), d: path(segments([a, b])), faint: true };
      if (k >= 0.6 && stubFont * k >= 9 && (length === 'long' || aSeen !== bSeen && length !== 'short')) {
         // Try the child's stub first. Commit neither when both dots are in
         // the box and either continuation cannot be placed.
         const child = bSeen ? placeStub(b, { peer: a, link }) : undefined;
         const parent = aSeen ? placeStub(a, { peer: b, link }, child) : undefined;
         if ((!aSeen || parent) && (!bSeen || child) && (child || parent)) {
            for (const stub of [child, parent]) {
               if (!stub) continue;
               const { label, stem, node, peer } = stub;
               reserve(stem);
               names.add(label, label);
               stubs.push({ id: node.id + '/' + peer.id, label, d: path(stem), node, peer, link,
                  lit: link.lit, dash: '3 2', length });
            }
            stubPairs.add(id);
            // Stale stub text is hidden during a drag or pinch. Keep its relationship visible.
            links.push({ ...faint, preview: true });
            continue;
         }
      }
      links.push(faint);
   }
   return { labels, pills: pills.filter(({ box }) => inView(box)), pillHeight, font, stubFont, declutter,
      links, married, spouses, visible, stubs };
}
