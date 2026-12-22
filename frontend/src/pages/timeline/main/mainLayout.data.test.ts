import { describe, expect, it, vi } from 'vitest';
import { span } from '../../../timeline/__fixtures__/all/core';
import type { Axis, Chapter, Fulfilment, When } from '../../../timeline/contract';
import { whenBounds } from '../../../timeline/format/dates';
import { createTimeScale } from '../../../timeline/scale/timeScale';
import { axisFill, HOLE_PX, labelBox, notableFromCounts } from '../../../timeline/scale/ticks';
import { ERA_EVERY_PX } from '../../../timeline/scale/eraLabels';
import { AXIS_FONT, axisCounts, chapterMarks, defaultWidths, layoutAxis, markY, plateBox, restingLabels, type ChapterMark } from './mainLayout';

// The compiled data the app ships (1,189 chapters): layout rules checked on the real density, not a fixture.
const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');
const chapters = (JSON.parse(readFileSync('public/generated/timeline/all/chapters.json', 'utf8')) as { chapters: Chapter[] }).chapters;
const axis = (JSON.parse(readFileSync('public/generated/timeline/all/core.json', 'utf8')) as { axis: Axis }).axis;
const scaleFor = (window: [number, number] | null) => createTimeScale({ axis, window, widths: defaultWidths, x0: 24, width: 1092, eras: [] });
// As the app draws it: the era bands widen the scale where history is dense, and the fulfilments count as busy years.
const events = (JSON.parse(readFileSync('public/generated/timeline/all/events.json', 'utf8')) as { events: Array<{ kind: string; when: When }> }).events;
const eras = events.filter(e => e.kind === 'era').flatMap(e => {
   const { lo, hi } = whenBounds(e.when);
   return lo === null || hi === null ? [] : [ { lo, hi } ];
});
const fulfilments = (JSON.parse(readFileSync('public/generated/timeline/all/prophecies.json', 'utf8')) as { prophecies: Array<{ fulfilments: Fulfilment[] }> })
   .prophecies.flatMap(p => p.fulfilments);
const appScale = (window: [number, number] | null) => createTimeScale({ axis, window, widths: defaultWidths, x0: 24, width: 1092, eras });

function overlaps(marks: readonly ChapterMark[]): string[] {
   const boxes = marks.map(m => ({ m, x: m.x - m.cell / 2, y: markY(m, 236) - m.cell / 2, s: m.cell }));
   const found: string[] = [];
   boxes.sort((a, b) => a.x - b.x);
   for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length && boxes[j].x < boxes[i].x + boxes[i].s; j++) {
      const a = boxes[i], b = boxes[j];
      // Touching edges are fine; a square of real area over another is not.
      if (a.x + a.s - b.x > 0.01 && b.x + b.s - a.x > 0.01 && a.y + a.s - b.y > 0.01 && b.y + b.s - a.y > 0.01) {
         found.push(`${a.m.chapter.id} × ${b.m.chapter.id}`);
      }
   }
   return found;
}

describe('chapter squares on the real data', () => {
   const windows: Array<[string, [number, number] | null, boolean]> = [
      ['full view', null, false], ['full span zoomed', [-4025, 100], true], ['2,000 years', [-2000, 100], true],
      ['1,100 years', [-1500, -400], true], ['600 years', [-1100, -500], true], ['~600 years', [-900, -300], true],
      ['~100 years', [-660, -560], true], ['~30 years', [-630, -600], true], ['first century', [-40, 100], true],
   ];
   for (const [name, window, zoomed] of windows) it(`never overlap: ${name}`, () => {
      const { marks } = chapterMarks(chapters, scaleFor(window), zoomed);
      expect(marks.length).toBeGreaterThan(0);
      expect(overlaps(marks)).toEqual([]);
   });
   it('a numbered column holds one book', () => {
      for (const window of [[-660, -560], [-630, -600], [-1100, -500]] as Array<[number, number]>) {
         const { marks } = chapterMarks(chapters, scaleFor(window), true);
         const columns = new Map<number, Set<number>>();
         for (const m of marks.filter(m => m.cell >= 13)) {
            const key = Math.round(m.x * 100);
            if (!columns.has(key)) columns.set(key, new Set());
            columns.get(key)!.add(m.chapter.book);
         }
         for (const books of columns.values()) expect(books.size).toBe(1);
      }
   });
});

describe('years on the axes on the real data (owner 2026-12-10: more years)', () => {
   const words = { until: (date: string) => `until ${date}`, from: (date: string) => `from ${date}` };
   const counts = axisCounts(chapters, [], { prophecyLane: true });
   /** The labels without a selection, as the app works them out once per zoom; a selection only covers some of them. */
   const atRest = (scale: ReturnType<typeof scaleFor>, map: ReadonlyMap<number, number>, every: boolean) => {
      const ticks = scale.ticks(30, 'en', { minor: true, eraOnEvery: false, notable: notableFromCounts(map) });
      return restingLabels(ticks, 'en', { ...axisFill(ticks, { busy: notableFromCounts(map, 1), scale, locale: 'en' }), every });
   };
   function axisLabels(window: [number, number] | null, every: boolean, axisIndex: 0 | 1) {
      const scale = scaleFor(window), map = axisIndex === 0 ? counts.writing : counts.referred;
      const selected = axisIndex === 0 ? [-624] : [-606];
      const ticks = scale.ticks(30, 'en', { minor: true, eraOnEvery: false, selected, notable: notableFromCounts(map) });
      const items = [{ key: 'f', chapter: 'jeremiah-25', color: 'var(--select)', weight: 700, year: selected[0] }];
      const layout = layoutAxis({ ticks, items, rest: atRest(scale, map, every), scale, locale: 'en', words, every });
      const boxes = [...layout.labels.filter(t => t.label && t.zone === 'main').map(t => labelBox(t, AXIS_FONT)),
         ...layout.plates.filter(p => p.row === 0).map(plateBox)].sort((a, b) => a[0] - b[0]);
      const eraBoxes = layout.labels.filter(t => t.label.endsWith('B.C.E.') && t.zone === 'main' && t.x < scaleFor(window).x(0)!).map(t => labelBox(t, AXIS_FONT));
      return { scale, boxes, eraBoxes, count: layout.labels.filter(t => t.label && t.zone === 'main').length + layout.plates.filter(p => p.row === 0).length };
   }
   for (const every of [false, true]) for (const axisIndex of [0, 1] as const) {
      it(`full view, ${every ? 'phone (era on every label)' : 'desktop'}, ${axisIndex ? 'referred' : 'writing'} axis: more labels, none overlapping, no hole over ${HOLE_PX}px`, () => {
         const { scale, boxes, eraBoxes, count } = axisLabels(null, every, axisIndex);
         for (let i = 1; i < boxes.length; i++) expect(boxes[i][0]).toBeGreaterThanOrEqual(boxes[i - 1][1]);
         // Next to the change of era every label carries its era (design r4-1): a stretch there may stay wider.
         const ce = scale.x(1)!;
         const holes = boxes.slice(1).map((b, i) => b[0] - boxes[i][1]).filter((_, i) => ce - boxes[i + 1][0] > ERA_EVERY_PX);
         // Phone: the era every ERA_EVERY_PX takes room from the fill years beside it, so a stretch there can run a little wider.
         expect(Math.max(...holes)).toBeLessThanOrEqual(every ? HOLE_PX + 8 : HOLE_PX);
         if (!every) expect(count).toBeGreaterThanOrEqual(15);
         else {
            // The phone shows about 390 of the drawing's 1,128 units at a time: at least five labels in every such view.
            for (let left = scale.mainStart; left + 390 <= scale.mainEnd; left += 20) {
               expect(boxes.filter(b => b[0] >= left && b[1] <= left + 390).length, `view at ${left}`).toBeGreaterThanOrEqual(5);
               expect(eraBoxes.some(b => b[0] >= left && b[1] <= left + 390), `era at ${left}`).toBe(true);
            }
         }
      });
   }
   // Design r4-1: next to the change of era no bare number is the nearest label to a C.E. one, and the first plain
   // B.C.E. label names its era even when a plate in front of it does.
   const near: Array<[string, [number, number] | null, boolean]> = [ [ 'phone, 200 B.C.E.–100 C.E.', [ -200, 104 ], true ],
      [ 'desktop, first century', [ -13, 104 ], false ], [ 'phone, full view', null, true ],
      [ 'desktop, full view', null, false ] ];
   for (const [ name, window, every ] of near) for (const axisIndex of [ 0, 1 ] as const) it(`era next to C.E.: ${name}, ${axisIndex ? 'referred' : 'writing'} axis`, () => {
      const scale = scaleFor(window), map = axisIndex === 0 ? counts.writing : counts.referred;
      const selected = [ -1 ];
      const notable = notableFromCounts(map);
      const ticks = scale.ticks(30, 'en', { minor: true, eraOnEvery: false, selected, notable });
      // The referred axis also gets a span across the change of era, whose plate names both eras.
      const items = [ { key: 'f', chapter: 'luke-2', color: 'var(--select)', weight: 700, year: selected[0] },
         ...(axisIndex ? [ { key: 's', chapter: 'luke-2', color: 'var(--select)', weight: 700, when: span(-1, 33) } ] : []) ];
      const layout = layoutAxis({ ticks, items, rest: atRest(scale, map, every), scale, locale: 'en', words, every });
      const all = [ ...layout.labels.filter(t => t.label && t.zone === 'main').map(t => ({ x: t.x, text: t.label, plate: false })),
         ...layout.plates.filter(p => p.row === 0).map(p => ({ x: p.x, text: p.text, plate: true })) ].sort((a, b) => a.x - b.x);
      const isCe = (text: string) => text.split('B.C.E.').join('').includes('C.E.');
      const bare = (text: string) => /^\d+$/.test(text);
      all.forEach((label, i) => {
         if (!isCe(label.text) || i === 0) return;
         expect(bare(all[i - 1].text), `${all[i - 1].text} before ${label.text}`).toBe(false);
      });
      const firstPlain = all.find(l => !l.plate && !isCe(l.text));
      if (firstPlain) expect(firstPlain.text).toMatch(/B\.C\.E\.$/);
   });
   const appCounts = axisCounts(chapters, fulfilments, { prophecyLane: true });
   function appAxis(window: [number, number] | null, every: boolean, axisIndex: 0 | 1, items: Parameters<typeof layoutAxis>[0]['items']) {
      const scale = appScale(window), map = axisIndex === 0 ? appCounts.writing : appCounts.referred, notable = notableFromCounts(map);
      const selected = items.flatMap(item => item.year === undefined ? [] : [ item.year ]);
      const ticks = scale.ticks(30, 'en', { minor: true, eraOnEvery: false, selected, notable });
      const layout = layoutAxis({ ticks, items, rest: atRest(scale, map, every), scale, locale: 'en', words, every });
      const texts = [ ...layout.labels.filter(t => t.label && t.zone === 'main').map(t => ({ x: t.x, text: t.label, plate: false })),
         ...layout.plates.filter(p => p.row === 0).map(p => ({ x: p.x, text: p.text, plate: true })) ].sort((a, b) => a.x - b.x);
      return { ticks, layout, texts };
   }
   const item = (key: string, rest: { year?: number; when?: When }) => ({ key, chapter: 'c', color: 'var(--select)', weight: 700, ...rest });
   it('names B.C.E. on the text nearest the first C.E. label when a bare plate sits there (review n-7: 1 Chronicles 13)', () => {
      for (const year of [ -459, -479 ]) {
         const { texts } = appAxis([ -4025, 100 ], false, 0, [ item('y', { year }) ]);
         const first = texts.findIndex(t => t.text.split('B.C.E.').join('').includes('C.E.'));
         const before = texts.slice(0, first).filter(t => !t.plate || t.text.includes('B.C.E.'));
         expect(before.at(-1)?.text, texts.map(t => t.text).join(' · ')).toMatch(/B\.C\.E\.$/);
      }
   });
   it('drops the tick of a fill year that gives way to an era, keeps the input ticks (review n-8)', () => {
      for (const every of [ false, true ]) for (const axisIndex of [ 0, 1 ] as const) for (const window of [ null, [ -1100, -500 ], [ -200, 104 ] ] as Array<[number, number] | null>) {
         const { ticks, layout } = appAxis(window, every, axisIndex, [ item('y', { year: axisIndex ? -606 : -624 }) ]);
         // The ticks at rest are drawn whatever is selected (owner 2026-12-22): one keeps its mark when a plate covers its label.
         const input = new Set([ ...ticks, ...appScale(window).ticks(30, 'en', { minor: true, eraOnEvery: false,
            notable: notableFromCounts(axisIndex === 0 ? appCounts.writing : appCounts.referred) }) ].map(t => t.year));
         const strays = layout.labels.filter(t => !t.label && !input.has(t.year)).map(t => t.year);
         expect(strays, `${every} ${axisIndex} ${window}`).toEqual([]);
      }
   });
   it('prints a year between the "607–537 B.C.E." plate and "100 C.E." on the default lower axis (design r5-1)', () => {
      for (const every of [ false, true ]) {
         const { texts } = appAxis(null, every, 1, [ item('s', { when: span(-606, -536) }) ]);
         const plate = texts.findIndex(t => t.text === '607–537 B.C.E.'), ce = texts.findIndex(t => t.text === '100 C.E.');
         expect(plate, texts.map(t => t.text).join(' · ')).toBeGreaterThanOrEqual(0);
         expect(ce - plate, texts.map(t => t.text).join(' · ')).toBeGreaterThan(1);
         // On a phone the plate may be off-screen. On a mouse axis it names B.C.E. for the gap (CT n-1).
         if (every) expect(texts[ce - 1].text).toMatch(/B\.C\.E\.$/);
         else {
            expect(texts[ce - 1].text).toMatch(/^\d+$/);
            expect(texts.filter(t => t.text.endsWith('B.C.E.')).map(t => t.text)).toEqual(['4026 B.C.E.', '607–537 B.C.E.']);
         }
      }
   });
});
