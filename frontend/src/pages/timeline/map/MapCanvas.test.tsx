import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { readyStore } from '../../../timeline/__fixtures__/testing';
import { clearTimelineCache } from '../../../timeline/data/cache';
import { FIRST_FILES } from '../../../timeline/views';
import { MapCanvas, type MapCanvasProps } from './MapCanvas';
import { START_VIEW, ZOOM_MIN } from './projection';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');
beforeEach(clearTimelineCache);
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
async function renderCanvas(overrides: Partial<MapCanvasProps> = {}) {
   const store = await readyStore('all', FIRST_FILES.map);
   vi.mocked(fetch).mockImplementation(async url => {
      const file = String(url).includes('countries-110m') ? 'countries-110m' : 'land-50m';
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
   expect(vi.mocked(fetch).mock.calls.filter(([url]) => String(url).includes('land-50m'))).toHaveLength(1);
});
it('shows the lens at the start and world names at world scale', async () => {
   const { props, rerender, container } = await renderCanvas();
   expect(screen.getByText('Bible lands')).toBeVisible();
   rerender(<MapCanvas {...props} view={{ lon: 0, lat: 12, zoom: ZOOM_MIN }} />);
   expect(screen.queryByText('Bible lands')).toBeNull();
   expect(screen.getByText('Africa')).toBeVisible();
   expect(container.querySelector('[data-person]')).toBeNull();
});
it('handles the wheel over the inset as part of the map', async () => {
   const { props } = await renderCanvas();
   const wheel = new WheelEvent('wheel', { deltaY: 100, cancelable: true, bubbles: true });
   fireEvent(screen.getByText('Bible lands'), wheel);
   expect(wheel.defaultPrevented).toBe(true);
   expect(props.onView).toHaveBeenLastCalledWith(expect.objectContaining({ zoom: START_VIEW.zoom * 0.8 }));
});
