import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useIdleReady } from './useIdleReady';

afterEach(() => {
   vi.unstubAllGlobals();
   vi.useRealTimers();
});

describe('useIdleReady', () => {
   it('waits until enabled and then for an idle callback', () => {
      let runIdle: IdleRequestCallback | undefined;
      const requestIdle = vi.fn((run: IdleRequestCallback) => { runIdle = run; return 42; });
      vi.stubGlobal('requestIdleCallback', requestIdle);
      vi.stubGlobal('cancelIdleCallback', vi.fn());
      const { result, rerender } = renderHook(({ enabled }) => useIdleReady(enabled), { initialProps: { enabled: false } });

      expect(requestIdle).not.toHaveBeenCalled();
      rerender({ enabled: true });
      expect(requestIdle).toHaveBeenCalledOnce();
      expect(result.current).toBe(false);
      act(() => runIdle?.({ didTimeout: false, timeRemaining: () => 10 }));
      expect(result.current).toBe(true);
   });

   it('cancels the scheduled idle callback on unmount', () => {
      const cancelIdle = vi.fn();
      vi.stubGlobal('requestIdleCallback', vi.fn(() => 42));
      vi.stubGlobal('cancelIdleCallback', cancelIdle);
      const { unmount } = renderHook(() => useIdleReady(true));
      unmount();
      expect(cancelIdle).toHaveBeenCalledExactlyOnceWith(42);
   });

   it('uses a delayed fallback when the Idle Callback API is unavailable', () => {
      vi.stubGlobal('requestIdleCallback', undefined);
      vi.useFakeTimers();
      const { result } = renderHook(() => useIdleReady(true));
      act(() => vi.advanceTimersByTime(1999));
      expect(result.current).toBe(false);
      act(() => vi.advanceTimersByTime(1));
      expect(result.current).toBe(true);
   });
});
