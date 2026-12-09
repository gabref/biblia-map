import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { clearTimelineCache } from '../data/loader';
import { mockTimelineFetch } from '../__fixtures__/testing';
import { TimelineFilters } from './TimelineFilters';
import { TimelineLayout } from './TimelineLayout';
import { ZoomBar } from './ZoomBar';

function mockNarrow(narrow: boolean): void {
   vi.stubGlobal('matchMedia', (query: string) => ({
      matches: narrow && query === '(width < 900px)', media: query,
      addEventListener: () => undefined, removeEventListener: () => undefined,
   }));
}
/** As the views do: the contents are keyed by the set, so a set switch remounts them (and their TimelineFilters). */
function KeyedPage({ set, gap }: { set: string; gap?: boolean }): React.ReactElement {
   return <TimelineLayout view="regions" title="Regions" description="What this view shows">
      {!gap && <div key={set}><TimelineFilters><p>Lane controls {set}</p></TimelineFilters></div>}
   </TimelineLayout>;
}
function Page({ count }: { count: number }): React.ReactElement {
   return <TimelineLayout view="regions" title="Regions" description="What this view shows">
      <TimelineFilters count={count}><p>Lane controls</p></TimelineFilters>
   </TimelineLayout>;
}

beforeEach(() => {
   clearTimelineCache();
   mockTimelineFetch();
   window.history.replaceState(null, '', '/timeline/regions');
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it('narrow: puts the Filters button in the layout slot and shows the controls only in the open sheet', async () => {
   mockNarrow(true);
   render(<Page count={2} />);
   const button = screen.getByRole('button', { name: 'Filters, 2 active' });
   expect(button.closest('.tl-filters-slot')).not.toBeNull();
   expect(button).toHaveAttribute('aria-haspopup', 'dialog');
   expect(screen.queryByText('Lane controls')).toBeNull();
   // The set switch moved into the sheet: none in the page.
   expect(screen.queryByRole('button', { name: /Verified only/ })).toBeNull();

   fireEvent.click(button);
   const sheet = screen.getByRole('dialog', { name: 'Filters' });
   expect(sheet).toHaveTextContent('Lane controls');
   expect(await screen.findByRole('button', { name: /Verified only/ })).toBeInTheDocument();
   fireEvent.click(screen.getByRole('button', { name: 'Done' }));
   expect(screen.queryByText('Lane controls')).toBeNull();
});

it('narrow: without active filters the button is just "Filters", with no count', () => {
   mockNarrow(true);
   render(<Page count={0} />);
   const button = screen.getByRole('button', { name: 'Filters' });
   expect(button.querySelector('.tl-filters-count')).toBeNull();
});

it('wide: renders the controls in place and no Filters button', async () => {
   mockNarrow(false);
   render(<Page count={2} />);
   expect(screen.getByText('Lane controls')).toBeVisible();
   expect(screen.queryByRole('button', { name: /^Filters/ })).toBeNull();
   expect(await screen.findByRole('button', { name: /Verified only/ })).toBeInTheDocument();
});

it('renders the controls in place outside a timeline layout', () => {
   mockNarrow(true);
   render(<TimelineFilters count={1}><p>Lane controls</p></TimelineFilters>);
   expect(screen.getByText('Lane controls')).toBeVisible();
   expect(screen.queryByRole('button')).toBeNull();
});

it('ZoomBar drops "All" and the hint when narrow unless asked to keep "All"', () => {
   mockNarrow(true);
   const props = { label: '1513–1473', onZoomIn: vi.fn(), onZoomOut: vi.fn(), onAll: vi.fn(), hint: 'Ctrl + wheel' };
   const { rerender } = render(<ZoomBar {...props} />);
   expect(screen.queryByRole('button', { name: 'All' })).toBeNull();
   expect(screen.queryByText('Ctrl + wheel')).toBeNull();
   rerender(<ZoomBar {...props} keepAll />);
   expect(screen.getByRole('button', { name: 'All' })).toBeInTheDocument();
});

it('narrow: the sheet stays open across the reload a set switch causes (contents remounted, loading in between)', async () => {
   mockNarrow(true);
   const { rerender } = render(<KeyedPage set="all" />);
   fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
   expect(screen.getByRole('dialog', { name: 'Filters' })).toHaveTextContent('Lane controls all');
   // The gate shows its loading state while the other set loads, then the view mounts again.
   rerender(<KeyedPage set="all" gap />);
   rerender(<KeyedPage set="checked" />);
   expect(screen.getByRole('dialog', { name: 'Filters' })).toHaveTextContent('Lane controls checked');
   // Closing it is remembered too: the next remount starts closed.
   fireEvent.click(screen.getByRole('button', { name: 'Done' }));
   rerender(<KeyedPage set="all" />);
   expect(screen.queryByRole('dialog', { name: 'Filters' })).toBeNull();
});

it('narrow: after a set switch remounted the view, closing the sheet focuses the Filters button that is there now', () => {
   mockNarrow(true);
   const { rerender } = render(<KeyedPage set="all" />);
   fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
   rerender(<KeyedPage set="all" gap />);
   rerender(<KeyedPage set="checked" />);
   fireEvent.click(screen.getByRole('button', { name: 'Done' }));
   expect(screen.getByRole('button', { name: 'Filters' })).toHaveFocus();
});
