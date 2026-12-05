import { expect, it } from 'vitest';
import { core } from '../../../timeline/__fixtures__/all/core';
import { minorPeople, people as majorPeople } from '../../../timeline/__fixtures__/all/people';
import type { Person } from '../../../timeline/contract';
import { fitZoom, treeLayout } from './treeLayout';

const people = new Map([ ...majorPeople.people, ...minorPeople.people ].map(p => [ p.id, p ]));
const options = { selected: 'obed', level: 2, highlight: 'anc', line: null, open: new Set<string>() } as const;

it('lays out generations and lanes with the prototype measures and parent order', () => {
   const layout = treeLayout(people, options);
   const node = (id: string) => layout.nodes.find(n => n.id === id)!;
   expect(layout.rowH).toBe(30);
   expect(layout.width).toBe(800);
   expect(node('obed').row).toBe(node('boaz').row + 1);
   expect(node('boaz').lane).toBeLessThan(node('mahlon').lane);
   expect(node('mahlon').lane).toBeLessThan(node('obed').lane);
   expect(node('obed').y).toBe(26 + node('obed').row * 30);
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
   expect(pill.label).toBe('2 hidden generations');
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
