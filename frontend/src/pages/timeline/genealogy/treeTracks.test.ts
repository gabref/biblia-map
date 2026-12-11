import { expect, it } from 'vitest';
import type { TreeNode } from './treeLayout';
import { findSiblingBus, findTrack, hitsBox, point, sharesTrack } from './treeTracks';

const node = (lane: number, row: number): TreeNode => ({ ...point(80 + lane * 104, 26 + row * 28), lane, row } as TreeNode);

it('uses one sibling rail for nearby and distant children, with a separate tap at each dot', () => {
   const parent = node(0, 0), children = [node(0, 1), node(1, 1), node(8, 1)];
   const bus = findSiblingBus(parent, children, () => true)!;
   expect(bus.rail).toEqual([[parent, point(parent.x, 40)], [point(parent.x, 40), point(children[2].x + 9, 40)]]);
   expect([...bus.taps.values()].map(tap => tap[0][1])).toEqual(children);
   const obstacle = { left: children[1].x - 30, right: children[1].x - 10, top: 41, bottom: 52 };
   const clear = (s: Parameters<typeof hitsBox>[0]) => !hitsBox(s, obstacle, 1);
   const routed = findSiblingBus(parent, children, clear)!;
   expect(routed.taps.size).toBe(3);
   expect([...routed.rail, ...[...routed.taps.values()].flat()].every(clear)).toBe(true);
});

it('stubs links beyond either threshold even if a clear track exists', () => {
   const a = node(0, 0);
   expect(findTrack(a, node(3, 4), () => true)).toHaveLength(1);
   expect(findTrack(a, node(4, 1), () => true)).toBeUndefined();
   expect(findTrack(a, node(1, 5), () => true)).toBeUndefined();
});

it('routes on the blank side of the trunk and reserves a different track for the next link', () => {
   const a = node(0, 0), b = node(0, 3);
   const name = { left: a.x + 10, right: a.x + 56, top: a.y + 21, bottom: b.y - 21 };
   const dot = { ...name, left: a.x - 10, right: a.x + 10 };
   const clear: Parameters<typeof findTrack>[2] = s => !hitsBox(s, name, 1) && !hitsBox(s, dot, 1);
   const first = findTrack(a, b, clear)!;
   expect(first).toHaveLength(3);
   expect(first[1][0].x).toBeLessThan(a.x);
   const next = findTrack(a, b, s => clear(s) && !first.some(t => sharesTrack(s, t)))!;
   expect(next).toHaveLength(3);
   expect(next[1][0].x).not.toBe(first[1][0].x);
   expect(findTrack(a, b, () => false)).toBeUndefined();
});

it('permits a link to touch the edge of its own pill without crossing the box', () => {
   const pill = { left: 80, right: 116, top: 54, bottom: 69 };
   expect(hitsBox([point(100, 40), point(100, 54)], pill)).toBe(false);
   expect(hitsBox([point(100, 40), point(100, 62)], pill)).toBe(true);
   expect(sharesTrack([point(0, 0), point(10, 0)], [point(5, 0), point(11, 0)])).toBe(true);
   expect(sharesTrack([point(0, 0), point(10, 0)], [point(5, 1), point(11, 1)])).toBe(false);
});

it("uses a small approach to an adjacent child's own name without crossing it", () => {
   const a = node(1, 0), b = node(0, 1);
   const name = { left: b.x + 11, right: b.x + 70, top: b.y - 7.5, bottom: b.y + 7.5 };
   const clear = (s: Parameters<typeof hitsBox>[0]) => !hitsBox(s, name, 1);
   expect(clear([a, b])).toBe(false);
   const track = findTrack(a, b, clear)!;
   expect(track).toHaveLength(3);
   expect(track.at(-1)![0].x).toBeLessThan(name.left);
   expect(track.every(clear)).toBe(true);
});

it('uses the gap between a name and a side pill to route an adjacent child link', () => {
   const a = { ...node(0, 0), x: 84, y: 586 }, b = { ...node(1, 1), x: 193, y: 614 };
   const obstacles = [
      { left: 95, right: 122, top: 578, bottom: 594 }, // Isaac
      { left: 95, right: 128, top: 606, bottom: 622 }, // Jacob
      { left: 133, right: 183, top: 593, bottom: 607 }, // Side pill
      { left: 133, right: 183, top: 621, bottom: 635 }, // Next row's pill
   ];
   const clear = (s: Parameters<typeof hitsBox>[0]) => obstacles.every(box => !hitsBox(s, box, 1));
   const track = findTrack(a, b, clear)!;
   expect(track.length).toBeGreaterThan(1);
   expect(track.every(clear)).toBe(true);
});
