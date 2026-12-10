import { useCallback, useEffect, useState } from 'react';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { useLocale, useT } from '../../../i18n';
import type { Book } from '../../../timeline/contract';
import { txt } from '../../../timeline/format/text';
import { panWindow, windowLabel } from '../../../timeline/scale/windows';
import { Disclosure } from '../../../timeline/ui/Disclosure';
import { ZoomBar } from '../../../timeline/ui/ZoomBar';
import type { useZoneWidths } from '../../../timeline/ui/ZoneHandles';
import type { ZoneWidths } from '../../../timeline/scale/timeScale';
import { mainLanes, type MainLane, type MainWindow } from './mainLayout';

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
   const t = useT(), locale = useLocale(), coarse = useMediaQuery('(pointer: coarse)');
   // A touch screen gets the touch help, not "Ctrl + wheel" (final phone audit M-12).
   return <ZoomBar label={windowLabel(window, locale)} hint={t(coarse ? 'timeline.zoom.hintTouch' : 'timeline.zoom.hint')}
      onZoomIn={() => onZoom(1.5)} onZoomOut={() => onZoom(1 / 1.5)}
      onBack={() => window && onWindow(panWindow(window, -0.3))} onForward={() => window && onWindow(panWindow(window, 0.3))}
      onAll={() => onWindow(null)} allPressed={!window} />;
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
function SinkNote({ sink, fallback }: { sink: NoteSink; fallback: string }): React.ReactElement {
   const [note, setNote] = useState(sink.last);
   useEffect(() => {
      sink.set = setNote;
      setNote(sink.last);
      return () => { if (sink.set === setNote) sink.set = null; };
   }, [sink]);
   return <small>{note || fallback}</small>;
}
export function MainControls({ lanes, onLanes, options, onOptions, zones, window, onWindow, onZoom, yearNote, marksNote = null, inSheet = false }: OptionProps & {
   lanes: ReadonlySet<MainLane>; onLanes(lanes: Set<MainLane>): void; zones: ReturnType<typeof useZoneWidths>;
   window: MainWindow; onWindow(window: MainWindow): void; onZoom(factor: number): void; yearNote: NoteSink; inSheet?: boolean;
   /** The chapter squares are enlarged by the zoom (M-6): 'numbered' when they carry the chapter number. */
   marksNote?: 'enlarged' | 'numbered' | null;
}): React.ReactElement {
   const t = useT(), coarse = useMediaQuery('(pointer: coarse)');
   const onlyBible = !zones.widths.modern && !zones.widths.future;
   const laneRow = <div className="main-row"><span className="eyebrow">{t('timeline.main.lanes')}</span>
      {mainLanes.map(lane => <button key={lane} type="button" className="main-chip" aria-pressed={lanes.has(lane)}
         onClick={() => { const next = new Set(lanes); if (!next.delete(lane)) next.add(lane); if (next.size) onLanes(next); }}>
         {t(`timeline.main.lane.${lane}`)}</button>)}
   </div>;
   return <section className={'main-controls' + (inSheet ? ' main-controls--sheet' : ' panel')}>
      {inSheet ? laneRow : <Disclosure label={t('timeline.main.filters')} summary={<small>{t('timeline.main.filtersSummary',
         { lanes: mainLanes.filter(lane => lanes.has(lane)).map(lane => t(`timeline.main.lane.${lane}`)).join(', ') })}</small>}>
         {laneRow}
      </Disclosure>}
      {!inSheet && <MainZoomBar window={window} onWindow={onWindow} onZoom={onZoom} />}
      <div className="main-row"><span className="eyebrow">{t('timeline.main.show')}</span>
         {(['modern', 'future', 'gap'] as const).map(zone => <button type="button" className="main-chip" key={zone}
            aria-pressed={!!zones.widths[zone]} disabled={zone === 'gap' && !zones.widths.modern} onClick={() => zones.toggle(zone)}>
            {t(`timeline.zone.${zone}`)}{zone === 'gap' && ' (⋯)'}</button>)}
         <button type="button" className="main-chip" aria-pressed={options.arrowLabels} onClick={() => onOptions({ ...options, arrowLabels: !options.arrowLabels })}>
            {t('timeline.main.arrowLabels')}</button>
         <button type="button" className="main-chip" aria-pressed={options.yearLine} onClick={() => onOptions({ ...options, yearLine: !options.yearLine })}>
            {t('timeline.yearLine.label')}</button>
         <button type="button" className="main-mini" onClick={onlyBible ? zones.showAll : zones.onlyBible}>
            {t(onlyBible ? 'timeline.zone.showAll' : 'timeline.zone.onlyBible')}</button>
         {options.yearLine && <SinkNote sink={yearNote} fallback={t(coarse ? 'timeline.main.yearLineTouch' : 'timeline.main.yearLineHint')} />}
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
