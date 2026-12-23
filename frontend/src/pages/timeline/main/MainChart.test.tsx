import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { readyStore, mockTimelineFetch } from '../../../timeline/__fixtures__/testing';
import { clearTimelineCache } from '../../../timeline/data/loader';
import { span, year } from '../../../timeline/__fixtures__/all/core';
import type { TimelineStore } from '../../../timeline/data/store';
import { FIRST_FILES } from '../../../timeline/views';
import { blockNumberFonts, chapterNumberFont, MIN_NUMBER_FONT, textWidth } from '../../../timeline/scale/packing';
import { MainChart, TAP_RADIUS, type MainChartProps } from './MainChart';
import * as layout from './mainLayout';
import { ERA_EVERY_PX } from '../../../timeline/scale/eraLabels';
import { axisFill, HOLE_PX } from '../../../timeline/scale/ticks';
import { defaultWidths, laneOffsets, mainLanes, mainScale } from './mainLayout';

// The axis fill is spied on to prove it runs once per zoom, not per hover (review n-3).
vi.mock('./mainLayout', async original => {
   const actual = await original<typeof import('./mainLayout')>();
   return { ...actual, layoutAxis: vi.fn(actual.layoutAxis) };
});
vi.mock('../../../timeline/scale/ticks', async original => {
   const actual = await original<typeof import('../../../timeline/scale/ticks')>();
   return { ...actual, axisFill: vi.fn(actual.axisFill) };
});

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
it('gives the Fulfilments pill four units on the left and six beyond its rounded text width', async () => {
   const { container } = await renderChart();
   const label = [...container.querySelectorAll('.main-pill-mark text')].find(el => el.textContent === 'Fulfilments')!;
   const rect = label.previousElementSibling!;
   const left = Number(label.getAttribute('x')) - Number(rect.getAttribute('x'));
   const caps = label.textContent!.toUpperCase();
   const advance = Math.ceil(textWidth(caps, 11, 700) + caps.length * 11 * 0.06);
   expect(left).toBe(4);
   expect(Number(rect.getAttribute('width')) - left - advance).toBe(6);
});
it('draws seven dated chapters and sends independent pin and hover actions', async () => {
   const { container, props } = await renderChart();
   const marks = container.querySelectorAll('[data-chapter]');
   expect(marks).toHaveLength(7);
   expect(container.querySelector('[data-chapter="jeremiah-25"]')).toHaveAttribute('data-level', 'focus');
   fireEvent.pointerEnter(marks[0]);
   expect(props.onHover).toHaveBeenLastCalledWith('genesis-12');
   Array.from(marks).slice(0, 5).forEach(mark => fireEvent.click(mark));
   expect(props.onPin).toHaveBeenCalledTimes(5);
   expect(props.onTarget).not.toHaveBeenCalled();
});
it('keeps the book label typography and halo on the source used by the fixed-zone copy', async () => {
   const { container, props } = await renderChart({ window: [-900, -500] }, store => {
      const chapters = store.chapters();
      vi.spyOn(store, 'chapters').mockReturnValue([...chapters, {
         ...chapters[0], id: 'modern-writing', written: year(1914),
      }]);
   });
   const rightEdge = mainScale(props.store, props.window, props.widths).mainEnd;
   const labels = [...container.querySelectorAll<SVGTextElement>('[data-window-fixed-source] .main-book-label')];
   expect(labels.some(label => Number(label.getAttribute('x')) > rightEdge)).toBe(true);
   for (const { style } of labels) {
      expect(style.fontSize).toBe('var(--text-2xs)');
      expect(style.paintOrder).toBe('stroke');
      expect(style.stroke).toBe('var(--bg-sunken)');
      expect(style.strokeWidth).toBe('3');
      expect(style.strokeLinejoin).toBe('round');
   }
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
it('does not open a card for an event whose full name is drawn', async () => {
   const { props, rerender } = await renderChart();
   const event = screen.getByText('Fall of Jerusalem');
   fireEvent.pointerEnter(event);
   expect(screen.queryByRole('dialog')).toBeNull();
   fireEvent.click(event);
   expect(props.onTarget).toHaveBeenCalledWith({ kind: 'event', id: 'fall-of-jerusalem' });
   rerender(<MainChart {...props} target={{ kind: 'event', id: 'fall-of-jerusalem' }} />);
   expect(screen.queryByRole('dialog')).toBeNull();
});
it('ignores a touch "hover": no card and no chapter focus before the tap', async () => {
   const { container, props } = await renderChart();
   fireEvent.pointerEnter(screen.getByText('Fall of Jerusalem'), { pointerType: 'touch' });
   expect(screen.queryByRole('dialog')).toBeNull();
   fireEvent.pointerEnter(container.querySelector('[data-chapter]')!, { pointerType: 'touch' });
   expect(props.onHover).not.toHaveBeenCalled();
});
it('does not open a chapter card even for an unverified writing date', async () => {
   const { container, props, rerender } = await renderChart({}, store => {
      const get = store.get.bind(store);
      vi.spyOn(store, 'get').mockImplementation(id => {
         const entry = get(id);
         return id === 'revelation-1' && entry?.kind === 'chapter'
            ? { ...entry, row: { ...entry.row, written: { ...year(96), confidence: 'unverified' } } } : entry;
      });
   });
   const mark = container.querySelector('[data-chapter="revelation-1"]')!;
   fireEvent.pointerEnter(mark);
   expect(screen.queryByRole('dialog')).toBeNull();
   fireEvent.click(mark);
   rerender(<MainChart {...props} pins={['revelation-1']} />);
   expect(screen.queryByRole('dialog')).toBeNull();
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

it('spaces the axis labels by their 11px width at the overview and when zoomed (desktop and phones share the viewBox)', async () => {
   for (const window of [null, [-2000, -400], [-1100, -900]] as const) {
      const { container, unmount } = await renderChart({ window: window && [...window] });
      const rows = new Map<string, Array<[number, number, string]>>();
      for (const el of container.querySelectorAll('.main-tick')) {
         const x = Number(el.getAttribute('x')), half = textWidth(el.textContent ?? '', 11) / 2;
         const row = rows.get(el.getAttribute('y')!) ?? [];
         row.push([x - half, x + half, el.textContent ?? '']);
         rows.set(el.getAttribute('y')!, row);
      }
      expect(rows.size).toBe(2);
      for (const row of rows.values()) {
         expect(row.length).toBeGreaterThanOrEqual(4);
         row.sort((a, b) => a[0] - b[0]);
         for (let i = 1; i < row.length; i++) expect(row[i][0], `${row[i-1][2]} | ${row[i][2]}`).toBeGreaterThanOrEqual(row[i-1][1] + 4);
      }
      unmount();
   }
});
it('sizes the lane pills to their 11px uppercase labels', async () => {
   const { container } = await renderChart();
   for (const pill of container.querySelectorAll('.main-pill-mark')) {
      const label = pill.textContent!.toUpperCase();
      expect(Number(pill.querySelector('rect')!.getAttribute('width'))).toBeGreaterThanOrEqual(textWidth(label, 11, 700) + label.length * 11 * 0.06 + 8);
   }
});
it('scrolls on a plain wheel, zooms with Ctrl, and keeps a pinned year until released', async () => {
   const onClear = vi.fn();
   const { props } = await renderChart({ onClear, options: { allCurves: false, hideLow: false, arrowLabels: true, yearLine: true } });
   const svg = screen.getByRole('img', { name: /written/ });
   expect(fireEvent.wheel(svg, { cancelable: true, deltaY: 400 })).toBe(true);
   expect(props.onWindow).not.toHaveBeenCalled();
   expect(fireEvent.wheel(svg, { cancelable: true, ctrlKey: true, deltaY: -120, clientX: 400 })).toBe(false);
   expect(props.onWindow).toHaveBeenLastCalledWith([expect.any(Number), expect.any(Number)], 'zoom');
   fireEvent.mouseMove(svg, { clientX: 330 });
   fireEvent.click(svg, { clientX: 330 });
   expect(screen.getByText('year pinned · click to release')).toBeInTheDocument();
   fireEvent.mouseLeave(svg);
   expect(screen.getByText('year pinned · click to release')).toBeInTheDocument();
   fireEvent.click(svg, { clientX: 330 });
   expect(screen.queryByText('year pinned · click to release')).toBeNull();
   expect(onClear).not.toHaveBeenCalled();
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
   expect(props.onWindow).toHaveBeenLastCalledWith([-620 + years, -600 + years], 'pan');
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
      // Visible on screen, not only in jsdom: the row is not the focus-only keyboard row while the year is outside.
      const notice = screen.getByText(/611 B\.C\.E\..*outside the visible window/i);
      expect(notice.closest('.main-yearline')).not.toHaveClass('main-yearline--keyboard');
   }
   rerender(<MainChart {...props} window={[-620, -600]} />);
   expect(slider.closest('.main-yearline')).toHaveClass('main-yearline--keyboard');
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
   style.textContent = `:root { --ink: #123; --ink-2: #456; --ink-3: #789; --on-accent: #fff; }
      :where(text[fill="var(--on-accent)"]) { fill: var(--on-accent); }` + chartCss;
   container.append(style);
   fireEvent.mouseMove(screen.getByRole('img', { name: /written/ }), { clientX: 350 });
   const label = container.querySelector('.tl-year-flag text')!;
   expect(getComputedStyle(label).fill).toBe('rgb(255, 255, 255)');
   expect(getComputedStyle(container.querySelector('.main-tick:not(.main-tick--busy)')!).fill).toBe('rgb(119, 136, 153)');
   const busy = container.querySelector('.main-tick--busy');
   if (busy) expect(getComputedStyle(busy).fill).toBe('rgb(68, 85, 102)');
});

it('shows a single chapter’s book label in a zoomed, unnumbered cluster', async () => {
   const { container } = await renderChart({ window: [-1520, -1500] }, store => {
      const first = store.chapters()[0];
      const cluster = Array.from({ length: 90 }, (_, i) => ({ ...first, id: 'cluster-' + i, book: 19,
         chapter: i + 1, written: year(-1503), refersTo: null }));
      vi.spyOn(store, 'chapters').mockReturnValue([first, ...cluster]);
   });
   expect(container.querySelector('[data-chapter="genesis-12"]')).toBeInTheDocument();
   // The dense cluster keeps a small unnumbered cell; Genesis 12 alone sizes its own square.
   expect(container.querySelector('[data-chapter^="cluster-"] .main-number')).toBeNull();
   expect(screen.getByText('Genesis')).toBeInTheDocument();
});

it('names a focused landing under the axis when only the event diamond fits', async () => {
   const { container } = await renderChart({ focus: 'jeremiah-52', pins: ['other-pinned'],
      target: { kind: 'event', id: 'later-0' }, window: [-650, -570] }, store => {
      const event = store.events().find(e => e.id === 'fall-of-jerusalem')!;
      const blockers = Array.from({ length: 7 }, (_, i) => ({ ...event, id: 'later-' + i,
         title: { en: 'Another long event label', it: 'Altro evento' }, when: year(i === 0 ? -602 : -607) }));
      const chapter = store.chapters().find(ch => ch.id === 'jeremiah-52')!;
      const ref = chapter.refersTo![0];
      // The selected event starts to the right. The pinned labels fill the other rows and the line of the lane's name.
      const pinned = { ...chapter, id: 'other-pinned', refersTo: blockers.map(e => ({ ...ref, target: 'event' as const, event: e.id, prophecy: 'seventy-years' })) };
      vi.spyOn(store, 'chapters').mockReturnValue([{ ...chapter, refersTo: [ref] }, pinned]);
      vi.spyOn(store, 'events').mockReturnValue([...blockers, event]);
      const get = store.get.bind(store);
      vi.spyOn(store, 'get').mockImplementation(id => {
         const row = blockers.find(e => e.id === id);
         return row ? { kind: 'event', row } : id === pinned.id ? { kind: 'chapter', row: pinned } : get(id);
      });
   });
   expect(container.querySelector('.main-drawing')).toHaveTextContent('Fall of Jerusalem');
   const label = screen.getByText('Fall of Jerusalem');
   expect(label.closest('.main-hit')).toBeNull();
});

it('draws chapter numbers at 10px or more (design r4-2), one size per block, and only where they fit inside the mark', async () => {
   expect(chapterNumberFont(13, 5, false)).toBe(10.5);
   expect(chapterNumberFont(16, 5, false)).toBe(11);
   expect(chapterNumberFont(13, 12, false)).toBeNull();
   expect(chapterNumberFont(14, 12, false)).toBe(MIN_NUMBER_FONT);
   expect(chapterNumberFont(14, 44, false)).toBe(MIN_NUMBER_FONT);
   expect(chapterNumberFont(14, 144, false)).toBeNull();
   expect(chapterNumberFont(13, 25, false, true)).toBe(MIN_NUMBER_FONT);
   expect(chapterNumberFont(13, 5, true, true)).toBeNull(); // Circular book marks are unchanged.
   // Psalm 137 in a 16px square (design r4-5): no number.
   expect(chapterNumberFont(16, 137, false)).toBeNull();
   expect(chapterNumberFont(20, 25, false)).toBe(11.6);
   expect(chapterNumberFont(16, 150, false)).toBeNull();
   // Daniel 1-12 in one 16px block (design n-3): all numbered, at one size; a block with a number that cannot fit has none.
   const block = (n: number, cell = 16) => Array.from({ length: n }, (_, i) => ({ chapter: { id: 'dan-' + (i + 1), book: 27, chapter: i + 1 }, x: 100 + Math.floor(i / 3) * cell, cell }));
   const proverbs = block(7, 13).map((mark, i) => ({ ...mark, chapter: { id: 'pr-' + (i + 25), book: 20, chapter: i + 25 } }));
   expect([...blockNumberFonts(proverbs, true).values()]).toEqual(Array(7).fill(MIN_NUMBER_FONT));
   const mouseFonts = blockNumberFonts(block(12, 13), true);
   expect([...new Set(mouseFonts.values())]).toEqual([MIN_NUMBER_FONT]);
   const fonts = blockNumberFonts(block(12));
   expect(new Set(fonts.values()).size).toBe(1);
   expect([...fonts.values()][0]).toBeGreaterThanOrEqual(MIN_NUMBER_FONT);
   const wide = blockNumberFonts([...block(3, 13), { chapter: { id: 'x', book: 27, chapter: 150 }, x: 113, cell: 13 }]);
   expect([...wide.values()].every(f => f === null)).toBe(true);
   for (const window of [[-700, -500], [-620, -560], [-610, -600]] as const) {
      const { container, unmount } = await renderChart({ window: [...window] });
      for (const n of container.querySelectorAll<SVGTextElement>('.main-number')) expect(parseFloat(n.style.fontSize)).toBeGreaterThanOrEqual(MIN_NUMBER_FONT);
      unmount();
   }
});

/** A mark's centre in the viewBox; jsdom lays the host out at 0×0, so the chart maps 1:1 to client px. */
function markCentre(container: HTMLElement, id: string): [number, number] {
   const rect = container.querySelector(`[data-chapter="${id}"] > rect`)!;
   const size = Number(rect.getAttribute('width'));
   return [Number(rect.getAttribute('x')) + size / 2, Number(rect.getAttribute('y')) + size / 2];
}
it('narrow: a tap near a chapter mark resolves to the marks within 22px, nearest first', async () => {
   const onChapters = vi.fn(), onClear = vi.fn();
   const { container, props } = await renderChart({ onChapters, onClear });
   const svg = screen.getByRole('img', { name: /written/ });
   const [x, y] = markCentre(container, 'genesis-12');
   // A slight miss beside an isolated mark still reaches it (instead of clearing the pins).
   fireEvent.click(svg, { detail: 1, clientX: x + TAP_RADIUS - 6, clientY: y });
   expect(onChapters).toHaveBeenLastCalledWith(['genesis-12']);
   expect(onClear).not.toHaveBeenCalled();
   // A tap right on a mark goes through the same resolution.
   const mark = container.querySelector('[data-chapter="genesis-12"]')!;
   fireEvent.pointerDown(mark, { pointerType: 'touch' });
   fireEvent.click(mark, { detail: 1, clientX: x, clientY: y });
   expect(onChapters).toHaveBeenLastCalledWith(['genesis-12']);
   expect(props.onPin).not.toHaveBeenCalled();
   // Far from every mark the tap clears, as before.
   fireEvent.click(svg, { detail: 1, clientX: x, clientY: y + 120 });
   expect(onClear).toHaveBeenCalledTimes(1);
   // A subsequent mouse click picks the exact mark.
   fireEvent.click(container.querySelector('[data-chapter="genesis-12"]')!);
   expect(props.onPin).toHaveBeenLastCalledWith('genesis-12');
});
it('maps a chapter tap through a scaled and offset drawing host', async () => {
   const onChapters = vi.fn(), onClear = vi.fn();
   const { container } = await renderChart({ onChapters, onClear });
   const svg = screen.getByRole('img', { name: /written/ });
   const [, , width, height] = svg.getAttribute('viewBox')!.split(' ').map(Number);
   const scale = 0.6, left = 73, top = 41;
   const box = { width: width * scale, height: height * scale, left, top } as DOMRect;
   vi.spyOn(container.querySelector('.main-drawing')!, 'getBoundingClientRect').mockReturnValue(box);

   const [x, y] = markCentre(container, 'genesis-12');
   fireEvent.click(svg, { detail: 1, clientX: left + x * scale, clientY: top + y * scale - 18 });
   expect(onChapters).toHaveBeenLastCalledWith(['genesis-12']);
   fireEvent.click(svg, { detail: 1, clientX: left + x * scale, clientY: top + y * scale - 32 });
   expect(onChapters).toHaveBeenCalledTimes(1);
   expect(onClear).toHaveBeenCalledTimes(1);
});

it('narrow: a tap between marks within 22px offers each of them, nearest first', async () => {
   const onChapters = vi.fn();
   const { container } = await renderChart({ onChapters });
   const centres = [...container.querySelectorAll('[data-chapter]')].map(el => {
      const id = el.getAttribute('data-chapter')!;
      return { id, at: markCentre(container, id) };
   });
   // The fixture's overview stacks two chapters of the same years: find the closest pair.
   let best: [typeof centres[number], typeof centres[number]] | null = null;
   for (const a of centres) for (const b of centres) {
      if (a !== b && (!best || Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]) < Math.hypot(best[0].at[0] - best[1].at[0], best[0].at[1] - best[1].at[1]))) best = [a, b];
   }
   const [a, b] = best!;
   expect(Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1])).toBeLessThan(TAP_RADIUS);
   fireEvent.click(screen.getByRole('img', { name: /written/ }), { detail: 1, clientX: a.at[0] * 0.75 + b.at[0] * 0.25, clientY: a.at[1] * 0.75 + b.at[1] * 0.25 });
   const ids: string[] = onChapters.mock.lastCall![0];
   expect(ids.slice(0, 2)).toEqual([a.id, b.id]);
   // Every other mark offered is within the radius too.
   for (const id of ids.slice(2)) {
      const [x, y] = markCentre(container, id);
      expect(Math.hypot(x - (a.at[0] * 0.75 + b.at[0] * 0.25), y - (a.at[1] * 0.75 + b.at[1] * 0.25))).toBeLessThan(TAP_RADIUS + 5);
   }
});

it('updates the focus overlay and leaves unrelated chapter marks untouched', async () => {
   const { container, props, rerender } = await renderChart();
   const focused = container.querySelector('[data-chapter="jeremiah-25"]')!;
   const next = container.querySelector('[data-chapter="genesis-12"]')!;
   const untouched = container.querySelector('[data-chapter="daniel-2"]')!;
   const observer = new MutationObserver(() => {});
   observer.observe(untouched, { subtree: true, attributes: true, childList: true });
   rerender(<MainChart {...props} focus="genesis-12" />);
   expect(focused).toHaveAttribute('data-level', 'normal');
   expect(next).toHaveAttribute('data-level', 'focus');
   expect(container.querySelector('[data-chapter="daniel-2"]')).toBe(untouched);
   expect(observer.takeRecords()).toEqual([]);
   observer.disconnect();
});

it('preserves chapter previews and pointer pinning without a card or a new keyboard stop', async () => {
   const { container, props } = await renderChart({ pins: ['daniel-2'] });
   expect(container.querySelector('[data-chapter-label="jeremiah-25"]')).toHaveTextContent('Jer 25');
   expect(container.querySelector('[data-chapter-label="daniel-2"]')).toHaveTextContent('Dan 2');
   const svg = screen.getByRole('img', { name: /written/ });
   expect(svg.querySelector('[tabindex="0"]:not([role="separator"]), [role="button"]')).toBeNull();
   const mark = container.querySelector('[data-chapter="jeremiah-25"]')!;
   fireEvent.pointerEnter(mark, { pointerType: 'mouse' });
   expect(props.onHover).toHaveBeenLastCalledWith('jeremiah-25');
   fireEvent.keyDown(mark, { key: 'Enter' });
   expect(props.onPin).not.toHaveBeenCalled();
   fireEvent.click(mark);
   expect(props.onPin).toHaveBeenCalledExactlyOnceWith('jeremiah-25');
   expect(screen.queryByRole('dialog')).toBeNull();
});

it('coarse pointer at 1,200px: a tap beside a chapter mark pins the nearest chapter (code I-6)', async () => {
   vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(pointer: coarse)', media: query, addEventListener: () => undefined, removeEventListener: () => undefined,
   }));
   vi.stubGlobal('innerWidth', 1200);
   try {
      const onClear = vi.fn();
      const { container, props } = await renderChart({ onClear });
      const svg = screen.getByRole('img', { name: /written/ });
      const [x, y] = markCentre(container, 'genesis-12');
      fireEvent.click(svg, { detail: 1, clientX: x + TAP_RADIUS - 6, clientY: y });
      expect(props.onPin).toHaveBeenLastCalledWith('genesis-12');
      expect(onClear).not.toHaveBeenCalled();
      // Far from every mark the tap clears.
      fireEvent.click(svg, { detail: 1, clientX: x + 300, clientY: y + 150 });
      expect(onClear).toHaveBeenCalledTimes(1);
      expect(props.onPin).toHaveBeenCalledTimes(1);
   } finally {
      vi.unstubAllGlobals();
   }
});
it('starts a fulfilment row’s text after its own span bar (code m-5)', async () => {
   const window: [number, number] = [-650, -500];
   const { container, props } = await renderChart({ window }, store => {
      const prophecies = store.prophecies();
      vi.spyOn(store, 'prophecies').mockReturnValue(prophecies.map(p => ({ ...p, fulfilments: p.fulfilments.map(f =>
         f.id === 'seventy-years-desolation' ? { ...f, when: span(-606, -536) } : f) })));
   });
   const scale = mainScale(props.store, window, props.widths);
   const text = container.querySelector('[data-fulfilment-row="seventy-years-desolation"]')!;
   expect(text).toHaveTextContent('607–537 B.C.E.');
   expect(Number(text.getAttribute('x'))).toBeGreaterThanOrEqual(scale.x(-536)! + 9);
});
it('prints a world power’s short name in its band and keeps the full name for the card (M-10)', async () => {
   const { container, props, rerender } = await renderChart({ window: [-660, -520] });
   const band = container.querySelector('[data-group-band="babylonian-empire"]')!;
   expect(band).toHaveTextContent(/^Babylon$/);
   fireEvent.pointerEnter(band.closest('g')!, { pointerType: 'mouse' });
   expect(screen.queryByRole('dialog')).toBeNull();
   act(() => {
      fireEvent.click(band);
      rerender(<MainChart {...props} target={{ kind: 'group', id: 'babylonian-empire' }} />);
   });
   const card = await screen.findByRole('dialog', { name: 'Babylonian Empire' });
   expect(card).toHaveTextContent('Babylonian Empire');
   fireEvent.click(screen.getByRole('button', { name: 'Close' }));
   expect(card).not.toBeInTheDocument();
   expect(props.onTarget).toHaveBeenCalledTimes(1);
});
it('touch: hides the flag’s hint and head while the year chip covers them, and shows it again once the chart scrolls away (design r4-4)', async () => {
   vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(pointer: coarse)', media: query, addEventListener: () => undefined, removeEventListener: () => undefined,
   }));
   const rect = (left: number, right: number, top: number, bottom: number) =>
      ({ left, right, top, bottom, width: right - left, height: bottom - top, x: left, y: top, toJSON: () => ({}) }) as DOMRect;
   try {
      const { container } = await renderChart({ options: { allCurves: false, hideLow: false, arrowLabels: true, yearLine: true } });
      const chip = container.querySelector<HTMLElement>('[data-main-year-chip]')!;
      const hint = container.querySelector<SVGTextElement>('.tl-year-flag .tl-chart-label')!;
      vi.spyOn(chip, 'getBoundingClientRect').mockReturnValue(rect(8, 140, 60, 84));
      const at = vi.spyOn(hint, 'getBoundingClientRect').mockReturnValue(rect(120, 180, 64, 78));
      fireEvent.scroll(window);
      await waitFor(() => expect(hint).toHaveAttribute('data-covered'));
      at.mockReturnValue(rect(220, 280, 64, 78));
      fireEvent.scroll(window);
      await waitFor(() => expect(hint).not.toHaveAttribute('data-covered'));
      // Design r5-2: the flag's head under the chip hides whole (its line stays), not as a sliver beside it.
      const flag = hint.closest('.tl-year-flag')!, head = flag.querySelector('rect')!;
      const tab = vi.spyOn(head, 'getBoundingClientRect').mockReturnValue(rect(120, 190, 60, 78));
      fireEvent.scroll(window);
      await waitFor(() => expect(flag).toHaveAttribute('data-covered'));
      tab.mockReturnValue(rect(200, 270, 60, 78));
      fireEvent.scroll(window);
      await waitFor(() => expect(flag).not.toHaveAttribute('data-covered'));
   } finally {
      vi.unstubAllGlobals();
   }
});
it('touch: a tap on the year chip goes to the chapter mark under it, and an unmount mid-drag removes its listeners (code n-2)', async () => {
   vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(pointer: coarse)', media: query, addEventListener: () => undefined, removeEventListener: () => undefined,
   }));
   try {
      const { container, props, unmount } = await renderChart({ options: { allCurves: false, hideLow: false, arrowLabels: true, yearLine: true } });
      const chip = container.querySelector<HTMLElement>('[data-main-year-chip]')!;
      const mark = container.querySelector('[data-chapter="genesis-12"]')!;
      const [x, y] = markCentre(container, 'genesis-12');
      const under = vi.fn(() => mark);
      Object.defineProperty(document, 'elementFromPoint', { value: under, configurable: true });
      fireEvent.pointerDown(chip, { button: 0, pointerId: 3, clientX: x, clientY: y });
      fireEvent.pointerUp(chip, { pointerId: 3, clientX: x, clientY: y });
      expect(under).toHaveBeenCalled();
      expect(props.onPin).toHaveBeenLastCalledWith('genesis-12');
      // A drag does not tap through.
      fireEvent.pointerDown(chip, { button: 0, pointerId: 4, clientX: x, clientY: y });
      fireEvent.pointerMove(chip, { pointerId: 4, clientX: x + 40, clientY: y });
      fireEvent.pointerUp(chip, { pointerId: 4, clientX: x + 40, clientY: y });
      expect(props.onPin).toHaveBeenCalledTimes(1);
      // Unmounted mid-drag: the listeners go too.
      const removed = vi.spyOn(chip, 'removeEventListener');
      fireEvent.pointerDown(chip, { button: 0, pointerId: 5, clientX: x, clientY: y });
      unmount();
      expect(removed.mock.calls.map(c => c[0])).toEqual(expect.arrayContaining(['pointermove', 'pointerup', 'pointercancel']));
   } finally {
      delete (document as { elementFromPoint?: unknown }).elementFromPoint;
      vi.unstubAllGlobals();
   }
});
it('keeps the hovered chapter while the pointer has not moved, even if the stack under it changes (design n-6)', async () => {
   const { container, props } = await renderChart();
   const [a, b] = [...container.querySelectorAll('[data-chapter]')];
   fireEvent.pointerEnter(a, { pointerType: 'mouse', clientX: 100, clientY: 200 });
   expect(props.onHover).toHaveBeenLastCalledWith(a.getAttribute('data-chapter'));
   // The marks moved under a still pointer: leave and enter at the same point change nothing.
   fireEvent.pointerLeave(a, { pointerType: 'mouse', clientX: 100, clientY: 200 });
   fireEvent.pointerEnter(b, { pointerType: 'mouse', clientX: 100, clientY: 200 });
   expect(props.onHover).toHaveBeenCalledTimes(1);
   // A real move does.
   fireEvent.pointerEnter(b, { pointerType: 'mouse', clientX: 130, clientY: 200 });
   expect(props.onHover).toHaveBeenLastCalledWith(b.getAttribute('data-chapter'));
});
it('lets a scroll under a still pointer end the hover: the chart moved under it (review n-4)', async () => {
   const { container, props } = await renderChart();
   const [a, b] = [...container.querySelectorAll('[data-chapter]')];
   const svg = (a as SVGElement).ownerSVGElement!;
   const rect = (top: number) => ({ left: 0, top, right: 1128, bottom: top + 900, width: 1128, height: 900, x: 0, y: top, toJSON: () => ({}) });
   const box = vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue(rect(0));
   fireEvent.pointerEnter(a, { pointerType: 'mouse', clientX: 100, clientY: 200 });
   expect(props.onHover).toHaveBeenLastCalledWith(a.getAttribute('data-chapter'));
   // The wheel scrolled the page by 120px: same point on the screen, another place on the chart.
   box.mockReturnValue(rect(-120));
   fireEvent.pointerLeave(a, { pointerType: 'mouse', clientX: 100, clientY: 200 });
   expect(props.onHover).toHaveBeenLastCalledWith(null);
   fireEvent.pointerEnter(b, { pointerType: 'mouse', clientX: 100, clientY: 200 });
   expect(props.onHover).toHaveBeenLastCalledWith(b.getAttribute('data-chapter'));
});
it('works out the axis fill once per zoom: a new focus (a hover) only lays the plates out again (review n-3)', async () => {
   const { rerender, props } = await renderChart();
   const fill = vi.mocked(axisFill), axis = vi.mocked(layout.layoutAxis);
   const before = fill.mock.calls.length, laid = axis.mock.calls.length;
   expect(before).toBeGreaterThan(0);
   for (const focus of ['genesis-12', 'daniel-2', 'jeremiah-25']) rerender(<MainChart {...props} focus={focus} />);
   expect(axis.mock.calls.length).toBeGreaterThan(laid);
   expect(fill.mock.calls.length).toBe(before);
   rerender(<MainChart {...props} window={[-900, -500]} />);
   expect(fill.mock.calls.length).toBeGreaterThan(before);
});
it('says the zoom shows chapter numbers only when a square shows one (review n-9)', async () => {
   const seen = new Set<string>();
   for (const window of [[-700, -500], [-660, -560], [-620, -560], [-610, -600], [-1100, -500], [-2000, 100]] as const) {
      const onMarksNote = vi.fn();
      const { container, unmount } = await renderChart({ window: [...window], onMarksNote });
      const note = onMarksNote.mock.calls.at(-1)?.[0] ?? null;
      const numbers = container.querySelectorAll('.main-number').length;
      seen.add(`${note}/${numbers > 0}`);
      expect(note === 'numbered', `${window}: ${note}, ${numbers} numbers`).toBe(numbers > 0);
      unmount();
   }
   // A crowd of two-digit chapters in one year: 13px squares, too small for "25" at 10px, so no number and no claim.
   for (const count of [20, 40, 50, 60, 70, 80, 100]) {
      const onMarksNote = vi.fn();
      const { container, unmount } = await renderChart({ window: [-640, -580], onMarksNote }, store => {
         const chapters = store.chapters(), jer = chapters.find(ch => ch.id === 'jeremiah-25')!;
         vi.spyOn(store, 'chapters').mockReturnValue([...Array.from({ length: count }, (_, i) =>
            ({ ...jer, id: 'crowd-' + i, chapter: 10 + i, written: year(-604) }))]);
      });
      const note = onMarksNote.mock.calls.at(-1)?.[0] ?? null;
      const numbers = container.querySelectorAll('.main-number').length;
      seen.add(`${note}/${numbers > 0}`);
      expect(note === 'numbered', `${count}: ${note}, ${numbers} numbers`).toBe(numbers > 0);
      unmount();
   }
   expect([...seen].join(" ")).toContain("enlarged/false");
});
it('keeps the third row of world events clear of the Fulfilments lane name (design n-8)', async () => {
   const { props } = await renderChart();
   const { offsets } = laneOffsets(props.lanes, 1);
   // Third row baseline (world + 40 + 2 × 13) plus its descent stays above the name's 15px plate (fulfilments + 4 − 10).
   expect(offsets.world! + 40 + 2 * 13 + 4).toBeLessThanOrEqual(offsets.fulfilments! - 6);
});
it('releases a pinned year with Escape', async () => {
   await renderChart({ options: { allCurves: false, hideLow: false, arrowLabels: true, yearLine: true } });
   const svg = screen.getByRole('img', { name: /written/ });
   fireEvent.mouseMove(svg, { clientX: 330 });
   fireEvent.click(svg, { clientX: 330 });
   expect(screen.getByText('year pinned · click to release')).toBeInTheDocument();
   fireEvent.keyDown(document.body, { key: 'Escape' });
   expect(screen.queryByText('year pinned · click to release')).toBeNull();
});
it('narrow: with the year line on, a tap near a chapter still selects it and any other tap sets the year', async () => {
   const onChapters = vi.fn(), onClear = vi.fn();
   const { container } = await renderChart({ onChapters, onClear,
      options: { allCurves: false, hideLow: false, arrowLabels: true, yearLine: true } });
   const svg = screen.getByRole('img', { name: /written/ });
   const [x, y] = markCentre(container, 'genesis-12');
   fireEvent.click(svg, { detail: 1, clientX: x + TAP_RADIUS - 6, clientY: y });
   expect(onChapters).toHaveBeenLastCalledWith(['genesis-12']);
   fireEvent.click(svg, { detail: 1, clientX: x, clientY: y + 120 });
   expect(onChapters).toHaveBeenCalledTimes(1);
   expect(onClear).not.toHaveBeenCalled();
   expect(container.querySelector('.tl-year-flag')).toBeInTheDocument();
});

/** Every text on an axis row with its box, as drawn with its anchor. */
function axisTexts(container: HTMLElement) {
   return [...container.querySelectorAll<SVGTextElement>('.main-tick, .main-axis-year')].filter(el => el.textContent).map(el => {
      const x = Number(el.getAttribute('x')), w = textWidth(el.textContent!, 11), anchor = el.getAttribute('text-anchor');
      return { el, text: el.textContent!, y: Number(el.getAttribute('y')),
         box: anchor === 'start' ? [x, x + w] : anchor === 'end' ? [x - w, x] : [x - w / 2, x + w / 2] };
   });
}
it('prints the selected chapter’s exact years on both axes, once, on plates, last, and nothing overlaps them', async () => {
   const { container, props } = await renderChart();
   const offsets = { writing: 236, referred: 430 };
   const plates = [...container.querySelectorAll<SVGGElement>('.main-axis-plate')];
   const at = (year: string) => plates.filter(g => g.textContent?.replace(/ B\.C\.E\.$/, '') === year).map(g => Number(g.querySelector('text')!.getAttribute('y')));
   expect(at('625')).toEqual([offsets.writing + 15]);
   expect(at('607–537')).toHaveLength(0);
   const label = plates.find(g => g.textContent?.startsWith('625'))!;
   expect(label.querySelector('text')!.style.fontWeight).toBe('700');
   expect(label.querySelector('rect')).toHaveAttribute('stroke', 'var(--select)');
   expect(label.querySelector('rect')).toHaveAttribute('fill', 'var(--bg-sunken)');
   // Drawn last: after the curves and the year line.
   const layer = container.querySelector('[data-main-axis-years]')!;
   for (const other of container.querySelectorAll('[data-main-curve], .tl-year-flag')) {
      expect(other.compareDocumentPosition(layer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
   }
   // Jeremiah 25 in the full view (I-1/I-3): no two texts on the same row overlap, plates or ticks.
   const texts = axisTexts(container);
   for (const [i, a] of texts.entries()) for (const b of texts.slice(i + 1)) {
      if (a.y === b.y) expect(a.box[1] <= b.box[0] || b.box[1] <= a.box[0], `${a.text} × ${b.text}`).toBe(true);
   }
   // A pinned chapter: its writing year in weight 600, in its pin colour.
   const { container: pinned } = await renderChart({ ...props, pins: ['genesis-12'] });
   const genesis = [...pinned.querySelectorAll<SVGGElement>('.main-axis-plate')].find(g => g.textContent?.startsWith('1513'))!;
   expect(genesis.querySelector('text')!.style.fontWeight).toBe('600');
   expect(genesis.querySelector('rect')).toHaveAttribute('stroke', 'var(--accent)');
});
it('phone (every label with its era): Jeremiah 25 in the full view has no two axis texts overlapping', async () => {
   vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(pointer: coarse)', media: query, addEventListener: () => undefined, removeEventListener: () => undefined,
   }));
   try {
      const { container } = await renderChart();
      const texts = axisTexts(container);
      expect(texts.filter(t => / B\.C\.E\./.test(t.text)).length).toBeGreaterThan(3);
      for (const [i, a] of texts.entries()) for (const b of texts.slice(i + 1)) {
         if (a.y === b.y) expect(a.box[1] <= b.box[0] || b.box[1] <= a.box[0], `${a.text} × ${b.text}`).toBe(true);
      }
   } finally {
      vi.unstubAllGlobals();
   }
});
it('leaves no empty stretch wider than HOLE_PX between labels on the axes in the full view (design m-4, owner: more years)', async () => {
   const { container, props } = await renderChart();
   const scale = mainScale(props.store, null, props.widths);
   for (const y of [236 + 15, 430 - 6]) {
      const texts = axisTexts(container).filter(t => t.y === y && t.box[1] <= scale.mainEnd + 20).sort((a, b) => a.box[0] - b.box[0]);
      const boxes = texts.map(t => t.box);
      expect(boxes.length).toBeGreaterThan(8);
      // Next to the change of era a label must carry its era (design r4-1), so a stretch there may stay wider.
      const ce = axisTexts(container).filter(t => t.y === y && /(^|[^.])C\.E\.$/.test(t.text) && !t.text.includes('B.C.E.')).map(t => t.box[0]);
      // Text boxes: a plate is 4px wider on each side than its text.
      for (let i = 1; i < boxes.length; i++) if (!ce.some(x => x - boxes[i][0] < ERA_EVERY_PX && x >= boxes[i][0])) {
         expect(boxes[i][0] - boxes[i - 1][1], `${texts[i - 1].text} → ${texts[i].text}`).toBeLessThanOrEqual(HOLE_PX + 8);
      }
   }
});
it('puts the gap’s years away from the tick labels: above the writing axis, below the referred one (I-4)', async () => {
   const { container } = await renderChart();
   const gaps = [...container.querySelectorAll('.main-gap-years')].map(el => Number(el.getAttribute('y')));
   expect(gaps).toEqual([236 - 13, 430 + 12]);
});
it('labels exact selected years (601 stays 601) and busy years as the zoom gives room', async () => {
   const { container } = await renderChart({ window: [-660, -560] });
   const plates = [...container.querySelectorAll('.main-axis-plate')].map(el => el.textContent ?? '');
   // Rounded mid of 625 B.C.E.: an exact year, not a round 620/630.
   expect(plates.some(l => /^625( B\.C\.E\.)?$/.test(l))).toBe(true);
   // 607 B.C.E. is where several references land: on the referred axis, as the span's start or a busy year.
   const labels = [...container.querySelectorAll('.main-tick, .main-axis-year')].map(el => el.textContent ?? '');
   expect(labels.some(l => /^607( B\.C\.E\.)?/.test(l))).toBe(true);
   const texts = axisTexts(container);
   for (const [i, a] of texts.entries()) for (const b of texts.slice(i + 1)) {
      if (a.y === b.y) expect(a.box[1] <= b.box[0] || b.box[1] <= a.box[0], `${a.text} × ${b.text}`).toBe(true);
   }
});
it('draws gridlines at the round labelled years of the referred axis, the today line, the gap’s years and a dashed future axis', async () => {
   const lines = (container: HTMLElement) => [...container.querySelectorAll('.main-grid')].map(line => line.getAttribute('d')!);
   const rest = (await renderChart({ focus: 'none' })).container;
   const referred = [...rest.querySelectorAll('[data-window-track] .main-tick')].filter(el => el.getAttribute('y') === String(430 - 6));
   expect(lines(rest).length).toBeGreaterThan(5);
   const xs = new Set(referred.map(el => el.getAttribute('x')));
   for (const line of lines(rest)) expect(xs.has(/^M([\d.]+)/.exec(line)![1])).toBe(true);
   const { container } = await renderChart();
   // A chapter's years on plates cover some of those labels; the lines stay (owner 2026-12-22).
   expect(lines(container)).toEqual(lines(rest));
   expect(container.querySelector('.main-today path')).toHaveAttribute('stroke', 'var(--select)');
   expect(container.querySelector('.main-today')).toHaveTextContent('Today');
   expect(container.querySelector('.main-gap-years')).toHaveTextContent('1,770years');
   expect(container.querySelector('path[stroke-dasharray="2 3"][stroke="var(--line-strong)"]')).toBeInTheDocument();
});
it('stops a lit curve that lands outside the window at the edge, dashed, and says where it went; dim ones are not drawn', async () => {
   const { container, props } = await renderChart({ focus: 'jeremiah-52', window: [-590, -560] });
   const outside = container.querySelector('[data-main-outside="left"]')!;
   expect(outside.querySelectorAll('path')).toHaveLength(2);
   expect(outside.querySelector('path:last-child')).toHaveAttribute('stroke-dasharray', '2 3');
   expect(screen.getByText(/^← Fall of Jerusalem · 607 B\.C\.E\. \(outside the period\)$/)).toBeInTheDocument();
   // The dim layer has no curve running onto the left edge.
   const edge = mainScale(props.store, props.window, props.widths).mainStart;
   for (const path of container.querySelectorAll('[data-main-curve]')) expect(path.getAttribute('d')).not.toMatch(new RegExp(`,${edge},[-\\d.]+$`));
});

it('touch: the year line starts on the focus chapter, shows a sticky readout, and its flag can be dragged', async () => {
   vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(pointer: coarse)', media: query, addEventListener: () => undefined, removeEventListener: () => undefined,
   }));
   try {
      const { container } = await renderChart({ options: { allCurves: false, hideLow: false, arrowLabels: true, yearLine: true } });
      expect(container.querySelector('.tl-year-flag')).toHaveTextContent('625 B.C.E.');
      expect(container.querySelector('.tl-year-readout')).toHaveTextContent('Year · 625 B.C.E.');
      const handle = container.querySelector('.tl-year-flag-hit')!;
      fireEvent.pointerDown(handle, { button: 0, pointerId: 1, clientX: 500 });
      fireEvent.pointerMove(handle, { pointerId: 1, clientX: 300 });
      fireEvent.pointerUp(handle, { pointerId: 1 });
      expect(container.querySelector('.tl-year-flag')).not.toHaveTextContent('625 B.C.E.');
      expect(container.querySelector('.tl-year-readout')).toHaveAttribute('data-pinned');
      // The readout is a row of its own above the chart (sticky, design I-4), and a sideways drag on it moves the year too.
      const chip = container.querySelector<HTMLElement>('.main-year-row > [data-main-year-chip]')!;
      expect(chip.closest('.main-drawing')).toBeNull();
      const before = chip.textContent;
      fireEvent.pointerDown(chip, { button: 0, pointerId: 2, clientX: 200 });
      fireEvent.pointerMove(chip, { pointerId: 2, clientX: 260 });
      fireEvent.pointerUp(chip, { pointerId: 2 });
      expect(chip.textContent).not.toBe(before);
      expect(container.querySelector('.tl-year-readout')).toHaveAttribute('data-pinned');
   } finally {
      vi.unstubAllGlobals();
   }
});
it('draws minor ticks as short unlabelled marks with no gridline, and keeps labels inside the chart', async () => {
   const { container } = await renderChart({ window: [-660, -560] });
   const marks = [...container.querySelectorAll('[data-window-track] path')].map(p => p.getAttribute('d') ?? '');
   expect(marks.some(d => /^M[\d.]+ 234\.5v3$/.test(d))).toBe(true);
   for (const tick of container.querySelectorAll<SVGTextElement>('.main-tick')) {
      const anchor = tick.getAttribute('text-anchor'), x = Number(tick.getAttribute('x')), w = textWidth(tick.textContent ?? '', 11);
      const [lo, hi] = anchor === 'start' ? [x, x + w] : anchor === 'end' ? [x - w, x] : [x - w / 2, x + w / 2];
      expect(lo).toBeGreaterThanOrEqual(0);
      expect(hi).toBeLessThanOrEqual(1128);
   }
});
it('draws no curve from a chapter that has no mark: nothing starts at the window edge (I-3)', async () => {
   const { container, props } = await renderChart({ window: [-630, -600] }, store => {
      const psalm = store.chapters().find(c => c.id === 'psalms-90')!, jeremiah = store.chapters().find(c => c.id === 'jeremiah-25')!;
      Object.assign(psalm, { refersTo: jeremiah.refersTo });
   });
   const scale = mainScale(props.store, props.window, props.widths);
   expect(container.querySelectorAll('[data-main-curve]').length).toBeGreaterThan(0);
   // Psalm 90's writing span overlaps the window, its middle does not: no mark, so no curve from the edge.
   expect(container.querySelector('[data-chapter="psalms-90"]')).toBeNull();
   for (const path of container.querySelectorAll('[data-main-curve]')) {
      const start = /^M([-\d.]+)/.exec(path.getAttribute('d') ?? '')?.[1];
      expect(Number(start)).not.toBeCloseTo(scale.mainStart, 3);
      expect(Number(start)).not.toBeCloseTo(scale.mainEnd, 3);
   }
});

it('closes a minimum-width zone and sends keyboard, toggle and drag widths in natural units at 992', async () => {
   vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(992);
   const widths = { ...defaultWidths, modern: 44, gap: 20, future: 0 };
   const { props, rerender } = await renderChart({ widths });
   const svg = screen.getByRole('img', { name: /written/ });
   expect(svg.getAttribute('viewBox')).toMatch(/^0 0 992 /);
   const modern = screen.getByRole('separator', { name: /narrow or close: Modern/i });
   expect(modern).toHaveAttribute('aria-valuenow', '39');
   for (const [zone, handle] of [
      ['modern', modern], ['gap', screen.getByRole('separator', { name: /narrow or close: Gap/i })],
   ] as const) {
      fireEvent.keyDown(handle, { key: 'ArrowRight' });
      expect(props.onZone).toHaveBeenLastCalledWith(zone, 0);
   }
   fireEvent.keyDown(modern, { key: 'ArrowLeft' });
   expect(props.onZone).toHaveBeenLastCalledWith('modern', 53);
   rerender(<MainChart {...props} widths={{ ...widths, modern: 0, gap: 0 }} />);
   fireEvent.keyDown(screen.getByRole('separator', { name: /Modern.*closed/i }), { key: 'Enter' });
   expect(props.onZone).toHaveBeenLastCalledWith('modern', 160);
   rerender(<MainChart {...props} widths={defaultWidths} />);
   vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 0, 1000, 800));
   const dragged = screen.getByRole('separator', { name: /narrow or close: Modern/i });
   Object.assign(dragged, { setPointerCapture: vi.fn() });
   fireEvent.pointerDown(dragged, { button: 0, pointerId: 1, clientX: 500 });
   fireEvent.pointerMove(dragged, { pointerId: 1, clientX: 475 });
   expect(props.onZone).toHaveBeenLastCalledWith('modern', 189);
});

it('pins the year under the mouse in a scaled 992-unit drawing', async () => {
   vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(995);
   const { container, props } = await renderChart({ window: [-630, -600],
      options: { allCurves: false, hideLow: false, arrowLabels: true, yearLine: true } });
   const host = container.querySelector('.main-drawing')!;
   vi.spyOn(host, 'getBoundingClientRect').mockReturnValue(new DOMRect(40, 0, 995, 800));
   const x = mainScale(props.store, props.window, layout.drawnZoneWidths(props.widths, 992), 992).x(-602)!;
   fireEvent.click(screen.getByRole('img', { name: /written/ }), { clientX: 40 + x * 995 / 992 });
   expect(screen.getByRole('slider', { name: 'Year line' })).toHaveValue('-602');
});
it('draws only the great powers as bands of world history, and none of the long break', async () => {
   const { container } = await renderChart({}, store => {
      const groups = store.core().groups, power = groups.find(g => g.id === 'babylonian-empire')!, events = store.events();
      groups.push({ ...power, id: 'zhou', name: { en: 'Zhou dynasty' }, short: null, kind: 'dynasty', importance: 'normal' });
      const event = { ...events.find(e => e.id === 'fall-of-babylon')!, refs: [], importance: 'normal' as const };
      vi.spyOn(store, 'events').mockReturnValue([ ...events, { ...event, id: 'confucius', when: year(-550) }, { ...event, id: 'gutenberg', when: year(1455) } ]);
   });
   expect(container.querySelector('[data-group-band="babylonian-empire"]')).not.toBeNull();
   expect(container.querySelector('[data-group-band="zhou"]')).toBeNull();
   expect(container.querySelector('[data-event="confucius"]')).not.toBeNull();
   expect(container.querySelector('[data-event="gutenberg"]')).toBeNull();
});
