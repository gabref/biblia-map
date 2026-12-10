import { Suspense, useMemo, useRef, useState } from 'react';
import { ChunkBoundary, retryableLazy } from '../../../components/ChunkBoundary';
import { Skeleton } from '../../../components/ui/Skeleton';
import { ErrorState } from '../../../components/ErrorState';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { useLocale, useT } from '../../../i18n';
import { chapterHref, type RouteParams } from '../../../routing/routes';
import type { Book } from '../../../timeline/contract';
import type { TimelineStore } from '../../../timeline/data/store';
import { useResolvedEntry, useTimeline } from '../../../timeline/data/hooks';
import { formatDated, whenMid } from '../../../timeline/format/dates';
import { chapterName, entryName } from '../../../timeline/format/entries';
import { clampWindow, WINDOW_BOUNDS } from '../../../timeline/scale/windows';
import { Disclosure } from '../../../timeline/ui/Disclosure';
import { SelectionPanel } from '../../../timeline/ui/SelectionPanel';
import { EntrySelection, SelectionBack, SelectionList, SelectionSheet, SheetOpenLink } from '../../../timeline/ui/SelectionSheet';
import { TimelineFilters, useTimelineNarrow } from '../../../timeline/ui/TimelineFilters';
import { TimelineGate } from '../../../timeline/ui/TimelineGate';
import { TimelineLayout } from '../../../timeline/ui/TimelineLayout';
import { useZoneWidths } from '../../../timeline/ui/ZoneHandles';
import { formatWindow, parseWindow, setViewParams, useViewParam } from '../../../timeline/urlState';
import { FIRST_FILES, type TimelineViewProps } from '../../../timeline/views';
import { ChapterHeader, WhoSpeaksBar } from './ChapterHeader';
import { MainChart } from './MainChart';
import { createNoteSink, defaultOptions, filterCount, MainActions, MainControls, MainZoomBar, useNoteSink, type MainOptions } from './MainControls';
import { defaultWidths, mainLanes, mainScale, markVisible, type MainLane, type MainWindow } from './mainLayout';
import { formatTarget, parseTarget, type Target } from './whoSpeaks';

/**
 * The panels under the chart are their own chunk (route chunk budget, design pass round 5), requested as soon as this
 * view loads, in parallel with its data (design r5-3); a failed download shows a Retry in their place.
 */
const ChapterDetail = retryableLazy(() => import('./ChapterDetail').then(m => ({ default: m.ChapterDetail })), { eager: true });
/** Where the panels will be, while their chunk loads: the page does not grow under the reader (design r5-3). */
function DetailsSkeleton(): React.ReactElement {
   return <div className="main-details" data-main-details-skeleton="" aria-hidden="true">
      <section className="panel main-detail main-detail--skeleton"><Skeleton lines={9} /></section>
      <section className="panel main-detail main-detail--skeleton"><Skeleton lines={6} /></section>
   </div>;
}

function writePins(ids: string[]) { return ids.slice(-4).join(',') || null; }
function Picker({ store, onPin, onTarget, minor }: {
   store: TimelineStore; onPin(id: string): void; onTarget(target: Target | null): void; minor: boolean;
}): React.ReactElement {
   const t = useT(), locale = useLocale();
   return <div className="main-picker main-row">
      <label>{t('timeline.kind.chapter')} <select value="" onChange={e => onPin(e.target.value)}>
         <option value="">—</option>{store.chapters().map(c => <option key={c.id} value={c.id}>{chapterName(c.id,store,locale)}
            {!c.written && ' · ' + t('timeline.main.dateNotVerified')}</option>)}</select></label>
      <label>{t('timeline.main.refersTo')} <select value="" onChange={e => onTarget(parseTarget(e.target.value, store))}>
         <option value="">—</option><option value="future">{t('timeline.zone.future')}</option>
         {[...store.events().filter(e => e.kind === 'event'), ...store.people(), ...store.core().groups.filter(g => g.scope === 'world')]
            .filter(e => minor || e.importance !== 'minor').map(row => <option key={row.id} value={row.id}>{entryName(store.get(row.id)!,store,locale)}</option>)}
      </select></label>
      <form className="main-row" onSubmit={e => {
         e.preventDefault();
         const input = e.currentTarget.elements.namedItem('year') as HTMLInputElement;
         if (Number.isSafeInteger(input.valueAsNumber)) onTarget({ kind: 'years', lo: input.valueAsNumber, hi: input.valueAsNumber });
      }}><label>{t('timeline.main.axisYear')} <input type="number" step={1} required name="year" /></label>
         <button type="submit" className="main-mini">{t('timeline.main.selectYear')}</button></form>
   </div>;
}

/** What the selection sheet shows (design 4.5): one entry, or the chapters under one tap until one is picked. */
type Sheet = { ids: string[]; picked: string | null };
const single = (id: string): Sheet => ({ ids: [ id ], picked: id });

/** A mark picked on a phone (design 4.5): the entry in a bottom sheet; "Open in BibliaMap" for a chapter. */
function MainSelectionSheet({ store, sheet, params, onClose, onPick, onBack, onShowInChart, returnFocus }: {
   store: TimelineStore; sheet: Sheet | null; params: RouteParams; onClose(): void; onPick(id: string): void; onBack(): void;
   onShowInChart(chapterId: string): void; returnFocus: React.RefObject<HTMLElement | null>;
}): React.ReactElement {
   const t = useT(), locale = useLocale();
   const id = sheet?.picked ?? null;
   const state = useResolvedEntry(store, id);
   const found = state.status === 'found' ? state.entry : null;
   const footer = found?.kind === 'chapter' && <SheetOpenLink reference={chapterName(found.row.id, store, locale)}
      href={chapterHref({ bookNumber: found.row.book, chapterNumber: found.row.chapter }, params)} />;
   const list = !!sheet && sheet.ids.length > 1;
   return <SelectionSheet open={sheet !== null} onClose={onClose} returnFocus={returnFocus} footer={footer || undefined}
      title={found ? entryName(found, store, locale) : id ?? (sheet ? t('timeline.selection.several', { count: sheet.ids.length }) : '')}>
      {id !== null ? <>{list && <SelectionBack onBack={onBack} />}
         <EntrySelection store={store} entry={state} id={id} params={params} onShowInChart={onShowInChart} /></>
         : sheet && <SelectionList onPick={onPick} items={sheet.ids.flatMap(chapter => {
            const entry = store.get(chapter);
            return entry?.kind === 'chapter' ? [ { id: chapter, title: chapterName(chapter, store, locale),
               meta: entry.row.written ? formatDated(entry.row.written, locale) : t('timeline.main.dateNotVerified') } ] : [];
         })} />}
   </SelectionSheet>;
}

function MainContent({ store, params, datasetId, book, onBook, books, options, onOptions }: {
   store: TimelineStore; params: RouteParams; datasetId: string; book: number | null; onBook(book: number | null): void;
   books: Book[]; options: MainOptions; onOptions(value: MainOptions): void;
}): React.ReactElement {
   const t = useT();
   const narrow = useTimelineNarrow();
   const [ sheet, setSheet ] = useState<Sheet | null>(null);
   const region = useRef<HTMLElement | null>(null);
   const pinParam = useViewParam('pin');
   const rawPins = useMemo(() => [...new Set((pinParam ?? '').split(',').filter(Boolean))].slice(-4), [pinParam]);
   const pinEntry = useResolvedEntry(store, rawPins.at(-1) ?? null);
   const pins = useMemo(() => rawPins.flatMap(id => {
      const entry = store.get(id);
      return entry?.kind === 'chapter' ? [entry.row.id] : [];
   }).filter((id, i, all) => all.indexOf(id) === i), [store, store.version, rawPins]);
   const rawSel = useViewParam('sel');
   const selection = useMemo(() => parseTarget(rawSel, store), [rawSel, store, store.version]);
   const targetId = selection && 'id' in selection ? selection.id : null;
   const selected = useResolvedEntry(store, targetId);
   // Former Main links used pin for a person. Keep resolving those links through the same store.
   const legacy = !rawSel && pinEntry.status === 'found' && pinEntry.entry.kind !== 'chapter';
   const candidate = legacy ? pinEntry.entry : selected.entry;
   const entry = candidate && (candidate.kind === 'person' || candidate.kind === 'event' || candidate.kind === 'group') ? candidate : null;
   const target = useMemo<Target | null>(() =>
      entry ? { kind: entry.kind, id: entry.row.id } : targetId ? null : selection, [entry, targetId, selection]);
   const rawWindow = useViewParam('win');
   const window = useMemo<MainWindow>(() => {
      const parsed = parseWindow(rawWindow);
      return parsed ? clampWindow(...parsed) ?? [...WINDOW_BOUNDS] : null;
   }, [rawWindow]);
   const [hover, setHover] = useState<string | null>(null);
   const [lanes, setLanes] = useState<Set<MainLane>>(() => new Set(mainLanes));
   const [yearNote] = useState(createNoteSink);
   const setYearNote = useNoteSink(yearNote);
   const [marksNote, setMarksNote] = useState<'enlarged' | 'numbered' | null>(null);
   const zones = useZoneWidths(defaultWidths, { total: 1092, mainMin: 520 });
   const { gap, modern, future } = zones.widths;
   const widths = useMemo(() => ({ gap, modern, future }), [gap, modern, future]);
   const scale = useMemo(() => mainScale(store, window, widths), [store, window, widths]);
   const chapters = useMemo(() => store.chapters().filter(c => !book || c.book === book), [store, book]);
   const drawable = useMemo(() => chapters.filter(c => markVisible(c, scale)), [chapters, scale]);
   const focus = chapters.find(c => c.id === (hover ?? pins.at(-1))) ?? drawable.find(c => c.id === 'jeremiah-25')
      ?? drawable[0] ?? chapters.find(c => c.written) ?? chapters[0];

   function changeTarget(next: Target | null) {
      setViewParams({ sel: formatTarget(next), ...(legacy && { pin: writePins(pins) }) });
   }
   function togglePin(id: string) {
      const item = store.get(id);
      if (!pins.includes(id) && item?.kind === 'chapter' && book && item.row.book !== book) onBook(null);
      setHover(null);
      setViewParams({ pin: writePins(pins.includes(id) ? pins.filter(p => p !== id) : [...pins, id]) });
   }
   /** Narrow: show a chapter in the sheet and pin it if it is not pinned yet (`ids`: the list it was picked from). */
   function pickChapter(id: string, ids: string[] = [ id ]) {
      setSheet({ ids, picked: id });
      if (!pins.includes(id)) togglePin(id);
   }
   function focusChapter(id: string) {
      const entry = store.get(id);
      if (entry?.kind !== 'chapter') return;
      if (book && entry.row.book !== book) onBook(null);
      if (!lanes.has('writing')) setLanes(new Set(lanes).add('writing'));
      const year = whenMid(entry.row.written);
      const next = pins.slice(0, -1).filter(p => p !== id);
      setHover(null);
      let range = window;
      if (window && year !== null && !markVisible(entry.row, scale)) {
         const half = (window[1] - window[0]) / 2;
         range = clampWindow(year - half, year + half);
      }
      setViewParams({ pin: writePins([...next, id]), win: formatWindow(range) });
   }
   function onWindow(value: MainWindow) { setHover(null); setViewParams({ win: formatWindow(value) }); }
   const missing = (targetId && (selected.status === 'notShown' || (selected.status === 'found' && !entry))) ? targetId :
      pinEntry.status === 'notShown' || (legacy && !entry) ? rawPins.at(-1) : null;
   const error = selected.status === 'error' ? selected : pinEntry.status === 'error' ? pinEntry : null;
   const index = chapters.indexOf(focus);
   const prev = index > 0 ? () => focusChapter(chapters[index-1].id) : undefined;
   const next = index+1 < chapters.length ? () => focusChapter(chapters[index+1].id) : undefined;
   if (!focus) return <p>{t('timeline.notShown')}</p>;
   const prophecies = focus.prophecies.flatMap(id => {
      const entry = store.get(id);
      return entry?.kind === 'prophecy' ? [entry.row] : [];
   });
   const count = filterCount({ set: store.set, lanes, widths: zones.widths, options, book });
   return <>
      <TimelineFilters count={count}>
         {narrow && <MainActions {...{ books, book, onBook, options, onOptions }} />}
         <MainControls {...{ lanes, onLanes: setLanes, options, onOptions, zones, window, onWindow, yearNote, marksNote }} inSheet={narrow} />
      </TimelineFilters>
      {error && <ErrorState title={t('timeline.error.title')} error={error.error} onRetry={error.retry} />}
      {missing && <p role="status">{t(store.set === 'checked' ? 'timeline.set.notInSet' : 'timeline.notShown', { name: missing })}</p>}
      <section className="well main-well">
         <ChapterHeader store={store} chapter={focus} {...{ prophecies, params, pins }} onUnpin={togglePin} onPrev={prev} onNext={next} />
         {target ? <WhoSpeaksBar key={formatTarget(target)} {...{ store, target, scale, book }} windowed={!!window}
            onClear={() => changeTarget(null)} onChapter={focusChapter} /> : !narrow && <p className="caption">{t('timeline.main.hint')}</p>}
         <MainChart {...{ store, lanes, window, options, pins, target, book, onWindow }} widths={widths} focus={focus.id}
            below={narrow && <MainZoomBar window={window} onWindow={onWindow} />} regionRef={region}
            onYearNote={setYearNote} onMarksNote={setMarksNote} onHover={setHover} onZone={zones.set}
            onPin={id => {
               // Narrow, a tap on a mark opens its selection sheet (4.5): a pinned chapter's sheet opens again and
               // only the pin chip (or the sheet) unpins it.
               if (!narrow) togglePin(id);
               else pickChapter(id);
            }}
            onChapters={narrow ? ids => ids.length === 1 ? pickChapter(ids[0]) : setSheet({ ids, picked: null }) : undefined}
            onTarget={next => {
               if (narrow && next && 'id' in next && formatTarget(next) !== formatTarget(target)) setSheet(single(next.id));
               changeTarget(next);
            }}
            onReselect={narrow ? id => setSheet(single(id)) : undefined}
            onClear={() => { setHover(null); setViewParams({ pin: null, sel: null }); }} />
         <Disclosure label={t('timeline.main.pick')}>
            <Picker store={store} onPin={togglePin} onTarget={changeTarget} minor={!!window && window[1] - window[0] <= 300} />
         </Disclosure>
      </section>
      {entry && <SelectionPanel store={store} entry={entry} params={params} onClose={() => changeTarget(null)} onShowInChart={focusChapter} />}
      <ChunkBoundary inline><Suspense fallback={<DetailsSkeleton />}>
         <ChapterDetail chapter={focus} {...{ store, prophecies, params, datasetId }} onPrev={prev} onNext={next} />
      </Suspense></ChunkBoundary>
      {narrow && <MainSelectionSheet store={store} sheet={sheet} params={params} returnFocus={region} onClose={() => setSheet(null)}
         onPick={id => pickChapter(id, sheet?.ids)} onBack={() => sheet && setSheet({ ...sheet, picked: null })}
         onShowInChart={id => { setSheet(null); focusChapter(id); }} />}
   </>;
}

export function MainView({ params, datasetId }: TimelineViewProps): React.ReactElement {
   const t = useT();
   const narrow = useTimelineNarrow(), coarse = useMediaQuery('(pointer: coarse)');
   const state = useTimeline(FIRST_FILES.main, { idle: ['research/index.json'] });
   const [book, setBook] = useState<number | null>(null);
   const [options, onOptions] = useState<MainOptions>(defaultOptions);
   const store = state.status === 'ready' ? state.store : null;
   const written = new Set(store?.chapters().filter(c => c.written).map(c => c.book));
   const books = store?.core().books.filter(b => written.has(b.book)) ?? [];
   const activeBook = book && written.has(book) ? book : null;
   // Narrow: the hints sit in "About this view", in touch wording on a touch screen (4.1, 1.6).
   const about = narrow && <>
      <p>{t(coarse ? 'timeline.main.hintTouch' : 'timeline.main.hint')}</p>
      <p>{t(coarse ? 'timeline.zoom.hintTouch' : 'timeline.zoom.hint')}</p>
      <p>{t(coarse ? 'timeline.main.yearLineTouch' : 'timeline.main.yearLineHint')}</p>
   </>;
   return <div className="main-timeline"><TimelineLayout view="main" title={t('timeline.view.main.title')} description={t(coarse ? 'timeline.view.main.descriptionTouch' : 'timeline.view.main.description')}
      about={about || undefined}
      actions={store && !narrow && <MainActions {...{ books, options, onOptions }} book={activeBook} onBook={setBook} />}>
      <TimelineGate state={state} isEmpty={s => !s.chapters().some(c => c.written)}>
         {s => <MainContent key={s.set} store={s} {...{ params, datasetId, options, onOptions, books }} book={activeBook} onBook={setBook} />}
      </TimelineGate>
   </TimelineLayout></div>;
}
