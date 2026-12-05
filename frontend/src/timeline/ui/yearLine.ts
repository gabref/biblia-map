import { useState } from 'react';

export function snapYear(year: number, yearsPerPx: number): number {
   const step = yearsPerPx >= 4 ? 5 : yearsPerPx >= 1.5 ? 2 : 1;
   return Math.round(year / step) * step;
}
export function useYearLine({ enabled, yearAt }: { enabled: boolean; yearAt(x: number): number | null }) {
   const [ year, setYear ] = useState<number | null>(null);
   const [ pinned, setPinned ] = useState(false);
   if (!enabled && (pinned || year !== null)) { setYear(null); setPinned(false); }
   return { year, pinned,
      onMove(x: number) { if (enabled && !pinned) setYear(yearAt(x)); },
      onLeave() { if (!pinned) setYear(null); },
      onClick(x: number) {
         if (!enabled) return;
         const value = yearAt(x);
         setYear(value);
         setPinned(!pinned && value !== null);
      },
      release() { setPinned(false); setYear(null); },
   };
}
