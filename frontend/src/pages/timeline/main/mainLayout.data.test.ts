import { describe, expect, it, vi } from 'vitest';
import type { Axis, Chapter } from '../../../timeline/contract';
import { createTimeScale } from '../../../timeline/scale/timeScale';
import { chapterMarks, defaultWidths, markY, type ChapterMark } from './mainLayout';

// The compiled data the app ships (1,189 chapters): layout rules checked on the real density, not a fixture.
const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');
const chapters = (JSON.parse(readFileSync('public/generated/timeline/all/chapters.json', 'utf8')) as { chapters: Chapter[] }).chapters;
const axis = (JSON.parse(readFileSync('public/generated/timeline/all/core.json', 'utf8')) as { axis: Axis }).axis;
const scaleFor = (window: [number, number] | null) => createTimeScale({ axis, window, widths: defaultWidths, x0: 24, width: 1092, eras: [] });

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
