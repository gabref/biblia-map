import { useLocale, useT } from '../../../i18n';
import type { Book } from '../../../timeline/contract';
import { txt } from '../../../timeline/format/text';
import { panWindow, zoomWindow, windowLabel } from '../../../timeline/scale/windows';
import { Disclosure } from '../../../timeline/ui/Disclosure';
import { ZoomBar } from '../../../timeline/ui/ZoomBar';
import type { useZoneWidths } from '../../../timeline/ui/ZoneHandles';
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

export function MainControls({ lanes, onLanes, options, onOptions, zones, window, onWindow, yearNote }: OptionProps & {
   lanes: ReadonlySet<MainLane>; onLanes(lanes: Set<MainLane>): void; zones: ReturnType<typeof useZoneWidths>;
   window: MainWindow; onWindow(window: MainWindow): void; yearNote: string;
}): React.ReactElement {
   const t = useT(), locale = useLocale();
   const onlyBible = !zones.widths.modern && !zones.widths.future;
   return <section className="panel main-controls">
      <Disclosure label={t('timeline.main.filters')} summary={<small>{t('timeline.main.filtersSummary',
         { lanes: mainLanes.filter(lane => lanes.has(lane)).map(lane => t(`timeline.main.lane.${lane}`)).join(', ') })}</small>}>
         <div className="main-row"><span className="eyebrow">{t('timeline.main.lanes')}</span>
            {mainLanes.map(lane => <button key={lane} type="button" className="main-chip" aria-pressed={lanes.has(lane)}
               onClick={() => { const next = new Set(lanes); if (!next.delete(lane)) next.add(lane); if (next.size) onLanes(next); }}>
               {t(`timeline.main.lane.${lane}`)}</button>)}
         </div>
      </Disclosure>
      <ZoomBar label={windowLabel(window, locale)} hint={t('timeline.zoom.hint')}
         onZoomIn={() => onWindow(zoomWindow(window, 1.5))} onZoomOut={() => onWindow(zoomWindow(window, 1 / 1.5))}
         onBack={() => window && onWindow(panWindow(window, -0.3))} onForward={() => window && onWindow(panWindow(window, 0.3))}
         onAll={() => onWindow(null)} allPressed={!window} />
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
         {options.yearLine && <small>{yearNote || t('timeline.main.yearLineHint')}</small>}
      </div>
   </section>;
}
