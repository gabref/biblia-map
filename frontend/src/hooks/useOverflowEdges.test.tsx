import { act, fireEvent, render } from '@testing-library/react';
import { useRef } from 'react';
import { expect, it } from 'vitest';
import { useOverflowEdges } from './useOverflowEdges';

function Strip(): React.ReactElement {
   const ref = useRef<HTMLDivElement>(null);
   useOverflowEdges(ref);
   return <div ref={ref} data-testid="strip" />;
}
function size(el: HTMLElement, client: number, scroll: number) {
   Object.defineProperty(el, 'clientWidth', { configurable: true, value: client });
   Object.defineProperty(el, 'scrollWidth', { configurable: true, value: scroll });
}

it('marks only the edges with content hidden behind them', () => {
   const { getByTestId, rerender } = render(<Strip />);
   const strip = getByTestId('strip');
   // Everything fits: no fade on either side.
   expect(strip.dataset).toMatchObject({ overflowStart: 'false', overflowEnd: 'false' });
   size(strip, 300, 500);
   act(() => { fireEvent.scroll(strip); });
   expect(strip.dataset).toMatchObject({ overflowStart: 'false', overflowEnd: 'true' });
   strip.scrollLeft = 100;
   act(() => { fireEvent.scroll(strip); });
   expect(strip.dataset).toMatchObject({ overflowStart: 'true', overflowEnd: 'true' });
   // Scrolled to the end: the fade is on the start side only.
   strip.scrollLeft = 200;
   act(() => { fireEvent.scroll(strip); });
   expect(strip.dataset).toMatchObject({ overflowStart: 'true', overflowEnd: 'false' });
   rerender(<Strip />);
});
