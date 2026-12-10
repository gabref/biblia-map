import { AlertCircle, RotateCw, X } from 'lucide-react';
import { Component, createContext, createRef, Fragment, lazy, useContext, useEffect, useRef, useState, type ComponentProps,
   type ComponentType, type ReactNode } from 'react';

import { useT } from '../i18n';
import { Button, IconButton } from './ui/Button';

/** One `retryableLazy` chunk, as the boundary that caught its failure sees it. */
interface ChunkRecord {
   /** Makes the chunk load again on its next render (`React.lazy` keeps a failure for good). */
   reset(): void;
   /** Its file answered 404 or HTML: deleted by a deploy, only a reload (new file names) can get past it. */
   gone: boolean;
   /** The check of the file after the last failure: settles once `gone` is known (the note relabels its button). */
   probed: Promise<void>;
}

/** The errors a `retryableLazy` download rejected with, and their chunk: the boundary decides from the error it caught. */
const chunkErrors = new WeakMap<object, ChunkRecord>();

function chunkOf(error: unknown): ChunkRecord | undefined {
   return typeof error === 'object' && error !== null ? chunkErrors.get(error) : undefined;
}

/** Lets the chunk that failed with `error` load again on its next render: for a small boundary of its own. */
export function resetChunk(error: unknown): void {
   chunkOf(error)?.reset();
}

/**
 * After a failed download, asks for the file once more: a 404 or an HTML page means a deploy removed it. Only a file of
 * this site: a URL on another host in the message is not ours to request.
 */
function probe(error: Error, chunk: ChunkRecord): Promise<void> {
   const named = /(https?:\/\/[^\s'"]+\.(?:js|css))/.exec(error.message)?.[1];
   if (!named || typeof fetch !== 'function' || offline()) return Promise.resolve();
   let url: URL;
   try {
      url = new URL(named, location.href);
   } catch {
      return Promise.resolve();
   }
   if (url.origin !== location.origin) return Promise.resolve();
   return fetch(url.href, { method: 'HEAD', cache: 'no-store' }).then(response => {
      if (!response.ok || (response.headers.get('content-type') ?? '').includes('html')) chunk.gone = true;
   }, () => undefined);
}

const offline = (): boolean => typeof navigator !== 'undefined' && navigator.onLine === false;

export type ChunkComponent<Props> = ComponentType<Props> & {
   /** Starts the download now (a hover, a focus): no wait when the part opens. */
   preload(): void;
};

/**
 * A component in its own chunk that can be loaded again after a failed download (`React.lazy` keeps a failure for
 * good). `eager`: the download starts now, in parallel with the page's data, not on first render; once it has arrived
 * the component renders without suspending.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- as React.lazy: any component type
export function retryableLazy<T extends ComponentType<any>>(load: () => Promise<{ default: T }>,
   { eager = false }: { eager?: boolean } = {}): ChunkComponent<ComponentProps<T>> {
   let Loaded: T | null = null;
   let pending: Promise<{ default: T }> | null = null;
   const record: ChunkRecord = { reset: () => { if (!Loaded) Lazy = lazy(attempt); }, gone: false, probed: Promise.resolve() };
   const attempt = () => pending ??= load().then(module => {
      Loaded = module.default;
      return module;
   }, (error: unknown) => {
      pending = null;
      const tagged = error instanceof Error ? error : new Error(String(error));
      chunkErrors.set(tagged, record);
      record.probed = probe(tagged, record);
      throw tagged;
   });
   let Lazy = lazy(attempt);
   const preload = () => { if (!Loaded) attempt().catch(() => undefined); };
   if (eager) preload();
   function Chunk(props: ComponentProps<T>): React.ReactElement {
      // Chosen once per mount: swapping the component type later would remount it and drop its state.
      const [ Loading ] = useState(() => (Loaded ?? Lazy) as ComponentType<ComponentProps<T>>);
      const restored = useContext(Restored);
      useEffect(() => restored?.(), [ restored ]);
      return <Loading {...props} />;
   }
   return Object.assign(Chunk, { preload });
}

/** Called by a chunk once it has mounted inside a boundary: after a Retry, focus goes to the restored part. */
const Restored = createContext<(() => void) | null>(null);

/** A Retry that reloads leaves this mark: a second reload within the guard retries in place instead (no loop). */
const RELOAD_KEY = 'biblia-map:chunk-reload';
const RELOAD_GUARD_MS = 30_000;

/** A reload happened just now (the mark): another one would loop, the Retry tries in place instead. */
function reloadedJustNow(): boolean {
   try {
      return Date.now() - Number(window.sessionStorage.getItem(RELOAD_KEY)) < RELOAD_GUARD_MS;
   } catch {
      return false;
   }
}

function reloadPage(): boolean {
   if (reloadedJustNow()) return false;
   try {
      window.sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
   } catch {
      // No storage: still reload, it is the reader's own click.
   }
   window.location.reload();
   return true;
}

const HEADINGS = 'h1, h2, h3';

interface ChunkBoundaryProps {
   children: ReactNode;
   /** A part of a page (a panel): a small note in its place. Without it, the whole route. */
   inline?: boolean;
   /** A change (the route's address) clears an error: the new content gets its chance. */
   resetKey?: unknown;
   /** A sheet or dialog: the note floats, with a close; opening it again tries again. */
   overlay?: { open: boolean; onClose(): void };
}

interface ChunkBoundaryState {
   failed: boolean;
   error: unknown;
   /** Remounts the content on a Retry or a reset. */
   attempt: number;
   /** The chunk the last Retry tried again: failing again, the next Retry reloads the page. */
   retried: ChunkRecord | null;
}

/**
 * Keeps a part that failed to load (or to render) from taking the page down: in its place, "Couldn't load this part"
 * and a Retry. For a chunk that failed to download, Retry loads it again (offline, as often as asked); once that retry
 * fails too, or the file is gone (a deploy), and for any other error, Retry reloads the page. Each boundary decides
 * from the error it caught; leaving the part (or its address changing) lets the chunk load again next time.
 */
export class ChunkBoundary extends Component<ChunkBoundaryProps, ChunkBoundaryState> {
   state: ChunkBoundaryState = { failed: false, error: null, attempt: 0, retried: null };
   private start = createRef<HTMLSpanElement>();
   private focusPending = false;
   private mounted = false;

   static getDerivedStateFromError(error: unknown): Partial<ChunkBoundaryState> {
      return { failed: true, error };
   }

   componentDidMount(): void {
      this.mounted = true;
   }

   /** The file check can find the chunk gone after the note is up: render again so the button names what it will do. */
   componentDidCatch(error: unknown): void {
      const chunk = chunkOf(error);
      if (!chunk) return;
      void chunk.probed.then(() => {
         if (this.mounted && chunk.gone && this.state.error === error) this.forceUpdate();
      });
   }

   componentDidUpdate(prev: ChunkBoundaryProps): void {
      if (!this.state.failed) return;
      this.focusPending = false;
      const reopened = this.props.overlay?.open && !prev.overlay?.open;
      if (reopened || !Object.is(prev.resetKey, this.props.resetKey)) this.clear({ retried: null });
   }

   componentWillUnmount(): void {
      this.mounted = false;
      if (this.state.failed) chunkOf(this.state.error)?.reset();
   }

   private plan(): 'retry' | 'reload' {
      const chunk = chunkOf(this.state.error);
      if (reloadedJustNow() || (chunk && offline())) return 'retry';
      if (!chunk) return 'reload';
      return chunk.gone || this.state.retried === chunk ? 'reload' : 'retry';
   }

   private clear(extra: Partial<ChunkBoundaryState> = {}): void {
      chunkOf(this.state.error)?.reset();
      this.setState(state => ({ ...state, failed: false, error: null, attempt: state.attempt + 1, ...extra }));
   }

   retry = (): void => {
      if (this.plan() === 'reload' && reloadPage()) return;
      this.focusPending = true;
      this.clear({ retried: chunkOf(this.state.error) ?? null });
   };

   /**
    * After a Retry: focus on the restored part's heading (or the part), not lost on the page. A dialog (overlay) moves
    * focus itself once open: not here, before it is.
    */
   restored = (): void => {
      if (!this.focusPending || this.props.overlay) return;
      this.focusPending = false;
      const parts: Element[] = [];
      for (let el = this.start.current?.nextElementSibling; el; el = el.nextElementSibling) parts.push(el);
      const heading = parts.map(el => el.matches(HEADINGS) ? el : el.querySelector(HEADINGS)).find(el => el !== null);
      const target = (heading ?? parts[0]) as HTMLElement | undefined;
      if (!target) return;
      if (!target.hasAttribute('tabindex') && target.tabIndex < 0) target.setAttribute('tabindex', '-1');
      target.focus();
   };

   render(): ReactNode {
      const { inline, overlay, children } = this.props;
      if (this.state.failed) {
         if (overlay && !overlay.open) return null;
         // Focus on the note when a Retry failed (the button it was on is gone) and on an overlay's note (in place of
         // the dialog the reader opened).
         return <ChunkError variant={overlay ? 'floating' : inline ? 'inline' : 'route'} reload={this.plan() === 'reload'}
            focus={this.focusPending || !!overlay} onRetry={this.retry} onClose={overlay?.onClose} />;
      }
      return <Restored.Provider value={this.restored}>
         <Fragment key={this.state.attempt}>
            {this.state.attempt > 0 ? <span ref={this.start} hidden /> : null}
            {children}
         </Fragment>
      </Restored.Provider>;
   }
}

function ChunkError({ variant, reload, focus, onRetry, onClose }: {
   variant: 'route' | 'inline' | 'floating'; reload: boolean; focus: boolean; onRetry(): void; onClose?(): void;
}): React.ReactElement {
   const t = useT();
   const note = useRef<HTMLDivElement>(null);
   useEffect(() => { if (focus) note.current?.focus(); }, [ focus ]);
   return <div ref={note} className={variant === 'route' ? 'chunk-error' : `chunk-error chunk-error--${variant}`} role="alert"
      tabIndex={-1} onKeyDown={onClose ? event => { if (event.key === 'Escape') onClose(); } : undefined}>
      <AlertCircle size={16} aria-hidden="true" />
      <p>{t('shell.error.chunk')}</p>
      <Button size="sm" leading={<RotateCw size={14} />} onClick={onRetry}>
         {t(reload ? 'shell.error.reload' : 'shell.error.retry')}
      </Button>
      {onClose ? <IconButton size="sm" label={t('shell.close')} onClick={onClose}><X size={14} aria-hidden="true" /></IconButton> : null}
   </div>;
}
