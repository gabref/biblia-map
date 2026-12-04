import type { Passage, TimelinePassagesFile, VerseRange } from '../../contract';

function passage(mode: Passage['mode'], from: Passage['from'], refs: VerseRange[]): Passage {
   return { mode, from, refs, chapter: null, prophecy: null, fulfilment: null, label: null, confidence: 'high', sources: [] };
}

export const passages: TimelinePassagesFile = { byEntry: {
   jeremiah: [
      passage('speaks', 'passage', [ [ 24025001, 24025014 ] ]),
      passage('wrote', 'writer', [ [ 24025000, 24025000 ], [ 24052000, 24052000 ] ]),
   ],
   'fall-of-jerusalem': [
      { ...passage('narrates', 'refersTo', [ [ 24052000, 24052000 ] ]), chapter: 'jeremiah-52' },
      { ...passage('foretells', 'prophecy', [ [ 24025011, 24025012 ] ]), prophecy: 'seventy-years', fulfilment: 'seventy-years-desolation' },
   ],
   'babylonian-empire': [ passage('narrates', 'refs', [ [ 27002037, 27002038 ] ]) ],
} };
