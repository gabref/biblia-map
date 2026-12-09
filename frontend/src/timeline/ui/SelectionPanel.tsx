import type { RouteParams } from '../../routing/routes';
import type { TimelineStore, EntryRef } from '../data/store';
import { EntrySelection } from './SelectionSheet';

export function SelectionPanel({ store, entry, params, onClose, onShowInChart }: {
   store: TimelineStore; entry: EntryRef; params: RouteParams; onClose(): void; onShowInChart?(chapterId: string): void;
}): React.ReactElement {
   return <section className="panel tl-selection">
      <EntrySelection {...{ store, entry, params, onClose, onShowInChart }} />
   </section>;
}
