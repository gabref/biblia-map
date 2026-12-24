import { Fragment, useId, useMemo, useRef, useState } from 'react';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { useLocale, useT, type TranslateFn } from '../../../i18n';
import type { Chapter, EntryMeta, SetId } from '../../../timeline/contract';
import { useTimeline } from '../../../timeline/data/hooks';
import type { TimelineStore } from '../../../timeline/data/store';
import { formatDated, formatYear } from '../../../timeline/format/dates';
import { chapterName } from '../../../timeline/format/entries';
import { txt } from '../../../timeline/format/text';
import { LATER_ERA, LATER_YEARS } from '../../../timeline/scale/windows';
import { ChartTable } from '../../../timeline/ui/ChartTable';
import { SelectionSheet, SheetOpenLink } from '../../../timeline/ui/SelectionSheet';
import { TimelineEmpty } from '../../../timeline/ui/TimelineEmpty';
import { TimelineFilters, useTimelineNarrow } from '../../../timeline/ui/TimelineFilters';
import { TimelineGate } from '../../../timeline/ui/TimelineGate';
import { PeriodElsewhere, TimelineLayout } from '../../../timeline/ui/TimelineLayout';
import { parseWindow, setViewParams, useViewParam } from '../../../timeline/urlState';
import { FIRST_FILES, type TimelineViewProps } from '../../../timeline/views';
import { isText } from '../../../timeline/weight';
import { LABELS, SpiralChart, type Label } from './SpiralChart';
import { ChapterPanel, EraPanel, SPIRAL_LANDSCAPE, SPIRAL_PHONE_LIST, chapterBibliaMapHref, spiralDate, writtenDate } from './SpiralPanels';
import { layoutSpiral, type SpiralEra } from './spiralGeometry';
import './spiral.css';

/** The label kinds the spiral starts with. */
export const DEFAULT_LABELS: readonly Label[] = ['books', 'events', 'eras', 'years'];

/**
 * Controls in the filters sheet that differ from their default (design 4.1.1): each label kind switched
 * away from the default set, a pinned person (only while the people arcs are drawn) and "Verified only".
 */
export function filterCount(labels: ReadonlySet<Label>, pinnedPerson: string | null, set: SetId = 'all'): number {
   const changed = LABELS.filter(label => labels.has(label) !== DEFAULT_LABELS.includes(label)).length;
   return changed + (pinnedPerson && labels.has('people') ? 1 : 0) + (set === 'checked' ? 1 : 0);
}

function reviewText({ review, unverifiedLinks }: EntryMeta, t: TranslateFn): string {
   const status = t(review === 'pending' ? 'timeline.review.pending' : 'timeline.spiral.verified');
   return unverifiedLinks > 0 ? status + ' · ' + t('timeline.unverifiedLinks', { count: unverifiedLinks }) : status;
}

function SpiralContents({ store, params }: Pick<TimelineViewProps, 'params'> & { store: TimelineStore }): React.ReactElement {
   const t = useT(), locale = useLocale();
   const narrow = useTimelineNarrow(), phone = useMediaQuery(SPIRAL_PHONE_LIST), coarse = useMediaQuery('(pointer: coarse)');
   const landscape = useMediaQuery(SPIRAL_LANDSCAPE);
   const pin = useViewParam('pin'), eraId = useViewParam('era'), period = parseWindow(useViewParam('win'));
   const [hovered, setHovered] = useState<Chapter>();
   const [pinnedPerson, setPinnedPerson] = useState<string | null>(null);
   const [labels, setLabels] = useState<Set<Label>>(() => new Set(DEFAULT_LABELS));
   const [sheet, setSheet] = useState<{ kind: 'era' | 'chapter'; id: string } | null>(null);
   // The accordion's open row is the selected era; tapping it again folds it away (the era stays selected).
   const [accordion, setAccordion] = useState<{ id: string; open: boolean } | null>(null);
   const viewport = useRef<HTMLDivElement>(null);
   const accordionId = useId();
   const layout = useMemo(() => layoutSpiral(store), [store, store.version]);
   const emptyChart = store.set === 'checked' && !layout.positions.size && !store.events().length && !store.people().length;
   const selected = eraId ? store.get(eraId) : null;
   const selectedEra = layout.eras.find(e => e.event === selected?.row);
   // The era with most of the period kept from another view (owner 2026-12-23), the nearest when none has a part of it;
   // without a period, the one with most chapters. The years after the Bible's time count as one, with their own lists.
   const years = (e: { lo: number; hi: number }) => period ? Math.min(e.hi, period[1]) - Math.max(e.lo, period[0]) : 0;
   const [ lo, hi ] = LATER_YEARS;
   const later = layout.later.length > 0 && (eraId === LATER_ERA || (!selectedEra && !!period && layout.eras.every(e => years(e) < years({ lo, hi }))));
   const era = later ? undefined : selectedEra
      ?? layout.eras.reduce<SpiralEra | undefined>((best, e) =>
         !best || (years(e) - years(best) || e.chapters.length - best.chapters.length) > 0 ? e : best, undefined);
   const pinned = pin ? store.get(pin) : null;
   const pinnedChapter = pinned && pinned.kind === 'chapter' ? pinned.row : undefined;
   const chapter = pinnedChapter ?? hovered ?? (era ? era.chapters[0] : later ? undefined : store.chapters().find(c => c.written));
   const list = [
      ...layout.eras.map((e): { id: string; era: SpiralEra | null; name: string; facts: string[]; review: string } => ({ id: e.event.id, era: e,
         name: txt(e.event.title, locale), review: reviewText(e.event, t),
         facts: [ phone ? formatDated(e.event.when, locale) : spiralDate(e.event.when, locale),
            e.chapters.length ? t('timeline.spiral.chapters', { count: e.chapters.length }) : t('timeline.spiral.noChapter') ] })),
      ...layout.later.length ? [ { id: LATER_ERA, era: null, name: t('timeline.main.later.title'), review: '',
         facts: [ t('timeline.main.from', { date: formatYear(lo, locale) }), t('timeline.main.later.count', { texts: layout.later.filter(e => isText(e.event)).length,
            finds: layout.later.filter(e => e.event.textKind === 'find').length, world: layout.later.filter(e => !e.event.textKind).length }) ] } ] : [],
   ];
   const current = list.find(row => row.era === (era ?? null) && (era || later));
   const summary = t('timeline.spiral.takeaway', {
      era: current?.name ?? t('timeline.spiral.noEra'),
      chapter: chapter ? chapterName(chapter.id, store, locale) : '—',
   });
   const rows = useMemo(() => store.chapters().map(c => ({
      chapter: chapterName(c.id, store, locale), written: writtenDate(c, locale),
      era: txt(layout.eraByChapter.get(c.id)?.event.title, locale) || '—',
      review: reviewText(c, t),
   })), [store, layout, locale, t]);
   function toggle(label: Label) {
      setLabels(previous => {
         const next = new Set(previous);
         if (next.has(label)) next.delete(label);
         else next.add(label);
         return next;
      });
   }
   function eraOpen(id: string) {
      return phone && id === current?.id && (accordion?.id === id ? accordion.open : !landscape);
   }
   function pickEra(id: string) {
      if (phone) setAccordion({ id, open: !eraOpen(id) });
      if (phone && id === current?.id) return;
      setViewParams({ era: id });
   }

   const labelsPanel = <section className="spiral-panel spiral-labels"><h2>{t('timeline.spiral.labels')}</h2>
      <div className="tl-seg">{LABELS.map(label => <button key={label} type="button" aria-pressed={labels.has(label)}
         onClick={() => toggle(label)}>{t(`timeline.spiral.label.${label}`)}</button>)}</div>
      <p className="caption">{t(coarse ? 'timeline.spiral.labelsNoteTouch' : 'timeline.spiral.labelsNote')}</p>
      {labels.has('people') && <label>{t('timeline.spiral.label.people')} <select value={pinnedPerson ?? ''}
         onChange={e => setPinnedPerson(e.target.value || null)}>
         <option value="">—</option>{layout.arcs.map(({ person }) => <option key={person.id} value={person.id}>{txt(person.name, locale)}</option>)}
      </select></label>}
   </section>;

   // The sheet follows the pin (‹ › inside it move the pin); unpinning keeps the tapped chapter in it.
   const tapped = sheet?.kind === 'chapter' ? store.get(sheet.id) : null;
   const sheetChapter = sheet?.kind !== 'chapter' ? undefined : pinnedChapter ?? (tapped?.kind === 'chapter' ? tapped.row : undefined);
   const sheetEra = sheet?.kind === 'era' ? list.find(row => row.id === sheet.id) : undefined;
   return <>
      {!layout.later.length && <PeriodElsewhere params={params} />}
      {((pin && (!pinned || pinned.kind !== 'chapter')) || (eraId && !selectedEra && !later)) &&
         <p>{t('timeline.notShown')}</p>}
      <div className="spiral-overview">
         {emptyChart ? <div className="spiral-well"><TimelineEmpty /></div> :
            <SpiralChart eraId={current?.id} {...{ store, params, layout, labels, chapter, summary, pinnedChapter, pinnedPerson, viewport }} onHover={setHovered}
               onPerson={setPinnedPerson} onPick={narrow ? (kind, id) => setSheet({ kind, id }) : undefined} regionLabel={narrow ? t('timeline.spiral.title') : undefined} />}
         <aside className="spiral-side">
            <TimelineFilters count={filterCount(labels, pinnedPerson, store.set)}>{labelsPanel}</TimelineFilters>
            <section className="spiral-panel"><h2>{t('timeline.spiral.eras')}</h2>
               <div className="spiral-eras">{list.map((row, i) => {
                  const open = eraOpen(row.id);
                  return <Fragment key={row.id}>
                     <button type="button" onClick={() => pickEra(row.id)}
                        {...phone ? { 'aria-expanded': open, 'aria-controls': open ? accordionId + i : undefined } : { 'aria-pressed': row === current }}>
                        <span><strong>{row.name}</strong>{row.facts.map(fact => <small key={fact}>{fact}</small>)}</span>
                        <small>{row.review}</small>
                     </button>
                     {open && <div id={accordionId + i} className="spiral-era-body">
                        <EraPanel key={row.id} {...{ era: row.era, layout, params }} heading={false} className="spiral-summary spiral-summary--inline" />
                     </div>}
                  </Fragment>;
               })}</div>
               {!layout.eras.length && <p>{t('timeline.spiral.noEra')}</p>}
            </section>
         </aside>
      </div>
      <ChartTable caption={t('timeline.spiral.title')} columns={[
         { key: 'chapter', label: t('timeline.spiral.chapter') }, { key: 'written', label: t('timeline.entry.written') },
         { key: 'era', label: t('timeline.spiral.era') },
         { key: 'review', label: t('timeline.spiral.reviewStatus') },
      ]} rows={rows} />
      <div className="spiral-panels">
         {current && !phone && <EraPanel key={current.id} {...{ era: current.era, layout, params }} />}
         <ChapterPanel pinned={!!pinnedChapter} {...{ chapter, store, params }} />
      </div>
      {narrow && <SelectionSheet open={!!(sheetChapter || sheetEra)} onClose={() => setSheet(null)} returnFocus={viewport}
         title={sheetChapter ? chapterName(sheetChapter.id, store, locale) : sheetEra?.name ?? ''}
         footer={sheetChapter && <SheetOpenLink reference={chapterName(sheetChapter.id, store, locale)}
            href={chapterBibliaMapHref(sheetChapter, params)} />}>
         {sheetChapter ? <ChapterPanel pinned={sheetChapter === pinnedChapter} chapter={sheetChapter} store={store} params={params} sheet />
            : sheetEra ? <EraPanel key={sheetEra.id} era={sheetEra.era} layout={layout} params={params} heading={false} className="spiral-summary spiral-summary--inline" /> : null}
      </SelectionSheet>}
   </>;
}

export function SpiralView({ params }: TimelineViewProps): React.ReactElement {
   const t = useT(), state = useTimeline(FIRST_FILES.spiral);
   const coarse = useMediaQuery('(pointer: coarse)');
   return <TimelineLayout view="spiral" title={t('timeline.view.spiral.title')} description={t(coarse ? 'timeline.view.spiral.descriptionTouch' : 'timeline.view.spiral.description')}
      about={coarse ? t('timeline.zoom.canvasHintTouch') : undefined}>
      <TimelineGate state={state} isEmpty={s => !s.chapters().length && !s.events().length && !s.people().length}>
         {store => <SpiralContents key={store.set} store={store} params={params} />}
      </TimelineGate>
   </TimelineLayout>;
}
