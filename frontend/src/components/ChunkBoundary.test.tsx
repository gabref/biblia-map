import { fireEvent, render, screen } from '@testing-library/react';
import { Suspense } from 'react';
import { afterEach, expect, it, vi } from 'vitest';

import { ChunkBoundary, retryableLazy, retryFailedChunks } from './ChunkBoundary';

afterEach(() => {
   vi.restoreAllMocks();
   vi.unstubAllGlobals();
   retryFailedChunks();
});

function Panel({ name }: { name: string }): React.ReactElement {
   return <p>{name} panel</p>;
}

/** A chunk whose first download fails and whose second one arrives. */
function flakyChunk() {
   const load = vi.fn()
      .mockImplementationOnce(() => Promise.reject(new Error('Failed to fetch dynamically imported module')))
      .mockImplementation(() => Promise.resolve({ default: Panel }));
   return { load, Chunk: retryableLazy(load as () => Promise<{ default: typeof Panel }>) };
}

it('shows "Couldn’t load this part" for a failed chunk, and Retry loads it again', async () => {
   vi.spyOn(console, 'error').mockImplementation(() => undefined);
   const { load, Chunk } = flakyChunk();
   render(<ChunkBoundary><Suspense fallback={<p>loading</p>}><Chunk name="Route" /></Suspense></ChunkBoundary>);
   expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t load this part.');
   fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
   expect(await screen.findByText('Route panel')).toBeInTheDocument();
   expect(screen.queryByRole('alert')).toBeNull();
   expect(load).toHaveBeenCalledTimes(2);
});

it('keeps the rest of the page when an inline panel fails', async () => {
   vi.spyOn(console, 'error').mockImplementation(() => undefined);
   const { Chunk } = flakyChunk();
   render(<main><h1>Page</h1><ChunkBoundary inline><Suspense fallback={null}><Chunk name="Side" /></Suspense></ChunkBoundary></main>);
   const alert = await screen.findByRole('alert');
   expect(alert).toHaveClass('chunk-error--inline');
   expect(screen.getByRole('heading', { name: 'Page' })).toBeInTheDocument();
   fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
   expect(await screen.findByText('Side panel')).toBeInTheDocument();
});

it('starts an eager chunk at once and renders it without suspending once it has arrived', async () => {
   const load = vi.fn(() => Promise.resolve({ default: Panel }));
   const Chunk = retryableLazy(load, { eager: true });
   expect(load).toHaveBeenCalledTimes(1);
   await Promise.resolve();
   await Promise.resolve();
   render(<Suspense fallback={<p>loading</p>}><Chunk name="Eager" /></Suspense>);
   expect(screen.getByText('Eager panel')).toBeInTheDocument();
   expect(load).toHaveBeenCalledTimes(1);
});

it('reloads the page when the error is not a chunk it can load again', async () => {
   vi.spyOn(console, 'error').mockImplementation(() => undefined);
   const reload = vi.fn();
   vi.stubGlobal('location', { ...window.location, reload });
   function Broken(): React.ReactElement {
      throw new Error('render bug');
   }
   render(<ChunkBoundary><Broken /></ChunkBoundary>);
   fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
   expect(reload).toHaveBeenCalled();
});
