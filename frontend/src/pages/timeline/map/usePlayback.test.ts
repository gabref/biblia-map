import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { usePlayback } from './usePlayback';

afterEach(() => { cleanup(); vi.useRealTimers(); });
it('plays at the chosen speed, advances through the current year and stops at 100', () => {
   vi.useFakeTimers();
   const setYear = vi.fn();
   const { result } = renderHook(() => usePlayback({ year: 96, setYear, speed: 2, yearsPer2px: () => 3 }));
   act(() => result.current.toggle());
   act(() => vi.advanceTimersByTime(45));
   expect(setYear).toHaveBeenLastCalledWith(99);
   act(() => vi.advanceTimersByTime(45));
   expect(setYear).toHaveBeenLastCalledWith(100);
   expect(result.current.playing).toBe(false);
   act(() => vi.advanceTimersByTime(450));
   expect(setYear).toHaveBeenCalledTimes(2);
});
it('restarts from 2101 B.C.E. when played at the end and cleans up on unmount', () => {
   vi.useFakeTimers();
   const setYear = vi.fn();
   const { result, unmount } = renderHook(() => usePlayback({ year: 99, setYear, speed: 1, yearsPer2px: () => 1 }));
   act(() => result.current.toggle());
   expect(setYear).toHaveBeenLastCalledWith(-2100);
   unmount();
   vi.advanceTimersByTime(180);
   expect(setYear).toHaveBeenCalledTimes(1);
});
