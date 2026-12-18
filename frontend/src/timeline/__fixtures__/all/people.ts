import type { KinLink, LangText, ParentLink, Period, Person, TimelinePeopleFile } from '../../contract';
import { name, pending, span, verified, year } from './core';

function person(id: string, label: LangText): Person {
   return { ...pending, id, name: label, short: null, aliases: [], sex: 'male', scope: 'bible', importance: 'normal', importanceScore: 6, roles: [],
      color: 'neutral', born: null, died: null, region: null, periods: [], parents: [], ancestors: [], children: [],
      descendants: [], spouses: [], relations: [], relatedFrom: [], groups: [], tags: [], refs: [], writings: [], lineages: [] };
}

function period(role: Period['role'], start: number, end: number, regions: string[], places: string[]): Period {
   return { role, when: span(start, end), regions, places, of: null, label: null, journey: null, confidence: 'high', sources: [] };
}

function blood(person: string): KinLink {
   return { person, kind: 'blood', label: null };
}

function parent(link: KinLink): ParentLink {
   return { ...link, confidence: 'high', sources: [] };
}

const heir = name('heir of Mahlon', 'erede di Malon');
export const people: TimelinePeopleFile = {
   people: [
      { ...person('abraham', name('Abraham', 'Abraamo')), importance: 'major', roles: [ 'patriarch' ], color: 'c1',
         born: year(-2017), died: year(-1842), region: 'babylonia', parents: [ parent(blood('terah')) ],
         children: [ blood('isaac') ], descendants: [ blood('paul') ], lineages: [ 'abraham-to-paul' ],
         periods: [ period('lived', -2017, -1942, [ 'babylonia' ], [ 'ur' ]) ] },
      { ...person('isaac', name('Isaac', 'Isacco')), parents: [ parent(blood('abraham')) ], roles: [ 'patriarch' ],
         color: 'c1', born: year(-1917), died: year(-1737) },
      { ...person('jeremiah', name('Jeremiah', 'Geremia')), ...verified, importance: 'major', roles: [ 'prophet' ],
         color: 'c4', died: { ...year(-580), q: 'circa' }, region: 'judah', writings: [ 24 ],
         periods: [ period('prophesied', -646, -580, [ 'judah' ], [ 'jerusalem' ]) ],
         groups: [ 'kingdom-of-judah' ], relations: [ { person: 'nebuchadnezzar', kind: 'opponent', label: null,
            confidence: 'high', sources: [] } ] },
      { ...person('daniel', name('Daniel', 'Daniele')), importance: 'major', roles: [ 'prophet' ], color: 'c4',
         region: 'babylonia', writings: [ 27 ], periods: [ period('exiled', -617, -536, [ 'babylonia' ], [ 'babylon' ]) ] },
      { ...person('nebuchadnezzar', name('Nebuchadnezzar', 'Nabucodonosor')), importance: 'major', scope: 'world',
         roles: [ 'ruler' ], color: 'c8', region: 'babylonia', groups: [ 'babylonian-empire' ],
         relatedFrom: [ { person: 'jeremiah', kind: 'opponent', label: null } ],
         periods: [ { ...period('reigned', -624, -581, [ 'babylonia' ], [ 'babylon' ]), of: 'babylonian-empire' } ] },
      { ...person('paul', name('Paul', 'Paolo')), roles: [ 'apostle' ], color: 'c6', region: 'judah',
         ancestors: [ { ...parent(blood('abraham')), refs: [ [ 45011001, 45011001 ] ] } ], lineages: [ 'abraham-to-paul' ],
         periods: [ { ...period('travelled', 52, 55, [ 'judah', 'asia-minor' ], [ 'caesarea', 'jerusalem', 'ephesus' ]),
            journey: 'paul-to-ephesus', label: name('From Caesarea to Ephesus', 'Da Cesarea a Efeso') } ] },
   ],
};

export const minorPeople: TimelinePeopleFile = {
   people: [
      { ...person('terah', name('Terah', 'Tera')), importance: 'minor', children: [ blood('abraham') ] },
      { ...person('boaz', name('Boaz', 'Boaz')), importance: 'minor', children: [ blood('obed') ] },
      { ...person('mahlon', name('Mahlon', 'Malon')), importance: 'minor', children: [ { person: 'obed', kind: 'legal', label: heir } ] },
      { ...person('obed', name('Obed', 'Obed')), importance: 'minor',
         parents: [ parent(blood('boaz')), parent({ person: 'mahlon', kind: 'legal', label: heir }) ] },
   ],
};
