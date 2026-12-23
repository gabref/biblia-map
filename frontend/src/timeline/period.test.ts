import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { navigate } from '../routing/routes';
import { readyStore } from './__fixtures__/testing';
import { showsPeriodOf } from './period';
import { shownWindow } from './scale/windows';

beforeAll(async () => showsPeriodOf(await readyStore('all', [ 'core.json', 'chapters.json', 'events.json', 'people.json',
   'prophecies.json', 'territories.json', 'journeys.json' ])));
/** The page the reader is on, and no period remembered from the test before. */
function at(url: string) {
   window.history.replaceState(null, '', '/timeline');
   navigate('/');
   window.history.replaceState(null, '', url);
}
function follow(href: string, options?: { replace?: boolean }) {
   navigate(href, options);
   return window.location.pathname + decodeURIComponent(window.location.search);
}
beforeEach(() => at('/'));

describe('the period on screen follows the reader to another timeline view', () => {
   it.each([
      [ '/timeline?win=-700..-500', '/timeline/regions' ],
      [ '/timeline/regions?win=-700..-500&sel=david', '/timeline/map' ],
      [ '/timeline/prophecies?sel=statue-dream&win=-700..-500', '/timeline/spiral' ],
      [ '/timeline/genealogy?win=-700..-500', '/timeline' ],
   ])('from %s to %s', (from, to) => {
      at(from);
      expect(follow(to + '?set=checked')).toBe(to + '?set=checked&win=-700..-500');
   });
   it('with the year inside it, and without one it left behind', () => {
      at('/timeline/regions?win=-700..-500&year=-640');
      expect(follow('/timeline/map')).toBe('/timeline/map?win=-700..-500&year=-640');
      at('/timeline?win=-700..-500&year=-900');
      expect(follow('/timeline/map')).toBe('/timeline/map?win=-700..-500');
   });
   it('leaves the whole view whole', () => {
      at('/timeline');
      expect(follow('/timeline/regions')).toBe('/timeline/regions');
   });
   it('never touches a change made inside a view', () => {
      at('/timeline?win=-700..-500');
      expect(follow('/timeline', { replace: true })).toBe('/timeline');
   });
   it('remembers it while the reader is on another page, for the links to a view as such', () => {
      at('/timeline/regions?win=-700..-500');
      expect(follow('/read/john/3')).toBe('/read/john/3');
      expect(follow('/timeline/regions?sel=david')).toBe('/timeline/regions?sel=david');
      at('/timeline/regions?win=-700..-500');
      follow('/read/john/3');
      expect(follow('/timeline')).toBe('/timeline?win=-700..-500');
   });
});

describe('a view with a year of its own', () => {
   it('gives the years around it', () => {
      at('/timeline/map?year=-1000');
      expect(follow('/timeline/regions')).toBe('/timeline/regions?win=-1100..-900&year=-1000');
      at('/timeline/prophecies?mode=conv&year=1914');
      expect(follow('/timeline/regions')).toBe('/timeline/regions?win=1814..2014&year=1914');
      at('/timeline/map?year=-4025');
      expect(follow('/timeline')).toBe('/timeline?win=-4025..-3825&year=-4025');
   });
   it('keeps the width of the period when its year has left it', () => {
      at('/timeline/map?win=-700..-500&year=-520');
      expect(follow('/timeline')).toBe('/timeline?win=-700..-500&year=-520');
      at('/timeline/map?win=-700..-500&year=-300');
      expect(follow('/timeline')).toBe('/timeline?win=-400..-200&year=-300');
   });
   it('gives no period for a year the reader did not touch', () => {
      at('/timeline/regions?year=-731');
      expect(follow('/timeline/map')).toBe('/timeline/map?year=-731');
      expect(follow('/timeline/regions')).toBe('/timeline/regions?year=-731');
      follow('/timeline/map');
      follow('/timeline/map?year=-600', { replace: true });
      expect(follow('/timeline/regions')).toBe('/timeline/regions?win=-700..-500&year=-600');
   });
   it('counts the start of a journey opened on the map', () => {
      at('/timeline/map?journey=paul-to-ephesus');
      expect(follow('/timeline/regions')).toBe('/timeline/regions?win=-48..152&year=52');
   });
   it('gives the years of the era picked on the spiral', () => {
      at('/timeline/spiral?win=-1100..-900&era=era-exile');
      expect(follow('/timeline')).toBe('/timeline?win=-606..-536');
   });
});

describe('a link that says more than the view', () => {
   it('leaves the year of the same view alone, as when the reader changes the set', () => {
      at('/timeline/map?year=-1000&sel=david');
      expect(follow('/timeline/map?year=-1000&sel=david&set=checked')).toBe('/timeline/map?year=-1000&sel=david&set=checked');
   });
   it('keeps the period or the year it names', () => {
      at('/timeline/spiral?win=-1100..-900');
      expect(follow('/timeline/regions?win=-606..-536')).toBe('/timeline/regions?win=-606..-536');
      at('/timeline/prophecies?win=-700..-500');
      expect(follow('/timeline/map?year=-606')).toBe('/timeline/map?year=-606&win=-700..-500');
      at('/timeline/prophecies?win=-700..-500');
      expect(follow('/timeline/map?year=33')).toBe('/timeline/map?year=33');
   });
   it('keeps the period that holds the entry it opens', () => {
      at('/timeline/regions?win=-700..-500&year=-640');
      expect(follow('/timeline?sel=fall-of-jerusalem')).toBe('/timeline?sel=fall-of-jerusalem&win=-700..-500&year=-606');
      // One date of a prophecy is enough: it was given in 604 B.C.E.
      at('/timeline?win=-700..-590');
      expect(follow('/timeline/prophecies?sel=statue-dream')).toBe('/timeline/prophecies?sel=statue-dream&win=-700..-590');
   });
   it('moves the period to the entry, as wide as it was', () => {
      at('/timeline/regions?win=-700..-500&year=-640');
      expect(follow('/timeline/map?journey=paul-to-ephesus')).toBe('/timeline/map?journey=paul-to-ephesus&win=-46..154&year=52');
      at('/timeline/genealogy?win=-700..-500');
      expect(follow('/timeline/regions?sel=abraham')).toBe('/timeline/regions?sel=abraham&win=-2029..-1829');
   });
   it('keeps the period for an entry with no date, and drops it for one that is not here', () => {
      at('/timeline/regions?win=-700..-500');
      expect(follow('/timeline/map?pick=region:judah')).toBe('/timeline/map?pick=region:judah&win=-700..-500');
      at('/timeline/regions?win=-700..-500');
      expect(follow('/timeline?sel=nobody')).toBe('/timeline?sel=nobody');
   });
});

it('shows the part of a period inside a view, or all of the view when most of the period lies outside', () => {
   expect(shownWindow(null)).toBeNull();
   expect(shownWindow([ -700, -500 ])).toEqual([ -700, -500 ]);
   expect(shownWindow([ 0, 200 ])).toEqual([ 0, 104 ]);
   expect(shownWindow([ 1000, 1200 ])).toBeNull();
   expect(shownWindow([ 80, 2050 ])).toBeNull();
   expect(shownWindow([ -4025, 2050 ])).toEqual([ -4025, 104 ]);
});
