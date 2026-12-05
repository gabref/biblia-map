import { expect, it, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useTimeChartWheel } from './wheel';
import { usePanZoom } from './panZoom';
import { snapYear } from './yearLine';
import { virtualRows } from './VirtualList';

it('plain wheel is not cancelled', () => {
   const el = document.createElement('div'); const onZoom = vi.fn();
   renderHook(() => useTimeChartWheel({ current: el }, onZoom));
   const plain = new WheelEvent('wheel', { deltaY: 100, cancelable: true });
   el.dispatchEvent(plain);
   expect(plain.defaultPrevented).toBe(false); expect(onZoom).not.toHaveBeenCalled();
   const ctrl = new WheelEvent('wheel', { deltaY: -100, ctrlKey: true, cancelable: true });
   el.dispatchEvent(ctrl);
   expect(ctrl.defaultPrevented).toBe(true); expect(onZoom).toHaveBeenCalledWith(1.5, expect.any(Number));
});
it('zooms a canvas on plain wheel at the pointer', () => {
   const el = document.createElement('div');
   vi.spyOn(el, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 200));
   const { result } = renderHook(() => usePanZoom({ min: 0.1, max: 8, initial: { x: 0, y: 0, k: 1 } }));
   act(() => { result.current.bind(el); });
   const wheel = new WheelEvent('wheel', { clientX: 200, clientY: 100, deltaY: -100, cancelable: true });
   act(() => { el.dispatchEvent(wheel); });
   expect(wheel.defaultPrevented).toBe(true);
   const { x, y, k } = result.current.view;
   expect(k).toBe(1.25);
   expect([ (200 - x) / k, (100 - y) / k ]).toEqual([ 200, 100 ]);
});
it('snaps the year line by scale', () => { expect(snapYear(-603.4, 5)).toBe(-605); expect(snapYear(-603.4, 2)).toBe(-604); expect(snapYear(-603.4, 0.5)).toBe(-603); });
it('windows virtual rows', () => {
   expect(virtualRows({ count: 3000, rowHeight: 40, viewport: 400, scrollTop: 4000, overscan: 8 })).toEqual({ start: 92, end: 118, padTop: 3680, padBottom: 115280 });
});

it('binds chart wheel when loading finishes and the element appears', () => {
   const ref: { current: HTMLElement | null } = { current: null };
   const onZoom = vi.fn();
   const { rerender } = renderHook(() => useTimeChartWheel(ref, onZoom));
   ref.current = document.createElement('div');
   rerender();
   ref.current.dispatchEvent(new WheelEvent('wheel', { metaKey: true, deltaY: 1, cancelable: true }));
   expect(onZoom).toHaveBeenCalledWith(1 / 1.5, 0);
});
