import type { RouteParams } from '../../routing/routes';
import type { TimelineStore, EntryRef } from '../data/store';
import { EntryCard } from './EntryCard';
import { PassagesPanel } from './PassagesPanel';
import { ResearchCards } from './ResearchCards';

export function SelectionPanel({ store, entry, params, onClose, onShowInChart }: {
   store: TimelineStore; entry: EntryRef; params: RouteParams; onClose(): void; onShowInChart?(chapterId: string): void;
}): React.ReactElement {
   return <section className="panel tl-selection">
      <div><EntryCard {...{ store, entry, params, onClose }} />
         <PassagesPanel store={store} id={entry.row.id} isPerson={entry.kind === 'person'} params={params} onShowInChart={onShowInChart} />
      </div>
      <div><ResearchCards store={store} id={entry.row.id} params={params} /></div>
   </section>;
}
