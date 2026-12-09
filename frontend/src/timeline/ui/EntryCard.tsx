import { Fragment } from 'react';
import { ErrorState } from '../../components/ErrorState';
import { useLocale, useT, type MessageKey } from '../../i18n';
import { AppLink } from '../../routing/AppLink';
import type { RouteParams } from '../../routing/routes';
import type { When } from '../contract';
import { useResolvedEntry } from '../data/hooks';
import type { EntryRef, TimelineStore } from '../data/store';
import { formatDated, whenAlternatives } from '../format/dates';
import { entryHref, entryKindKey, entryName } from '../format/entries';
import { txt } from '../format/text';
import { verseRangeHref, verseRangeLabel } from '../format/verses';
import { ContributedBy } from './ContributedBy';
import { ReviewMark } from './ReviewMark';
import { SourceList } from './SourceList';
import { SuggestCorrection } from './SuggestCorrection';
import { UnverifiedLinksNote } from './UnverifiedLinksNote';

interface Props {
   entry: EntryRef; store: TimelineStore; params: RouteParams; onClose?(): void; headingLevel?: 2 | 3; children?: React.ReactNode;
   /** The closing "Suggest a correction" link. Off in the owner's review tool, and where a view shows more under the card. */
   suggest?: boolean;
}
function LinkedEntry({ id, store, params }: Pick<Props, 'store' | 'params'> & { id: string }): React.ReactElement {
   const locale = useLocale(), t = useT();
   const state = useResolvedEntry(store, id);
   if (state.status === 'error') return <ErrorState title={t('timeline.error.title')} error={state.error} onRetry={state.retry} />;
   if (state.status !== 'found') return <>{t(state.status === 'notShown' ? 'timeline.notShown' : 'timeline.loading')}</>;
   const { entry } = state;
   return <AppLink href={entryHref(entry.row.id, entry.kind, params, store)}>{entryName(entry, store, locale)}</AppLink>;
}

export function EntryCard({ entry, store, params, headingLevel = 2, onClose, suggest = true, children }: Props): React.ReactElement {
   const t = useT(), locale = useLocale();
   const { row } = entry;
   const Heading = headingLevel === 2 ? 'h2' : 'h3';
   const details: Array<[ MessageKey, React.ReactNode ]> = [];
   function dated(when: When | null) {
      return <>
         {formatDated(when, locale)}
         {whenAlternatives(when).map((alt, i) => <Fragment key={i}>
            {' '}<span className="tl-badge">
               {t('timeline.entry.altDating')} · {formatDated(alt, locale)}
               {alt.chronology !== 'secular' && ` · ${t('timeline.entry.jwChronology')}`}
            </span>
         </Fragment>)}
      </>;
   }
   let date: When | null | undefined;
   let dateKey: MessageKey = 'timeline.entry.when';
   const links = (ids: string[]) => ids.length > 0 && ids.map((id, i) => <Fragment key={id}>
      {i > 0 && ', '}<LinkedEntry id={id} store={store} params={params} />
   </Fragment>);
   switch (entry.kind) {
      case 'person': {
         const p = entry.row;
         date = { from: p.born, to: p.died }; dateKey = 'timeline.entry.life';
         details.push([ 'timeline.entry.roles', p.roles.map(role => t(`timeline.personRole.${role}`)).join(', ') ],
            [ 'timeline.entry.home', p.region && links([ p.region ]) ]);
         break;
      }
      case 'event':
         date = entry.row.when;
         details.push([ 'timeline.kind.region', links(entry.row.regions) ], [ 'timeline.entry.place', links(entry.row.places) ]);
         break;
      case 'chapter': {
         const ch = entry.row;
         date = ch.written; dateKey = 'timeline.entry.written';
         details.push([ 'timeline.entry.how', ch.writtenFrom && t(`timeline.writtenFrom.${ch.writtenFrom}`) ],
            [ 'timeline.entry.writer', txt(ch.writersLabel, locale) || links(ch.writers) ],
            [ 'timeline.entry.place', txt(ch.placeName, locale) || links(ch.places) ]);
         break;
      }
      case 'place':
         date = entry.row.when;
         details.push([ 'timeline.kind.region', links([ entry.row.region ]) ], [ 'timeline.entry.today', txt(entry.row.today?.name, locale) ]);
         break;
      case 'group':
         date = entry.row.when;
         details.push([ 'timeline.kind.group', t(`timeline.groupKind.${entry.row.kind}`) ]);
         break;
      case 'prophecy':
         date = entry.row.spoken;
         details.push([ 'insights.overview.stat.references', entry.row.refs.map((ref, i) => <Fragment key={i}>{i > 0 && ', '}
            <AppLink href={verseRangeHref(ref, params)}>{verseRangeLabel(ref, locale)}</AppLink></Fragment>) ],
            [ 'timeline.kind.fulfilment', entry.row.fulfilments.length ]);
         break;
      case 'fulfilment':
         date = entry.row.when;
         details.push([ 'timeline.kind.fulfilment', t(`timeline.fulfilment.${entry.row.kind}`) ],
            [ 'timeline.kind.event', entry.row.event && links([ entry.row.event ]) ]);
         break;
      case 'territory':
         date = entry.row.when;
         details.push([ 'timeline.kind.group', links([ entry.row.group ]) ]);
         break;
      case 'journey':
         date = entry.row.when;
         details.push([ 'timeline.kind.person', links(entry.row.people) ]);
         break;
   }
   if (date !== undefined) details.unshift([ dateKey, entry.kind === 'fulfilment' && entry.row.future ? t('timeline.year.future') : dated(date) ]);
   return <article className="tl-entry">
      <p className="eyebrow">{t(entryKindKey(entry.kind))}</p>
      <div className="tl-entry-heading">
         <Heading>{entryName(entry, store, locale)}</Heading><ReviewMark review={row.review} />
         {onClose && <button type="button" onClick={onClose}>{t('timeline.entry.close')}</button>}
      </div>
      {row.confidence !== 'high' && <span className="tl-badge">{t('timeline.entry.confidence', { level: t(`timeline.confidence.${row.confidence}`) })}</span>}
      <dl>
         {details.map(([ key, value ]) => value || value === 0 ? <Fragment key={key}><dt>{t(key)}</dt><dd>{value}</dd></Fragment> : null)}
         {entry.kind === 'person' && entry.row.periods.map((period, i) => <Fragment key={i}>
            <dt>{t(`timeline.periodRole.${period.role}`)}{period.label && ` · ${txt(period.label, locale)}`}</dt>
            <dd>{dated(period.when)}</dd>
         </Fragment>)}
      </dl>
      <strong>{t('timeline.entry.sources')}</strong><SourceList sources={row.sources} params={params} />
      <UnverifiedLinksNote count={row.unverifiedLinks} />
      {row.reviewedBy && <p className="caption">{t('timeline.entry.reviewedBy', { name: row.reviewedBy })}</p>}
      <ContributedBy ids={row.contributedBy} />
      {children}
      {suggest && <SuggestCorrection params={params} />}
   </article>;
}
