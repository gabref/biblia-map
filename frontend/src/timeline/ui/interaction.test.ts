import { afterEach, expect, it, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { bindDrag, usePinchZoom, useTimeChartWheel } from './wheel';
import type { ChartScrollApi } from './ChartScroll';
import { usePinchWindow, useWindowGesture } from './useWindowGesture';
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

function pointer(type: string, target: EventTarget, init: { id: number; x: number; y?: number; kind?: string }) {
   target.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, pointerId: init.id, pointerType: init.kind ?? 'mouse',
      clientX: init.x, clientY: init.y ?? 0 }));
}
it('bindDrag with touch: false ignores touch pointers and still pans with the mouse', () => {
   const el = document.createElement('div'); const move = vi.fn(); const end = vi.fn();
   const unbind = bindDrag(el, move, end, { touch: false });
   pointer('pointerdown', el, { id: 1, x: 0, kind: 'touch' });
   pointer('pointermove', window, { id: 1, x: 40, kind: 'touch' });
   pointer('pointerup', window, { id: 1, x: 40, kind: 'touch' });
   expect(move).not.toHaveBeenCalled();
   pointer('pointerdown', el, { id: 2, x: 0 });
   pointer('pointermove', window, { id: 2, x: 40 });
   pointer('pointerup', window, { id: 2, x: 40 });
   expect(move).toHaveBeenCalledWith(40, 0, true);
   expect(end).toHaveBeenCalledTimes(1);
   unbind();
});
it('bindDrag lets go when a second pointer goes down', () => {
   const el = document.createElement('div'); const move = vi.fn(); const end = vi.fn();
   const unbind = bindDrag(el, move, end);
   pointer('pointerdown', el, { id: 1, x: 0, kind: 'touch' });
   pointer('pointermove', window, { id: 1, x: 10, kind: 'touch' });
   pointer('pointerdown', el, { id: 2, x: 50, kind: 'touch' });
   expect(end).toHaveBeenCalledTimes(1);
   pointer('pointermove', window, { id: 1, x: 30, kind: 'touch' });
   expect(move).toHaveBeenCalledTimes(1);
   unbind();
});

function touch(el: HTMLElement, type: string, points: [ number, number ][], cancelable = true) {
   const e = new Event(type, { bubbles: true, cancelable });
   Object.defineProperty(e, 'touches', { value: points.map(([ clientX, clientY ]) => ({ clientX, clientY })) });
   el.dispatchEvent(e);
   return e;
}
it('usePinchZoom reports the midpoint and the factor from touch events', () => {
   const el = document.createElement('div');
   const onStart = vi.fn(), onZoom = vi.fn(), onEnd = vi.fn();
   const { result } = renderHook(() => usePinchZoom({ current: el }, { onStart, onZoom, onEnd }));
   touch(el, 'touchstart', [ [ 100, 50 ] ]);
   expect(onStart).not.toHaveBeenCalled();
   touch(el, 'touchstart', [ [ 100, 50 ], [ 200, 70 ] ]);
   expect(onStart).toHaveBeenCalledWith(150, 60);
   expect(result.current.pinched()).toBe(true);
   const small = touch(el, 'touchmove', [ [ 99, 50 ], [ 200, 70 ] ]);
   expect(small.defaultPrevented).toBe(true);
   expect(onZoom).not.toHaveBeenCalled(); // under 2%
   const wide = touch(el, 'touchmove', [ [ 50, 50 ], [ 250, 50 ] ]);
   expect(wide.defaultPrevented).toBe(true);
   expect(onZoom).toHaveBeenCalledTimes(1);
   expect(onZoom.mock.calls[0][0]).toBeCloseTo(200 / Math.hypot(100, 20));
   touch(el, 'touchend', [ [ 50, 50 ] ]);
   expect(onEnd).toHaveBeenCalledTimes(1);
});
it('usePinchZoom leaves a gesture the browser owns alone until every finger lifts', () => {
   const el = document.createElement('div');
   const onStart = vi.fn(), onZoom = vi.fn(), onEnd = vi.fn();
   renderHook(() => usePinchZoom({ current: el }, { onStart, onZoom, onEnd }));
   const one = touch(el, 'touchmove', [ [ 0, 0 ] ]);
   expect(one.defaultPrevented).toBe(false); // one finger: the page scrolls
   touch(el, 'touchstart', [ [ 0, 0 ], [ 100, 0 ] ]);
   const native = touch(el, 'touchmove', [ [ 0, 0 ], [ 200, 0 ] ], false);
   expect(native.defaultPrevented).toBe(false);
   expect(onZoom).not.toHaveBeenCalled();
   expect(onEnd).toHaveBeenCalledTimes(1);
   touch(el, 'touchend', [ [ 0, 0 ] ]);
   touch(el, 'touchstart', [ [ 0, 0 ], [ 100, 0 ] ]);
   expect(onStart).toHaveBeenCalledTimes(1); // a finger is still down
   touch(el, 'touchend', []);
   touch(el, 'touchstart', [ [ 0, 0 ], [ 100, 0 ] ]);
   touch(el, 'touchmove', [ [ 0, 0 ], [ 200, 0 ] ]);
   expect(onStart).toHaveBeenCalledTimes(2);
   expect(onZoom).toHaveBeenCalledWith(2);
});
it('usePanZoom zooms with two pointers around their midpoint', () => {
   const el = document.createElement('div');
   vi.spyOn(el, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 20, 400, 300));
   const { result } = renderHook(() => usePanZoom({ min: 0.1, max: 8, initial: { x: 0, y: 0, k: 1 } }));
   act(() => { result.current.bind(el); });
   act(() => {
      pointer('pointerdown', el, { id: 1, x: 110, y: 120, kind: 'touch' });
      pointer('pointerdown', el, { id: 2, x: 210, y: 120, kind: 'touch' });
   });
   // The content point under the starting midpoint (150, 100 in element px).
   const before = result.current.view;
   const content = [ (150 - before.x) / before.k, (100 - before.y) / before.k ];
   act(() => { pointer('pointermove', window, { id: 2, x: 310, y: 120, kind: 'touch' }); });
   const { x, y, k } = result.current.view;
   expect(k).toBe(2);
   // It stays under the fingers' midpoint, which moved to (200, 100).
   expect([ content[0] * k + x, content[1] * k + y ]).toEqual([ 200, 100 ]);
   expect(result.current.dragged()).toBe(true);
   act(() => {
      pointer('pointerup', window, { id: 1, x: 110, y: 120, kind: 'touch' });
      pointer('pointerup', window, { id: 2, x: 310, y: 120, kind: 'touch' });
   });
});

it('usePanZoom: one finger pans, and adding a second keeps the view where it is until the fingers move', () => {
   const el = document.createElement('div');
   vi.spyOn(el, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 400));
   const { result } = renderHook(() => usePanZoom({ min: 0.1, max: 8, initial: { x: 0, y: 0, k: 1 } }));
   act(() => { result.current.bind(el); });
   act(() => {
      pointer('pointerdown', el, { id: 1, x: 100, y: 100, kind: 'touch' });
      pointer('pointermove', window, { id: 1, x: 160, y: 100, kind: 'touch' });
   });
   expect(result.current.view.x).toBe(60);
   act(() => { pointer('pointerdown', el, { id: 2, x: 260, y: 100, kind: 'touch' }); });
   // The first finger kept moving after the pan: the pinch starts from where it is now, so nothing jumps.
   expect(result.current.view).toEqual({ x: 60, y: 0, k: 1 });
   act(() => { pointer('pointermove', window, { id: 2, x: 360, y: 100, kind: 'touch' }); });
   const { x, k } = result.current.view;
   expect(k).toBeCloseTo(2);
   // The content point under the old midpoint (210) stays under the new one (260).
   expect((260 - x) / k).toBeCloseTo((210 - 60) / 1);
});

it('draws a continuous viewport gesture and commits only when it ends', () => {
   const el = document.createElement('div'), draw = vi.fn();
   const initial = { x: 0, y: 0, k: 1 };
   const { result } = renderHook(() => usePanZoom({ min: 1, max: 8, initial, draw }));
   act(() => { result.current.bind(el); });
   act(() => {
      pointer('pointerdown', el, { id: 1, x: 100, kind: 'touch' });
      pointer('pointermove', window, { id: 1, x: 140, kind: 'touch' });
   });
   expect(draw).toHaveBeenLastCalledWith({ x: 40, y: 0, k: 1 });
   expect(result.current.view).toBe(initial);
   act(() => {
      pointer('pointerdown', el, { id: 2, x: 240, kind: 'touch' });
      pointer('pointermove', window, { id: 2, x: 340, kind: 'touch' });
   });
   expect(draw).toHaveBeenLastCalledWith({ x: -60, y: 0, k: 2 });
   expect(result.current.view).toBe(initial);
   act(() => { pointer('pointerup', window, { id: 1, x: 140, kind: 'touch' }); });
   expect(result.current.view).toEqual({ x: -60, y: 0, k: 2 });
   expect(result.current.dragged()).toBe(false); // pinch: touch events, no pointer release to match
});

it('previews time chart pan and pinch without committing intermediate windows', async () => {
   const host = document.createElement('div');
   host.innerHTML = '<svg><g data-window-track><text>Tick</text></g></svg>';
   const track = host.querySelector<SVGGElement>('[data-window-track]')!;
   vi.spyOn(host, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 200));
   const anchor = vi.fn();
   const api: ChartScrollApi = {
      host, scroller: host, anchor, reveal: vi.fn(), anchorAt: () => ({ value: -600, offset: 140 }), view: () => [ 0, 1128 ], unitPx: () => 1,
   };
   const chart = { host: { current: host }, api: { current: api } };
   const onWindow = vi.fn();
   const view: [number, number] = [-800, -400];
   const scale = { mainStart: 0, mainEnd: 400, x: (y: number) => y - view[0], invert: (x: number) => x + view[0] };
   const pinchPreview = { show: vi.fn(), clear: vi.fn() };
   const { rerender } = renderHook(({ drawn, window = view }: { drawn: typeof scale; window?: [number, number] }) => useWindowGesture(chart, {
      scale: drawn, width: 400, window, bounds: [-1000, 0], pinchPreview, onWindow,
   }, true), { initialProps: { drawn: scale } as { drawn: typeof scale; window?: [number, number] } });

   pointer('pointerdown', host, { id: 1, x: 120 });
   pointer('pointermove', window, { id: 1, x: 160 });
   expect(host).toHaveAttribute('data-window-drag');
   expect(host.style.getPropertyValue('--window-shift')).toBe('10%');
   expect(onWindow).not.toHaveBeenCalled();
   pointer('pointerup', window, { id: 1, x: 160 });
   expect(host).not.toHaveAttribute('data-window-drag');
   expect(onWindow).toHaveBeenLastCalledWith([-840, -440], 'pan');

   onWindow.mockClear();
   touch(host, 'touchstart', [[100, 0], [200, 0]]);
   touch(host, 'touchmove', [[75, 0], [225, 0]]);
   touch(host, 'touchmove', [[50, 0], [250, 0]]);
   await new Promise(resolve => requestAnimationFrame(resolve));
   expect(onWindow).not.toHaveBeenCalled();
   expect(host).not.toHaveAttribute('data-window-drag');
   expect(host).toHaveAttribute('data-window-pinch');
   expect(track.style.transform).toBe('translateX(-50%) scaleX(2)');
   expect(pinchPreview.show).toHaveBeenLastCalledWith(view, [-700, -500]);
   touch(host, 'touchend', [[50, 0]]);
   expect(onWindow).toHaveBeenCalledExactlyOnceWith([-700, -500], 'zoom');
   expect(host).not.toHaveAttribute('data-window-drag');
   expect(host).not.toHaveAttribute('data-window-pinch');
   expect(track.style.transform).toBe('');
   rerender({ drawn: { ...scale }, window: [-700, -500] });
   expect(anchor).toHaveBeenCalledExactlyOnceWith(-600, 140);
   expect(pinchPreview.clear).toHaveBeenCalledOnce();
});

it('a zoom button commits its window and keeps its anchor in place on screen once that window renders (final audit I-1)', () => {
   const host = document.createElement('div');
   const anchor = vi.fn();
   const api: ChartScrollApi = { host, scroller: host, anchor, reveal: vi.fn(), anchorAt: () => null, view: () => [ 0, 400 ], unitPx: () => 1 };
   const chart = { host: { current: host }, api: { current: api } };
   const onWindow = vi.fn();
   const scale = (lo: number) => ({ mainStart: 0, mainEnd: 400, x: (y: number) => y - lo, invert: (x: number) => x + lo });
   const { result, rerender } = renderHook(({ window }: { window: [number, number] }) => useWindowGesture(chart, {
      scale: scale(window[0]), width: 400, window, bounds: [-1000, 0], onWindow,
   }, true), { initialProps: { window: [-800, -400] as [number, number] } });
   result.current.zoomTo([-650, -450], { value: -600, offset: 120 });
   expect(onWindow).toHaveBeenCalledExactlyOnceWith([-650, -450], 'zoom');
   expect(anchor).not.toHaveBeenCalled();
   rerender({ window: [-650, -450] });
   expect(anchor).toHaveBeenCalledExactlyOnceWith(-600, 120);
   // The same window again (the zoom limit) commits nothing.
   result.current.zoomTo([-650, -450], { value: -600, offset: 120 });
   expect(onWindow).toHaveBeenCalledOnce();
});

it('waits a full gap after a slow redraw paints and discards queued work on release', () => {
   vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'clearTimeout'] });
   let paint: FrameRequestCallback | undefined;
   const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(fn => { paint = fn; return 1; });
   const cancel = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => { paint = undefined; });
   try {
      const initial: [number, number] = [0, 800];
      const { result } = renderHook(() => usePinchWindow(initial));
      act(() => result.current.show(initial, [100, 700]));
      expect(result.current.window).toEqual([100, 700]);
      act(() => result.current.show(initial, [200, 600]));
      act(() => vi.advanceTimersByTime(150)); // The first redraw has not painted yet.
      act(() => result.current.show(initial, [300, 500]));
      expect(result.current.window).toEqual([100, 700]);
      act(() => paint!(performance.now()));
      act(() => vi.advanceTimersByTime(299));
      expect(result.current.window).toEqual([100, 700]);
      act(() => vi.advanceTimersByTime(1));
      expect(result.current.window).toEqual([300, 500]);
      act(() => { result.current.show(initial, [400, 500]); result.current.clear(); });
      expect(paint).toBeUndefined();
      act(() => vi.advanceTimersByTime(100));
      expect(result.current.window).toBe(initial);
   } finally { raf.mockRestore(); cancel.mockRestore(); vi.useRealTimers(); }
});

it('clamps a pinch at the gesture floor without dropping midpoint motion', () => {
   const el = document.createElement('div'), draw = vi.fn();
   const { result } = renderHook(() => usePanZoom({
      min: 0.5, max: 4, programmaticMin: 0.2, initial: { x: 0, y: 0, k: 1 }, draw,
   }));
   act(() => result.current.bind(el));
   act(() => {
      pointer('pointerdown', el, { id: 1, x: 100, kind: 'touch' });
      pointer('pointerdown', el, { id: 2, x: 300, kind: 'touch' });
      pointer('pointermove', window, { id: 2, x: 160, kind: 'touch' });
   });
   expect(draw).toHaveBeenLastCalledWith({ x: 30, y: 0, k: 0.5 });
   act(() => { pointer('pointermove', window, { id: 2, x: 140, kind: 'touch' }); });
   expect(draw).toHaveBeenLastCalledWith({ x: 20, y: 0, k: 0.5 });
});

// The click the browser fires after a drag release is dropped once, however late it arrives.
const click = (el: Element, detail = 1) => el.dispatchEvent(new MouseEvent('click', { bubbles: true, detail }));
function dragSetup(kind = 'mouse', release = 'pointerup') {
   const el = document.createElement('div');
   document.body.append(el);
   vi.spyOn(el, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 400));
   const hook = renderHook(() => usePanZoom({ min: 0.1, max: 8, initial: { x: 0, y: 0, k: 1 } }));
   const { result } = hook;
   act(() => { result.current.bind(el); });
   const seen: boolean[] = [];
   el.addEventListener('click', () => seen.push(result.current.dragged()));
   const drag = () => act(() => {
      pointer('pointerdown', el, { id: 1, x: 100, kind });
      pointer('pointermove', window, { id: 1, x: 160, kind });
      pointer(release, window, { id: 1, x: 160, kind });
   });
   return { el, seen, drag, result, hook };
}
afterEach(() => { vi.useRealTimers(); document.body.innerHTML = ''; });
it('ignores the click that follows a drag even when it arrives after 400 ms', () => {
   vi.useFakeTimers();
   const { el, seen, drag, result } = dragSetup();
   drag();
   vi.advanceTimersByTime(400);
   click(el);
   expect(seen).toEqual([ true ]);
   vi.runOnlyPendingTimers();
   expect(result.current.dragged()).toBe(false);
});
it('still selects on a tap that is not a drag', () => {
   vi.useFakeTimers();
   const { el, seen } = dragSetup();
   act(() => { pointer('pointerdown', el, { id: 1, x: 100 }); pointer('pointerup', window, { id: 1, x: 100 }); });
   click(el);
   expect(seen).toEqual([ false ]);
});
it('does not swallow a tap after a drag whose click never came', () => {
   vi.useFakeTimers();
   const { el, seen, drag } = dragSetup();
   drag();
   act(() => { pointer('pointerdown', el, { id: 2, x: 100 }); pointer('pointerup', window, { id: 2, x: 100 }); });
   click(el);
   expect(seen).toEqual([ false ]);
});
it('lets go of an unclaimed drag click after a second', () => {
   vi.useFakeTimers();
   const { el, seen, drag } = dragSetup();
   drag();
   vi.advanceTimersByTime(1001);
   click(el);
   expect(seen).toEqual([ false ]);
});
it('the first click consumes the guard: the next one passes before the expiry', () => {
   vi.useFakeTimers();
   const { el, seen, drag } = dragSetup();
   drag();
   click(el);
   vi.advanceTimersByTime(0);
   click(el);
   expect(seen).toEqual([ true, false ]);
});
it('never blocks or consumes on keyboard activation after a clickless release', () => {
   vi.useFakeTimers();
   const { el, seen, drag } = dragSetup();
   drag();
   click(el, 0);
   vi.advanceTimersByTime(0);
   expect(seen).toEqual([ false ]);
   click(el); // the real release click still arrives and is dropped
   expect(seen).toEqual([ false, true ]);
});
it('a click elsewhere neither matches nor consumes the guard', () => {
   vi.useFakeTimers();
   const { el, seen, drag } = dragSetup();
   const other = document.createElement('button');
   document.body.append(other);
   drag();
   click(other);
   vi.advanceTimersByTime(0);
   click(el);
   expect(seen).toEqual([ true ]);
});
it('does not arm after a canceled gesture', () => {
   vi.useFakeTimers();
   const { el, seen, drag } = dragSetup('mouse', 'pointercancel');
   drag();
   click(el);
   expect(seen).toEqual([ false ]);
});
it('drops the click of a short touch drag too', () => {
   vi.useFakeTimers();
   const { el, seen, drag } = dragSetup('touch');
   drag();
   click(el);
   expect(seen).toEqual([ true ]);
});
it('matches the click to the released pointer when the browser reports one', () => {
   vi.useFakeTimers();
   const { el, seen, drag } = dragSetup();
   drag();
   const pc = (pointerId: number, pointerType: string) =>
      el.dispatchEvent(new PointerEvent('click', { bubbles: true, detail: 1, pointerId, pointerType }));
   pc(2, 'mouse');
   vi.advanceTimersByTime(0);
   pc(1, 'touch');
   vi.advanceTimersByTime(0);
   expect(seen).toEqual([ false, false ]);
   pc(1, 'mouse');
   expect(seen).toEqual([ false, false, true ]);
});
it('a pointer id of 0 is a real id: a mouse click 0 does not match a touch release 1', () => {
   vi.useFakeTimers();
   const { el, seen, drag } = dragSetup('touch');
   drag();
   el.dispatchEvent(new PointerEvent('click', { bubbles: true, detail: 1, pointerId: 0, pointerType: 'mouse' }));
   vi.advanceTimersByTime(0);
   expect(seen).toEqual([ false ]);
   click(el); // a plain MouseEvent click falls back to containment and is dropped
   expect(seen).toEqual([ false, true ]);
});
it('hover works again right after a drag that produced no click', () => {
   vi.useFakeTimers();
   const { drag, result } = dragSetup();
   drag();
   expect(result.current.dragged()).toBe(true);
   expect(result.current.dragging()).toBe(false);
});
it('drops its listeners when unmounted while armed', () => {
   vi.useFakeTimers();
   const { el, seen, drag, hook } = dragSetup();
   drag();
   hook.unmount();
   expect(vi.getTimerCount()).toBe(0);
   click(el);
   expect(seen).toEqual([ false ]);
});
