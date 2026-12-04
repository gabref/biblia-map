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
