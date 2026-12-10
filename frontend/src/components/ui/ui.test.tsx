import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useTheme } from '../../hooks/useTheme';
import { Chip, ReferenceChip, Sheet, TabPanel, Tabs, ThemeToggle, ToastProvider, useToast, VerseCard } from './index';

type Kind = 'refs' | 'notes' | 'all';

function TabsHarness(): React.ReactElement {
   const [ value, setValue ] = useState<Kind>('refs');

   return (
      <>
         <Tabs
            label="Reference type"
            idBase="t"
            value={value}
            onChange={setValue}
            items={[
               { value: 'refs', label: 'Cross refs' },
               { value: 'notes', label: 'Study notes', disabled: true },
               { value: 'all', label: 'All' },
            ]}
         />
         <TabPanel idBase="t" value="refs" activeValue={value}>
            refs panel
         </TabPanel>
         <TabPanel idBase="t" value="all" activeValue={value}>
            all panel
         </TabPanel>
      </>
   );
}

describe('Tabs', () => {
   it('moves selection with arrow keys, skipping disabled tabs, and links the panel', () => {
      render(<TabsHarness />);

      const first = screen.getByRole('tab', { name: 'Cross refs' });

      expect(first).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByRole('tabpanel')).toHaveTextContent('refs panel');

      fireEvent.keyDown(first, { key: 'ArrowRight' });

      const last = screen.getByRole('tab', { name: 'All' });

      expect(last).toHaveAttribute('aria-selected', 'true');
      expect(last).toHaveFocus();
      expect(screen.getByRole('tabpanel')).toHaveAccessibleName('All');
   });
});

describe('Tabs on a narrow screen', () => {
   const scrollIntoView = vi.fn();

   afterEach(() => {
      vi.restoreAllMocks();
      scrollIntoView.mockClear();
      delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
   });

   function overflow(scrollWidth: number, clientWidth: number): void {
      vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(scrollWidth);
      vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(clientWidth);
   }

   it('flags overflow at the end, then at the start once scrolled', () => {
      overflow(600, 300);
      render(<TabsHarness />);

      const list = screen.getByRole('tablist');

      expect(list).toHaveAttribute('data-overflow-end', 'true');
      expect(list).toHaveAttribute('data-overflow-start', 'false');

      list.scrollLeft = 300;
      fireEvent.scroll(list);

      expect(list).toHaveAttribute('data-overflow-end', 'false');
      expect(list).toHaveAttribute('data-overflow-start', 'true');
   });

   it('flags no overflow when the tabs fit', () => {
      overflow(300, 300);
      render(<TabsHarness />);

      expect(screen.getByRole('tablist')).toHaveAttribute('data-overflow-end', 'false');
   });

   it('scrolls only the tab list sideways on mount (instantly) and on a change', () => {
      const scrollTo = vi.fn();

      Element.prototype.scrollTo = scrollTo;
      Element.prototype.scrollIntoView = scrollIntoView;
      overflow(600, 300);
      vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockReturnValue(500);
      vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(100);

      const windowScroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);

      render(<TabsHarness />);

      expect(scrollTo).toHaveBeenCalledTimes(1);
      expect(scrollTo).toHaveBeenCalledWith({ left: 300, behavior: 'auto' });
      scrollTo.mockClear();

      fireEvent.keyDown(screen.getByRole('tab', { name: 'Cross refs' }), { key: 'ArrowRight' });

      expect(scrollTo).toHaveBeenCalledTimes(1);
      expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ left: 300 }));
      expect(scrollTo.mock.contexts[0]).toBe(screen.getByRole('tablist'));
      expect(scrollIntoView).not.toHaveBeenCalled();
      expect(windowScroll).not.toHaveBeenCalled();
      delete (Element.prototype as { scrollTo?: unknown }).scrollTo;
   });

   it('applies the fade mask only while the list overflows', async () => {
      const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');
      const css = readFileSync('src/styles/ui.css', 'utf8');
      const base = css.match(/\n\s*\.ui-tabs \{[^}]*\}/)?.[0] ?? '';
      const masked = css.match(/\.ui-tabs:is\(\[data-overflow-start="true"\], \[data-overflow-end="true"\]\) \{[^}]*\}/)?.[0] ?? '';

      expect(base).not.toBe('');
      expect(base).not.toContain('mask-image');
      expect(masked).toContain('mask-image');
   });
});

describe('Chip', () => {
   it('is static text by default and a toggle button when clickable', () => {
      const onClick = vi.fn();
      const { rerender } = render(<Chip>Psalms</Chip>);

      expect(screen.queryByRole('button')).toBeNull();

      rerender(
         <Chip selected onClick={onClick}>
            Psalms
         </Chip>,
      );
      fireEvent.click(screen.getByRole('button', { name: 'Psalms' }));

      expect(onClick).toHaveBeenCalledOnce();
      expect(screen.getByRole('button')).toHaveAttribute('aria-pressed', 'true');
   });

   it('keeps a space between the label and the count in the accessible name', () => {
      render(<Chip count={206} onClick={() => undefined}>Chapters</Chip>);

      expect(screen.getByRole('button', { name: 'Chapters 206' })).toBeInTheDocument();
   });

   it('states reference direction in text, not colour alone', () => {
      render(<ReferenceChip reference="Hebrews 10:25" direction="incoming" />);

      expect(screen.getByText(/It points to this verse/)).toBeInTheDocument();
   });
});

describe('VerseCard', () => {
   it('distinguishes loading, missing and present text', () => {
      const { rerender, container } = render(<VerseCard reference="Romans 1:12" />);

      expect(container.querySelector('.ui-skeleton')).not.toBeNull();

      rerender(<VerseCard reference="Romans 1:12" text={null} />);
      expect(screen.getByText(/not included in this edition/)).toBeInTheDocument();

      rerender(<VerseCard reference="Romans 1:12" text="an interchange of encouragement" />);
      expect(screen.getByText('an interchange of encouragement')).toBeInTheDocument();
   });
});

describe('Sheet', () => {
   it('renders its content only while open and closes from the close button', () => {
      const onClose = vi.fn();
      const { rerender } = render(
         <Sheet open={false} onClose={onClose} title="Romans 1:12">
            body
         </Sheet>,
      );

      expect(screen.queryByText('body')).toBeNull();

      rerender(
         <Sheet open onClose={onClose} title="Romans 1:12">
            body
         </Sheet>,
      );

      expect(screen.getByText('body')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Close', hidden: true }));
      expect(onClose).toHaveBeenCalledOnce();
   });
});

function ToastHarness(): React.ReactElement {
   const { toast } = useToast();

   return (
      <button type="button" onClick={() => toast({ title: 'Link copied', duration: 1000 })}>
         fire
      </button>
   );
}

describe('Toast', () => {
   it('announces a toast and removes it after its duration', () => {
      vi.useFakeTimers();
      render(
         <ToastProvider>
            <ToastHarness />
         </ToastProvider>,
      );

      fireEvent.click(screen.getByText('fire'));
      expect(screen.getByRole('status')).toHaveTextContent('Link copied');

      act(() => {
         vi.advanceTimersByTime(1100);
      });
      expect(screen.queryByRole('status')).toBeNull();
      vi.useRealTimers();
   });
});

function ThemeHarness(): React.ReactElement {
   return <ThemeToggle theme={useTheme()} />;
}

describe('theme', () => {
   it('is dark until changed, then stores and applies each choice', () => {
      window.localStorage.clear();
      document.documentElement.removeAttribute('data-theme');
      render(<ThemeHarness />);

      expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
      expect(window.localStorage.getItem('bibliamap-theme')).toBeNull();

      fireEvent.click(screen.getByRole('button', { name: 'Switch to light theme' }));

      expect(document.documentElement).toHaveAttribute('data-theme', 'light');
      expect(window.localStorage.getItem('bibliamap-theme')).toBe('light');

      fireEvent.click(screen.getByRole('button', { name: 'Match the device theme' }));

      expect(document.documentElement).not.toHaveAttribute('data-theme');
      expect(window.localStorage.getItem('bibliamap-theme')).toBe('system');

      fireEvent.click(screen.getByRole('button', { name: 'Switch to dark theme' }));

      expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
   });
});
