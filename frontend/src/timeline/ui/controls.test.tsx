import { useState } from 'react';
import { expect, it, vi } from 'vitest';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { PeriodStrip } from './PeriodStrip';
import { Disclosure } from './Disclosure';
import { ZoneHandles, useZoneWidths } from './ZoneHandles';
import { useHoverCard } from './HoverCard';
import { useYearLine } from './yearLine';
import { ChartTable } from './ChartTable';
import { fixtureEras } from '../__fixtures__';
import { buildPeriodSegments, segmentWindow } from '../scale/periods';

const segs = buildPeriodSegments(fixtureEras, 'en');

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
it('keeps secondary lists closed by default', () => {
   render(<Disclosure label="Who speaks of it">list</Disclosure>);
   expect(screen.getByRole('button', { name: 'Who speaks of it' })).toHaveAttribute('aria-expanded', 'false');
   expect(screen.queryByText('list')).toBeNull();
});
it('closes the hover card on click', () => {
   const { result } = renderHook(() => useHoverCard<string>());
   act(() => result.current.enter('a', 1, 2)); expect(result.current.card).not.toBeNull();
   act(() => result.current.click()); expect(result.current.card).toBeNull();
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

it.each([ 'pointer', 'keyboard' ])('keeps the moved grip of a wide window visible for %s resizing', (input) => {
   const width = 120;
   const measure = vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(width);
   function Strip() {
      const [range, setRange] = useState<[number, number] | null>([ -3800, -600 ]);
      return <PeriodStrip segments={segs} window={range} onWindow={setRange} />;
   }
   try {
      render(<Strip />);
      const [start, end] = screen.getAllByRole('slider');
      const box = end.parentElement!.parentElement!;
      for (const [grip, delta] of [[end, 8], [start, -8]] as const) {
         const before = grip.getAttribute('aria-valuenow');
         box.scrollLeft = Math.max(0, parseFloat(grip.style.left) - width / 2);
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
      measure.mockRestore();
   }
});

it('keeps the end visible when resizing to the full extent, then resets scrolling with All', () => {
   const measure = vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(120);
   function Strip() {
      const [range, setRange] = useState<[number, number] | null>([ -4025, 2000 ]);
      return <PeriodStrip segments={[ ...segs, modern ]} window={range} onWindow={setRange} />;
   }
   try {
      render(<Strip />);
      const end = screen.getByRole('slider', { name: 'End of the window' });
      const box = end.parentElement!.parentElement!;
      fireEvent.keyDown(end, { key: 'ArrowRight' });
      expect(end).toHaveAttribute('aria-valuenow', '2050');
      expect(Math.round(parseFloat(end.style.left) + 10 - box.scrollLeft)).toBe(120);
      fireEvent.click(screen.getByRole('button', { name: 'All' }));
      expect(box.scrollLeft).toBe(0);
   } finally {
      measure.mockRestore();
   }
});
