import { bisector } from 'd3-array';
import { txt } from '../../../timeline/format/text';
import { textWidth } from '../../../timeline/scale/packing';
import type { Locale } from '../../../i18n';
import type { Person } from '../../../timeline/contract';
import type { TreeLayout, TreeLink, TreeNode, TreePill } from './treeLayout';
import { Bands, bends, bounds, chords, hitsBox, inLinkRange, linkBend, linkGaps, linkLength, linkOrder, marriageArc, marriageLines, overlaps, path, point,
   sharesTrack, type Box, type Point, type Span } from './treeTracks';

export type MeasureName = (text: string, px: number, bold: boolean, italic?: boolean) => { width: number; height: number };

interface Label extends Box { name: string; x: number; y: number; anchor: 'start' | 'end'; leader?: string; textLength?: number }
interface Ink { lit: boolean; dash: string }
interface Stroke extends Ink {
   id: string; d: string; from: string; to?: string; routed?: boolean; faint?: boolean; preview?: boolean;
}
export type GroupKind = 'children' | 'parents' | 'descendants' | 'ancestors';
interface Group { n: TreeNode; kind: GroupKind; peers: TreeNode[]; links: TreeLink[] }
interface Stub extends Ink {
   id: string; label: Label; d: string; node: TreeNode; peer: TreeNode; link?: TreeLink;
   /** Where the stem ends, beside the name: a small open ring marks a relative outside the box (review #7). */
   tip: Point;
   length: ReturnType<typeof linkLength>;
   /** A stub for several relatives the same way: the text after the arrow, one part per person (the last may be a count). */
   group?: { kind: GroupKind; peers: TreeNode[]; parts: Array<{ text: string; peer: TreeNode }> };
}
/** Whether `ancestor` is among `id`'s recorded parents or ancestors, however far up (bounded). */
export function descendsFrom(people: ReadonlyMap<string, Person>, id: string, ancestor: string, limit = 2000): boolean {
   const queue = [id], seen = new Set(queue);
   for (let i = 0; i < queue.length && i < limit; i++) {
      const p = people.get(queue[i]);
      for (const { person } of [...p?.parents ?? [], ...p?.ancestors ?? []]) {
         if (person === ancestor) return true;
         if (!seen.has(person)) { seen.add(person); queue.push(person); }
      }
   }
   return false;
}

const directDash = (link: TreeLink) => link.via === 'ancestor' || link.hiddenCount > 0 ?
   (link.kind === 'legal' ? '1 3' : '5 3') : link.dash;
const firstRow = bisector(([y]: [number, TreeNode[]]) => y).left;
const firstDot = bisector((n: TreeNode) => n.x).left;

const BOTH_SIDES = [1, -1];
interface Pill { p: TreePill; box: Box; left: number; w: number; y: number }
interface Couple { from: TreeNode; to: TreeNode; stroke: Omit<Stroke, 'd'> }

/** Place the selected family and highlighted line before spending the remaining room on continuations and side names. */
export function drawTree(
   layout: TreeLayout,
   index: ReadonlyMap<string, TreeNode>, target: TreeNode, locale: Locale,
   viewport: Box, coverage: Box, k: number, phone: boolean, measure?: MeasureName, more: (count: number) => string = String,
   // The timeline's narrow layout (under 900px), apart from the phone's type and touch: no thin line there runs over
   // other people's dots (Codex round 3 #1).
   narrow = phone) {
   // Names 12px and stubs 11px on screen at 100% (review #9, Fable: not 13-14px in 28px rows).
   // On a phone zoomed out below 75% the rows are under 21px apart: names drop to 11px there (an overview choice,
   // review I3); stubs stay 11px (Codex round 2 #4).
   const font = phone && k > 0.2 ? (k < 0.75 ? 11 : 12) / k : Math.max(12, 8.5 / k);
   // Narrow mouse views also need readable stubs to replace lines that would cross dots at reading scales.
   const narrowStub = narrow && !phone && k >= 0.6 && k < 1;
   const stubFont = phone && k > 0.2 || narrowStub ? 11 / k : font * 11 / 12;
   const tight = phone && k >= 0.6 && k < 1;
   const declutter = phone && layout.rowH * k < 13.2;
   const overview = !phone && k < 0.6;
   const subpixelRows = layout.rowH * k < 1;
   const pillHeight = declutter ? 14 : Math.min(16, Math.max(14, font + 2));
   // (A name's glyphs reach about .55 of its size from its row: with 12px names a pill still sits halfway between rows.)
   const pillOffset = declutter ? layout.rowH / 2 :
      Math.max(layout.rowH / 2, pillHeight / 2 + font * 0.55 + 0.25);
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
   const dots = new Bands<TreeNode>(), pillDots = new Bands<string>(), names = new Bands<Label>();
   const markers = new Bands<string>();
   // Every drawn span, for shared-track checks; then the ones names must avoid (pill stems, stubs) and the family
   // lines, which a name avoids when it can and otherwise covers with its halo. A marriage line is never under the
   // name of either partner.
   const tracks = new Bands<Span>(), fixed = new Bands<Span>();
   const lines = new Bands<Span>();
   const wed = new Bands<{ s: Span; a: string; b: string }>();
   const ownMarriage = (id: string, b: Box) => wed.some(b, 1, ({ s, a, b: c }) => (a === id || c === id) && hitsBox(s, b, 1));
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
   // Whether a dot near the area passes the test.
   function someDot(area: Box, radius: number, test: (n: TreeNode) => boolean) {
      for (let i = firstRow(rows, area.top - radius); i < rows.length && rows[i][0] <= area.bottom + radius; i++) {
         const [, row] = rows[i];
         for (let j = firstDot(row, area.left - radius); j < row.length && row[j].x <= area.right + radius; j++) {
            if (test(row[j])) return true;
         }
      }
      return false;
   }
   function clearsDots(s: Span, a: string, b?: string, radius = 10.25) {
      const other = (n: TreeNode) => n.id !== a && n.id !== b;
      // (No dot but the two ends near the whole bend: no chord can touch one.)
      if (s.length > 2 && !someDot(bounds(s), radius, other)) return true;
      // Each chord inspects only the dots alongside it, so a long bend stays cheap.
      return !chords(s).some(chord => someDot(bounds(chord), radius, n => other(n) && hitsBox(chord, dotBox(n, radius))));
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
   const pillPlacements: Map<string, { box: Box; entry: Point; d: string }> = new Map();
   const incoming = new Map<string, TreeLink[]>();
   for (const link of layout.links) {
      const list = incoming.get(link.to);
      if (list) list.push(link);
      else incoming.set(link.to, [link]);
   }
   const labels = new Map<string, Label>();
   const labelMetrics = new Map<string, { width: number; height: number }>();
   function labelBox(name: string, x: number, y: number, anchor: Label['anchor'], bold: boolean, px = font, italic = false): Label {
      const key = `${px}/${Number(bold)}${Number(italic)}/${name}`;
      let metric = labelMetrics.get(key);
      if (!metric) {
         // Measured at the size it shows on screen: a 12px name hinted at 12px runs wider than the same name at 15px
         // shrunk to 80% (Bath-sheba's name reached nearer Maacah's dot than her own at 80% on a phone).
         const shown = measure?.(name, px * k, bold, italic);
         metric = shown ? { width: shown.width / k, height: shown.height / k } : { width: textWidth(name, px, bold ? 650 : 400), height: 0 };
         labelMetrics.set(key, metric);
      }
      const w = metric.width + 1 / k, half = Math.max(px * 0.65, metric.height / 2 + 0.5 / k);
      // SVG glyphs can overhang the anchor itself (especially at fit scale).
      return { name, x, y, anchor, left: anchor === 'end' ? x - w : x - 1 / k, right: anchor === 'end' ? x + 1 / k : x + w,
         top: y - half, bottom: y + half };
   }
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
   // Fit scale has room for only part of the highlight. The selected person's own line (the lane most of the
   // highlight runs down) and the people within three generations name first; then the immediate family and
   // nearby branches. The others, mostly mothers in their own lanes, take the room that is left, on their own side
   // of that line.
   const laneCount = new Map<number, number>();
   for (const n of lit) laneCount.set(n.lane, (laneCount.get(n.lane) ?? 0) + 1);
   const trunkLane = [...laneCount].reduce((a, b) => b[1] > a[1] ? b : a, [target.lane, 0])[0];
   const trunkX = lit.find(n => n.lane === trunkLane)?.x ?? target.x;
   const onTrunk = (n: TreeNode) => n.lane === trunkLane;
   if (k < 0.6) lit.sort((a, b) =>
      Number(onTrunk(b) || distance(b) <= 3) - Number(onTrunk(a) || distance(a) <= 3) ||
      Number(directFamily.has(b.id)) - Number(directFamily.has(a.id)) ||
      (layout.ends ? 0 : sideParent(a) - sideParent(b) ||
         Number(nearbyBranch(b)) - Number(nearbyBranch(a)) ||
         Number(b.person.children.length > 1) - Number(a.person.children.length > 1) ||
         (nearbyBranch(a) && nearbyBranch(b) ? txt(b.person.name, locale).length - txt(a.person.name, locale).length : 0)) ||
      distance(a) - distance(b));
   // At reading scale, prioritize parents and spouses, then the highlighted trunk, children and other highlighted names.
   const family = new Set(k < 0.6 ? [] : [
      ...layout.links.filter(l => !l.hiddenCount && l.via !== 'ancestor' && (l.from === target.id || l.to === target.id))
         .map(l => index.get(l.from === target.id ? l.to : l.from)),
      ...layout.spouses.filter(({ a, b }) => a === target.id || b === target.id).map(({ a, b }) => index.get(a === target.id ? b : a)),
   ].filter((n): n is TreeNode => !!n && n !== target)
      // The one nearest the side of the box has the fewest places for a name: it chooses first (Maacah at the left
      // edge beside Bath-sheba).
      .sort((a, b) => Math.min(a.x - viewport.left, viewport.right - a.x) - Math.min(b.x - viewport.left, viewport.right - b.x)));
   const close = new Set([...target.person.spouses, ...target.person.parents.map(p => p.person)]);
   const trunk = lit.filter(n => onTrunk(n) && seen(n));
   const first = k < 0.6 ? new Set([target, ...lit.filter(n => close.has(n.id)), ...priority, ...lit]) : new Set([target,
      ...[...family].filter(n => close.has(n.id)), ...trunk, ...family, ...lit.filter(seen)]);
   // Measure to the name's centreline. At fit scale the text can be taller
   // than a generation gap, even when it is aligned with the right row.
   const nameDistance = (b: Label, n: Point) =>
      Math.hypot(Math.max((b.anchor === 'start' ? b.x : b.left) - n.x, 0,
         n.x - (b.anchor === 'end' ? b.x : b.right)), n.y - b.y);
   function ownsName(n: TreeNode, b: Label, sideGutter = k >= 0.6) {
      if (sideGutter && b.right <= n.x && dots.some({ ...b, left: b.left - 60 / k, right: n.x, top: n.y - 1, bottom: n.y + 1 },
         0, other => other !== n && other.row === n.row && other.x < n.x && other.x >= b.left - 60 / k)) return false;
      const nearest = nameDistance(b, n);
      if (k >= 0.6 && nearest > Math.max(16, 13 / k)) return false;
      if (nearest > 12 / k) {
         const toName: Span = [n, point(Math.max(b.left, Math.min(n.x, b.right)), b.y)];
         if (names.some(bounds(toName), 0, (_, box) => hitsBox(toName, box))) return false;
      }
      // Clearly nearer: at 60% and over by 4px on screen, so a name in the gap between two dots on a row is not read as
      // the other one's (Bath-sheba's name ending by Maacah's ring on a phone at 80%).
      const margin = (k < 0.6 ? 0.005 : 4) / k;
      return !dots.some(b, nearest + margin, other => other !== n && nameDistance(b, other) < nearest + margin);
   }
   // Leave the first available adjacent slot for each priority name. A marker can slide
   // along its gap, whereas the name has to stay close to this particular dot.
   const slots = new Bands<string>();
   const planned = new Map<string, Label>();
   for (const n of k < 0.6 ? [target] : new Set([...first, ...layout.nodes.filter(n => onTrunk(n) || married.has(n.id))])) {
      if (!n || !seen(n)) continue;
      const name = txt(n.person.short, locale) || txt(n.person.name, locale).replace(/ \([^()]+\)$/, '');
      // Leave the continuation side clear under a large family. A partner near
      // the edge similarly needs the inside slot before the next sibling.
      const left = onTrunk(n) && n.row === target.row + 1 && target.person.children.length > 5 ||
         pairs.some(p => p.a === n.id && (n === target || !onTrunk(n) && seen(index.get(p.b)!))) &&
         (n === target || !pairs.some(p => p.b === n.id));
      for (const dir of left ? [-1, 1] : BOTH_SIDES) {
         const b = labelBox(name, n.x + dir * 8, n.y, dir < 0 ? 'end' : 'start', n.lit);
         if (dots.some(b, 3 / k, other => other !== n) || !inBox(b)) {
            b.textLength = (b.right - b.left - 2 / k) * 0.8;
            if (dir < 0) b.left = b.x - b.textLength - 1 / k;
            else b.right = b.x + b.textLength + 1 / k;
         }
         const shift = Math.max(viewport.top - b.top, Math.min(0, viewport.bottom - b.bottom));
         b.y += shift;
         b.top += shift;
         b.bottom += shift;
         if (inBox(b) && ownsName(n, b, false) && !dots.some(b, 0, other => other !== n) && !slots.some(b, 0, () => true)) {
            slots.add(b, n.id);
            planned.set(n.id, b);
            break;
         }
      }
   }
   const pills: Pill[] = (overview ? [] : layout.pills.flatMap(p => {
      const child = index.get(p.child)!;
      // Preserve the established anchors, including the chain of side markers. When wider
      // zoom-specific boxes no longer fit, move the pill together with its own local stem.
      const w = declutter ? p.w : Math.max(p.w, textWidth(p.label, font) + 10);
      const y = p.y + layout.rowH / 2 - pillOffset, top = y - pillHeight / 2;
      const left = p.side ? Math.min(child.x - 10, (p.after ? pillPlacements.get(p.after.id)?.box.left ?? Infinity : Infinity) - 4) - w
         : child.x - w / 2;
      if (!inView({ left: Math.min(left, coverage.right), right: Math.max(left + w, child.x),
         top: Math.min(top, child.y), bottom: Math.max(top + pillHeight, child.y) }) && !visible.has(child.id)) return [];
      // At full size the centered marker fits into the normal row gap, including
      // between two names (only the font's vertical padding reaches its edge).
      let protect = k < 1 || p.side;
      function placement(dx: number, dy: number) {
         const box = { left: left + dx, right: left + dx + w, top: top + dy, bottom: top + dy + pillHeight };
         if (protect && slots.some(box, 0, id => onTrunk(index.get(id)!) || family.has(index.get(id)!)) ||
            markers.some(box, 3, () => true) || pillDots.some(box, 0, () => true) ||
            tracks.some(box, 1, s => hitsBox(s, box, 1))) return;
         const centre = (box.left + box.right) / 2;
         for (const exitX of [Math.min(box.right - 4, Math.max(box.left + 4, child.x)), centre, box.left + 4]) {
            // At the top edge the marker may have to sit beside the child.
            const exit = child.y < box.bottom ? point(child.x < centre ? box.left : box.right, (box.top + box.bottom) / 2) :
               point(exitX, box.bottom);
            const stem = bends([exit, child]);
            if (stem.every(s => !hitsBox(s, box) && (!protect || !slots.some(bounds(s), 0, (id, b) => onTrunk(index.get(id)!) && hitsBox(s, b))) && clear(s, child.id))) {
               return { box, stem, entry: point(p.side ? exitX : centre, box.top) };
            }
         }
      }
      let place = placement(0, 0);
      // A finite set of nearby row gaps first, then an outward horizontal scan.
      for (let step = 1; !place && step <= 16; step++) {
         // Keep consecutive markers on the left of the highlighted lane to leave space for names on the right.
         for (const direction of p.side || tight && child.lit ? [-1, 1] : [1, -1]) {
            place = placement(direction * step * 6, 0) ?? placement(direction * step * 6, 3) ??
               placement(direction * step * 6, -3);
            if (place) break;
         }
      }
      if (!place) {
         // Try the next gap with its own local stem before borrowing a planned slot,
         // leaving its name to try the other side or a leader.
         if (p.side) for (let d = 0; !place && d <= 96; d += 6) {
            place = placement(-d, layout.rowH) ?? placement(d, layout.rowH);
         }
         protect = false;
         for (let d = 0; !place && d <= 96; d += 6) {
            place = placement(-d, 0) ?? placement(d, 0);
         }
      }
      // Move a marker together with its stem. Include the full SVG text
      // line, which can extend beyond the rectangle even when it is offscreen.
      const pad = declutter ? 1 : Math.max(1, font * 0.8 - pillHeight / 2 + 1);
      if (place && !seen(child) && !overlaps(viewport, place.box) && overlaps(viewport, place.box, pad)) {
         // The whole control is outside. Keep its glyphs there too.
         const dy = place.box.top >= viewport.bottom ? pad : -pad;
         place = placement(place.box.left - left, place.box.top - top + dy) ?? place;
      } else if (place && (seen(child) || overlaps(viewport, place.box))) {
         const x = Math.max(viewport.left + 2 / k, Math.min(place.box.left, viewport.right - 2 / k - w));
         const y = Math.max(viewport.top + pad, Math.min(place.box.top, viewport.bottom - pad - pillHeight));
         if (x !== place.box.left || y !== place.box.top) {
            search: for (const shift of [0, -14, 14, -28, 28, -42, 42]) {
               for (let d = 0; d <= 96; d += 6) for (const dir of BOTH_SIDES) {
                  const moved = placement(x - left + dir * d, y - top + shift);
                  if (moved && inBox(moved.box) && moved.box.top >= viewport.top + pad - 0.01 &&
                     moved.box.bottom <= viewport.bottom - pad + 0.01) { place = moved; break search; }
               }
            }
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
   }));
   const pillForChild = new Map<string, typeof pills>();
   for (const item of pills) {
      const list = pillForChild.get(item.p.child);
      if (list) list.push(item);
      else pillForChild.set(item.p.child, [item]);
   }
   // Marriages (prototype rule): on one row and at most two lanes apart, a double gold line, arched over a person
   // between them. Any other couple, or one with a partner outside the box, gets named stubs ("= Maacah ←"), or a
   // faint arc, once the names are placed.
   const cells = new Set(layout.nodes.map(n => n.row + ':' + n.lane));
   const marriageFallbacks: Couple[] = [];
   for (const { a, b } of pairs) {
      const from = index.get(a)!, to = index.get(b)!, lanes = Math.abs(to.lane - from.lane);
      const stroke = { id: a + '/' + b, from: a, to: b, lit: from.lit && to.lit, dash: '' };
      if (from.row !== to.row || lanes > 2 || canStub && seen(from) !== seen(to)) {
         marriageFallbacks.push({ from, to, stroke });
         continue;
      }
      const over = lanes === 2 && cells.has(from.row + ':' + (Math.min(from.lane, to.lane) + 1));
      const route = marriageLines(from, to, over ? layout.rowH * 0.62 : 0, layout.colW * 0.35);
      if (route.some(s => slots.some(bounds(s), 1, (id, box) => (id === a || id === b) && hitsBox(s, box, 1)))) {
         marriageFallbacks.push({ from, to, stroke });
         continue;
      }
      reserve(route, lines);
      for (const s of route) wed.add(bounds(s), { s, a, b });
      spouses.push({ ...stroke, d: path(route) });
   }

   // Parent links (prototype `bend`): straight down the parent's lane, one S-bend across one generation gap, straight
   // down into the child. The gap is the only choice: below the parent first (where a branch's own lane starts), then
   // above the child. No route ever detours around a name or a pill; a link that would cross another person's dot or
   // run along another line is shown by its pill or by named stubs instead.
   const undrawn: TreeLink[] = [];
   const usedPills = new Set<string>();
   const painted = new Set<string>();
   // Where a name goes by default: right of its dot.
   const nameSlot = (n: Point): Box => ({ left: n.x + 6, right: n.x + 6 + 3 * font, top: n.y - font * 0.65, bottom: n.y + font * 0.65 });
   // Stop as soon as the route cannot beat its best alternative.
   function cost(route: Span[], a: TreeNode, b: TreeNode, placed = false, bound = Infinity) {
      let total = 0, run = false;
      for (const s of route) {
         if (total >= bound) return total;
         if (!clearsDots(s, a.id, b.id) && (total += 1000) >= bound) return total;
         // Below a pixel per generation shared runs and pills cannot be told apart.
         if (subpixelRows) continue;
         const area = bounds(s);
         if (tracks.some(area, 1, other => sharesTrack(s, other))) total += placed ? 2 : 100;
         if (markers.some(area, 1, (_, box) => hitsBox(s, box, 1))) total += placed ? 8 : 1;
         // An arc crossing a row of markers looks like their stem. Price the
         // first such run once, even though the marriage has two strokes.
         if (placed && route.length > 3 && s.length === 2 && !run && inView(area)) {
            let count = 0;
            if (markers.some(area, 1, (_, box) => overlaps(viewport, box) && hitsBox(s, box) && ++count >= 3)) {
               run = true;
               total += 180;
            }
         }
         // A bend that cuts the corner of either end's name: the variant that drops or reaches straight wins.
         if (hitsBox(s, nameSlot(a)) || hitsBox(s, nameSlot(b))) total += 10;
         if (placed && names.some(area, 1, (_, box) => hitsBox(s, box, 1))) total += 12;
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
      // The named side marker carries a skipped ancestor across a highlighted
      // generation without a second dashed path through that person's name.
      if (tight && hasPill && own?.p.side && link.via === 'ancestor' && link.hiddenCount) continue;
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
         const route = linkBend(a, end, layout.rowH, gap, head, tail), score = cost(route, a, b, false, low);
         if (score < low) [best, low] = [route, score];
         if (!low) break search;
      }
      // A link to someone outside the box gets named stubs instead (or its pill stands for it); a straight run down
      // one lane carries on past the edge, like the trunk.
      if (low >= 100 || !inline && canStub && seen(a) !== seen(b) && a.x !== b.x) {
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
      // (Not for a child in a column of names down one lane, such as a king whose mother is off to the right:
      // the column keeps its side and her stub finds room elsewhere.)
      const column = left === b && (incoming.get(b.id) ?? []).some(m => m !== link && index.get(m.from)?.lane === b.lane &&
         seen(index.get(m.from)!));
      if (left.lane < right.lane && seen(left) && !seen(right) && !column && !preferRight.has(left.id)) preferLeft.add(left.id);
   }
   // The same box at another place (`shape` as `labelBox` gives it at 0, 0, anchored at its start).
   const moveLabel = (shape: Label, x: number, y: number, anchor: Label['anchor']): Label => ({ name: shape.name, x, y, anchor,
      left: anchor === 'end' ? x - shape.right : x - 1 / k, right: anchor === 'end' ? x + 1 / k : x + shape.right,
      top: y - shape.bottom, bottom: y + shape.bottom });
   // Only priority names may use their halo over family strokes at reading scale. Stub labels always avoid them. Between rows of
   // pills it may touch their edges: its box is the full line height, taller than the glyphs.
   let overLines = k < 0.6, touchPills = false;
   const pillGap = (b: Box): Box => touchPills ? { ...b, top: b.top + 1.5 / k, bottom: b.bottom - 1.5 / k } : b;
   const freeName = (b: Label, namePad = 2 / k) => !names.some(b, namePad, () => true) &&
      !markers.some(pillGap(b), touchPills ? 0 : 1 / k, () => true) &&
      !fixed.some(b, 1, s => hitsBox(s, b, 1)) && (overLines || !lines.some(b, 1, s => hitsBox(s, b, 1)));
   // At whole-tree scale a name can be wider than a hundred lanes. The selection and the two ends of the line that
   // find no room beside their dot get one straight hairline to the nearest free spot on their own row, or above
   // the first generation / below the last, so the names still read top to bottom in generation order.
   const leaders: Span[] = [];
   const crosses = ([a, b]: Span, [c, e]: Span) => {
      const side = (p: Point, q: Point, r: Point) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
      return side(a, b, c) * side(a, b, e) < 0 && side(c, e, a) * side(c, e, b) < 0;
   };
   const firstRowY = Math.min(...ends.map(n => n?.y ?? Infinity)), lastRowY = Math.max(...ends.map(n => n?.y ?? -Infinity));
   // Whole tree: a highlighted person off the selected line names only on their own side of it.
   const away = (n: TreeNode) => k < 0.6 && n.lit && !onTrunk(n) && !priority.has(n) ? [n.x < trunkX ? -1 : 1] : undefined;
   // A name moved off its row still reads in generation order among the names already placed, and the names
   // placed after it keep that order too.
   const outOfOrder = (row: number, y: number, otherRow: number, otherY: number) =>
      otherRow < row && otherY > y + 0.01 || otherRow > row && otherY < y - 0.01;
   const inOrder = (n: TreeNode, y: number) => {
      for (const [id, l] of labels) if (outOfOrder(n.row, y, index.get(id)!.row, l.y)) return false;
      return true;
   };
   const shifted: { row: number; y: number }[] = [];
   // Out from the trunk first, so the names either side of it do not cross over each other.
   function labelWithLeader(n: TreeNode, name: string, reach: number, spread = false, near = false): Label | undefined {
      // Half a line above or below first for a family name (spread; `near`: no further, so it still reads as on its
      // row); past the line's ends, away from the line.
      const dys = near ? [0, -0.5, 0.5] : spread ? [0, -0.5, 0.5, -1, 1, -1.5, 1.5, ...n.y <= firstRowY ? [-2, -3] : n.y >= lastRowY ? [2, 3] : []] :
         n.y <= firstRowY ? [0, -1, -2, -3] : n.y >= lastRowY ? [0, 1, 2, 3] : [0];
      // (The selected line's own names try the right first, leaving the left to the mothers' lanes.)
      const ways = away(n) ?? (n.x < target.x || !onTrunk(n) && n.x === target.x ? [-1, 1] : [1, -1]);
      for (const gap of [20, 36, 52, 68, 84, 108, 132, 156, 180].filter(gap => gap <= reach)) for (const side of ways) for (const dy of dys) {
         const label = labelBox(name, n.x + side * gap / k, n.y + dy * font, side < 0 ? 'end' : 'start', n.lit);
         if (!inBox(label) || !freeName(label) || dots.some(label, 0, () => true) || ownMarriage(n.id, label) ||
            (dy ? !inOrder(n, label.y) : shifted.some(other => outOfOrder(n.row, label.y, other.row, other.y)))) continue;
         // From 60% a name on a hairline never stands on the row of someone else not named yet, within one name width:
         // there it reads as theirs ("Natan" in Solomon's place on a phone at 64%, design round 2 I-A).
         const w = label.right - label.left;
         // (Half a row off, between two rows, it stands on neither.)
         if (k >= 0.6 && dots.some({ ...label, left: label.left - w, right: label.right + w }, layout.rowH / 2,
            other => other !== n && !labels.has(other.id) && Math.abs(other.y - label.y) < layout.rowH * 0.49 &&
               other.x >= label.left - w && other.x <= label.right + w)) continue;
         const leader: Span = [point(n.x, n.y), point(label.x - side * 3 / k, label.y)];
         // In the overview a hairline may pass the specks of people who are not highlighted, never a highlighted dot;
         // from 60% no one else's dot (Codex round 2 #2).
         const area = bounds(leader), r = 10.25;
         if (dots.some(area, r, other => other !== n && (other.lit || k >= 0.6) &&
               hitsBox(leader, { left: other.x - r, right: other.x + r, top: other.y - r, bottom: other.y + r })) ||
            markers.some(area, 1, (_, box) => hitsBox(leader, box, 1)) || tracks.some(area, 1, other => sharesTrack(leader, other)) ||
            leaders.some(other => crosses(leader, other)) || names.some(area, 0, (_, box) => hitsBox(leader, box))) continue;
         leaders.push(leader);
         if (dy) shifted.push({ row: n.row, y: label.y });
         reserve([leader]);
         return { ...label, leader: path([leader]) };
      }
   }
   let shortCount: Map<string, number> | undefined;
   const shortNames = () => shortCount ??= layout.nodes.reduce((count, n) => {
      const name = txt(n.person.short, locale) || txt(n.person.name, locale).replace(/ \([^()]+\)$/, '');
      return count.set(name, (count.get(name) ?? 0) + 1);
   }, new Map<string, number>());
   let overviewMisses = 0;
   // Small highlights have bounded work. A wall clock cutoff there dropped different names on busy devices.
   // Keep the time guard for large descendant sets in addition to the consecutive miss limit.
   const overviewDeadline = k < 0.6 && lit.length > 100 ? performance.now() + 25 : Infinity;
   function placeName(n: TreeNode | undefined) {
      if (!n || !inView(dotBox(n, layout.colW, layout.rowH))) return;
      const essential = priority.has(n) || family.has(n) || k >= 0.6 && onTrunk(n), isSeen = seen(n);
      if (k < 0.6 && !n.lit && !essential) return;
      // Keep trying each name on its own row after the extra search runs out
      // of time or hits a run of misses. Priority names get the full search.
      const search = k >= 0.6 || essential || !subpixelRows && overviewMisses < 40 && performance.now() < overviewDeadline;
      const full = txt(n.person.name, locale), short = txt(n.person.short, locale);
      const bare = full.replace(/ \([^()]+\)$/, '');
      // The short form ("Jehoash" for "Jehoash (king of Judah)") first when no one else in the tree shares it, so a
      // name does not change as the tree is panned.
      const unique = k >= 0.6 && !!short && short !== full && shortNames().get(short) === 1;
      const variants = unique ? [short, full] : [...new Set([full, short || bare].filter(Boolean))];
      const shortest = short || bare || full;
      const dx = n === target && k >= 0.6 ? Math.max(12, 12 / k) : 11;
      const own = away(n);
      const sides = own ? [own[0] < 0] : preferLeft.has(n.id) ? [true, false] : [false, true];
      // On the right the full name, then the short one; a name moved to the left is the short one first.
      const choices = (y: number) => sides.flatMap(left => (left && !unique ? [...variants].reverse() : variants).map(name =>
         labelBox(name, n.x + (left ? -dx : dx), y, left ? 'end' : 'start', n.lit)));
      const free = (b: Label, sideGutter = k >= 0.6, marriage = true) =>
         !shifted.some(other => outOfOrder(n.row, b.y, other.row, other.y)) && freeName(b, (k < 0.6 ? 0.75 : 2) / k) &&
         !dots.some(b, 0, other => other !== n) && ownsName(n, b, sideGutter) &&
         !(marriage && ownMarriage(n.id, b));
      // At fit scale several rows can sit inside a single screen-space name: the selection and the line ends look
      // beyond the immediate dot band. (`overOwnMarriage`: they keep a name even over their own marriage line; from
      // 60% only once every other place has been tried, and never one of the family's, design I2.)
      const ringSearch = (overOwnMarriage: boolean, rings = 8) => {
         const name = shortest;
         const noOwnDot = (b: Label) => !overlaps(b, dotBox(n, n === target ? 10 : 5));
         for (let ring = 1; ring <= rings; ring++) {
            for (let dx = -ring; dx <= ring; dx++) for (let dy = -ring; dy <= ring; dy++) {
               if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
               const candidate = labelBox(name, n.x + dx * font, n.y + dy * font, dx < 0 ? 'end' : 'start', n.lit);
               if (inBox(candidate) && noOwnDot(candidate) && free(candidate, k >= 0.6, !overOwnMarriage)) return candidate;
            }
         }
      };
      const near = choices(n.y);
      overLines = k < 0.6;
      const slot = planned.get(n.id);
      if (slot) near.sort((a, b) => Number(a.anchor !== slot.anchor) - Number(b.anchor !== slot.anchor));
      let label = near.find(b => (!slot || slot.anchor === b.anchor) && inBox(b) && free(b));
      const important = essential || n.lit;
      if (slot && !label) {
         overLines = important;
         label = near.find(b => b.anchor === slot.anchor && inBox(b) && free(b, false)) ?? (free(slot, false) ? slot : undefined);
         overLines = false;
      }
      if (!overLines) {
         overLines = important;
         label ??= near.find(b => inBox(b) && free(b));
         touchPills = true;
         label ??= near.find(b => inBox(b) && free(b));
         touchPills = false;
         // A partner whose marriage line takes the right side: the name goes left of the dot, in the gap to the
         // next dot on the row if it is still nearer its own dot.
         if (married.has(n.id)) label ??= near.find(b => b.anchor === 'end' && inBox(b) && free(b, false));
      }
      if (!label && search && k < 0.6 && isSeen) {
         // Compressed rows can put another dot within the same line of text.
         // Use the opposite gutter before extending past that person's label.
         const ways = own ?? (someDot(dotBox(n, 1, layout.rowH / 2), 0, other => other !== n) ?
            BOTH_SIDES : [n.lit && onTrunk(n) ? 1 : -1]);
         const shapes = variants.map(name => labelBox(name, 0, 0, 'start', n.lit));
         stagger: for (let gap = 4; gap <= 112; gap += 2) for (const way of ways) for (const shape of shapes) {
            const b = moveLabel(shape, n.x + way * gap / k, n.y, way < 0 ? 'end' : 'start');
            if (inBox(b) && free(b, false, false)) { label = b; break stagger; }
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
         if (!label && essential) label = ringSearch(k < 0.6, k < 0.6 ? 8 : 1);
      }
      // A name near the selection or on its line with no room on its row: a hairline to it, on the same row (so
      // names still read in generation order). Within three generations of the selection the name may also sit
      // half a line or more above or below its row, still in generation order (not where whole generations share
      // a pixel: there such a step would jump several rows).
      const nearby = directFamily.has(n.id) || n.lit && (distance(n) <= 8 || onTrunk(n));
      if (!label && (search || nearby) && k < 0.6 && isSeen && (essential || nearby)) {
         label = labelWithLeader(n, shortest, 180, !essential && !subpixelRows && distance(n) <= 3);
      }
      if (!label && isSeen && k >= 0.6) {
         // The row may be blocked on both sides by pills or neighbouring names.
         // Keep the shortest label close to the dot and retry on either side (11: just above or below a
         // partner's own marriage lines).
         // (Off its row a name keeps clear of the family lines: Sarah under Abraham's line to Ishmael reads as if it
         // were on that line. Only a highlighted or essential name may then cover them with its halo.)
         const name = shortest;
         search: for (const avoid of n.lit || essential ? [true, false] : [true]) for (const dy of [4, -4, 7, -7, 10, -10, 11, -11]) {
            overLines = !avoid;
            label = sides.map(left => labelBox(name, n.x + (left ? -dx : dx), n.y + dy,
               left ? 'end' : 'start', n.lit)).find(b => inBox(b) && free(b));
            if (label) break search;
         }
         overLines = important;
         if (!label && n.lit) label = near.find(b => inBox(b) && free(b, false));
      }
      // A highlighted or essential name with no room yet: on its own row, closer to its dot (the 11-unit gap down
      // to 7), still owned and clear of everything else (Meshullemeth between the mothers' lane and Manasseh).
      if (!label && isSeen && k >= 0.6 && (n.lit || essential)) {
         for (const gap of [9, 8, 7]) {
            label = sides.flatMap(left => variants.map(name => labelBox(name, n.x + (left ? -gap : gap), n.y,
               left ? 'end' : 'start', n.lit))).find(b => inBox(b) && free(b, false));
            if (label) break;
         }
      }
      // Try the last phone slots before deferring to a hairline. Keep those names close enough to
      // their dots to leave the adjacent row available for a grouped stub.
      if (!label && isSeen && k >= 0.6 && (n.lit || essential || married.has(n.id))) {
         if (k <= 1) {
            // Just above a spouse's arch at the edge, with the name still nearest its own ring.
            const shape = labelBox(shortest, 0, 0, 'start', n.lit);
            const above = moveLabel(shape, n.x - shape.right / 2, n.y - 24, 'start');
            if (inBox(above) && inOrder(n, above.y) && free(above, false)) {
               label = above;
               shifted.push({ row: n.row, y: label.y });
            }
            // Keep the 11px height in a narrow gap between dots. Fit the SVG run to its measured box.
            if (!label) for (const dy of [0, -4 / k, 4 / k]) for (const left of sides) {
               if (label) break;
               const b = labelBox(shortest, n.x + (left ? -8 : 8), n.y + dy, left ? 'end' : 'start', n.lit);
               b.textLength = (b.right - b.left - 2 / k) * 0.8;
               if (left) b.left = b.x - b.textLength - 1 / k;
               else b.right = b.x + b.textLength + 1 / k;
               touchPills = true;
               if (inBox(b) && free(b, false)) label = b;
               touchPills = false;
            }
         }
      }
      // A family name off the line stays within 84px and half a row.
      if (!label && isSeen && k >= 0.6 && (n.lit || family.has(n))) label = labelWithLeader(n, shortest, 84, true, !n.lit);
      // Still none: centred over the dot, or under it, in the gap to the next row (Bath-sheba between Maacah and David
      // on a phone at 64%), where it is nearer its own dot than any other.
      if (!label && isSeen && k >= 0.6 && (n.lit || essential)) {
         overLines = true;
         for (const name of variants.length > 1 ? [...variants].reverse() : variants) for (const dy of [-1, 1]) {
            const { right: w, bottom: half } = labelBox(name, 0, 0, 'start', n.lit);
            for (const shift of [0, -0.25, 0.25, -0.5, 0.5, -0.75, 0.75]) {
               // Just clear of its own dot.
               const b = labelBox(name, n.x - w / 2 + shift * w, n.y + dy * (4.5 + half + 0.5 / k), 'start', n.lit);
               if (inBox(b) && freeName(b) && !dots.some(b, 0, other => other !== n) && !shifted.some(other => outOfOrder(n.row, b.y, other.row, other.y)) &&
                  !names.some(b, 1 / k, () => true) && ownsName(n, b, false) && !ownMarriage(n.id, b)) { label = b; break; }
            }
            if (label) break;
         }
         overLines = false;
         if (label) shifted.push({ row: n.row, y: label.y });
      }
      if (!label && isSeen && k >= 0.6 && priority.has(n)) label = ringSearch(true, 1);
      // (A person just outside the box has no name: no fragment of one at the edge, design M2.)
      if (k < 0.6 && !essential && isSeen && search) overviewMisses = label ? 0 : overviewMisses + 1;
      if (!label) return;
      labels.set(n.id, label);
      names.add(label, label);
      if (!label.leader && nameDistance(label, n) > 12 / k) {
         const stem: Span = [n, point(Math.max(label.left, Math.min(n.x, label.right)), label.y)];
         fixed.add(bounds(stem), stem);
      }
   }
   for (const n of first) placeName(n);
   overLines = false;
   const stubs: Stub[] = [];

   // A remote ancestor's dashed link to someone a nearer parent of theirs already reaches adds nothing at the
   // box's edge: Terah does not repeat the sons that Jacob's stub names. Only when that parent really descends from
   // the ancestor: Lois is Timothy's grandmother through Eunice, whose parents are not recorded, so her link stays.
   // (The census checks the same thing on its own.)
   const skips = (l: TreeLink) => l.via === 'ancestor' || l.hiddenCount > 0;
   const rank = (l: TreeLink) => {
      const a = index.get(l.from)!, b = index.get(l.to)!;
      return [-a.row, Number(skips(l)), Math.abs(a.lane - b.lane)];
   };
   const before = (x: number[], y: number[]) => { const i = x.findIndex((v, j) => v !== y[j]); return i >= 0 && x[i] < y[i]; };
   const descent = new Map<string, boolean>();
   const descends = (id: string, ancestor: string) => {
      const key = id + '>' + ancestor;
      let known = descent.get(key);
      if (known === undefined) descent.set(key, known = descendsFrom(layout.people!, id, ancestor));
      return known;
   };
   const remote = (l: TreeLink) => skips(l) && !!layout.people &&
      (incoming.get(l.to) ?? []).some(m => m !== l && index.has(m.from) &&
         (seen(index.get(m.from)!) || seen(index.get(m.to)!)) && before(rank(m), rank(l)) &&
         descends(m.from, l.from));
   undrawn.splice(0, undrawn.length, ...undrawn.filter(l => !remote(l)));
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
   // A second continuation to the same person uses the continuous fallback.
   const namedPeers = new Set<string>();
   const gold = new Bands<{ s: Span; pair: Couple }>();
   const replaced = new Set<Couple>();
   function placeStub(n: TreeNode, peer: TreeNode, lit: boolean, marriage: boolean, other?: { label: Label; stem: Span[] },
      texts?: string[], straight = false) {
      if (namedPeers.has(peer.id) || marriage && !labels.has(n.id)) return;
      // `straight`: a stub for relatives on both sides, its arrow only up or down.
      const lead = Math.sign(peer.lane - n.lane) || (straight ? 1 : 0), dx = straight ? 0 : lead;
      const rowDir = Math.sign(peer.row - n.row), dy = rowDir || -1;
      const offscreen = !seen(peer);
      const arrow = marriage && !rowDir ? dx < 0 ? '←' : '→' :
         dy < 0 ? dx < 0 ? '↖' : dx > 0 ? '↗' : '↑' : dx < 0 ? '↙' : dx > 0 ? '↘' : '↓';
      const full = txt(peer.person.name, locale);
      const short = txt(peer.person.short, locale) || full.replace(/ \([^()]+\)$/, '');
      const offsets = lead ? [[Math.sqrt(527), 7], [Math.sqrt(407), 13], [Math.sqrt(215), 19],
         [30, 7], [30, 10], [14, 22], [16, 10], [12, 14], [10, 21], [27, 16], [24, 21],
         // Bend just past a pill above the dot before heading further up.
         [27, 14, 18, 5], [30, 15, 21, 5], [33, 16, 24, 5]] : [[0, 16], [0, 22], [0, 24]];
      // Allow narrow mouse views to use either side (Athaliah on Jacob at 64%).
      // The arrow still points toward the actual destination.
      const directions = [[lead, dy], ...marriage || offscreen || narrow ? [[lead, -dy], [-lead, dy], [-lead, -dy]] : []];
      // Each text's box measured once, then moved to each place tried.
      const shapes = new Map<string, Label>();
      const shapeOf = (name: string) => {
         let shape = shapes.get(name);
         if (!shape) shapes.set(name, shape = labelBox(marriage ? `= ${name} ${arrow}` : `${arrow} ${name}`, 0, 0, 'start', lit, stubFont, true));
         return shape;
      };
      // The label boxes that fit at a stub's tip, on its side (or either side for an upright stub).
      const sidesAt = (shape: Label, way: number, tip: Point) => {
         let sides: Label[] | undefined;
         for (const side of way ? [way] : BOTH_SIDES) {
            const label = moveLabel(shape, tip.x + side * 3 / k, tip.y, side < 0 ? 'end' : 'start');
            if (inBox(label) && freeName(label, 0.25 / k) && !gold.some(label, 1, ({ s, pair }) =>
               !replaced.has(pair) && !(marriage && (peer === pair.from && n === pair.to || peer === pair.to && n === pair.from)) &&
               hitsBox(s, label, 1)) && !dots.some(label, 1 / k, () => true) &&
               !(other && (overlaps(label, other.label, 0.25 / k) || other.stem.some(s => hitsBox(s, label, 1))))) (sides ??= []).push(label);
         }
         return sides;
      };
      const tried = [...texts ?? new Set([short || full, full])].filter(Boolean);
      // Every test above only fails more for a bigger box: where a box as narrow and as low as the smallest text's
      // does not fit, none of the texts does, and that place is skipped for all of them (Codex round 3 #3).
      const smallest = tried.length > 1 ? { ...shapeOf(tried[0]), name: '', right: Math.min(...tried.map(t => shapeOf(t).right)),
         bottom: Math.min(...tried.map(t => shapeOf(t).bottom)) } : undefined;
      const blocked: boolean[][] = [];
      function attempt(name: string, way: number, riseDir: number, [run, rise, bendX, bendY]: number[], at: [number, number]) {
         const tip = point(n.x + way * run, n.y + riseDir * rise);
         if (smallest && ((blocked[at[0]] ??= [])[at[1]] ??= !sidesAt(smallest, way, tip))) return;
         // The label boxes first: most places fail on them alone, before a curved stem is built and tested against
         // every dot, name and line (most of the drawing's time, Codex round 3 #3). Same order, same result.
         const sides = sidesAt(shapeOf(name), way, tip);
         if (!sides) return;
         const stem = bends(bendX ? [n, point(n.x + way * bendX, n.y + riseDir * bendY), tip] : [n, tip], bendX && bendY <= 0 ? 'x' : 'y');
         if (stem.some(s => !seen(s[0]) || !seen(s[1]) || !clear(s, n.id))) return;
         for (const label of sides) {
            if (stem.some(s => hitsBox(s, label, 1)) ||
               other && stem.some(s => hitsBox(s, other.label, 1) || other.stem.some(t => sharesTrack(s, t)))) continue;
            // A fourth centre in any 150 × 50 screen rectangle would crowd the family.
            if (phone && stubs.filter(s => Math.abs(s.label.left + s.label.right - label.left - label.right) * k < 300 &&
               Math.abs(s.label.y - label.y) * k < 50).length >= 3) continue;
            return { label, stem, node: n, peer, name };
         }
      }
      // The places tried, sideways (`way` not 0) or not; built once per stub.
      const places: Array<number[][] | undefined> = [];
      const placesFor = (way: number) => places[way ? 1 : 0] ??= [
         ...offsets, ...narrowStub && other && way ? [[9, 24]] : [],
         ...way && offscreen ? [[18, 0], [25, 3], [36, 5], [39, 10], [35, 18], [45, 23],
            [49, 3], [64, 0], [64, 6], [64, 12], [64, 18], [64, 24]] : [],
         // A shared stub may reach a little further, still within its own row gap.
         ...texts && offscreen ? way ? [[80, 8], [80, 14], [80, 20], [96, 8], [96, 14], [96, 20]] : [[0, 14, 0, 0]] : [],
         // The last shared stub of a crowded corner: past the row gap just beside the dot (Codex round 3 #2: David's
         // sons named on the 360 and 430px phones' openings), then a longer lead into the next gutter.
         ...way && (marriage || lit || narrow) ?
            [15, 27, 46, 64].flatMap(run => [30, 42, 56].map(rise => [run, rise])) : [],
         ...texts && offscreen && straight && way && n === target ? [[16, 30], [40, 84, 16, 24], [48, 84, 16, 24], ...[14, 21, 28, 32, 48, 62, 78, 105, 127].flatMap(run => [8, 20, 32, 44, 56, 70, 84, 98, 112].flatMap(rise =>
            [[run, rise], [run, rise, 14, 17], [run, rise, 19, 9], [run, rise, 34, 4], [run, rise, 55, 3]]))] : [],
      ];
      for (const name of tried) for (const [d, [way, riseDir]] of directions.entries()) {
         const places = placesFor(way);
         for (let i = 0; i < places.length; i++) {
            const stub = attempt(name, way, riseDir, places[i], [d, i]);
            if (stub) return stub;
         }
      }
   }
   function drawStubs(a: TreeNode, b: TreeNode, lit: boolean, link?: TreeLink) {
      const aSeen = seen(a), bSeen = seen(b);
      const end = bSeen ? placeStub(b, a, lit, !link) : undefined;
      const start = aSeen ? placeStub(a, b, lit, !link, end) : undefined;
      // If either visible end cannot be named, draw a continuous fallback instead.
      if (aSeen && !start || bSeen && !end || !aSeen && !bSeen) return false;
      for (const stub of [end, start]) {
         if (!stub) continue;
         const { label, stem, node, peer } = stub;
         namedPeers.add(peer.id);
         reserve(stem);
         names.add(label, label);
         // A stub has its own solid stem and end ring, never the legal dash (review #7).
         stubs.push({ id: (link ? 'parent/' : 'spouse/') + node.id + '/' + peer.id,
            label, d: path(stem), node, peer, link, lit, dash: '', tip: stem.at(-1)![1], length: linkLength(a, b) });
      }
      return true;
   }
   const atTarget = (link: TreeLink) => link.from === target.id || link.to === target.id;
   const bundleSize = (link: TreeLink) => offscreenPeers.get(offscreenOrigin.get(link) ?? '')?.size ?? 0;
   undrawn.sort((a, b) => Number(b.lit) - Number(a.lit) || bundleSize(b) - bundleSize(a));
   const stubPairs = new Set<string>();
   // Relatives outside the box whose own stubs found no room, by the person in the box and the way they lie.
   const groups = new Map<string, Group>();
   const routes = new Map<TreeLink, Span[]>();
   // Faint ink may pass behind names and pills: the gap with the fewest other people's dots, then names and pills.
   function leastCost(options: Span[][], a: TreeNode, b: TreeNode): [Span[], number] {
      let best = options[0], low = Infinity;
      if (!subpixelRows) for (const route of options) {
         const score = cost(route, a, b, true, low);
         if (score < low) [best, low] = [route, score];
         if (!low) break;
      }
      return [best, low];
   }
   const fellBack = new Set<TreeLink>();
   function drawParentFallback(link: TreeLink) {
      if (fellBack.has(link)) return;
      fellBack.add(link);
      const a = index.get(link.from)!, b = index.get(link.to)!;
      const aSeen = seen(a), bSeen = seen(b);
      const id = a.id + '/' + b.id;
      if (stubPairs.has(id)) return;
      const [route, low] = leastCost(linkGaps(a, b, layout.rowH).slice(0, subpixelRows ? 1 : 12)
         .map(gap => linkBend(a, b, layout.rowH, gap)), a, b);
      // Someone in the box with several relatives outside it names them in shared stubs, placed once the others are.
      const shared = canStub && aSeen !== bSeen && (offscreenPeers.get((aSeen ? a : b).id)?.size ?? 0) > 1;
      // A thin line over other people's dots reads as their link (Athaliah's to Ahaziah down Japheth's lane): named
      // stubs at both ends where possible, otherwise bend between lanes and rows.
      const stubbed = !shared && canStub && (aSeen !== bSeen || low >= 1000) &&
         drawStubs(a, b, link.lit, link);
      let fallback = route;
      if (!stubbed && !subpixelRows && low >= 1000) {
         // Stay with one bend. Aim both controls at the middle of the crossing,
         // then toward either end when another lane occupies the middle.
         let fewest = Infinity;
         for (const fraction of [0.5, 0.35, 0.8, 0.2]) {
            const x = a.x + (b.x - a.x || layout.colW) * fraction;
            const curve: Span = [a, b, point(x, a.y + layout.rowH / 2), point(x, b.y - layout.rowH / 2)];
            if (!clearsDots(curve, a.id, b.id, 5)) continue;
            let hits = 0;
            names.some(bounds(curve), 0, (_, box) => {
               if (hitsBox(curve, box)) hits++;
               return hits >= fewest;
            });
            if (hits < fewest) [fallback, fewest] = [[curve], hits];
            if (!hits) break;
         }
      }
      const faint = { ...link, id: `link/${links.length}`, dash: directDash(link), d: path(fallback), faint: true };
      if (stubbed) stubPairs.add(id);
      else if (canStub && aSeen !== bSeen) {
         // No line runs out of the box: these relatives share one stub, placed once the single ones are.
         const [n, peer] = aSeen ? [a, b] : [b, a];
         // One kind to a stub: children or parents, or (through people not shown) descendants or ancestors.
         const kind: GroupKind = (skips(link) ? ['descendants', 'ancestors'] as const :
            ['children', 'parents'] as const)[aSeen ? 0 : 1];
         const key = [n.id, kind, Math.sign(peer.lane - n.lane), Math.sign(peer.row - n.row) || -1].join('/');
         const group = groups.get(key) ?? { n, kind, peers: [], links: [] };
         if (!group.peers.includes(peer)) group.peers.push(peer);
         group.links.push(link);
         groups.set(key, group);
         routes.set(link, fallback);
      }
      // Stale stub text is hidden during a drag or pinch, when this line shows instead. A link between two people
      // outside the box, or to one outside it, shows only while the tree is dragged.
      const preview = stubbed || canStub && aSeen !== bSeen || !aSeen && !bSeen;
      links.push(preview ? { ...faint, preview: true } : faint);
   }

   const shortName = (p: TreeNode) => txt(p.person.short, locale) || txt(p.person.name, locale).replace(/ \([^()]+\)$/, '');
   function drawGroup({ n, kind, peers, links: group }: Group, straight: boolean) {
      // The nearest first: a parent before a remote ancestor, then the nearer lane.
      peers.sort((p, q) => Math.abs(p.row - n.row) - Math.abs(q.row - n.row) || Math.abs(p.lane - n.lane) - Math.abs(q.lane - n.lane));
      // Up to three names and one localized count. The title names everyone.
      const list = (shown: number) => peers.slice(0, shown).map(shortName).join(', ');
      const options: Array<[string, number]> = [
         ...peers.length <= 3 ? [[list(peers.length), peers.length] as [string, number]] : [],
         ...[3, 2, 1].filter(shown => shown < peers.length).map((shown): [string, number] =>
            [list(shown) + ', ' + more(peers.length - shown), shown]),
      ];
      // A person already named by another continuation contributes only to the count.
      const duplicate = peers.findIndex(peer => namedPeers.has(peer.id));
      if (duplicate >= 0) while (options.length && options[0][1] > duplicate) options.shift();
      if (!options.length) return false;
      const texts = options.map(([text]) => text);
      const lit = group.some(l => l.lit), stub = placeStub(n, peers[0], lit, false, undefined, texts, straight);
      if (!stub) return false;
      const shown = options[texts.indexOf(stub.name)][1];
      const arrow = stub.label.name.slice(0, stub.label.name.length - stub.name.length);
      const parts = peers.slice(0, shown).map((peer, i) => ({ text: (i ? ', ' : arrow) + shortName(peer), peer }));
      if (shown < peers.length) parts.push({ text: stub.name.slice(list(shown).length), peer: peers[shown] });
      for (const peer of peers.slice(0, shown)) namedPeers.add(peer.id);
      reserve(stub.stem);
      names.add(stub.label, stub.label);
      const [a, b] = group[0].from === n.id ? [n, peers[0]] : [peers[0], n];
      stubs.push({ id: 'group/' + n.id + '/' + peers.map(p => p.id).join('+'), label: stub.label, d: path(stub.stem),
         node: n, peer: peers[0], link: group[0], lit, dash: '', tip: stub.stem.at(-1)![1], length: linkLength(a, b),
         group: { kind, peers, parts } });
      return true;
   }
   // Relatives of one kind the same way up or down share a stub: one with a diagonal arrow when they are all on one
   // side, else one pointing straight up or down; failing that, one per side, and what is left straight again.
   const merge = (list: Group[]): Group =>
      ({ n: list[0].n, kind: list[0].kind, peers: [...new Set(list.flatMap(g => g.peers))], links: list.flatMap(g => g.links) });
   function placeGroups() {
      const sides = new Map<string, Group[]>();
      for (const group of groups.values()) {
         const side = [group.n.id, group.kind, Math.sign(group.peers[0].row - group.n.row) || -1].join('/');
         sides.set(side, [...sides.get(side) ?? [], group]);
      }
      groups.clear();
      for (const list of sides.values()) placeSide(list);
   }
   function placeSide(list: Group[]) {
      if (list.length > 1 && drawGroup(merge(list), true)) return;
      const rest = list.filter(group => !drawGroup(group, false));
      if (!rest.length) return;
      const left = merge(rest);
      if (drawGroup(left, true)) return;
      // At a crowded edge with no room for a stub: a link to the next generation close by carries on out of the
      // box, like the trunk; anything further keeps its faint line, the last resort.
      for (const link of left.links) {
         const a = index.get(link.from)!, b = index.get(link.to)!, near = Math.abs(b.row - a.row) === 1 && Math.abs(b.lane - a.lane) <= 2;
         // A link whose pill sits in the child's lane runs into the pill's top, as in the box: its stem goes on to
         // the child (Judah's line to Boaz at the top edge of Jesus's phone tree ran through its "+6").
         const pill = pillForChild.get(b.id)?.find(({ p }) => !p.side && (p.parents ?? [p.parent]).includes(a.id) &&
            (p.kind !== 'hidden' || link.hiddenCount > 0) && pillPlacements.get(p.id)?.d);
         // A pill cut by the box edge cannot take it: the line then stays thin under it.
         const placed = pill && pillPlacements.get(pill.p.id)!;
         const entry = placed && inBox(placed.box) && a.x === placed.entry.x ? placed.entry : undefined;
         const route = entry ? bends([a, entry]) : routes.get(link)!;
         links.push({ ...link, id: `link/${links.length}`, dash: entry ? link.dash : directDash(link),
            d: path(route), routed: true, faint: !near || !!placed && !entry || undefined });
      }
   }
   // Reserve gold arcs before any continuation labels. An off-screen arc
   // remains available for the gesture preview if a named stub replaces it.
   const continuations = new Map<Couple, [Span[], number]>();
   for (const pair of marriageFallbacks) {
      const { from, to } = pair;
      if (!seen(from) && !seen(to)) continue;
      const lifts = from.x === to.x ? [0.45, -0.45, 0.8, -0.8].map(f => f * layout.colW) :
         [...from.row === to.row ? [] : [0], ...[0.62, -0.62, 1.1, -1.1].map(f => f * layout.rowH)];
      const arcs = from.row !== to.row && from.x !== to.x || Math.abs(to.x - from.x) > layout.colW ?
         [-1, 1].map(side => marriageArc(from, to, layout.rowH, layout.colW, side)) : [];
      // Try the turn beside either partner. A long run can then follow the
      // remote row instead of running behind a whole row of generation markers.
      if (arcs.length && from.row !== to.row) for (const side of BOTH_SIDES) {
         arcs.push(marriageArc(to, from, layout.rowH, layout.colW, side).reverse().map(([a, b, c, d]): Span =>
            c && d ? [b, a, d, c] : [b, a]));
      }
      const [route, low] = leastCost([...arcs, ...lifts.map(lift => marriageLines(from, to, lift, layout.colW * 0.35))], from, to);
      for (const s of route) gold.add(bounds(s), { s, pair });
      continuations.set(pair, [route, low]);
   }
   undrawn.filter(atTarget).forEach(drawParentFallback);
   placeGroups();
   undrawn.filter(link => link.lit || narrow && seen(index.get(link.from)!) && seen(index.get(link.to)!)).forEach(drawParentFallback);
   placeGroups();
   const sideNames = k >= 0.6 && trunk.every(n => labels.has(n.id));
   if (sideNames) {
      for (const n of layout.nodes) if (!first.has(n) && seen(n) && (married.has(n.id) || onTrunk(n))) placeName(n);
   }
   overLines = false;
   // Give a long marriage first chance at a short continuation from its named partner.
   const priorityOf = ({ from, to }: Couple) => from === target || to === target ? 3 :
      Math.abs(to.x - from.x) > viewport.right - viewport.left || Math.abs(to.y - from.y) > viewport.bottom - viewport.top ? 2 :
         Number(from.lit || to.lit);
   for (const [pair, [route, low]] of [...continuations].sort(([a], [b]) => priorityOf(b) - priorityOf(a))) {
      const { from, to, stroke } = pair;
      const stubbed = canStub && (!seen(from) || !seen(to) || low >= 1000) && drawStubs(from, to, stroke.lit);
      if (stubbed) replaced.add(pair);
      if (!stubbed || low < 1000) spouses.push({ ...stroke, d: path(route), faint: true, preview: stubbed || undefined });
   }
   if (sideNames) {
      for (const n of layout.nodes) if (!first.has(n) && !labels.has(n.id)) placeName(n);
   }
   overLines = false;
   undrawn.forEach(drawParentFallback);
   placeGroups();
   // The highlighted line is painted over the others where they cross.
   links.sort((a, b) => Number(a.lit) - Number(b.lit));
   return { labels, pills, pillHeight, font, stubFont, declutter,
      links, married, spouses, visible, stubs };
}
