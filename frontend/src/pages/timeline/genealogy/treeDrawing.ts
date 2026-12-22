import { bisector } from 'd3-array';
import { importanceRank } from '../../../timeline/person';
import { txt } from '../../../timeline/format/text';
import { textWidth } from '../../../timeline/scale/packing';
import { LOCALES, type Locale } from '../../../i18n/locales';
import type { Person } from '../../../timeline/contract';
import type { TreeLayout, TreeLink, TreeNode, TreePill } from './treeLayout';
import { nameInTree, shortName as shortOf } from './treeNames';
import { groupBy, kinIds, reach } from './treeUtils';
import { Bands, bends, bounds, clampPosition, hitsBox, inLinkRange, linkBend, linkGaps, linkLength, linkOrder, marriageArc, marriageLines, overlaps, path, point,
   MAX_SPOUSE_ROWS, samplesOf, sharesTrack, type Box, type Point, type Span } from './treeTracks';

export type MeasureName = (text: string, px: number, bold: boolean, italic?: boolean) => { width: number; height: number };

export interface Label extends Box {
   stub?: boolean; name: string; x: number; y: number; anchor: 'start' | 'end' | 'middle'; leader?: string; textLength?: number;
   /** What tells a person from a namesake, in brackets under the name. */
   note?: Label;
}
interface Ink { lit: boolean; dash: string }
interface Stroke extends Ink {
   id: string; d: string; from: string; to?: string; routed?: boolean; faint?: boolean; preview?: boolean;
}
export type GroupKind = 'children' | 'parents' | 'descendants' | 'ancestors' | 'spouses';
interface Group { n: TreeNode; kind: GroupKind; peers: TreeNode[]; links: TreeLink[] }
interface Stub {
   lit: boolean;
   id: string; label: Label; d: string; node: TreeNode; peer: TreeNode; link?: TreeLink;
   /** Where the stem ends, beside the name: a small open ring marks a relative outside the box (review #7). */
   tip: Point;
   stem: Span[];
   length: ReturnType<typeof linkLength>;
   /** A stub for several relatives the same way: the text after the arrow, one part per person (the last may be a count). */
   group?: { kind: GroupKind; peers: TreeNode[]; parts: Array<{ text: string; peer: TreeNode }> };
}
/** A person's name on the drawing: beside their own dot, or on a stub at the dot (`node`) of a relative. */
interface Drawn { n: TreeNode; node: TreeNode; rank: number; label: Label; text: string }
/** Whether `ancestor` is among `id`'s recorded parents or ancestors, however far up (bounded). */
export function descendsFrom(people: ReadonlyMap<string, Person>, id: string, ancestor: string, limit = 2000): boolean {
   return reach(id, next => kinIds(people.get(next), 'anc'), ancestor, limit).has(ancestor);
}

const byImportance = ({ person: a }: TreeNode, { person: b }: TreeNode) =>
   importanceRank[a.importance] - importanceRank[b.importance] || b.importanceScore - a.importanceScore || (a.id < b.id ? -1 : 1);
const skips = (l: TreeLink) => l.via === 'ancestor' || l.hiddenCount > 0;
const directDash = (link: TreeLink) => skips(link) ?
   (link.kind === 'legal' ? '1 3' : '5 3') : link.dash;
const firstRow = bisector(([y]: [number, TreeNode[]]) => y).left;
const firstDot = bisector((n: TreeNode) => n.x).left;

// Horizontal and vertical offsets in screen pixels, in preference order.
// The first three keep a 24px stem with a 3px gap at the text. Then try
// shorter stems, centred groups, and the narrow gaps beside a marker.
const branchSlots = [
   [3 + Math.sqrt(527), 7], [3 + Math.sqrt(407), 13], [3 + Math.sqrt(215), 19],
   [11, 17], [18, 0], [22, 0], [0, 19], [0, 17], [0, 15.5], [0, 16.5], [0, 16], [0, 21], [6, 17], [-2, 16.2], [-1.25, 16.1], [4, 16.3], [4, 17], [5, 15.7], [3, 15.5],
   [13, 0], [11, 0], [9, 0], [8, 0], [9, 12], [13, 8], [14, 4], [12, 4],
];
const childSlots = [...branchSlots, [2, 17]];
// A shallow stem keeps the trunk child named when only the shorter
// translation fits level with the parent.
const trunkChildSlots = [...childSlots, [14, 3]];
// At reduced desktop zoom the smaller names allow a long 11px spouse
// label one pixel closer to its own dot, away from the previous row.
const tightSpouseOffset = 14.5;
// One continuation label costs more than several names or markers.
// At this score look for an alternative even after all labels are in.
const stubPenalty = 300;
// Reserve the fine search for selected relatives, marriages and two visible ends.
const stubSlots = [
   [0, 35.5], [9, 22], [3, 27], ...branchSlots, [18, 11], [3, 18], [3, 17], [3, 16], [3, 15], [6, 16], [7, 17],
   [8, 15.5], [8, 10], [8, 3], [4, 21], [4, 23], [10, 14], [8, 12], [8, 14], [6, 14], [5, 14], [4, 19], [23, 10], [28, 10], [8, 21],
   [6, 11], [4, 11], [9, 17], [8, 16], [7, 16], [8, 18],
   [-5, 16.5], [-10, 17], [-16, 17], [-11, 34], [0, 23.7], [0.5, 14],
];

const edgeSlots = [[-5, 16.75], ...childSlots];
// Only the zoomed-out phone needs the closer count slot first.
const countSlot = [1.75, 16];
const countSlots = [...stubSlots, countSlot];
const compactCounts = [countSlot, ...stubSlots];
// Try the closer offset last on each side and rise, before changing direction.
const columnSlots = [...stubSlots, [0, tightSpouseOffset]];

// Vertical leader offsets in lines, starting near the dot and extending past the outer rows.
const nearOffsets = [0, -0.5, 0.5];
const spreadOffsets = [...nearOffsets, -1, 1, -1.5, 1.5];
const aboveFamily = [...spreadOffsets, -2, -3], belowFamily = [...spreadOffsets, 2, 3];
const aboveRow = [0, -1, -2, -3], belowRow = [0, 1, 2, 3], sameRow = [0];
const leaderGaps = [20, 36, 52, 68, 84, 108, 132, 156, 180];
const staggerOffsets = [4, -4, 7, -7, 10, -10, 11, -11];
const compactOffsets = [0, -4, 4, 8, -8, 1.25];

const distantSpouses = (a: TreeNode, b: TreeNode) => Math.abs(a.row - b.row) > MAX_SPOUSE_ROWS;

const BOTH_SIDES = [1, -1], LEFT_FIRST = [-1, 1];
interface Pill { p: TreePill; box: Box; left: number; w: number; y: number }
interface Couple { from: TreeNode; to: TreeNode; stroke: Omit<Stroke, 'd'> }

/** Direct relatives in this layout, excluding links across hidden generations. */
export function familyIds(layout: TreeLayout, id: string) {
   return new Set([
      ...layout.links.filter(l => !skips(l) && (l.from === id || l.to === id))
         .map(l => l.from === id ? l.to : l.from),
      ...layout.spouses.flatMap(({ a, b }) => a === id ? [b] : b === id ? [a] : []),
   ]);
}

/** Place the selected family and highlighted line before spending the remaining room on continuations and side names. */
export function drawTree(
   layout: TreeLayout,
   index: ReadonlyMap<string, TreeNode>, target: TreeNode, locale: Locale,
   viewport: Box, coverage: Box, k: number, phone: boolean, measure?: MeasureName, more: (count: number) => string = String,
   // The timeline's narrow layout (under 900px), apart from the phone's type and touch: no thin line there runs over
   // other people's dots (Codex round 3 #1).
   narrow = phone) {
   const { rowH, colW, nodes } = layout;
   // Names 12px and stubs 11px on screen at 100% (review #9, Fable: not 13-14px in 28px rows).
   // On a phone zoomed out below 75% the rows are under 21px apart: names drop to 11px there (an overview choice,
   // review I3); stubs stay 11px (Codex round 2 #4).
   const reading = k >= 0.6;
   const mobileType = phone && k > 0.2;
   const font = mobileType ? (k < 0.75 ? 11 : 12) / k : Math.max(12, 8.5 / k);
   // Narrow mouse views also need readable stubs to replace lines that would cross dots at reading scales. The line
   // that tells a person from a namesake has this size too, but never more than the name above it.
   const stubFont = 11 / (phone ? k : Math.min(1, k));
   const manySpouses = target.person.spouses.length > 2;
   const tight = phone && reading && k < 1;
   const declutter = phone && rowH * k < 13.2;
   const overview = !phone && !reading;
   const subpixelRows = rowH * k < 1;
   const pillHeight = declutter ? 14 : Math.min(16, Math.max(14, font + 2));
   // (A name's glyphs reach about .55 of its size from its row: with 12px names a pill still sits halfway between rows.)
   const pillOffset = declutter ? rowH / 2 :
      Math.max(rowH / 2, pillHeight / 2 + font * 0.55 + 0.25);
   const inView = (b: Box) => overlaps(coverage, b);
   const clampLeft = (x: number, w: number) => clampPosition(x, viewport.left + 2 / k, viewport.right - 2 / k - w);
   const inBox = (b: Box) => b.left >= viewport.left + 2 / k && b.right <= viewport.right - 2 / k &&
      b.top >= viewport.top && b.bottom <= viewport.bottom;
   const seen = (n: Point) => n.x >= viewport.left && n.x <= viewport.right && n.y >= viewport.top && n.y <= viewport.bottom;
   const dotBox = (n: Point, rx: number, ry = rx): Box =>
      ({ left: n.x - rx, top: n.y - ry, right: n.x + rx, bottom: n.y + ry });
   const visible = new Set(nodes.filter(n => inView(dotBox(n, 10))).map(n => n.id));
   const pairs = layout.spouses.filter(({ a, b }) => inView(bounds([index.get(a)!, index.get(b)!])) ||
      visible.has(a) || visible.has(b)).sort((a, b) =>
      Number(b.a === target.id || b.b === target.id) - Number(a.a === target.id || a.b === target.id));
   const married = new Set(pairs.flatMap(pair => [pair.a, pair.b]));
   // At fit scale a single name can span a hundred generation rows.
   const names = new Bands<Label>(Math.max(28, font));
   const markers = new Bands<TreePill>();
   // Every drawn span, for shared-track checks; then the ones names must avoid (pill stems, stubs) and the family
   // lines, which a name avoids when it can and otherwise covers with its halo. A marriage line is never under the
   // name of either partner.
   const tracks = new Bands<Span>(), fixed = new Bands<Span>();
   const lines = new Bands<Span>(), protectedLines = new Bands<Span>();
   const protectRoute = (route: Span[], obstacles = protectedLines) => {
      for (const s of route) obstacles.add(bounds(s), s);
   };
   const wed = new Bands<{ s: Span; a: string; b: string }>();
   const ownMarriage = (id: string, b: Box) => wed.some(b, 1, ({ s, a, b: c }) => (a === id || c === id) && hitsBox(s, b, 1));
   // The full index also protects against dots just beyond the culled drawing.
   const rows = [...groupBy(nodes, n => n.y)].sort(([a], [b]) => a - b);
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
   // Use one point index for lines, markers and names. Edges may touch, so
   // check the exact padded footprint after locating candidate centres.
   const touchesDot = (box: Box, except?: TreeNode, pad = 0) =>
      someDot(box, 10 + pad, other => other !== except && overlaps(box, dotBox(other, 10), pad));
   function clearsDots(s: Span, a: string, b?: string, radius = 10.25) {
      // Query the dot index once per span. Only sample a bend if a non-endpoint
      // dot is inside its control box, then test the same chords against that dot.
      return !someDot(bounds(s), radius, n => n.id !== a && n.id !== b && hitsBox(s, dotBox(n, radius)));
   }
   const clear = (s: Span, a: string) => {
      const area = bounds(s);
      return clearsDots(s, a) && !names.hasBoxHitBy(s, 1, area) && !markers.hasBoxHitBy(s, 1, area) &&
         !tracks.some(area, 1, other => sharesTrack(s, other));
   };
   const reserve = (route: Span[], kind = fixed) => route.forEach(s => {
      const box = bounds(s);
      tracks.add(box, s);
      kind.add(box, s);
   });
   // A line drawn another way after all no longer blocks its old place.
   const forget = (route: Span[]) => {
      for (const band of [tracks, fixed, lines, passable]) for (const s of route) band.remove(s);
   };
   const links: Stroke[] = [], spouses: Stroke[] = [];
   const pillPlacements = new Map<string, { box: Box; entry: Point; d: string }>();
   const parentOfPill = (p: TreePill, id: string) => (p.parents ?? [p.parent]).includes(id);
   const incoming = groupBy(layout.links, l => l.to);
   const labels = new Map<string, Label>();
   const drawn: Drawn[] = [];
   const labelMetrics = new Map<string, { width: number; height: number }>();
   const moveLabel = (shape: Pick<Label, 'name' | 'right' | 'bottom'>, x: number, y: number, anchor: Label['anchor']): Label => ({
      name: shape.name, x, y, anchor,
      left: anchor === 'end' ? x - shape.right : x - 1 / k, right: anchor === 'end' ? x + 1 / k : x + shape.right,
      top: y - shape.bottom, bottom: y + shape.bottom });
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
      return moveLabel({ name, right: w, bottom: half }, x, y, anchor);
   }
   const lit = nodes.filter(n => n.lit);
   const ends = layout.ends?.map(id => index.get(id)) ?? BOTH_SIDES.map(dir =>
      lit.reduce<TreeNode | undefined>((a, n) => !a || dir * (n.row - a.row) < 0 ? n : a, undefined));
   const priority = new Set([target, ...ends]);
   const distance = (n: TreeNode) => Math.abs(n.row - target.row);
   const nearbyBranch = (n: TreeNode) => distance(n) <= 8 && (n.person.children.length > 1 || n.person.importance === 'major');
   const sideParent = (n: TreeNode) => Number(n.person.sex === 'female' && n.person.importance !== 'major');
   const endpoints = (l: TreeLink) => [index.get(l.from)!, index.get(l.to)!];
   const atTarget = (link: TreeLink) => link.from === target.id || link.to === target.id;
   const directFamily = new Set(layout.links.filter(l => l.lit && atTarget(l))
      .map(l => l.from === target.id ? l.to : l.from));
   // Fit scale has room for only part of the highlight. The selected person's own line (the lane most of the
   // highlight runs down) and the people within three generations name first; then the immediate family and
   // nearby branches. The others, mostly mothers in their own lanes, take the room that is left, on their own side
   // of that line.
   const spine = [...groupBy(lit, n => n.lane).values()].reduce((a, b) => b.length > a.length ? b : a, [] as TreeNode[]);
   const { lane: trunkLane, x: trunkX } = spine[0] ?? target;
   const onTrunk = (n: TreeNode) => n.lane === trunkLane;
   if (!reading) lit.sort((a, b) =>
      (k >= 0.5 ? Number(onTrunk(b) && b.person.children.length > 5) - Number(onTrunk(a) && a.person.children.length > 5) : 0) ||
      Number(onTrunk(b) || distance(b) <= 3) - Number(onTrunk(a) || distance(a) <= 3) ||
      Number(directFamily.has(b.id)) - Number(directFamily.has(a.id)) ||
      (layout.ends ? 0 : sideParent(a) - sideParent(b) ||
         Number(nearbyBranch(b)) - Number(nearbyBranch(a)) ||
         Number(b.person.children.length > 1) - Number(a.person.children.length > 1) ||
         (nearbyBranch(a) && nearbyBranch(b) ? txt(b.person.name, locale).length - txt(a.person.name, locale).length : 0)) ||
      distance(a) - distance(b));
   // At reading scale, prioritize parents and spouses, then the highlighted trunk, children and other highlighted names.
   const family = new Set(!reading ? [] : [...familyIds(layout, target.id)].map(id => index.get(id))
      .filter((n): n is TreeNode => !!n && n !== target)
      // The one nearest the side of the box has the fewest places for a name: it chooses first (Maacah at the left
      // edge beside Bath-sheba).
      .sort((a, b) => Math.min(a.x - viewport.left, viewport.right - a.x) - Math.min(b.x - viewport.left, viewport.right - b.x)));
   const close = new Set([...target.person.spouses, ...target.person.parents.map(p => p.person)]);
   const trunk = lit.filter(n => onTrunk(n) && seen(n));
   const first = new Set(!reading ? [target, ...lit.filter(n => close.has(n.id)), ...priority, ...lit] : [target,
      ...[...family].filter(n => close.has(n.id)), ...trunk, ...family, ...lit.filter(seen).sort((a, b) => b.x - a.x), ...nodes.filter(n => onTrunk(n) && seen(n))]);
   // Measure to the name's centreline. At fit scale the text can be taller
   // than a generation gap, even when it is aligned with the right row.
   const nameDistance = (b: Label, n: Point) =>
      Math.hypot(Math.max((b.anchor === 'start' ? b.x : b.left) - n.x, 0,
         n.x - (b.anchor === 'end' ? b.x : b.right)), n.y - b.y);
   const nameStem = (n: Point, b: Label): Span => [n, point(clampPosition(n.x, b.left, b.right), b.y)];
   function ownsName(n: TreeNode, b: Label, sideGutter = reading) {
      if (sideGutter && b.right <= n.x && someDot({ ...b, left: b.left - 60 / k, right: n.x, top: n.y - 1, bottom: n.y + 1 },
         0, other => other !== n && other.row === n.row && other.x < n.x && other.x >= b.left - 60 / k)) return false;
      const nearest = nameDistance(b, n);
      if (k >= 0.5 && nearest > Math.max(16, 13 / k)) return false;
      if (nearest > 12 / k) {
         const toName = nameStem(n, b), area = bounds(toName);
         if (markers.hasBoxHitBy(toName, 0, area) || names.hasBoxHitBy(toName, 0, area)) return false;
      }
      // Clearly nearer: at 60% and over by 4px on screen, so a name in the gap between two dots on a row is not read as
      // the other one's (Bath-sheba's name ending by Maacah's ring on a phone at 80%).
      const margin = (!reading ? 0.005 : 4) / k;
      return !someDot(b, nearest + margin, other => other !== n && nameDistance(b, other) < nearest + margin);
   }
   const shortName = ({ person }: TreeNode) => shortOf(person, locale);
   // Keep a small allowance above 80% for the difference between
   // hinted canvas advances and the browser's shaped SVG glyphs.
   function condense(b: Label) {
      b.textLength = (b.right - b.left - 2 / k) * 0.814;
      if (b.anchor === 'end') b.left = b.x - b.textLength - 1 / k;
      else b.right = b.x + b.textLength + 1 / k;
   }
   // Leave the first adjacent slot for each priority name. A marker can slide
   // along its gap, whereas the name has to stay close to this particular dot.
   const slots = new Bands<string>();
   const planned = new Map<string, Label>();
   for (const n of k < 0.5 ? [target] : new Set([...first, ...nodes.filter(n => onTrunk(n) || married.has(n.id))])) {
      if (!n || !seen(n)) continue;
      const name = shortName(n);
      // Leave the continuation side clear under a large family. A partner near
      // the edge similarly needs the inside slot before the next sibling.
      const left = onTrunk(n) && n.row > target.row && n.row <= target.row + 3 && target.person.children.length > 5 ||
         pairs.some(p => p.a === n.id && (n === target || seen(index.get(p.b)!) && (!onTrunk(n) || index.get(p.b)!.person.spouses.length > 4))) &&
         (n === target || !pairs.some(p => p.b === n.id));
      for (const dir of left ? LEFT_FIRST : BOTH_SIDES) {
         const b = labelBox(name, n.x + dir * 8, n.y, dir < 0 ? 'end' : 'start', n.lit);
         if (touchesDot(b, n, 3 / k) || !inBox(b)) {
            condense(b);
         }
         const shift = clampPosition(0, viewport.top - b.top, viewport.bottom - b.bottom);
         b.y += shift;
         b.top += shift;
         b.bottom += shift;
         if (inBox(b) && ownsName(n, b, false) && !touchesDot(b, n) && !slots.some(b, 0)) {
            slots.add(b, n.id);
            planned.set(n.id, b);
            break;
         }
      }
   }
   const blockedPill = (box: Box) =>
      markers.some(box, 3) ||
      someDot(box, 8, n => overlaps(box, dotBox(n, married.has(n.id) ? 8 : 6, 6))) || tracks.hasSpanHitting(box);
   const pills: Pill[] = (overview ? [] : layout.pills.flatMap(p => {
      const child = index.get(p.child)!;
      // Preserve the established anchors, including the chain of side markers. When wider
      // zoom-specific boxes no longer fit, move the pill together with its own local stem.
      const w = declutter ? p.w : Math.max(p.w, textWidth(p.label, font) + 10);
      const y = p.y + rowH / 2 - pillOffset, top = y - pillHeight / 2;
      const left = p.side ? Math.min(child.x - 10, (p.after ? pillPlacements.get(p.after.id)?.box.left ?? Infinity : Infinity) - 4) - w
         : child.x - w / 2;
      if (!inView({ left: Math.min(left, coverage.right), right: Math.max(left + w, child.x),
         top: Math.min(top, child.y), bottom: Math.max(top + pillHeight, child.y) }) && !visible.has(child.id)) return [];
      // At full size the centered marker fits into the normal row gap, including
      // between two names (only the font's vertical padding reaches its edge).
      let protect = k < 1 || p.side;
      function placement(dx: number, dy: number) {
         const box = { left: left + dx, right: left + dx + w, top: top + dy, bottom: top + dy + pillHeight };
         if (protect && slots.some(box, 0) || blockedPill(box)) return;
         const centre = (box.left + box.right) / 2;
         for (const exitX of [Math.min(box.right - 4, Math.max(box.left + 4, child.x)), centre, box.left + 4]) {
            // At the top edge the marker may have to sit beside the child.
            const exit = child.y < box.bottom ? point(child.x < centre ? box.left : box.right, (box.top + box.bottom) / 2) :
               point(exitX, box.bottom);
            const stem = bends([exit, child]);
            if (stem.every(s => !hitsBox(s, box) && (!protect || !slots.hasBoxHitBy(s, 0)) && clear(s, child.id))) {
               return { box, stem, entry: point(p.side ? exitX : centre, box.top) };
            }
         }
      }
      // At an inline marker beside a distant parent, leave the opposite
      // side of the junction available for the two continuation stems.
      const offset = tight && married.has(child.id) && child.x - viewport.left < colW ? -24 : reading && !p.side && child.lit && married.has(child.id) &&
         incoming.get(child.id)?.some(l => !seen(index.get(l.from)!)) ? 12 : 0;
      let place = placement(offset, 0);
      // A finite set of nearby row gaps first, then an outward horizontal scan.
      for (let step = 1; !place && step <= 16; step++) {
         // Keep consecutive markers on the left of the highlighted lane to leave space for names on the right.
         for (const direction of p.side || tight && child.lit ? LEFT_FIRST : BOTH_SIDES) {
            place = placement(direction * step * 6, 0) ?? placement(direction * step * 6, 3) ??
               placement(direction * step * 6, -3);
            if (place) break;
         }
      }
      if (!place) {
         // Try the next gap with its own local stem before borrowing a planned slot,
         // leaving its name to try the other side or a leader.
         if (p.side) for (let d = 0; !place && d <= 96; d += 6) {
            place = placement(-d, rowH) ?? placement(d, rowH);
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
         const x = clampLeft(place.box.left, w);
         const y = clampPosition(place.box.top, viewport.top + pad, viewport.bottom - pad - pillHeight);
         if (x !== place.box.left || y !== place.box.top) {
            if (tight && child.y - viewport.top < rowH && married.has(child.id)) protect = false;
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
         while (blockedPill(box)) {
            box = { ...box, left: box.left + 8, right: box.right + 8 };
         }
         place = { box, stem: [], entry: point((box.left + box.right) / 2, box.top) };
      }
      const relevant = incoming.get(p.child)?.filter(l => parentOfPill(p, l.from) &&
         (p.kind !== 'gap' || l.via === 'ancestor')) ?? [];
      const ink = { lit: relevant.some(l => l.lit), dash: p.dash };
      const { box, stem, entry } = place;
      const d = path(stem);
      pillPlacements.set(p.id, { box, entry, d });
      markers.add(box, p);
      reserve(stem);
      if (d) links.push({ id: p.id, d, ...ink, from: p.parent, to: p.child });
      return [{ p, box, left: box.left, w, y: (box.top + box.bottom) / 2 }];
   }));
   const pillForChild = groupBy(pills, item => item.p.child);
   // Marriages (prototype rule): on one row and at most two lanes apart, a double gold line, arched over a person
   // between them. Any other couple, or one with a partner outside the box, gets named stubs ("= Maacah ←"), or a
   // faint arc, once the names are placed.
   const keep = new Bands<TreeNode>();
   const marriageFallbacks: Couple[] = [];
   for (const { a, b } of pairs) {
      const from = index.get(a)!, to = index.get(b)!, lanes = Math.abs(to.lane - from.lane);
      const stroke = { id: a + '/' + b, from: a, to: b, lit: from.lit && to.lit, dash: '' };
      if (from.row !== to.row || lanes > 2 || reading && (seen(from) !== seen(to) ||
         (from === target || to === target) && manySpouses)) {
         if (reading && distantSpouses(from, to)) {
            const n = from.y > to.y ? from : to;
            if (seen(n) && n !== target) keep.add(dotBox(point(n.x, n.y + 17 / k), 42 / k, 9 / k), n);
         }
         marriageFallbacks.push({ from, to, stroke });
         continue;
      }
      const over = lanes === 2 && someDot(bounds([from, to]), 0, n => n.row === from.row && n.lane === Math.min(from.lane, to.lane) + 1);
      const route = marriageLines(from, to, over ? rowH * 0.62 : 0, colW * 0.35);
      // Route a side couple over the intervening person only after that person's distant spouse has a slot.
      if (reading && over && from !== target && to !== target ||
         route.some(s => markers.hasBoxHitBy(s) ||
            slots.some(bounds(s), 1, (id, box) => (id === a || id === b) && hitsBox(s, box, 1)))) {
         marriageFallbacks.push({ from, to, stroke });
         continue;
      }
      reserve(route, lines);
      protectRoute(route);
      for (const s of route) wed.add(bounds(s), { s, a, b });
      spouses.push({ ...stroke, d: path(route) });
   }

   // Parent links (prototype `bend`): straight down the parent's lane, one S-bend across one generation gap, straight
   // down into the child. The gap is the only choice: below the parent first (where a branch's own lane starts), then
   // above the child. No route ever detours around a name or a pill; a link that would cross another person's dot or
   // run along another line is shown by its pill or by named stubs instead.
   let undrawn: TreeLink[] = [];
   const parentBends = new Map<Stroke, Span[]>();
   // Lines off the highlighted path that may still turn once every label is placed.
   const flexibleLinks = new Map<Stroke, Span[]>();
   const usedPills = new Set<string>();
   const painted = new Set<string>();
   // Where a name goes by default: right of its dot.
   const nameSlot = (n: Point): Box => ({ left: n.x + 6, right: n.x + 6 + 3 * font, top: n.y - font * 0.65, bottom: n.y + font * 0.65 });
   // Stop as soon as the route cannot beat its best alternative.
   function cost(route: Span[], a: TreeNode, b: TreeNode, placed = false, bound = Infinity) {
      let total = 0;
      for (const s of route) {
         if (total >= bound) return total;
         if (!clearsDots(s, a.id, b.id) && (total += 1000) >= bound) return total;
         // Below a pixel per generation shared runs and pills cannot be told apart.
         if (subpixelRows) continue;
         const area = bounds(s);
         if (keep.hasBoxHitBy(s, 1, area)) total += 120;
         // Keep marriage arcs clear of generation markers, even a single one.
         if (markers.hasBoxHitBy(s, 1, area)) total += placed ? 80 : 1;
         // A bend that cuts the corner of either end's name: the variant that drops or reaches straight wins.
         if (total >= bound) return total;
         if (hitsBox(s, nameSlot(a)) || hitsBox(s, nameSlot(b))) total += 10;
         if (total >= bound) return total;
         // A continuation is also a name. Only look for the extra penalty
         // on spans that actually hit text and can still beat the bound.
         if (placed && names.hasBoxHitBy(s, 1, area)) {
            total += 12;
            if (total < bound && names.some(area, 1, (name, box) => !!name.stub && hitsBox(s, box, 1))) total += stubPenalty;
         }
         if (total < bound && tracks.some(area, 1, other => sharesTrack(s, other))) total += placed ? 2 : 100;
      }
      return total;
   }
   for (const link of [...layout.links].sort((a, b) => linkOrder(a, b, index))) {
      const [a, b] = endpoints(link);
      if (!visible.has(a.id) && !visible.has(b.id) && !inView(bounds([a, b]))) continue;
      const matching = pillForChild.get(b.id)?.filter(({ p }) => parentOfPill(p, a.id) &&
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
      const rooms = subpixelRows ? [[0, 0]] : Math.abs(end.x - a.x) <= colW * 1.01 ? near :
         [[0, 0], [room, 0], [0, room], [room, room]];
      // An expanded gap still represents one generation. Let the siblings
      // fan out across its full height instead of sharing a vertical track.
      const step = b.row === a.row + 1 && end === b ? b.y - a.y : rowH;
      // Drop below the parent before bending across the space for a spouse count.
      if (step > rowH && b.row === target.row && !link.lit && !phone && k >= 0.75) rooms.unshift([room, 0]);
      search: for (const gap of subpixelRows ? [0] : linkGaps(a, end, step)) for (const [head, tail] of rooms) {
         const route = linkBend(a, end, step, gap, head, tail), score = cost(route, a, b, false, low);
         if (score < low) [best, low] = [route, score];
         if (!low) break search;
      }
      // A link to someone outside the box gets named stubs instead (or its pill stands for it); a straight run down
      // one lane carries on past the edge, like the trunk.
      if (low >= 100 || reading && seen(a) !== seen(b) && (!inline && (a.x !== b.x || a === target || b === target) || Math.abs(a.y - b.y) > rowH || Math.abs(a.x - b.x) > colW * 2)) {
         if (!hasPill) undrawn.push(link);
         continue;
      }
      if (inline) usedPills.add(inline);
      reserve(best!, lines);
      if (link.lit) protectRoute(best!);
      links.push({ ...inline ? link : { ...link, dash: directDash(link) }, id: `link/${links.length}`, d: path(best!),
         routed: a.x !== end.x || !!inline, faint: !!inline && !seen(a) && !seen(b) || undefined });
      if (reading && k < 1 && !inline && !link.lit && married.has(b.id) && Math.abs(a.x - b.x) === colW) {
         parentBends.set(links.at(-1)!, best!);
      }
      if (reading && !inline && !link.lit) flexibleLinks.set(links.at(-1)!, best!);
   }
   // Leave the continuation side open when a highlighted relationship points
   // across the tree to an offscreen person. The dot still gets its own name first.
   // The first nearby partner fixes the preferred side for each dot.
   const nameSides = new Map<string, number[]>();
   for (const { a, b } of pairs) {
      const left = index.get(a)!, right = index.get(b)!;
      if (left.row !== right.row || right.lane - left.lane < 1 || right.lane - left.lane > 2) continue;
      if (!nameSides.has(a)) nameSides.set(a, LEFT_FIRST);
      if (!nameSides.has(b)) nameSides.set(b, BOTH_SIDES);
   }
   if (reading) for (const link of layout.links) {
      if (!link.lit) continue;
      const [a, b] = endpoints(link);
      if (linkLength(a, b) !== 'long') continue;
      const [left, right] = a.lane < b.lane ? [a, b] : [b, a];
      // (Not for a child in a column of names down one lane, such as a king whose mother is off to the right:
      // the column keeps its side and her stub finds room elsewhere.)
      const column = left === b && (incoming.get(b.id) ?? []).some(m => m !== link && index.get(m.from)?.lane === b.lane &&
         seen(index.get(m.from)!));
      if (left.lane < right.lane && seen(left) && !seen(right) && !column && !nameSides.has(left.id)) nameSides.set(left.id, LEFT_FIRST);
   }
   // Compressed names can otherwise read as one phrase on the same baseline.
   // Use a halo over a line only after trying the clear slots. The name's
   // collision box includes the line height, so its edges can touch a marker.
   // A placed label (`self`) making room for its arrow may come 1px nearer a row, or stay on the one it shares.
   const pillGap = (b: Box): Box => ({ ...b, top: b.top + 1.5 / k, bottom: b.bottom - 1.5 / k });
   const freeName = (b: Label, overLines: boolean, touchPills = false, self?: Label) => !names.some(b, 12 / k, other => other !== self &&
      (overlaps(other, b, (b.stub && Math.abs(other.y - b.y) >= 14 / k ? 1 : 2) / k) ||
      other.stub !== b.stub && Math.abs(other.y - b.y) < (self ? 8 : 9) / k && !(self && Math.abs(other.y - self.y) < 8 / k))) &&
      !markers.some(touchPills ? pillGap(b) : b, touchPills ? 0 : 1 / k) &&
      !fixed.hasSpanHitting(b) && (overLines || !lines.hasSpanHitting(b));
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
   const away = (n: TreeNode) => !reading && n.lit && !onTrunk(n) && !priority.has(n) ? [n.x < trunkX ? -1 : 1] : undefined;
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
   function labelWithLeader(n: TreeNode, name: string, maxGap: number, overLines: boolean, spread = false, near = false): Label | undefined {
      const atTop = n.y <= firstRowY, atBottom = n.y >= lastRowY;
      const dys = near ? nearOffsets : spread ? (atTop ? aboveFamily : atBottom ? belowFamily : spreadOffsets) :
         atTop ? aboveRow : atBottom ? belowRow : sameRow;
      // (The selected line's own names try the right first, leaving the left to the mothers' lanes.)
      const ways = away(n) ?? (n.x < target.x || !onTrunk(n) && n.x === target.x ? LEFT_FIRST : BOTH_SIDES);
      for (const gap of leaderGaps.filter(gap => gap <= maxGap)) for (const side of ways) for (const dy of dys) {
         const label = labelBox(name, n.x + side * gap / k, n.y + dy * font, side < 0 ? 'end' : 'start', n.lit);
         if (!inBox(label) || touchesDot(label) || !freeName(label, overLines) || ownMarriage(n.id, label) ||
            (dy ? !inOrder(n, label.y) : shifted.some(other => outOfOrder(n.row, label.y, other.row, other.y)))) continue;
         // From 60% a name on a hairline never stands on the row of someone else not named yet, within one name width:
         // there it reads as theirs ("Natan" in Solomon's place on a phone at 64%, design round 2 I-A).
         const w = label.right - label.left;
         // (Half a row off, between two rows, it stands on neither.)
         if (reading && someDot({ ...label, left: label.left - w, right: label.right + w }, rowH / 2,
            other => other !== n && !labels.has(other.id) && Math.abs(other.y - label.y) < rowH * 0.49 &&
               other.x >= label.left - w && other.x <= label.right + w)) continue;
         const leader: Span = [n, point(label.x - side * 3 / k, label.y)];
         // In the overview a hairline may pass the specks of people who are not highlighted, never a highlighted dot;
         // from 60% no one else's dot (Codex round 2 #2).
         const area = bounds(leader), r = 10.25;
         if (someDot(area, r, other => other !== n && (other.lit || reading) &&
               hitsBox(leader, dotBox(other, r))) ||
            markers.hasBoxHitBy(leader, 1, area) || tracks.some(area, 1, other => sharesTrack(leader, other)) ||
            leaders.some(other => crosses(leader, other)) || names.hasBoxHitBy(leader, 0, area)) continue;
         leaders.push(leader);
         if (dy) shifted.push({ row: n.row, y: label.y });
         reserve([leader]);
         return { ...label, leader: path([leader]) };
      }
   }
   let byShortName: Map<string, TreeNode[]> | undefined;
   let overviewMisses = 0;
   // Small highlights have bounded work. A wall clock cutoff there dropped different names on busy devices.
   // Keep the time guard for large descendant sets in addition to the consecutive miss limit.
   const overviewDeadline = !reading && lit.length > 100 ? performance.now() + 25 : Infinity;
   function markerNudges(b: Label) {
      const xs: number[] = [];
      markers.some(b, 1 / k, (_, box) => {
         xs.push(b.anchor === 'end' ? box.left - 2 / k : box.right + 2 / k);
         return false;
      });
      return xs;
   }
   function placeName(n: TreeNode | undefined) {
      if (!n || !inView(dotBox(n, colW, rowH))) return;
      const essential = priority.has(n) || family.has(n) || reading && onTrunk(n), isSeen = seen(n);
      if (!reading && !n.lit && !essential) return;
      // Keep trying each name on its own row after the extra search runs out
      // of time or hits a run of misses. Priority names get the full search.
      const search = reading || essential || !subpixelRows && overviewMisses < 40 && performance.now() < overviewDeadline;
      const full = txt(n.person.name, locale), shortest = shortName(n);
      // The short form ("Jehoash" for "Jehoash (king of Judah)") first when no one else in the tree shares it, so a
      // name does not change as the tree is panned.
      const unique = reading && !!n.person.short && (byShortName ??= groupBy(nodes, shortName)).get(shortest)?.length === 1;
      const variants = full.includes(' (') && full.endsWith(txt(target.person.name, locale) + ')') ? [shortest] : unique ? [shortest, full] : [...new Set([full, shortest])];
      const dx = n === target && reading ? Math.max(12, 12 / k) : 11;
      const own = away(n);
      const sides = own ?? nameSides.get(n.id) ?? BOTH_SIDES;
      const reversed = [...variants].reverse();
      const adjacent = (name: string, side: number, y: number, gap = dx) =>
         labelBox(name, n.x + side * gap, y, side < 0 ? 'end' : 'start', n.lit);
      // A name moved to the left tries its short form first.
      const choices = (y: number, gap = dx) => sides.flatMap(side => (side < 0 && !unique ? reversed : variants)
         .map(name => adjacent(name, side, y, gap)));
      let overLines = !reading, touchPills = false;
      const free = (b: Label, sideGutter = reading, marriage = true) =>
         !shifted.some(other => outOfOrder(n.row, b.y, other.row, other.y)) && !touchesDot(b, n) &&
         freeName(b, overLines, touchPills) && ownsName(n, b, sideGutter) &&
         !(marriage && ownMarriage(n.id, b));
      const noOwnDot = (b: Label) => !overlaps(b, dotBox(n, n === target ? 10 : 5));
      // At fit scale a single screen-space name can cover several rows.
      // Search farther there and allow the halo over the person's own marriage.
      const ringSearch = (avoidMarriage = reading) => {
         for (let ring = 1; ring <= (reading ? 1 : 8); ring++) {
            for (let dx = -ring; dx <= ring; dx++) for (let dy = -ring; dy <= ring; dy++) {
               if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
               const candidate = labelBox(shortest, n.x + dx * font, n.y + dy * font, dx < 0 ? 'end' : 'start', n.lit);
               if (inBox(candidate) && noOwnDot(candidate) && free(candidate, reading, avoidMarriage)) return candidate;
            }
         }
      };
      const compact = (side: number, dy = 0) => {
         const b = adjacent(shortest, side, n.y + dy, 5.5);
         condense(b);
         return b;
      };
      const near = choices(n.y);
      const beside = (gutter = reading, marriage = true, anchor?: Label['anchor']) =>
         near.find(b => (!anchor || b.anchor === anchor) && inBox(b) && free(b, gutter, marriage));
      const slot = planned.get(n.id);
      // At small desktop scales two names can share the space between lanes
      // if the left-facing trunk name also uses the compact slot.
      if (slot?.anchor === 'end' && onTrunk(n) && n !== target && !phone && k < 0.75 && reading) {
         near.unshift(compact(-1));
      }
      if (slot) near.sort((a, b) => Number(a.anchor !== slot.anchor) - Number(b.anchor !== slot.anchor));
      let label = beside(reading, true, slot?.anchor);
      const primary = essential || n.lit, important = primary || married.has(n.id);
      if (!label && (slot || reading)) {
         overLines = important;
         if (slot) label = beside(false, true, slot.anchor) ?? (free(slot, false) ? slot : undefined);
         label ??= beside();
         touchPills = true;
         label ??= beside();
         touchPills = false;
         // A partner whose marriage line takes the right side: the name goes left of the dot, in the gap to the
         // next dot on the row if it is still nearer its own dot.
         if (married.has(n.id)) label ??= beside(false, true, 'end');
      }
      if (!label && search && !reading && isSeen) {
         // Compressed rows can put another dot within the same line of text.
         // Use the opposite gutter before extending past that person's label.
         const ways = own ?? (someDot(dotBox(n, 1, rowH / 2), 0, other => other !== n) ?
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
         nudge: for (const b of near) for (const x of markerNudges(b)) {
            const moved = labelBox(b.name, x, b.y, b.anchor, n.lit);
            if (Math.abs(x - n.x) < colW / 2 && inBox(moved) && free(moved)) {
               label = moved;
               break nudge;
            }
         }
      }
      if (!label && search && primary && isSeen) {
         const fits = (b: Label) => inBox(b) && noOwnDot(b) && free(b);
         for (const b of near) {
            const left = clampLeft(b.left, b.right - b.left);
            const moved = labelBox(b.name, b.x + left - b.left, b.y, b.anchor, n.lit);
            if (fits(moved)) { label = moved; break; }
         }
         for (const offset of [-0.5, 0.5, -0.85, 0.85]) {
            if (label) break;
            label = choices(n.y + offset * font).find(fits);
         }
         if (!label && essential) label = ringSearch();
      }
      // A name near the selection or on its line with no room on its row: a hairline to it, on the same row (so
      // names still read in generation order). Within three generations of the selection the name may also sit
      // half a line or more above or below its row, still in generation order (not where whole generations share
      // a pixel: there such a step would jump several rows).
      const nearby = directFamily.has(n.id) || n.lit && (distance(n) <= 8 || onTrunk(n));
      if (!label && !reading && isSeen && (essential || nearby)) {
         label = labelWithLeader(n, shortest, k >= 0.5 ? 84 : 180, overLines, !essential && !subpixelRows && distance(n) <= 3);
      }
      if (!label && isSeen && reading) {
         // The row may be blocked on both sides by pills or neighbouring names.
         // Keep the shortest label close to the dot and retry on either side (11: just above or below a
         // partner's own marriage lines).
         // (Off its row a name keeps clear of the family lines: Sarah under Abraham's line to Ishmael reads as if it
         // were on that line. Only a highlighted or essential name may then cover them with its halo.)
         search: for (const avoid of primary ? [true, false] : [true]) for (const dy of staggerOffsets) {
            overLines = !avoid;
            label = sides.map(side => adjacent(shortest, side, n.y + dy)).find(b => inBox(b) && free(b));
            if (label) break search;
         }
         overLines = important;
         if (!label && n.lit) label = beside(false);
      }
      // A highlighted or essential name with no room yet: on its own row, closer to its dot (the 11-unit gap down
      // to 7), still owned and clear of everything else (Meshullemeth between the mothers' lane and Manasseh).
      if (!label && isSeen && k >= 0.5 && primary) {
         for (const gap of [9, 8, 7]) {
            label = choices(n.y, gap).find(b => inBox(b) && free(b, false));
            if (label) break;
         }
      }
      // Try the last phone slots before deferring to a hairline. Keep those names close enough to
      // their dots to leave the adjacent row available for a grouped stub.
      if (!label && isSeen && k >= 0.5) {
         if (reading && !important) {
            // A plain name directly beside its dot can use the same halo as a highlighted name.
            overLines = true;
            label = beside(false);
         }
         if (!label && k <= 1) {
            // Just above a spouse's arch at the edge, with the name still nearest its own ring.
            const shape = labelBox(shortest, 0, 0, 'start', n.lit);
            const above = moveLabel(shape, n.x - shape.right / 2, n.y - 24, 'start');
            if (inBox(above) && inOrder(n, above.y) && free(above, false)) {
               label = above;
               shifted.push({ row: n.row, y: label.y });
            }
            // Keep the 11px height in a narrow gap between dots. Fit the SVG run to its measured box.
            if (!label) for (const dy of compactOffsets) for (const side of sides) {
               if (label) break;
               const b = compact(side, dy / k);
               // Last try between rows uses the measured height without the extra half-pixel halo.
               if (dy === 1.25) { b.top += 0.5 / k; b.bottom -= 0.5 / k; }
               touchPills = true;
               if (inBox(b) && free(b, false, reading)) label = b;
               touchPills = false;
               // The low slot can land on the double line. A leader below it
               // would take the next generation’s name slot instead.
               if (label && reading && !important && dy === 8 && protectedLines.hasSpanHitting(b, 0)) {
                  if (tight) return;
                  label = undefined;
               }
            }
         }
      }
      // A family name off the line stays within 84px and half a row.
      if (!label && isSeen && reading && n.lit) {
         // The last few pixels between a marker and another highlighted name.
         touchPills = overLines = true;
         label = beside(false, false);
         touchPills = false;
      }
      if (!label && isSeen && reading && (n.lit || family.has(n))) label = labelWithLeader(n, shortest, 84, overLines, true, !n.lit);
      // Still none: centred over the dot, or under it, in the gap to the next row (Bath-sheba between Maacah and David
      // on a phone at 64%), where it is nearer its own dot than any other.
      if (!label && isSeen && k >= 0.5 && (primary || reading && !important)) {
         overLines = true;
         for (const name of reversed) for (const dy of [-1, 1]) {
            const shape = labelBox(name, 0, 0, 'start', n.lit);
            for (const shift of [0, -0.25, 0.25, -0.5, 0.5, -0.75, 0.75]) {
               // Just clear of its own dot.
               const b = moveLabel(shape, n.x - shape.right / 2 + shift * shape.right, n.y + dy * (4.5 + shape.bottom + 0.5 / k), 'start');
               if (inBox(b) && free(b, false) && (important || !protectedLines.hasSpanHitting(b, 0))) { label = b; break; }
            }
            if (label) break;
         }
         overLines = false;
         if (label) shifted.push({ row: n.row, y: label.y });
      }
      if (!label && isSeen && reading) {
         if (!phone || married.has(n.id) || n.x + colW > viewport.right) label = labelWithLeader(n, shortest, 68, overLines, true);
         // Keep the selection and lineage ends named even over their own marriage line.
         if (!label && priority.has(n)) label = ringSearch(false);
      }
      // (A person just outside the box has no name: no fragment of one at the edge, design M2.)
      if (!reading && !essential && isSeen && search) overviewMisses = label ? 0 : overviewMisses + 1;
      if (!label) return;
      labels.set(n.id, label);
      drawn.push({ n, node: n, rank: n === target ? 2 : Number(n.lit), label, text: label.name });
      names.add(label, label);
      if (!label.leader && nameDistance(label, n) > 12 / k) {
         const stem = nameStem(n, label);
         fixed.add(bounds(stem), stem);
      }
   }
   for (const n of first) placeName(n);
   const stubs: Stub[] = [];
   // Thin lines a label may lie on, but an arrowhead must clear: those that leave the box at a crowded edge, and the
   // faint solid links between two people in it.
   const passable = new Bands<Span>();
   const diagonal = (dx: number, dy: number) => dy < 0 ? dx < 0 ? '↖' : '↗' : dx < 0 ? '↙' : '↘';

   // A remote ancestor's dashed link to someone a nearer parent of theirs already reaches adds nothing at the
   // box's edge: Terah does not repeat the sons that Jacob's stub names. Only when that parent really descends from
   // the ancestor: Lois is Timothy's grandmother through Eunice, whose parents are not recorded, so her link stays.
   // (The census checks the same thing on its own.)
   // One row outranks a skip, and both outrank any horizontal distance.
   const rank = (l: TreeLink) => {
      const [a, b] = endpoints(l);
      return ((-a.row * 2 + Number(skips(l))) * layout.width) + Math.abs(a.x - b.x);
   };
   const descent = new Map<string, boolean>();
   const descends = (id: string, ancestor: string) => {
      const key = id + '>' + ancestor;
      let known = descent.get(key);
      if (known === undefined) descent.set(key, known = descendsFrom(layout.people!, id, ancestor));
      return known;
   };
   const remote = (l: TreeLink) => skips(l) && !!layout.people &&
      (incoming.get(l.to) ?? []).some(m => m !== l && index.has(m.from) &&
         (seen(index.get(m.from)!) || seen(index.get(m.to)!)) && rank(m) < rank(l) &&
         descends(m.from, l.from));
   undrawn = undrawn.filter(l => !remote(l));
   const exits = (l: TreeLink) => seen(index.get(l.from)!) !== seen(index.get(l.to)!);
   const origin = (l: TreeLink) => seen(index.get(l.from)!) ? l.from : l.to;
   const offscreen = groupBy(reading ? undrawn.filter(exits) : [], origin);
   const bundleSize = (l: TreeLink) => offscreen.get(origin(l))?.length ?? 0;
   // A second continuation to the same person uses the continuous fallback.
   const namedPeers = new Set<string>();
   const replaced = new Set<Couple>();
   // The vertical span determines whether a connection dominates the
   // frame. A wide, shallow connection can still fit comfortably.
   const exceedsView = (a: Point, b: Point, fraction = 0.5) => Math.abs(a.y - b.y) > fraction * (viewport.bottom - viewport.top);
   const crossesTrunk = (a: Point, b: Point) => (a.x - trunkX) * (b.x - trunkX) < 0;
   const preferStubs = (a: Point, b: Point) => exceedsView(a, b) || crossesTrunk(a, b);
   const continuations = new Set(marriageFallbacks.filter(p => seen(p.from) || seen(p.to)));
   // A level arc can pass above the trunk. Beyond twelve rows, allow
   // some headroom for the bend as the span approaches half a desktop.
   function needsStub({ from, to }: Couple) {
      return !seen(from) || !seen(to) || from.row !== to.row && preferStubs(from, to) ||
         distantSpouses(from, to) && (phone || exceedsView(from, to, 0.45));
   }
   function placeStub(n: TreeNode, peer: TreeNode, lit: boolean, marriage: boolean, other?: { label: Label; stem: Span[] },
      texts?: string[], straight = false) {
      if (namedPeers.has(peer.id) || !labels.has(n.id)) return;
      const own = n === target && !seen(peer), dx = Math.sign(peer.x - n.x), dy = Math.sign(peer.y - n.y);
      // Placed spouse labels already block freeName. Leave the last lane
      // free for pending spouse stubs too, before adding a child group.
      const edgeGroup = tight && !own && !marriage && dy > 0 && (texts?.length ?? 0) > 1 &&
         n.row === target.row && n.x + colW > viewport.right &&
         ![...continuations].some(p => (p.from === n || p.to === n) && needsStub(p));
      const flexible = own || marriage || seen(peer);
      const child = own && !marriage && dy > 0;
      const sign = marriage || dy < 0 ? -1 : 1;
      const sides = own && marriage && dx && manySpouses ? [dx] : dx < 0 ? LEFT_FIRST : BOTH_SIDES;
      const rises = child ? [1] : [sign, -sign];
      // Tuck a group just past the last dot to clear the opposite child fan.
      const spouseColumn = marriage && !dx && dy < 0 && !phone && k < 0.75;
      const arrowSlots = edgeGroup ? edgeSlots : spouseColumn ? columnSlots : flexible ? stubSlots :
         dy <= 0 ? branchSlots : dx ? childSlots : trunkChildSlots;
      const horizontal = marriage && (!dy || own && dx);
      const arrow = horizontal ? dx < 0 ? '←' : '→' :
         straight || !dx ? dy < 0 ? '↑' : '↓' : diagonal(dx, dy);
      // Compare nearest edges, including both ends of a long group. Allow for
      // the SVG glyphs being slightly smaller than the padded collision box.
      const distance = (b: Box, d: Point) => Math.hypot(Math.max(0, b.left + 1 / k - d.x, d.x - b.right + 1 / k),
         Math.max(0, b.top - d.y, d.y - b.bottom));
      const place = (label: Label, name: string) => {
         label.stub = true;
         if (!inBox(label) || !freeName(label, flexible || edgeGroup) || someDot(label, 10 + 1 / k, d => d !== n && distance(label, d) < 10 + 1 / k) ||
            other && (overlaps(label, other.label, 0.25 / k) || other.stem.some(s => hitsBox(s, label, 1)))) return;
         // Side arrows can overhang the text advance. Leave extra room at
         // their far end for a neighbouring dot.
         const gutter = marriage && dy < 0 && dx >= 0 && k < 1 && !own ? 1 :
            label.anchor === 'middle' ? !marriage && !own ? 1.5 : 0.15 :
            lit && !marriage ? 0.15 : !lit && label.anchor === 'start' ? 0.8 : 0.4;
         const min = (distance(label, n) + gutter / k) * 1.5;
         if (someDot(label, min, d => d !== n && distance(label, d) < min) ||
            protectedLines.hasSpanHitting(label)) return;
         if (phone && !own && stubs.filter(s => Math.abs(s.label.left + s.label.right - label.left - label.right) * k < 280 &&
            Math.abs(s.label.y - label.y) * k < 50).length >= (edgeGroup ? 4 : 3)) return;
         const tip = label.anchor === 'middle' ? point(n.x + Math.sign(label.x - n.x) * 2.5 / k, label.y + Math.sign(n.y - label.y) * 10 / k) :
            point(label.x + (label.anchor === 'end' ? 3 : -3) / k, label.y);
         const stem = bends([n, tip]);
         if (stem.some(s => !seen(tip) || !clear(s, n.id) || hitsBox(s, label, 1) ||
            other && (hitsBox(s, other.label, 1) || other.stem.some(t => sharesTrack(s, t))))) return;
         return { label, stem, node: n, peer, name };
      };
      for (const name of texts ?? [shortName(peer)]) {
         // Instrument Sans has ↑ and ↓ only. Give other arrows a fixed advance so a different
         // system fallback cannot displace a whole continuation in a tight gap.
         const text = marriage ? `= ${name} ${arrow}` : `${arrow} ${name}`;
         const shape = labelBox(text.replace(/[←→↖-↙]/, ''), 0, 0, 'start', lit, stubFont, true);
         if (shape.name !== text) shape.right += stubFont;
         shape.name = text;
         // Keep a partner’s row clear for the double line. A child can
         // sit above the outer end of the arc, away from the selection.
         if (!flexible && !phone && k === 1 && dy > 0 && n.row === target.row && target.person.spouses.includes(n.id)) {
            const left = n.x < target.x;
            const above = moveLabel(shape, n.x + (left ? -4 : 4), n.y - 23, left ? 'end' : 'start');
            const result = place(above, name);
            if (result) return result;
         }
         // Above a long diagonal at the left edge, the next row gap
         // can clear both incoming links without shrinking the text.
         if (phone && marriage && !own && k === 1 && shape.right > colW * 0.75 && n.x - 16 < viewport.left && dy < 0) {
            const above = moveLabel(shape, n.x + 4, n.y - 34, 'start');
            if (!lines.hasSpanHitting(above)) {
               const result = place(above, name);
               if (result) return result;
            }
         }
         // A long upward label can end just before the incoming trunk,
         // or start just beyond it when the partner is to the right.
         if (phone && marriage && !own && dy < 0 && dx >= 0 && k < 1 && shape.right > colW) {
            const beside = moveLabel(shape, n.x + (dx ? 1 : -1) / k, n.y - 17 / k, dx ? 'start' : 'end');
            condense(beside);
            beside.anchor = 'middle';
            beside.x = (beside.left + beside.right) / 2;
            if (!lines.hasSpanHitting(beside, -1 / k)) {
               const result = place(beside, name);
               if (result) return result;
            }
         }
         let fallback;
         // Give the count and arrow their full advance wherever the whole group fits.
         const fullWidth = phone && k < 0.75 ? compactCounts : countSlots;
         const widths = marriage && name.includes('+') ? [false, true] : [true];
         for (const squeeze of widths) for (const side of sides) for (const rise of rises) for (const [run, height] of squeeze ? arrowSlots : fullWidth) {
            // A negative run tucks an elevated spouse label back across
            // the dot at the edge of the frame. Children get the gap below
            // the name, centred on the dot or clear of its stem on either side.
            // Clear the child fan with a centred label up by the selected row.
            // The shorter side slot sits above a selected person's marriage line.
            const high = height === 35.5;
            if ((height === 22 || height === 27) && (!own || !marriage) || high && (marriage || peer.row !== target.row || phone || k >= 0.75)) continue;
            if (run < 0 && !edgeGroup && (!marriage || !dy || !phone && run > -5) || own && marriage && !run) continue;
            // Slot heights are screen pixels. For a tilt across the dot, try
            // the partner’s side first, then the opposite or original level slot.
            const tilt = horizontal && side * dx < 0 && height < 7;
            const aim = tilt && dy;
            if (!height && rise !== sign && !aim || run === 0.5 && (!dx || !marriage) || run >= 23 && !marriage) continue;
            // A pan can leave less than a row at the bottom. Then allow a
            // shallower stem down to the side, still below the parent.
            if (child && (!height || height < 15 && n.y + 22 / k < viewport.bottom || run && run < 8)) continue;
            // Nudge a level slot one pixel toward the partner on the first pass.
            // If that fails, the second pass can still use the original slot.
            const offset = aim ? (rise === sign ? dy * (height || 1) : -dy * height) : rise * height;
            const b = moveLabel(shape, n.x + side * run / k, n.y + offset / k, run && side < 0 ? 'end' : 'start');
            if (!run) {
               if (height <= 16.5 || high || own && (shape.right > colW * 2 - 30 / k || !manySpouses && k < 0.75)) condense(b);
               const w = b.right - b.left;
               if (own && w > colW * 2 - 32 / k) continue;
               b.x = n.x + side * (height === 15.5 || height === tightSpouseOffset ? 7 : high ? 10 : 0.5) / k;
               b.left = b.x - w / 2;
               b.right = b.x + w / 2;
            } else if (marriage && run <= 11 && squeeze) condense(b);
            if (run < 8) {
               b.anchor = 'middle';
               b.x = (b.left + b.right) / 2;
            }
            // A level arrow here would point through its own dot. Angle it toward
            // the same edge, allowing for the diagonal tip's extra ink on the right
            // of condensed text. Place the stem against that adjusted text anchor.
            if (tilt) {
               b.name = text.slice(0, -1) + diagonal(dx, offset || dy || rise);
               if (b.textLength && b.anchor === 'end') b.x -= 0.5 / k;
            }
            const result = place(b, name);
            if (!result) continue;
            // Keep a measured count at full width when it clears the marriage row.
            if (!flexible || !squeeze && measure && height >= 15) return result;
            if (!(own && marriage && height < 9) && !lines.hasSpanHitting(b, -3 / k)) return result;
            fallback ??= result;
         }
         if (fallback) return fallback;
      }
   }
   function addStub(stub: NonNullable<ReturnType<typeof placeStub>>, lit: boolean, link?: TreeLink, group?: Stub['group']) {
      const { label, stem, node, peer } = stub;
      // Fit the actual glyphs to the placed box, excluding its two 1px gutters.
      label.textLength = label.right - label.left - 2 / k;
      reserve(stem);
      names.add(label, label);
      const peers = group?.peers ?? [peer];
      for (const n of peers) if (label.name.includes(shortName(n))) drawn.push({ n, node, rank: -peers.length, label, text: shortName(n) });
      const id = (link ? 'parent/' : 'spouse/') + node.id + '/' + peer.id;
      stubs.push({ id, label, d: path(stem), stem, node, peer, link, group, lit, tip: stem.at(-1)![1], length: linkLength(node, peer) });
   }
   function drawStubs(a: TreeNode, b: TreeNode, lit: boolean, link?: TreeLink) {
      const aSeen = seen(a), bSeen = seen(b);
      const end = bSeen ? placeStub(b, a, lit, !link) : undefined;
      if (bSeen && !end) return false;
      const start = aSeen ? placeStub(a, b, lit, !link, end) : undefined;
      // If either visible end cannot be named, draw a continuous fallback instead.
      if (aSeen && !start || !aSeen && !bSeen) return false;
      for (const stub of [end, start]) {
         if (!stub) continue;
         namedPeers.add(stub.peer.id);
         addStub(stub, lit, link);
      }
      return true;
   }
   undrawn.sort((a, b) => Number(b.lit) - Number(a.lit) || Number(skips(b)) - Number(skips(a)) || bundleSize(b) - bundleSize(a));
   // Relatives outside the box whose own stubs found no room, by the person in the box and the way they lie.
   const groups = new Map<string, Group>();
   const triedDiagonal = new Set<TreeLink>();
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
   // Blood and legal links can share a parent and child. Name that pair only once.
   const stubbedPairs = new Set<string>();
   function drawParentFallback(link: TreeLink) {
      if (fellBack.has(link)) return;
      fellBack.add(link);
      const [a, b] = endpoints(link);
      const aSeen = seen(a), bSeen = seen(b);
      const pair = a.id + '/' + b.id;
      if (stubbedPairs.has(pair)) return;
      const outside = reading && aSeen !== bSeen;
      const options = linkGaps(a, b, rowH).slice(0, subpixelRows ? 1 : 12)
         .map(gap => linkBend(a, b, rowH, gap));
      // A wide sibling fan can flatten in the middle of the generation gap,
      // staying clear of both rows even across several lanes.
      if (b.row === a.row + 1 && a.x !== b.x) {
         options.push([[a, b, point(a.x, b.y), point(b.x, a.y)]]);
         // Delay the turn in a wide row gap to clear an elevated parent label.
         if (!phone && b.y - a.y > rowH) options.push(linkBend(a, b, b.y - a.y, 0, rowH / 2));
      }
      const [route, low] = leastCost(options, a, b);
      // Someone in the box with several relatives outside it names them in shared stubs, placed once the others are.
      const shared = outside && bundleSize(link) > 1;
      // A thin line over other people's dots reads as their link (Athaliah's to Ahaziah down Japheth's lane): named
      // stubs at both ends where possible, otherwise bend between lanes and rows.
      const blockedTrunk = low >= 1000 && a.x === trunkX && b.x === trunkX && (narrow || font * k * 11 / 12 >= 9);
      const stubbed = !shared && reading && (aSeen !== bSeen || preferStubs(a, b) || blockedTrunk) &&
         drawStubs(a, b, link.lit, link);
      let fallback = route;
      if (!stubbed && !subpixelRows && low >= 1000) {
         // Stay with one bend. Aim both controls at the middle of the crossing,
         // then toward either end when another lane occupies the middle.
         let fewest = Infinity;
         for (const fraction of [0.5, 0.35, 0.8, 0.2, 0.65, 0.45, 0.55, 0.25, 0.75, 0.15, 0.85, 0.05, 0.95]) {
            const x = a.x + (b.x - a.x || colW) * fraction;
            const curve: Span = [a, b, point(x, a.y + rowH / 2), point(x, b.y - rowH / 2)];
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
      if (stubbed) stubbedPairs.add(pair);
      else if (outside) {
         // No line runs out of the box: these relatives share one stub, placed once the single ones are.
         const [n, peer] = aSeen ? [a, b] : [b, a];
         // One kind to a stub: children or parents, or (through people not shown) descendants or ancestors.
         const kind: GroupKind = (skips(link) ? ['descendants', 'ancestors'] as const :
            ['children', 'parents'] as const)[aSeen ? 0 : 1];
         const key = [n.id, kind, Math.sign(peer.lane - n.lane), Math.sign(peer.row - n.row) || -1].join('/');
         if (!shared && labels.has(n.id)) triedDiagonal.add(link);
         const group = groups.get(key) ?? { n, kind, peers: [], links: [] };
         if (!group.peers.includes(peer)) group.peers.push(peer);
         group.links.push(link);
         groups.set(key, group);
         routes.set(link, fallback);
      }
      // Stale stub text is hidden during a drag or pinch, when this line shows instead. A link between two people
      // outside the box, or to one outside it, shows only while the tree is dragged.
      const preview = stubbed || outside || !aSeen && !bSeen;
      // Even a deferred group can leave a dashed line at the edge. Reserve
      // its route before placing other stubs in the gap between the rows.
      if (!preview && link.lit) protectRoute(fallback);
      if (!stubbed && (aSeen || bSeen) && faint.dash !== 'none') reserve(fallback, lines);
      else if (!preview) protectRoute(fallback, passable);
      links.push(preview ? { ...faint, preview: true } : faint);
   }

   function drawGroup({ n, kind, peers, links: group }: Group, straight: boolean) {
      // Use the same spouse order in both languages. For parents and children,
      // order by generation first and then by lane.
      peers.sort((p, q) => kind === 'spouses' ? txt(p.person.name, 'en').length - txt(q.person.name, 'en').length :
         Math.abs(p.row - n.row) - Math.abs(q.row - n.row) || Math.abs(p.lane - n.lane) - Math.abs(q.lane - n.lane));
      // Up to three names and one localized count. The title names everyone.
      const list = (shown: number) => peers.slice(0, shown).map(shortName).join(', ');
      const spouse = kind === 'spouses';
      const texts: string[] = [];
      for (let count = 1; count <= Math.min(3, peers.length); count++) {
         if (namedPeers.has(peers[count - 1].id)) break;
         texts.unshift(list(count) + (count === peers.length ? '' :
            spouse && count === 1 ? ' +' + (peers.length - count) : ', ' + more(peers.length - count)));
      }
      const lit = group.some(l => l.lit), stub = placeStub(n, peers[0], lit, spouse, undefined, texts, straight);
      if (!stub) return false;
      const shown = texts.length - texts.indexOf(stub.name);
      const arrow = stub.label.name.slice(0, 2);
      const parts = peers.slice(0, shown).map((peer, i) => ({ text: (i ? ', ' : arrow) + shortName(peer), peer }));
      if (shown < peers.length) parts.push({ text: stub.name.slice(list(shown).length), peer: peers[shown] });
      if (spouse) parts[parts.length - 1].text += stub.label.name.slice(-2);
      for (const peer of spouse ? peers : peers.slice(0, shown)) namedPeers.add(peer.id);
      addStub(stub, lit, group.find(l => l.from === peers[0].id || l.to === peers[0].id), { kind, peers, parts });
      return true;
   }
   // Relatives of one kind the same way up or down share a stub: one with a diagonal arrow when they are all on one
   // side, else one pointing straight up or down; failing that, one per side, and what is left straight again.
   const merge = (list: Group[]): Group =>
      ({ n: list[0].n, kind: list[0].kind, peers: [...new Set(list.flatMap(g => g.peers))], links: list.flatMap(g => g.links) });
   function placeGroups() {
      const sides = groupBy(groups.values(), g => [g.n.id, g.kind, Math.sign(g.peers[0].row - g.n.row) || -1].join('/'));
      groups.clear();
      for (const list of sides.values()) placeSide(list);
   }
   function placeSide(list: Group[]) {
      if (list.length > 1 && drawGroup(merge(list), true)) return;
      // When single children on opposite sides compete for the last
      // slot, try the most important first, in a language-independent order.
      const competing = list.length > 1 && list[0].kind === 'children' && list.every(g => g.peers.length === 1);
      if (competing) {
         list.sort(({ peers: [a] }, { peers: [b] }) => byImportance(a, b));
      }
      let keepFirst = false;
      const rest = list.filter(group => {
         // A later peer changes the group text. Skip only the exact single-link attempt.
         if (keepFirst || group.links.length === 1 && triedDiagonal.has(group.links[0])) return true;
         if (drawGroup(group, false)) return false;
         if (competing && group === list[0]) {
            // A translation that fits in only one language must not switch
            // the named child. Probe the other spelling without reserving it.
            const { n, peers: [child], links } = group;
            keepFirst = LOCALES.some(language => {
               const other = shortOf(child.person, language);
               return other !== shortName(child) && !!placeStub(n, child, links.some(l => l.lit), false, undefined, [other]);
            });
         }
         return true;
      });
      if (!rest.length) return;
      const left = merge(rest);
      if (!keepFirst && (list.length === 1 || rest.length < list.length) && drawGroup(left, true)) return;
      // At a crowded edge with no room for a stub: a link to the next generation close by carries on out of the
      // box, like the trunk; anything further keeps its faint line, the last resort.
      for (const link of left.links) {
         const [a, b] = endpoints(link);
         // In a spread-out family the columns no longer line up. Only a
         // vertical continuation can run off the edge at full weight.
         const near = Math.abs(b.y - a.y) <= rowH &&
            (phone && manySpouses ? a.x === b.x : Math.abs(b.lane - a.lane) <= 2);
         // A link whose pill sits in the child's lane runs into the pill's top, as in the box: its stem goes on to
         // the child (Judah's line to Boaz at the top edge of Jesus's phone tree ran through its "+6").
         const pill = pillForChild.get(b.id)?.find(({ p }) => !p.side && parentOfPill(p, a.id) &&
            (p.kind !== 'hidden' || link.hiddenCount > 0) && pillPlacements.get(p.id)?.d);
         // A pill cut by the box edge cannot take it: the line then stays thin under it.
         const placed = pill && pillPlacements.get(pill.p.id)!;
         const entry = placed && inBox(placed.box) && a.x === placed.entry.x ? placed.entry : undefined;
         const route = entry ? bends([a, entry]) : routes.get(link)!;
         protectRoute(route, link.lit ? protectedLines : passable);
         links.push({ ...link, id: `link/${links.length}`, dash: entry ? link.dash : directDash(link),
            d: path(route), routed: true, faint: !near || !!placed && !entry || undefined });
         if (reading && !link.lit && !entry) flexibleLinks.set(links.at(-1)!, route);
      }
   }
   // Route the remaining arcs around the continuation labels already placed.
   function reverseArc(from: TreeNode, to: TreeNode, width: number, side: number, height = rowH, detour = false) {
      return marriageArc(to, from, height, width, side, detour).reverse().map(([a, b, c, d]): Span =>
         c && d ? [b, a, d, c] : [b, a]);
   }
   function arc({ from, to }: Couple, preview: boolean): [Span[], number] {
      // Give a selected couple a straight option and keep any detour inside the adjacent row gap.
      const sameRow = from.row === to.row, level = sameRow && (from === target || to === target);
      const lifts = from.x === to.x ? [0.45, -0.45, 0.8, -0.8].map(f => f * colW) :
         [...sameRow && !level ? [] : [0], ...[0.62, -0.62, 1.1, -1.1].map(f => f * rowH)];
      // In the phone overview, the outer stroke of a double line can just
      // catch the borders of the markers above it. Bring the pair 1.5 units
      // closer to the row while leaving both strokes clear of the dots.
      const arcHeight = level || phone && !reading && !declutter && sameRow ? rowH - 3 : rowH;
      const arcs = !sameRow && from.x !== to.x || Math.abs(to.x - from.x) > colW ?
         LEFT_FIRST.map(side => marriageArc(from, to, arcHeight, colW, side)) : [];
      // Try the turn beside either partner. A long run can then follow the
      // remote row instead of running behind a whole row of generation markers.
      if (arcs.length && !sameRow) for (const side of BOTH_SIDES) {
         arcs.push(reverseArc(from, to, colW, side));
      }
      const options = [...arcs, ...lifts.map(lift => marriageLines(from, to, lift, colW * 0.35))];
      if (sameRow && reading) for (const side of BOTH_SIDES) {
         options.push(marriageArc(from, to, rowH, colW / 4, side));
      }

      // A replacement label hides the arc at rest. Only its dots need
      // checking for the drag preview, where the labels are hidden.
      if (preview) {
         const clear = options.find(route => route.every(s => clearsDots(s, from.id, to.id)));
         return clear ? [clear, 0] : [[], Infinity];
      }
      const best = leastCost(options, from, to);
      if (best[1] < stubPenalty || !sameRow || !reading) return best;
      // Try a shallower bow under a stub, or the next clear gap beyond it.
      const outer = level ? 0.4 : 1.5;
      const alternate = leastCost([0.3, -0.3, outer, -outer, 0.86].flatMap(f => [
         marriageLines(from, to, rowH * f, colW / 4),
         marriageArc(from, to, rowH * 2 * f, colW / 4, 1),
      ]), from, to);
      return alternate[1] < best[1] ? alternate : best;
   }
   const sideNames = reading && lit.every(n => !seen(n) || labels.has(n.id));
   // A deferred vertical highlight still owns the trunk before a second parent gets a stub.
   for (const link of undrawn) if (link.lit) {
      const [a, b] = endpoints(link);
      if (a.x === b.x && seen(a) && seen(b)) protectRoute([[a, b]]);
   }
   undrawn.filter(l => atTarget(l) && exits(l)).forEach(drawParentFallback);
   placeGroups();
   function nameAnchor(n: TreeNode) {
      if (sideNames && seen(n) && !labels.has(n.id)) placeName(n);
   }
   const partners = [...continuations].filter(p => (p.from === target || p.to === target) && seen(p.from) !== seen(p.to));
   // Group by direction before measuring translated names. A single
   // arrow must describe every partner, including those in the count.
   if (reading && seen(target)) {
      const partner = (p: Couple) => p.from === target ? p.to : p.from;
      for (const side of groupBy(partners, p => Math.sign(partner(p).x - target.x)).values()) {
         if (side.length < 2) continue;
         if (drawGroup({ n: target, peers: side.map(partner), kind: 'spouses', links: [] }, true)) side.forEach(p => replaced.add(p));
      }
   }
   const lateArcs = new Map<Stroke, Span[]>();
   function connect(pair: Couple) {
      const { from, to, stroke } = pair;
      const distant = needsStub(pair);
      let stubbed = replaced.has(pair) || reading && distant && drawStubs(from, to, stroke.lit);
      const [route, low] = arc(pair, stubbed);
      if (reading && !distant && from.row === to.row && low >= 1000) stubbed = drawStubs(from, to, stroke.lit);
      if (!stubbed) protectRoute(route);
      if (!stubbed || low < 1000) spouses.push({ ...stroke, d: path(route), faint: true, preview: stubbed || undefined });
      if (!stubbed && low >= stubPenalty) lateArcs.set(spouses.at(-1)!, route);
      continuations.delete(pair);
   }
   partners.forEach(connect);
   for (const n of nodes) {
      // The parent at the edge needs the gap above a spouse before her children borrow it.
      const edgeParent = tight && k >= 0.75 && n.row === target.row - 1 && n.x + colW > viewport.right;
      if (edgeParent || married.has(n.id) || (offscreen.get(n.id)?.length ?? 0) > 1) nameAnchor(n);
   }
   // A parent on the highlighted line names the child first. Then connect
   // pairs spanning the trunk before spending their names on side branches.
   function drawBranch(link: TreeLink, a: TreeNode, b: TreeNode) {
      nameAnchor(a);
      nameAnchor(b);
      drawParentFallback(link);
   }
   undrawn.filter(l => l.lit).forEach(drawParentFallback);
   for (const link of undrawn) {
      const [a, b] = endpoints(link);
      if (seen(a) && seen(b) && crossesTrunk(a, b)) drawBranch(link, a, b);
   }
   for (const pair of continuations) if (distantSpouses(pair.from, pair.to)) connect(pair);
   for (const link of undrawn) {
      const [a, b] = endpoints(link);
      // At 80% reserve the partner’s grouped children before the shallow arc.
      // At desktop opening reserve just the leftward exit in the gap between spouses.
      if (skips(link) || seen(a) && seen(b) || exceedsView(a, b) ||
         a.row === target.row && k >= 0.75 && (k < 1 || k === 1 && !phone && b.x < target.x) && bundleSize(link) > 1) {
         drawBranch(link, a, b);
      }
   }
   placeGroups();
   continuations.forEach(connect);
   for (const n of nodes) nameAnchor(n);
   undrawn.forEach(drawParentFallback);
   placeGroups();
   // Out of the first lane, level at y, and into the second.
   function roundTurn(a: Point, b: Point, y: number): Span[] {
      const turn = point((a.x + b.x) / 2, y), start = point(a.x, y), end = point(b.x, y);
      return [[a, turn, start, start], [turn, b, end, end]];
   }
   // Clear dots, markers and stubs. A turn may keep existing hits on names,
   // stems, leaders and earlier accepted turns. Other links, marriages and
   // shared tracks are not checked here. A name the old route only grazed by
   // less than `kept` does not count as an existing hit.
   function clearTurn(turn: Span[], route: Span[], a: TreeNode, b: TreeNode, pad = -1 / k, kept = pad) {
      // A shared endpoint or existing stem crossing can remain. Compare
      // the stem as a whole, not the particular chord it meets.
      const crosses = (line: Span[], stem: Span) => samplesOf(stem).some((end, i, points) =>
         i > 0 && line.some(s => hitsBox(s, bounds([points[i - 1], end]), 0.1)));
      return turn.every(s => clearsDots(s, a.id, b.id) && !markers.hasBoxHitBy(s) &&
         !fixed.some(bounds(s), 0, stem => crosses(turn, stem) && !crosses(route, stem)) &&
         !names.some(bounds(s), 0, label => hitsBox(s, label, pad) &&
            (label.stub || !route.some(old => hitsBox(old, label, kept)))));
   }
   function betterTurn(turn: Span[], route: Span[], a: TreeNode, b: TreeNode) {
      const clear = clearTurn(turn, route, a, b);
      if (clear) protectRoute(turn, fixed);
      return clear;
   }
   // Once all spouses have a slot, steer late double lines around grouped
   // children without letting the new turn claim a later spouse's space.
   for (const [stroke, route] of lateArcs) {
      // Ignore the halo. A turn just touching it can already be the
      // only path between the names on a crowded marriage row.
      if (!stubs.some(s => s.group?.kind === 'children' && s.group.peers.length > 1 &&
         route.some(span => hitsBox(span, s.label, -2 / k)))) continue;
      const a = index.get(stroke.from)!, b = index.get(stroke.to!)!;
      const turns = a.row === b.row ? [
         marriageArc(a, b, rowH * 1.25, colW * 2.95, 1),
         marriageArc(a, b, rowH, colW * 2.4, 1),
         marriageArc(a, b, rowH * 3, colW, 1),
      ] : [
         reverseArc(a, b, colW, -1, rowH, true),
         reverseArc(a, b, colW * 0.35, 1, rowH * 3),
      ];
      const turn = turns.find(t => betterTurn(t, route, a, b));
      if (turn) stroke.d = path(turn);
   }
   // A centred spouse label can fill the gap above its dot. Let a plain
   // parent link turn under it, rounding the corners into both lanes.
   for (const [link, route] of parentBends) {
      const a = index.get(link.from)!, b = index.get(link.to!)!;
      const label = stubs.find(s => !s.link && s.node === b && s.label.y < b.y)?.label;
      if (!label || !route.some(s => hitsBox(s, label))) continue;
      const under = roundTurn(a, b, label.bottom + 1 / k);
      if (!betterTurn(under, route, a, b)) continue;
      link.d = path(under);
      flexibleLinks.delete(link);
   }
   // A link between other people can also run behind a group: a plain one behind partners sharing a label, a faint one
   // behind any group. Let it bend just above or below the text if that clears every label and does not lay the link
   // along other lines. A few more samples near a line are only a flatter crossing.
   const behind = (line: Span[], pad = 0, among = stubs) => {
      const boxes = line.map(bounds);
      return among.filter(({ label }) => line.some((span, i) => overlaps(boxes[i], label, pad / k) && hitsBox(span, label, pad / k)));
   };
   const grouped = stubs.filter(s => s.group);
   for (const [link, route] of flexibleLinks) {
      const a = index.get(link.from)!, b = index.get(link.to!)!;
      if (a.x === b.x || !behind(route, -2, grouped).length) continue;
      const hit = behind(route, -2);
      if (!hit.every(link.faint ? s => s.node !== a && s.node !== b : s => s.group?.kind === 'spouses')) continue;
      // Points of a line within 2.5px of another: two 1px lines that close read as one.
      const near = (line: Span[]) => line.flatMap(samplesOf).filter(p => {
         const spot = bounds([p, p]);
         return [tracks, protectedLines].some(band => band.some(spot, 2.5 / k, other =>
            !route.includes(other) && hitsBox(other, spot, 2.5 / k)));
      }).length;
      let limit: number | undefined;
      // The softest single bend between two straight runs first, as close to the text as it goes. A plain link may not
      // share the lane of another line with such a run: below 100% it can round both corners instead. Each corner needs
      // 8px of height to read as a bend, the taller the better, and the level run stays 3px off the selection ring.
      const levels = (gaps: number[]) => gaps.flatMap(gap => hit.flatMap(({ label }) => [label.top - gap / k, label.bottom + gap / k]));
      const leg = (y: number) => Math.min(y - a.y, b.y - y);
      const turn = [...[0.5, 0.4, 0.3].flatMap(f => levels([1, 3, 5, 8, 11]).map(y => [y - rowH * f, y + rowH * f]))
         .filter(([top, bottom]) => top >= a.y && bottom <= b.y)
         .map(([top, bottom]) => bends([a, point(a.x, top), point(b.x, bottom), b])),
      ...k < 1 ? levels([1, 3, 5]).filter(y => leg(y) >= 8 / k).sort((y, z) => leg(z) - leg(y)).map(y => roundTurn(a, b, y))
         .filter(t => a === target || b === target || !t.some(s => hitsBox(s, dotBox(target, 10 + 3 / k)))) : []]
         .find(t => !behind(t).length &&
            (link.faint || !t.some(s => tracks.some(bounds(s), 1, other => !route.includes(other) && sharesTrack(s, other)))) &&
            // Eight more points near other lines are about one flatter crossing; more would run along them.
            clearTurn(t, route, a, b, 0, -3 / k) && near(t) <= (limit ??= near(route) + 8));
      if (!turn) continue;
      link.d = path(turn);
      forget(route);
      reserve(turn);
   }
   const bands = [lines, protectedLines, passable];
   // Settle the arrow of a spouse label beside its dot's row, on the side away from the partner, once every line is
   // known. Within 14px of the row a level arrow points sideways past the dot: tilt it over or under. The head must end
   // 1.75px from the middle of any line, which leaves a dark pixel between them, and 6.5px from the box of another
   // label: it ends 3px inside its own, so the two boxes keep 3px. Where it does not, move the label up to 3px the other
   // way, inside the box and onto no other line. If nothing helps, or the partner lies the other way, the label
   // stays as it was placed. Only in 11px text, a head that was placed touching a line (within 1.25px) may then take its
   // label, over a line already, onto one more: a smudged arrow reads worse there. A larger one stays legible.
   for (const stub of stubs) {
      const { label, node, peer } = stub, dx = Math.sign(peer.x - node.x), offset = label.y - node.y;
      const level = /[←→]$/.test(label.name), dy = level ? Math.sign(offset) : /[↖↗]$/.test(label.name) ? -1 : 1;
      if (!dy || stub.link || stub.group || Math.abs(offset) >= 14 / k || level && dy * (peer.y - node.y) < 0 || /↑|↓/.test(label.name) ||
         (dx < 0 ? label.left + 1 / k < node.x : label.right - 1 / k > node.x)) continue;
      // The lines that reach this far into a label's box. Its letters start 3px in: a line among them may stay there,
      // but no other may come more than 1px into the box. When one more is allowed, 2px in counts, before and after.
      const under = (b: Box, depth: number) => {
         const found: Span[] = [];
         for (const band of bands) band.some(b, 0, s => { if (hitsBox(s, b, -depth / k)) found.push(s); return false; });
         return found;
      };
      // Where the head ends, from the right end of the text's box and from its middle: the ink in an 11px font, as
      // measured in Chromium. The arrow is the last glyph of a spouse label, and grows with the font.
      const x = label.right - (dx < 0 ? dy < 0 ? 7 : 9.5 : dy < 0 ? 0.5 : 2) * stubFont / 11;
      const headAt = (by: number) => {
         const end = point(x, label.y + by + (dy < 0 ? -4.6 : 3.8) * stubFont / 11);
         return bounds([end, end]);
      };
      const meets = (by: number, pad: number) => [...bands, fixed].some(band => band.hasSpanHitting(headAt(by), pad / k));
      const shift = (by: number) => ({ ...label, y: label.y + by, top: label.top + by, bottom: label.bottom + by });
      const settle = (more: number) => {
         const had = under(label, 3 - more);
         return [0, 1, 2, 3].map(step => -dy * step / k).find(by => !meets(by, 1.75) &&
            !names.some(headAt(by), 6.5 / k, other => !!other.stub && other !== label) &&
            (!by || inBox(shift(by)) && freeName(shift(by), true, false, label) &&
               under(shift(by), 1 + more).filter(s => !had.includes(s)).length <= more));
      };
      const by = settle(0) ?? (!level && stubFont * k < 11.5 && under(label, 2).length && meets(0, 1.25) ? settle(1) : undefined);
      if (by === undefined) continue;
      if (by) {
         forget(stub.stem);
         names.remove(label);
         stub.tip = point(stub.tip.x, stub.tip.y + by);
         stub.stem = bends([node, stub.tip]);
         stub.d = path(stub.stem);
         Object.assign(label, shift(by));
         names.add(label, label);
         reserve(stub.stem);
      }
      label.name = label.name.slice(0, -1) + diagonal(dx, dy);
   }
   // Two people who read the same: all but the most prominent also get what tells them apart ("Abijah (son of Becher)"),
   // relatives outside the box first, then other people, the highlighted line and the selection. Everything is drawn by
   // now and stays as it is. The longer name takes the place of the short one or goes close to the dot, on either side;
   // else its brackets go on a line of their own, 2px under the short name or over it. Both keep clear of everything and
   // cross no line that the short name does not cross already. Where nothing fits the short name stays, and the next of
   // the two tries. (The order does not depend on how the tree is panned. A stub for several people never gives way.)
   for (const one of drawn.sort((a, b) => a.rank - b.rank || byImportance(b.n, a.n))) {
      const { n, node, rank, label, text } = one, { left, right, y, bottom, anchor, stub } = label, full = nameInTree(layout, n, locale);
      if (rank < -1 || full === text || !drawn.some(other => other.n !== n && other.text === text)) continue;
      names.remove(label);
      // A line counts from 2px into the new box, and as crossed already from 3px into the old one (its letters).
      const free = (b: Label, own?: TreeNode) => inBox(b) && !touchesDot(b, own) && freeName(b, true, true) &&
         !bands.some(band => band.some(b, 0, s => hitsBox(s, b, -2 / k) && !hitsBox(s, label, -3 / k)));
      let place: Partial<Label> | undefined;
      for (const x of [label.x, n.x + 7, n.x - 7]) {
         const b = labelBox(full, x, y, x < n.x ? 'end' : 'start', n.lit);
         if (!place && !stub && !label.leader && free(b, n) && ownsName(n, b)) place = { textLength: undefined, ...b };
      }
      const rest = labelBox(full.slice(text.length + 1), 0, 0, 'start', n.lit, stub ? stubFont : Math.min(font, stubFont), stub);
      for (const lead of [1, 1.2, -1, -1.2]) for (let i = 0; i < 40 && !place; i++) {
         const note = { ...moveLabel(rest, (anchor === 'end' ? right - rest.right : left) + (i % 2 ? i : -i) * 2 / k,
            y + lead * (bottom - y + rest.bottom + 1.2 / k), 'start'), stub };
         const near = nameDistance(note, node);
         // Under the middle of the name, not beside it, and nearer the person's dot than any other.
         if (note.left * 2 < left + right && note.right * 2 > left + right && free(note) &&
            !someDot(note, near, other => nameDistance(note, other) < near)) place = { note };
      }
      if (place) one.text = '';
      Object.assign(label, place);
      names.add(label, label);
      if (label.note) names.add(label.note, label.note);
   }
   // The highlighted line is painted over the others where they cross.
   links.sort((a, b) => Number(a.lit) - Number(b.lit));
   return { labels, pills, pillHeight, font, stubFont, declutter,
      links, married, spouses, visible, stubs };
}
