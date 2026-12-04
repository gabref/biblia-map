import type { Fulfilment, LangText, TimelinePropheciesFile, When } from '../../contract';
import { name, pending, year } from './core';

function fulfilment(id: string, kind: Fulfilment['kind'], label: LangText, when: When | null): Fulfilment {
   return { ...pending, id, kind, label, when, event: null, future: false, order: null, zone: 'main', zoneEnd: null,
      beforeWriting: false, extends: null, extendedBy: [], people: [], groups: [], regions: [], places: [], refs: [] };
}

export const prophecies: TimelinePropheciesFile = {
   prophecies: [
      { ...pending, id: 'seventy-years', title: name('Seventy years', 'Settanta anni'), refs: [ [ 24025011, 24025012 ] ],
         chapters: [ 'jeremiah-25' ], spoken: year(-624), spokenFrom: 'chapter', by: [ 'jeremiah' ],
         regions: [ 'judah' ], places: [ 'jerusalem' ], importance: 'major', tags: [], fulfilments: [
            { ...fulfilment('seventy-years-desolation', 'literal', name('Desolation', 'Desolazione'), year(-606)),
               event: 'fall-of-jerusalem', regions: [ 'judah' ], places: [ 'jerusalem' ] },
            { ...fulfilment('seventy-years-babylon', 'partial', name('Babylon falls', 'Caduta di Babilonia'), year(-538)),
               event: 'fall-of-babylon', groups: [ 'babylonian-empire' ], regions: [ 'babylonia' ], places: [ 'babylon' ] },
         ] },
      { ...pending, id: 'statue-dream', title: name('The statue dream', 'Il sogno della statua'), refs: [ [ 27002031, 27002045 ] ],
         chapters: [ 'daniel-2' ], spoken: year(-603), spokenFrom: 'chapter', by: [ 'daniel' ], regions: [ 'babylonia' ],
         places: [ 'babylon' ], importance: 'major', tags: [], fulfilments: [
            fulfilment('statue-babylon', 'literal', name('Babylon', 'Babilonia'), year(-603)),
            { ...fulfilment('statue-type', 'type', name('Earlier pattern', 'Modello precedente'), year(-606)), beforeWriting: true },
            { ...fulfilment('statue-1914', 'major', name('Modern fulfilment', 'Adempimento moderno'), year(1914)),
               zone: 'modern', extendedBy: [ 'statue-kingdom' ] },
            { ...fulfilment('statue-kingdom', 'antitype', name('Future kingdom', 'Regno futuro'), null),
               future: true, order: 1, zone: 'future', extends: 'statue-1914' },
         ] },
   ],
};
