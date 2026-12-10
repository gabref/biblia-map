import { expect, it } from 'vitest';
import { chapters } from '../__fixtures__/all/chapters';
import { span, year } from '../__fixtures__/all/core';
import { formatDated, formatYear, formatYearNumber, formatRange, formatWhen, singleYear, whenAlternatives } from './dates';
import { verseRangeLabel, verseRangeHref } from './verses';
import { chapterColor, paletteVar } from './colors';
import { CANON_SECTIONS } from '../../pages/insights/canon';
import { sectionLegend } from '../ui/DotLegend';
import { refersState, entryHref } from './entries';

const chapterStub = chapters.chapters[0];

it('formats years and ranges', () => {
   expect(formatYear(-606, 'en')).toBe('607 B.C.E.');
   expect(formatYear(0, 'en')).toBe('1 B.C.E.');
   expect(formatYear(33, 'it')).toBe('33 E.V.');
   expect(formatRange(-1512, -1472, 'en')).toBe('1513–1473 B.C.E.');
   expect(formatRange(-1, 33, 'it')).toBe('2 a.E.V.–33 E.V.');
   expect(formatRange(null, 33, 'en')).toBe('?–33 C.E.');
});
it('formats qualifiers', () => {
   expect(formatWhen({ lo: -580, hi: -580, q: 'circa', p: 'year' }, 'en')).toBe('c. 581 B.C.E.');
   expect(formatWhen({ lo: null, hi: -606, q: 'before', p: 'year' }, 'it')).toBe('prima del 607 a.E.V.');
   expect(formatWhen(null, 'en')).toBe('?');
});
it('marks a secular date in the requested language', () => {
   expect(formatDated({ ...span(12, 24), chronology: 'secular' }, 'it')).toBe('12–24 E.V. · cronologia secolare');
   expect(formatDated(year(12), 'en')).toBe('12 C.E.');
   expect(formatDated(null, 'en')).toBe('?');
});
it('collects alternatives from a span and both ends in source order', () => {
   const alt = span(11, 23), fromAlt = year(11), toAlt = year(23);
   const from = { ...year(12), alt: [ fromAlt ] };
   const to = { ...year(24), alt: [ toAlt ] };
   expect(whenAlternatives({ from, to, alt: [ alt ] })).toEqual([ alt, fromAlt, toAlt ]);
   expect(whenAlternatives(from)).toEqual([ fromAlt ]);
   expect(whenAlternatives(null)).toEqual([]);
});
it('keeps a secular endpoint labelled within a mixed-chronology life span', () => {
   const from = { ...year(12), chronology: 'secular' as const };
   expect(formatDated({ from, to: year(24) }, 'en')).toBe('12 C.E. · secular chronology–24 C.E.');
});
it('labels and links verse ranges', () => {
   expect(verseRangeLabel([ 24025011, 24025012 ], 'en')).toBe('Jeremiah 25:11-12');
   expect(verseRangeLabel([ 19090000, 19090000 ], 'en')).toBe('Psalms 90');
   expect(verseRangeLabel([ 6001000, 6024000 ], 'en')).toBe('Joshua 1–24');
   expect(verseRangeHref([ 19090000, 19090000 ], {})).toBe('/read/psalms/90');
   expect(verseRangeHref([ 24025011, 24025012 ], { set: 'checked' })).toBe('/verse/jeremiah/25/11?set=checked');
});
it('maps palette keys and chapter shades', () => {
   expect(paletteVar('c3')).toBe('var(--tl-c3)');
   expect(paletteVar('neutral')).toBe('var(--ink-2)');
   expect(chapterColor(1)).toBe('var(--canon-law)');
   expect(chapterColor(2)).toBe('color-mix(in oklab, var(--canon-law) 70%, var(--ink))');
});
it('gives each canon section its own chapter colour (Prophets is not the Gospels blue)', () => {
   const bases = CANON_SECTIONS.map(section => chapterColor(section.first));
   expect(new Set(bases).size).toBe(CANON_SECTIONS.length);
   expect(bases).toEqual(CANON_SECTIONS.map(section => section.color));
   expect(chapterColor(23)).toBe('var(--canon-prophets)');
   expect(chapterColor(40)).toBe('var(--canon-gospels)');
   // The legend swatches are the same distinct colours.
   expect(new Set(sectionLegend((key: string) => key).map(item => item.color)).size).toBe(CANON_SECTIONS.length);
});
it('describes refersTo [] with unverified links as not verified', () => {
   expect(refersState({ ...chapterStub, refersTo: [] }, 'all', 0)).toBe('selfAnchored');
   expect(refersState({ ...chapterStub, refersTo: [] }, 'checked', 1)).toBe('notVerified');
   expect(refersState({ ...chapterStub, refersTo: null }, 'checked', 0)).toBe('notResearched');
});
it('links entries to the view that shows them', () => {
   expect(entryHref('jeremiah-25', 'chapter', {})).toBe('/timeline?pin=jeremiah-25');
   expect(entryHref('jerusalem', 'place', { set: 'checked' })).toBe('/timeline/map?pick=place%3Ajerusalem&set=checked');
});
it('recognizes removed references in the compiled checked shape', () => {
   expect(refersState({ ...chapterStub, refersTo: null }, 'checked', 1)).toBe('notVerified');
   expect(chapterColor(23)).toBe('var(--canon-prophets)');
});

const jeremiah = chapters.chapters.find(ch => ch.id === 'jeremiah-25')!;
it('inherits the chapter references when a section omits refersTo', () => {
   expect(refersState(jeremiah, 'checked', 1, jeremiah.sections[0])).toBe('items');
   expect(refersState({ ...jeremiah, refersTo: [] }, 'all', 0, jeremiah.sections[0])).toBe('selfAnchored');
});
it('honours an explicit null section reference list', () => {
   expect(refersState(jeremiah, 'all', 0, { verses: [ 1, 2 ], refersTo: null })).toBe('notResearched');
});
it('honours an explicit empty section reference list', () => {
   expect(refersState(jeremiah, 'all', 0, { verses: [ 1, 2 ], refersTo: [] })).toBe('selfAnchored');
});

it('formats the bare number people read', () => {
   expect(formatYearNumber(-599)).toBe('600');
   expect(formatYearNumber(0)).toBe('1');
   expect(formatYearNumber(33)).toBe('33');
   expect(formatYearNumber(-606.4)).toBe('607');
});

it('names a single year only for an exact or circa date', () => {
   expect(singleYear(year(-606))).toBe(-606);
   expect(singleYear({ ...year(-580), q: 'circa' })).toBe(-580);
   expect(singleYear({ ...year(-623), hi: -581, q: 'between' })).toBeNull();
   expect(singleYear({ ...year(-600), q: 'before' })).toBeNull();
   expect(singleYear(span(-606, -536))).toBeNull();
   expect(singleYear(null)).toBeNull();
});
