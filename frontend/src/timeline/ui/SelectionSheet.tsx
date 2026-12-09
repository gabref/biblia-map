import { ChevronLeft } from 'lucide-react';
import { createContext, useContext, useEffect, useRef } from 'react';
import { ErrorState } from '../../components/ErrorState';
import { Sheet } from '../../components/ui/Sheet';
import { Skeleton } from '../../components/ui/Skeleton';
import { useT } from '../../i18n';
import { AppLink } from '../../routing/AppLink';
import type { RouteParams } from '../../routing/routes';
import { useResolvedEntry } from '../data/hooks';
import type { EntryRef, TimelineStore } from '../data/store';
import { EntryCard } from './EntryCard';
import { PassagesPanel } from './PassagesPanel';
import { ResearchCards } from './ResearchCards';
import { SuggestCorrection } from './SuggestCorrection';

/** The row a list pick came from, kept by the sheet so Back can put focus on it again (the list remounts). */
const PickedRow = createContext<{ current: string | null } | null>(null);

type FocusTarget = React.RefObject<HTMLElement | null> | HTMLElement | null;

/**
 * Bottom sheet for a mark picked on a phone (design 4.5). It knows nothing about entries: views put any content in it.
 * A tap on an SVG mark leaves focus on `body`, so on close focus goes to `returnFocus` (the chart's scroll region).
 */
export function SelectionSheet({ open, onClose, title, footer, returnFocus, children }: {
   open: boolean; onClose(): void; title: React.ReactNode; footer?: React.ReactNode; returnFocus?: FocusTarget; children: React.ReactNode;
}): React.ReactElement {
   const wasOpen = useRef(open);
   const picked = useRef<string | null>(null);
   useEffect(() => {
      if (wasOpen.current && !open && returnFocus) {
         const target = 'current' in returnFocus ? returnFocus.current : returnFocus;
         target?.focus({ preventScroll: true });
      }
      if (!open) picked.current = null;
      wasOpen.current = open;
   }, [ open, returnFocus ]);
   return <Sheet open={open} onClose={onClose} side="bottom" size="md" title={title} footer={footer}>
      <PickedRow.Provider value={picked}>{children}</PickedRow.Provider>
   </Sheet>;
}

/** The one sheet action every view uses (design 4.5): a full-width primary link, "Open {ref} in BibliaMap". */
export function SheetOpenLink({ href, reference }: { href: string; reference: string }): React.ReactElement {
   const t = useT();
   return <AppLink className="ui-button ui-button--primary ui-button--lg ui-button--block" href={href}>
      <span className="ui-button__label">{t('timeline.entry.openBibliaMap', { ref: reference })}</span></AppLink>;
}

type EntryState = ReturnType<typeof useResolvedEntry>;

/**
 * What the selection panel shows for an entry, with the three states `useResolvedEntry` has. `entry` is an entry
 * already in hand or that hook's result; `id` names the entry in the "not shown" sentence.
 */
export function EntrySelection({ store, entry, params, extra, id, onClose, onShowInChart }: {
   store: TimelineStore; entry: EntryRef | EntryState; params: RouteParams; extra?: React.ReactNode; id?: string;
   onClose?(): void; onShowInChart?(chapterId: string): void;
}): React.ReactElement | null {
   const t = useT();
   const state: EntryState = 'status' in entry ? entry : { status: 'found', entry };
   if (state.status === 'error') return <ErrorState title={t('timeline.error.title')} error={state.error} onRetry={state.retry} />;
   if (state.status === 'loading') return <div className="tl-selection-loading" aria-busy="true" role="status">
      <Skeleton variant="text" width="40%" /><Skeleton variant="text" lines={3} /><Skeleton variant="block" height={72} />
      <span className="visually-hidden">{t('timeline.loading')}</span>
   </div>;
   if (state.status === 'notShown') return <p className="tl-selection-note" role="status">
      {t(store.set === 'checked' && id ? 'timeline.set.notInSet' : 'timeline.notShown', { name: id ?? '' })}
   </p>;
   if (state.status !== 'found') return null;
   const { entry: found } = state;
   return <div className="tl-selection-body">
      <div>
         <EntryCard {...{ store, params, onClose, entry: found }} suggest={false} />
         {extra && <div className="tl-selection-extra">{extra}</div>}
         <PassagesPanel store={store} id={found.row.id} isPerson={found.kind === 'person'} params={params} onShowInChart={onShowInChart} />
         <SuggestCorrection params={params} />
      </div>
      <div><ResearchCards store={store} id={found.row.id} params={params} /></div>
   </div>;
}

/**
 * Several entries under one tap: 44px rows. The view swaps to `EntrySelection` on pick and shows `SelectionBack`.
 * Picking removes the focused row, so `SelectionBack` takes focus; going back puts focus on the row that was picked.
 */
export function SelectionList({ items, onPick }: {
   items: { id: string; title: string; meta?: string }[]; onPick(id: string): void;
}): React.ReactElement {
   const picked = useContext(PickedRow);
   const list = useRef<HTMLUListElement>(null);
   useEffect(() => {
      const id = picked?.current;
      if (!id) return;
      picked.current = null;
      const rows = list.current?.querySelectorAll<HTMLElement>('button[data-id]');
      for (const row of rows ?? []) if (row.dataset.id === id) row.focus({ preventScroll: true });
   }, [ picked ]);
   return <ul className="tl-selection-list" ref={list}>
      {items.map(item => <li key={item.id}>
         <button type="button" data-id={item.id} onClick={() => { if (picked) picked.current = item.id; onPick(item.id); }}>
            <span className="tl-selection-title">{item.title}</span>
            {item.meta && <span className="tl-selection-meta">{item.meta}</span>}
         </button>
      </li>)}
   </ul>;
}

export function SelectionBack({ onBack }: { onBack(): void }): React.ReactElement {
   const t = useT();
   const button = useRef<HTMLButtonElement>(null);
   useEffect(() => { button.current?.focus({ preventScroll: true }); }, []);
   return <button type="button" className="tl-selection-back" ref={button} onClick={onBack}>
      <ChevronLeft size={16} aria-hidden="true" />{t('timeline.selection.back')}
   </button>;
}
