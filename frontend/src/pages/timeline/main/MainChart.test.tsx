import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { readyStore, mockTimelineFetch } from '../../../timeline/__fixtures__/testing';
import { clearTimelineCache } from '../../../timeline/data/loader';
import { span, year } from '../../../timeline/__fixtures__/all/core';
import type { TimelineStore } from '../../../timeline/data/store';
import { FIRST_FILES } from '../../../timeline/views';
import { MainChart, type MainChartProps } from './MainChart';
import { defaultWidths, mainLanes, mainScale } from './mainLayout';

beforeEach(clearTimelineCache);
afterEach(() => vi.restoreAllMocks());
async function renderChart(overrides: Partial<MainChartProps> = {}, prepare?: (store: TimelineStore) => void) {
   const store = await readyStore('all', FIRST_FILES.main);
   const { requests } = mockTimelineFetch();
   prepare?.(store);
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

it.each([true, false])('lands fulfilment periods on their designated end of the bar (modern open: %s)', async open => {
   const widths = { ...defaultWidths, modern: open ? defaultWidths.modern : 0 };
   const { props } = await renderChart({ focus: 'daniel-2', widths }, store => {
      const prophecy = store.prophecies().find(p => p.id === 'statue-dream')!;
      vi.spyOn(store, 'prophecies').mockReturnValue([{ ...prophecy, fulfilments: [
         { ...prophecy.fulfilments[0], when: span(-603, -536) },
         { ...prophecy.fulfilments[2], when: span(-606, 1914), zone: 'main', zoneEnd: 'modern' },
      ] }]);
   });
   const scale = mainScale(props.store, null, widths);
   function check(label: RegExp, x: number, hidden: boolean) {
      const text = screen.getByText(label);
      expect(text.textContent?.includes('(hidden)')).toBe(hidden);
      const group = text.parentElement!.parentElement!;
      const circles = group.querySelectorAll('circle');
      expect(circles).toHaveLength(2);
      for (const glyph of circles) expect(Number(glyph.getAttribute('cx'))).toBeCloseTo(x);
      const curve = group.querySelector('path')!.getAttribute('d')!;
      expect(Number(curve.match(/,([-\d.]+),[-\d.]+$/)![1])).toBeCloseTo(x);
   }
   check(/Modern fulfilment · major/i, open ? scale.x(1914)! : scale.end - 5, !open);
   check(/Babylon · literal/i, scale.x(-603)!, false);
});

it('draws the clipped fulfilment row without a curve or landing glyphs when both endpoints are offscreen', async () => {
   const { props } = await renderChart({ focus: 'daniel-2', window: [-590, -570] }, store => {
      const prophecy = store.prophecies().find(p => p.id === 'statue-dream')!;
      vi.spyOn(store, 'prophecies').mockReturnValue([{ ...prophecy, fulfilments: [
         { ...prophecy.fulfilments[0], when: span(-603, -536) },
      ] }]);
   });
   const scale = mainScale(props.store, props.window, props.widths);
   const label = screen.getByText(/Babylon · literal/i);
   const row = label.parentElement!;
   const y = Number(label.getAttribute('y')) - 4;
   expect(row.querySelector('path')).toHaveAttribute('d', `M${scale.mainStart} ${y}H${scale.mainEnd}`);
   expect(row.parentElement!.querySelectorAll('circle')).toHaveLength(0);
   expect(row.parentElement!.querySelector(':scope > path')).toBeNull();
});

it('draws the curve to the clipped edge when only the chapter is visible', async () => {
   const { props } = await renderChart({ focus: 'daniel-2', window: [-610, -590] }, store => {
      const prophecy = store.prophecies().find(p => p.id === 'statue-dream')!;
      vi.spyOn(store, 'prophecies').mockReturnValue([{ ...prophecy, fulfilments: [
         { ...prophecy.fulfilments[0], when: span(-620, -536) },
      ] }]);
   });
   const scale = mainScale(props.store, props.window, props.widths);
   const group = screen.getByText(/Babylon · literal/i).parentElement!.parentElement!;
   const curve = group.querySelector(':scope > path');
   expect(curve?.getAttribute('d')).toMatch(new RegExp(`,${scale.mainStart},[-\\d.]+$`));
});

it('accumulates small pointer movements across a slow drag at minimum zoom', async () => {
   const onWindow = vi.fn<MainChartProps['onWindow']>();
   const { props, container, rerender } = await renderChart({ window: [-620, -600], onWindow });
   onWindow.mockImplementation(window => rerender(<MainChart {...props} window={window} />));
   const host = container.querySelector<HTMLElement>('.main-drawing')!;
   vi.spyOn(host, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 1128, 800));
   const width = mainScale(props.store, props.window, props.widths).mainEnd - 24;
   fireEvent.pointerDown(host, { button: 0, pointerId: 1, clientX: 450 });
   for (let dx = 2; dx <= 100; dx += 2) fireEvent.pointerMove(host, { pointerId: 1, clientX: 450 + dx });
   fireEvent.pointerUp(host, { pointerId: 1 });
   const years = Math.round(-100 * 20 / width);
   expect(props.onWindow).toHaveBeenLastCalledWith([-620 + years, -600 + years]);
});

it('moves, pins and releases the same year line from the keyboard', async () => {
   const { container, props } = await renderChart({ window: [-1925, -1905],
      options: { allCurves: false, hideLow: false, arrowLabels: true, yearLine: true } });
   const slider = screen.getByRole('slider', { name: 'Year line' });
   const isaac = screen.getByText('Isaac');
   const flag = () => container.querySelector('.tl-year-flag');
   fireEvent.change(slider, { target: { value: '-1920' } });
   expect(flag()).toHaveTextContent('1921 B.C.E.');
   expect(isaac).toHaveStyle({ fontWeight: '500' });
   fireEvent.change(slider, { target: { value: '-1917' } });
   expect(flag()).toHaveTextContent('1918 B.C.E.');
   expect(isaac).toHaveStyle({ fontWeight: '700' });
   fireEvent.click(screen.getByRole('button', { name: 'Pin year' }));
   const svg = screen.getByRole('img', { name: /written/ });
   fireEvent.mouseMove(svg, { clientX: 30 });
   fireEvent.mouseLeave(svg);
   expect(flag()).toHaveTextContent('1918 B.C.E.');
   expect(flag()).toHaveTextContent('year pinned');
   fireEvent.click(screen.getByRole('button', { name: 'Release year' }));
   expect(flag()).toBeNull();
   expect(isaac).toHaveStyle({ fontWeight: '500' });
   expect(props.onTarget).not.toHaveBeenCalled();
});

it('keeps the pinned year visible and announces when it leaves the window', async () => {
   const { props, rerender } = await renderChart({ window: [-620, -600],
      options: { allCurves: false, hideLow: false, arrowLabels: true, yearLine: true } });
   const slider = screen.getByRole('slider', { name: 'Year line' });
   fireEvent.change(slider, { target: { value: '-610' } });
   fireEvent.click(screen.getByRole('button', { name: 'Pin year' }));
   for (const window of [[-590, -570], [-650, -630]] as const) {
      rerender(<MainChart {...props} window={[...window]} />);
      expect(slider).toBeDisabled();
      expect(slider).toHaveValue('-610');
      expect(slider.getAttribute('aria-valuetext')).toMatch(/611 B\.C\.E\..*outside the visible window/i);
      expect(screen.getByText(/611 B\.C\.E\..*outside the visible window/i)).toBeVisible();
   }
   rerender(<MainChart {...props} />);
   expect(slider).toHaveAttribute('aria-valuetext', '611 B.C.E.');
   expect(screen.queryByText(/outside the visible window/i)).toBeNull();
});

it('preserves the flag label and axis tick fills', async () => {
   const { container } = await renderChart({ options: { allCurves: false, hideLow: false, arrowLabels: true, yearLine: true } });
   const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');
   const chartCss = readFileSync('src/pages/timeline/main/main.css', 'utf8');
   const style = document.createElement('style');
   // jsdom needs the SVG presentation attribute supplied at zero specificity.
   style.textContent = `:root { --ink: #123; --ink-2: #456; --on-accent: #fff; }
      :where(text[fill="var(--on-accent)"]) { fill: var(--on-accent); }` + chartCss;
   container.append(style);
   fireEvent.mouseMove(screen.getByRole('img', { name: /written/ }), { clientX: 350 });
   const label = container.querySelector('.tl-year-flag text')!;
   expect(getComputedStyle(label).fill).toBe('rgb(255, 255, 255)');
   expect(getComputedStyle(container.querySelector('.main-tick')!).fill).toBe('rgb(68, 85, 102)');
});

it('shows a single chapter’s book label in a zoomed, unnumbered cluster', async () => {
   const { container } = await renderChart({ window: [-1520, -1500] }, store => {
      const first = store.chapters()[0];
      const cluster = Array.from({ length: 90 }, (_, i) => ({ ...first, id: 'cluster-' + i, book: 19,
         chapter: i + 1, written: year(-1503), refersTo: null }));
      vi.spyOn(store, 'chapters').mockReturnValue([first, ...cluster]);
   });
   expect(container.querySelector('[data-chapter="genesis-12"]')).toBeInTheDocument();
   expect(container.querySelector('.main-number')).toBeNull();
   expect(screen.getByText('Genesis')).toBeInTheDocument();
});

it('names a focused landing under the axis when only the event diamond fits', async () => {
   const { container } = await renderChart({ focus: 'jeremiah-52', pins: ['other-pinned'],
      target: { kind: 'event', id: 'later-0' }, window: [-650, -570] }, store => {
      const event = store.events().find(e => e.id === 'fall-of-jerusalem')!;
      const blockers = Array.from({ length: 6 }, (_, i) => ({ ...event, id: 'later-' + i,
         title: { en: 'Another long event label', it: 'Altro evento' }, when: year(i === 0 ? -602 : -607) }));
      const chapter = store.chapters().find(ch => ch.id === 'jeremiah-52')!;
      const ref = chapter.refersTo![0];
      // The selected event starts to the right. Five pinned labels fill the other rows.
      vi.spyOn(store, 'chapters').mockReturnValue([{ ...chapter, refersTo: [ref] },
         { ...chapter, id: 'other-pinned', refersTo: blockers.map(e => ({ ...ref, target: 'event', event: e.id, prophecy: 'seventy-years' })) }]);
      vi.spyOn(store, 'events').mockReturnValue([...blockers, event]);
   });
   expect(container.querySelector('.main-drawing')).toHaveTextContent('Fall of Jerusalem');
   const label = screen.getByText('Fall of Jerusalem');
   expect(label.closest('.main-hit')).toBeNull();
});
