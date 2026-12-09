import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Tabs } from '../../../components/ui/Tabs';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { useOverflowEdges } from '../../../hooks/useOverflowEdges';
import { hasMessage, useLocale, useT } from '../../../i18n';
import { AppLink } from '../../../routing/AppLink';
import { navigate, useRoute, type RouteParams } from '../../../routing/routes';
import type { ChecklistItem, ChecklistList, ChecklistsFile } from '../../../timeline/contract';
import { txt } from '../../../timeline/format/text';
import { verseRangeHref, verseRangeLabel } from '../../../timeline/format/verses';
import { useVirtualRows } from '../../../timeline/ui/VirtualList';
import { effectiveStatus, type Marks } from './marks';

const statuses = [ 'all', 'todo', 'pending', 'checked' ] as const;
const rowHeightWide = 40, rowHeightTouch = 44;
const reviewCommand = 'bibliamap-timeline mark-checked';

function setFilter(key: 'list' | 'status' | 'check' | 'q', value: string): void {
   const url = new URL(location.href);
   if (value) url.searchParams.set(key, value);
   else url.searchParams.delete(key);
   navigate(url.pathname + url.search + url.hash, { replace: true });
}

function ListTab({ list }: { list: ChecklistList }): React.ReactElement {
   const t = useT();
   const key = 'timeline.review.list.' + list.list;
   const name = hasMessage(key) ? t(key) : list.list.charAt(0).toUpperCase() + list.list.slice(1);
   const { checked, pending, total } = list.counts;
   const label = t('timeline.review.progress', { checked, total });
   return <span className="review-tab">
      <span>{name} <small>{checked} / {total}</small></span>
      <span className="review-progress" role="progressbar" aria-label={name} aria-valuetext={label}
         aria-valuemin={0} aria-valuemax={total} aria-valuenow={checked} title={label}>
         <span style={{ width: (100 * checked / (total || 1)) + '%' }} />
         <span style={{ width: (100 * pending / (total || 1)) + '%' }} />
      </span>
   </span>;
}

interface TableProps {
   marks: Marks;
   onToggle(item: ChecklistItem): void;
   onOpen(item: ChecklistItem): void;
   params: RouteParams;
}

function Rows({ items, marks, params, onToggle, onOpen }: TableProps & { items: ChecklistItem[] }): React.ReactElement {
   const t = useT(), locale = useLocale();
   const rowHeight = useMediaQuery('(max-width: 760px), (pointer: coarse)') ? rowHeightTouch : rowHeightWide;
   const [ scrollTop, setScrollTop ] = useState(0);
   const [ viewport, setViewport ] = useState(() => window.innerHeight * 0.7);
   useEffect(() => {
      const resize = () => setViewport(window.innerHeight * 0.7);
      window.addEventListener('resize', resize);
      return () => window.removeEventListener('resize', resize);
   }, []);
   const { start, end, padTop, padBottom } = useVirtualRows({ count: items.length, rowHeight, viewport, scrollTop, overscan: 8 });

   return <div className="review-scroll" role="region" aria-label={t('timeline.review.lists')} tabIndex={0}
      onScroll={e => setScrollTop(e.currentTarget.scrollTop)}>
      <div role="table" className="review-table" aria-label={t('timeline.review.lists')} aria-rowcount={items.length + 1}>
         <div role="row" className="review-row review-head" aria-rowindex={1}>
            {([ 'name', 'ref', 'what', 'check', 'status', 'verified' ] as const).map(col =>
               <span role="columnheader" key={col}>{t(`timeline.review.col.${col}`)}</span>)}
            <span role="columnheader">{t('timeline.review.open')}</span>
         </div>
         <div role="rowgroup" style={{ paddingTop: padTop, paddingBottom: padBottom }}>
            {items.slice(start, end).map((item, index) => {
               const name = txt(item.name, locale);
               const status = effectiveStatus(item, marks);
               const checked = status === 'checked' || status === 'markedChecked';
               const what = [ item.kind, item.what ].filter(Boolean).join(' · ');
               return <div role="row" className="review-row" key={item.id} aria-rowindex={start + index + 2} style={{ height: rowHeight }}>
                  <div role="cell"><span title={name}>{name}</span><code title={item.id}>{item.id}</code></div>
                  <div role="cell">{item.firstRef.map((ref, i) => <Fragment key={i}>{i > 0 && ', '}
                     <AppLink href={verseRangeHref(ref, params)}>{verseRangeLabel(ref, locale)}</AppLink>
                  </Fragment>)}</div>
                  <div role="cell" title={what}>{what}</div>
                  <div role="cell">{item.needsCheck && <span className="review-flag">{t('timeline.review.filter.needsCheck')}</span>}</div>
                  <div role="cell"><span className="review-status" data-status={status}>{t(`timeline.review.status.${status}`)}</span></div>
                  <div role="cell"><label className="review-tick"><input type="checkbox" checked={checked} disabled={item.status === 'todo'}
                     title={item.status === 'todo' ? t('timeline.review.todoTitle') : undefined}
                     aria-label={t('timeline.review.tick', { name })} onChange={() => onToggle(item)} /></label></div>
                  <div role="cell">{item.entry && <Button size="sm" onClick={() => onOpen(item)}>{t('timeline.review.open')}</Button>}</div>
               </div>;
            })}
         </div>
      </div>
   </div>;
}

export function ReviewTable({ file, ...props }: TableProps & { file: ChecklistsFile }): React.ReactElement {
   const t = useT(), locale = useLocale();
   useRoute();
   const query = new URLSearchParams(location.search);
   const list = file.lists.find(list => list.list === query.get('list')) ?? file.lists[0];
   const status = statuses.find(value => value === query.get('status')) ?? 'all';
   const check = query.get('check') === '1', search = query.get('q') ?? '';
   // The status chips scroll sideways on a phone: fade only an edge with chips behind it.
   const chips = useRef<HTMLDivElement>(null);
   useOverflowEdges(chips, (list?.list ?? '') + locale);
   const items = useMemo(() => {
      const term = search.trim().toLocaleLowerCase(locale);
      return list?.items.filter(item => (status === 'all' || item.status === status) && (!check || item.needsCheck)
         && (!term || [ txt(item.name, locale), item.name.en, item.what, item.kind, item.id ]
            .some(value => value?.toLocaleLowerCase(locale).includes(term)))) ?? [];
   }, [ list, status, check, search, locale ]);
   return <>
      <div className="review-summary">
         <strong>{t('timeline.review.progress', { checked: file.counts.checked, total: file.counts.total })}</strong>
         <span>{t('timeline.review.status.pending')} · {file.counts.pending}</span>
         <span>{t('timeline.review.status.todo')} · {file.counts.todo}</span>
      </div>
      <p>{t('timeline.review.cliNote')} <code>{reviewCommand}</code></p>
      {list && <>
         <Tabs className="review-tabs" label={t('timeline.review.lists')} value={list.list}
            items={file.lists.map(list => ({ value: list.list, label: <ListTab list={list} /> }))}
            onChange={value => setFilter('list', value)} />
         <div className="review-filters">
            <label>{t('timeline.review.search')} <input type="search" value={search} onChange={e => setFilter('q', e.target.value)} /></label>
            <div className="review-chips" ref={chips}>
               {statuses.map(value => <Button size="sm" key={value} aria-pressed={status === value}
                  onClick={() => setFilter('status', value === 'all' ? '' : value)}>{t(`timeline.review.filter.${value}`)}</Button>)}
               <Button size="sm" aria-pressed={check} onClick={() => setFilter('check', check ? '' : '1')}>{t('timeline.review.filter.needsCheck')}</Button>
            </div>
            <span role="status">{t('timeline.review.shown', { shown: items.length, total: list.counts.total })}</span>
         </div>
         <Rows key={JSON.stringify([ list.list, search, status, check ])} items={items} {...props} />
      </>}
   </>;
}
