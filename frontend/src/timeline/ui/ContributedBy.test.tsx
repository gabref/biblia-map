import { afterEach, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { setLocale } from '../../i18n';
import { readyStore } from '../__fixtures__/testing';
import { resetContributorCache } from '../../submissions/contributors';
import { ContributedBy } from './ContributedBy';
import { EntryCard } from './EntryCard';

afterEach(() => {
   act(() => setLocale('en'));
   vi.useRealTimers();
   resetContributorCache();
   vi.unstubAllGlobals();
});

it('shows the credited names in order', async () => {
   vi.stubGlobal('fetch', vi.fn(async () => Response.json({ c_aaaaaaaaaa: 'Anna', c_bbbbbbbbbb: 'Bea' })));
   render(<ContributedBy ids={[ 'c_bbbbbbbbbb', 'c_aaaaaaaaaa' ]} />);
   expect(await screen.findByText('Research by Bea and Anna')).toBeInTheDocument();
});

// The lookup flushes on a zero-delay timer; let it run so the request is made.
const macrotask = (): Promise<void> => new Promise(resolve => setTimeout(resolve, 0));

function deferred(): { promise: Promise<Response>; resolve(response: Response): void } {
   let resolve!: (response: Response) => void;
   const promise = new Promise<Response>(r => { resolve = r; });
   return { promise, resolve };
}

it('shows nothing when the service fails or knows no id', async () => {
   const failing = deferred();
   vi.stubGlobal('fetch', vi.fn(() => failing.promise));
   const { container } = render(<ContributedBy ids={[ 'c_aaaaaaaaaa' ]} />);
   expect(container).toBeEmptyDOMElement();
   await act(async () => { await macrotask(); failing.resolve(new Response(null, { status: 503 })); });
   expect(container).toBeEmptyDOMElement();

   resetContributorCache();
   const empty = deferred();
   vi.stubGlobal('fetch', vi.fn(() => empty.promise));
   const other = render(<ContributedBy ids={[ 'c_bbbbbbbbbb' ]} />);
   await act(async () => { await macrotask(); empty.resolve(Response.json({})); });
   expect(other.container).toBeEmptyDOMElement();
});

it('renders nothing without ids and makes no request', async () => {
   const fetchMock = vi.fn();
   vi.stubGlobal('fetch', fetchMock);
   const a = render(<ContributedBy />);
   const b = render(<ContributedBy ids={[]} />);
   await act(async () => { await Promise.resolve(); });
   expect(a.container).toBeEmptyDOMElement();
   expect(b.container).toBeEmptyDOMElement();
   expect(fetchMock).not.toHaveBeenCalled();
});

it('never shows a previous result while a new lookup is pending, including a return to earlier ids', async () => {
   vi.useFakeTimers({ toFake: [ 'Date' ] });
   vi.setSystemTime(0);
   const second = deferred(), third = deferred();
   const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ c_aaaaaaaaaa: 'Anna' }))
      .mockImplementationOnce(() => second.promise)
      .mockImplementationOnce(() => third.promise);
   vi.stubGlobal('fetch', fetchMock);

   const view = render(<ContributedBy ids={[ 'c_aaaaaaaaaa' ]} />);
   expect(await screen.findByText('Research by Anna')).toBeInTheDocument();
   view.rerender(<ContributedBy ids={[ 'c_bbbbbbbbbb' ]} />);
   expect(view.container).toBeEmptyDOMElement();
   await act(async () => { await macrotask(); });

   // Back to A, whose cache entry has expired, while B is still pending.
   vi.setSystemTime(601_000);
   view.rerender(<ContributedBy ids={[ 'c_aaaaaaaaaa' ]} />);
   await act(async () => { await macrotask(); });
   expect(view.container).toBeEmptyDOMElement();
   await act(async () => { third.resolve(Response.json({ c_aaaaaaaaaa: 'Anna' })); });
   expect(screen.getByText('Research by Anna')).toBeInTheDocument();
   second.resolve(Response.json({}));
   vi.useRealTimers();
});

it('joins the names with the Italian conjunction', async () => {
   act(() => setLocale('it'));
   vi.stubGlobal('fetch', vi.fn(async () => Response.json({ c_aaaaaaaaaa: 'Anna', c_bbbbbbbbbb: 'Bea' })));
   render(<ContributedBy ids={[ 'c_bbbbbbbbbb', 'c_aaaaaaaaaa' ]} />);
   expect(await screen.findByText('Ricerca di Bea e Anna')).toBeInTheDocument();
});

it('appears on an entry card', async () => {
   const store = await readyStore('all', [ 'core.json' ]);
   vi.stubGlobal('fetch', vi.fn(async () => Response.json({ c_aaaaaaaaaa: 'Anna' })));
   const row = { ...store.core().groups[0], contributedBy: [ 'c_aaaaaaaaaa' ] };
   render(<EntryCard entry={{ kind: 'group', row }} store={store} params={{}} />);
   expect(await screen.findByText('Research by Anna')).toBeInTheDocument();
});
