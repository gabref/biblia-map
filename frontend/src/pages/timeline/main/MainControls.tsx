import { ChevronDown } from 'lucide-react';
import { useCallback, useEffect, useId, useState } from 'react';
import { useLocale, useT } from '../../../i18n';
import type { Book } from '../../../timeline/contract';
import { txt } from '../../../timeline/format/text';
import { boundsFrom, goesLater, LATER_YEARS, panWindow, windowLabel } from '../../../timeline/scale/windows';
import { ZoomBar } from '../../../timeline/ui/ZoomBar';
import type { useZoneWidths } from '../../../timeline/ui/ZoneHandles';
import type { ZoneWidths } from '../../../timeline/scale/timeScale';
import { mainLanes, type MainLane, type MainWindow } from './mainLayout';

export interface MainOptions { allCurves: boolean; hideLow: boolean; arrowLabels: boolean; yearLine: boolean }
/** The zoom bar of the main chart: inside the controls from 900px, under the chart when narrow (design 4.6). */
export function MainZoomBar({ window, onWindow, onZoom }: { window: MainWindow; onWindow(window: MainWindow): void; onZoom(factor: number): void }): React.ReactElement {
   const locale = useLocale();
   return <ZoomBar label={windowLabel(window, locale)}
      onZoomIn={() => onZoom(1.5)} onZoomOut={() => onZoom(1 / 1.5)}
      onBack={() => window && onWindow(panWindow(window, -0.3, boundsFrom(window)))} onForward={() => window && onWindow(panWindow(window, 0.3, boundsFrom(window)))} />;
}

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
   return note ? <small className="main-year-note">{note}</small> : null;
}
const SHOWN = [ [ 'allCurves', 'timeline.main.allCurves' ], [ 'arrowLabels', 'timeline.main.arrowLabels' ], [ 'yearLine', 'timeline.yearLine.label' ],
   [ 'hideLow', 'timeline.main.hideUncertain' ] ] as const;
/**
 * One row a question (owner 2026-12-24): which years, what is drawn on them; “Lanes” opens a third. Narrow (`inSheet`),
 * inside the filters sheet: the lanes are open in place and the zoom bar is left out (the view draws it under the chart).
 */
export function MainControls({ books, book, onBook, lanes, onLanes, options, onOptions, zones, window, onWindow, onCloseYears, onZoom, yearNote, inSheet = false }: {
   books: Book[]; book: number | null; onBook(book: number | null): void; options: MainOptions; onOptions(value: MainOptions): void;
   lanes: ReadonlySet<MainLane>; onLanes(lanes: Set<MainLane>): void; zones: ReturnType<typeof useZoneWidths>;
   window: MainWindow; onWindow(window: MainWindow): void; onCloseYears(): void; onZoom(factor: number): void; yearNote: NoteSink; inSheet?: boolean;
}): React.ReactElement {
   const t = useT(), locale = useLocale(), lanesId = useId();
   const [ lanesOpen, setLanesOpen ] = useState(false);
   const years = goesLater(window) ? 'later' : zones.widths.modern || zones.widths.future ? 'today' : 'bible';
   function pickYears(next: typeof years) {
      if (next === 'later') return years === next || onWindow([...LATER_YEARS]);
      if (next === 'bible') zones.onlyBible();
      else zones.showAll();
      if (years === 'later') onCloseYears();
   }
   const chip = (key: string, label: string, pressed: boolean, onClick: () => void) =>
      <button key={key} type="button" className="main-chip" aria-pressed={pressed} onClick={onClick}>{label}</button>;
   const laneChips = mainLanes.map(lane => chip(lane, t(`timeline.main.lane.${lane}`), lanes.has(lane), () => {
      const next = new Set(lanes);
      if (!next.delete(lane)) next.add(lane);
      if (next.size) onLanes(next);
   }));
   return <section className={'main-controls' + (inSheet ? ' main-controls--sheet' : ' panel')}>
      <div className="main-row" role="group" aria-label={t('timeline.years.label')}><span className="eyebrow">{t('timeline.years.label')}</span>
         {([ 'bible', 'today', 'later' ] as const).map(id => chip(id, t(`timeline.years.${id}`), id === years, () => pickYears(id)))}
         {!inSheet && <MainZoomBar window={window} onWindow={onWindow} onZoom={onZoom} />}
      </div>
      <div className="main-row" role="group" aria-label={t('timeline.main.show')}><span className="eyebrow">{t('timeline.main.show')}</span>
         <label><span>{t('timeline.main.books')}</span> <select value={book ?? ''} onChange={e => onBook(Number(e.target.value) || null)}>
            <option value="">{t('timeline.main.allBooks', { count: books.length })}</option>
            {books.map(b => <option key={b.book} value={b.book}>{txt(b.name, locale)}</option>)}
         </select></label>
         {SHOWN.map(([ key, label ]) => chip(key, t(label), options[key], () => onOptions({ ...options, [key]: !options[key] })))}
         {!inSheet && <>
            <button type="button" className="main-chip main-lanes-toggle" aria-expanded={lanesOpen} aria-controls={lanesId} onClick={() => setLanesOpen(!lanesOpen)}>
               {t('timeline.main.lanes')}{lanes.size < mainLanes.length && <small>{lanes.size}/{mainLanes.length}</small>}<ChevronDown size={14} aria-hidden="true" /></button>
            {options.yearLine && <SinkNote sink={yearNote} />}
         </>}
      </div>
      <div id={lanesId} className="main-row" role="group" aria-label={t('timeline.main.lanes')} hidden={!inSheet && !lanesOpen}>
         <span className="eyebrow">{t('timeline.main.lanes')}</span>{(inSheet || lanesOpen) && laneChips}</div>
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
