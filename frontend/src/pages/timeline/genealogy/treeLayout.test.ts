import { expect, it } from 'vitest';
import { core } from '../../../timeline/__fixtures__/all/core';
import { minorPeople, people as majorPeople } from '../../../timeline/__fixtures__/all/people';
import type { Person } from '../../../timeline/contract';
import { filterCount, fitZoom, limitOffset, MAX_BOX, MIN_BOX, OPEN_TOP, openHeight, openView, packPills, treeLayout, twinRuns } from './treeLayout';

const people = new Map([ ...majorPeople.people, ...minorPeople.people ].map(p => [ p.id, p ]));
const options = { selected: 'obed', level: 2, highlight: 'anc', line: null, open: new Set<string>() } as const;

function pedigree(parents: Record<string, string[]>, minor: string[] = []) {
   const base = people.get('obed')!;
   return new Map<string, Person>(Object.entries(parents).map(([id, ids]) => [id, {
      ...base, id, importance: minor.includes(id) ? 'minor' : 'major',
      parents: ids.map(person => ({ ...base.parents[0], person })),
   }]));
}

it('keeps a primary trunk and distinct, vertically aligned co-parent branches across four generations', () => {
   const family = pedigree({
      child: ['a', 'b'], a: ['aa', 'ab'], b: ['ba', 'bb'],
      aa: ['aaa', 'aab'], ab: ['aba', 'abb'], ba: ['baa', 'bab'], bb: ['bba', 'bbb'],
      aaa: [], aab: [], aba: [], abb: [], baa: [], bab: [], bba: [], bbb: [],
   });
   const { nodes } = treeLayout(family, { ...options, selected: 'child' });
   const lanes = new Map(nodes.map(n => [n.id, n.lane]));
   for (const chain of [['aaa', 'aa', 'a', 'child'], ['baa', 'ba', 'b'], ['aba', 'ab'], ['bba', 'bb']]) {
      expect(new Set(chain.map(id => lanes.get(id))).size).toBe(1);
   }
   expect(lanes.get('a')).toBeLessThan(lanes.get('b')!);
   expect(new Set(nodes.map(n => [n.row, n.lane].join(','))).size).toBe(nodes.length);
});

it('keeps the compiled path through the second of two converging hidden branches', () => {
   const family = pedigree({ a: [], b: ['a'], c: ['b'], d: ['b'], e: ['c', 'd'] }, ['b', 'c', 'd']);
   const line = { ...core.lineages[0], from: 'a', to: 'e', path: ['a', 'b', 'd', 'e'] };
   const opts = { ...options, level: 0, selected: 'e', line } as const;
   const collapsed = treeLayout(family, opts);
   expect(collapsed.links.filter(e => e.lit)).toMatchObject([{ from: 'a', to: 'e' }]);
   const pill = collapsed.pills.find(p => p.kind === 'hidden' && p.run.includes('d'))!;
   expect(pill.run).toEqual(['d', 'b']);
   const expanded = treeLayout(family, { ...opts, open: new Set(pill.run) });
   expect(expanded.links.filter(e => e.lit).map(e => [e.from, e.to])).toEqual([['a', 'b'], ['b', 'd'], ['d', 'e']]);
   expect(expanded.pills.find(p => p.kind === 'close')?.run).toEqual(pill.run);
});

it('keeps the highlighted line in one lane even when it follows the second parent', () => {
   const family = pedigree({ a: [], b: [], c: ['a'], d: ['b'], e: ['c', 'd'], f: ['e'] }, ['c', 'd']);
   const line = { ...core.lineages[0], from: 'b', to: 'f', path: ['b', 'd', 'e', 'f'] };
   for (const level of [0, 2] as const) {
      const { nodes, links } = treeLayout(family, { ...options, level, selected: 'f', line });
      expect(new Set(nodes.filter(n => n.lit).map(n => n.x)).size).toBe(1);
      expect(links.some(link => !link.lit && link.to === 'e')).toBe(true);
   }
});

it('gives the largest descendant branch the parent lane and puts its siblings to the right', () => {
   const family = pedigree({ root: [], first: ['root'], main: ['root'], third: ['root'], hidden: ['main'] }, ['hidden']);
   const { nodes } = treeLayout(family, { ...options, level: 0, selected: 'root', highlight: 'desc' });
   const lane = (id: string) => nodes.find(n => n.id === id)!.lane;
   expect(lane('main')).toBe(lane('root'));
   expect(lane('first')).toBeGreaterThan(lane('root'));
   expect(lane('third')).toBeGreaterThan(lane('first'));
});

it('uses one row step for collapsed runs regardless of length and anchors one merged pill per child', () => {
   const family = pedigree({
      root: [], other: [], a: ['root'], b: ['a'], c: ['b'], d: ['other'], e: ['d'], f: ['e'], g: ['f'],
      child: ['c', 'g'], sibling: ['c', 'g'], grandchild: ['child'],
   }, ['a', 'b', 'c', 'd', 'e', 'f', 'g']);
   const layout = treeLayout(family, { ...options, level: 0, selected: 'grandchild' });
   const ys = [...new Set(layout.nodes.map(n => n.y))].sort((a, b) => a - b);
   expect(ys.slice(1).every((y, i) => y - ys[i] <= 2 * layout.rowH)).toBe(true);
   expect(ys[1] - ys[0]).toBe(layout.rowH);
   expect(layout.runs.filter(p => p.child === 'child').map(p => p.label)).toEqual(['+3', '+4']);
   expect(layout.pills.filter(p => p.child === 'child')).toMatchObject([
      { label: '+3 / +4', run: ['c', 'b', 'a', 'g', 'f', 'e', 'd'] },
   ]);
   for (const [i, p] of layout.pills.entries()) {
      const child = layout.nodes.find(n => n.id === p.child)!;
      expect([p.x, p.y]).toEqual([child.x, child.y - 14]);
      expect(layout.pills.slice(i + 1).every(q =>
         Math.abs(p.x - q.x) >= (p.w + q.w) / 2 || Math.abs(p.y - q.y) >= 14)).toBe(true);
   }
   const childPill = layout.pills.find(p => p.child === 'child')!;
   const expanded = treeLayout(family, { ...options, level: 0, selected: 'grandchild', open: new Set(childPill.run) });
   expect(childPill.run.every(id => expanded.nodes.some(n => n.id === id))).toBe(true);
   expect(expanded.pills.filter(p => p.child === 'child')).toMatchObject([
      { kind: 'close', label: '−3 / −4', run: childPill.run },
   ]);
});

it('keeps co-parents in order when their subtrees share an ancestor', () => {
   const family = pedigree({ child: ['a', 'b'], a: ['shared', 'other'], b: ['shared'], shared: [], other: [] });
   const { nodes } = treeLayout(family, { ...options, selected: 'child' });
   expect(nodes.find(n => n.id === 'a')!.lane).toBeLessThan(nodes.find(n => n.id === 'b')!.lane);
});

it('lays out generations with a child in the main parent lane', () => {
   const layout = treeLayout(people, options);
   const node = (id: string) => layout.nodes.find(n => n.id === id)!;
   expect(layout.rowH).toBe(28);
   expect(layout.width).toBe(800);
   expect(node('obed').row).toBe(node('boaz').row + 1);
   expect(node('boaz').lane).toBeLessThan(node('mahlon').lane);
   expect(node('boaz').lane).toBe(node('obed').lane);
   expect(node('obed').y).toBe(26 + node('obed').row * layout.rowH);
   expect(node('paul').onTimeline).toBe(true);
   expect(node('obed').onTimeline).toBe(false);
   expect(new Set(layout.nodes.map(n => [n.row, n.lane].join(','))).size).toBe(layout.nodes.length);
});

it('draws legal links dashed and marks descent across unrecorded generations with a gap', () => {
   const layout = treeLayout(people, options);
   expect(layout.links.find(k => k.from === 'mahlon' && k.to === 'obed')).toMatchObject({ kind: 'legal', dash: '3 2', lit: true });
   expect(layout.links.find(k => k.from === 'boaz' && k.to === 'obed')).toMatchObject({ kind: 'blood', dash: 'none' });
   expect(layout.links.find(k => k.to === 'paul')).toMatchObject({ via: 'ancestor', lit: false });
   expect(layout.pills.some(p => p.kind === 'gap' && p.label === '⋯')).toBe(true);
});

it('lights exactly the compiled lineage path', () => {
   const layout = treeLayout(people, { ...options, selected: 'paul', line: core.lineages[0] });
   expect(layout.nodes.filter(n => n.lit).map(n => n.id)).toEqual([ 'abraham', 'paul' ]);
   expect(layout.links.filter(k => k.lit).map(k => [k.from, k.to])).toEqual([[ 'abraham', 'paul' ]]);
});

it('collapses, opens and closes two minor generations without losing the kind of descent', () => {
   const family = new Map<string, Person>();
   for (const [i, id] of ['a', 'b', 'c', 'd'].entries()) {
      family.set(id, { ...people.get('obed')!, id, importance: i === 1 || i === 2 ? 'minor' : 'major',
         parents: i ? [{ ...people.get('obed')!.parents[0], person: 'abc'[i-1], kind: i === 2 ? 'legal' : 'blood' }] : [] });
   }
   const opts = { ...options, selected: 'd', level: 0 } as const;
   const collapsed = treeLayout(family, opts);
   const pill = collapsed.pills.find(p => p.kind === 'hidden')!;
   expect(pill.label).toBe('+2');
   expect(pill.title).toBe('2 hidden generations');
   expect(pill.parent).toBe('a');
   expect(new Set(pill.run)).toEqual(new Set(['b', 'c']));
   expect(collapsed.links).toMatchObject([{ from: 'a', to: 'd', kind: 'legal' }]);
   const traced = treeLayout(family, { ...opts, line: { ...core.lineages[0], from: 'a', to: 'd', path: ['a', 'b', 'c', 'd'] } });
   expect(traced.links).toMatchObject([{ from: 'a', to: 'd', lit: true }]);
   expect(traced.nodes.map(n => n.id)).toEqual(['a', 'd']);
   const expanded = treeLayout(family, { ...opts, open: new Set(pill.run) });
   expect(expanded.nodes.map(n => n.id)).toEqual(['a', 'b', 'c', 'd']);
   expect(expanded.pills.find(p => p.kind === 'close')).toMatchObject({ run: pill.run });
});

it('computes the zoom limits for a small and a tall tree', () => {
   const layout = treeLayout(people, options);
   expect(fitZoom(layout, { w: 800, h: 700 })).toEqual({ fit: 1, min: 0.35, max: 3 });
   expect(fitZoom({ ...layout, height: 7000 }, { w: 800, h: 700 })).toEqual({ fit: 0.1, min: 0.08, max: 3 });
});

it('draws spouse rings on a shared row, arching over an intervening person', () => {
   const family = new Map(people);
   const child = people.get('obed')!, parent = child.parents[0];
   family.set('obed', { ...child, parents: [parent, { ...parent, person: 'terah' }, child.parents[1]] });
   family.set('boaz', { ...people.get('boaz')!, spouses: ['mahlon'] });
   family.set('mahlon', { ...people.get('mahlon')!, spouses: ['boaz'] });
   const { spouses } = treeLayout(family, options);
   expect(spouses).toHaveLength(1);
   expect(spouses[0].d).toContain('Q');
});

it('lets the edge of a larger tree come in as far as the middle of the viewport, and centres a smaller one', () => {
   // Tree 1000 wide in a 400 viewport: offsets from 400 - 1000 - 200 to 200.
   expect(limitOffset(500, 400, 1000)).toBe(200);
   expect(limitOffset(-2000, 400, 1000)).toBe(-800);
   expect(limitOffset(-300, 400, 1000)).toBe(-300);
   expect(limitOffset(-300, 400, 300)).toBe(50);
   // The far edge may come up to `reach` from the near side, never past the middle the other way.
   expect(limitOffset(-2000, 400, 1000, 96)).toBe(-904);
   expect(limitOffset(500, 400, 1000, 96)).toBe(200);
});

it('counts the filters that differ from their defaults', () => {
   const defaults = { level: 1, highlight: 'anc', open: new Set<string>(), checked: false } as const;
   expect(filterCount(defaults)).toBe(0);
   expect(filterCount({ ...defaults, level: 0 })).toBe(1);
   expect(filterCount({ ...defaults, level: 2 })).toBe(1);
   expect(filterCount({ ...defaults, highlight: 'both' })).toBe(1);
   expect(filterCount({ ...defaults, open: new Set([ 'a', 'b' ]) })).toBe(1);
   expect(filterCount({ ...defaults, checked: true })).toBe(1);
   expect(filterCount({ level: 0, highlight: 'desc', open: new Set([ 'a' ]), checked: true })).toBe(4);
});

it('opens with the people above the selected person near the top of the box, not in its middle', () => {
   const nodes = [ { x: 100, y: 300 }, { x: 200, y: 340 }, { x: 260, y: 380 }, { x: 5000, y: 0 } ];
   const target = nodes[2], size = { w: 700, h: 960 };
   // Across: the person in the middle. Down: the topmost person in that band (y 300) at OPEN_TOP; the far node is ignored.
   expect(openView(nodes, target, size, 1)).toEqual({ x: 90, y: OPEN_TOP - 300, k: 1 });
   // A tall family already fills the top: the person stays centred.
   const deep = [ { x: 0, y: 0 }, { x: 10, y: 2000 } ];
   expect(openView(deep, deep[1], size, 1).y).toBe(480 - 2000);
   expect(openView(nodes, target, size, 2)).toEqual({ x: 350 - 520, y: OPEN_TOP - 600, k: 2 });
});

it('opens on as many highlighted people as the box holds, the person in it (review I-9)', () => {
   const size = { w: 700, h: 960 };
   // A line of ancestors running up and far to the left: the box takes the person and the nearest of them.
   const line = Array.from({ length: 30 }, (_, i) => ({ x: 4000 - i * 150, y: 2000 - i * 30, lit: true }));
   const target = line[0];
   const view = openView([ ...line, { x: 5000, y: 0, lit: false } ], target, size, 1, 'anc');
   const inBox = (n: { x: number; y: number }) => n.x * view.k + view.x >= 0 && n.x * view.k + view.x <= size.w - 140
      && n.y * view.k + view.y >= 0 && n.y * view.k + view.y <= size.h;
   // The person in the middle third, at the right of it, the nearest ancestors up-left of them.
   expect(target.x + view.x).toBeGreaterThan(440);
   expect(target.x + view.x).toBeLessThanOrEqual(700 * 2 / 3);
   expect(target.y + view.y).toBeGreaterThanOrEqual(320);
   expect(target.y + view.y).toBeLessThanOrEqual(640);
   expect(line.filter(inBox).length).toBe(4);
   // A family that fits is framed whole.
   const small = [ { x: 100, y: 100, lit: true }, { x: 300, y: 160, lit: true }, { x: 500, y: 220, lit: true } ];
   const framed = openView(small, small[2], size, 1, 'desc');
   expect(small.every(n => n.x + framed.x >= 0 && n.x + framed.x <= 560 && n.y + framed.y >= 0)).toBe(true);
});

it('shrinks the box to the people across it when they run across, not down (review I-9)', () => {
   const line = Array.from({ length: 30 }, (_, i) => ({ x: 4000 - i * 150, y: 2000 - i * 30, lit: true }));
   expect(openHeight(line, line[0], 700, 'anc')).toBe(MIN_BOX);
   const tall = Array.from({ length: 60 }, (_, i) => ({ x: 100, y: i * 30, lit: true }));
   expect(openHeight(tall, tall[59], 700, 'anc')).toBe(MAX_BOX);
   const mid = Array.from({ length: 20 }, (_, i) => ({ x: 100, y: i * 30, lit: true }));
   expect(openHeight(mid, mid[19], 700, 'anc')).toBe(19 * 30 + 3 * OPEN_TOP);
});

it('packs pills of one line 4px apart and clear of the names on it (review I-10)', () => {
   const names = [ { left: 90, right: 170, top: 95, bottom: 105 } ];
   const lefts = packPills([ { left: 100, w: 30, y: 100 }, { left: 110, w: 30, y: 100 }, { left: 400, w: 30, y: 100 }, { left: 100, w: 30, y: 200 } ], names, 14);
   expect(lefts).toEqual([ 174, 208, 400, 100 ]);
   // Pushed further than the cap: left out, the others as before (code re-review m-3).
   expect(packPills([ { left: 100, w: 30, y: 100 }, { left: 110, w: 30, y: 100 } ], names, 14, 4, 80)).toEqual([ 174, null ]);
});

it('tells twin runs between the same two people apart (design re-review m-8)', () => {
   const run = (id: string, dash: string, hidden: string[]) => ({ id, parent: 'terah', child: 'jacob', dash, run: hidden });
   expect(twinRuns([ run('a', 'none', [ 'x', 'isaac' ]), run('b', '3 2', [ 'y', 'z', 'isaac' ]) ]))
      .toEqual(new Map([ [ 'a', { kind: 'blood' } ], [ 'b', { kind: 'legal' } ] ]));
   expect(twinRuns([ run('a', 'none', [ 'x', 'isaac' ]), run('b', 'none', [ 'y', 'z', 'nahor' ]) ]))
      .toEqual(new Map([ [ 'a', { via: 'isaac' } ], [ 'b', { via: 'nahor' } ] ]));
   expect(twinRuns([ run('a', 'none', [ 'x' ]), { ...run('b', 'none', [ 'y' ]), child: 'esau' } ]).size).toBe(0);
});
