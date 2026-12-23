import { Fragment, useState } from 'react';
import { ErrorState } from '../../components/ErrorState';
import { Skeleton } from '../../components/ui/Skeleton';
import { useLocale, useT } from '../../i18n';
import { AppLink } from '../../routing/AppLink';
import type { RouteParams } from '../../routing/routes';
import type { PassageMode, VerseRange } from '../contract';
import { usePassages } from '../data/hooks';
import type { TimelineStore } from '../data/store';
import { txt } from '../format/text';
import { verseRangeHref, verseRangeJwHref, verseRangeLabel } from '../format/verses';

interface Props {
   store: TimelineStore; id: string; isPerson: boolean; params: RouteParams; onShowInChart?(chapterId: string): void; cap?: number;
}
export function PassagesPanel(props: Props): React.ReactElement {
   return <Passages key={props.store.set + '/' + props.id} {...props} />;
}
function Passages({ store, id, isPerson, params, onShowInChart, cap = 10 }: Props): React.ReactElement | null {
   const t = useT(), locale = useLocale();
   const { data, error } = usePassages(store, id);
   const [ mode, setMode ] = useState<PassageMode | 'all'>('all');
   const [ more, setMore ] = useState(false);
   if (error) return <ErrorState title={t('timeline.error.title')} error={error} />;
   if (!data) return <Skeleton />;
   const entry = store.get(id);
   // What the Bible does not tell has no passage to wait for.
   if (!data.length && !isPerson && entry && 'scope' in entry.row && entry.row.scope === 'world') return null;
   const filtered = mode === 'all' ? data : data.filter(p => p.mode === mode);
   return <section className="tl-passages">
      <h3>{t(isPerson ? 'timeline.passages.titlePerson' : 'timeline.passages.title', { count: data.length })}</h3>
      {!data.length ? <p>{t('timeline.passages.none')}</p> : <>
         <div role="group" aria-label={t('timeline.passages.kindGroup')} className="tl-seg">
            {([ 'all', 'narrates', 'speaks', 'recalls', 'foretells', 'wrote' ] as const).map(kind => {
               const count = kind === 'all' ? data.length : data.filter(p => p.mode === kind).length;
               return count > 0 && <button type="button" aria-pressed={kind === mode} key={kind}
                  onClick={() => { setMode(kind); setMore(false); }}>{t(`timeline.passages.${kind}`, { count })}</button>;
            })}
         </div>
         {/* One row per range: the reference, then its two links (prototype vrow: ref · what · links). */}
         <ul className="tl-passage-list">{(more ? filtered : filtered.slice(0, cap)).map((p, i) => {
            const [ first, ...rest ] = p.refs;
            return <li className="tl-vrow" key={i}>
               <strong>{first && verseRangeLabel(first, locale)}</strong>
               <span><span className="tl-badge">{t(`timeline.passages.${p.mode}`, { count: '' }).trim()}</span> {txt(p.label, locale)}</span>
               <div className="tl-row-links">
                  {p.chapter && onShowInChart && <button type="button" onClick={() => onShowInChart(p.chapter!)}>{t('timeline.passages.inChart')}</button>}
                  {first && <RangeLinks range={first} params={params} />}
               </div>
               {rest.map((range, j) => <Fragment key={j}>
                  <strong className="tl-vrow-ref">{verseRangeLabel(range, locale)}</strong>
                  <div className="tl-row-links tl-vrow-links"><RangeLinks range={range} params={params} /></div>
               </Fragment>)}
            </li>;
         })}</ul>
         {filtered.length > cap && <button type="button" aria-expanded={more} onClick={() => setMore(!more)}>
            {t(more ? 'timeline.passages.less' : 'timeline.passages.more', { count: filtered.length })}
         </button>}
      </>}
   </section>;
}

function RangeLinks({ range, params }: { range: VerseRange; params: RouteParams }): React.ReactElement {
   const t = useT(), locale = useLocale();
   const reference = verseRangeLabel(range, locale);
   const jw = verseRangeJwHref(range, params.lang ?? locale);
   return <span>
      <AppLink href={verseRangeHref(range, params)} title={t('timeline.entry.openBibliaMap', { ref: reference })}>{t('timeline.passages.bibliamap')}</AppLink>
      {jw && <a href={jw} target="_blank" rel="noreferrer" title={t('timeline.entry.openJw', { ref: reference })}>{t('timeline.passages.jw')}</a>}
   </span>;
}
