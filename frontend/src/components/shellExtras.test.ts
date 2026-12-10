import { renderHook, waitFor } from '@testing-library/react';
import type { ComponentType } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { deferred, railViewsFlyout, useDeferred, type Deferred } from './shellExtras';

function fake(): Deferred<object> & { resolve: () => void; component: ComponentType<object> } {
   const component: ComponentType<object> = () => null;
   let loaded: ComponentType<object> | null = null;
   let resolve!: () => void;
   const request = new Promise<ComponentType<object>>((done) => {
      resolve = () => {
         loaded = component;
         done(component);
      };
   });

   return { component, resolve, preload: vi.fn(() => request), loaded: () => loaded };
}

describe('useDeferred', () => {
   it('waits for `wanted`, then renders the same component from then on', async () => {
      const module = fake();
      const { result, rerender } = renderHook(({ wanted }) => useDeferred(module, wanted), { initialProps: { wanted: false } });

      expect(result.current).toBeNull();
      expect(module.preload).not.toHaveBeenCalled();

      rerender({ wanted: true });
      expect(module.preload).toHaveBeenCalledOnce();
      expect(result.current).toBeNull();
      module.resolve();
      await waitFor(() => expect(result.current).toBe(module.component));

      rerender({ wanted: false });
      expect(result.current).toBe(module.component);
   });

   it('gives an already loaded component on the first render (no gap)', async () => {
      const module = fake();

      module.resolve();
      await module.preload();
      const { result } = renderHook(() => useDeferred(module, true));

      expect(result.current).toBe(module.component);
   });

   it('tries a failed chunk again when `retry` changes (the next tap)', async () => {
      const component: ComponentType<object> = () => null;
      const load = vi.fn<() => Promise<ComponentType<object>>>()
         .mockRejectedValueOnce(new Error('offline'))
         .mockResolvedValueOnce(component);
      const module = deferred(load);
      const { result, rerender } = renderHook(({ taps }) => useDeferred(module, true, taps), { initialProps: { taps: 0 } });

      await waitFor(() => expect(load).toHaveBeenCalledOnce());
      expect(result.current).toBeNull();

      rerender({ taps: 1 });
      await waitFor(() => expect(result.current).toBe(component));
      expect(load).toHaveBeenCalledTimes(2);
   });

   it('loads the real flyout chunk', async () => {
      const { result } = renderHook(() => useDeferred(railViewsFlyout, true));

      await waitFor(() => expect(result.current?.name).toBe('RailViewsFlyout'));
   });
});
