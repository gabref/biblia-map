import type { Position, TimelineJourneysFile } from '../../contract';
import { name, pending, span } from './core';

const seaRoute: Position[] = [ [ 34.5, 32.1 ], [ 28.8, 35.6 ] ];
export const journeys: TimelineJourneysFile = {
   journeys: [ {
      ...pending, id: 'paul-to-ephesus', title: name('From Caesarea to Ephesus', 'Da Cesarea a Efeso'),
      people: [ 'paul' ], when: span(52, 55), color: 'c1', importance: 'normal',
      stops: [ 'caesarea', 'jerusalem', 'ephesus' ], distanceKm: 1108, refs: [],
      legs: [
         { from: 'caesarea', to: 'jerusalem', by: 'land', when: null, days: 3, people: [ 'paul' ],
            via: [], route: null, path: [ [ 34.89, 32.5 ], [ 35.22, 31.78 ] ], supposed: false,
            distanceKm: 86, refs: [], label: null, confidence: 'high', sources: [] },
         { from: 'jerusalem', to: 'ephesus', by: 'sea', when: null, days: null, people: [ 'paul' ], via: [],
            route: { points: seaRoute, confidence: 'low', sources: [] }, path: [ [ 35.22, 31.78 ], ...seaRoute, [ 27.34, 37.94 ] ],
            supposed: true, distanceKm: 1022, refs: [], label: null, confidence: 'low', sources: [] },
      ],
   } ],
};
