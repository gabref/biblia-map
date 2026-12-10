import { AlertCircle, RotateCw } from 'lucide-react';
import { Component, Fragment, lazy, useState, type ComponentProps, type ComponentType, type ReactNode } from 'react';

import { useT } from '../i18n';
import { Button } from './ui/Button';

/** Resets of the lazy chunks whose download failed: `retryFailedChunks` makes each one load again on its next render. */
const failed = new Set<() => void>();

/**
 * A component in its own chunk that can be loaded again after a failed download (`React.lazy` keeps a failure for
 * good). `eager`: the download starts now, in parallel with the page's data, not on first render; once it has arrived
 * the component renders without suspending.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- as React.lazy: any component type
export function retryableLazy<T extends ComponentType<any>>(load: () => Promise<{ default: T }>,
   { eager = false }: { eager?: boolean } = {}): ComponentType<ComponentProps<T>> {
   let Loaded: T | null = null;
   let pending: Promise<{ default: T }> | null = null;
   const attempt = () => pending ??= load().then(module => {
      Loaded = module.default;
      return module;
   }, (error: unknown) => {
      pending = null;
      failed.add(reset);
      throw error;
   });
   let Lazy = lazy(attempt);
   function reset() {
      Lazy = lazy(attempt);
   }
   if (eager) attempt().catch(() => undefined);
   return function Chunk(props: ComponentProps<T>): React.ReactElement {
      // Chosen once per mount: swapping the component type later would remount it and drop its state.
      const [ Loading ] = useState(() => (Loaded ?? Lazy) as ComponentType<ComponentProps<T>>);
      return <Loading {...props} />;
   };
}

/** Lets every failed `retryableLazy` chunk load again; false when none had failed. */
export function retryFailedChunks(): boolean {
   const any = failed.size > 0;
   for (const reset of failed) reset();
   failed.clear();
   return any;
}

interface ChunkBoundaryProps {
   children: ReactNode;
   /** A part of a page (a panel): a small note in its place. Without it, the whole route. */
   inline?: boolean;
}

/**
 * Keeps a part that failed to load (or to render) from taking the page down: in its place, "Couldn't load this part"
 * and a Retry that loads the failed chunks again and remounts the part. When no known chunk failed, Retry reloads the
 * page, the only way to get past an error React has cached.
 */
export class ChunkBoundary extends Component<ChunkBoundaryProps, { error: boolean; attempt: number }> {
   state = { error: false, attempt: 0 };

   static getDerivedStateFromError(): { error: boolean } {
      return { error: true };
   }

   retry = (): void => {
      if (!retryFailedChunks()) {
         window.location.reload();
         return;
      }
      this.setState(state => ({ error: false, attempt: state.attempt + 1 }));
   };

   render(): ReactNode {
      if (this.state.error) return <ChunkError inline={this.props.inline} onRetry={this.retry} />;
      return <Fragment key={this.state.attempt}>{this.props.children}</Fragment>;
   }
}

function ChunkError({ inline, onRetry }: { inline?: boolean; onRetry(): void }): React.ReactElement {
   const t = useT();
   return <div className={inline ? 'chunk-error chunk-error--inline' : 'chunk-error'} role="alert">
      <AlertCircle size={16} aria-hidden="true" />
      <p>{t('shell.error.chunk')}</p>
      <Button size="sm" leading={<RotateCw size={14} />} onClick={onRetry}>{t('shell.error.retry')}</Button>
   </div>;
}
