import type { ChecklistItem, ChecklistStatus, ReviewMarks } from '../../../timeline/contract';

export interface Marks { checked: string[]; unchecked: string[] }
export const MARKS_KEY = 'bibliamap-review-marks';
export const BY_KEY = 'bibliamap-review-by';

export function markId(item: ChecklistItem): string | null {
   if (item.status === 'todo' || !item.entry) return null;
   return item.entryKind === 'article' ? 'article:' + item.entry : item.entry;
}

export function toggleMark(marks: Marks, item: ChecklistItem): Marks {
   const id = markId(item);
   if (!id) return marks;
   const target = item.status === 'pending' ? 'checked' : 'unchecked';
   const next = { checked: marks.checked.filter(value => value !== id), unchecked: marks.unchecked.filter(value => value !== id) };
   if (!marks[target].includes(id)) next[target].push(id);
   return next;
}

export function effectiveStatus(item: ChecklistItem, marks: Marks): ChecklistStatus | 'markedChecked' | 'markedUnchecked' {
   const id = markId(item);
   if (id && item.status === 'pending' && marks.checked.includes(id)) return 'markedChecked';
   if (id && item.status === 'checked' && marks.unchecked.includes(id)) return 'markedUnchecked';
   return item.status;
}

export function pendingCount(marks: Marks): number {
   return marks.checked.length + marks.unchecked.length;
}

function isIdList(value: unknown): value is string[] {
   return Array.isArray(value) && value.every(id => typeof id === 'string' && id.length > 0);
}

export function loadMarks(): { marks: Marks; persistent: boolean } {
   const empty = { checked: [], unchecked: [] };
   let raw: string | null;
   try {
      raw = localStorage.getItem(MARKS_KEY);
   } catch {
      return { marks: empty, persistent: false };
   }
   if (raw) {
      try {
         const parsed = JSON.parse(raw);
         if (isIdList(parsed?.checked) && isIdList(parsed?.unchecked)) {
            const checked = new Set<string>(parsed.checked);
            const unchecked = new Set<string>(parsed.unchecked);
            return { marks: { checked: [...checked], unchecked: [...unchecked].filter(id => !checked.has(id)) }, persistent: true };
         }
      } catch { /* An unreadable record should not prevent a new review. */ }
   }
   return { marks: empty, persistent: true };
}

export function saveMarks(marks: Marks): boolean {
   try {
      localStorage.setItem(MARKS_KEY, JSON.stringify(marks));
      return true;
   } catch {
      return false;
   }
}

export function buildReviewMarks(marks: Marks, by: string, today: Date): ReviewMarks {
   if (!by.trim()) throw new Error('Review marks require a reviewer');
   const month = String(today.getMonth() + 1).padStart(2, '0');
   const day = String(today.getDate()).padStart(2, '0');
   const date = String(today.getFullYear()).padStart(4, '0') + '-' + month + '-' + day;
   const checked = new Set(marks.checked);
   return { format: 'bibliamap-review-marks', version: 1, by: by.trim(), date,
      checked: [...checked].sort(), unchecked: [...new Set(marks.unchecked)].filter(id => !checked.has(id)).sort() };
}

export function reviewMarksFileName(): 'review-marks.json' { return 'review-marks.json'; }
