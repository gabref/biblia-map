import { useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { clearTimelineCache } from '../data/loader';
import { readyStore } from '../__fixtures__/testing';
import { useChartPointer } from './ChartCard';
import { SelectionPanel } from './SelectionPanel';
import { EntrySelection, SelectionBack, SelectionList, SelectionSheet, SheetOpenLink } from './SelectionSheet';

beforeEach(clearTimelineCache);
afterEach(() => vi.restoreAllMocks());

it('shows skeleton rows while the entry loads', async () => {
   const store = await readyStore('all', [ 'core.json' ]);
   render(<EntrySelection store={store} params={{}} entry={{ status: 'loading', entry: null }} />);
   expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');
   expect(screen.getByText('Loading the timeline…')).toBeInTheDocument();
});

it('shows the error with a retry', async () => {
   const store = await readyStore('all', [ 'core.json' ]);
   const retry = vi.fn();
   render(<EntrySelection store={store} params={{}} entry={{ status: 'error', entry: null, error: new Error('boom'), retry }} />);
   expect(screen.getByRole('alert')).toHaveTextContent('boom');
   fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
   expect(retry).toHaveBeenCalled();
});

it('says when the entry is not shown in this set', async () => {
   const all = await readyStore('all', [ 'core.json' ]);
   const { rerender } = render(<EntrySelection store={all} id="x" params={{}} entry={{ status: 'notShown', entry: null }} />);
   expect(screen.getByText('Not shown in this view.')).toBeVisible();
   clearTimelineCache();
   const checked = await readyStore('checked', [ 'core.json' ]);
   rerender(<EntrySelection store={checked} id="Jeremiah" params={{}} entry={{ status: 'notShown', entry: null }} />);
   expect(screen.getByText('Jeremiah is not verified yet.')).toBeVisible();
});

it('renders an entry in hand, with the extra slot, in the panel and the sheet alike', async () => {
   const store = await readyStore('all', [ 'core.json', 'chapters.json' ]);
   const entry = store.get('jeremiah-25')!;
   const { unmount } = render(<SelectionPanel store={store} entry={entry} params={{}} onClose={() => {}} />);
   expect(screen.getByRole('heading', { level: 2 })).toBeVisible();
   unmount();
   render(<EntrySelection store={store} entry={entry} params={{}} extra={<button type="button">Close generations</button>} />);
   expect(screen.getByRole('heading', { level: 2 })).toBeVisible();
   expect(screen.getByRole('button', { name: 'Close generations' })).toBeVisible();
});

it('ends with "Suggest a correction", after the passages', async () => {
   const store = await readyStore('all', [ 'core.json', 'events.json' ]);
   const { container } = render(<EntrySelection store={store} entry={store.get('fall-of-jerusalem')!} params={{ set: 'checked' }} />);
   // The passages load after the card: wait for their block.
   await screen.findByRole('button', { name: /Foretells 2/ });
   const links = screen.getAllByRole('link', { name: 'Suggest a correction' });
   expect(links).toHaveLength(1);
   expect(links[0]).toHaveAttribute('href', '/contribute?set=checked');
   const passages = container.querySelector('.tl-passages')!;
   expect(passages.compareDocumentPosition(links[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
   expect(container.querySelector('.tl-entry')!.contains(links[0])).toBe(false);
   expect(links[0].parentElement!.lastElementChild).toBe(links[0]);
});

function ListDemo(): React.ReactElement {
   const [ picked, setPicked ] = useState<string | null>(null);
   return <SelectionSheet open onClose={() => {}} title="3 entries here">
      {picked ? <><SelectionBack onBack={() => setPicked(null)} /><p>Entry {picked}</p></>
         : <SelectionList items={[ { id: 'a', title: 'Alpha', meta: '10 B.C.E.' }, { id: 'b', title: 'Beta' } ]} onPick={setPicked} />}
   </SelectionSheet>;
}

it('opens an entry from the list and goes back', () => {
   render(<ListDemo />);
   expect(screen.getByRole('heading', { name: '3 entries here' })).toBeVisible();
   expect(screen.getByText('10 B.C.E.')).toBeVisible();
   fireEvent.click(screen.getByRole('button', { name: /Beta/ }));
   expect(screen.getByText('Entry b')).toBeVisible();
   fireEvent.click(screen.getByRole('button', { name: 'Back to the list' }));
   expect(screen.getByRole('button', { name: /Alpha/ })).toBeVisible();
});

it('focuses returnFocus when the sheet closes', () => {
   const region = document.createElement('div');
   region.tabIndex = 0;
   document.body.append(region);
   const { rerender } = render(<SelectionSheet open onClose={() => {}} title="T" returnFocus={region}>x</SelectionSheet>);
   expect(region).not.toHaveFocus();
   rerender(<SelectionSheet open={false} onClose={() => {}} title="T" returnFocus={region}>x</SelectionSheet>);
   expect(region).toHaveFocus();
   region.remove();
});

it('distinguishes a touch selection from mouse, pen or keyboard activation', () => {
   const tap = vi.fn();
   function Mark() {
      const { isTouchClick, ...pointer } = useChartPointer();
      return <button {...pointer} onClick={e => tap(isTouchClick(e))}>Mark</button>;
   }
   render(<Mark />);
   const mark = screen.getByRole('button', { name: 'Mark' });
   for (const pointerType of ['touch', 'mouse', 'pen', '']) {
      if (pointerType) fireEvent.pointerDown(mark, { pointerType });
      fireEvent.click(mark);
   }
   expect(tap.mock.calls).toEqual([[true], [false], [false], [false]]);
});

it('gives every view the same sheet action: a full-width primary link, "Open {ref} in BibliaMap"', () => {
   render(<SheetOpenLink href="/read/daniel/4" reference="Daniel 4" />);
   const link = screen.getByRole('link', { name: 'Open Daniel 4 in BibliaMap' });
   expect(link).toHaveAttribute('href', '/read/daniel/4');
   expect(link).toHaveClass('ui-button', 'ui-button--primary', 'ui-button--lg', 'ui-button--block');
});

it('moves focus to Back on a pick, and back to the picked row on Back', () => {
   render(<ListDemo />);
   const beta = screen.getByRole('button', { name: /Beta/ });
   beta.focus();
   fireEvent.click(beta);
   expect(screen.getByRole('button', { name: 'Back to the list' })).toHaveFocus();
   fireEvent.click(screen.getByRole('button', { name: 'Back to the list' }));
   expect(screen.getByRole('button', { name: /Beta/ })).toHaveFocus();
});
