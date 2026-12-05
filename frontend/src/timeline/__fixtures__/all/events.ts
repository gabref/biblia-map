import type { LangText, TimelineEvent, TimelineEventsFile, When } from '../../contract';
import { name, pending, span, year } from './core';

function event(id: string, title: LangText, when: When): TimelineEvent {
   return { ...pending, id, title, when, kind: 'event', short: null, scope: 'bible', importance: 'major', regions: [],
      places: [], people: [], groups: [], partOf: null, parts: [], color: null, refs: [], tags: [] };
}

function era(id: string, title: LangText, start: number, end: number): TimelineEvent {
   return { ...event(id, title, span(start, end)), kind: 'era', short: title };
}

export const events: TimelineEventsFile = {
   events: [
      era('era-patriarchs', name('Patriarchs', 'Patriarchi'), -2017, -1727),
      era('era-divided-kingdom', name('Divided kingdom', 'Regno diviso'), -996, -606),
      era('era-exile', name('Exile', 'Esilio'), -606, -536),
      era('era-first-century', name('First century', 'Primo secolo'), -1, 100),
      { ...event('fall-of-jerusalem', name('Fall of Jerusalem', 'Caduta di Gerusalemme'), year(-606)),
         regions: [ 'judah' ], places: [ 'jerusalem' ], color: 'c1' },
      { ...event('fall-of-babylon', name('Fall of Babylon', 'Caduta di Babilonia'), year(-538)),
         scope: 'world', groups: [ 'babylonian-empire' ], regions: [ 'babylonia' ], places: [ 'babylon' ], color: 'c3' },
      { ...event('paul-in-ephesus', name('Paul in Ephesus', 'Paolo a Efeso'), span(52, 55)),
         importance: 'normal', people: [ 'paul' ], regions: [ 'asia-minor' ], places: [ 'ephesus' ], color: 'c5' },
   ],
};

export const minorEvents: TimelineEventsFile = {
   events: [ { ...event('jehoiachin-released', name('Jehoiachin released', 'Liberazione di Ioiachin'), year(-579)),
      importance: 'minor', regions: [ 'babylonia' ], color: 'c3' } ],
};
