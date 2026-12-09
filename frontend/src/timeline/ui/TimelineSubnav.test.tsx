import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { preloadPageHref } from '../../routing/pageRegistry';
import { TimelineSubnav } from './TimelineSubnav';

vi.mock('../../routing/pageRegistry', () => ({ preloadPageHref: vi.fn() }));

beforeEach(() => {
   vi.useFakeTimers();
   render(<TimelineSubnav active="main" params={{ set: 'checked' }} />);
});

afterEach(() => {
   cleanup();
   vi.clearAllMocks();
   vi.useRealTimers();
});

it('warms only the link that the pointer stays on for 120 ms', () => {
   const map = screen.getByRole('link', { name: 'Map in time' });
   const tree = screen.getByRole('link', { name: 'Family tree' });
   fireEvent.pointerEnter(map, { pointerType: 'mouse' });
   vi.advanceTimersByTime(60);
   fireEvent.pointerLeave(map, { pointerType: 'mouse' });
   fireEvent.pointerEnter(tree, { pointerType: 'mouse' });
   vi.advanceTimersByTime(119);
   expect(preloadPageHref).not.toHaveBeenCalled();

   vi.advanceTimersByTime(1);
   expect(preloadPageHref).toHaveBeenCalledExactlyOnceWith('/timeline/genealogy?set=checked');
});

it('ignores touch hover and still warms immediately on focus', () => {
   const tree = screen.getByRole('link', { name: 'Family tree' });
   fireEvent.pointerEnter(tree, { pointerType: 'touch' });
   vi.advanceTimersByTime(120);
   expect(preloadPageHref).not.toHaveBeenCalled();

   fireEvent.pointerEnter(tree, { pointerType: 'mouse' });
   fireEvent.focus(tree);
   expect(preloadPageHref).toHaveBeenCalledExactlyOnceWith('/timeline/genealogy?set=checked');
   vi.advanceTimersByTime(120);
   expect(preloadPageHref).toHaveBeenCalledOnce();
});
