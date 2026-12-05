import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';

export type Speed = 0.5 | 1 | 2 | 4;
export function usePlayback({ year, setYear, speed, yearsPer2px }: {
   year: number; setYear(y: number): void; speed: Speed; yearsPer2px(year: number): number;
}): { playing: boolean; toggle(): void; stop(): void } {
   const [ playing, setPlaying ] = useState(false);
   const current = useRef(year);
   const stop = useCallback(() => setPlaying(false), []);
   useEffect(() => { current.current = year; }, [ year ]);
   const tick = useEffectEvent(() => {
      const next = Math.min(100, current.current + Math.max(1, Math.round(yearsPer2px(current.current))));
      current.current = next;
      setYear(next);
      if (next === 100) stop();
   });
   useEffect(() => {
      if (!playing) return;
      const timer = window.setInterval(tick, Math.round(90 / speed));
      return () => window.clearInterval(timer);
   }, [ playing, speed ]);
   function toggle() {
      if (!playing && year >= 99) {
         current.current = -2100;
         setYear(-2100);
      }
      setPlaying(!playing);
   }
   return { playing, toggle, stop };
}
