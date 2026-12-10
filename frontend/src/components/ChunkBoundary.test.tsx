import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { Suspense } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { ChunkBoundary, retryableLazy } from './ChunkBoundary';

let reload: ReturnType<typeof vi.fn>;
beforeEach(() => {
   vi.spyOn(console, 'error').mockImplementation(() => undefined);
   reload = vi.fn();
   vi.stubGlobal('location', { ...window.location, reload });
});
afterEach(() => {
   vi.restoreAllMocks();
   vi.unstubAllGlobals();
   window.sessionStorage.clear();
});

function Panel({ name }: { name: string }): React.ReactElement {
   return <section><h2>{name} panel</h2><p>body</p></section>;
}

const fetchError = (url = '') => new Error(`Failed to fetch dynamically imported module: ${url}`);

/** A chunk whose first `failures` downloads fail (Infinity: all of them). */
function chunk(failures = 1, error = fetchError()) {
   let calls = 0;
   const load = vi.fn(() => ++calls <= failures ? Promise.reject(error) : Promise.resolve({ default: Panel }));
   return { load, Chunk: retryableLazy(load) };
}

const retryIn = (alert: HTMLElement) => fireEvent.click(within(alert).getByRole('button', { name: /Try again|Reload page/ }));

it('shows "Couldn’t load this part" for a failed chunk; Retry loads it again and focuses the restored part', async () => {
   const { load, Chunk } = chunk(1);
   render(<ChunkBoundary><Suspense fallback={<p>loading</p>}><Chunk name="Route" /></Suspense></ChunkBoundary>);
   const alert = await screen.findByRole('alert');
   expect(alert).toHaveTextContent('Couldn’t load this part.');
   fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
   const heading = await screen.findByRole('heading', { name: 'Route panel' });
   expect(screen.queryByRole('alert')).toBeNull();
   expect(load).toHaveBeenCalledTimes(2);
   expect(heading).toHaveFocus();
});

it('keeps the rest of the page when an inline panel fails', async () => {
   const { Chunk } = chunk(1);
   render(<main><h1>Page</h1><ChunkBoundary inline><Suspense fallback={null}><Chunk name="Side" /></Suspense></ChunkBoundary></main>);
   const alert = await screen.findByRole('alert');
   expect(alert).toHaveClass('chunk-error--inline');
   expect(screen.getByRole('heading', { name: 'Page' })).toBeInTheDocument();
   retryIn(alert);
   expect(await screen.findByText('Side panel')).toBeInTheDocument();
});

it('starts an eager chunk at once and renders it without suspending once it has arrived; preload warms a lazy one', async () => {
   const load = vi.fn(() => Promise.resolve({ default: Panel }));
   const Chunk = retryableLazy(load, { eager: true });
   expect(load).toHaveBeenCalledTimes(1);
   const later = vi.fn(() => Promise.resolve({ default: Panel }));
   const Later = retryableLazy(later);
   expect(later).not.toHaveBeenCalled();
   Later.preload();
   await act(async () => { await Promise.resolve(); });
   render(<Suspense fallback={<p>loading</p>}><Chunk name="Eager" /><Later name="Warm" /></Suspense>);
   expect(screen.getByText('Eager panel')).toBeInTheDocument();
   expect(screen.getByText('Warm panel')).toBeInTheDocument();
   expect(load).toHaveBeenCalledTimes(1);
   expect(later).toHaveBeenCalledTimes(1);
});

it('reloads the page for an error that is not a chunk download', async () => {
   function Broken(): React.ReactElement {
      throw new Error('render bug');
   }
   render(<ChunkBoundary><Broken /></ChunkBoundary>);
   fireEvent.click(await screen.findByRole('button', { name: 'Reload page' }));
   expect(reload).toHaveBeenCalledTimes(1);
});

it('retries a dead chunk once, then reloads; a second reload within the guard retries in place (F-I1)', async () => {
   const { load, Chunk } = chunk(Infinity);
   render(<ChunkBoundary><Suspense fallback={null}><Chunk name="Gone" /></Suspense></ChunkBoundary>);
   retryIn(await screen.findByRole('alert'));
   expect(await screen.findByRole('button', { name: 'Reload page' })).toBeInTheDocument();
   expect(load).toHaveBeenCalledTimes(2);
   expect(reload).not.toHaveBeenCalled();
   retryIn(screen.getByRole('alert'));
   expect(reload).toHaveBeenCalledTimes(1);
   expect(load).toHaveBeenCalledTimes(2);
   // The reload did not help (still the same page here): within the guard, no second reload, the chunk is tried again.
   retryIn(screen.getByRole('alert'));
   expect(reload).toHaveBeenCalledTimes(1);
   await screen.findByRole('alert');
   expect(load).toHaveBeenCalledTimes(3);
});

it('reloads at the first Retry when the chunk file answers 404 or HTML (a deploy removed it)', async () => {
   const head = vi.fn(() => Promise.resolve(new Response('<!doctype html>', { status: 200, headers: { 'content-type': 'text/html' } })));
   vi.stubGlobal('fetch', head);
   const url = `${location.origin}/assets/Panel-abc123.js`;
   const { Chunk } = chunk(Infinity, fetchError(url));
   render(<ChunkBoundary><Suspense fallback={null}><Chunk name="Old" /></Suspense></ChunkBoundary>);
   await screen.findByRole('alert');
   await act(async () => { await Promise.resolve(); await Promise.resolve(); });
   expect(head).toHaveBeenCalledWith(url, expect.objectContaining({ method: 'HEAD' }));
   retryIn(screen.getByRole('alert'));
   expect(reload).toHaveBeenCalledTimes(1);
});

it('relabels the button when the file check answers after the note is up: it says Reload page before it reloads (m-9)', async () => {
   let answer: (response: Response) => void = () => undefined;
   vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(resolve => { answer = resolve; })));
   const { Chunk } = chunk(Infinity, fetchError(`${location.origin}/assets/Late-abc123.js`));
   render(<ChunkBoundary><Suspense fallback={null}><Chunk name="Late" /></Suspense></ChunkBoundary>);
   expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
   await act(async () => { answer(new Response('', { status: 404 })); await Promise.resolve(); });
   const button = await screen.findByRole('button', { name: 'Reload page' });
   fireEvent.click(button);
   expect(reload).toHaveBeenCalledTimes(1);
});

it('probes only a file of this site, not a URL on another host named in the error (R-m1)', async () => {
   const head = vi.fn(() => Promise.resolve(new Response('', { status: 404 })));
   vi.stubGlobal('fetch', head);
   const { Chunk } = chunk(Infinity, fetchError('https://elsewhere.example/assets/x.js'));
   render(<ChunkBoundary><Suspense fallback={null}><Chunk name="Far" /></Suspense></ChunkBoundary>);
   await screen.findByRole('alert');
   await act(async () => { await Promise.resolve(); await Promise.resolve(); });
   expect(head).not.toHaveBeenCalled();
   expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
});

it('right after a reload, the button says Try again: it retries in place (R-m2)', async () => {
   window.sessionStorage.setItem('biblia-map:chunk-reload', String(Date.now()));
   function Broken(): React.ReactElement {
      throw new Error('render bug');
   }
   render(<ChunkBoundary><Broken /></ChunkBoundary>);
   fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
   expect(reload).not.toHaveBeenCalled();
});

it('after a Retry that fails, focus is on the new note, not lost (R-m3)', async () => {
   const { Chunk } = chunk(2);
   render(<ChunkBoundary inline><Suspense fallback={null}><Chunk name="Twice" /></Suspense></ChunkBoundary>);
   retryIn(await screen.findByRole('alert'));
   await vi.waitFor(() => expect(screen.getByRole('alert')).toHaveFocus());
});

it('offline, keeps retrying the chunk instead of reloading into the browser’s offline page', async () => {
   vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
   const { load, Chunk } = chunk(Infinity);
   render(<ChunkBoundary><Suspense fallback={null}><Chunk name="Offline" /></Suspense></ChunkBoundary>);
   for (let i = 0; i < 3; i++) retryIn(await screen.findByRole('alert'));
   await screen.findByRole('alert');
   expect(reload).not.toHaveBeenCalled();
   expect(load).toHaveBeenCalledTimes(4);
});

it('two failed boundaries are independent: each Retry loads its own chunk again (F-I2)', async () => {
   const a = chunk(1), b = chunk(1);
   render(<>
      <ChunkBoundary inline><Suspense fallback={null}><a.Chunk name="A" /></Suspense></ChunkBoundary>
      <ChunkBoundary inline><Suspense fallback={null}><b.Chunk name="B" /></Suspense></ChunkBoundary>
   </>);
   await vi.waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(2));
   retryIn(screen.getAllByRole('alert')[0]);
   await screen.findByText('A panel');
   retryIn(screen.getByRole('alert'));
   await screen.findByText('B panel');
   expect(reload).not.toHaveBeenCalled();
   expect(b.load).toHaveBeenCalledTimes(2);
});

it('a chunk that failed early and then loaded does not make a later render bug “retryable” (F-I2)', async () => {
   let calls = 0;
   const load = vi.fn(() => ++calls === 1 ? Promise.reject(fetchError()) : Promise.resolve({ default: Panel }));
   const Eager = retryableLazy(load, { eager: true });
   await act(async () => { await Promise.resolve(); });
   function Broken(): React.ReactElement {
      throw new Error('render bug');
   }
   render(<>
      <ChunkBoundary inline><Suspense fallback={null}><Eager name="Eager" /></Suspense></ChunkBoundary>
      <ChunkBoundary inline><Broken /></ChunkBoundary>
   </>);
   await screen.findByText('Eager panel');
   fireEvent.click(screen.getByRole('button', { name: 'Reload page' }));
   expect(reload).toHaveBeenCalledTimes(1);
});

it('entering a part again tries its failed chunk again (F-m1)', async () => {
   const { load, Chunk } = chunk(1);
   const view = (show: boolean) => <>{show ? <ChunkBoundary inline><Suspense fallback={null}><Chunk name="Tab" /></Suspense></ChunkBoundary> : <p>other tab</p>}</>;
   const { rerender } = render(view(true));
   await screen.findByRole('alert');
   rerender(view(false));
   rerender(view(true));
   expect(await screen.findByText('Tab panel')).toBeInTheDocument();
   expect(load).toHaveBeenCalledTimes(2);
});

it('a new address clears the route’s error and tries again (F-m3)', async () => {
   const { load, Chunk } = chunk(1);
   const view = (path: string) => <ChunkBoundary resetKey={path}><Suspense fallback={null}><Chunk name="Route" /></Suspense></ChunkBoundary>;
   const { rerender } = render(view('/verse/1/1/1'));
   await screen.findByRole('alert');
   rerender(view('/verse/1/1/2'));
   expect(await screen.findByText('Route panel')).toBeInTheDocument();
   expect(load).toHaveBeenCalledTimes(2);
});

it('an overlay’s note floats with a close; hidden while closed, it tries again when the overlay opens again', async () => {
   const { load, Chunk } = chunk(1);
   const onClose = vi.fn();
   const view = (open: boolean) => <ChunkBoundary overlay={{ open, onClose }}><Suspense fallback={null}><Chunk name="Sheet" /></Suspense></ChunkBoundary>;
   const { rerender } = render(view(true));
   const alert = await screen.findByRole('alert');
   expect(alert).toHaveClass('chunk-error--floating');
   await vi.waitFor(() => expect(alert).toHaveFocus());
   fireEvent.keyDown(alert, { key: 'Escape' });
   expect(onClose).toHaveBeenCalledTimes(1);
   fireEvent.click(within(alert).getByRole('button', { name: 'Close' }));
   expect(onClose).toHaveBeenCalledTimes(2);
   rerender(view(false));
   expect(screen.queryByRole('alert')).toBeNull();
   rerender(view(true));
   expect(await screen.findByText('Sheet panel')).toBeInTheDocument();
   expect(load).toHaveBeenCalledTimes(2);
});
