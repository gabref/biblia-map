import { expect, it } from 'vitest';
import { core } from '../../../timeline/__fixtures__/all/core';
import { minorPeople, people as majorPeople } from '../../../timeline/__fixtures__/all/people';
import { drawTree } from './treeDrawing';
import type { Person } from '../../../timeline/contract';
import { filterCount, fitZoom, immediateFamily, limitOffset, MAX_BOX, MIN_BOX, OPEN_TOP, openHeight, openView, startHighlight, treeLayout, twinRuns } from './treeLayout';

const people = new Map([ ...majorPeople.people, ...minorPeople.people ].map(p => [ p.id, p ]));
const options = { selected: 'obed', level: 2, highlight: 'anc', line: null, open: new Set<string>() } as const;

function pedigree(parents: Record<string, readonly string[]>, minor: string[] = []) {
   const base = people.get('obed')!;
   return new Map<string, Person>(Object.entries(parents).map(([id, ids]) => [id, {
      ...base, id, name: { en: id }, importance: minor.includes(id) ? 'minor' : 'major',
      parents: ids.map(person => ({ ...base.parents[0], person })),
      children: Object.entries(parents).filter(([, parents]) => parents.includes(id)).map(([person]) => ({ ...base.parents[0], person })),
      ancestors: [], descendants: [], spouses: [],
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
   // (The selection is one generation below the line's end: its own parents would always be shown.)
   const family = pedigree({ a: [], b: ['a'], c: ['b'], d: ['b'], e: ['c', 'd'], f: ['e'] }, ['b', 'c', 'd']);
   const line = { ...core.lineages[0], from: 'a', to: 'e', path: ['a', 'b', 'd', 'e'] };
   const opts = { ...options, level: 0, selected: 'f', line } as const;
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

it('keeps the largest descendant branch vertical with siblings in the nearest free lanes on both sides', () => {
   const family = pedigree({ root: [], first: ['root'], main: ['root'], third: ['root'], hidden: ['main'] }, ['hidden']);
   const { nodes } = treeLayout(family, { ...options, level: 0, selected: 'root', highlight: 'desc' });
   const lane = (id: string) => nodes.find(n => n.id === id)!.lane;
   expect(lane('main')).toBe(lane('root'));
   expect(lane('first')).toBe(lane('root') + 1);
   expect(lane('third')).toBe(lane('root') - 1);
});

it('separates the qualifying trunk run from a side run into the same child', () => {
   const family = pedigree({
      root: [], other: [], a: ['root'], b: ['a'], c: ['b'], d: ['other'], e: ['d'], f: ['e'], g: ['f'],
      child: ['c', 'g'], sibling: ['c', 'g'], grandchild: ['child'],
   }, ['a', 'b', 'c', 'd', 'e', 'f', 'g']);
   const layout = treeLayout(family, { ...options, level: 0, selected: 'grandchild' });
   const { x, y } = layout.nodes.find(n => n.id === 'child')!;
   const [trunk, side] = layout.pills.filter(p => p.child === 'child');
   expect(trunk).toMatchObject({ label: '+3', x, y: y - 14, run: ['c', 'b', 'a'] });
   expect(side).toMatchObject({ label: '+4', y: y - 14, side: true, run: ['g', 'f', 'e', 'd'] });
   expect(side.x + side.w / 2).toBeLessThan(trunk.x - trunk.w / 2);
   expect(y - layout.nodes.find(n => n.id === trunk.parent)!.y).toBe(layout.rowH);
});

it('deduplicates equivalent runs while retaining both descriptions, and counts the people a merged marker hides (review #5)', () => {
   const duplicate = pedigree({ grandchild: ['child'], child: ['hidden'], hidden: ['a', 'b'], a: [], b: [] }, ['hidden']);
   const opts = { ...options, level: 0, selected: 'grandchild' } as const;
   const collapsed = treeLayout(duplicate, opts);
   expect(collapsed.runs).toHaveLength(2);
   expect(collapsed.pills).toMatchObject([{ label: '+1', run: ['hidden'] }]);
   // Equivalent runs are one run: no card to choose between them.
   expect(collapsed.pills[0].parts).toBeUndefined();
   for (const run of collapsed.runs) expect(collapsed.pills[0].title).toContain(run.title);
   const branches = Array.from({ length: 10 }, (_, i) => 'm' + i);
   const many = pedigree({ grandchild: ['child'], child: branches, a: [], ...Object.fromEntries(branches.map(id => [id, ['a']])) }, branches);
   // One number, the people hidden ("+1 / +1 / …" read as a range); each run is kept for the marker's card.
   const [merged] = treeLayout(many, opts).pills;
   expect(merged).toMatchObject({ label: '+10', run: branches });
   expect(merged.parts?.map(p => p.run)).toEqual(branches.map(id => [id]));
});

it.each([
   ['cycle and self-parent', { start: ['last', 'start'], next: ['start'], last: ['next'] }],
   ['shared grandparent and repeated parent', { start: [], a: ['start'], b: ['start'], last: ['a', 'a', 'b'] }],
   ['sixty siblings', { start: [], ...Object.fromEntries(Array.from({ length: 60 }, (_, i) => ['s' + i, ['start']])) }],
] as const)('lays out %s deterministically with unique cells and no straight link through a dot', (_, parents) => {
   const family = pedigree(parents);
   const opts = { ...options, selected: 'start', highlight: 'desc' } as const;
   const layout = treeLayout(family, opts);
   expect(layout).toEqual(treeLayout(family, opts));
   expect(layout.nodes).toHaveLength(family.size);
   expect(new Set(layout.nodes.map(n => `${n.row}/${n.lane}`)).size).toBe(family.size);
   const nodes = new Map(layout.nodes.map(n => [n.id, n]));
   const box = { left: 0, right: layout.width, top: 0, bottom: layout.height };
   const drawing = drawTree(layout, nodes, nodes.get('start')!, 'en', box, box, 1, false);
   expect(drawing.links.length + drawing.stubs.length).toBeGreaterThan(0);
   for (const [i, p] of layout.pills.entries()) expect(layout.pills.slice(i + 1).every(q =>
      Math.abs(p.x - q.x) >= (p.w + q.w) / 2 || Math.abs(p.y - q.y) >= 14)).toBe(true);
});

it.each(['anc', 'desc', 'both'] as const)('opens a selection without a compiled line with %s highlighting', highlight => {
   const family = pedigree({ a: [], b: [], mid: ['a', 'b'], next: ['mid'], last: ['next', 'a'] });
   const { nodes, links } = treeLayout(family, { ...options, selected: 'mid', highlight });
   const byId = new Map(nodes.map(n => [n.id, n]));
   const trunk = byId.get('a')!.lane;
   expect(['a', 'mid', 'next', 'last'].map(id => byId.get(id)!.lane)).toEqual([trunk, trunk, trunk, trunk]);
   // The co-parent joins from the left, away from the names on the right of the trunk.
   expect(byId.get('b')!.lane).toBeLessThan(trunk);
   expect(nodes.filter(n => n.lit).map(n => n.id)).toEqual(
      highlight === 'anc' ? ['a', 'b', 'mid'] : highlight === 'desc' ? ['mid', 'next', 'last'] : ['a', 'b', 'mid', 'next', 'last']);
   expect(links).toEqual(expect.arrayContaining([
      expect.objectContaining({ from: 'next', to: 'last' }), expect.objectContaining({ from: 'a', to: 'last' }),
   ]));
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
   expect(layout.width).toBeGreaterThanOrEqual(Math.max(800, ...layout.nodes.map(n => n.x)));
   expect(node('obed').row).toBe(node('boaz').row + 1);
   expect(node('boaz').lane).not.toBe(node('mahlon').lane);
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
   // (Selected one generation below the run's end: the selection's own parents are always shown.)
   for (const [i, id] of ['a', 'b', 'c', 'd', 'e'].entries()) {
      family.set(id, { ...people.get('obed')!, id, importance: i === 1 || i === 2 ? 'minor' : 'major', spouses: [],
         children: [], parents: i ? [{ ...people.get('obed')!.parents[0], person: 'abcd'[i-1], kind: i === 2 ? 'legal' : 'blood' }] : [] });
   }
   const opts = { ...options, selected: 'e', level: 0 } as const;
   const collapsed = treeLayout(family, opts);
   const pill = collapsed.pills.find(p => p.kind === 'hidden')!;
   expect(pill.label).toBe('+2');
   expect(pill.title).toMatch(/ → .* · 2 hidden generations$/);
   expect(pill.parent).toBe('a');
   expect(new Set(pill.run)).toEqual(new Set(['b', 'c']));
   expect(collapsed.links).toMatchObject([{ from: 'a', to: 'd', kind: 'legal' }, { from: 'd', to: 'e', kind: 'blood' }]);
   const traced = treeLayout(family, { ...opts, line: { ...core.lineages[0], from: 'a', to: 'd', path: ['a', 'b', 'c', 'd'] } });
   expect(traced.links).toMatchObject([{ from: 'a', to: 'd', lit: true }, { from: 'd', to: 'e', lit: false }]);
   expect(traced.nodes.map(n => n.id)).toEqual(['a', 'd', 'e']);
   const expanded = treeLayout(family, { ...opts, open: new Set(pill.run) });
   expect(expanded.nodes.map(n => n.id)).toEqual(['a', 'b', 'c', 'd', 'e']);
   expect(expanded.pills.find(p => p.kind === 'close')).toMatchObject({ run: pill.run });
});

it('computes the zoom limits for a small and a tall tree', () => {
   const layout = treeLayout(people, options);
   expect(fitZoom(layout, { w: 800, h: 700 })).toEqual({ fit: 1, min: 0.35, max: 3 });
   expect(fitZoom({ ...layout, height: 7000 }, { w: 800, h: 700 })).toEqual({ fit: 0.1, min: 0.08, max: 3 });
});

it('retains the spouse pair on a shared row even with an intervening person', () => {
   const family = new Map(people);
   const child = people.get('obed')!, parent = child.parents[0];
   for (const id of ['intervening', 'opposite']) {
      family.set(id, { ...child, id, parents: [], ancestors: [], children: [], descendants: [], spouses: [] });
   }
   family.set('obed', { ...child, parents: [parent, { ...parent, person: 'intervening' }, { ...parent, person: 'opposite' }, child.parents[1]] });
   family.set('boaz', { ...people.get('boaz')!, spouses: ['mahlon'] });
   family.set('mahlon', { ...people.get('mahlon')!, spouses: ['boaz'] });
   const layout = treeLayout(family, options);
   const { spouses, nodes } = layout;
   expect(spouses).toHaveLength(1);
   const [a, b] = [spouses[0].a, spouses[0].b].map(id => nodes.find(n => n.id === id)!);
   expect(a.row).toBe(b.row);
   expect(b.lane - a.lane).toBe(2);
   const index = new Map(nodes.map(n => [n.id, n]));
   const frame = { top: 0, bottom: layout.height, left: 0, right: layout.width };
   const drawn = drawTree(layout, index, index.get('obed')!, 'en', frame, frame, 1, false);
   expect(drawn.spouses).toEqual([expect.objectContaining({ from: a.id, to: b.id, d: expect.stringMatching(/^M[^M]*C[^M]*M/) })]);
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

it('keeps the last highlighted lane in a wide opening when its short names fit', () => {
   const size = { w: 699, h: 756 };
   const trunk = Array.from({ length: 15 }, (_, i) => ({ x: 1040, y: i * 28, lit: true }));
   const partner = { x: 1456, y: 10 * 28, lit: true };
   const side = { x: 832, y: 9 * 28, lit: false };
   const view = openView([...trunk, partner, side], trunk.at(-1)!, size, 1, 'anc');
   expect(partner.x + view.x).toBeLessThanOrEqual(size.w - 48);
   expect(side.x + view.x).toBeGreaterThan(0);
});

it('opens without a highlighted dot in the strip at the right edge too narrow for its name (review #11)', () => {
   // A phone box beside the tool column: the selected person's line on the left, one highlighted partner far right.
   const size = { w: 337, h: 700 };
   const trunk = Array.from({ length: 12 }, (_, i) => ({ x: 400, y: i * 28, lit: true }));
   const partner = { x: 590, y: 5 * 28, lit: true };
   const view = openView([...trunk, partner], trunk.at(-1)!, size, 1, 'anc');
   const px = partner.x * view.k + view.x;
   // Either far enough in for a short name, or past the edge (where a stub or the row leads to her).
   expect(px <= size.w - 48 || px > size.w).toBe(true);
});

it('opens lower at the end of a long trunk but keeps the next visible row in the frame', () => {
   const size = { w: 700, h: 468 };
   const line = Array.from({ length: 30 }, (_, i) => ({ x: 100, y: i * 28, lit: true }));
   const target = line.at(-1)!;
   expect(target.y + openView(line, target, size, 1).y).toBeGreaterThan(size.h * 2 / 3);
   const neighbour = { x: 204, y: target.y + 28, lit: false };
   expect(target.y + openView([...line, neighbour], target, size, 1).y).toBeLessThanOrEqual(size.h - OPEN_TOP - 28);
   const next = { ...neighbour, y: target.y + 56, lit: true };
   expect(target.y + openView([...line, next], target, size, 1, 'both').y).toBeLessThanOrEqual(size.h * 2 / 3);
});

it('shrinks the box to the people across it when they run across, not down (review I-9)', () => {
   const line = Array.from({ length: 30 }, (_, i) => ({ x: 4000 - i * 150, y: 2000 - i * 30, lit: true }));
   expect(openHeight(line, line[0], 700, 'anc')).toBe(MIN_BOX);
   const tall = Array.from({ length: 60 }, (_, i) => ({ x: 100, y: i * 30, lit: true }));
   expect(openHeight(tall, tall[59], 700, 'anc')).toBe(MAX_BOX);
   const mid = Array.from({ length: 20 }, (_, i) => ({ x: 100, y: i * 30, lit: true }));
   expect(openHeight(mid, mid[19], 700, 'anc')).toBe(19 * 30 + 3 * OPEN_TOP);
});

it('tells twin runs between the same two people apart (design re-review m-8)', () => {
   const run = (id: string, dash: string, hidden: string[]) => ({ id, parent: 'terah', child: 'jacob', dash, run: hidden });
   expect(twinRuns([ run('a', 'none', [ 'x', 'isaac' ]), run('b', '3 2', [ 'y', 'z', 'isaac' ]) ]))
      .toEqual(new Map([ [ 'a', { kind: 'blood' } ], [ 'b', { kind: 'legal' } ] ]));
   expect(twinRuns([ run('a', 'none', [ 'x', 'isaac' ]), run('b', 'none', [ 'y', 'z', 'nahor' ]) ]))
      .toEqual(new Map([ [ 'a', { via: 'isaac' } ], [ 'b', { via: 'nahor' } ] ]));
   expect(twinRuns([ run('a', 'none', [ 'x' ]), { ...run('b', 'none', [ 'y' ]), child: 'esau' } ]).size).toBe(0);
});

it('draws named vertical stubs only when their text fits the viewport and no equivalent pill is drawn', () => {
   const child = 'Child', parent = 'Parent';
   const layout = treeLayout(pedigree({ [child]: [parent], [parent]: [] }), { ...options, selected: child });
   const nodes = new Map(layout.nodes.map(n => [n.id, n]));
   const b = nodes.get(child)!, a = nodes.get(parent)!;
   // Put this relation over the row limit without adding intervening obstacles.
   a.x += 60;
   b.x += 60;
   b.row = a.row + 5;
   b.y = a.y + 5 * layout.rowH;
   const compact = { left: 0, right: layout.width, top: 0, bottom: b.y + 50 };
   const span = 2 * (b.y - a.y) + 1;
   const box = { ...compact, right: Math.max(span, compact.right), bottom: Math.max(span, compact.bottom) };
   const draw = (viewport = box, k = 1) => drawTree(layout, nodes, b, 'en', viewport, box, k, false);
   // The same clear five-row link spans over half the compact viewport,
   // but just under half the larger one. Only the latter gets a stroke.
   expect(draw(compact).stubs.map(s => s.label.name).sort()).toEqual(['↑ Parent', '↓ Child']);
   expect(draw(compact).links.filter(link => !link.preview)).toHaveLength(0);
   expect(draw().stubs).toHaveLength(0);
   expect(draw().links).toEqual([expect.objectContaining({ from: parent, to: child, faint: true })]);
   // Block the lane so the two-ended stub checks below exercise a genuine obstruction.
   const blocker = { ...a, id: 'blocker', row: a.row + 2, y: a.y + 2 * layout.rowH, lit: false };
   layout.nodes.push(blocker);
   nodes.set(blocker.id, blocker);
   const { stubs } = draw(compact);
   expect(stubs.map(s => s.label.name).sort()).toEqual(['↑ Parent', '↓ Child']);
   expect(stubs.find(s => s.node === b)?.label.bottom).toBeLessThan(b.y);
   expect(stubs.find(s => s.node === a)?.label.top).toBeGreaterThan(a.y);
   expect(stubs.every(s => s.length === 'long')).toBe(true);
   expect(draw().stubs.map(s => s.label.name).sort()).toEqual(['↑ Parent', '↓ Child']);
   expect(draw(compact, 0.8).stubs.map(s => s.label.name).sort()).toEqual(['↑ Parent', '↓ Child']);
   expect(draw(box, 0.8).stubs).toHaveLength(0);
   expect(draw(box, 0.8).links).toEqual([expect.objectContaining({ from: parent, to: child, faint: true })]);
   expect(draw(compact, 0.59).stubs).toHaveLength(0);
   expect(draw(compact, 0.59).links).toEqual([expect.objectContaining({ from: parent, to: child })]);
   const oneStubFits = drawTree(layout, nodes, b, 'en', compact, compact, 1, false, (name, px) =>
      ({ width: name === '↓ Child' ? layout.width * 2 : name.length * px * 0.5, height: px }));
   expect(oneStubFits.stubs).toHaveLength(0);
   expect(oneStubFits.links).toEqual([expect.objectContaining({ from: parent, to: child, faint: true })]);
   // The top dot is culled from the viewport but its stem could reach into it.
   const clipped = { ...compact, top: a.y + 23 };
   const clippedStubs = draw(clipped).stubs;
   expect(clippedStubs.some(stub => stub.node === a)).toBe(false);
   expect(clippedStubs.some(stub => stub.node === b)).toBe(true);

   layout.pills.push({ id: 'merged', kind: 'hidden', x: b.x, y: b.y - 14, child,
      parent: 'Another parent', parents: ['Another parent', parent], label: '+1', w: 30, run: ['missing'], title: parent, dash: 'none' });
   expect(draw().pills).toHaveLength(1);
   expect(draw().stubs).toHaveLength(0);
   expect(draw().links.map(link => link.id)).toEqual(['merged']);
});

it('always shows the selected person’s parents, spouses and children, whatever the level (review #3)', () => {
   const family = pedigree({ grand: [], parent: ['grand'], person: ['parent'], child: ['person'], grandchild: ['child'] },
      ['grand', 'parent', 'child', 'grandchild']);
   family.set('wife', { ...family.get('grand')!, id: 'wife', importance: 'minor', spouses: ['person'], parents: [], children: [] });
   family.set('person', { ...family.get('person')!, spouses: ['wife'] });
   expect([...immediateFamily(family, 'person')].sort()).toEqual(['child', 'parent', 'wife']);
   const shown = treeLayout(family, { ...options, level: 0, selected: 'person' }).nodes.map(n => n.id).sort();
   expect(shown).toEqual(['child', 'parent', 'person', 'wife']);
});

it('starts "Light up" on descendants for a person with no recorded ancestors, else on ancestors (review #3)', () => {
   const family = pedigree({ root: [], child: ['root'], lone: [] });
   expect(startHighlight(family, 'root')).toBe('desc');
   expect(startHighlight(family, 'child')).toBe('anc');
   expect(startHighlight(family, 'lone')).toBe('anc');
   expect(filterCount({ level: 1, highlight: 'desc', open: new Set(), checked: false, start: 'desc' })).toBe(0);
   expect(filterCount({ level: 1, highlight: 'anc', open: new Set(), checked: false, start: 'desc' })).toBe(1);
});

it('opens with no dot on the top or bottom edge of the box (a 27-row box with the person at a third)', () => {
   const nodes = Array.from({ length: 60 }, (_, row) => ({ x: 100, y: 26 + row * 28, lit: row >= 20 }));
   const target = nodes[20];
   const size = { w: 700, h: 756 };
   const view = openView(nodes, target, size, 1, 'desc');
   const ys = nodes.map(n => n.y + view.y);
   expect(ys.filter(y => Math.abs(y) < 6 || Math.abs(y - size.h) < 6)).toEqual([]);
   expect(target.y + view.y).toBeGreaterThan(0);
   expect(target.y + view.y).toBeLessThan(size.h);
});

it('spreads a large family only on the selected phone row and leaves room above and below it', () => {
   const family = pedigree({
      father: [], target: ['father'], a: [], b: [], c: [], d: [], e: [],
      one: ['target', 'a'], two: ['target', 'b'], three: ['target', 'c'],
      four: ['target', 'd'], five: ['target', 'e'], six: ['target', 'e'],
   });
   const partners = ['a', 'b', 'c', 'd', 'e'];
   family.set('target', { ...family.get('target')!, spouses: partners });
   for (const id of partners) family.set(id, { ...family.get(id)!, spouses: ['target'] });
   const opts = { ...options, selected: 'target' };
   const desktop = treeLayout(family, opts);
   const { nodes, rowH } = treeLayout(family, { ...opts, phone: true });
   const focus = nodes.find(n => n.id === opts.selected)!;
   expect(focus.person.spouses.length).toBeGreaterThan(4);
   const delta = (n: typeof focus) => n.x - desktop.nodes.find(d => d.id === n.id)!.x;
   // The eight-pixel left inset limits the outward shift on this small pedigree.
   expect(new Set(nodes.filter(n => n.row === focus.row).map(delta))).toEqual(new Set([-8, 0, 20]));
   expect(nodes.filter(n => n.row !== focus.row).every(n => delta(n) === 0)).toBe(true);
   const y = (offset: number) => nodes.find(n => n.row === focus.row + offset)!.y;
   expect(focus.y - y(-1)).toBe(rowH + 31);
   expect(y(1) - focus.y).toBe(rowH + 30);
});
