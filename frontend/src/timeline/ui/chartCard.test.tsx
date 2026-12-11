import { afterEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ChartCard, markAnchor, useChartCard } from './ChartCard';

afterEach(() => {
   vi.restoreAllMocks();
   document.documentElement.style.removeProperty('--topbar-h');
});

function Chart({ view = 'initial', selection = true, showMark = true } = {}) {
   const { card, open, dialog, close } = useChartCard<string>(view, () => selection);
   return <>
      <div className="tl-chart-scroll">
         {showMark && <button onClick={e => open('Mark', markAnchor(e.currentTarget))}>Mark</button>}
         <button onClick={e => open('Other mark', markAnchor(e.currentTarget))}>Other mark</button>
         <svg role="img" aria-label="Chart"><rect data-mark="" onClick={e => open('Bar', markAnchor(e.currentTarget))} /></svg>
         {card && <ChartCard anchor={card.anchor} name={card.item} dialog={dialog} onClose={close} details="selected">Card</ChartCard>}
      </div>
      <section id="selected"><h2>Selection</h2></section>
   </>;
}

it('flips beside a mark, places below a wide bar without overlap, and closes when scrolled out', () => {
   const root = document.documentElement;
   vi.spyOn(root, 'clientWidth', 'get').mockReturnValue(1000);
   vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(200);
   vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(100);
   root.style.setProperty('--topbar-h', '64px');
   render(<Chart />);
   const mark = screen.getByRole('button', { name: 'Mark' });
   const rect = vi.spyOn(mark, 'getBoundingClientRect').mockReturnValue(new DOMRect(900, 300, 10, 10));
   fireEvent.click(mark);
   const card = screen.getByRole('dialog', { name: 'Mark' });
   expect(card.style.left).toBe('692px');
   expect(card.style.top).toBe('300px');
   rect.mockReturnValue(new DOMRect(80, 200, 860, 30));
   fireEvent.scroll(window);
   expect(card.style.top).toBe('238px');
   rect.mockReturnValue(new DOMRect(80, 4, 860, 30));
   fireEvent.scroll(window);
   expect(card).not.toBeInTheDocument();
});

it('closes on anchor removal without waiting for another scroll or resize', async () => {
   const { rerender } = render(<Chart />);
   fireEvent.click(screen.getByRole('button', { name: 'Mark' }));
   expect(screen.getByRole('dialog')).toBeVisible();
   rerender(<Chart showMark={false} />);
   await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

it('discards cards on selection or view changes and removes Escape and outside-click listeners', () => {
   const add = vi.spyOn(document, 'addEventListener');
   const remove = vi.spyOn(document, 'removeEventListener');
   const { rerender } = render(<Chart />);
   expect(add.mock.calls.some(([type]) => type === 'keydown')).toBe(false);
   const mark = screen.getByRole('button', { name: 'Mark' });
   fireEvent.click(mark);
   const escape = add.mock.calls.find(([type]) => type === 'keydown')!;
   expect(escape[2]).not.toBe(true);
   const outside = add.mock.calls.find(([type, , capture]) => type === 'click' && capture === true)!;
   rerender(<Chart selection={false} />);
   expect(screen.queryByRole('dialog')).toBeNull();
   expect(remove.mock.calls).toContainEqual(escape);
   expect(remove.mock.calls).toContainEqual(outside);
   expect(fireEvent.keyDown(mark, { key: 'Escape' })).toBe(true);
   rerender(<Chart />);
   expect(screen.queryByRole('dialog')).toBeNull();
   fireEvent.click(mark);
   rerender(<Chart view="zoomed" />);
   rerender(<Chart />);
   expect(screen.queryByRole('dialog')).toBeNull();
});

it('leaves initial focus alone, honours a handled Escape, then restores focus to the trigger', () => {
   render(<Chart />);
   const mark = screen.getByRole('button', { name: 'Mark' });
   mark.focus();
   fireEvent.pointerEnter(mark);
   expect(screen.queryByRole('dialog')).toBeNull();
   fireEvent.click(mark);
   expect(mark).toHaveFocus();
   const other = screen.getByRole('button', { name: 'Other mark' });
   fireEvent.click(other);
   const card = screen.getByRole('dialog', { name: 'Other mark' });
   const close = within(card).getByRole('button', { name: 'Close' });
   close.focus();
   close.addEventListener('keydown', e => e.preventDefault(), { once: true });
   fireEvent.keyDown(close, { key: 'Escape' });
   expect(card).toBeVisible();
   fireEvent.keyDown(close, { key: 'Escape' });
   expect(card).not.toBeInTheDocument();
   expect(other).toHaveFocus();
   fireEvent.click(mark);
   fireEvent.click(document.body);
   expect(screen.queryByRole('dialog')).toBeNull();
   fireEvent.click(mark);
   fireEvent.scroll(mark.parentElement!);
   expect(screen.queryByRole('dialog')).toBeNull();
});

it('X focuses the chart when the clicked mark is not focusable', () => {
   render(<Chart />);
   const chart = screen.getByRole('img', { name: 'Chart' });
   fireEvent.click(chart.querySelector('[data-mark]')!);
   fireEvent.click(screen.getByRole('button', { name: 'Close' }));
   expect(chart).toHaveFocus();
   expect(chart).toHaveAttribute('tabindex', '-1');
});

it('focuses and scrolls to the selection heading without an outside click', () => {
   render(<Chart />);
   const panel = document.getElementById('selected')!;
   const scroll = vi.fn();
   panel.scrollIntoView = scroll;
   fireEvent.click(screen.getByRole('button', { name: 'Mark' }));
   fireEvent.click(screen.getByRole('link', { name: 'Details below ↓' }));
   expect(screen.getByRole('heading', { name: 'Selection' })).toHaveFocus();
   expect(scroll).toHaveBeenCalledWith({ block: 'start' });
   document.dispatchEvent(new Event('scrollend'));
});

it.each(['wheel', 'touchstart', 'keydown'] as const)('a reader %s after the jump cancels the correction (no snap back)', type => {
   Object.defineProperty(document, 'scrollingElement', { configurable: true, value: document.documentElement });
   try {
      vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(4000);
      render(<Chart />);
      const panel = document.getElementById('selected')!;
      const rect = vi.spyOn(panel, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 900, 200));
      const scroll = panel.scrollIntoView = vi.fn();
      fireEvent.click(screen.getByRole('button', { name: 'Mark' }));
      fireEvent.click(screen.getByRole('link', { name: 'Details below ↓' }));
      expect(scroll).toHaveBeenCalledTimes(1);
      window.dispatchEvent(new Event(type));
      rect.mockReturnValue(new DOMRect(0, 900, 900, 200));
      document.dispatchEvent(new Event('scrollend'));
      expect(scroll).toHaveBeenCalledTimes(1);
   } finally {
      Reflect.deleteProperty(document, 'scrollingElement');
   }
});

it.each(['scrollend', 'timeout'] as const)('corrects a moved selection panel only once via %s', mode => {
   vi.useFakeTimers();
   const proto = Object.getPrototypeOf(document);
   const scrollEndProp = Object.getOwnPropertyDescriptor(proto, 'onscrollend')!;
   if (mode === 'timeout') Reflect.deleteProperty(proto, 'onscrollend');
   Object.defineProperty(document, 'scrollingElement', { configurable: true, value: document.documentElement });
   try {
      vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(4000);
      render(<Chart />);
      const panel = document.getElementById('selected')!;
      panel.style.scrollMarginTop = '72px';
      const rect = vi.spyOn(panel, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 72, 900, 200));
      const scroll = panel.scrollIntoView = vi.fn();
      fireEvent.click(screen.getByRole('button', { name: 'Mark' }));
      fireEvent.click(screen.getByRole('link', { name: 'Details below ↓' }));
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(scroll).toHaveBeenCalledTimes(1);
      rect.mockReturnValue(new DOMRect(0, 922, 900, 200));
      if (mode === 'scrollend') document.dispatchEvent(new Event('scrollend'));
      else {
         vi.advanceTimersByTime(100);
         document.dispatchEvent(new Event('scroll'));
         vi.advanceTimersByTime(100);
         expect(scroll).toHaveBeenCalledTimes(1);
         vi.advanceTimersByTime(120);
      }
      expect(scroll).toHaveBeenCalledTimes(2);
      document.dispatchEvent(new Event('scrollend'));
      document.dispatchEvent(new Event('scroll'));
      vi.runOnlyPendingTimers();
      expect(scroll).toHaveBeenCalledTimes(2);
   } finally {
      Object.defineProperty(proto, 'onscrollend', scrollEndProp);
      Reflect.deleteProperty(document, 'scrollingElement');
      vi.useRealTimers();
   }
});
