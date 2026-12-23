import { useMemo, useRef, useState } from 'react';
import { abbreviateBookNames } from '../../../graph/neighborhood';
import { useLocale, useT } from '../../../i18n';
import { AppLink } from '../../../routing/AppLink';
import { jwFinderChapterHref } from '../../../routing/externalLinks';
import { chapterHref, timelineHref, type RouteParams } from '../../../routing/routes';
import type { Prophecy } from '../../../timeline/contract';
import { useTimeline } from '../../../timeline/data/hooks';
import type { TimelineStore } from '../../../timeline/data/store';
import { chapterColor } from '../../../timeline/format/colors';
import { formatDated, whenMid, whenSources } from '../../../timeline/format/dates';
import { chapterName } from '../../../timeline/format/entries';
import { newSources } from '../../../timeline/format/sources';
import { txt } from '../../../timeline/format/text';
import { Disclosure } from '../../../timeline/ui/Disclosure';
import { ResearchCards } from '../../../timeline/ui/ResearchCards';
import { ReviewMark } from '../../../timeline/ui/ReviewMark';
import { opensOnEntry, useEntryLanding } from '../../../timeline/ui/entryLanding';
import { SourceList } from '../../../timeline/ui/SourceList';
import { TimelineGate } from '../../../timeline/ui/TimelineGate';
import { UnverifiedLinksNote } from '../../../timeline/ui/UnverifiedLinksNote';
import { parseYear, setViewParams, useViewParam } from '../../../timeline/urlState';
import { FIRST_FILES, type TimelineViewProps } from '../../../timeline/views';
import { TimelineFilters, useTimelineNarrow } from '../../../timeline/ui/TimelineFilters';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { ChartLayout } from '../main/ChartLayout';
import { CanonBand } from './CanonBand';
import { FanChart, ZoneToggles } from './FanChart';
import { convergenceYears, landingCounts, landingYear, type Hit } from './fanLayout';
import { notableFromCounts } from '../../../timeline/scale/ticks';
import { DEFAULT_FILTERS, filterCount, type ProphecyFilters } from './prophecyFilters';
import { KindIcon, ListFilterChips, ProphecyList } from './ProphecyList';
import { alternativeDates, axisYear, dateText, fulfilmentDate, fulfilmentName, zoneName } from './prophecyText';
import './prophecies.css';

function ChainPanel({ prophecy, store, params, isolated, onToggle }: {
   prophecy: Prophecy; store: TimelineStore; params: RouteParams; isolated: string | null; onToggle(id: string): void;
}): React.ReactElement {
   const t = useT(), locale = useLocale();
   const panel = useRef<HTMLElement>(null);
   useEntryLanding(panel);
   const index = prophecy.fulfilments.findIndex(f => f.id === isolated);
   const item = prophecy.fulfilments[index];
   const mapYear = (item && landingYear(item)) ?? whenMid(prophecy.spoken);
   const ch = store.get(prophecy.chapters[0]);
   const chapter = ch?.kind === 'chapter' ? ch.row : null;
   const name = chapter && chapterName(chapter.id, store, locale);
   const jw = chapter && jwFinderChapterHref(chapter.book, chapter.chapter, { lang: params.lang ?? locale, publicationSymbol: undefined });
   return <section ref={panel} id="prophecy-selection-details" className="pf-panel pf-detail tl-card-panel" aria-label={t('timeline.prophecies.chain')}>
      <h2>{t('timeline.prophecies.chain')}</h2>
      <p><strong>{txt(prophecy.title, locale)}</strong></p>
      <p className="caption">{index >= 0 ? t('timeline.prophecies.chainNoteSel', { n: index + 1 }) : t('timeline.prophecies.chainNote')}</p>
      <ol className="pf-chain">{prophecy.fulfilments.map(f => {
         const parent = f.extends && store.get(f.extends);
         const alternatives = alternativeDates(f.when, locale);
         const extendsLabel = parent && parent.kind === 'fulfilment'
            ? t('timeline.prophecies.extendsPrev', { name: fulfilmentName(parent.row, store, locale) }) : null;
         return <li key={f.id}>
            {extendsLabel && <span role="img" aria-label={extendsLabel} title={extendsLabel}>→</span>}
            <div><button className="pf-card" aria-pressed={f.id === isolated} onClick={() => onToggle(f.id)}>
               <span><KindIcon kind={f.kind} /> {t(`timeline.fulfilment.${f.kind}`)} · {zoneName(f, locale)}</span>
               <strong>{fulfilmentName(f, store, locale)}</strong><small>{f.future ? t('timeline.year.future') : formatDated(f.when, locale)}</small>
               {alternatives.length > 0 && <span className="tl-badge">{t('timeline.entry.altDating')} · {alternatives.join(' · ')}</span>}
               <span className="tl-badge">{t('timeline.entry.confidence', { level: t(`timeline.confidence.${f.confidence}`) })}</span>
               <ReviewMark review={f.review} />
               {f.beforeWriting && <span className="tl-badge">{t('timeline.prophecies.beforeWriting')}</span>}
            </button><UnverifiedLinksNote count={f.unverifiedLinks} /></div>
         </li>;
      })}</ol>
      <dl>
         {chapter && <><dt>{t('timeline.prophecies.chapter')}</dt><dd>{name} · {dateText(chapter.written, locale)}</dd></>}
         <dt>{t('timeline.entry.sources')}</dt><dd><SourceList sources={prophecy.sources} params={params} />
            {/* Folded: open, their length would move the band of the canon below with each prophecy picked. */}
            <Disclosure key={prophecy.id} label={t('timeline.prophecies.convCount', { count: prophecy.fulfilments.length })} defaultOpen={opensOnEntry()}>
               {prophecy.fulfilments.map(f => <div key={f.id}><p className="caption">{fulfilmentName(f, store, locale)}</p>
                  <SourceList sources={newSources([ ...f.sources, ...whenSources(f.when) ])} params={params} /></div>)}
            </Disclosure></dd>
      </dl>
      {store.has('research/index.json') && <ResearchCards store={store} id={prophecy.id} params={params} />}
      {chapter && name && <div className="tl-row-links">
         <strong>{t('timeline.prophecies.openChapter', { name })}</strong>
         <AppLink href={chapterHref({ bookNumber: chapter.book, chapterNumber: chapter.chapter }, params)}>
            {t('timeline.entry.openBibliaMap', { ref: name })}</AppLink>
         {jw && <a href={jw} target="_blank" rel="noreferrer">{t('timeline.entry.openJw', { ref: name })}</a>}
      </div>}
      <div className="tl-row-links"><strong>{t('timeline.prophecies.goTo')}</strong>
         {chapter && <AppLink href={timelineHref('main', params, [['pin', chapter.id]])}>{t('timeline.prophecies.goMain')}</AppLink>}
         <AppLink href={timelineHref('map', params, mapYear == null ? [] : [['year', String(Math.round(mapYear))]])}>
            {t('timeline.prophecies.goMap')}</AppLink>
      </div>
   </section>;
}

function ConvergencePanel({ hits, store, year, select }: {
   hits: Hit[]; store: TimelineStore; year: number | null; select(p: Prophecy): void;
}): React.ReactElement {
   const t = useT(), locale = useLocale();
   const abbreviations = useMemo(() => abbreviateBookNames(store.core().books.map(b => ({
      bookNumber: b.book, name: txt(b.name, locale),
   }))), [store, locale]);
   const title = t('timeline.prophecies.convergeTitle', { year: year === null ? '—' : axisYear(year, locale) });
   return <section id="prophecy-selection-details" className="pf-panel pf-detail tl-card-panel" aria-label={title}>
      <h2>{title}</h2><p>{t('timeline.prophecies.convCount', { count: hits.length })}</p>
      {!hits.length && <p>{t('timeline.prophecies.convEmpty')}</p>}
      {hits.map(({ prophecy: p, fulfilment: f }) => {
         const ch = store.get(p.chapters[0]);
         return <div key={f.id}><button className="pf-hit" onClick={() => select(p)}><KindIcon kind={f.kind} />
            {ch?.kind === 'chapter' && <abbr title={chapterName(ch.row.id, store, locale)} style={{ color: chapterColor(ch.row.book) }}>
               {abbreviations.get(ch.row.book)} {ch.row.chapter}</abbr>}
            <strong>{txt(p.title, locale)}</strong><span>{t(`timeline.fulfilment.${f.kind}`)} · {fulfilmentName(f, store, locale)}</span>
            <small>{fulfilmentDate(f, locale)}</small><ReviewMark review={f.review} />
            {!p.spoken && <span>{t('timeline.prophecies.spokenNotVerified')}</span>}
         </button><UnverifiedLinksNote count={f.unverifiedLinks} /></div>;
      })}
   </section>;
}

function Prophecies({ store, params }: { store: TimelineStore; params: RouteParams }): React.ReactElement {
   const t = useT(), rows = store.prophecies(), id = useViewParam('sel');
   const mode = useViewParam('mode') === 'conv' ? 'conv' : 'fan';
   const entry = id && store.get(id);
   const prophecy = !id ? rows[0] ?? null : entry && entry.kind === 'fulfilment' ? entry.prophecy
      : entry && entry.kind === 'prophecy' ? entry.row : null;
   const all = useMemo(() => rows.flatMap(p => p.fulfilments.map(f => ({ prophecy: p, fulfilment: f }))), [rows]);
   const years = useMemo(() => {
      const shared = convergenceYears(rows);
      if (!shared.includes(1914) && all.some(h => landingYear(h.fulfilment) === 1914)) shared.push(1914);
      return shared.sort((a, b) => a - b);
   }, [rows, all]);
   const chosen = parseYear(useViewParam('year'));
   // On the fan the year in the address is another view's: it opens the convergence only when something lands on it.
   const year = chosen !== null && (mode === 'conv' || all.some(h => landingYear(h.fulfilment) === chosen)) ? chosen : years[0] ?? null;
   // Years many prophecies land on: labelled first on the fan's axis and in the band's gutter (owner rule 2026-12-09).
   const notable = useMemo(() => notableFromCounts(landingCounts(rows, true)), [rows]);
   const hits = useMemo(() => mode === 'fan' ? all.filter(h => h.prophecy === prophecy)
      : all.filter(h => year !== null && landingYear(h.fulfilment) === year), [all, mode, prophecy, year]);
   // A link to one fulfilment opens its prophecy with that fulfilment picked out.
   const [isolated, setIsolated] = useState<string | null>(entry && entry.kind === 'fulfilment' ? entry.row.id : null);
   const [filters, setFilters] = useState<ProphecyFilters>(DEFAULT_FILTERS);
   const narrow = useTimelineNarrow();
   const active = mode === 'fan' && prophecy?.fulfilments.some(f => f.id === isolated) ? isolated : null;
   function select(p: Prophecy) {
      setIsolated(null);
      setViewParams({ sel: p.id, mode: null, ...(mode === 'conv' && { year: null }) });
   }
   function toggle(id: string) { setIsolated(active === id ? null : id); }
   // Narrow: a tap on a fulfilment selects it and opens the sheet, so it isolates rather than toggles.
   function hit(h: Hit) {
      if (mode === 'conv') select(h.prophecy);
      else if (narrow) setIsolated(h.fulfilment.id);
      else toggle(h.fulfilment.id);
   }
   const zoneToggles = <ZoneToggles filters={filters} onFilters={setFilters} />;
   const listChips = <ListFilterChips filters={filters} onFilters={setFilters} />;
   return <div className="pf-page">
      {narrow && <TimelineFilters count={filterCount(filters, store.set)}>{zoneToggles}{listChips}</TimelineFilters>}
      {id && !prophecy && <p role="status">{t(store.set === 'checked' ? 'timeline.set.notInSet' : 'timeline.notShown', { name: id })}</p>}
      <FanChart store={store} params={params} prophecy={prophecy} mode={mode} year={year} years={years} hits={hits} isolated={active}
         onSelect={select} onHit={hit} filters={filters} onFilters={setFilters} controls={!narrow && zoneToggles} notable={notable} />
      <div className="pf-panels">
         <ProphecyList store={store} selected={prophecy?.id ?? null} onSelect={select} filters={filters}
            controls={!narrow && listChips} cards={narrow} />
         {mode === 'conv' ? <ConvergencePanel hits={hits} store={store} year={year} select={select} /> :
            prophecy && <ChainPanel store={store} prophecy={prophecy} params={params} isolated={active} onToggle={toggle} />}
      </div>
      <CanonBand store={store} selected={prophecy?.id ?? null} onSelect={select} />
   </div>;
}

export function PropheciesView({ params }: TimelineViewProps): React.ReactElement {
   const t = useT();
   const narrow = useTimelineNarrow();
   const coarse = useMediaQuery('(pointer: coarse)');
   const state = useTimeline(FIRST_FILES.prophecies, { idle: ['research/index.json', 'people.json'] });
   const rows = state.status === 'ready' ? state.store.prophecies() : null;
   const stat = rows && t('timeline.prophecies.stat', { count: rows.length, fulfilments: rows.reduce((n, p) => n + p.fulfilments.length, 0) });
   const about = <>
      <p>{t(coarse ? 'timeline.zoom.hintTouch' : 'timeline.prophecies.zoomHint')}</p>
      <p>{t(coarse ? 'timeline.prophecies.hovNoteTouch' : 'timeline.prophecies.hovNote')}</p>
      {narrow && <p>{coarse ? t('timeline.prophecies.bandNoteTouch')
         : <>{t('timeline.prophecies.bandHint')} {t('timeline.prophecies.bandNote')}</>}</p>}
   </>;
   return <ChartLayout narrow={narrow} view="prophecies" title={t('timeline.view.prophecies.title')} description={t('timeline.view.prophecies.description')}
      about={about} actions={stat && <span>{stat}</span>}>
      {narrow && stat && <p className="pf-stat">{stat}</p>}
      <TimelineGate state={state} isEmpty={s => !s.prophecies().length}>
         {store => <Prophecies key={store.set} store={store} params={params} />}
      </TimelineGate>
   </ChartLayout>;
}
