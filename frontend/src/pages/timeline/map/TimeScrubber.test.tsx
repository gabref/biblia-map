import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { readyStore } from '../../../timeline/__fixtures__/testing';
import { FIRST_FILES } from '../../../timeline/views';
import { TimeScrubber } from './TimeScrubber';
import { ERA_EVERY_PX } from '../../../timeline/scale/eraLabels';

afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

async function renderScrubber({ phone = false, width = 900, person = false } = {}) {
   const store = await readyStore('all', FIRST_FILES.map);
   if (phone) vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(width < 900px)', media: query,
      addEventListener: () => undefined, removeEventListener: () => undefined }));
   vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, width, 64));
   const onYear = vi.fn();
   // A person born in an exact year (647 B.C.E.) who died "between" 591 and 571 B.C.E.
   const selected = person ? { ...store.people()[0], born: { lo: -646, hi: -646, q: 'exact' as const, p: 'year' as const },
      died: { lo: -590, hi: -570, q: 'between' as const, p: 'year' as const } } : null;
   const view = render(<TimeScrubber year={-600} onYear={onYear} powers={store.core().groups} eras={store.eras()} selected={selected} axis={store.core().axis} />);
   return { ...view, onYear, slider: screen.getByRole('slider', { name: 'Year' }) };
}

it('a second finger cancels the pending tap: lifting either finger commits no year', async () => {
   const { slider, onYear } = await renderScrubber({ phone: true, width: 360 });
   for (const order of [ [ 2, 1 ], [ 1, 2 ] ]) {
      fireEvent.pointerDown(slider, { pointerType: 'touch', pointerId: 1, clientX: 100 });
      fireEvent.pointerDown(slider, { pointerType: 'touch', pointerId: 2, clientX: 250 });
      for (const id of order) fireEvent.pointerUp(slider, { pointerType: 'touch', pointerId: id, clientX: id === 1 ? 100 : 250 });
   }
   expect(onYear).not.toHaveBeenCalled();
   // Once every finger has lifted, a single tap commits its year again.
   fireEvent.pointerDown(slider, { pointerType: 'touch', pointerId: 3, clientX: 180 });
   fireEvent.pointerUp(slider, { pointerType: 'touch', pointerId: 3, clientX: 180 });
   expect(onYear).toHaveBeenCalledTimes(1);
});
it('ignores taps that start while another finger is still down', async () => {
   const { slider, onYear } = await renderScrubber({ phone: true, width: 360 });
   fireEvent.pointerDown(slider, { pointerType: 'touch', pointerId: 1, clientX: 100 });
   fireEvent.pointerDown(slider, { pointerType: 'touch', pointerId: 2, clientX: 250 });
   fireEvent.pointerUp(slider, { pointerType: 'touch', pointerId: 2, clientX: 250 });
   fireEvent.pointerDown(slider, { pointerType: 'touch', pointerId: 3, clientX: 300 });
   fireEvent.pointerUp(slider, { pointerType: 'touch', pointerId: 3, clientX: 300 });
   expect(onYear).not.toHaveBeenCalled();
});

it('plays at the same pace on a 360px phone bar as on the 900px desktop bar', async () => {
   async function yearsAfterTicks(options: { phone?: boolean; width?: number }) {
      vi.useFakeTimers();
      const { onYear, unmount } = await renderScrubber(options);
      fireEvent.click(screen.getByRole('button', { name: 'Play' }));
      act(() => { vi.advanceTimersByTime(90 * 5); });
      const years = onYear.mock.calls.map(([ y ]) => y);
      unmount(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals();
      return years;
   }
   const desktop = await yearsAfterTicks({});
   const phone = await yearsAfterTicks({ phone: true, width: 360 });
   expect(desktop.length).toBe(5);
   expect(phone).toEqual(desktop);
});

it('labels round years on the bar, the first one inside the left edge, and the selected life exactly (MAP-3, owner rule)', async () => {
   for (const options of [ {}, { phone: true, width: 360 } ]) {
      const { slider, unmount } = await renderScrubber(options);
      const labels = [ ...slider.querySelectorAll('[data-tick] text') ];
      const years = labels.map(text => text.textContent!);
      expect(years.length).toBeGreaterThan(options.phone ? 2 : 5);
      // Nothing selected: round years only; the flag shows the current year, the axis does not repeat it (PM ruling).
      expect(years.filter(text => /\d01( |$)/.test(text))).toEqual([]);
      expect(slider.querySelector('[data-kind="selected"]')).toBeNull();
      // The first label starts at the bar's left end instead of being cut there.
      expect(labels[0]).toHaveAttribute('text-anchor', 'start');
      expect(years[0]).toMatch(/B\.C\.E\.$/);
      // Desktop: the era on the first B.C.E. label and next to C.E. (the last one before it, any within ERA_EVERY_PX of a
      // C.E. label: design r4-1, final review I-2); phones scroll, so every label has it.
      const bce = years.filter(text => !text.endsWith(' C.E.') || text.endsWith('B.C.E.'));
      if (options.phone) expect(bce.every(text => text.endsWith('B.C.E.'))).toBe(true);
      else {
         const x = (i: number) => Number(labels[i].getAttribute('x'));
         const ce = years.flatMap((text, i) => text.endsWith(' C.E.') && !text.endsWith('B.C.E.') ? [ i ] : []);
         const lastBce = ce.length ? ce[0] - 1 : -1;
         expect(years.flatMap((text, i) => i > 0 && i !== lastBce && text.endsWith('B.C.E.')
            && !ce.some(c => Math.abs(x(c) - x(i)) < ERA_EVERY_PX) ? [ text ] : [])).toEqual([]);
         if (lastBce > 0) expect(years[lastBce]).toMatch(/B\.C\.E\.$/);
      }
      unmount(); vi.restoreAllMocks(); vi.unstubAllGlobals();
   }
   // A selected person: the exact birth year in bold; the "between" death is never shown as one year.
   const { slider } = await renderScrubber({ person: true });
   const selected = [ ...slider.querySelectorAll('[data-kind="selected"] text') ].map(text => text.textContent!.replace(' B.C.E.', ''));
   expect(selected).toEqual([ '647' ]);
});

it('on a phone puts Play, the year and the 5-year steps in one strip, the 50-year steps under the bar (Astra finding 18)', async () => {
   const { container, slider } = await renderScrubber({ phone: true, width: 360 });
   const strip = container.querySelector('.map-time-strip')!;
   expect([ ...strip.querySelectorAll('button') ].map(button => button.getAttribute('aria-label') ?? button.textContent))
      .toEqual([ 'Play', 'Back 5 years', 'Forward 5 years' ]);
   expect(strip.querySelector('.map-year')).toHaveTextContent('601 B.C.E.');
   // The strip comes before the bar, the 50-year steps after it.
   const back50 = screen.getByRole('button', { name: 'Back 50 years' });
   expect(strip.compareDocumentPosition(slider) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
   expect(slider.compareDocumentPosition(back50) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});
it('on a desktop keeps Play, the four steps and the year in one row', async () => {
   const { container } = await renderScrubber();
   expect(container.querySelector('.map-time-strip')).toBeNull();
   expect([ ...container.querySelectorAll('.map-controls button') ].map(button => button.getAttribute('aria-label') ?? button.textContent))
      .toEqual([ 'Play', 'Back 50 years', 'Back 5 years', 'Forward 5 years', 'Forward 50 years' ]);
});
it('draws the great powers of the world and the kingdoms of the Bible, no other state', async () => {
   const store = await readyStore('all', FIRST_FILES.map), { groups, axis } = store.core();
   const power = groups.find(group => group.id === 'babylonian-empire')!;
   const { container } = render(<TimeScrubber year={-600} onYear={vi.fn()} eras={store.eras()} selected={null} axis={axis}
      powers={[ ...groups, { ...power, id: 'median-kingdom', name: { en: 'Kingdom of Media' }, importance: 'normal' } ]} />);
   const names = [ ...container.querySelectorAll('title') ].map(title => title.textContent);
   expect(names).toEqual(expect.arrayContaining([ 'Kingdom of Judah', 'Babylonian Empire' ]));
   expect(names).not.toContain('Kingdom of Media');
});
