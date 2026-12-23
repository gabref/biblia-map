import { describe, expect, it, vi } from 'vitest';
import type { Person, TimelineCore, TimelineEvent } from '../../../timeline/contract';
import { covers, eventsNear, happens, sceneAt, whereIs } from './mapData';
import { START_VIEW } from './projection';

// The compiled data the app ships: the 601 B.C.E. scene of the review (Astra finding 1) checked on the real people.
const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');
const read = <T>(file: string) => JSON.parse(readFileSync('public/generated/timeline/all/' + file, 'utf8')) as T;
const core = read<TimelineCore>('core.json');
const main = read<{ people: Person[] }>('people.json').people;
const everyone = [ ...main, ...read<{ people: Person[] }>('people-minor.json').people ];
const events = [ ...read<{ events: TimelineEvent[] }>('events.json').events, ...read<{ events: TimelineEvent[] }>('events-minor.json').events ];
// "Main and secondary", the map's default people filter, as in the review's screenshot.
const shown = new Set(main.filter(person => person.importance !== 'minor').map(person => person.id));

describe('the map scene on the real data (Astra finding 1)', () => {
   const ids = (year: number) => sceneAt(main, year, core, START_VIEW, shown).map(({ person }) => person.id);
   it('601 B.C.E.: nobody from another century is on the scene', () => {
      const scene = ids(-600);
      const all = sceneAt(everyone, -600, core, START_VIEW, new Set(everyone.map(p => p.id))).map(({ person }) => person.id);
      // Open-ended periods that began centuries earlier, and periods with no start, long before these people lived.
      for (const id of [ 'joseph', 'rahab', 'joshua', 'eleazar-son-of-aaron', 'caleb-son-of-jephunneh', 'rezon', 'hosea', 'isaiah',
         'hiram-king-of-tyre', 'ethbaal', 'barnabas', 'ezra', 'nehemiah', 'belshazzar' ]) {
         expect(scene).not.toContain(id);
         expect(all).not.toContain(id);
      }
      // Two named verses plus Ezekiel's Insight biography put him in the default filter.
      expect(main.find(p => p.id === 'ezekiel')?.importance).toBe('normal');
      expect(main.find(p => p.id === 'apostle-john')?.importance).toBe('major');
      expect(scene).toEqual(expect.arrayContaining([ 'nebuchadnezzar', 'ezekiel', 'daniel', 'necho' ]));
      expect(all).toEqual(expect.arrayContaining([ 'nebuchadnezzar', 'ezekiel', 'daniel', 'necho' ]));
   });
   it('1900 C.E.: the scene is empty, whoever is shown', () => {
      expect(everyone.filter(person => whereIs(person, 1900, core))).toEqual([]);
   });
   it('a "before" birth does not hide a person from their recorded years (review r1 Important 1)', () => {
      const at = (id: string, year: number) => whereIs(main.find(person => person.id === id)!, year, core);
      // Jesse, born "before 1107 B.C.E.", in Judah 1200–1175 B.C.E.; Bath-sheba, born "before 1037", in Judah 1135–1045.
      expect(at('jesse', -1180)?.region).toBe('judah');
      expect(at('bath-sheba', -1050)?.region).toBe('judah');
      // James son of Alphaeus, born "before 33 C.E.", in Galilee 29–33 C.E.
      for (const year of [ 29, 31, 33 ]) expect(at('james-son-of-alphaeus', year)?.region).toBe('galilee');
   });
   it('an open end closes at the death: Joseph is in Egypt until he dies, not after', () => {
      const joseph = main.find(person => person.id === 'joseph')!;
      expect(whereIs(joseph, -1700, core)?.region).toBe('egypt');
      expect(whereIs(joseph, -1600, core)).toBeNull();
   });
   it('an "after" event counts at its one known year, never as "now" centuries later', () => {
      const joshua = events.find(event => event.id === 'death-of-joshua')!;
      expect(happens(joshua.when, -600)).toBe(false);
      expect(happens(joshua.when, -1466)).toBe(true);
      expect(eventsNear(events, -600).map(event => event.id)).not.toContain('death-of-joshua');
      expect(eventsNear(events, -1466, 99).map(event => event.id)).toContain('death-of-joshua');
      // No event the Bible tells is current in 1900 C.E.
      expect(events.filter(event => event.kind === 'event' && event.scope === 'bible' && happens(event.when, 1900))).toEqual([]);
   });
   it('a territory or power keeps its open side; an "after" instant does not', () => {
      expect(covers({ from: null, to: { lo: -524, hi: -524, q: 'exact', p: 'year' } }, -1500)).toBe(true);
      expect(covers({ lo: -1466, hi: null, q: 'after', p: 'year' }, -600)).toBe(false);
      expect(covers({ lo: -1466, hi: null, q: 'after', p: 'year' }, -1466)).toBe(true);
   });
});
