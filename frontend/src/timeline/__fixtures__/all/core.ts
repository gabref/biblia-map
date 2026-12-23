import type { Book, EntryMeta, Group, Instant, LangText, Place, Region, Span, TimelineCore } from '../../contract';

export const pending: EntryMeta = { confidence: 'high', review: 'pending', sources: [], unverifiedLinks: 0 };
export const verified: EntryMeta = { ...pending, review: 'checked', reviewedBy: 'owner' };

export function name(en: string, it: string): LangText {
   return { en, it };
}

export function year(value: number): Instant {
   return { lo: value, hi: value, q: 'exact', p: 'year' };
}

export function span(from: number, to: number): Span {
   return { from: year(from), to: year(to) };
}

function region(id: string, label: LangText, color: Region['color'], lat: number, lon: number, parent: string | null = null): Region {
   return { ...pending, id, name: label, short: null, color, aliases: [], lat, lon, parent, top: parent ?? id };
}

function group(id: string, label: LangText, kind: Group['kind'], region: string, color: Group['color'], territory: string): Group {
   return { ...pending, id, name: label, short: null, kind, color, aliases: [], scope: 'bible', importance: 'major', parent: null,
      when: null, regions: [ region ], places: [], territories: [ territory ], refs: [], tags: [] };
}

function city(id: string, label: LangText, region: string, lon: number, lat: number): Place {
   return { ...pending, id, name: label, region, lon, lat, kind: 'city', aliases: [], when: null,
      importance: 'normal', known: null, ended: null, today: null, refs: [] };
}

function book(book: number, slug: string, label: LangText, chapters: number, written: number): Book {
   return { ...pending, book, slug, name: label, chapters, written: year(written), composed: null, writers: [],
      writersLabel: null, regions: [], places: [], placeName: null, refersTo: null };
}

export const core: TimelineCore = {
   axis: {
      start: -4025, end: 100,
      zones: [
         { id: 'main', from: -4025, to: 100, scale: 'linear' },
         { id: 'gap', from: 100, to: 1870, scale: 'break' },
         { id: 'modern', from: 1870, to: 2050, scale: 'linear' },
         { id: 'future', from: null, to: null, scale: 'ordinal' },
      ],
   },
   redirects: { jeremias: 'jeremiah' },
   minor: { people: [ 'boaz', 'mahlon', 'obed', 'terah' ], events: [ 'jehoiachin-released' ] },
   regions: [
      { ...region('judah', name('Judah', 'Giuda'), 'c1', 31.7, 35.2), ...verified },
      region('benjamin', name('Benjamin', 'Beniamino'), 'c1', 31.8, 35.2, 'judah'),
      region('babylonia', name('Babylonia', 'Babilonia'), 'c3', 32.5, 44.4),
      region('asia-minor', name('Asia Minor', 'Asia Minore'), 'c5', 37.9, 27.3),
   ],
   groups: [
      { ...group('kingdom-of-judah', name('Kingdom of Judah', 'Regno di Giuda'), 'kingdom', 'judah', 'c1', 'judah-territory'),
         when: span(-996, -606), places: [ 'jerusalem' ] },
      { ...group('babylonian-empire', name('Babylonian Empire', 'Impero babilonese'), 'empire', 'babylonia', 'c3', 'babylon-605'),
         short: name('Babylon', 'Babilonia'), scope: 'world', when: span(-644, -538), places: [ 'babylon' ],
         refs: [ [ 27002037, 27002038 ] ] },
      group('tribe-of-benjamin', name('Tribe of Benjamin', 'Tribù di Beniamino'), 'tribe', 'benjamin', 'c2', 'benjamin-territory'),
   ],
   places: [
      { ...city('jerusalem', name('Jerusalem', 'Gerusalemme'), 'judah', 35.22, 31.78), ...verified,
         importance: 'major', today: { name: name('Jerusalem', 'Gerusalemme'), state: 'inhabited' } },
      { ...city('babylon', name('Babylon', 'Babilonia'), 'babylonia', 44.42, 32.54), importance: 'major',
         ended: { text: name('Abandoned', 'Abbandonata') }, today: { name: null, state: 'ruins' } },
      { ...city('ur', name('Ur', 'Ur'), 'babylonia', 46.1, 30.96),
         when: { from: null, to: year(-300) }, today: { name: null, state: 'ruins' } },
      city('caesarea', name('Caesarea', 'Cesarea'), 'judah', 34.89, 32.5),
      city('ephesus', name('Ephesus', 'Efeso'), 'asia-minor', 27.34, 37.94),
   ],
   books: [
      book(1, 'genesis', name('Genesis', 'Genesi'), 50, -1512),
      { ...book(19, 'psalms', name('Psalms', 'Salmi'), 150, -459), composed: span(-1512, -459) },
      { ...book(24, 'jeremiah', name('Jeremiah', 'Geremia'), 52, -579), writers: [ 'jeremiah' ], regions: [ 'judah' ] },
      { ...book(27, 'daniel', name('Daniel', 'Daniele'), 12, -535), writers: [ 'daniel' ], regions: [ 'babylonia' ] },
      book(40, 'matthew', name('Matthew', 'Matteo'), 28, 41),
      book(66, 'revelation', name('Revelation', 'Rivelazione'), 22, 96),
   ],
   lineages: [ { ...pending, id: 'abraham-to-paul', title: name('Abraham to Paul', 'Da Abraamo a Paolo'),
      from: 'abraham', to: 'paul', through: [], path: [ 'abraham', 'paul' ], refs: [ [ 45011001, 45011001 ] ] } ],
};
