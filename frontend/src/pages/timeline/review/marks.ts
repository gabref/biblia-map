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

const empty: Marks = { checked: [], unchecked: [] };
let lastStored = empty;
let sessionMarks = empty;
const pendingEdits = new Set<Promise<void>>();

export function applyMarksEdit(edit: () => void): void {
   if (!navigator.locks) {
      edit();
      return;
   }
   const pending = navigator.locks.request(MARKS_KEY, edit).catch(edit);
   pendingEdits.add(pending);
   void pending.finally(() => pendingEdits.delete(pending));
}

export async function marksForExport(): Promise<Marks> {
   await Promise.all(pendingEdits);
   return loadMarks().marks;
}

function parseMarks(raw: string | null): Marks {
   if (raw) {
      try {
         const parsed = JSON.parse(raw);
         if (isIdList(parsed?.checked) && isIdList(parsed?.unchecked)) {
            const checked = new Set<string>(parsed.checked);
            const unchecked = new Set<string>(parsed.unchecked);
            return { checked: [...checked], unchecked: [...unchecked].filter(id => !checked.has(id)) };
         }
      } catch { /* An unreadable record should not prevent a new review. */ }
   }
   return empty;
}

function matchesStoredMarks(marks: Marks, stored: Marks): boolean {
   return ([ 'checked', 'unchecked' ] as const).every(kind => {
      const ids = new Set(stored[kind]);
      return marks[kind].length === ids.size && marks[kind].every(id => ids.has(id));
   });
}

// After a failed write, replay only this tab's outstanding edits over the latest stored marks.
function reapplySessionEdits(stored: Marks): Marks {
   const edited = new Set<string>();
   for (const kind of [ 'checked', 'unchecked' ] as const) {
      const before = new Set(lastStored[kind]), after = new Set(sessionMarks[kind]);
      for (const id of before) if (!after.has(id)) edited.add(id);
      for (const id of after) if (!before.has(id)) edited.add(id);
   }
   function merge(kind: keyof Marks) {
      return [...stored[kind].filter(id => !edited.has(id)), ...sessionMarks[kind].filter(id => edited.has(id))];
   }
   const merged = { checked: merge('checked'), unchecked: merge('unchecked') };
   return matchesStoredMarks(merged, stored) ? stored : merged;
}

export function loadMarks(): { marks: Marks; persistent: boolean } {
   let stored: Marks;
   try {
      stored = parseMarks(localStorage.getItem(MARKS_KEY));
   } catch {
      return { marks: sessionMarks, persistent: false };
   }
   sessionMarks = sessionMarks === lastStored ? stored : reapplySessionEdits(stored);
   lastStored = stored;
   return { marks: sessionMarks, persistent: sessionMarks === lastStored };
}

export function saveMarks(marks: Marks): boolean {
   sessionMarks = marks;
   try {
      localStorage.setItem(MARKS_KEY, JSON.stringify(marks));
      lastStored = marks;
      return true;
   } catch {
      if (!matchesStoredMarks(marks, lastStored)) return false;
      sessionMarks = lastStored;
      return true;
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
