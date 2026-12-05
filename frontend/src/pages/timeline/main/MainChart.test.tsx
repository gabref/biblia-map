import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { readyStore, mockTimelineFetch } from '../../../timeline/__fixtures__/testing';
import { clearTimelineCache } from '../../../timeline/data/loader';
import { FIRST_FILES } from '../../../timeline/views';
import { MainChart, type MainChartProps } from './MainChart';
import { defaultWidths, mainLanes } from './mainLayout';

beforeEach(clearTimelineCache);
afterEach(() => vi.restoreAllMocks());
async function renderChart(overrides: Partial<MainChartProps> = {}) {
   const store = await readyStore('all', FIRST_FILES.main);
   const { requests } = mockTimelineFetch();
   const props: MainChartProps = { store, lanes: new Set(mainLanes), window: null, widths: defaultWidths,
      options: { allCurves: false, hideLow: false, arrowLabels: true, yearLine: false },
      pins: [], focus: 'jeremiah-25', target: null, onHover: vi.fn(), onPin: vi.fn(), onTarget: vi.fn(),
      onWindow: vi.fn(), onZone: vi.fn(), ...overrides };
   return { ...render(<MainChart {...props} />), props, requests };
}
it('draws seven dated chapters and sends independent pin and hover actions', async () => {
   const { container, props } = await renderChart();
   const marks = container.querySelectorAll('[data-chapter]');
   expect(marks).toHaveLength(7);
   expect(container.querySelector('[data-chapter="jeremiah-25"]')).toHaveAttribute('data-level', 'focus');
   fireEvent.mouseEnter(marks[0]);
   expect(props.onHover).toHaveBeenLastCalledWith('genesis-12');
   Array.from(marks).slice(0, 5).forEach(mark => fireEvent.click(mark));
   expect(props.onPin).toHaveBeenCalledTimes(5);
   expect(props.onTarget).not.toHaveBeenCalled();
});
it('selects and deselects an event and picks years or future on the axis', async () => {
   const { container, props, rerender } = await renderChart();
   const target = { kind: 'event' as const, id: 'fall-of-jerusalem' };
   fireEvent.click(screen.getByText('Fall of Jerusalem'));
   expect(props.onTarget).toHaveBeenLastCalledWith(target);
   rerender(<MainChart {...props} target={target} />);
   fireEvent.click(screen.getByText('Fall of Jerusalem'));
   expect(props.onTarget).toHaveBeenLastCalledWith(null);
   fireEvent.click(container.querySelector('[data-axis-hit]')!, { clientX: 400 });
   expect(props.onTarget).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'years' }));
   fireEvent.click(container.querySelector('[data-axis-hit]')!, { clientX: 1100 });
   expect(props.onTarget).toHaveBeenLastCalledWith({ kind: 'future' });
});
it('shows a dated hover card only until leave or click', async () => {
   await renderChart();
   const event = screen.getByText('Fall of Jerusalem');
   fireEvent.mouseEnter(event);
   expect(screen.getByRole('tooltip')).toHaveTextContent('607 B.C.E.');
   fireEvent.mouseLeave(event);
   expect(screen.queryByRole('tooltip')).toBeNull();
   fireEvent.mouseEnter(event);
   fireEvent.click(event);
   expect(screen.queryByRole('tooltip')).toBeNull();
});
it('labels a focused curve ending in a closed zone', async () => {
   await renderChart({ focus: 'daniel-2', widths: { ...defaultWidths, future: 0 } });
   expect(screen.getAllByText(/\(hidden\)$/).length).toBeGreaterThan(0);
});
it('loads both minor files on zoom and culls their marks again when zooming out', async () => {
   const { requests, props, rerender, container } = await renderChart();
   expect(requests).toEqual([]);
   rerender(<MainChart {...props} window={[-620, -560]} />);
   await waitFor(() => expect(requests).toContain('all/events-minor.json'));
   expect(requests).toContain('all/people-minor.json');
   expect(await screen.findByText('Jehoiachin released')).toBeInTheDocument();
   expect(container.querySelector('[data-chapter="genesis-12"]')).toBeNull();
   rerender(<MainChart {...props} />);
   expect(screen.queryByText('Jehoiachin released')).toBeNull();
});
it('provides a text alternative for every visible chapter including chapters without references', async () => {
   await renderChart();
   fireEvent.click(screen.getByRole('button', { name: 'Show as a table' }));
   expect(screen.getByRole('table')).toHaveTextContent('Jeremiah 25');
   expect(screen.getByRole('table')).toHaveTextContent('Revelation 1');
});

it('keeps resize handles usable with both upper lanes hidden', async () => {
   const { container } = await renderChart({ lanes: new Set(['people']), widths: { gap: 0, modern: 0, future: 0 } });
   const handles = screen.getAllByRole('separator');
   expect(handles).toHaveLength(2);
   expect(container.querySelectorAll('[data-chapter]')).toHaveLength(0);
   for (const handle of handles) expect(Number(handle.querySelector('rect')!.getAttribute('height'))).toBeGreaterThan(0);
});
it('does not overlap tick labels in a narrowed modern zone', async () => {
   const { container } = await renderChart({ widths: { gap: 52, modern: 44, future: 140 } });
   const modernLabels = [...container.querySelectorAll('.main-tick')].filter(el => Number(el.getAttribute('x')) >= 932 &&
      Number(el.getAttribute('y')) === 251).map(el => Number(el.getAttribute('x'))).sort((a,b) => a-b);
   expect(modernLabels.length).toBeGreaterThan(0);
   for (let i = 1; i < modernLabels.length; i++) expect(modernLabels[i]-modernLabels[i-1]).toBeGreaterThanOrEqual(30);
});

it('scrolls on a plain wheel, zooms with Ctrl, and keeps a pinned year until released', async () => {
   const onClear = vi.fn();
   const { props } = await renderChart({ onClear, options: { allCurves: false, hideLow: false, arrowLabels: true, yearLine: true } });
   const svg = screen.getByRole('img', { name: /written/ });
   expect(fireEvent.wheel(svg, { cancelable: true, deltaY: 400 })).toBe(true);
   expect(props.onWindow).not.toHaveBeenCalled();
   expect(fireEvent.wheel(svg, { cancelable: true, ctrlKey: true, deltaY: -120, clientX: 400 })).toBe(false);
   expect(props.onWindow).toHaveBeenLastCalledWith([expect.any(Number), expect.any(Number)]);
   fireEvent.mouseMove(svg, { clientX: 330 });
   fireEvent.click(svg, { clientX: 330 });
   expect(screen.getByText('year pinned · click to release')).toBeInTheDocument();
   fireEvent.mouseLeave(svg);
   expect(screen.getByText('year pinned · click to release')).toBeInTheDocument();
   fireEvent.click(svg, { clientX: 330 });
   expect(screen.queryByText('year pinned · click to release')).toBeNull();
   expect(onClear).not.toHaveBeenCalled();
});

it('dismisses the hover card when zooming its mark out of the chart', async () => {
   const { props, rerender } = await renderChart();
   fireEvent.mouseEnter(screen.getByText('Fall of Jerusalem'));
   expect(screen.getByRole('tooltip')).toBeVisible();
   rerender(<MainChart {...props} window={[20, 45]} />);
   expect(screen.queryByRole('tooltip')).toBeNull();
});
