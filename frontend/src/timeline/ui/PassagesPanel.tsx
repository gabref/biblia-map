import { useState } from 'react';
import { ErrorState } from '../../components/ErrorState';
import { Skeleton } from '../../components/ui/Skeleton';
import { useLocale, useT } from '../../i18n';
import { AppLink } from '../../routing/AppLink';
import type { RouteParams } from '../../routing/routes';
import type { PassageMode } from '../contract';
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
function Passages({ store, id, isPerson, params, onShowInChart, cap = 10 }: Props): React.ReactElement {
   const t = useT(), locale = useLocale();
   const { data, error } = usePassages(store, id);
   const [ mode, setMode ] = useState<PassageMode | 'all'>('all');
   const [ more, setMore ] = useState(false);
   if (error) return <ErrorState title={t('timeline.error.title')} error={error} />;
   if (!data) return <Skeleton />;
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
         <ul className="tl-passage-list">{(more ? filtered : filtered.slice(0, cap)).map((p, i) => <li className="tl-vrow" key={i}>
            <strong>{p.refs.map(ref => verseRangeLabel(ref, locale)).join(', ')}</strong>
            <span><span className="tl-badge">{t(`timeline.passages.${p.mode}`, { count: '' }).trim()}</span> {txt(p.label, locale)}</span>
            <div className="tl-row-links">
               {p.chapter && onShowInChart && <button type="button" onClick={() => onShowInChart(p.chapter!)}>{t('timeline.passages.inChart')}</button>}
               {p.refs.map((ref, j) => {
                  const reference = verseRangeLabel(ref, locale);
                  const jw = verseRangeJwHref(ref, params.lang ?? locale);
                  return <span key={j}>
                     <AppLink href={verseRangeHref(ref, params)} title={t('timeline.entry.openBibliaMap', { ref: reference })}>{t('timeline.passages.bibliamap')}</AppLink>
                     {jw && <a href={jw} target="_blank" rel="noreferrer" title={t('timeline.entry.openJw', { ref: reference })}>{t('timeline.passages.jw')}</a>}
                  </span>;
               })}
            </div>
         </li>)}</ul>
         {filtered.length > cap && <button type="button" aria-expanded={more} onClick={() => setMore(!more)}>
            {t(more ? 'timeline.passages.less' : 'timeline.passages.more', { count: filtered.length })}
         </button>}
      </>}
   </section>;
}
