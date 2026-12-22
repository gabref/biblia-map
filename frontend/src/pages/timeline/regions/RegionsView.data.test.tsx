import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import type { Person } from '../../../timeline/contract';
import { clearTimelineCache } from '../../../timeline/data/loader';
import { textWidth } from '../../../timeline/scale/packing';
import { controlTimelineIdle, mockTimelineFetch } from '../../../timeline/__fixtures__/testing';
import { setViewParams } from '../../../timeline/urlState';
import { RegionsView } from './RegionsView';
import { periodBounds } from './regionsLayout';

// The compiled data the app ships: how much a selection could move depends on how crowded the lanes really are.
const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');
const files = Object.fromEntries([ 'manifest', ...[ 'core', 'people', 'people-minor', 'events', 'events-minor', 'chapters' ].map(name => 'all/' + name) ]
   .map(name => [ name + '.json', JSON.parse(readFileSync(`public/generated/timeline/${name}.json`, 'utf8')) as unknown ]));
const people = [ 'people', 'people-minor' ].flatMap(name => (files[`all/${name}.json`] as { people: Person[] }).people);

beforeEach(() => {
   clearTimelineCache();
   controlTimelineIdle();
});
afterEach(() => {
   cleanup();
   vi.restoreAllMocks();
   vi.unstubAllGlobals();
});

const number = (el: Element, name: string) => Number(el.getAttribute(name));
/** A mark's place in its drawing. A bar may get thicker and a name bolder; its start and its middle line stay. */
function place(el: Element): string {
   const n = (name: string) => number(el, name);
   const at = el.tagName === 'rect' ? [ n('x'), n('y') + n('height') / 2 ] : el.tagName === 'line' ? [ n('x1'), n('x2'), (n('y1') + n('y2')) / 2 ]
      : el.tagName === 'circle' ? [ n('cx'), n('cy') ] : el.tagName === 'path' ? [ el.getAttribute('d') ] : [ n('x'), n('y'), el.textContent ];
   return at.map(v => typeof v === 'number' ? v.toFixed(2) : v).join(' ');
}
/** Every mark of the year axis and of the lanes (not the unseen hit box around a bar and its name), and the size of each drawing. */
function chart() {
   const drawings = [ ...document.querySelectorAll('.regions-axis svg, .regions-chart svg.regions-drawing') ];
   return {
      marks: new Map(drawings.flatMap(svg => [ ...svg.querySelectorAll('text, rect:not(.regions-row-hit), line, circle, path') ].map(el => [ el, { at: place(el), svg, parent: el.parentElement } ]))),
      sizes: [ document.querySelector<HTMLElement>('.regions-axis')!.style.marginBottom, ...drawings.map(svg => svg.getAttribute('viewBox')) ],
   };
}
/** The room of a name (bold) or of a bar with its fades. */
function room(el: Element): [ number, number, number, number ] {
   const x = number(el, 'x'), y = number(el, 'y');
   if (el.tagName === 'rect') return [ x - 20, x + number(el, 'width') + 20, y, y + number(el, 'height') ];
   const width = textWidth(el.textContent!, 11, 700), anchor = el.getAttribute('text-anchor');
   const left = x - (anchor === 'middle' ? width / 2 : anchor === 'end' ? width : 0);
   return [ left, left + width, y - 9, y + 2 ];
}
function touch(a: Element, b: Element): boolean {
   const [ left, right, top, bottom ] = room(a), other = room(b);
   return left < other[1] + 8 && other[0] < right + 8 && top < other[3] && other[2] < bottom;
}

const NARROW = '(width < 900px)', TOUCH = '(max-width: 760px), (pointer: coarse)', COARSE = '(pointer: coarse)';
it.each([
   [ 'desktop, full view', '', [] ], [ 'desktop, 1101 to 901 B.C.E.', '?win=-1100..-900', [] ], [ 'desktop, 701 to 501 B.C.E.', '?win=-700..-500', [] ],
   [ 'phone, full view', '', [ NARROW, TOUCH, COARSE ] ], [ 'phone, 701 to 501 B.C.E.', '?win=-700..-500', [ NARROW, TOUCH, COARSE ] ],
])('a selection moves nothing on the real data (%s)', async (_name, query, media) => {
   vi.stubGlobal('matchMedia', (q: string) => ({ matches: (media as string[]).includes(q), media: q, addEventListener: () => undefined, removeEventListener: () => undefined }));
   mockTimelineFetch({ override: files });
   window.history.replaceState(null, '', '/timeline/regions' + query);
   render(<RegionsView datasetId="nwt" params={{}} />);
   await screen.findByRole('img', { name: /^Egypt ·/ });
   // A window of 300 years or less loads the minor people before its lanes are at rest.
   await act(async () => { await new Promise(resolve => setTimeout(resolve, 50)); });
   const [ lo, hi ] = query ? query.slice(5).split('..').map(Number) : [ -4025, 100 ];
   const inWindow = (p: Person) => p.periods.some((_, i) => { const b = periodBounds(p, i); return b && b.lo <= hi && b.hi >= lo; });
   const here = people.filter(inWindow), some = here.filter((_, i) => i % Math.ceil(here.length / 5) === 0).map(p => p.id);
   const rest = chart();
   expect(rest.marks.size).toBeGreaterThan(200);
   let plates = 0;
   for (const id of [ 'david', 'jehoram-king-of-judah', 'jeremiah', 'johanan-son-of-kareah', 'paul', ...some ]) {
      await act(async () => { setViewParams({ sel: id }); });
      const now = chart();
      expect(now.sizes, id).toEqual(rest.sizes);
      const added = [ ...now.marks ].filter(([ el ]) => !rest.marks.has(el));
      // A name, or a year on the axis, may give way only to one the selection adds in its place.
      const hidden = [ ...rest.marks ].filter(([ el, { svg } ]) => !el.isConnected && el.tagName === 'text'
         && added.some(([ next, mark ]) => mark.svg === svg && (next.tagName === 'text' || next.closest('.regions-bar')) && touch(el, next)));
      const moved: string[] = [], gone: string[] = [];
      for (const [ el, { at, svg, parent } ] of rest.marks) {
         if (el.isConnected) { if (place(el) !== at) moved.push(`${at} → ${place(el)}`); continue; }
         // The next selection brings back what the last one hid, in a new element.
         const back = added.some(([ next, mark ]) => next.tagName === el.tagName && mark.svg === svg && mark.at === at);
         // A king's name goes with its leader.
         if (!back && !hidden.some(([ text, mark ]) => text === el || el.tagName === 'line' && mark.parent === parent)) gone.push(`${el.tagName} ${at}`);
      }
      expect({ id, moved, gone }).toEqual({ id, moved: [], gone: [] });
      // A name the selection adds lies on a plate, and the click box covers the bar alone: other names stand between them.
      for (const mark of document.querySelectorAll('.regions-period[data-selected]')) {
         const name = mark.querySelector('text');
         if (!name || rest.marks.has(name)) continue;
         const parts = [ ...mark.querySelectorAll('.regions-bar *') ].filter(el => el.hasAttribute('width')).map(room);
         const box = mark.querySelector('.regions-row-hit')!, bar = Math.max(...parts.map(p => p[1])) - Math.min(...parts.map(p => p[0]));
         expect({ id, plate: !!mark.querySelector('.regions-plate'), wide: number(box, 'width') > bar }).toEqual({ id, plate: true, wide: false });
         plates++;
      }
      // The selected person is there: with a name, or underlined on a collapsed lane.
      if (inWindow(people.find(p => p.id === id)!)) expect(document.querySelector('g[data-selected] > text, [data-strip] > rect[fill="var(--select)"]'), id).toBeTruthy();
   }
   expect(plates).toBeGreaterThan(0);
   await act(async () => { setViewParams({ sel: null }); });
   expect([ ...chart().marks.values() ].map(mark => mark.at)).toEqual([ ...rest.marks.values() ].map(mark => mark.at));
}, 60_000);
