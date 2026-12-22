import { translate, type Locale } from '../../../i18n';
import type { KinLink, Person } from '../../../timeline/contract';
import { txt } from '../../../timeline/format/text';
import { verseRangeLabel } from '../../../timeline/format/verses';
import { groupBy } from './treeUtils';

type People = ReadonlyMap<string, Person>;

/** The shorter name the data gives, else the name without what its brackets add: "Jehoiada" for "Jehoiada (the priest)". */
export const shortName = (p: Person, locale: Locale) => txt(p.short, locale) || txt(p.name, locale).replace(/ \([^()]+\)$/, '');

/** What someone is to a parent, to a husband or wife and to a child. */
const KIN_WORDS = {
   male: ['sonOf', 'husbandOf', 'fatherOf'], female: ['daughterOf', 'wifeOf', 'motherOf'], unknown: ['childOf', 'spouseOf', 'parentOf'],
} as const;

/**
 * What the data records of someone's close family, in its order: "son of Becher". Parents, husband or wife, children;
 * never a link that skips generations. The lower the number, the better to know them by: the father, the mother, a
 * spouse, a child. 4 is for what no one should be known by: a parent by law only, and a link marked as probable.
 */
export function kinHints({ sex, parents, spouses, children }: Person, people: People, locale: Locale, nameOf: (p: Person) => string): Array<[number, string]> {
   const [child, spouse, parent] = KIN_WORDS[sex ?? 'unknown'];
   const rankOf = (link: KinLink, sure: number) => link.label || link.kind === 'legal' ? 4 : sure;
   return [
      ...parents.map(link => [rankOf(link, people.get(link.person)?.sex === 'female' ? 1 : 0), child, link.person] as const),
      ...spouses.map(person => [2, spouse, person] as const),
      ...children.map(link => [rankOf(link, 3), parent, link.person] as const),
   ].flatMap(([rank, key, id]) => people.has(id) ?
      [[rank, translate(locale, `timeline.genealogy.pick.${key}`, { name: nameOf(people.get(id)!) })]] : []);
}

/**
 * Longer names, by id, for the people shown who share a short name and whose full name does not already say who they
 * are: "Abijah (son of Becher)", with the first fact that is not true of a namesake too, or else their first passage.
 */
export function namesakes(shown: Person[], people: People, locale: Locale): Map<string, string> {
   const names = new Map<string, string>();
   for (const [short, same] of groupBy(shown, p => shortName(p, locale))) {
      const options = same.length < 2 ? [] : same.flatMap(p => {
         const name = txt(p.name, locale);
         const kin = kinHints(p, people, locale, other => shortName(other, locale)).filter(([rank]) => rank < 4).sort(([a], [b]) => a - b);
         const facts = [...kin.map(([, fact]) => fact), ...p.refs.slice(0, 1).map(ref => verseRangeLabel(ref, locale))];
         return [name, ...facts.filter(fact => !name.includes(fact)).map(fact => `${name} (${fact})`.replace(') (', ', '))].map(name => ({ id: p.id, name }));
      });
      for (const { id, name } of options) {
         if (name !== short && !names.has(id) && options.filter(other => other.name === name).length < 2) names.set(id, name);
      }
   }
   return names;
}

/** A person's full name in a tree, with what tells them from a namesake shown if the name alone does not. */
export const nameInTree = (layout: { names?: ReadonlyMap<string, string> }, { id, person }: { id: string; person: Person }, locale: Locale) =>
   layout.names?.get(id) ?? txt(person.name, locale);
