import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { clearTimelineCache } from '../data/loader';
import { readyStore } from '../__fixtures__/testing';
import { ReviewMark } from './ReviewMark';
import { EntryCard } from './EntryCard';
import { PassagesPanel } from './PassagesPanel';
import { ResearchCards } from './ResearchCards';

beforeEach(clearTimelineCache);
afterEach(() => vi.restoreAllMocks());

it('marks pending entries only', () => {
   const { rerender } = render(<ReviewMark review="pending" />);
   expect(screen.getByText('to be verified')).toHaveAttribute('title', 'Researched, not yet verified by the owner');
   rerender(<ReviewMark review="checked" />);
   expect(screen.queryByText('to be verified')).toBeNull();
});
it('shows unverified links in the checked set', async () => {
   const store = await readyStore('checked', [ 'core.json', 'people.json' ]);
   render(<EntryCard entry={store.get('jeremiah')!} store={store} params={{ set: 'checked' }} />);
   expect(screen.getByText('2 links not yet verified')).toBeInTheDocument();
   expect(screen.queryByText('to be verified')).toBeNull();
});
it('links sources by url and by verse', async () => {
   const store = await readyStore('all', [ 'core.json', 'chapters.json' ]);
   render(<EntryCard entry={store.get('jeremiah-25')!} store={store} params={{}} />);
   expect(screen.getByRole('link', { name: /wol\.jw\.org/ })).toHaveAttribute('target', '_blank');
   expect(screen.getByRole('link', { name: 'Jeremiah 25:1' })).toHaveAttribute('href', '/verse/jeremiah/25/1');
});
it('filters passages by mode and links them', async () => {
   const store = await readyStore('all', [ 'core.json', 'events.json' ]);
   const onShow = vi.fn();
   render(<PassagesPanel store={store} id="fall-of-jerusalem" isPerson={false} params={{}} onShowInChart={onShow} />);
   fireEvent.click(await screen.findByRole('button', { name: /Foretells 2/ }));
   expect(screen.getAllByRole('listitem')).toHaveLength(2);
   fireEvent.click(screen.getByRole('button', { name: /Narrates 1/ }));
   fireEvent.click(screen.getByRole('button', { name: 'In the chart' }));
   expect(onShow).toHaveBeenCalledWith('jeremiah-52');
});

it('loads the checked research note by entry and preserves the set', async () => {
   const store = await readyStore('checked', [ 'core.json' ]);
   render(<ResearchCards store={store} id="jeremiah-25" params={{ set: 'checked' }} />);
   expect(await screen.findByRole('link', { name: 'Read the research' })).toHaveAttribute('href', '/research/seventy-years?set=checked');
});
