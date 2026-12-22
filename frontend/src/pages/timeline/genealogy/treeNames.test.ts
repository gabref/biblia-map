// @vitest-environment node
import { expect, it } from 'vitest';
import mainPeople from '../../../../public/generated/timeline/all/people.json';
import minorPeople from '../../../../public/generated/timeline/all/people-minor.json';
import type { Person } from '../../../timeline/contract';
import { treeLayout } from './treeLayout';
import { kinHints, nameInTree, namesakes, shortName } from './treeNames';

const everyone = new Map(([...mainPeople.people, ...minorPeople.people] as Person[]).map(person => [person.id, person]));
const longer = (ids: string[], locale: 'en' | 'it') => Object.fromEntries(namesakes(ids.map(id => everyone.get(id)!), everyone, locale));

it.each([
   // The same name twice in the data: the father, however far the two are from each other.
   ['en', { 'zedekiah': 'Zedekiah (son of Josiah)', 'zedekiah-son-of-jeconiah': 'Zedekiah (son of Jehoiachin)' }],
   ['it', { 'zedekiah': 'Sedechia (figlio di Giosia)', 'zedekiah-son-of-jeconiah': 'Sedechia (figlio di Ioiachin)' }],
   // Only a mother recorded, and no sex.
   ['en', { 'mahlah-daughter-of-zelophehad': 'Mahlah (daughter of Zelophehad)', 'mahlah-child-hammolecheth': 'Mahlah (child of Hammolecheth)' }],
   ['it', { 'mahlah-daughter-of-zelophehad': 'Mala (figlia di Zelofead)', 'mahlah-child-hammolecheth': 'Mala (figlio o figlia di Ammolechet)' }],
   // The brackets in the data are enough; the name without any gets a fact.
   ['en', { 'eleazar-son-of-aaron': 'Eleazar (son of Aaron)', 'eleazar-son-of-mahli': 'Eleazar (who had no sons)' }],
   ['it', { 'eleazar-son-of-aaron': 'Eleazaro (figlio di Aronne)', 'eleazar-son-of-mahli': 'Eleazaro (senza figli maschi)' }],
   // No parent recorded: whose father he is.
   ['en', { 'jehoiada-son-of-benaiah': 'Jehoiada (son of Benaiah)', 'jehoiada-father-of-benaiah': 'Jehoiada (parent of Benaiah)' }],
   ['it', { 'jehoiada-son-of-benaiah': 'Ieoiada (figlio di Benaia)', 'jehoiada-father-of-benaiah': 'Ieoiada (genitore di Benaia)' }],
   // Never a father by law only or marked as probable: the mother, the husband, a child.
   ['en', { 'jesus': 'Jesus (son of Mary)', 'jesus-son-of-eliezer': 'Jesus (son of Eliezer)', 'mary-mother-of-jesus': 'Mary (wife of Joseph)', 'mary-mother-of-john-mark': 'Mary (parent of Mark)' }],
   ['it', { 'jesus': 'Gesù (figlio di Maria)', 'jesus-son-of-eliezer': 'Gesù (figlio di Eliezer)', 'mary-mother-of-jesus': 'Maria (moglie di Giuseppe)', 'mary-mother-of-john-mark': 'Maria (genitore di Marco)' }],
   // Two sons of the same father: their first passages.
   ['en', { 'eliphelet-son-of-david': 'Eliphelet (2 Samuel 5:13-16)', 'eliphelet-first-of-two-sons-of-david': 'Eliphelet (1 Chronicles 3:6)' }],
   ['it', { 'eliphelet-son-of-david': 'Elifelet (2 Samuele 5:13-16)', 'eliphelet-first-of-two-sons-of-david': 'Elifelet (1 Cronache 3:6)' }],
] as const)('tells namesakes apart by what the data records (%s: %o)', (locale, names) => {
   expect(longer(Object.keys(names), locale)).toEqual(names);
});

it('does not say twice what the name says already', () => {
   // Both Zadoks are sons of an Ahitub, and the data calls one of them so.
   expect(longer(['zadok-son-ahitub-priest', 'zadok-son-ahitub-later'], 'en')).toEqual({
      'zadok-son-ahitub-priest': 'Zadok (son of Ahitub) (parent of Ahimaaz)', 'zadok-son-ahitub-later': 'Zadok (parent of Shallum)' });
});

it('knows someone best by the father, then the mother, a spouse and a child, and marks a parent by law or a probable link', () => {
   const relation = everyone.get('david')!.parents[0], link = (person: string, more: Partial<typeof relation> = {}) => ({ ...relation, person, ...more });
   const probable = { label: { en: 'probable father', it: 'probabile padre' } };
   const someone = { ...everyone.get('david')!, parents: [link('sarah'), link('terah', probable), link('isaac', { kind: 'legal' }), link('abraham'), link('nobody')],
      spouses: ['rebekah'], children: [link('esau', probable), link('jacob')] };
   expect(kinHints(someone, everyone, 'en', p => p.name.en)).toEqual([[1, 'son of Sarah'], [4, 'son of Terah'], [4, 'son of Isaac'], [0, 'son of Abraham'],
      [2, 'husband of Rebekah'], [4, 'parent of Esau'], [3, 'parent of Jacob']]);
   expect(kinHints({ ...someone, sex: 'female', parents: [link('terah')], children: [] }, everyone, 'it', p => p.name.it!)).toEqual([[0, 'figlia di Tera'], [2, 'moglie di Rebecca']]);
});

it('leaves alone a name nobody else shown has', () => {
   expect(longer(['david', 'zedekiah', 'eleazar-son-of-mahli'], 'en')).toEqual({});
});

it('has short names that are the full ones without their brackets, which the tree sets under them', () => {
   for (const locale of ['en', 'it'] as const) for (const person of everyone.values()) {
      const full = person.name[locale] ?? person.name.en, short = shortName(person, locale);
      expect(full === short || full.startsWith(short + ' ('), `${person.id}: ${short} / ${full}`).toBe(true);
   }
});

it.each(['en', 'it'] as const)('gives everyone in a tree an accessible name of their own (%s)', locale => {
   for (const [selected, level] of [['jesus', 1], ['david', 1], ['esau', 1], ['aaron', 1], ['jehoiachin', 2]] as const) {
      const layout = treeLayout(everyone, { selected, level, highlight: 'anc', line: null, open: new Set(), locale });
      const names = layout.nodes.map(n => nameInTree(layout, n, locale));
      expect(names.filter((name, i) => names.indexOf(name) !== i), selected).toEqual([]);
   }
});
