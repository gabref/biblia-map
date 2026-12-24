import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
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
import { ALL_YEARS, boundsFrom, clampWindow, goesLater, shownWindow, zoomWindow } from '../../../timeline/scale/windows';
import { onShortAxis } from '../../../timeline/weight';
import { ChartDetailsLink } from '../../../timeline/ui/ChartCard';
import { useYearsBefore } from '../../../timeline/ui/CloseYears';
import { Disclosure } from '../../../timeline/ui/Disclosure';
import { EntrySelection, SelectionBack, SelectionList, SelectionSheet, SheetOpenLink } from '../../../timeline/ui/SelectionSheet';
import { TimelineFilters, useTimelineNarrow } from '../../../timeline/ui/TimelineFilters';
import { TimelineGate } from '../../../timeline/ui/TimelineGate';
import { useZoneWidths } from '../../../timeline/ui/ZoneHandles';
import { formatWindow, parseWindow, setViewParams, useViewParam } from '../../../timeline/urlState';
import { FIRST_FILES, type TimelineViewProps } from '../../../timeline/views';
import { ChartLayout } from './ChartLayout';
import { ChapterHeader, LaterHeader, WhoSpeaksBar } from './ChapterHeader';
import { MainChart, type ZoomSink } from './MainChart';
import { createNoteSink, defaultOptions, filterCount, MainControls, MainZoomBar, useNoteSink, type MainOptions } from './MainControls';
import { defaultWidths, isLater, mainLanes, mainScale, markVisible, pinColors, rangeText, type MainLane, type MainWindow } from './mainLayout';
import { formatTarget, parseTarget, type Target } from './whoSpeaks';

/**
 * The panels under the chart are their own chunk (route chunk budget, design pass round 5), requested as soon as this
 * view loads, in parallel with its data (design r5-3); a failed download shows a Retry in their place.
 */
const MainDetails = retryableLazy(() => import('./ChapterDetail').then(m => ({ default: m.MainDetails })), { eager: true });
/** Where the panels will be, while their chunk loads: the page does not grow under the reader (design r5-3). */
function DetailsSkeleton(): React.ReactElement {
   return <div className="main-details" data-main-details-skeleton="" aria-hidden="true">
      <section className="panel main-detail main-detail--skeleton"><Skeleton lines={9} /></section>
      <section className="panel main-detail main-detail--skeleton"><Skeleton lines={6} /></section>
   </div>;
}

function writePins(ids: string[]) { return ids.slice(-4).join(',') || null; }
/** What was pressed stays where it is on the screen: a row that comes in above it (the pins, who speaks of it) scrolls the page. */
function useKeepPressed(state: string) {
   const pressed = useRef<{ el: Element; top: number } | null>(null);
   useEffect(() => {
      const note = (e: Event) => {
         const el = e.target as Element;
         if (el.closest('.main-drawing')) return;
         pressed.current = { el, top: el.getBoundingClientRect().top };
         setTimeout(() => { pressed.current = null; });
      };
      const types = [ 'click', 'change', 'keydown' ];
      for (const type of types) document.addEventListener(type, note, true);
      return () => { for (const type of types) document.removeEventListener(type, note, true); };
   }, []);
   useLayoutEffect(() => {
      const press = pressed.current;
      const moved = press?.el.isConnected ? press.el.getBoundingClientRect().top - press.top : 0;
      if (moved) globalThis.scrollBy({ top: moved, behavior: 'instant' });
   }, [ state ]);
}
/** The chapter, target and year pickers: their own chunk, loaded when the reader opens them (route chunk budget). */
const Picker = retryableLazy(() => import('./MainPicker').then(m => ({ default: m.Picker })));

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
   const t = useT(), locale = useLocale();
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
      const period = parseWindow(rawWindow);
      return shownWindow(period, boundsFrom(period));
   }, [rawWindow]);
   const [hover, setHover] = useState<string | null>(null);
   useKeepPressed(pins + ' ' + (target && formatTarget(target)));
   const [lanes, setLanes] = useState<Set<MainLane>>(() => new Set(mainLanes));
   const [yearNote] = useState(createNoteSink);
   const setYearNote = useNoteSink(yearNote);
   const zones = useZoneWidths(defaultWidths, { total: 1092, mainMin: 520 });
   const { gap, modern, future } = zones.widths;
   const widths = useMemo(() => ({ gap, modern, future }), [gap, modern, future]);
   const scale = useMemo(() => mainScale(store, window, widths), [store, window, widths]);
   const chapters = useMemo(() => store.chapters().filter(c => !book || c.book === book), [store, book]);
   const drawable = useMemo(() => chapters.filter(c => markVisible(c, scale)), [chapters, scale]);
   /**
    * The chapter a zoom kept (final audit I-1): an unpinned selection follows the window to its first chapter when the
    * period changes, but a zoom never changes it, even when it leaves the window. It holds only for the window that
    * zoom made: a window from elsewhere (the URL, history) does not keep it, and a new book filter drops it (W2 review m-2).
    */
   const [ kept, setKept ] = useState<{ id: string; win: string | null } | null>(null);
   const [ keptBook, setKeptBook ] = useState(book);
   if (keptBook !== book) { setKeptBook(book); setKept(null); }
   const keptId = kept && kept.win === rawWindow ? kept.id : null;
   const resting = chapters.find(c => c.id === pins.at(-1)) ?? chapters.find(c => c.id === keptId)
      ?? drawable.find(c => c.id === 'jeremiah-25') ?? drawable[0] ?? chapters.find(c => c.written) ?? chapters[0];
   const focus = (hover !== null && chapters.find(c => c.id === hover)) || resting;
   // The years after the Bible's time have no chapters: none is in focus until one is pinned.
   const chapter = isLater(window) && !pins.length && hover === null ? null : focus;
   const [ zoomSink ] = useState<ZoomSink>(() => ({ zoom: null }));

   // What the closed break hides brings its years with it (a link from another page, the pickers). Closed again by the
   // reader, they stay closed: it is let go with them (`onWindow`), or the way back to this address would open them.
   const beyond = entry?.kind === 'event' && entry.row.kind === 'event' && !onShortAxis(entry.row) ? entry.row : null;
   const brought = useRef<string | null>(null);
   useEffect(() => {
      const id = entry?.row.id ?? null;
      if (brought.current === id) return;
      brought.current = id;
      const year = !window && beyond ? whenMid(beyond.when) : null;
      if (year !== null) setViewParams({ win: formatWindow(clampWindow(year - 100, year + 100, ALL_YEARS)) });
   }, [entry, window]);

   const targetParams = (next: Target | null) => ({ sel: formatTarget(next), ...(legacy && { pin: writePins(pins) }) });
   function changeTarget(next: Target | null) {
      setViewParams(targetParams(next));
   }
   function pickTarget(next: Target | null) {
      if (narrow && next && 'id' in next) setSheet(single(next.id));
      changeTarget(next);
   }
   function togglePin(id: string) {
      const item = store.get(id);
      if (!pins.includes(id) && item?.kind === 'chapter' && book && item.row.book !== book) onBook(null);
      setHover(null);
      setKept(null);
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
      setKept(null);
      // The period moves only to show the chapter, as wide as it is: one that goes on after the Bible's time stays whole.
      const period = window && year !== null && !markVisible(entry.row, scale) ? parseWindow(rawWindow) : null;
      const half = period ? (period[1] - period[0]) / 2 : 0;
      setViewParams({ pin: writePins([...next, id]), ...(period && { win: formatWindow(clampWindow(year! - half, year! + half)) }) });
   }
   function onWindow(value: MainWindow, kind?: 'pan' | 'zoom') {
      setHover(null);
      // Zooming out of the opened years stops at every year there is: only the reader's own choice of "All" closes them.
      const win = formatWindow(value ?? (kind && goesLater(window) ? [...ALL_YEARS] : null));
      setKept(kind === 'zoom' && !pins.length && resting && !isLater(window) ? { id: resting.id, win } : null);
      setViewParams({ win, ...(!win && beyond && targetParams(null)) });
   }
   const yearsBefore = useYearsBefore(window);
   function onCloseYears() {
      setHover(null);
      setKept(null);
      setViewParams({ win: formatWindow(yearsBefore()), ...(beyond && targetParams(null)) });
   }
   const onZoom = (factor: number) => zoomSink.zoom ? zoomSink.zoom(factor) : onWindow(zoomWindow(window, factor, undefined, boundsFrom(window)), 'zoom');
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
   // What comes and goes with a selection is under the chart, so the chart stays where it is (owner 2026-12-22), and under
   // the lists that select, so they stay too.
   const below = <>
      {narrow && <MainZoomBar window={window} onWindow={onWindow} onZoom={onZoom} />}
      <Disclosure label={t('timeline.main.pick')} onIntent={Picker.preload}>
         <ChunkBoundary inline><Suspense fallback={<p className="main-picker-loading" role="status">{t('shell.loading')}</p>}>
            <Picker store={store} onPin={togglePin} onTarget={changeTarget} minor={!!window && window[1] - window[0] <= 300} />
         </Suspense></ChunkBoundary>
      </Disclosure>
      {target && <WhoSpeaksBar key={formatTarget(target)} {...{ store, target, scale, book }} windowed={!!window}
         onClear={() => changeTarget(null)} onChapter={focusChapter} />}
      {!!pins.length && <div className="main-pins"><small>{t('timeline.main.pinned')}</small>{pins.map((id, i) => {
         const name = chapterName(id, store, locale), entry = store.get(id);
         const dates = entry?.kind === 'chapter' ? [...new Set((entry.row.refersTo ?? [])
            .filter(r => r.at).map(r => rangeText(r.at, locale)))].join(' · ') : '';
         return <span key={id} className="main-reference"><i style={{ background: pinColors[i] }} />{name}
            {dates && <small className="main-pin-dates">{dates}</small>}
            <button type="button" className="main-mini" aria-label={t('timeline.main.unpin', { name })} onClick={() => togglePin(id)}>×</button></span>;
      })}{narrow && <ChartDetailsLink panelId="main-chapter-details" />}</div>}
   </>;
   return <>
      <TimelineFilters count={count}>
         <MainControls {...{ books, book, onBook, lanes, onLanes: setLanes, options, onOptions, zones, window, onWindow, onCloseYears, onZoom, yearNote }} inSheet={narrow} />
      </TimelineFilters>
      {error && <ErrorState title={t('timeline.error.title')} error={error.error} onRetry={error.retry} />}
      {missing && <p role="status">{t(store.set === 'checked' ? 'timeline.set.notInSet' : 'timeline.notShown', { name: missing })}</p>}
      <section className="well main-well">
         {chapter ? <ChapterHeader {...{ store, chapter, prophecies, params }} onPrev={prev} onNext={next} /> : <LaterHeader />}
         <MainChart {...{ store, lanes, window, options, pins, target, book, onWindow, onCloseYears }} widths={widths} focus={chapter && chapter.id} resting={resting?.id}
            below={below} regionRef={region} zoomSink={zoomSink}
            onYearNote={setYearNote} onHover={setHover} onZone={zones.set}
            onPin={narrow ? id => pickChapter(id) : togglePin}
            onChapters={narrow ? ids => ids.length === 1 ? pickChapter(ids[0]) : setSheet({ ids, picked: null }) : undefined}
            onTarget={pickTarget}
            onClear={() => { setHover(null); setViewParams({ pin: null, sel: null }); }} />
      </section>
      <ChunkBoundary inline><Suspense fallback={<DetailsSkeleton />}>
         <MainDetails {...{ store, chapter, prophecies, params, datasetId, entry }} later={goesLater(window) ? window : null} onPrev={prev} onNext={next}
            onPick={id => pickTarget({ kind: 'event', id })} onClose={() => changeTarget(null)} onShowInChart={focusChapter} />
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
   const description = narrow ? t(coarse ? 'timeline.view.main.descriptionTouch' : 'timeline.view.main.description')
      : t('timeline.view.main.summary');
   const about = <>
      <p>{t(coarse ? 'timeline.main.hintTouch' : 'timeline.main.hint')}</p>
      <p>{t(coarse ? 'timeline.zoom.hintTouch' : 'timeline.zoom.hint')}</p>
      <p>{t(coarse ? 'timeline.main.yearLineTouch' : 'timeline.main.yearLineHint')}</p>
      <p>{t('timeline.years.handles')}</p>
   </>;
   return <div className="main-timeline"><ChartLayout narrow={narrow} view="main" title={t('timeline.view.main.title')} description={description}
      about={about}>
      <TimelineGate state={state} isEmpty={s => !s.chapters().some(c => c.written)}>
         {s => <MainContent key={s.set} store={s} {...{ params, datasetId, options, onOptions, books }} book={activeBook} onBook={setBook} />}
      </TimelineGate>
   </ChartLayout></div>;
}
