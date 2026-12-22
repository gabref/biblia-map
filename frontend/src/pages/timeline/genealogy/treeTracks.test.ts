import { expect, it } from 'vitest';
import type { TreeNode } from './treeLayout';
import { Bands, bend, bounds, hitsBox, linkBend, linkGaps, marriageArc, marriageLines, path, point, samplesOf, sharesTrack, type Span } from './treeTracks';

const node = (lane: number, row: number): TreeNode => ({ ...point(80 + lane * 104, 26 + row * 28), lane, row } as TreeNode);

function expectSmooth(track: Span[]) {
   for (const [i, span] of track.entries()) {
      const [a, b] = span;
      if (span.length === 2) expect(a.x === b.x || a.y === b.y).toBe(true);
      const next = track[i + 1];
      if (!next) break;
      const into = span.length === 4 ? span[3] : a;
      const out = next.length === 4 ? next[2] : next[1];
      const dx = b.x - into.x, dy = b.y - into.y;
      expect(dx * (out.y - b.y) - dy * (out.x - b.x)).toBeCloseTo(0);
      expect(dx * (out.x - b.x) + dy * (out.y - b.y)).toBeGreaterThan(0);
   }
}

it('counts each obstacle once even when the query starts halfway down a long track', () => {
   const tracks = new Bands<string>();
   tracks.add({ left: 0, right: 20, top: -30, bottom: 100 }, 'long');
   tracks.add({ left: 0, right: 20, top: 56, bottom: 92 }, 'lower');
   const hits: string[] = [];
   tracks.some({ left: 10, right: 15, top: 35, bottom: 94 }, 1, id => {
      hits.push(id);
      return false;
   });
   expect(hits).toEqual(['long', 'lower']);
});

it('visits an obstacle once on either side of a fractional band boundary', () => {
   const tracks = new Bands<string>();
   const edge = 28 * 7;
   for (const delta of [-1e-13, 0, 1e-13]) {
      tracks.add({ left: 0, right: 20, top: edge + delta, bottom: edge + 30 }, String(delta));
   }
   for (const top of [edge - 28, edge, edge + 28]) {
      const hits: string[] = [];
      tracks.some({ left: 10, right: 15, top, bottom: edge + 40 }, 0, id => {
         hits.push(id);
         return false;
      });
      expect(hits).toEqual(['-1e-13', '0', '1e-13']);
   }
});

it('draws a same-lane link as one straight vertical', () => {
   expect(path(linkBend(node(0, 0), node(0, 3), 28))).toBe('M80,26L80,110');
});

it('changes lanes with one S-bend, vertical at both ends, in the chosen generation gap', () => {
   const a = node(1, 0), b = node(0, 3);
   const below = linkBend(a, b, 28, 0);
   // Bend just below the parent, then straight down the child's lane: no rails, no right angles.
   expect(path(below)).toMatch(/^M[^LC]+C[^LC]+L[^LC]+$/);
   expect(below[0][0]).toBe(a);
   expect(below[0][2]).toMatchObject(point(a.x, a.y + 12));
   expect(below[0][1]).toMatchObject(point(b.x, a.y + 24));
   expectSmooth(below);
   // The prototype's nearChild: straight down the parent's lane, then the bend ends in the child's dot.
   const above = linkBend(a, b, 28, 2);
   expect(path(above)).toMatch(/^M[^LC]+L[^LC]+C[^LC]+$/);
   expect(above.at(-1)![1]).toBe(b);
   expectSmooth(above);
   expect(path(linkBend(a, b, 28, 1))).toMatch(/^M[^LC]+L[^LC]+C[^LC]+L[^LC]+$/);
   expect(linkGaps(a, b, 28)).toEqual([0, 2, 1]);
   expect(linkGaps(a, node(0, 1), 28)).toEqual([0]);
   // Adjacent generations: one bend from dot to dot.
   expect(linkBend(a, node(0, 1), 28)).toHaveLength(1);
});

it('draws a marriage as two strokes, straight on one row and arched over a person between', () => {
   const a = node(0, 2), b = node(2, 2);
   const straight = marriageLines(a, b);
   expect(straight).toEqual([[point(a.x, a.y - 2), point(b.x, b.y - 2)], [point(a.x, a.y + 2), point(b.x, b.y + 2)]]);
   const arched = marriageLines(a, b, 17);
   expect(arched.every(s => s.length === 4)).toBe(true);
   const between = { left: node(1, 2).x - 5.5, right: node(1, 2).x + 5.5, top: a.y - 5.5, bottom: a.y + 5.5 };
   expect(straight.some(s => hitsBox(s, between))).toBe(true);
   expect(arched.some(s => hitsBox(s, between))).toBe(false);
   expect(bounds(arched[0]).top).toBeLessThan(a.y - 17);
});

it('permits a link to touch the edge of its own pill without crossing the box', () => {
   const pill = { left: 80, right: 116, top: 54, bottom: 69 };
   expect(hitsBox([point(100, 40), point(100, 54)], pill)).toBe(false);
   expect(hitsBox([point(100, 40), point(100, 62)], pill)).toBe(true);
   expect(sharesTrack([point(0, 0), point(10, 0)], [point(5, 0), point(11, 0)])).toBe(true);
   expect(sharesTrack([point(0, 0), point(10, 0)], [point(5, 1), point(11, 1)])).toBe(false);
});

it('checks the sampled bend where its endpoint chord misses an obstacle', () => {
   const a = point(0, 0), b = point(100, 30);
   const box = { left: 2, right: 12, top: 5, bottom: 8 };
   expect(hitsBox([a, b], box)).toBe(false);
   expect(hitsBox(bend(a, b), box)).toBe(true);
   expect(sharesTrack(bend(a, b), bend(a, b))).toBe(true);
   expect(sharesTrack(bend(a, b), [a, b])).toBe(false);
});

it('samples both endpoints and the same cubic in either direction', () => {
   const a = point(0, 0), b = point(24, 16), curve = bend(a, b);
   const straight = bend(a, point(24, 0));
   expect(samplesOf(straight)).toBe(straight);
   const forward = samplesOf(curve), backward = samplesOf(bend(b, a));
   expect(samplesOf(curve)).toBe(forward);
   expect(forward).toHaveLength(11);
   expect([forward[0], forward[5], forward.at(-1)]).toEqual([a, point(12, 8), b]);
   forward.forEach(({ x, y }, i) => {
      expect(backward[10 - i].x).toBeCloseTo(x);
      expect(backward[10 - i].y).toBeCloseTo(y);
   });
});

it('finds shared chords in reverse order and ignores bends that only cross', () => {
   const a = point(0, 0), b = point(24, 16), forward = bend(a, b);
   expect(sharesTrack(forward, bend(b, a))).toBe(true);
   expect(sharesTrack(forward, bend(b, a, 'x'))).toBe(false);
   // Start partway along the curve so each walk has to advance to find the overlap.
   const samples = samplesOf(forward);
   const chord: Span = [samples[7], samples[6]];
   expect(sharesTrack(forward, chord)).toBe(true);
   expect(sharesTrack(chord, forward)).toBe(true);
});

it.each([2, 3])('keeps both marriage strokes moving toward the partner %i rows away after the shoulder', rows => {
   for (const down of [-1, 1]) {
      const a = point(0, 0), b = point(-104, down * rows * 28);
      const route = marriageArc(a, b, 28, 104, -down, true);
      const ordinary = marriageArc(a, b, 28, 104, -down);
      if (rows === 2) expect(route).toEqual(ordinary);
      else expect(route).not.toEqual(ordinary);
      for (const stroke of [route.slice(0, route.length / 2), route.slice(route.length / 2)]) {
         expectSmooth(stroke);
         const points = stroke.slice(1).flatMap(samplesOf);
         expect(points.every((p, i) => !i || down * (p.y - points[i - 1].y) >= -1e-8)).toBe(true);
      }
   }
});

it('keeps both strokes of a long marriage between occupied lanes and generations', () => {
   const row = 28, col = 104;
   for (const lanes of [1, 10]) {
      const first = point(0, 0), last = point(lanes * col, 22 * row);
      for (const [a, b] of [[first, last], [last, first]]) for (const side of [-1, 1]) {
         const route = marriageArc(a, b, row, col, side);
         for (let x = -col; x <= last.x + col; x += col) for (let y = 0; y <= last.y; y += row) {
            if (x === first.x && y === first.y || x === last.x && y === last.y) continue;
            const dot = { left: x - 5, right: x + 5, top: y - 5, bottom: y + 5 };
            expect(route.some(span => hitsBox(span, dot))).toBe(false);
         }
      }
   }
});

it('bends around the group at the first partner and returns to the lane gap', () => {
   const route = marriageArc(point(0, 0), point(-104, 686), 28, 104, -1, true);
   expectSmooth(route.slice(0, route.length / 2));
   expectSmooth(route.slice(route.length / 2));
   // The upper stroke wraps around the lower one, then returns below it.
   expect(route[0][0].y).toBeLessThan(route[route.length / 2][0].y);
   expect(route[1][1].y).toBeGreaterThan(route[route.length / 2 + 1][1].y);
   const children = { left: -83, right: 82, top: 12, bottom: 31 };
   const trunkNames = { left: -156, right: -112, top: -10, bottom: 670 };
   for (const span of route) {
      expect(hitsBox(span, children)).toBe(false);
      expect(hitsBox(span, trunkNames)).toBe(false);
      if (span.length === 2) expect(span[0].y).toBe(span[1].y);
   }
   const lane = { left: -60, right: -44, top: 60, bottom: 62 };
   expect(route.filter(span => hitsBox(span, lane))).toHaveLength(2);
});

it('keeps the detour’s long run clear of names that end in the partner’s half of the lane gap', () => {
   // The letters of a name two rows below the first partner, past the rounded corner, as Kenan beside Bath-sheba’s
   // line to David.
   // 3.5px is 2.2px on screen at 64%.
   const name = { left: -93, right: -52.3, top: 54, bottom: 61 };
   for (const side of [1, -1]) {
      const mirrored = side > 0 ? name : { ...name, left: -name.right, right: -name.left };
      const route = marriageArc(point(0, 0), point(-104 * side, 686), 28, 104, -1, true);
      for (const span of route) expect(hitsBox(span, mirrored, 3.5)).toBe(false);
   }
});
