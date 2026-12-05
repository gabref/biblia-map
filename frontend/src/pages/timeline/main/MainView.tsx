import { useState } from 'react';
import { ErrorState } from '../../../components/ErrorState';
import { useLocale, useT } from '../../../i18n';
import type { RouteParams } from '../../../routing/routes';
import type { TimelineStore } from '../../../timeline/data/store';
import { useResolvedEntry, useTimeline } from '../../../timeline/data/hooks';
import { whenMid } from '../../../timeline/format/dates';
import { chapterName, entryName } from '../../../timeline/format/entries';
import { clampWindow, WINDOW_BOUNDS } from '../../../timeline/scale/windows';
import { Disclosure } from '../../../timeline/ui/Disclosure';
import { SelectionPanel } from '../../../timeline/ui/SelectionPanel';
import { TimelineGate } from '../../../timeline/ui/TimelineGate';
import { TimelineLayout } from '../../../timeline/ui/TimelineLayout';
import { useZoneWidths } from '../../../timeline/ui/ZoneHandles';
import { formatWindow, parseWindow, setViewParams, useViewParam } from '../../../timeline/urlState';
import { FIRST_FILES, type TimelineViewProps } from '../../../timeline/views';
import { ChapterHeader, WhoSpeaksBar } from './ChapterHeader';
import { ChapterDetail } from './ChapterDetail';
import { MainChart } from './MainChart';
import { MainActions, MainControls, type MainOptions } from './MainControls';
import { defaultWidths, mainLanes, mainScale, visible, type MainLane, type MainWindow } from './mainLayout';
import { formatTarget, parseTarget, type Target } from './whoSpeaks';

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

function MainContent({ store, params, datasetId, book, onBook, options, onOptions }: {
   store: TimelineStore; params: RouteParams; datasetId: string; book: number | null; onBook(book: number | null): void;
   options: MainOptions; onOptions(value: MainOptions): void;
}): React.ReactElement {
   const t = useT();
   const rawPins = [...new Set((useViewParam('pin') ?? '').split(',').filter(Boolean))].slice(-4);
   const pinEntry = useResolvedEntry(store, rawPins.at(-1) ?? null);
   const pins = rawPins.flatMap(id => {
      const entry = store.get(id);
      return entry?.kind === 'chapter' ? [entry.row.id] : [];
   }).filter((id, i, all) => all.indexOf(id) === i);
   const rawSel = useViewParam('sel'), selection = parseTarget(rawSel, store);
   const targetId = selection && 'id' in selection ? selection.id : null;
   const selected = useResolvedEntry(store, targetId);
   // Former Main links used pin for a person. Keep resolving those links through the same store.
   const legacy = !rawSel && pinEntry.status === 'found' && pinEntry.entry.kind !== 'chapter';
   const candidate = legacy ? pinEntry.entry : selected.entry;
   const entry = candidate && (candidate.kind === 'person' || candidate.kind === 'event' || candidate.kind === 'group') ? candidate : null;
   const target: Target | null = entry ? { kind: entry.kind, id: entry.row.id } : targetId ? null : selection;
   const rawWindow = parseWindow(useViewParam('win'));
   const window: MainWindow = rawWindow ? clampWindow(...rawWindow) ?? [...WINDOW_BOUNDS] : null;
   const [hover, setHover] = useState<string | null>(null);
   const [lanes, setLanes] = useState<Set<MainLane>>(() => new Set(mainLanes));
   const [yearNote, setYearNote] = useState('');
   const zones = useZoneWidths(defaultWidths, { total: 1092, mainMin: 520 });
   const scale = mainScale(store, window, zones.widths);
   const chapters = store.chapters().filter(c => !book || c.book === book);
   const drawable = chapters.filter(c => visible(c.written, scale));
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
   function focusChapter(id: string) {
      const entry = store.get(id);
      if (entry?.kind !== 'chapter') return;
      if (book && entry.row.book !== book) onBook(null);
      if (!lanes.has('writing')) setLanes(new Set(lanes).add('writing'));
      const year = whenMid(entry.row.written);
      const next = pins.slice(0, -1).filter(p => p !== id);
      setHover(null);
      let range = window;
      if (window && year !== null && !visible(entry.row.written, scale)) {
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
   if (!focus) return <p>{t('timeline.notShown')}</p>;
   const prophecies = focus.prophecies.flatMap(id => {
      const entry = store.get(id);
      return entry?.kind === 'prophecy' ? [entry.row] : [];
   });
   return <>
      <MainControls {...{ lanes, onLanes: setLanes, options, onOptions, zones, window, onWindow, yearNote }} />
      {error && <ErrorState title={t('timeline.error.title')} error={error.error} onRetry={error.retry} />}
      {missing && <p role="status">{t(store.set === 'checked' ? 'timeline.set.notInSet' : 'timeline.notShown', { name: missing })}</p>}
      <section className="well main-well">
         <ChapterHeader store={store} chapter={focus} {...{ prophecies, params, pins }} onUnpin={togglePin} />
         {target ? <WhoSpeaksBar key={formatTarget(target)} {...{ store, target, scale, book }} windowed={!!window}
            onClear={() => changeTarget(null)} onChapter={focusChapter} /> : <p className="caption">{t('timeline.main.hint')}</p>}
         <MainChart {...{ store, lanes, window, options, pins, target, book, onWindow }} widths={zones.widths} focus={focus.id}
            onYearNote={setYearNote} onHover={setHover} onPin={togglePin} onTarget={changeTarget} onZone={zones.set}
            onClear={() => { setHover(null); setViewParams({ pin: null, sel: null }); }} />
         <Disclosure label={t('timeline.main.pick')}>
            <Picker store={store} onPin={togglePin} onTarget={changeTarget} minor={!!window && window[1] - window[0] <= 300} />
         </Disclosure>
      </section>
      {entry && <SelectionPanel store={store} entry={entry} params={params} onClose={() => changeTarget(null)} onShowInChart={focusChapter} />}
      <ChapterDetail chapter={focus} {...{ store, prophecies, params, datasetId }} onPrev={index > 0 ? () => focusChapter(chapters[index-1].id) : undefined}
         onNext={index+1 < chapters.length ? () => focusChapter(chapters[index+1].id) : undefined} />
   </>;
}

export function MainView({ params, datasetId }: TimelineViewProps): React.ReactElement {
   const t = useT();
   const state = useTimeline(FIRST_FILES.main, { idle: ['research/index.json'] });
   const [book, setBook] = useState<number | null>(null);
   const [options, onOptions] = useState<MainOptions>({ allCurves: false, hideLow: false, arrowLabels: true, yearLine: false });
   const store = state.status === 'ready' ? state.store : null;
   const written = new Set(store?.chapters().filter(c => c.written).map(c => c.book));
   const books = store?.core().books.filter(b => written.has(b.book)) ?? [];
   const activeBook = book && written.has(book) ? book : null;
   return <div className="main-timeline"><TimelineLayout view="main" title={t('timeline.view.main.title')} description={t('timeline.view.main.description')}
      actions={store && <MainActions {...{ books, options, onOptions }} book={activeBook} onBook={setBook} />}>
      <TimelineGate state={state} isEmpty={s => !s.chapters().some(c => c.written)}>
         {s => <MainContent key={s.set} store={s} {...{ params, datasetId, options, onOptions }} book={activeBook} onBook={setBook} />}
      </TimelineGate>
   </TimelineLayout></div>;
}
