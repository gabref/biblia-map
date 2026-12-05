import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { readyStore } from '../../../timeline/__fixtures__/testing';
import { clearTimelineCache } from '../../../timeline/data/loader';
import { FIRST_FILES } from '../../../timeline/views';
import { chapterCell, chapterCurves, laneOffsets, mainScale, packPeople } from './mainLayout';
import { formatTarget, parseTarget, whoSpeaks } from './whoSpeaks';

beforeEach(clearTimelineCache);
afterEach(() => vi.restoreAllMocks());
const widths = { gap: 52, modern: 160, future: 140 };
it('stacks only enabled lanes at the prototype offsets', () => {
   expect(laneOffsets(new Set([ 'writing', 'events', 'people', 'world', 'prophecies' ]), 2)).toEqual({
      writingAxis: 236, referredAxis: 430, names: 447, events: 484, people: 596, world: 762, fulfilments: 834, height: 902 });
   expect(laneOffsets(new Set([ 'people' ]), 0)).toMatchObject({ writingAxis: 30, referredAxis: 64, events: null, people: 118 });
});
it('numbers chapter squares only when there is room', () => {
   expect(chapterCell([100, 300, 500], false, 24).cell).toBe(5);
   expect(chapterCell([100, 300, 500], true, 24)).toMatchObject({ cell: 24, numbered: true });
   expect(chapterCell(Array(200).fill(400), true, 24).cell).toBeLessThan(13);
});
it('keeps visible landings of offscreen chapters and respects prophecy and confidence filters', async () => {
   const store = await readyStore('all', FIRST_FILES.main);
   const chapter = store.chapters().find(ch => ch.id === 'jeremiah-25')!;
   const options = { prophecyLane: false, hideLow: false, edgeX: 1111 };
   const scale = mainScale(store, [-612, -590], widths);
   expect(chapterCurves(chapter, scale, options)[0]).toMatchObject({ width: 1.2, dash: '5 3' });
   expect(chapterCurves(chapter, scale, { ...options, prophecyLane: true })).toEqual([]);
   expect(chapterCurves({ ...chapter, refersTo: [{ ...chapter.refersTo![0], confidence: 'low' }] }, scale,
      { ...options, hideLow: true })).toEqual([]);
   expect(chapterCurves(chapter, mainScale(store, [0, 30], widths), options)).toEqual([]);
});
it('orders a family top to bottom and leaves unknown edges open', async () => {
   const store = await readyStore('all', FIRST_FILES.main);
   const rows = packPeople(store.people(), mainScale(store, null, widths), { hot: new Set(), maxRows: 6 });
   expect(rows.find(r => r.person.id === 'abraham')!.row).toBeLessThan(rows.find(r => r.person.id === 'isaac')!.row);
   expect(rows.find(r => r.person.id === 'jeremiah')).toMatchObject({ bornKnown: false, diedKnown: true });
});
it('matches only explicit targets, dates and future fulfilments', async () => {
   const store = await readyStore('all', FIRST_FILES.main);
   expect(whoSpeaks(store, { kind: 'event', id: 'fall-of-jerusalem' })).toEqual({
      chapters: ['jeremiah-25', 'jeremiah-52'], prophecies: ['seventy-years'] });
   expect(whoSpeaks(store, { kind: 'years', lo: 1914, hi: 1914 }).prophecies).toEqual(['statue-dream']);
   expect(whoSpeaks(store, { kind: 'future' }).chapters).toEqual(['daniel-2', 'matthew-24']);
   expect(whoSpeaks(store, { kind: 'group', id: 'babylonian-empire' })).toEqual({ chapters: [], prophecies: [] });
   expect(parseTarget('year:-606..-606')).toEqual({ kind: 'years', lo: -606, hi: -606 });
   expect(formatTarget(parseTarget('year:-606..-606'))).toBe('year:-606..-606');
   expect(parseTarget('year:5..2')).toBeNull();
});
