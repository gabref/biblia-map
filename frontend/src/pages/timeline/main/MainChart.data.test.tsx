import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { TimelineStore } from '../../../timeline/data/store';
import { clearTimelineCache, loadTimelineManifest } from '../../../timeline/data/loader';
import { getTimelineStore } from '../../../timeline/data/store';
import { textWidth } from '../../../timeline/scale/packing';
import { FIRST_FILES } from '../../../timeline/views';
import { MainChart, type MainChartProps } from './MainChart';
import { defaultWidths, mainLanes } from './mainLayout';

// Owner rule 2026-12-22: selecting, hovering and pinning change how marks look, never where they are. Checked on the
// compiled data the app ships, whose lanes are far fuller than a fixture's.
const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');
let store: TimelineStore;
beforeAll(async () => {
   clearTimelineCache();
   vi.spyOn(globalThis, 'fetch').mockImplementation(async input => new Response(readFileSync('public' + String(input).split('?')[0], 'utf8')));
   store = getTimelineStore('all', await loadTimelineManifest());
   await store.load(FIRST_FILES.main);
   await Promise.all([ store.ensureMinor('people'), store.ensureMinor('events') ]);
});
afterEach(cleanup);

interface Place { at: string; box: [ left: number, top: number, right: number, bottom: number ] }
const n = (el: Element, name: string) => Math.round(Number(el.getAttribute(name)) * 10) / 10;
function textBox(el: Element): Place['box'] {
   const x = n(el, 'x'), y = n(el, 'y'), width = textWidth(el.textContent, 11, 700), anchor = el.getAttribute('text-anchor');
   const left = anchor === 'middle' ? x - width / 2 : anchor === 'end' ? x - width : x;
   return [ left, y - 9, left + width, y + 3 ];
}
const rectBox = (el: Element): Place['box'] => [ n(el, 'x'), n(el, 'y'), n(el, 'x') + n(el, 'width'), n(el, 'y') + n(el, 'height') ];
/** Where every mark, name, year and lane is. The highlights (plates, rings, lit curves with their names) are not in it. */
function places(svg: Element): Map<string, Place> {
   const found = new Map<string, Place>([ [ 'chart', { at: svg.getAttribute('viewBox')!, box: [ 0, 0, 0, 0 ] } ] ]);
   const text = (key: string, el: Element) => found.set(key, { at: `${n(el, 'x')} ${n(el, 'y')} ${el.getAttribute('text-anchor')}`, box: textBox(el) });
   for (const el of svg.querySelectorAll('[data-main-pinch-marks] > [data-chapter]')) {
      const cell = el.querySelector('rect')!;
      found.set('chapter ' + el.getAttribute('data-chapter'), { at: `${n(cell, 'x')} ${n(cell, 'y')} ${n(cell, 'width')}`, box: rectBox(cell) });
   }
   for (const el of svg.querySelectorAll('[data-event]')) {
      const id = el.getAttribute('data-event')!, row = el.querySelector('rect')!, name = el.querySelector('text');
      found.set('event ' + id, { at: `row ${n(row, 'y')}`, box: rectBox(row) });
      if (name) text('event name ' + id, name);
   }
   for (const el of svg.querySelectorAll('.main-hit > text:not([data-group-band])')) {
      if (el.closest('[data-event], [data-chapter]')) continue;
      const key = `person ${el.textContent} ${n(el, 'x')}`;
      text(key, el);
      // A life takes its bar's room too, not only its name's.
      const boxes = [ textBox(el), ...[ ...el.parentElement!.querySelectorAll('rect') ].map(rectBox) ];
      found.get(key)!.box = [ Math.min(...boxes.map(b => b[0])), Math.min(...boxes.map(b => b[1])), Math.max(...boxes.map(b => b[2])), Math.max(...boxes.map(b => b[3])) ];
   }
   for (const el of svg.querySelectorAll('[data-group-band]')) text('power ' + el.getAttribute('data-group-band'), el);
   for (const el of svg.querySelectorAll('.main-pill')) text('lane ' + el.textContent, el);
   for (const el of svg.querySelectorAll('.main-book-label')) text(`book ${el.textContent} ${n(el, 'x')}`, el);
   for (const el of svg.querySelectorAll('.main-tick')) text(`year ${el.textContent.match(/\d+/)?.[0]} ${n(el, 'y')}`, el);
   return found;
}

/** Where the lit chapters' own labels are: their years on plates, their names beside the marks, the names under their landings (two chapters may print the same). */
function highlights(svg: Element): Map<string, string[]> {
   const found = new Map<string, string[]>();
   const add = (key: string, el: Element) => found.set(key, [ ...found.get(key) ?? [], `${n(el, 'x')} ${n(el, 'y')}` ]);
   for (const el of svg.querySelectorAll('.main-axis-plate > text')) add(`year ${el.textContent} ${n(el, 'x')} axis ${el.parentElement!.dataset.axis}`, el);
   for (const el of svg.querySelectorAll('.main-chapter-label')) add('name ' + el.textContent, el);
   for (const el of svg.querySelectorAll('g[pointer-events=none] > path + text:not([text-anchor])')) add(`landing ${el.textContent} ${n(el, 'x')}`, el);
   return found;
}

const views: Array<[ string, MainChartProps['window'] ]> = [ [ 'full view', null ], [ '200 years', [ -700, -500 ] ], [ 'first century', [ 1, 100 ] ] ];
/** Chapters of every part of the Bible, and the ones that need the most from the lanes and the axes. */
const hovered = () => [ ...store.chapters().filter((_, i) => i % 200 === 7).map(c => c.id),
   '2-kings-25', 'hosea-14', 'psalms-72', 'luke-2', 'matthew-24', 'revelation-6' ];

describe.each(views)('selecting moves nothing on the real data: %s', (_, window) => {
   const lanes = new Set(mainLanes);
   function draw(props: Partial<MainChartProps>) {
      const all: MainChartProps = { store, lanes, window, widths: defaultWidths, pins: [], focus: 'none', resting: 'jeremiah-25', target: null,
         options: { allCurves: false, hideLow: false, arrowLabels: true, yearLine: false },
         onHover() {}, onPin() {}, onTarget() {}, onWindow() {}, onZone() {}, onCloseYears() {}, ...props };
      return <MainChart {...all} />;
   }
   it('keeps every mark, name, year and lane in its place, or under a highlight', { timeout: 120_000 }, async () => {
      // Nothing is lit: no chapter has this id. This is the layout the data, the period and the size give.
      const { container, rerender } = await act(async () => render(draw({})));
      const svg = () => container.querySelector('.main-drawing > svg')!;
      const rest = places(svg());
      expect(rest.size).toBeGreaterThan(100);
      const events = store.events().filter(e => e.kind === 'event'), people = store.people();
      const pick = <T,>(list: readonly T[], share: number) => list[Math.floor(list.length * share)];
      const pins = [ 'daniel-2', 'genesis-12', 'isaiah-53', 'jeremiah-29' ];
      const states: Array<Partial<MainChartProps>> = [
         ...hovered().map(focus => ({ focus })),
         { focus: 'jeremiah-52', pins },
         // The oldest pin goes, then a pick from the list: Jeremiah and Nebuchadnezzar want the same line.
         { focus: 'jeremiah-29', pins: pins.slice(1) },
         { focus: 'jeremiah-29', target: { kind: 'person', id: 'nebuchadnezzar' } },
         ...[ 0.1, 0.6 ].flatMap(share => [
            { focus: 'jeremiah-25', target: { kind: 'event' as const, id: pick(events, share).id } },
            { focus: 'jeremiah-25', target: { kind: 'person' as const, id: pick(people, share).id } } ]),
         { focus: 'jeremiah-25', target: { kind: 'group', id: 'babylonian-empire' } },
         { focus: 'jeremiah-25', target: { kind: 'years', lo: -606, hi: -606 } },
      ];
      const moved: string[] = [], lost: string[] = [], added: string[] = [];
      let last = new Map<string, string>();
      for (const state of states) {
         rerender(draw(state));
         const now = places(svg()), name = [ state.focus, ...state.pins ?? [], state.target && 'id' in state.target ? state.target.id : '' ].join(' ');
         // What a highlight may cover others with: a year on a plate, a lit chapter's name, a lit entry that has no place or no name at rest.
         const fresh = [ ...now ].filter(([ key ]) => !rest.has(key));
         const over = [ ...[ ...svg().querySelectorAll('.main-axis-plate > rect, rect:has(+ .main-chapter-label)') ].map(rectBox), ...fresh.map(([ , place ]) => place.box) ];
         added.push(...fresh.filter(([ key ]) => !/^(event|person) /.test(key)).map(([ key ]) => `${name}: ${key}`));
         // A highlight that stays lit from one state to the next stays where it is as well.
         const lit = new Map(fresh.map(([ key, { at } ]) => [ key.replace(/ [\d.]+$/, ''), at ]));
         for (const [ key, at ] of lit) if (last.has(key) && last.get(key) !== at) moved.push(`${name}: added ${key} ${last.get(key)} -> ${at}`);
         last = lit;
         for (const [ key, { at, box } ] of rest) {
            const place = now.get(key);
            if (place && place.at !== at) moved.push(`${name}: ${key} ${at} -> ${place.at}`);
            if (!place && !over.some(a => a[0] < box[2] + 9 && a[2] > box[0] - 9 && a[1] < box[3] + 9 && a[3] > box[1] - 9)) lost.push(`${name}: ${key} at ${at}`);
         }
      }
      expect(moved).toEqual([]);
      expect(lost).toEqual([]);
      // Only people and events come in: no year, book name or lane does.
      expect(added).toEqual([]);
   });
   // The full view is the one whose lane is full.
   if (!window) it('puts a selected person without a place on the line of the lane’s name, so a full lane hides nobody', { timeout: 120_000 }, async () => {
      const { container, rerender } = await act(async () => render(draw({})));
      const people = () => [ ...places(container.querySelector('.main-drawing > svg')!).keys() ].filter(key => key.startsWith('person ')).map(key => key.slice(7).replace(/ [\d.]+$/, ''));
      const rest = people();
      expect(rest.length).toBeGreaterThan(20);
      for (const [ id, name ] of [ [ 'eliezer-of-damascus', 'Eliezer' ], [ 'nebuchadnezzar', 'Nebuchadnezzar' ], [ 'ruth', 'Ruth' ] ]) {
         rerender(draw({ target: { kind: 'person', id } }));
         expect(people().sort(), id).toEqual([ ...rest, name ].sort());
      }
   });
   it('keeps the years and names of a pinned chapter where they are when another is hovered or the oldest pin goes', { timeout: 120_000 }, async () => {
      const { container, rerender } = await act(async () => render(draw({})));
      const moved: string[] = [], twice: string[] = [], seen = new Set<string>();
      for (const [ pins, other = 'matthew-24' ] of [ [ [ 'psalms-50', 'judges-5', '1-samuel-26' ] ], [ [ 'john-18', 'luke-20', 'john-10' ] ], [ [ 'jeremiah-22', 'ezekiel-3', 'jeremiah-14' ] ],
         [ [ '1-kings-19', '1-kings-6' ] ], [ [ 'romans-6', 'hebrews-6', 'acts-22' ] ], [ [ 'mark-15', 'revelation-12', 'luke-18' ] ],
         // The first pin was written outside the period (no mark, only its curve): in 700–500 B.C.E., then in the first century.
         [ [ 'psalms-72', 'daniel-2' ], '1-kings-1' ], [ [ 'psalms-137', 'romans-6' ], 'acts-3' ],
         // Two pins with one landing.
         [ [ '1-chronicles-27', '1-chronicles-18', 'john-7' ], '2-samuel-13' ] ] as Array<[ pins: string[], other?: string ]>) {
         const focus = pins.at(-1)!;
         let last = new Map<string, string[]>();
         const steps: Array<[ string, Partial<MainChartProps> ]> = [ [ 'nothing lit', {} ], [ 'pinned', { pins, focus } ], [ 'another hovered', { pins, focus: other } ], [ 'back', { pins, focus } ],
            [ 'the oldest hovered', { pins, focus: pins[0] } ], [ 'back', { pins, focus } ], [ 'the oldest off', { pins: pins.slice(1), focus } ], [ 'a data file arrives', { pins: pins.slice(1), focus } ] ];
         for (const [ step, state ] of steps) {
            // The files load in place, and years and names do not depend on them.
            if (step === 'a data file arrives') (store as unknown as { revision: number }).revision++;
            rerender(draw(state));
            const now = highlights(container);
            for (const [ key, places ] of now) {
               const [ few, many ] = [ last.get(key) ?? [], places ].sort((a, b) => a.length - b.length);
               if (!few.every(at => many.includes(at))) moved.push(`${pins}, ${step}: ${key}: ${last.get(key)} -> ${places}`);
               if (places.length > 1 && key.startsWith('landing')) twice.push(`${pins}, ${step}: ${key}: ${places}`);
               seen.add(key.split(' ')[0]);
            }
            last = now;
         }
      }
      expect(moved).toEqual([]);
      expect(twice).toEqual([]);
      expect([ ...seen ].sort()).toEqual([ 'landing', 'name', 'year' ]);
   });
});
