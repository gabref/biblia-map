import { Fragment, useRef } from 'react';
import { ErrorState } from '../../components/ErrorState';
import { useLocale, useT, type MessageKey } from '../../i18n';
import { AppLink } from '../../routing/AppLink';
import type { RouteParams } from '../../routing/routes';
import type { Period, Source, When } from '../contract';
import { useResolvedEntry } from '../data/hooks';
import type { EntryRef, TimelineStore } from '../data/store';
import { formatDated, whenAlternatives, whenSources } from '../format/dates';
import { entryHref, entryKindKey, entryName } from '../format/entries';
import { newSources } from '../format/sources';
import { txt } from '../format/text';
import { verseRangeHref, verseRangeLabel } from '../format/verses';
import { ContributedBy } from './ContributedBy';
import { useEntryLanding } from './entryLanding';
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
   const card = useRef<HTMLElement>(null);
   useEntryLanding(card);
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
         details.push([ 'timeline.kind.region', links(entry.row.regions) ], [ 'timeline.entry.place', links(entry.row.places) ],
            [ 'timeline.entry.foundBy', links(entry.row.foundBy ?? []) ], [ 'timeline.entry.finds', links(entry.row.finds ?? []) ]);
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
   const periodName = (period: Period) => <>{t(`timeline.periodRole.${period.role}`)}{period.label && ` · ${txt(period.label, locale)}`}</>;
   // The sources that hang on one date, period or family tie, each list under what it backs. A source the entry's own
   // list already has is not repeated.
   const backing: Array<[ React.ReactNode, Source[] ]> = [];
   function back(what: React.ReactNode, sources: Source[]) {
      const list = newSources(sources, row.sources);
      if (list.length) backing.push([ what, list ]);
   }
   back(t(dateKey), whenSources(date ?? null));
   if (entry.kind === 'person') {
      const { periods, parents, ancestors, relations } = entry.row, up = [ ...parents, ...ancestors ];
      for (const period of periods) back(periodName(period), [ ...period.sources, ...whenSources(period.when) ]);
      back(<>{t('timeline.genealogy.up')} {links(up.map(tie => tie.person))}</>, up.flatMap(tie => tie.sources));
      back(<>{t('timeline.genealogy.specialTies')}: {links(relations.map(tie => tie.person))}</>, relations.flatMap(tie => tie.sources));
   }
   // Without any, the verses that name it are what the entry rests on.
   const sources = row.sources.length || backing.length || !('refs' in row) ? newSources(row.sources)
      : row.refs.map((range): Source => ({ cite: '', verses: [ range ] }));
   return <article className="tl-entry" ref={card}>
      <p className="eyebrow">{t(entry.kind === 'event' && entry.row.textKind ? `timeline.textKind.${entry.row.textKind}` : entryKindKey(entry.kind))}</p>
      <div className="tl-entry-heading">
         <Heading>{entryName(entry, store, locale)}</Heading><ReviewMark review={row.review} />
         {onClose && <button type="button" onClick={onClose}>{t('timeline.entry.close')}</button>}
      </div>
      {entry.kind === 'event' && entry.row.summary && <p>{txt(entry.row.summary, locale)}</p>}
      {row.confidence !== 'high' && <span className="tl-badge">{t('timeline.entry.confidence', { level: t(`timeline.confidence.${row.confidence}`) })}</span>}
      <dl>
         {details.map(([ key, value ]) => value || value === 0 ? <Fragment key={key}><dt>{t(key)}</dt><dd>{value}</dd></Fragment> : null)}
         {entry.kind === 'person' && entry.row.periods.map((period, i) => <Fragment key={i}>
            <dt>{periodName(period)}</dt>
            <dd>{dated(period.when)}</dd>
         </Fragment>)}
      </dl>
      <strong>{t('timeline.entry.sources')}</strong>
      {(sources.length > 0 || !backing.length) && <SourceList sources={sources} params={params} />}
      {backing.map(([ what, list ], i) => <div key={i}><p className="caption">{what}</p><SourceList sources={list} params={params} /></div>)}
      <UnverifiedLinksNote count={row.unverifiedLinks} />
      {row.reviewedBy && <p className="caption">{t('timeline.entry.reviewedBy', { name: row.reviewedBy })}</p>}
      <ContributedBy ids={row.contributedBy} />
      {children}
      {suggest && <SuggestCorrection params={params} />}
   </article>;
}
