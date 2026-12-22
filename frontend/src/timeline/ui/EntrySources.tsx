import { useRef } from 'react';
import { useT } from '../../i18n';
import type { RouteParams } from '../../routing/routes';
import type { Source } from '../contract';
import { opensOnEntry, useEntryLanding } from './entryLanding';
import { Disclosure } from './Disclosure';
import { SourceList } from './SourceList';

/** The sources of an entry that has no card of its own (a journey, a lineage): open when the page was opened for it. */
export function EntrySources({ sources, params }: { sources: readonly Source[]; params: RouteParams }): React.ReactElement {
   const t = useT();
   const box = useRef<HTMLDivElement>(null);
   useEntryLanding(box);
   return <Disclosure label={t('timeline.entry.sources')} defaultOpen={opensOnEntry()}>
      <div ref={box}><SourceList sources={sources} params={params} /></div>
   </Disclosure>;
}
