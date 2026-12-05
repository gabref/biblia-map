import type { Chapter, RefersToFuture, TimelineChaptersFile, When } from '../../contract';
import { pending, span, verified, year } from './core';

function chapter(id: string, book: number, chapter: number, written: When): Chapter {
   return { ...pending, id, book, chapter, written, writtenFrom: 'book', writers: [], writersLabel: null, regions: [],
      places: [], placeName: null, refersTo: null, prophecies: [], sections: [] };
}

const reference: Pick<RefersToFuture, 'confidence' | 'sources' | 'refs' | 'label'> = {
   confidence: 'high', sources: [], refs: [], label: null,
};
const future: RefersToFuture = { ...reference, target: 'future', mode: 'foretells', forward: true, at: null };

export const chapters: TimelineChaptersFile = {
   chapters: [
      { ...chapter('genesis-12', 1, 12, year(-1512)),
         refersTo: [ { ...reference, target: 'person', person: 'abraham', when: null, at: span(-2017, -1842), mode: 'narrates', forward: false } ] },
      { ...chapter('psalms-90', 19, 90, { lo: -1512, hi: -459, q: 'between', p: 'year' }), writtenFrom: 'composed' },
      { ...chapter('jeremiah-25', 24, 25, year(-624)), ...verified, writtenFrom: 'chapter', writers: [ 'jeremiah' ],
         regions: [ 'judah' ], places: [ 'jerusalem' ], prophecies: [ 'seventy-years' ],
         refersTo: [ { ...reference, target: 'event', event: 'fall-of-jerusalem', at: year(-606),
            mode: 'foretells', forward: true, prophecy: 'seventy-years' } ],
         sections: [ { verses: [ 1, 14 ], confidence: 'medium' } ],
         sources: [ { cite: 'wol.jw.org', url: 'https://wol.jw.org/' }, { cite: 'Jeremiah 25:1', verses: [ [ 24025001, 24025001 ] ] } ] },
      { ...chapter('jeremiah-52', 24, 52, year(-579)), writers: [ 'jeremiah' ], regions: [ 'judah' ],
         refersTo: [ { ...reference, target: 'event', event: 'fall-of-jerusalem', at: year(-606), mode: 'narrates', forward: false } ] },
      { ...chapter('daniel-2', 27, 2, year(-603)), writtenFrom: 'chapter', writers: [ 'daniel' ],
         regions: [ 'babylonia' ], places: [ 'babylon' ], prophecies: [ 'statue-dream' ], refersTo: [ future ] },
      { ...chapter('matthew-24', 40, 24, year(41)), regions: [ 'judah' ], refersTo: [
         { ...reference, target: 'period', when: span(-1, 70), at: span(-1, 70),
            mode: 'narrates', forward: false, regions: [ 'judah' ], places: [] }, future,
      ] },
      { ...chapter('revelation-1', 66, 1, year(96)), regions: [ 'asia-minor' ], refersTo: [] },
   ],
};
