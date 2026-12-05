import { afterEach, expect, it, vi } from 'vitest';
import type { ChecklistItem, ChecklistStatus } from '../../../timeline/contract';
import { buildReviewMarks, effectiveStatus, loadMarks, MARKS_KEY, markId, pendingCount, reviewMarksFileName, saveMarks, toggleMark, type Marks } from './marks';

function item(id: string, status: ChecklistStatus): ChecklistItem {
   return { id, status, entry: status === 'todo' ? null : id, entryKind: status === 'todo' ? null : 'person',
      name: { en: id }, firstRef: [], otherRefs: [], kind: null, what: null, needsCheck: false };
}

afterEach(() => {
   vi.restoreAllMocks();
   saveMarks({ checked: [], unchecked: [] });
   localStorage.clear();
});

it('ticks pending, unticks checked, ignores todo', () => {
   const empty: Marks = { checked: [], unchecked: [] };
   const abraham = item('abraham', 'pending'), jeremiah = item('jeremiah', 'checked');
   const marked = toggleMark(empty, abraham);
   expect(marked.checked).toEqual([ 'abraham' ]);
   expect(effectiveStatus(abraham, marked)).toBe('markedChecked');
   expect(toggleMark(marked, abraham)).toEqual(empty);
   const both = toggleMark(marked, jeremiah);
   expect(both.unchecked).toEqual([ 'jeremiah' ]);
   expect(effectiveStatus(jeremiah, both)).toBe('markedUnchecked');
   expect(pendingCount(both)).toBe(2);
   expect(toggleMark(both, jeremiah)).toEqual(marked);
   expect(toggleMark(both, item('eve', 'todo'))).toBe(both);
});

it('uses entry ids and keeps opposite marks apart', () => {
   const article = { ...item('why-607', 'checked'), entry: 'seventy-years', entryKind: 'article' } as const;
   expect(markId(article)).toBe('article:seventy-years');
   expect(markId(item('eve', 'todo'))).toBeNull();
   expect(toggleMark({ checked: [ 'article:seventy-years' ], unchecked: [] }, article))
      .toEqual({ checked: [], unchecked: [ 'article:seventy-years' ] });
});

it('builds the file of contract §15.3', () => {
   const marks = { checked: [ 'b', 'B', 'a', 'b' ], unchecked: [ 'z', 'z' ] };
   expect(buildReviewMarks(marks, ' owner ', new Date(2026, 11, 4, 0, 1))).toEqual({
      format: 'bibliamap-review-marks', version: 1, by: 'owner', date: '2026-12-04',
      checked: [ 'B', 'a', 'b' ], unchecked: [ 'z' ],
   });
   expect(() => buildReviewMarks(marks, '  ', new Date())).toThrow();
   expect(reviewMarksFileName()).toBe('review-marks.json');
});

it('keeps marks in memory when storage throws', () => {
   vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied'); });
   vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full'); });
   expect(loadMarks()).toEqual({ marks: { checked: [], unchecked: [] }, persistent: false });
   expect(saveMarks({ checked: [ 'a' ], unchecked: [] })).toBe(false);
});

it.each([ '{oops', 'null', '{"checked":[1],"unchecked":[]}' ])('survives malformed storage %s', value => {
   localStorage.setItem(MARKS_KEY, value);
   expect(loadMarks()).toEqual({ marks: { checked: [], unchecked: [] }, persistent: true });
});

it('restores saved marks', () => {
   const marks = { checked: [ 'a' ], unchecked: [] };
   expect(saveMarks(marks)).toBe(true);
   expect(loadMarks()).toEqual({ marks, persistent: true });
});
