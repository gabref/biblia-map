import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CARD_CLOSE_DELAY, Tooltip } from './Tooltip';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const mouse = { pointerType: 'mouse' };

function setup(variant: 'label' | 'card') {
   render(
      <>
         <Tooltip variant={variant} delay={100} content={<p>Card text</p>}>
            <a href="/verse">John 3:16</a>
         </Tooltip>
         <p>Elsewhere</p>
      </>,
   );
   const anchor = screen.getByRole('link').parentElement!;
   fireEvent.pointerEnter(anchor, mouse);
   act(() => vi.advanceTimersByTime(100));

   return { anchor, bubble: screen.getByRole('tooltip') };
}

describe('Tooltip card (WCAG 1.4.13)', () => {
   it('stays open while the pointer moves from the trigger onto the card, and closes after it leaves both', () => {
      const { anchor, bubble } = setup('card');

      fireEvent.pointerLeave(anchor, mouse);
      act(() => vi.advanceTimersByTime(CARD_CLOSE_DELAY - 50));
      fireEvent.pointerEnter(bubble, mouse);
      act(() => vi.advanceTimersByTime(CARD_CLOSE_DELAY * 4));
      expect(screen.getByRole('tooltip')).toBeInTheDocument();

      // A press in the card (to select its text) and the trigger's blur keep it open.
      fireEvent.pointerDown(screen.getByText('Card text'), mouse);
      fireEvent.blur(screen.getByRole('link'));
      expect(screen.getByRole('tooltip')).toBeInTheDocument();

      fireEvent.pointerLeave(bubble, mouse);
      fireEvent.pointerLeave(anchor, mouse);
      act(() => vi.advanceTimersByTime(CARD_CLOSE_DELAY));
      expect(screen.queryByRole('tooltip')).toBeNull();
   });

   it('closes a moment after the pointer leaves the trigger elsewhere', () => {
      const { anchor } = setup('card');

      fireEvent.pointerLeave(anchor, mouse);
      expect(screen.getByRole('tooltip')).toBeInTheDocument();
      act(() => vi.advanceTimersByTime(CARD_CLOSE_DELAY));
      expect(screen.queryByRole('tooltip')).toBeNull();
   });

   it('is dismissed by Escape while the pointer is on it, and is hoverable by CSS (pointer events on)', () => {
      const { bubble } = setup('card');

      expect(bubble).toHaveClass('ui-tooltip--card');
      fireEvent.pointerEnter(bubble, mouse);
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(screen.queryByRole('tooltip')).toBeNull();
   });

   it('stays open when the card itself scrolls; closes when the page scrolls', () => {
      const { bubble } = setup('card');

      fireEvent.scroll(screen.getByText('Card text'));
      expect(screen.getByRole('tooltip')).toBe(bubble);
      fireEvent.scroll(window);
      expect(screen.queryByRole('tooltip')).toBeNull();
   });
});

describe('Tooltip label', () => {
   it('closes as soon as the pointer leaves the trigger', () => {
      const { anchor } = setup('label');

      fireEvent.pointerLeave(anchor, mouse);
      expect(screen.queryByRole('tooltip')).toBeNull();
   });

   it('closes on a press of the trigger', () => {
      setup('label');
      fireEvent.pointerDown(screen.getByRole('link'), mouse);
      expect(screen.queryByRole('tooltip')).toBeNull();
   });
});
