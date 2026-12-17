import { createRef, useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, render, renderHook, screen } from '@testing-library/react';
import { setLocale, useT } from '../../i18n';
import { ChartScroll, useChartLaneLabel, drawnWidth, useChartScroll, useDrawnWidth, type ChartScrollApi, type ChartScrollScale } from './ChartScroll';
import { useLiveWindow } from './liveWindow';
import { PeriodStrip } from './PeriodStrip';
import { usePinchWindow, useWindowGesture } from './useWindowGesture';

const W = 1000;
// viewBox: a 100-unit gutter, the main zone 100..900 for the window, a future zone from 900.
function linear([ lo, hi ]: [ number, number ]): ChartScrollScale {
   const k = 800 / (hi - lo);
   return {
      mainStart: 100, mainEnd: 900,
      x: v => 100 + (v - lo) * k,
      invert: x => x < 100 || x > 900 ? null : lo + (x - 100) / k,
   };
}
function mediaQuery(narrow: boolean) {
   vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(width < 900px)' ? narrow : false, media: query,
      addEventListener: () => undefined, removeEventListener: () => undefined,
   }));
}
function size(el: HTMLElement, { client, scroll, rect }: { client?: number; scroll?: number; rect?: DOMRect }) {
   if (client !== undefined) Object.defineProperty(el, 'clientWidth', { configurable: true, value: client });
   if (scroll !== undefined) Object.defineProperty(el, 'scrollWidth', { configurable: true, value: scroll });
   if (rect) vi.spyOn(el, 'getBoundingClientRect').mockReturnValue(rect);
}
const frame = () => act(() => new Promise<void>(resolve => requestAnimationFrame(() => resolve())));

beforeEach(() => mediaQuery(true));
afterEach(() => vi.unstubAllGlobals());

it.each(['mouse', 'pen', 'touch'])('previews %s pan samples in the strip without rendering or committing the chart', async pointerType => {
   mediaQuery(false);
   const onWindow = vi.fn();
   const renderChart = vi.fn();
   function Chart() {
      renderChart();
      const chart = useChartScroll();
      const liveWindow = useLiveWindow();
      const win: [number, number] = [200, 600];
      const scale = linear(win);
      useWindowGesture(chart, { scale, width: W, window: win, bounds: [0, 1000], liveWindow, onWindow }, false);
      return <>
         <PeriodStrip window={win} liveWindow={liveWindow} onWindow={onWindow}
            segments={[{ lo: 0, hi: 1000, title: 'Period', label: 'Period', gap: false }]} />
         <ChartScroll ref={chart.api} width={W} label="Chart" scale={scale} window={win}><svg /></ChartScroll>
      </>;
   }
   const { container } = render(<Chart />);
   const host = container.querySelector<HTMLElement>('.tl-chart-host')!;
   size(host, { rect: new DOMRect(0, 0, W, 400) });
   const startGrip = container.querySelector('.tl-period-grip[data-edge="start"]');
   const pointer = (target: EventTarget, type: string, clientX: number) => target.dispatchEvent(
      new PointerEvent(type, { bubbles: true, button: 0, pointerId: 1, pointerType, clientX }));

   act(() => {
      pointer(host, 'pointerdown', 100);
      pointer(window, 'pointermove', 200);
      pointer(window, 'pointermove', 300);
   });
   expect(host).toHaveAttribute('data-window-drag');
   expect(startGrip).toHaveAttribute('aria-valuenow', '200');
   await frame();
   expect(startGrip).toHaveAttribute('aria-valuenow', '100');
   expect(renderChart).toHaveBeenCalledTimes(1);
   expect(onWindow).not.toHaveBeenCalled();

   act(() => {
      pointer(window, 'pointermove', 340);
      pointer(window, 'pointerup', 340);
   });
   expect(onWindow).toHaveBeenCalledExactlyOnceWith([80, 480], 'pan');
   await frame();
   // This harness holds the committed prop fixed. No queued preview survives release.
   expect(startGrip).toHaveAttribute('aria-valuenow', '200');
});

it('is a focusable, named scroll region at natural width when narrow, and a plain wrapper from 900px', () => {
   const { unmount } = render(<ChartScroll width={W} label="Main chart" scale={linear([ 0, 800 ])} window={[ 0, 800 ]}><svg /></ChartScroll>);
   const region = screen.getByRole('region', { name: 'Main chart: scroll sideways to see more' });
   expect(region).toHaveAttribute('tabindex', '0');
   expect(region.firstElementChild).toHaveStyle({ width: '1000px' });
   unmount();
   mediaQuery(false);
   render(<ChartScroll width={W} label="Main chart" scale={linear([ 0, 800 ])} window={[ 0, 800 ]}><svg /></ChartScroll>);
   expect(screen.queryByRole('region')).toBeNull();
   expect(document.querySelector('.tl-chart-scroll')).not.toHaveAttribute('tabindex');
   expect(document.querySelector('.tl-chart-host')).not.toHaveAttribute('style');
});

it('scrolls at natural width on a touch tablet too, where a scaled-down chart would print text under 11px (final audit I-5)', () => {
   vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(pointer: coarse) and (width < 1130px)', media: query,
      addEventListener: () => undefined, removeEventListener: () => undefined,
   }));
   const api = createRef<ChartScrollApi>();
   render(<ChartScroll ref={api} width={W} label="Main chart" scale={linear([ 0, 800 ])} window={[ 0, 800 ]}><svg /></ChartScroll>);
   expect(screen.getByRole('region', { name: 'Main chart: scroll sideways to see more' })).toHaveAttribute('data-scroll');
   const scroller = api.current!.scroller!;
   size(scroller, { client: 300, scroll: 1000 });
   scroller.scrollLeft = 200;
   expect(api.current!.view()).toEqual([ 200, 500 ]);
});

it('anchor(year, offset) puts the year at the offset: scrollLeft = x(year) * hostWidth / W - offset, clamped', () => {
   const api = createRef<ChartScrollApi>();
   render(<ChartScroll ref={api} width={W} label="Chart" scale={linear([ 0, 800 ])} window={[ 0, 800 ]}><svg /></ChartScroll>);
   const scroller = api.current!.scroller!;
   size(scroller, { client: 300, scroll: 2000 });
   size(api.current!.host!, { rect: new DOMRect(0, 0, 2000, 400) });
   act(() => api.current!.anchor(400, 120));
   expect(scroller.scrollLeft).toBe((100 + 400) * 2 - 120);
   act(() => api.current!.anchor(800, 0));
   expect(scroller.scrollLeft).toBe(2000 - 300);
   act(() => api.current!.reveal(500));
   expect(scroller.scrollLeft).toBe(500 * 2 - 150);
});

it('keeps the year under the fingers and previews the pinch in the strip before committing', () => {
   const zooms: [ number, number ][] = [];
   const onCommit = vi.fn();
   function Chart() {
      const chart = useChartScroll();
      const liveWindow = useLiveWindow();
      const [ win, setWin ] = useState<[ number, number ]>([ 0, 800 ]);
      const pinchPreview = usePinchWindow(win);
      const preview = pinchPreview.window ?? win;
      const scale = linear(preview);
      useWindowGesture(chart, { scale, width: W, window: win, bounds: [0, 1000], liveWindow, pinchPreview, onWindow: next => {
         onCommit(next);
         if (next) setWin(next);
      }, zoomRange(_from, factor, year) {
         zooms.push([ factor, year ]);
         const half = (win[1] - win[0]) / factor / 2;
         return [ year - half, year + half ];
      } }, true);
      return <>
         <PeriodStrip window={win} liveWindow={liveWindow} onWindow={onCommit}
            segments={[{ lo: 0, hi: 1000, title: 'Period', label: 'Period', gap: false }]} />
         <ChartScroll ref={chart.api} width={W} label="Chart" scale={scale} window={preview}><svg /></ChartScroll>
      </>;
   }
   render(<Chart />);
   const scroller = document.querySelector<HTMLElement>('.tl-chart-scroll')!, host = scroller.firstElementChild as HTMLElement;
   size(scroller, { client: 300, scroll: W });
   scroller.scrollLeft = 200;
   size(host, { rect: new DOMRect(-200, 0, W, 400) });
   function touch(type: string, xs: number[]) {
      const e = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(e, 'touches', { value: xs.map(clientX => ({ clientX, clientY: 0 })) });
      act(() => { host.dispatchEvent(e); });
   }
   // Midpoint at client x 150: host x 350, viewBox x 350 = year 250, 150px from the scroller's edge.
   touch('touchstart', [ 100, 200 ]);
   touch('touchmove', [ 50, 250 ]);
   expect(zooms).toEqual([ [ 2, 250 ] ]);
   expect(host).not.toHaveAttribute('data-window-drag'); // Pinch repaints at its real scale.
   expect(scroller.scrollLeft).toBe(linear([50, 450]).x(250)! - 150);
   const startGrip = document.querySelector('.tl-period-grip[data-edge="start"]');
   expect(startGrip).toHaveAttribute('aria-valuenow', '50');
   expect(onCommit).not.toHaveBeenCalled();
   touch('touchend', [ 50 ]);
   expect(onCommit).toHaveBeenCalledExactlyOnceWith([50, 450]);
   expect(startGrip).toHaveAttribute('aria-valuenow', '50');
   const year = 250, offset = 150;
   const after = linear([ 50, 450 ]);
   expect(scroller.scrollLeft).toBe(after.x(year)! - offset);
});

it('reports the visible range, falling back to the window where invert returns null', async () => {
   const onVisible = vi.fn();
   const api = createRef<ChartScrollApi>();
   render(<ChartScroll ref={api} width={W} label="Chart" scale={linear([ 0, 800 ])} window={[ 0, 800 ]} onVisible={onVisible}><svg /></ChartScroll>);
   const scroller = api.current!.scroller!;
   size(scroller, { client: 300, scroll: W });
   scroller.scrollLeft = 0;
   scroller.dispatchEvent(new Event('scroll'));
   await frame();
   expect(onVisible).toHaveBeenLastCalledWith([ 0, 200 ]); // left edge in the gutter: the window's start
   expect(scroller.dataset).toMatchObject({ overflowStart: 'false', overflowEnd: 'true' });
   scroller.scrollLeft = 700;
   scroller.dispatchEvent(new Event('scroll'));
   await frame();
   expect(onVisible).toHaveBeenLastCalledWith([ 600, 800 ]); // right edge in the future zone: the window's end
   expect(scroller.dataset).toMatchObject({ overflowStart: 'true', overflowEnd: 'false' });
});

it('resets the scroll to the start when the window changes', () => {
   const props = { width: W, label: 'Chart', scale: linear([ 0, 800 ]), children: <svg /> };
   const { rerender } = render(<ChartScroll {...props} window={[ 0, 800 ]} />);
   const scroller = document.querySelector<HTMLElement>('.tl-chart-scroll')!;
   scroller.scrollLeft = 300;
   rerender(<ChartScroll {...props} window={[ 0, 800 ]} scale={linear([ 0, 800 ])} />);
   expect(scroller.scrollLeft).toBe(300);
   rerender(<ChartScroll {...props} window={[ 100, 500 ]} scale={linear([ 100, 500 ])} />);
   expect(scroller.scrollLeft).toBe(0);
});

it('draws at the box\'s width (in 8px steps) where the box is narrower than the natural width, so a unit prints as a pixel', () => {
   expect(drawnWidth(1000, 1128, false)).toBe(1000);
   expect(drawnWidth(1003, 1128, false)).toBe(1000);
   // Wide screens, scroll mode and an unmeasured box keep the natural width.
   expect(drawnWidth(1400, 1128, false)).toBe(1128);
   expect(drawnWidth(700, 1128, true)).toBe(1128);
   expect(drawnWidth(0, 1128, false)).toBe(1128);
});

it('enforces a safe layout floor for fixed chart gutters in tiny boxes', () => {
   for (const natural of [1100, 1110, 1128]) {
      expect(drawnWidth(1, natural, false)).toBeGreaterThanOrEqual(natural * 0.6);
      expect(drawnWidth(1, natural, true)).toBe(natural);
   }
});

it('remeasures the fan viewport on window resize when ResizeObserver is unavailable', () => {
   vi.stubGlobal('ResizeObserver', undefined);
   const box = document.createElement('div');
   size(box, { client: 390 });
   const { result } = renderHook(() => useDrawnWidth(() => box, 1100, true));
   expect(result.current).toEqual({ width: 1100, box: 390 });
   size(box, { client: 844 });
   act(() => { window.dispatchEvent(new Event('resize')); });
   expect(result.current).toEqual({ width: 1100, box: 844 });
});

it('coalesces resize notifications in a frame and catches the last sub-step change after settling', () => {
   mediaQuery(false);
   vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
   try {
      let clientWidth = 1000;
      let notify: () => void = () => undefined;
      let frame: FrameRequestCallback | undefined;
      const raf = vi.fn((cb: FrameRequestCallback) => { frame = cb; return 1; });
      const disconnect = vi.fn();
      vi.stubGlobal('requestAnimationFrame', raf);
      vi.stubGlobal('cancelAnimationFrame', vi.fn());
      vi.stubGlobal('ResizeObserver', class {
         constructor(callback: () => void) { notify = callback; }
         observe() {}
         disconnect = disconnect;
      });
      const box = { get clientWidth() { return clientWidth; } } as HTMLElement;
      function Drawing() {
         const { width, box: measured } = useDrawnWidth(() => box, 1128);
         return <output>{width}/{measured}</output>;
      }
      const { unmount } = render(<Drawing />);
      const readout = screen.getByRole('status');
      expect(readout).toHaveTextContent('1000/1000');
      clientWidth = 990;
      notify();
      clientWidth = 980;
      notify();
      expect(raf).toHaveBeenCalledTimes(1);
      expect(readout).toHaveTextContent('1000/1000');
      act(() => frame?.(0));
      expect(readout).toHaveTextContent('976/980');
      clientWidth = 984;
      notify();
      act(() => frame?.(16));
      expect(readout).toHaveTextContent('976/980');
      act(() => vi.advanceTimersByTime(150));
      expect(readout).toHaveTextContent('984/984');
      unmount();
      expect(disconnect).toHaveBeenCalledOnce();
   } finally {
      vi.useRealTimers();
   }
});

it.each([
   ['en', 'Bible events · 18 of 29', 'People · 19 of 34'],
   ['it', 'Eventi biblici · 18 di 29', 'Personaggi · 19 di 34'],
] as const)('reports counts for trimmed Bible events and People in %s', (locale, events, people) => {
   const { result } = renderHook(() => {
      const t = useT(), label = useChartLaneLabel();
      return {
         events: label(t('timeline.main.pill.events'), 18, 29),
         people: label(t('timeline.main.pill.people'), 19, 34),
         untrimmed: label(t('timeline.main.pill.people'), 34, 34),
      };
   });
   act(() => setLocale(locale));
   expect(result.current.events.text).toBe(events);
   expect(result.current.events.description).toContain(events);
   expect(result.current.people.text).toBe(people);
   expect(result.current.people.description).toContain(people);
   expect(result.current.untrimmed).toEqual({ text: people.split(' · ')[0], description: '' });
   act(() => setLocale('en'));
});
