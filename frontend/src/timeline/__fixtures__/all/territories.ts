import type { LangText, Territory, TimelineTerritoriesFile } from '../../contract';
import { name, pending, span } from './core';

function territory(id: string, group: string, label: LangText, color: Territory['color'], bbox: Territory['bbox']): Territory {
   const [ west, south, east, north ] = bbox;
   return { ...pending, id, group, name: label, color, bbox, when: span(-996, -590), within: [], divisions: [],
      importance: 'major', polygons: [ [ [ [ west, south ], [ east, south ], [ east, north ], [ west, north ] ] ] ] };
}

export const territories: TimelineTerritoriesFile = {
   territories: [
      { ...territory('judah-territory', 'kingdom-of-judah', name('Judah', 'Giuda'), 'c1', [ 34, 30, 36, 32 ]),
         confidence: 'low', divisions: [ 'benjamin-territory' ] },
      { ...territory('benjamin-territory', 'tribe-of-benjamin', name('Benjamin', 'Beniamino'), 'c2', [ 35, 31.5, 35.5, 32 ]),
         within: [ 'judah-territory' ] },
      { ...territory('babylon-605', 'babylonian-empire', name('Babylonia', 'Babilonia'), 'c3', [ 43, 31, 45, 33 ]),
         when: span(-605, -539) },
   ],
};
