import { expect, it } from 'vitest';
import { span, year } from './__fixtures__/all/core';
import { events } from './__fixtures__/all/events';
import type { TimelineEvent } from './contract';
import { byWeight, elsewhere, onShortAxis } from './weight';

const jerusalem = events.events.find(event => event.id === 'fall-of-jerusalem')!;
const event = (id: string, patch: Partial<TimelineEvent> = {}): TimelineEvent => ({ ...jerusalem, id, scope: 'world', refs: [], ...patch });

it('puts importance first, then what the Bible tells, then what happened elsewhere', () => {
   const told = event('told', { refs: [ [ 27005030, 27005031 ] ] });
   expect([ event('far-minor', { importance: 'minor' }), event('far'), event('far-normal', { importance: 'normal' }), told, jerusalem ]
      .sort(byWeight).map(e => e.id)).toEqual([ 'told', 'fall-of-jerusalem', 'far', 'far-normal', 'far-minor' ]);
   expect([ event('far'), told, jerusalem ].map(elsewhere)).toEqual([ true, false, false ]);
});

it('gives a text the room that what the Bible tells leaves, even one everyone knows', () => {
   const text = (id: string, patch: Partial<TimelineEvent>) => event(id, { textKind: 'manuscript', ...patch });
   const temple = event('temple', { scope: 'bible', importance: 'normal' });
   expect([ event('far-normal', { importance: 'normal' }), text('scrolls', { importance: 'major' }), text('named', { importance: 'normal', refs: [ [ 12020020, 12020020 ] ] }),
      temple, jerusalem, event('far') ].sort(byWeight).map(e => e.id)).toEqual([ 'fall-of-jerusalem', 'far', 'temple', 'scrolls', 'far-normal', 'named' ]);
   // A find is an event of its own time.
   expect([ temple, event('found', { textKind: 'find' }) ].sort(byWeight).map(e => e.id)).toEqual([ 'found', 'temple' ]);
});

it('keeps world history off the shortened years, but for what everyone knows of our time', () => {
   const shown = (when: TimelineEvent['when'], patch?: Partial<TimelineEvent>) => onShortAxis(event('e', { when, ...patch }));
   expect(shown(year(-478), { importance: 'normal' })).toBe(true);
   expect(shown(year(1492))).toBe(false);
   expect(shown(span(1914, 1918))).toBe(true);
   expect(shown(year(1945), { importance: 'normal' })).toBe(false);
   // Bible entries are never held back: a fulfilment of our time stays.
   expect(shown(year(1492), { scope: 'bible', importance: 'normal' })).toBe(true);
});
