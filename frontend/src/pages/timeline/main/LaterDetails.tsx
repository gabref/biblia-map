import { useMemo, useState } from 'react';
import { useLocale, useT } from '../../../i18n';
import { AppLink } from '../../../routing/AppLink';
import { timelineHref, type RouteParams } from '../../../routing/routes';
import type { When } from '../../../timeline/contract';
import type { TimelineStore } from '../../../timeline/data/store';
import { knownBounds } from '../../../timeline/format/bounds';
import { paletteVar } from '../../../timeline/format/colors';
import { entryName } from '../../../timeline/format/entries';
import { windowLabel } from '../../../timeline/scale/windows';
import { TextMark } from '../../../timeline/ui/TextMark';
import { useTimelineNarrow } from '../../../timeline/ui/TimelineFilters';
import { formatWindow } from '../../../timeline/urlState';
import { rangeText } from './mainLayout';

/** On a phone the list is one column: its first rows, and the others on request. */
const PHONE_ROWS = 12;
/**
 * The history of the Bible's text in the years on screen, as a list: also what the chart had no room to name. A name picks
 * its entry, as its mark does.
 */
export function LaterDetails({ store, window, params, selected, onPick }: {
   store: TimelineStore; window: [ number, number ]; params: RouteParams; selected: string | null; onPick(id: string): void;
}): React.ReactElement {
   const t = useT(), locale = useLocale(), [ lo, hi ] = window, minor = hi - lo <= 300;
   /** Its years alone: after the Bible's time there is one chronology. */
   const dates = (when: When) => rangeText({ ...when, chronology: undefined }, locale);
   const entries = useMemo(() => store.events().flatMap(event => {
      const years = event.textKind && (minor || event.importance !== 'minor') ? knownBounds(event.when) : null;
      return years && years.hi >= lo && years.lo <= hi ? [ { event, at: years.lo } ] : [];
   }).sort((a, b) => a.at - b.at),
   // eslint-disable-next-line react-hooks/exhaustive-deps -- the store's files load in place (version)
   [ store, store.version, lo, hi, minor ]);
   const [ all, showAll ] = useState(false), short = useTimelineNarrow() && !all && entries.length > PHONE_ROWS + 2;
   return <section className="panel main-detail main-later" aria-labelledby="main-later-list">
      <h2 id="main-later-list">{t('timeline.main.later.list')}</h2>
      <p>{entries.length ? t('timeline.main.later.listCount', { count: entries.length, window: windowLabel(window, locale) }) : t('timeline.main.later.listEmpty')}
         {!minor && ' ' + t('timeline.main.later.listZoom')}</p>
      <ol>{(short ? entries.slice(0, PHONE_ROWS) : entries).map(({ event }) => {
         const found = (event.foundBy ?? []).flatMap(id => { const entry = store.get(id); return entry?.kind === 'event' ? [ dates(entry.row.when) ] : []; });
         return <li key={event.id}>
            <svg aria-hidden="true" width={12} height={12} viewBox="0 0 12 12"><TextMark kind={event.textKind} x={6} y={6} r={4.6} color={paletteVar(event.color)} /></svg>
            <span><small>{dates(event.when)} · {t(`timeline.textKind.${event.textKind!}`)}</small>
               <button type="button" aria-pressed={selected === event.id} onClick={() => onPick(event.id)}>{entryName({ kind: 'event', row: event }, store, locale)}</button>
               {!!found.length && <small>{t('timeline.entry.foundBy')}: {found.join(', ')}</small>}</span></li>;
      })}</ol>
      {short && <button type="button" className="main-mini" onClick={() => showAll(true)}>{t('timeline.spiral.showAll', { count: entries.length })}</button>}
      <p>{t('timeline.main.later.world')} <AppLink href={timelineHref('regions', params, [ [ 'win', formatWindow(window)! ] ])}>{t('timeline.view.regions.title')}</AppLink></p>
   </section>;
}
