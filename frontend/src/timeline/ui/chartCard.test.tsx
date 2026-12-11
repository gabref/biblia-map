import { afterEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { ChartCard, markAnchor, useChartCard } from './ChartCard';

afterEach(() => vi.restoreAllMocks());

function Chart() {
   const { card, open, dialog, dismiss } = useChartCard<string>();
   return <>
      <div className="tl-chart-scroll">
         <button onClick={e => open('Mark', markAnchor(e.currentTarget))}>Mark</button>
         <button onClick={e => open('Other mark', markAnchor(e.currentTarget))}>Other mark</button>
         {card && <ChartCard anchor={card.anchor} name={card.item} dialog={dialog} onClose={dismiss} details="selected">Card</ChartCard>}
      </div>
      <section id="selected"><h2>Selection</h2></section>
   </>;
}

it('follows the mark on page scroll, avoids the viewport edges, and stops listening on close', () => {
   const root = document.documentElement;
   vi.spyOn(root, 'clientWidth', 'get').mockReturnValue(1000);
   vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(200);
   root.style.setProperty('--topbar-h', '64px');
   render(<Chart />);
   const mark = screen.getByRole('button', { name: 'Mark' });
   const rect = vi.spyOn(mark, 'getBoundingClientRect').mockReturnValue(new DOMRect(900, 300, 10, 10));
   fireEvent.click(mark);
   const card = screen.getByRole('dialog', { name: 'Mark' });
   expect(card.style.left).toBe('692px');
   expect(card.style.top).toBe('300px');
   rect.mockReturnValue(new DOMRect(900, 50, 10, 10));
   fireEvent.scroll(window);
   expect(card.style.top).toBe('72px');
   const remove = vi.spyOn(window, 'removeEventListener');
   fireEvent.click(within(card).getByRole('button', { name: 'Close' }));
   expect(remove.mock.calls.map(c => c[0])).toEqual(expect.arrayContaining(['scroll', 'resize']));
   root.style.removeProperty('--topbar-h');
});

it('does not steal focus, replaces the previous card and closes on Escape, outside click or chart pan', () => {
   render(<Chart />);
   const mark = screen.getByRole('button', { name: 'Mark' });
   mark.focus();
   fireEvent.pointerEnter(mark);
   expect(screen.queryByRole('dialog')).toBeNull();
   fireEvent.click(mark);
   expect(mark).toHaveFocus();
   fireEvent.click(screen.getByRole('button', { name: 'Other mark' }));
   expect(screen.getByRole('dialog', { name: 'Other mark' })).toBeVisible();
   fireEvent.keyDown(mark, { key: 'Escape' });
   expect(screen.queryByRole('dialog')).toBeNull();
   fireEvent.click(mark);
   fireEvent.click(document.body);
   expect(screen.queryByRole('dialog')).toBeNull();
   fireEvent.click(mark);
   fireEvent.scroll(mark.parentElement!);
   expect(screen.queryByRole('dialog')).toBeNull();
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
});
