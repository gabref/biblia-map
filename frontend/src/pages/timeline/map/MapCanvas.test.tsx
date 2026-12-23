import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { readyStore } from '../../../timeline/__fixtures__/testing';
import { clearTimelineCache } from '../../../timeline/data/cache';
import { FIRST_FILES } from '../../../timeline/views';
import { MAP_PHONE, MapCanvas, type MapCanvasProps } from './MapCanvas';
import { BIBLE_LANDS_BBOX, coastlineProjection, coastlineTransform, fitBounds, mapProjection, START_VIEW, startView, viewBounds, ZOOM_MIN, zoomAt } from './projection';
import { TimeScrubber } from './TimeScrubber';
import { textWidth } from '../../../timeline/scale/packing';
import { TIMELINE_NARROW } from '../../../timeline/ui/TimelineFilters';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');
beforeEach(clearTimelineCache);
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
async function renderCanvas(overrides: Partial<MapCanvasProps> = {}, detailFails = false) {
   const store = await readyStore('all', FIRST_FILES.map);
   vi.mocked(fetch).mockImplementation(async url => {
      const file = /countries-110m|land-110m|land-50m/.exec(String(url))![0];
      if (detailFails && file === 'land-50m') return new Response(null, { status: 503 });
      return new Response(readFileSync('node_modules/world-atlas/' + file + '.json', 'utf8'));
   });
   const props: MapCanvasProps = { store, year: -600, view: START_VIEW, onView: vi.fn(), base: 'old', onBase: vi.fn(),
      layers: new Set([ 'terr', 'places', 'people' ]), selected: null, journey: null, legSel: null, pick: null,
      onPick: vi.fn(), onSelect: vi.fn(), lens: 'on', onLens: vi.fn(), visiblePeople: new Set([ 'daniel' ]),
      colorOf: () => 'var(--tl-c1)', ...overrides };
   const result = render(<MapCanvas {...props} />);
   await act(async () => {});
   return { ...result, props };
}
function controlAtlasIdle() {
   const frames: FrameRequestCallback[] = [], idle: IdleRequestCallback[] = [];
   vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => frames.push(callback));
   vi.stubGlobal('requestIdleCallback', (callback: IdleRequestCallback) => idle.push(callback));
   vi.stubGlobal('cancelIdleCallback', vi.fn());
   return {
      frame: () => act(() => frames.shift()!(0)),
      idleCount: () => idle.length,
      idle: () => act(async () => { idle.shift()!({ didTimeout: false, timeRemaining: () => 50 }); }),
   };
}
const detailRequests = () => vi.mocked(fetch).mock.calls.filter(([url]) => String(url).includes('land-50m'));
const mainCoast = () => screen.getByRole('img', { name: /Map in/ }).querySelector('path[stroke="var(--coast)"]')!;
it('zooms on a plain wheel and prevents page scroll', async () => {
   const { props } = await renderCanvas();
   const wheel = new WheelEvent('wheel', { deltaY: -100, clientX: 450, clientY: 280, cancelable: true, bubbles: true });
   fireEvent(screen.getByRole('img', { name: /Map in/ }).parentElement!, wheel);
   expect(wheel.defaultPrevented).toBe(true);
   expect(props.onView).toHaveBeenLastCalledWith(expect.objectContaining({ zoom: 1.875 * 1.25 }));
});
it('draws current territories, dashes uncertain edges and picks a place', async () => {
   const { container, props } = await renderCanvas();
   expect(container.querySelector('path[stroke="var(--coast)"]')?.getAttribute('d')).toMatch(/^M/);
   expect(container.querySelectorAll('[data-territory]')).toHaveLength(3);
   expect(container.querySelector('[data-territory="judah-territory"]')).toHaveAttribute('stroke-dasharray', '5 3');
   fireEvent.click(container.querySelector('[data-place="jerusalem"]')!);
   expect(props.onPick).toHaveBeenLastCalledWith({ kind: 'place', id: 'jerusalem' });
});
it('marks the picked place in any year and at any zoom, and moves none of the others', async () => {
   const marks = (container: HTMLElement) => [ ...container.querySelectorAll('[data-place]') ].map(mark => mark.outerHTML);
   const { container, props, rerender } = await renderCanvas({ lens: 'off' });
   const before = marks(container), { store } = props;
   const core = store.core(), hidden = { ...core.places.find(place => place.id === 'ur')!, id: 'far-away', name: { en: 'Far away', it: 'Lontano' },
      when: null, known: [ 1400, 1500 ] as [ number, number ], importance: 'minor' as const, lon: 20, lat: 30 };
   const other = Object.create(store, { core: { value: () => ({ ...core, places: [ ...core.places, hidden ] }) } }) as typeof store;
   rerender(<MapCanvas {...props} store={other} />);
   expect(marks(container)).toEqual(before);
   rerender(<MapCanvas {...props} store={other} pick={{ kind: 'place', id: 'far-away' }} />);
   const mark = container.querySelector('[data-place="far-away"]')!;
   expect(mark).toHaveTextContent('Far away');
   // Hollow, inside the ring of a selection: it is not there in this year.
   expect([ ...mark.querySelectorAll('circle') ].map(circle => circle.getAttribute('fill'))).toEqual([ 'var(--select-soft)', 'none' ]);
   expect(marks(container).filter(html => !html.includes('far-away'))).toEqual(before);
   // The layer of the places is still the reader's to turn off.
   rerender(<MapCanvas {...props} store={other} pick={{ kind: 'place', id: 'far-away' }} layers={new Set([ 'terr' ])} />);
   expect(container.querySelector('[data-place="far-away"]')).toBeNull();
});
it('keeps the coastline path when panning or zooming within a detail level', async () => {
   const schedule = controlAtlasIdle();
   const { props, rerender } = await renderCanvas({ lens: 'off' });
   const coast = mainCoast;
   const overview = coast().getAttribute('d');
   expect(overview).toMatch(/^M/);
   const transform = coast().parentElement!.getAttribute('transform');
   rerender(<MapCanvas {...props} view={{ lon: 34, lat: 32, zoom: 1.5 }} />);
   expect(coast()).toHaveAttribute('d', overview);
   expect(coast().parentElement).not.toHaveAttribute('transform', transform);
   rerender(<MapCanvas {...props} view={{ ...START_VIEW, zoom: 3 }} lens="on" />);
   expect(coast()).toHaveAttribute('d', overview);
   expect(detailRequests()).toHaveLength(0);
   schedule.frame(); schedule.frame();
   await schedule.idle(); // Start fetch.
   await schedule.idle(); // Start decoding.
   expect(coast()).toHaveAttribute('d', overview);
   await schedule.idle(); // Project and reveal detail.
   expect(coast()).not.toHaveAttribute('d', overview);
   const fine = coast().getAttribute('d');
   expect(fine).toMatch(/^M/);
   expect(document.querySelector('.map-lens path[stroke="var(--coast)"]')).toHaveAttribute('d', fine);
   rerender(<MapCanvas {...props} view={{ lon: 35, lat: 33, zoom: 4 }} />);
   expect(coast()).toHaveAttribute('d', fine);
   rerender(<MapCanvas {...props} />);
   expect(coast()).toHaveAttribute('d', overview);
   rerender(<MapCanvas {...props} view={{ ...START_VIEW, zoom: 3 }} />);
   expect(coast()).toHaveAttribute('d', fine);
   expect(detailRequests()).toHaveLength(1);
});
it.each([ false, true ])('prefetches only after the overview has had a paint, including phone=%s', async phone => {
   if (phone) phoneStage(390, 496);
   const schedule = controlAtlasIdle();
   await renderCanvas(phone ? { lens: 'off', view: startView({ w: 390, h: 496 }) } : {});
   const overview = mainCoast().getAttribute('d');
   expect(overview).toMatch(/^M/);
   if (!phone) expect(document.querySelector('.map-lens path[stroke="var(--coast)"]')).toHaveAttribute('d', overview);
   expect(schedule.idleCount()).toBe(0);
   schedule.frame();
   expect(schedule.idleCount()).toBe(0);
   schedule.frame();
   expect(detailRequests()).toHaveLength(0);
   await schedule.idle();
   expect(detailRequests()).toHaveLength(1);
   await schedule.idle();
   await schedule.idle();
   expect(mainCoast()).toHaveAttribute('d', overview);
   if (!phone) expect(document.querySelector('.map-lens path[stroke="var(--coast)"]')).not.toHaveAttribute('d', overview);
});
it('keeps the overview in both maps without an error when the detail fetch fails', async () => {
   const schedule = controlAtlasIdle();
   await renderCanvas({ view: { ...START_VIEW, zoom: 3 } }, true);
   const overview = mainCoast().getAttribute('d');
   expect(overview).toMatch(/^M/);
   schedule.frame(); schedule.frame();
   await schedule.idle();
   expect(detailRequests()).toHaveLength(1);
   expect(mainCoast()).toHaveAttribute('d', overview);
   expect(document.querySelector('.map-lens path[stroke="var(--coast)"]')).toHaveAttribute('d', overview);
   expect(screen.queryByRole('alert')).toBeNull();
   expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
});
it('aligns the coastline transform with the marker projection on both stage sizes', () => {
   const position = [ 44.4, 32.5 ] as [number, number];
   const [ x, y ] = coastlineProjection(16)(position)!;
   for (const size of [ { w: 900, h: 560 }, { w: 390, h: 496 } ]) {
      const view = { lon: 38, lat: 32, zoom: 3 };
      const [ , tx, ty, scale ] = coastlineTransform(view, size).match(/translate\((\S+) (\S+)\) scale\((\S+)\)/)!.map(Number);
      const [ px, py ] = mapProjection(view, size.w, size.h)(position)!;
      expect(x * scale + tx).toBeCloseTo(px, 8);
      expect(y * scale + ty).toBeCloseTo(py, 8);
   }
});
it('requests borders only when needed and suppresses ancient layers on Today', async () => {
   const { props, rerender, container } = await renderCanvas();
   const requested = () => vi.mocked(fetch).mock.calls.filter(([url]) => String(url).includes('countries-110m'));
   expect(requested()).toHaveLength(0);
   rerender(<MapCanvas {...props} base="new" />);
   await waitFor(() => expect(requested()).toHaveLength(1));
   expect(container.querySelector('[data-territory]')).toBeNull();
   expect(container.querySelector('[data-person]')).toBeNull();
   await waitFor(() => expect(container.querySelector('path[stroke="var(--accent)"]')).toHaveAttribute('stroke-dasharray', '5 3'));
   rerender(<MapCanvas {...props} />);
   rerender(<MapCanvas {...props} base="new" />);
   await act(async () => {});
   expect(requested()).toHaveLength(1);
});
it('shows the lens at the start and world names at world scale', async () => {
   const { props, rerender, container } = await renderCanvas();
   expect(screen.getByText('Bible lands')).toBeVisible();
   rerender(<MapCanvas {...props} view={{ lon: 0, lat: 12, zoom: ZOOM_MIN }} />);
   expect(container.querySelector('.map-lens')).toBeNull();
   expect(screen.getByText('Africa')).toBeVisible();
   // Where to zoom in: the Bible lands framed, with their name.
   expect(container.querySelector('.map-bible-lands rect')).toHaveAttribute('stroke-dasharray', '3 3');
   expect(container.querySelector('.map-bible-lands')).toHaveTextContent('Bible lands');
   // Only Rome and Jerusalem keep a name at world zoom (review m-6).
   const named = [ ...container.querySelectorAll('[data-place] text') ].map(text => text.closest('[data-place]')!.getAttribute('data-place'));
   expect(named.every(id => id === 'rome' || id === 'jerusalem')).toBe(true);
   expect(container.querySelector('[data-person]')).toBeNull();
});
function frameCentre(container: HTMLElement): [ number, number ] {
   const mark = container.querySelector('.map-lens-frame-mark')!, n = (name: string) => Number(mark.getAttribute(name));
   return [ n('x') + n('width') / 2, n('y') + n('height') / 2 ];
}
it('writes no name of the main map under the lens', async () => {
   const spots = (container: HTMLElement) => Array.from(container.querySelectorAll('[data-place]'), mark => {
      const [ x, y ] = mark.getAttribute('transform')!.match(/-?[\d.]+/g)!.map(Number), label = mark.querySelector('text');
      return { id: mark.getAttribute('data-place'), x, y, from: label && x + Number(label.getAttribute('x')), width: textWidth(label?.textContent ?? '', 11) };
   });
   let lens = new DOMRect(0, 0, 0, 0);
   vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      return this.classList.contains('map-lens') ? lens : new DOMRect(0, 0, 900, 560);
   });
   const free = await renderCanvas();
   // A place with its name on the right: the lens is put just past its dot.
   const place = spots(free.container).find(({ x, from }) => from !== null && from > x)!;
   free.unmount();
   lens = new DOMRect(place.x + 5, place.y - 60, 190, 250);

   const { container } = await renderCanvas();
   // The letters stand on a line 3 above the dot and are 8 high.
   const under = spots(container).filter(({ from, width, y }) => from !== null && from < lens.right && from + width > lens.left
      && y - 3 > lens.top && y - 11 < lens.bottom);

   expect(under).toEqual([]);
});
it('moves the lens by its frame on the map, inside the lens and with the arrow keys, and resets it (MAP-1)', async () => {
   const onLensCentre = vi.fn();
   const { props, rerender, container } = await renderCanvas({ lensCentre: [ 35.3, 32.1 ], onLensCentre });
   const frame = screen.getByRole('group', { name: /Lens frame/ });
   expect(container.querySelector('.map-lens-frame-mark')).not.toBeNull();
   // The map drags the frame: a press on it past 4 px (review C-1). 18.75 px per degree of longitude, 23.33 per degree
   // of latitude at the start view (jsdom: 1 CSS px = 1 unit).
   const [ x, y ] = frameCentre(container), map = surface();
   fireEvent.pointerDown(map, { button: 0, pointerId: 1, isPrimary: true, clientX: x, clientY: y });
   fireEvent.pointerMove(map, { pointerId: 1, buttons: 1, clientX: x + 37.5, clientY: y - 70 });
   fireEvent.pointerUp(map, { pointerId: 1, clientX: x + 37.5, clientY: y - 70 });
   expect(onLensCentre).toHaveBeenLastCalledWith([ 37.3, 35.1 ]);
   // The map itself did not pan, and the click that ends the drag picks nothing.
   expect(props.onView).not.toHaveBeenCalled();
   fireEvent.click(map);
   expect(props.onPick).not.toHaveBeenCalled();
   fireEvent.keyDown(frame, { key: 'ArrowLeft' });
   expect(onLensCentre).toHaveBeenLastCalledWith([ 34.8, 32.1 ]);
   fireEvent.keyDown(frame, { key: 'ArrowUp' });
   expect(onLensCentre).toHaveBeenLastCalledWith([ 35.3, 32.6 ]);
   // Inside the lens the drawing follows the pointer: dragging right looks further west. 67.5 px per degree.
   const lens = container.querySelector('.map-lens svg')!;
   fireEvent.pointerDown(lens, { button: 0, pointerId: 2, isPrimary: true, clientX: 100, clientY: 100 });
   fireEvent.pointerMove(lens, { pointerId: 2, clientX: 167.5, clientY: 100 });
   fireEvent.pointerUp(lens, { pointerId: 2, clientX: 167.5, clientY: 100 });
   expect(onLensCentre).toHaveBeenLastCalledWith([ 34.3, 32.1 ]);
   // The click that ends a drag does not clear the picked place.
   fireEvent.click(lens);
   expect(props.onPick).not.toHaveBeenCalled();
   expect(screen.queryByRole('button', { name: 'Bring the lens back to the Bible lands' })).toBeNull();
   // A jitter of a tenth of a degree is still home: no reset, still "Bible lands" (review I-2).
   rerender(<MapCanvas {...props} lensCentre={[ 35.4, 32.05 ]} onLensCentre={onLensCentre} />);
   expect(screen.queryByRole('button', { name: 'Bring the lens back to the Bible lands' })).toBeNull();
   rerender(<MapCanvas {...props} lensCentre={[ 44.4, 32.5 ]} onLensCentre={onLensCentre} />);
   // Moved: named after the nearest region, with a button that brings it back. Only the name is announced (n-1).
   expect(screen.getByText('Babylonia')).toBeVisible();
   expect(screen.getByText('Babylonia').closest('[aria-live]')).toHaveTextContent(/^Babylonia$/);
   expect(container.querySelector('.map-lens-zoom')!.closest('[aria-live]')).toBeNull();
   fireEvent.click(screen.getByRole('button', { name: 'Bring the lens back to the Bible lands' }));
   expect(onLensCentre).toHaveBeenLastCalledWith([ 35.3, 32.1 ]);
});
it('lets a click on the frame pick what is under it, and a small jitter does not move the lens (review C-1, I-2)', async () => {
   const onLensCentre = vi.fn();
   const { props, container } = await renderCanvas({ lensCentre: [ 35.3, 32.1 ], onLensCentre, visiblePeople: new Set([ 'jeremiah' ]) });
   const [ x, y ] = frameCentre(container), map = surface();
   const person = container.querySelector('[data-person="jeremiah"]')!;
   const [ , px, py ] = /translate\(([-\d.e]+)px, ([-\d.e]+)px\)/.exec((person as SVGGElement).style.transform)!.map(Number);
   const mark = container.querySelector('.map-lens-frame-mark')!, n = (name: string) => Number(mark.getAttribute(name));
   // Jeremiah is in Jerusalem, under the frame.
   expect(px).toBeGreaterThan(n('x')); expect(px).toBeLessThan(n('x') + n('width'));
   expect(py).toBeGreaterThan(n('y')); expect(py).toBeLessThan(n('y') + n('height'));
   fireEvent.pointerDown(map, { button: 0, pointerId: 1, isPrimary: true, clientX: px, clientY: py });
   fireEvent.pointerMove(map, { pointerId: 1, buttons: 1, clientX: px + 2, clientY: py + 1 });
   fireEvent.pointerUp(map, { pointerId: 1, clientX: px + 2, clientY: py + 1 });
   fireEvent.click(person);
   expect(props.onSelect).toHaveBeenCalledWith('jeremiah');
   expect(onLensCentre).not.toHaveBeenCalled();
   // Two fingers on the frame pinch the map; the lens stays (review I-5).
   touch('pointerDown', map, 1, x, y);
   touch('pointerDown', map, 2, x + 40, y);
   touch('pointerMove', map, 2, x + 80, y);
   touch('pointerUp', map, 2, x + 80, y);
   touch('pointerUp', map, 1, x, y);
   expect(onLensCentre).not.toHaveBeenCalled();
});
it('keeps part of the frame on the map when the arrow keys push it out (review I-1)', async () => {
   const onLensCentre = vi.fn();
   const { props, rerender } = await renderCanvas({ lensCentre: [ 35.3, 32.1 ], onLensCentre });
   let centre: [ number, number ] = [ 35.3, 32.1 ];
   for (let i = 0; i < 80; i++) {
      fireEvent.keyDown(screen.getByRole('group', { name: /Lens frame/ }), { key: 'ArrowRight' });
      centre = onLensCentre.mock.lastCall![0];
      rerender(<MapCanvas {...props} lensCentre={centre} onLensCentre={onLensCentre} />);
   }
   // The frame stopped at the right edge with its focus handle still there.
   expect(screen.getByRole('group', { name: /Lens frame/ })).toBeInTheDocument();
   expect(centre[0]).toBeLessThan(35.3 + 40 * 0.5);
});
it('places people labels in the same collision set as the place labels, so they never cover a place name', async () => {
   const { container } = await renderCanvas({ visiblePeople: new Set([ 'daniel', 'jeremiah', 'nebuchadnezzar', 'ezekiel' ]) });
   const svg = screen.getByRole('img', { name: /Map in/ });
   const box = (x: number, y: number, text: Element, h: number) => ({ x, y: y - 10, w: textWidth(text.textContent ?? ''), h });
   const places = [ ...svg.querySelectorAll('[data-place]') ].flatMap(g => {
      const text = g.querySelector('text');
      if (!text) return [];
      const [ , tx, ty ] = /translate\(([-\d.e]+) ([-\d.e]+)\)/.exec(g.getAttribute('transform')!)!.map(Number);
      return [ { name: text.textContent, ...box(tx + Number(text.getAttribute('x')), ty + Number(text.getAttribute('y')), text, 13) } ];
   });
   const people = [ ...svg.querySelectorAll('[data-person]') ].flatMap(g => {
      const text = g.querySelector('text');
      if (!text) return [];
      const [ , tx, ty ] = /translate\(([-\d.e]+)px, ([-\d.e]+)px\)/.exec((g as SVGGElement).style.transform)!.map(Number);
      return [ { name: text.textContent, ...box(tx + Number(text.getAttribute('x')), ty + Number(text.getAttribute('y')), text, 12) } ];
   });
   expect(places.length).toBeGreaterThan(0);
   expect(container.querySelectorAll('[data-person]').length).toBeGreaterThan(0);
   // The check needs person labels to compare: a known one is drawn.
   expect(people.map(p => p.name)).toContain('Daniel');
   for (const person of people) for (const place of places) {
      const overlap = person.x < place.x + place.w && place.x < person.x + person.w && person.y < place.y + place.h && place.y < person.y + person.h;
      expect(overlap, `${person.name} over ${place.name}`).toBe(false);
   }
});
it('handles the wheel over the inset as part of the map', async () => {
   const { props } = await renderCanvas();
   const wheel = new WheelEvent('wheel', { deltaY: 100, cancelable: true, bubbles: true });
   fireEvent(screen.getByText('Bible lands'), wheel);
   expect(wheel.defaultPrevented).toBe(true);
   expect(props.onView).toHaveBeenLastCalledWith(expect.objectContaining({ zoom: START_VIEW.zoom * 0.8 }));
});

function touch(type: 'pointerDown' | 'pointerMove' | 'pointerUp', target: Element, id: number, x: number, y = 100) {
   fireEvent[type](target, { pointerId: id, pointerType: 'touch', isPrimary: id === 1, button: 0,
      buttons: type === 'pointerUp' ? 0 : 1, clientX: x, clientY: y });
}
function phoneStage(w: number, h: number) {
   vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === MAP_PHONE, media: query,
      addEventListener: () => undefined, removeEventListener: () => undefined }));
   vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(w);
   vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(h);
}
afterEach(() => vi.unstubAllGlobals());
const surface = () => screen.getByRole('group', { name: /^Map navigation/ });

it('uses both fingers once per frame, including a move immediately before release', async () => {
   const { props, rerender } = await renderCanvas();
   const frame = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(1);
   touch('pointerDown', surface(), 1, 400);
   touch('pointerDown', surface(), 2, 500);
   touch('pointerMove', surface(), 1, 390);
   touch('pointerMove', surface(), 2, 600);
   expect(frame).toHaveBeenCalledTimes(1);
   expect(props.onView).not.toHaveBeenCalled();
   frame.mock.calls[0][0](0);
   const view = vi.mocked(props.onView).mock.lastCall![0];
   expect(props.onView).toHaveBeenCalledTimes(1);
   expect(view.zoom).toBeCloseTo(START_VIEW.zoom * 2.1);
   // The place first under the fingers (x 450) follows their new midpoint (x 495).
   const expected = zoomAt(START_VIEW, 2.1, [ 450, 100 ]);
   expect(view.lon).toBeCloseTo(expected.lon - 45 / (10 * expected.zoom));
   rerender(<MapCanvas {...props} view={view} />);
   touch('pointerMove', surface(), 2, 590);
   touch('pointerUp', surface(), 2, 590);
   touch('pointerUp', surface(), 1, 390);
   fireEvent.click(surface());
   expect(props.onPick).not.toHaveBeenCalled();
   expect(frame).toHaveBeenCalledTimes(2);
   frame.mock.calls[1][0](16);
   expect(props.onView).toHaveBeenCalledTimes(2);
   expect(props.onView).toHaveBeenLastCalledWith(expect.objectContaining({ zoom: START_VIEW.zoom * 2 }));
});
it('keeps pinching when React renders an earlier frame after two frames were sent', async () => {
   const { props, rerender } = await renderCanvas();
   const frame = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(42);
   const cancel = vi.spyOn(window, 'cancelAnimationFrame');
   const onView = vi.mocked(props.onView);
   touch('pointerDown', surface(), 1, 400);
   touch('pointerDown', surface(), 2, 500);
   touch('pointerMove', surface(), 2, 550);
   frame.mock.calls[0][0](0);
   touch('pointerMove', surface(), 2, 575);
   frame.mock.calls[1][0](16);
   expect(onView).toHaveBeenCalledTimes(2);
   const [ [ first ], [ second ] ] = onView.mock.calls;
   expect(first.zoom).toBeLessThan(second.zoom);

   touch('pointerMove', surface(), 2, 600);
   rerender(<MapCanvas {...props} view={first} />);
   expect(cancel).not.toHaveBeenCalledWith(42);
   frame.mock.calls[2][0](32);
   expect(onView).toHaveBeenLastCalledWith(expect.objectContaining({ zoom: START_VIEW.zoom * 2 }));

   rerender(<MapCanvas {...props} view={second} />);
   touch('pointerMove', surface(), 2, 615);
   expect(frame).toHaveBeenCalledTimes(4);
   frame.mock.calls[3][0](48);
   expect(onView).toHaveBeenCalledTimes(4);
});
it('does not apply a queued pinch over a newer external view', async () => {
   const { props, rerender } = await renderCanvas();
   const frame = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(42);
   const cancel = vi.spyOn(window, 'cancelAnimationFrame');
   touch('pointerDown', surface(), 1, 400);
   touch('pointerDown', surface(), 2, 500);
   touch('pointerMove', surface(), 2, 600);
   rerender(<MapCanvas {...props} view={{ ...START_VIEW, lon: 35 }} />);
   expect(cancel).toHaveBeenCalledWith(42);
   frame.mock.calls[0][0](0);
   expect(props.onView).not.toHaveBeenCalled();
});
it('zooms in at a double tap, and only for two taps close together', async () => {
   const { props } = await renderCanvas();
   const tap = (x: number) => { touch('pointerDown', surface(), 1, x); touch('pointerUp', surface(), 1, x); };
   tap(450);
   expect(props.onView).not.toHaveBeenCalled();
   tap(450);
   expect(vi.mocked(props.onView).mock.lastCall![0].zoom).toBeCloseTo(START_VIEW.zoom * 1.5625);
   vi.mocked(props.onView).mockClear();
   tap(100); tap(300);
   expect(props.onView).not.toHaveBeenCalled();
});
it('fits the Bible lands on a phone stage, Babylon included', () => {
   const size = { w: 390, h: 496 };
   const [ west, south, east, north ] = viewBounds(fitBounds(BIBLE_LANDS_BBOX, undefined, size), size.w, size.h);
   expect([ west <= 44.4, east >= 44.4, south <= 32.5, north >= 32.5 ]).toEqual([ true, true, true, true ]);
   expect(west).toBeLessThanOrEqual(24);
   expect(startView(size)).toEqual(fitBounds(BIBLE_LANDS_BBOX, undefined, size));
   expect(startView()).toEqual(START_VIEW);
});
it('draws the measured stage at 1:1 on a phone and reports it', async () => {
   phoneStage(390, 496);
   const size = { w: 390, h: 496 }, onSize = vi.fn();
   const { props } = await renderCanvas({ onSize, view: startView(size) });
   expect(screen.getByRole('img', { name: /Map in/ })).toHaveAttribute('viewBox', '0 0 390 496');
   expect(onSize).toHaveBeenLastCalledWith(size);
   expect(screen.getByText('Start view')).toBeVisible();
   // Tools: "+" on top of the vertical stack; no "Enlarge" (the stage already takes the screen).
   const zoom = screen.getByRole('group', { name: 'Map zoom' });
   expect(within(zoom).getAllByRole('button')[0]).toHaveAccessibleName('Zoom in');
   expect(screen.queryByRole('button', { name: 'Enlarge the map' })).toBeNull();
   fireEvent.click(within(zoom).getByRole('button', { name: 'Zoom in' }));
   expect(vi.mocked(props.onView).mock.lastCall![0]).toEqual(zoomAt(startView(size), 1.25, [ 195, 248 ], size));
   fireEvent.click(within(zoom).getByRole('button', { name: 'Whole world' }));
   expect(vi.mocked(props.onView).mock.lastCall![0].zoom).toBeCloseTo(390 / 3600);
});

function renderScrubber() {
   const onYear = vi.fn();
   render(<TimeScrubber year={-600} onYear={onYear} powers={[]} eras={[]} selected={null}
      axis={{ start: -4026, end: 2026, zones: [ { id: 'modern', from: 1914, to: 2026 } ] } as never} />);
   return { onYear, bar: screen.getByRole('slider', { name: 'Year' }) };
}
it('time bar: a touch scrubs only after 6px of horizontal movement, and a tap sets the year', () => {
   const { onYear, bar } = renderScrubber();
   touch('pointerDown', bar, 1, 450);
   expect(onYear).not.toHaveBeenCalled();
   touch('pointerMove', bar, 1, 455);
   expect(onYear).not.toHaveBeenCalled();
   touch('pointerMove', bar, 1, 470);
   expect(onYear).toHaveBeenCalledTimes(1);
   touch('pointerUp', bar, 1, 470);
   expect(onYear).toHaveBeenCalledTimes(1);
   onYear.mockClear();
   // A vertical drag that the browser takes over for the page scroll ends in pointercancel: no year change.
   touch('pointerDown', bar, 1, 300);
   fireEvent.pointerCancel(bar, { pointerId: 1, pointerType: 'touch' });
   expect(onYear).not.toHaveBeenCalled();
   touch('pointerDown', bar, 1, 300);
   touch('pointerUp', bar, 1, 300);
   expect(onYear).toHaveBeenCalledTimes(1);
});
it('time bar: the mouse still scrubs on press', () => {
   const { onYear, bar } = renderScrubber();
   fireEvent.pointerDown(bar, { pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, clientX: 450 });
   expect(onYear).toHaveBeenCalledTimes(1);
});
it.each([ [ 'a phone held sideways (MAP_PHONE)', MAP_PHONE ], [ 'a tablet (narrow)', TIMELINE_NARROW ] ])(
   'time bar: %s gets the 1:1 phone bar', (_, rule) => {
   vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === rule, media: query,
      addEventListener: () => undefined, removeEventListener: () => undefined }));
   vi.spyOn(SVGElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 812, height: 64 } as DOMRect);
   const { bar } = renderScrubber();
   expect(bar.getAttribute('viewBox')).toBe('0 0 812 64');
   vi.unstubAllGlobals();
});
it('on a tablet the scaled-down 900:560 stage grows its labels so they render at 11px', async () => {
   vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === TIMELINE_NARROW, media: query,
      addEventListener: () => undefined, removeEventListener: () => undefined }));
   vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 719.5, height: 448 } as DOMRect);
   const { container } = await renderCanvas();
   const stage = container.querySelector<HTMLElement>('.map-stage')!;
   expect(Number(stage.style.getPropertyValue('--map-label-scale'))).toBeCloseTo(900 / 719.5);
   // The viewBox stays 900:560 (only phones draw the measured stage).
   expect(screen.getByRole('img', { name: /Map in/ }).getAttribute('viewBox')).toBe('0 0 900 560');
   vi.unstubAllGlobals();
});
