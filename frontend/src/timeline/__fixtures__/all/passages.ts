import type { Passage, TimelinePassagesFile, VerseRange } from '../../contract';

function passage(mode: Passage['mode'], from: Passage['from'], refs: VerseRange[]): Passage {
   return { mode, from, refs, chapter: null, prophecy: null, fulfilment: null, label: null, confidence: 'high', sources: [] };
}

const babylon: Passage = { ...passage('foretells', 'prophecy', [ [ 24025011, 24025012 ] ]),
   prophecy: 'seventy-years', fulfilment: 'seventy-years-babylon' };

export const passages: TimelinePassagesFile = { byEntry: {
   abraham: [ { ...passage('narrates', 'refersTo', [ [ 1012000, 1012000 ] ]), chapter: 'genesis-12' } ],
   daniel: [ passage('wrote', 'writer', [ [ 27002000, 27002000 ] ]) ],
   jeremiah: [
      passage('speaks', 'passage', [ [ 24025001, 24025014 ] ]),
      passage('wrote', 'writer', [ [ 24025000, 24025000 ], [ 24052000, 24052000 ] ]),
   ],
   'fall-of-jerusalem': [
      { ...passage('narrates', 'refersTo', [ [ 24052000, 24052000 ] ]), chapter: 'jeremiah-52' },
      { ...passage('foretells', 'refersTo', [ [ 24025000, 24025000 ] ]), chapter: 'jeremiah-25' },
      { ...passage('foretells', 'prophecy', [ [ 24025011, 24025012 ] ]), prophecy: 'seventy-years', fulfilment: 'seventy-years-desolation' },
   ],
   'fall-of-babylon': [ babylon ],
   'babylonian-empire': [ passage('narrates', 'refs', [ [ 27002037, 27002038 ] ]), babylon ],
} };
