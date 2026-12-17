import { act, renderHook } from '@testing-library/react';
import { expect, it, onTestFinished, vi } from 'vitest';
import type { PanZoomView } from '../../../timeline/ui/panZoom';
import type { drawTree } from './treeDrawing';
import { usePlacement } from './usePlacement';

function placement(initialProps: PanZoomView) {
   const draw = vi.fn(() => ({} as ReturnType<typeof drawTree>));
   return { draw, ...renderHook((view: PanZoomView) => usePlacement(view, [], draw), { initialProps }) };
}

it('settles 150ms after the last requested step even if the same view renders again', () => {
   vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
   onTestFinished(() => { vi.useRealTimers(); });
   const step = (k: number) => ({ x: 0, y: 0, k });
   const { draw, rerender, result } = placement(step(1));
   rerender(step(0.8));
   rerender(step(0.64));
   act(() => { vi.advanceTimersByTime(50); });
   rerender(step(0.512));
   act(() => { vi.advanceTimersByTime(100); });
   rerender(step(0.512));
   expect(result.current.settling).toBe(true);
   act(() => { vi.advanceTimersByTime(50); });
   expect(result.current.settling).toBe(false);
   expect(draw).toHaveBeenCalledTimes(3);
   expect(draw).toHaveBeenLastCalledWith(step(0.512));
});

it('settles at the latest pan without restarting the zoom timer', () => {
   vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
   onTestFinished(() => { vi.useRealTimers(); });
   const { draw, rerender, result } = placement({ x: 0, y: 0, k: 1 });
   rerender({ x: 0, y: 0, k: 0.8 });
   rerender({ x: 0, y: 0, k: 0.64 });
   act(() => { vi.advanceTimersByTime(100); });
   const panned = { x: 30, y: -16, k: 0.64 };
   rerender(panned);
   expect(result.current.settling).toBe(true);
   act(() => { vi.advanceTimersByTime(50); });
   expect(result.current.settling).toBe(false);
   expect(draw).toHaveBeenCalledTimes(3);
   expect(draw).toHaveBeenLastCalledWith(panned);
});

it('distinguishes subpixel pans across a visibility boundary but reuses reciprocal zoom steps', () => {
   // On David’s 337 × 718 tree these offsets put different children in the grouped stub.
   const view = { x: -1634.2, y: 0, k: 1 };
   const { draw, rerender, result } = placement(view);
   const first = result.current.drawing;
   rerender({ ...view, x: -1633.8 });
   expect(result.current.drawing).not.toBe(first);
   rerender({ ...view, x: view.x + 1e-12, k: 1 + Number.EPSILON });
   expect(result.current.drawing).toBe(first);
   expect(draw).toHaveBeenCalledTimes(2);
});
