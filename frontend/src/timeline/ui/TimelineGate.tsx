import { useEffect } from 'react';
import { ErrorState } from '../../components/ErrorState';
import { LoadingShimmer } from '../../components/LoadingShimmer';
import { useT } from '../../i18n';
import type { TimelineState } from '../data/hooks';
import type { TimelineStore } from '../data/store';
import { showsPeriodOf } from '../period';
import { TimelineEmpty } from './TimelineEmpty';

export function TimelineGate({ state, isEmpty, children }: {
   state: TimelineState; isEmpty?(store: TimelineStore): boolean; children(store: TimelineStore): React.ReactNode;
}): React.ReactElement {
   const t = useT(), store = state.status === 'ready' ? state.store : null;
   useEffect(() => { if (store) showsPeriodOf(store); }, [ store ]);
   if (state.status === 'loading') return <LoadingShimmer rows={6} label={t('timeline.loading')} />;
   if (state.status === 'error') return <ErrorState
      title={t(state.outOfDate ? 'timeline.error.outOfDate' : 'timeline.error.title')}
      error={state.error} onRetry={state.outOfDate ? undefined : state.retry} />;
   if (state.set === 'checked' && isEmpty?.(state.store)) return <TimelineEmpty />;
   return <>{children(state.store)}</>;
}
