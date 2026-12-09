import { afterEach, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { readyStore } from '../__fixtures__/testing';
import { resetContributorCache } from '../../submissions/contributors';
import { ContributedBy } from './ContributedBy';
import { EntryCard } from './EntryCard';

afterEach(() => {
   resetContributorCache();
   vi.unstubAllGlobals();
});

it('shows the credited names in order', async () => {
   vi.stubGlobal('fetch', vi.fn(async () => Response.json({ c_aaaaaaaaaa: 'Anna', c_bbbbbbbbbb: 'Bea' })));
   render(<ContributedBy ids={[ 'c_bbbbbbbbbb', 'c_aaaaaaaaaa' ]} />);
   expect(await screen.findByText('Research by Bea and Anna')).toBeInTheDocument();
});

it('shows nothing when the service fails or knows no id', async () => {
   const fetchMock = vi.fn(async () => new Response(null, { status: 503 }));
   vi.stubGlobal('fetch', fetchMock);
   const { container } = render(<ContributedBy ids={[ 'c_aaaaaaaaaa' ]} />);
   await waitFor(() => expect(fetchMock).toHaveBeenCalled());
   await new Promise(resolve => setTimeout(resolve, 10));
   expect(container).toBeEmptyDOMElement();

   resetContributorCache();
   vi.stubGlobal('fetch', vi.fn(async () => Response.json({})));
   const other = render(<ContributedBy ids={[ 'c_bbbbbbbbbb' ]} />);
   await new Promise(resolve => setTimeout(resolve, 10));
   expect(other.container).toBeEmptyDOMElement();
});

it('renders nothing without ids and makes no request', async () => {
   const fetchMock = vi.fn();
   vi.stubGlobal('fetch', fetchMock);
   const a = render(<ContributedBy />);
   const b = render(<ContributedBy ids={[]} />);
   await new Promise(resolve => setTimeout(resolve, 10));
   expect(a.container).toBeEmptyDOMElement();
   expect(b.container).toBeEmptyDOMElement();
   expect(fetchMock).not.toHaveBeenCalled();
});

it('appears on an entry card', async () => {
   const store = await readyStore('all', [ 'core.json' ]);
   vi.stubGlobal('fetch', vi.fn(async () => Response.json({ c_aaaaaaaaaa: 'Anna' })));
   const row = { ...store.core().groups[0], contributedBy: [ 'c_aaaaaaaaaa' ] };
   render(<EntryCard entry={{ kind: 'group', row }} store={store} params={{}} />);
   expect(await screen.findByText('Research by Anna')).toBeInTheDocument();
});
