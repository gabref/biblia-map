import { expect, it } from 'vitest';
import type { TreeNode } from './treeLayout';
import { findTrack, hitsBox, point, sharesTrack } from './treeTracks';

const node = (lane: number, row: number): TreeNode => ({ ...point(80 + lane * 104, 26 + row * 28), lane, row } as TreeNode);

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
