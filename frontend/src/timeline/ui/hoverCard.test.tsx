import { afterEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { HoverCard } from './HoverCard';

afterEach(() => vi.restoreAllMocks());

function mockHost(rect: { left: number; top: number }) {
   return vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockReturnValue({
      getBoundingClientRect: () => ({ ...rect, width: 100, height: 100, right: 0, bottom: 0, x: rect.left, y: rect.top }),
   } as unknown as Element);
}

it('follows its host when the page scrolls, and stops listening once closed', () => {
   const host = { left: 100, top: 300 };
   mockHost(host);
   const { unmount } = render(<HoverCard x={10} y={20} viewWidth={1000} viewHeight={500}>Card</HoverCard>);
   expect(screen.getByRole('tooltip').style.top).toBe('328px');
   host.top = 150;
   fireEvent.scroll(window);
   expect(screen.getByRole('tooltip').style.top).toBe('178px');
   const remove = vi.spyOn(window, 'removeEventListener');
   unmount();
   expect(remove.mock.calls.map(c => c[0])).toEqual(expect.arrayContaining([ 'scroll', 'resize' ]));
});

it('flips to the left of the pointer without depending on the viewport width', () => {
   mockHost({ left: 0, top: 0 });
   Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: 1000 });
   render(<HoverCard x={900} y={0} viewWidth={1000} viewHeight={500}>Card</HoverCard>);
   const style = screen.getByRole('tooltip').style;
   // Anchored by its right edge, 8px left of the pointer, so its width does not shrink to the 100px left of the edge.
   expect(style.right).toBe('108px');
   expect(style.left).toBe('');
   expect(style.transform).toBe('');
});

it('prefers above, but moves beside the mark before it can cross the sticky top bar', () => {
   const host = { left: 100, top: 200 };
   mockHost(host);
   vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(100);
   const root = document.documentElement;
   root.style.setProperty('--topbar-h', '64px');
   try {
      render(<HoverCard x={10} y={20} viewWidth={1000} viewHeight={500} above>Card</HoverCard>);
      const tip = screen.getByRole('tooltip');
      expect(tip.style.top).toBe('112px');
      host.top = 105;
      fireEvent.scroll(window);
      expect(tip.style.top).toBe('75px');
      host.top = 0;
      fireEvent.scroll(window);
      expect(tip.style.top).toBe('64px');
   } finally {
      root.style.removeProperty('--topbar-h');
   }
});
