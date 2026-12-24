import { useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { gripReach, PeriodStrip } from './PeriodStrip';
import { Disclosure } from './Disclosure';
import { ZoneHandles, useZoneWidths } from './ZoneHandles';
import { markAnchor, useChartCard } from './ChartCard';
import { useYearLine } from './yearLine';
import { YEAR_FLAG_HIT_CLASS, YearFlag, YearReadout } from './YearFlag';
import { ChartTable } from './ChartTable';
import { fixtureAxis, fixtureEras } from '../__fixtures__';
import { buildPeriodSegments, laterSegments, segmentWindow } from '../scale/periods';

const segs = buildPeriodSegments(fixtureEras, 'en');

function observePeriodBox() {
   let callback: ResizeObserverCallback;
   const observer = {
      observe: vi.fn<(target: Element) => void>(),
      disconnect: vi.fn(),
      unobserve: vi.fn(),
   };
   vi.stubGlobal('ResizeObserver', class {
      constructor(notify: ResizeObserverCallback) {
         callback = notify;
         return observer;
      }
   });
   return {
      observer,
      resize: (width: number, afterDelivery?: () => void) => act(() => {
         callback([ {
            target: observer.observe.mock.calls[0][0],
            contentRect: { width },
         } as ResizeObserverEntry ], observer);
         afterDelivery?.();
      }),
   };
}

it('sizes the track from observer entries without reading or scrolling the box on mount', () => {
   const { observer, resize } = observePeriodBox();
   const clientWidth = vi.spyOn(Element.prototype, 'clientWidth', 'get');
   const scrollRead = vi.spyOn(Element.prototype, 'scrollLeft', 'get');
   const scrollWrite = vi.spyOn(Element.prototype, 'scrollLeft', 'set');
   try {
      const { container, unmount } = render(
         <PeriodStrip segments={segs} window={null} onWindow={vi.fn()} visible={[ segs[0].lo, segs[0].hi ]} />,
      );
      expect(observer.observe).toHaveBeenCalledWith(container.querySelector('.tl-period-box'));
      const track = container.querySelector<HTMLElement>('.tl-period-track')!;
      resize(0);
      resize(600, () => {
         // The initial usable width is committed before the callback returns.
         expect(parseFloat(track.style.width)).toBeCloseTo(600);
      });
      resize(740.4);
      expect(parseFloat(track.style.width)).toBeCloseTo(740);
      expect(clientWidth).not.toHaveBeenCalled();
      expect(scrollRead).not.toHaveBeenCalled();
      expect(scrollWrite).not.toHaveBeenCalled();
      unmount();
      expect(observer.disconnect).toHaveBeenCalledOnce();
   } finally {
      clientWidth.mockRestore();
      scrollRead.mockRestore();
      scrollWrite.mockRestore();
   }
});

it.each([ true, false ])('corrects the initial scroll once the width is known (observer: %s)', withObserver => {
   const resize = withObserver ? observePeriodBox().resize : undefined;
   vi.useFakeTimers();
   if (!withObserver) vi.stubGlobal('ResizeObserver', undefined);
   const clientWidth = vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(40);
   const scrollWrite = vi.spyOn(Element.prototype, 'scrollLeft', 'set');
   const segments = [ { lo: -1000, hi: 0, title: 'Era', label: 'Era', gap: false } ];
   try {
      render(<PeriodStrip segments={segments} window={[ -100, 0 ]} onWindow={vi.fn()} />);
      expect(clientWidth).not.toHaveBeenCalled();
      expect(scrollWrite).not.toHaveBeenCalled();
      if (resize) {
         resize(40);
      } else {
         act(() => vi.advanceTimersToNextFrame());
         expect(clientWidth).not.toHaveBeenCalled();
         act(() => vi.advanceTimersToNextFrame());
      }
      expect(clientWidth).toHaveBeenCalledTimes(withObserver ? 0 : 1);
      expect(scrollWrite).toHaveBeenCalledExactlyOnceWith(46);
   } finally {
      clientWidth.mockRestore();
      scrollWrite.mockRestore();
      vi.useRealTimers();
   }
});

it('snaps the window to a clicked period and resets with All', async () => {
   const onWindow = vi.fn();
   render(<PeriodStrip segments={segs} window={null} onWindow={onWindow} />);
   fireEvent.click(screen.getByRole('button', { name: /Divided kingdom/ }));
   expect(onWindow).toHaveBeenLastCalledWith(segmentWindow(segs[2]));
   fireEvent.click(screen.getByRole('button', { name: 'All' }));
   expect(onWindow).toHaveBeenLastCalledWith(null);
});
it('moves the window edges with the keyboard', async () => {
   const onWindow = vi.fn();
   render(<PeriodStrip segments={segs} window={[ -1000, -500 ]} onWindow={onWindow} />);
   const start = screen.getByRole('slider', { name: 'Start of the window' });
   expect(start).toHaveAttribute('aria-valuenow', '-1000');
   fireEvent.keyDown(start, { key: 'ArrowRight' });
   expect(onWindow).toHaveBeenLastCalledWith([ -975, -500 ]);
});
it.each([ 'keyboard', 'pointer' ])('keeps a full-axis %s resize explicit until All is pressed', (input) => {
   const onWindow = vi.fn();
   const segments = [ { lo: -4025, hi: 2050, title: 'Era', label: 'Era', gap: false } ];
   render(<PeriodStrip segments={segments} window={[ -4000, 2050 ]} onWindow={onWindow} />);
   const start = screen.getByRole('slider', { name: 'Start of the window' });
   if (input === 'keyboard') fireEvent.keyDown(start, { key: 'ArrowLeft' });
   else {
      Object.defineProperty(start, 'setPointerCapture', { value: vi.fn() });
      fireEvent.pointerDown(start, { clientX: 40, pointerId: 1, button: 0 });
      fireEvent.pointerMove(start, { clientX: 0, pointerId: 1 });
   }
   expect(onWindow).toHaveBeenLastCalledWith([ -4025, 2050 ]);
   fireEvent.click(screen.getByRole('button', { name: 'All' }));
   expect(onWindow).toHaveBeenLastCalledWith(null);
});
it('keeps full-axis segment selection and panning explicit', () => {
   const onWindow = vi.fn();
   const segments = [ { lo: -4025, hi: 104, title: 'Era', label: 'Era', gap: false } ];
   render(<PeriodStrip segments={segments} window={[ -4025, 104 ]} onWindow={onWindow} />);
   const body = screen.getByRole('button', { name: /Window: drag/ });
   fireEvent.click(screen.getByRole('button', { name: /Era/ }));
   fireEvent.click(body);
   fireEvent.keyDown(body, { key: 'Home' });
   fireEvent.keyDown(body, { key: 'End' });
   Object.defineProperty(body, 'setPointerCapture', { value: vi.fn() });
   fireEvent.pointerDown(body, { clientX: 40, pointerId: 1, button: 0 });
   fireEvent.pointerMove(body, { clientX: 30, pointerId: 1 });
   expect(onWindow.mock.calls).toEqual(Array(5).fill([ [ -4025, 104 ] ]));
});
it('closes a zone below its snap width and reopens it with Enter', () => {
   const onChange = vi.fn();
   const spec = { zone: 'modern' as const, x: 764, width: 160, min: 44, max: 340, def: 160, snap: 26 };
   function handles(width: number) {
      return <svg><ZoneHandles handles={[ { ...spec, width } ]} viewWidth={1128} top={246} bottom={414}
         height={480} onChange={onChange} /></svg>;
   }
   const { rerender } = render(handles(160));
   const handle = screen.getByRole('separator');
   Object.defineProperty(handle, 'setPointerCapture', { value: vi.fn() });
   fireEvent.pointerDown(handle, { clientX: 764, pointerId: 1, button: 0 });
   fireEvent.pointerMove(handle, { clientX: 900, pointerId: 1 });
   expect(onChange).toHaveBeenLastCalledWith('modern', 0);
   rerender(handles(0));
   fireEvent.keyDown(handle, { key: 'Enter' });
   expect(onChange).toHaveBeenLastCalledWith('modern', 160);
});
it('opens the whole of a zone that is pulled well past its widest, once', () => {
   const onChange = vi.fn(), onPast = vi.fn();
   render(<svg><ZoneHandles handles={[ { zone: 'gap', x: 764, width: 52, min: 44, max: 100, def: 52, snap: 26, onPast } ]} viewWidth={1128} top={246} bottom={414}
      height={480} onChange={onChange} /></svg>);
   const handle = screen.getByRole('separator');
   Object.defineProperty(handle, 'setPointerCapture', { value: vi.fn() });
   fireEvent.pointerDown(handle, { clientX: 764, pointerId: 1, button: 0 });
   fireEvent.pointerMove(handle, { clientX: 680, pointerId: 1 });
   expect(onChange).toHaveBeenLastCalledWith('gap', 100);
   expect(onPast).not.toHaveBeenCalled();
   fireEvent.pointerMove(handle, { clientX: 660, pointerId: 1 });
   fireEvent.pointerMove(handle, { clientX: 640, pointerId: 1 });
   expect(onPast).toHaveBeenCalledTimes(1);
   // Closed again, it is as wide as the reader had it.
   expect(onChange.mock.calls).toEqual([ [ 'gap', 100 ], [ 'gap', 52 ] ]);
});
it('keeps secondary lists closed by default', () => {
   render(<Disclosure label="Who speaks of it">list</Disclosure>);
   expect(screen.getByRole('button', { name: 'Who speaks of it' })).toHaveAttribute('aria-expanded', 'false');
   expect(screen.queryByText('list')).toBeNull();
});
it('reports a hover or focus on a disclosure before it opens, to warm up its content', () => {
   const onIntent = vi.fn();
   render(<Disclosure label="Pick" onIntent={onIntent}>list</Disclosure>);
   const toggle = screen.getByRole('button', { name: 'Pick' });
   fireEvent.pointerEnter(toggle);
   fireEvent.focus(toggle);
   expect(onIntent).toHaveBeenCalledTimes(2);
   expect(screen.queryByText('list')).toBeNull();
});
it('closes the chart card without changing its anchor', () => {
   const { result } = renderHook(() => useChartCard<string>(null, () => true));
   const anchor = markAnchor(document.createElement('button'));
   act(() => result.current.open('a', anchor));
   expect(result.current.card).toMatchObject({ item: 'a', anchor });
   act(() => result.current.close());
   expect(result.current.card).toBeNull();
});

it('restores zone widths and reserves the main minimum', () => {
   const { result } = renderHook(() => useZoneWidths({ modern: 160, gap: 52, future: 140 }, { total: 700, mainMin: 300 }));
   act(() => result.current.set('modern', 500));
   expect(result.current.widths.modern).toBe(208);
   act(() => result.current.onlyBible());
   expect(result.current.widths).toEqual({ modern: 0, gap: 0, future: 0 });
   act(() => result.current.showAll());
   expect(result.current.widths).toEqual({ modern: 208, gap: 52, future: 140 });
});

it('only formats factory rows while the chart table is open', () => {
   const columns = [{ key: 'name', label: 'Name' }];
   const initial = vi.fn(() => [{ name: 'Before zoom' }]);
   const zoomed = vi.fn(() => [{ name: 'After zoom' }]);
   const { rerender } = render(<ChartTable caption="Years" rows={initial} columns={columns} />);
   rerender(<ChartTable caption="Years" rows={zoomed} columns={columns} />);
   expect(initial).not.toHaveBeenCalled();
   expect(zoomed).not.toHaveBeenCalled();
   fireEvent.click(screen.getByRole('button', { name: 'Show as a table' }));
   expect(screen.getByRole('table')).toHaveTextContent('After zoom');
   expect(zoomed).toHaveBeenCalledTimes(1);
});

it('windows large tables inside the disclosure', () => {
   const rows = Array.from({ length: 300 }, (_, i) => ({ name: String(i) }));
   render(<ChartTable rows={rows} columns={[ { key: 'name', label: 'Name' } ]} caption="Years" />);
   fireEvent.click(screen.getByRole('button'));
   expect(screen.getByRole('table', { name: 'Years' })).toBeVisible();
   expect(screen.getAllByRole('row').length).toBeLessThan(40);
});

it('keeps a pinned year on leave and releases it on the next click', () => {
   const { result } = renderHook(() => useYearLine({ enabled: true, yearAt: x => Math.round(x) }));
   act(() => result.current.onMove(1));
   expect(result.current.year).toBe(1);
   act(() => result.current.onClick(2));
   act(() => { result.current.onMove(3); result.current.onLeave(); });
   expect(result.current).toMatchObject({ year: 2, pinned: true });
   act(() => result.current.onClick(3));
   expect(result.current).toMatchObject({ year: 3, pinned: false });
});
it('holds a drag at the end of the Bible’s time until it is pulled well beyond, and a step of the keyboard once', () => {
   const { resize } = observePeriodBox();
   const onWindow = vi.fn(), all = [ ...segs, ...laterSegments(fixtureAxis, 'en') ];
   const strip = (window: [ number, number ]) => <PeriodStrip segments={all} window={window} onWindow={onWindow} />;
   try {
      const { rerender } = render(strip([ -400, 0 ]));
      resize(segs.length * 100);
      const end = screen.getByRole('slider', { name: 'End of the window' }), body = screen.getByRole('button', { name: /Window: drag/ });
      const at = parseFloat(end.style.left) + 10;
      function pull(el: HTMLElement, to: number): [ number, number ] {
         Object.defineProperty(el, 'setPointerCapture', { value: vi.fn(), configurable: true });
         fireEvent.pointerDown(el, { clientX: at, pointerId: 1, button: 0 });
         fireEvent.pointerMove(el, { clientX: to, pointerId: 1 });
         fireEvent.lostPointerCapture(el);
         return onWindow.mock.lastCall![0];
      }
      // The box shows the Bible's time, which ends at its edge.
      const edge = segs.length * 100;
      expect(pull(end, edge + 20)).toEqual([ -400, 100 ]);
      // The whole window too: it stops there, then goes on from well beyond.
      const ends = Array.from({ length: 30 }, (_, i) => pull(body, at + 2 * i)[1]);
      expect(ends.filter(year => year === 100).length).toBeGreaterThan(2);
      expect(ends.at(-1)).toBeGreaterThan(180);
      expect(ends.filter(year => year > 100 && year < 180)).toEqual([]);
      expect(pull(end, edge + 40)[1]).toBeGreaterThan(200);
      fireEvent.keyDown(end, { key: 'PageDown' });
      expect(onWindow.mock.lastCall![0][1]).toBeLessThan(0);
      fireEvent.keyDown(end, { key: 'PageUp' });
      expect(onWindow).toHaveBeenLastCalledWith([ -400, 104 ]);
      rerender(strip([ -400, 104 ]));
      fireEvent.keyDown(end, { key: 'PageUp' });
      expect(onWindow).toHaveBeenLastCalledWith([ -400, 354 ]);
      // From its very end a small pull to the right moves nothing, neither the window nor its edge.
      onWindow.mockClear();
      expect(pull(end, at + 10)).toEqual([ -400, 104 ]);
      expect(pull(body, at + 10)).toEqual([ -400, 104 ]);
      // "End" makes the same two steps.
      rerender(strip([ -400, 0 ]));
      fireEvent.keyDown(body, { key: 'End' });
      expect(onWindow).toHaveBeenLastCalledWith([ -296, 104 ]);
      rerender(strip([ -296, 104 ]));
      fireEvent.keyDown(body, { key: 'End' });
      expect(onWindow).toHaveBeenLastCalledWith([ 1650, 2050 ]);
   } finally {
      vi.unstubAllGlobals();
   }
});
it('keeps a period window inside the axis when dragging beyond its edge', () => {
   const onWindow = vi.fn();
   render(<PeriodStrip segments={segs} window={[ -1000, -500 ]} onWindow={onWindow} />);
   const body = screen.getByRole('button', { name: /Window: drag/ });
   Object.defineProperty(body, 'setPointerCapture', { value: vi.fn() });
   fireEvent.pointerDown(body, { clientX: 20, pointerId: 1, button: 0 });
   fireEvent.pointerMove(body, { clientX: 2000, pointerId: 1 });
   expect(onWindow).toHaveBeenLastCalledWith([ -396, 104 ]);
});

it('reopens a virtual table at its first visible row', () => {
   const rows = Array.from({ length: 300 }, (_, i) => ({ name: 'row-' + i }));
   render(<ChartTable rows={rows} columns={[ { key: 'name', label: 'Name' } ]} caption="Years" />);
   const toggle = screen.getByRole('button');
   fireEvent.click(toggle);
   fireEvent.scroll(screen.getByRole('region'), { target: { scrollTop: 3200 } });
   expect(screen.queryByText('row-0')).toBeNull();
   fireEvent.click(toggle);
   fireEvent.click(toggle);
   expect(screen.getByText('row-0')).toBeVisible();
});

const modern = { lo: 1850, hi: 2050, title: 'Modern', label: 'Modern', gap: false };
it('pads a modern segment inside the extended Regions bounds', () => {
   expect(segmentWindow(modern, [ -4025, 2050 ])).toEqual([ 1838, 2050 ]);
});
it.each([ 'segment', 'overlay' ])('snaps a modern period through the %s button', (button) => {
   const onWindow = vi.fn();
   render(<PeriodStrip segments={[ ...segs, modern ]} window={[ 1850, 2050 ]} onWindow={onWindow} />);
   fireEvent.click(screen.getByRole('button', { name: button === 'segment' ? /Modern/ : /Window: drag/ }));
   expect(onWindow).toHaveBeenLastCalledWith([ 1838, 2050 ]);
});

it('covers allRange in the "All" state, and every segment without it (R2-14)', () => {
   const all = [ ...segs, modern ];
   const visibleNames = () => screen.getAllByRole('button').filter(b => b.classList.contains('tl-period-segment'))
      .filter(b => b.dataset.visible === 'true').map(b => b.textContent);
   const { rerender } = render(<PeriodStrip segments={all} window={null} onWindow={vi.fn()} />);
   expect(visibleNames()).toHaveLength(all.length);
   rerender(<PeriodStrip segments={all} window={null} onWindow={vi.fn()} allRange={[ segs[0].lo, segs.at(-1)!.hi ]} />);
   expect(visibleNames()).toHaveLength(segs.length);
   expect(visibleNames().some(name => /Modern/.test(name ?? ''))).toBe(false);
   // A chosen window wins over allRange.
   rerender(<PeriodStrip segments={all} window={[ 1850, 2050 ]} onWindow={vi.fn()} allRange={[ segs[0].lo, segs.at(-1)!.hi ]} />);
   expect(visibleNames()).toEqual([ expect.stringMatching(/Modern/) ]);
});
it.each([ 'pointer', 'keyboard' ])('keeps the moved grip of a wide window visible for %s resizing', (input) => {
   const width = 120;
   const { resize } = observePeriodBox();
   function Strip() {
      const [range, setRange] = useState<[number, number] | null>([ -3800, -600 ]);
      return <PeriodStrip segments={segs} window={range} onWindow={setRange} />;
   }
   try {
      render(<Strip />);
      resize(width);
      const [start, end] = screen.getAllByRole('slider');
      const box = end.parentElement!.parentElement!;
      for (const [grip, delta] of [[end, 8], [start, -8]] as const) {
         const before = grip.getAttribute('aria-valuenow');
         box.scrollLeft = Math.max(0, parseFloat(grip.style.left) - width / 2);
         fireEvent.scroll(box);
         if (input === 'keyboard') fireEvent.keyDown(grip, { key: delta > 0 ? 'ArrowRight' : 'ArrowLeft' });
         else {
            Object.defineProperty(grip, 'setPointerCapture', { value: vi.fn() });
            fireEvent.pointerDown(grip, { clientX: 40, pointerId: 1, button: 0 });
            fireEvent.pointerMove(grip, { clientX: 40 + delta, pointerId: 1 });
            fireEvent.lostPointerCapture(grip);
         }
         expect(grip.getAttribute('aria-valuenow')).not.toBe(before);
         const offset = Math.round(parseFloat(grip.style.left) - box.scrollLeft);
         expect(offset).toBeGreaterThanOrEqual(0);
         expect(offset + 10).toBeLessThanOrEqual(width);
      }
   } finally {
      vi.unstubAllGlobals();
   }
});

it('keeps the end visible when resizing to the full extent, then resets scrolling with All', () => {
   const { resize } = observePeriodBox();
   function Strip() {
      const [range, setRange] = useState<[number, number] | null>([ -4025, 2000 ]);
      return <PeriodStrip segments={[ ...segs, modern ]} window={range} onWindow={setRange} />;
   }
   try {
      render(<Strip />);
      resize(120);
      const end = screen.getByRole('slider', { name: 'End of the window' });
      const box = end.parentElement!.parentElement!;
      fireEvent.keyDown(end, { key: 'ArrowRight' });
      expect(end).toHaveAttribute('aria-valuenow', '2050');
      expect(Math.round(parseFloat(end.style.left) + 10 - box.scrollLeft)).toBe(120);
      fireEvent.click(screen.getByRole('button', { name: 'All' }));
      expect(box.scrollLeft).toBe(0);
   } finally {
      vi.unstubAllGlobals();
   }
});

function pointerQuery(coarse: boolean) {
   vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(pointer: coarse)' ? coarse : false, media: query,
      addEventListener: () => undefined, removeEventListener: () => undefined,
   }));
}
afterEach(() => vi.unstubAllGlobals());

it('has no arrow buttons for coarse pointers, and touch wording on the periods', () => {
   pointerQuery(true);
   render(<PeriodStrip segments={segs} window={null} onWindow={vi.fn()} />);
   expect(screen.queryByRole('button', { name: 'Earlier periods' })).toBeNull();
   expect(screen.queryByRole('button', { name: 'Later periods' })).toBeNull();
   expect(screen.getByRole('button', { name: /Divided kingdom/ }).title).toMatch(/tap to show only this/);
   expect(screen.getByRole('button', { name: 'All' })).toBeVisible();
});
it('keeps the arrow buttons for a mouse', () => {
   pointerQuery(false);
   render(<PeriodStrip segments={segs} window={null} onWindow={vi.fn()} />);
   expect(screen.getByRole('button', { name: 'Earlier periods' })).toBeVisible();
});

it('gives the middle 16px of a 60px window to the window: the grips stop short of it, and it moves the window', () => {
   pointerQuery(true);
   expect(gripReach(200)).toBe(27);
   expect(gripReach(60)).toBe(22);
   expect(60 - 2 * gripReach(60)).toBe(16);
   expect(gripReach(10)).toBe(0);
   // One period over a 600px track: a 100-year window is 60px wide.
   const { resize } = observePeriodBox();
   try {
      const onWindow = vi.fn();
      const era = { lo: -1000, hi: 0, title: 'Era', label: 'Era', gap: false };
      render(<PeriodStrip segments={[ era ]} window={[ -600, -500 ]} onWindow={onWindow} />);
      resize(600);
      const body = screen.getByRole('button', { name: /Window: drag/ });
      expect(parseFloat(body.style.width)).toBeCloseTo(60);
      for (const grip of screen.getAllByRole('slider')) expect(grip.style.getPropertyValue('--grip-reach')).toBe('22px');
      Object.defineProperty(body, 'setPointerCapture', { value: vi.fn() });
      const centre = parseFloat(body.style.left) + 30;
      fireEvent.pointerDown(body, { clientX: centre, pointerId: 1, button: 0 });
      fireEvent.pointerMove(body, { clientX: centre + 30, pointerId: 1 });
      expect(onWindow).toHaveBeenLastCalledWith([ -550, -450 ]);
   } finally {
      vi.unstubAllGlobals();
   }
});

it('draws the chart\'s visible range inside the window and names it', () => {
   const { resize } = observePeriodBox();
   try {
      const era = { lo: -1000, hi: 0, title: 'Era', label: 'Era', gap: false };
      const { rerender } = render(<PeriodStrip segments={[ era ]} window={[ -800, -200 ]} onWindow={vi.fn()} visible={[ -700, -500 ]} />);
      resize(600);
      const band = document.querySelector<HTMLElement>('.tl-period-visible')!;
      expect(band).toHaveAttribute('aria-hidden', 'true');
      expect(parseFloat(band.style.left)).toBeCloseTo(180);
      expect(parseFloat(band.style.width)).toBeCloseTo(120);
      expect(screen.getByRole('group').getAttribute('aria-label')).toMatch(/In view: /);
      rerender(<PeriodStrip segments={[ era ]} window={[ -800, -200 ]} onWindow={vi.fn()} visible={[ -800, -200 ]} />);
      expect(document.querySelector('.tl-period-visible')).toBeNull();
      expect(screen.getByRole('group').getAttribute('aria-label')).not.toMatch(/In view/);
   } finally {
      vi.unstubAllGlobals();
   }
});

it('widens the zone handle hit rect only for coarse pointers and phones', () => {
   const spec = { zone: 'modern' as const, x: 764, width: 160, min: 44, max: 340, def: 160, snap: 26 };
   const handles = <svg><ZoneHandles handles={[ spec ]} viewWidth={1128} top={0} bottom={100} height={100} onChange={vi.fn()} /></svg>;
   pointerQuery(false);
   const { unmount } = render(handles);
   expect(screen.getByRole('separator').querySelector('rect')).toHaveAttribute('width', '14');
   unmount();
   pointerQuery(true);
   const { unmount: unmount2 } = render(handles);
   const hit = screen.getByRole('separator').querySelector('rect')!;
   expect(hit).toHaveAttribute('width', '44');
   expect(hit).toHaveAttribute('x', String(764 - 22));
   unmount2();
   // A phone (final phone audit M-2): the drawing is at its natural width, so 44 units are 44px.
   vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(width < 900px)', media: query,
      addEventListener: () => undefined, removeEventListener: () => undefined }));
   render(handles);
   expect(screen.getByRole('separator').querySelector('rect')).toHaveAttribute('width', '44');
});

it('draws a pinned year with the selection colour and a passing year with the accent', () => {
   const { container, rerender } = render(<svg><YearFlag x={100} year={-600} pinned viewWidth={1000} height={200} /></svg>);
   expect(container.querySelector('line')).toHaveAttribute('stroke', 'var(--select)');
   expect(container.querySelector('rect')).toHaveAttribute('fill', 'var(--select)');
   rerender(<svg><YearFlag x={100} year={-600} pinned={false} viewWidth={1000} height={200} /></svg>);
   expect(container.querySelector('line')).toHaveAttribute('stroke', 'var(--accent)');
});

it('gives the flag a 44 px drag handle only when it can be dragged', () => {
   const { container, rerender } = render(<svg><YearFlag x={300} year={-606} pinned viewWidth={1000} height={200} /></svg>);
   expect(container.querySelector(`.${YEAR_FLAG_HIT_CLASS}`)).toBeNull();
   rerender(<svg><YearFlag x={300} year={-606} pinned viewWidth={1000} height={200} onDrag={vi.fn()} /></svg>);
   const hit = container.querySelector(`.${YEAR_FLAG_HIT_CLASS}`)!;
   expect(Number(hit.getAttribute('width'))).toBeGreaterThanOrEqual(44);
   expect(hit).toHaveAttribute('height', '44');
   expect(Number(hit.getAttribute('x')) + Number(hit.getAttribute('width')) / 2).toBeCloseTo(300);
   expect(hit).toHaveAttribute('pointer-events', 'all');
});

it('drags the flag with one pointer, keeps the pan and the page scroll out of it, and lets a tap through', () => {
   const onDrag = vi.fn(), onClick = vi.fn(), hostDown = vi.fn();
   const { container } = render(<div ref={el => { el?.addEventListener('pointerdown', hostDown); }}>
      <svg onClick={onClick}><YearFlag x={300} year={-606} pinned viewWidth={1000} height={200} onDrag={onDrag} /></svg></div>);
   const hit = container.querySelector(`.${YEAR_FLAG_HIT_CLASS}`)!;
   fireEvent.pointerMove(hit, { clientX: 310, pointerId: 1 });
   expect(onDrag).not.toHaveBeenCalled();
   // A tap: no drag, the click reaches the chart (pin / release).
   fireEvent.pointerDown(hit, { clientX: 300, button: 0, pointerId: 1 });
   fireEvent.pointerMove(hit, { clientX: 302, pointerId: 1 });
   fireEvent.pointerUp(hit, { clientX: 302, pointerId: 1 });
   fireEvent.click(hit);
   expect(onDrag).not.toHaveBeenCalled();
   expect(onClick).toHaveBeenCalledTimes(1);
   expect(hostDown).not.toHaveBeenCalled();
   // A drag: touchmove is cancelled (no scroll), a second finger is ignored, the closing click is swallowed.
   fireEvent.pointerDown(hit, { clientX: 300, button: 0, pointerId: 2 });
   expect(fireEvent.touchMove(hit)).toBe(false);
   fireEvent.pointerMove(hit, { clientX: 320, pointerId: 2 });
   fireEvent.pointerDown(hit, { clientX: 500, button: 0, pointerId: 3 });
   fireEvent.pointerMove(hit, { clientX: 520, pointerId: 3 });
   fireEvent.pointerUp(hit, { clientX: 520, pointerId: 3 });
   fireEvent.pointerMove(hit, { clientX: 340, pointerId: 2 });
   fireEvent.pointerUp(hit, { clientX: 340, pointerId: 2 });
   fireEvent.pointerMove(hit, { clientX: 360, pointerId: 2 });
   expect(onDrag.mock.calls).toEqual([ [ 320 ], [ 340 ] ]);
   fireEvent.click(hit);
   expect(onClick).toHaveBeenCalledTimes(1);
   expect(fireEvent.touchMove(hit)).toBe(true);
});

it('pins the year line at a dragged year', () => {
   const { result } = renderHook(() => useYearLine({ enabled: true, yearAt: x => x }));
   act(() => result.current.pin(-606));
   expect(result.current).toMatchObject({ year: -606, pinned: true });
});

it('shows the year readout chip with the selection border when pinned', () => {
   const { container, rerender } = render(<YearReadout year={-606} />);
   const chip = container.querySelector('.tl-year-readout')!;
   expect(chip).toHaveTextContent('Year · 607 B.C.E.');
   expect(chip).toHaveClass('tl-lane-label');
   expect(chip).not.toHaveAttribute('data-pinned');
   rerender(<YearReadout year={-606} pinned style={{ marginTop: '2%' }} />);
   expect(container.querySelector('.tl-year-readout')).toHaveAttribute('data-pinned');
   expect(container.querySelector<HTMLElement>('.tl-year-readout')!.style.marginTop).toBe('2%');
   rerender(<YearReadout year={null} />);
   expect(container.querySelector('.tl-year-readout')).toBeNull();
});

it('marks the full-width window as "All" so the stylesheet can let hits through to the segments (e2e: elementFromPoint)', () => {
   pointerQuery(true);
   const { rerender } = render(<PeriodStrip segments={segs} window={null} onWindow={vi.fn()} />);
   const win = () => screen.getByRole('button', { name: /^Window: / });
   expect(win()).toHaveAttribute('data-all', 'true');
   rerender(<PeriodStrip segments={segs} window={[ -1000, -600 ]} onWindow={vi.fn()} />);
   expect(win()).toHaveAttribute('data-all', 'false');
});
