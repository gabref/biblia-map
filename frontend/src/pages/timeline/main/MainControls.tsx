import { useCallback, useEffect, useState } from 'react';
import { useLocale, useT } from '../../../i18n';
import type { Book } from '../../../timeline/contract';
import { txt } from '../../../timeline/format/text';
import { boundsFrom, goesLater, panWindow, windowLabel } from '../../../timeline/scale/windows';
import { Disclosure } from '../../../timeline/ui/Disclosure';
import { ZoomBar } from '../../../timeline/ui/ZoomBar';
import type { useZoneWidths } from '../../../timeline/ui/ZoneHandles';
import type { ZoneWidths } from '../../../timeline/scale/timeScale';
import { LATER_YEARS, mainLanes, type MainLane, type MainWindow } from './mainLayout';

export interface MainOptions { allCurves: boolean; hideLow: boolean; arrowLabels: boolean; yearLine: boolean }
interface OptionProps { options: MainOptions; onOptions(value: MainOptions): void }

export function MainActions({ books, book, onBook, options, onOptions }: OptionProps & {
   books: Book[]; book: number | null; onBook(book: number | null): void;
}): React.ReactElement {
   const t = useT(), locale = useLocale();
   return <div className="main-actions">
      <label>{t('timeline.main.books')} <select value={book ?? ''} onChange={e => onBook(Number(e.target.value) || null)}>
         <option value="">{t('timeline.main.allBooks', { count: books.length })}</option>
         {books.map(b => <option key={b.book} value={b.book}>{txt(b.name, locale)}</option>)}
      </select></label>
      {([ ['allCurves', 'allCurves'], ['hideLow', 'hideUncertain'] ] as const).map(([key, label]) =>
         <label className="main-chip" key={key}><input type="checkbox" checked={options[key]}
            onChange={e => onOptions({ ...options, [key]: e.target.checked })} />{t(`timeline.main.${label}`)}</label>)}
   </div>;
}

/** The zoom bar of the main chart: inside the controls from 900px, under the chart when narrow (design 4.6). */
export function MainZoomBar({ window, onWindow, onZoom }: { window: MainWindow; onWindow(window: MainWindow): void; onZoom(factor: number): void }): React.ReactElement {
   const locale = useLocale();
   return <ZoomBar label={windowLabel(window, locale)}
      onZoomIn={() => onZoom(1.5)} onZoomOut={() => onZoom(1 / 1.5)}
      onBack={() => window && onWindow(panWindow(window, -0.3, boundsFrom(window)))} onForward={() => window && onWindow(panWindow(window, 0.3, boundsFrom(window)))} />;
}

/**
 * Lanes, zoom bar and "Show" chips. Narrow (`inSheet`), inside the filters sheet: the lanes group is open in place
 * (no nested disclosure) and the zoom bar is left out (the view draws it under the chart).
 */
/** The year line's note, written by the chart on every year step without re-rendering the view (I-5). */
export interface NoteSink { set: ((note: string) => void) | null; last: string }
export function createNoteSink(): NoteSink { return { set: null, last: '' }; }
export function useNoteSink(sink: NoteSink): (note: string) => void {
   return useCallback((note: string) => { sink.last = note; sink.set?.(note); }, [sink]);
}
function SinkNote({ sink }: { sink: NoteSink }): React.ReactElement | null {
   const [note, setNote] = useState(sink.last);
   useEffect(() => {
      sink.set = setNote;
      setNote(sink.last);
      return () => { if (sink.set === setNote) sink.set = null; };
   }, [sink]);
   return note ? <small>{note}</small> : null;
}
export function MainControls({ lanes, onLanes, options, onOptions, zones, window, onWindow, onZoom, yearNote, marksNote = null, inSheet = false }: OptionProps & {
   lanes: ReadonlySet<MainLane>; onLanes(lanes: Set<MainLane>): void; zones: ReturnType<typeof useZoneWidths>;
   window: MainWindow; onWindow(window: MainWindow): void; onZoom(factor: number): void; yearNote: NoteSink; inSheet?: boolean;
   /** The chapter squares are enlarged by the zoom (M-6): 'numbered' when they carry the chapter number. */
   marksNote?: 'enlarged' | 'numbered' | null;
}): React.ReactElement {
   const t = useT();
   // With the later years open there are no side zones: our time is on the axis, the future is not.
   const open = goesLater(window), onlyBible = !open && !zones.widths.modern && !zones.widths.future;
   /** The skipped years: pressed while the break stands for them, else they are open (or the reader has shut the band). */
   function toggleSkip() {
      if (!open && zones.widths.gap) return onWindow([...LATER_YEARS]);
      if (!zones.widths.modern) zones.toggle('modern');
      if (!zones.widths.gap) zones.toggle('gap');
      if (open) onWindow(null);
   }
   const laneRow = <div className="main-row"><span className="eyebrow">{t('timeline.main.lanes')}</span>
      {mainLanes.map(lane => <button key={lane} type="button" className="main-chip" aria-pressed={lanes.has(lane)}
         onClick={() => { const next = new Set(lanes); if (!next.delete(lane)) next.add(lane); if (next.size) onLanes(next); }}>
         {t(`timeline.main.lane.${lane}`)}</button>)}
   </div>;
   return <section className={'main-controls' + (inSheet ? ' main-controls--sheet' : ' panel')}>
      {inSheet ? laneRow : <>
         <Disclosure label={t('timeline.main.filters')}>
            {laneRow}
            <small>{t('timeline.main.filtersSummary',
               { lanes: mainLanes.filter(lane => lanes.has(lane)).map(lane => t(`timeline.main.lane.${lane}`)).join(', ') })}</small>
         </Disclosure>
         <MainZoomBar window={window} onWindow={onWindow} onZoom={onZoom} />
      </>}
      {!inSheet && options.yearLine && <SinkNote sink={yearNote} />}
      <div className="main-row"><span className="eyebrow">{t('timeline.main.show')}</span>
         {(['modern', 'future', 'gap'] as const).map(zone => <button type="button" className="main-chip" key={zone}
            aria-pressed={open ? zone === 'modern' : !!zones.widths[zone]} disabled={zone === 'gap' ? !open && !zones.widths.modern : open}
            onClick={() => zone === 'gap' ? toggleSkip() : zones.toggle(zone)}>
            {t(`timeline.zone.${zone}`)}{zone === 'gap' && ' (⋯)'}</button>)}
         <button type="button" className="main-chip" aria-pressed={options.arrowLabels} onClick={() => onOptions({ ...options, arrowLabels: !options.arrowLabels })}>
            {t('timeline.main.arrowLabels')}</button>
         <button type="button" className="main-chip" aria-pressed={options.yearLine} onClick={() => onOptions({ ...options, yearLine: !options.yearLine })}>
            {t('timeline.yearLine.label')}</button>
         <button type="button" className="main-mini" onClick={() => {
            if (onlyBible) return zones.showAll();
            zones.onlyBible();
            if (open) onWindow(null);
         }}>
            {t(onlyBible ? 'timeline.zone.showAll' : 'timeline.zone.onlyBible')}</button>
         {marksNote && <small>{t(marksNote === 'numbered' ? 'timeline.main.zoomNumbered' : 'timeline.main.zoomEnlarged')}</small>}
      </div>
   </section>;
}

export const defaultOptions: MainOptions = { allCurves: false, hideLow: false, arrowLabels: true, yearLine: true };
/**
 * Controls that differ from their default (design 4.1.1): the set, each lane switched off, each "Show" option, a chosen
 * book, "All curves", "Hide uncertain". Modern era and Future both closed is the state "Bible times only": it counts
 * once, not once per zone. The gap counts only while the modern era is open (closing the modern era closes the gap).
 */
export function filterCount({ set, lanes, widths, options, book }: {
   set: string; lanes: ReadonlySet<MainLane>; widths: ZoneWidths; options: MainOptions; book: number | null;
}): number {
   const bibleOnly = !widths.modern && !widths.future;
   return Number(set === 'checked') + mainLanes.filter(lane => !lanes.has(lane)).length
      + (bibleOnly ? 1 : Number(!widths.modern) + Number(!widths.future))
      + Number(!!widths.modern && !widths.gap)
      + (Object.keys(defaultOptions) as (keyof MainOptions)[]).filter(key => options[key] !== defaultOptions[key]).length
      + Number(book !== null);
}
