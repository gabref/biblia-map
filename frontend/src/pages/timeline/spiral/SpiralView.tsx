import { useMemo, useState } from 'react';
import { useLocale, useT, type TranslateFn } from '../../../i18n';
import type { Chapter, EntryMeta } from '../../../timeline/contract';
import { useTimeline } from '../../../timeline/data/hooks';
import type { TimelineStore } from '../../../timeline/data/store';
import { chapterName } from '../../../timeline/format/entries';
import { txt } from '../../../timeline/format/text';
import { ChartTable } from '../../../timeline/ui/ChartTable';
import { TimelineEmpty } from '../../../timeline/ui/TimelineEmpty';
import { TimelineGate } from '../../../timeline/ui/TimelineGate';
import { TimelineLayout } from '../../../timeline/ui/TimelineLayout';
import { setViewParams, useViewParam } from '../../../timeline/urlState';
import { FIRST_FILES, type TimelineViewProps } from '../../../timeline/views';
import { LABELS, SpiralChart, type Label } from './SpiralChart';
import { ChapterPanel, EraPanel, spiralDate, writtenDate } from './SpiralPanels';
import { layoutSpiral, type SpiralEra } from './spiralGeometry';
import './spiral.css';

function reviewText({ review, unverifiedLinks }: EntryMeta, t: TranslateFn): string {
   const status = t(review === 'pending' ? 'timeline.review.pending' : 'timeline.spiral.verified');
   return unverifiedLinks > 0 ? status + ' · ' + t('timeline.unverifiedLinks', { count: unverifiedLinks }) : status;
}

function SpiralContents({ store, params }: Pick<TimelineViewProps, 'params'> & { store: TimelineStore }): React.ReactElement {
   const t = useT(), locale = useLocale();
   const pin = useViewParam('pin'), eraId = useViewParam('era');
   const [hovered, setHovered] = useState<Chapter>();
   const [pinnedPerson, setPinnedPerson] = useState<string | null>(null);
   const [labels, setLabels] = useState<Set<Label>>(() => new Set(['books', 'events', 'eras', 'years']));
   const layout = useMemo(() => layoutSpiral(store), [store, store.version]);
   const emptyChart = store.set === 'checked' && !layout.positions.size && !store.events().length && !store.people().length;
   const selected = eraId ? store.get(eraId) : null;
   const selectedEra = layout.eras.find(e => e.event === selected?.row);
   const era = selectedEra
      ?? layout.eras.reduce<SpiralEra | undefined>((best, e) =>
         !best || e.chapters.length > best.chapters.length ? e : best, undefined);
   const pinned = pin ? store.get(pin) : null;
   const chapter = pinned && pinned.kind === 'chapter' ? pinned.row : hovered ?? (era ? era.chapters[0] : store.chapters().find(c => c.written));
   const summary = t('timeline.spiral.takeaway', {
      era: era ? txt(era.event.title, locale) : t('timeline.spiral.noEra'),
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

   return <>
      {((pin && (!pinned || pinned.kind !== 'chapter')) || (eraId && !selectedEra)) &&
         <p>{t('timeline.notShown')}</p>}
      <div className="spiral-overview">
         {emptyChart ? <div className="spiral-well"><TimelineEmpty /></div> :
            <SpiralChart {...{ store, layout, labels, era, chapter, summary, pinnedPerson }} onHover={setHovered} onPerson={setPinnedPerson} />}
         <aside className="spiral-side">
            <section className="spiral-panel"><h2>{t('timeline.spiral.labels')}</h2>
               <div className="tl-seg">{LABELS.map(label => <button key={label} type="button" aria-pressed={labels.has(label)}
                  onClick={() => toggle(label)}>{t(`timeline.spiral.label.${label}`)}</button>)}</div>
               <p className="caption">{t('timeline.spiral.labelsNote')}</p>
               {labels.has('people') && <label>{t('timeline.spiral.label.people')} <select value={pinnedPerson ?? ''}
                  onChange={e => setPinnedPerson(e.target.value || null)}>
                  <option value="">—</option>{layout.arcs.map(({ person }) => <option key={person.id} value={person.id}>{txt(person.name, locale)}</option>)}
               </select></label>}
            </section>
            <section className="spiral-panel"><h2>{t('timeline.spiral.eras')}</h2>
               <div className="spiral-eras">{layout.eras.map(e => <button type="button" key={e.event.id}
                  aria-pressed={e === era} onClick={() => setViewParams({ era: e.event.id })}>
                  <span><strong>{txt(e.event.title, locale)}</strong><small>{spiralDate(e.event.when, locale)}</small>
                     <small>{reviewText(e.event, t)}</small></span>
                  <span>{t('timeline.spiral.chapters', { count: e.chapters.length })}</span>
               </button>)}</div>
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
         {era && <EraPanel {...{ era, layout, params }} />}
         <ChapterPanel pinned={!!pin && pinned?.kind === 'chapter'} {...{ chapter, store, params }} />
      </div>
   </>;
}

export function SpiralView({ params }: TimelineViewProps): React.ReactElement {
   const t = useT(), state = useTimeline(FIRST_FILES.spiral);
   return <TimelineLayout view="spiral" title={t('timeline.view.spiral.title')} description={t('timeline.view.spiral.description')}>
      <TimelineGate state={state} isEmpty={s => !s.chapters().length && !s.events().length && !s.people().length}>
         {store => <SpiralContents key={store.set} store={store} params={params} />}
      </TimelineGate>
   </TimelineLayout>;
}
