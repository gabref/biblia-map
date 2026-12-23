import { useRef } from 'react';
import { datasetLocale, useLocale, useT } from '../../../i18n';
import { AppLink } from '../../../routing/AppLink';
import { chapterHref, researchHref, timelineHref } from '../../../routing/routes';
import { jwFinderChapterHref } from '../../../routing/externalLinks';
import { chapterColor } from '../../../timeline/format/colors';
import type { Chapter, When } from '../../../timeline/contract';
import { whenAlternatives } from '../../../timeline/format/dates';
import { chapterName, entryName, refersState } from '../../../timeline/format/entries';
import { txt } from '../../../timeline/format/text';
import type { EntryRef, TimelineStore } from '../../../timeline/data/store';
import { Disclosure } from '../../../timeline/ui/Disclosure';
import { useEntryLanding } from '../../../timeline/ui/entryLanding';
import { SelectionPanel } from '../../../timeline/ui/SelectionPanel';
import { ReviewMark } from '../../../timeline/ui/ReviewMark';
import { SourceList } from '../../../timeline/ui/SourceList';
import { SuggestCorrection } from '../../../timeline/ui/SuggestCorrection';
import { UnverifiedLinksNote } from '../../../timeline/ui/UnverifiedLinksNote';
import { useViewParam } from '../../../timeline/urlState';
import { canonSection } from '../../insights/canon';
import type { ChapterProps } from './ChapterHeader';
import { LaterDetails } from './LaterDetails';
import { rangeText } from './mainLayout';
import { referenceText } from './whoSpeaks';

function AlternativeDates({ when }: { when: When | null }): React.ReactElement {
   const t = useT(), locale = useLocale();
   return <>{whenAlternatives(when).map((alt, i) => <span className="tl-badge" key={i}>
      {' '}{t('timeline.entry.altDating')} · {rangeText(alt, locale)}
      {alt.chronology !== 'secular' && ` · ${t('timeline.entry.jwChronology')}`}
   </span>)}</>;
}

function ChapterFacts({ chapter, store, params }: Pick<ChapterProps, 'chapter' | 'store' | 'params'>): React.ReactElement {
   const t = useT(), locale = useLocale();
   function names(ids: string[]) {
      return ids.map(id => { const entry = store.get(id); return entry ? entryName(entry, store, locale) : id; }).join(', ');
   }
   const state = refersState(chapter, store.set, chapter.unverifiedLinks);
   return <>
      <dl>
         <dt>{t('timeline.entry.written')}</dt><dd>{chapter.written ? rangeText(chapter.written, locale) : t('timeline.main.dateNotVerified')}
            <AlternativeDates when={chapter.written} /></dd>
         <dt>{t('timeline.entry.how')}</dt><dd>{chapter.writtenFrom ? t(`timeline.writtenFrom.${chapter.writtenFrom}`) : '—'}</dd>
         <dt>{t('timeline.entry.writer')}</dt><dd>{txt(chapter.writersLabel, locale) || names(chapter.writers) || '—'}</dd>
         <dt>{t('timeline.entry.place')}</dt><dd>{txt(chapter.placeName, locale) || names(chapter.places) || '—'}</dd>
         <dt>{t('timeline.main.source')}</dt><dd><SourceList sources={chapter.sources} params={params} /></dd>
      </dl>
      <p className="eyebrow">{t('timeline.main.refersTo')}</p>
      {state !== 'items' ? <p>{t(`timeline.refers.${state}`)}</p> : chapter.refersTo!.map((item, i) => {
         const ref = referenceText(item, store, locale);
         return <div key={i} className="main-row main-detail-ref"><span>{ref.direction} {ref.mode}</span> {ref.named && <strong>{ref.name}</strong>}
            <span>{ref.date}<AlternativeDates when={item.at} /></span><small className="tl-badge">{t(`timeline.confidence.${item.confidence}`)}</small></div>;
      })}
   </>;
}

function ChapterDetail({ chapter, store, params, prophecies, onPrev, onNext, datasetId }: ChapterProps & {
   onPrev?: () => void; onNext?: () => void; datasetId: string;
}): React.ReactElement {
   const t = useT(), locale = useLocale();
   const panel = useRef<HTMLElement>(null);
   // With `sel` the page was opened for that entry, whose card may still be loading.
   useEntryLanding(panel, !useViewParam('sel'));
   const section = canonSection(chapter.book);
   const chapterLink = chapterHref({ bookNumber: chapter.book, chapterNumber: chapter.chapter }, params);
   const jw = jwFinderChapterHref(chapter.book, chapter.chapter, { lang: datasetLocale(datasetId) ?? locale, publicationSymbol: undefined });
   const articles = store.researchIndex()?.byEntry[chapter.id] ?? [];
   return <div className="main-details">
      <section ref={panel} id="main-chapter-details" className="panel main-detail tl-card-panel">
         <p className="eyebrow">{t('timeline.main.focusEyebrow')}</p>
         <div className="main-row"><h2 className="main-detail-title">{chapterName(chapter.id, store, locale)}</h2>
            <span className="main-section"><i style={{ background: chapterColor(chapter.book) }} />{t(section.labelKey)}</span>
            <button type="button" className="main-mini" aria-label={t('timeline.main.prevChapter')} disabled={!onPrev} onClick={onPrev}>‹</button>
            <button type="button" className="main-mini" aria-label={t('timeline.main.nextChapter')} disabled={!onNext} onClick={onNext}>›</button></div>
         <ChapterFacts {...{ chapter, store, params }} />
         <UnverifiedLinksNote count={chapter.unverifiedLinks} />
         {chapter.review === 'checked' && chapter.reviewedBy && <small>{t('timeline.entry.reviewedBy', { name: chapter.reviewedBy })}</small>}
         {chapter.sections.length > 0 && <Disclosure label={t('timeline.main.sections')}>{chapter.sections.map(s => {
            const effective = { ...chapter, ...s };
            const range = s.verses[0] === s.verses[1] ? String(s.verses[0]) : s.verses.join('–');
            return <section key={range}><h3>{t('timeline.main.verses', { range })}</h3>
               <ReviewMark review={effective.review} /> <span className="tl-badge">{t(`timeline.confidence.${effective.confidence}`)}</span>
               {effective.review === 'checked' && effective.reviewedBy && <small>{t('timeline.entry.reviewedBy', { name: effective.reviewedBy })}</small>}
               <ChapterFacts chapter={effective} store={store} params={params} /></section>;
         })}</Disclosure>}
         <div className="main-detail-links"><AppLink href={chapterLink}>{t('timeline.main.openChapter')}</AppLink>
            {jw && <a href={jw} target="_blank" rel="noreferrer">{t('timeline.main.openJw')}</a>}
            {articles.map(id => <AppLink key={id} href={researchHref(id, params)}>{t('timeline.research.read')}</AppLink>)}
         </div>
         <SuggestCorrection params={params} />
      </section>
      <section className="panel main-detail"><h2>{t('timeline.main.propsTitle')}</h2>
         {prophecies.length === 0 && <p>{t('timeline.main.noProps')}</p>}
         {prophecies.map(p => <article key={p.id}><div className="main-row"><h3>{txt(p.title, locale)}</h3>
            <span className="main-gold">{t('timeline.main.fulfilmentsCount', { count: p.fulfilments.length })}</span>
            <ReviewMark review={p.review} /></div><UnverifiedLinksNote count={p.unverifiedLinks} />
            <ol className="main-fulfilments">{p.fulfilments.map(f => {
               const entry = f.event && store.get(f.event);
               return <li key={f.id}><strong>{t(`timeline.fulfilment.${f.kind}`)}</strong><div>
                  {txt(f.label, locale) || (entry ? entryName(entry, store, locale) : '—')} <ReviewMark review={f.review} />
                  <UnverifiedLinksNote count={f.unverifiedLinks} /></div>
                  <span>{f.future ? t('timeline.year.future') : rangeText(f.when, locale)}<AlternativeDates when={f.when} /></span></li>;
            })}</ol>
            <AppLink href={timelineHref('prophecies', params, [['sel', p.id]])}>{t('timeline.main.openProphecies')}</AppLink></article>)}
         {!prophecies.length && <AppLink href={timelineHref('prophecies', params)}>{t('timeline.main.openProphecies')}</AppLink>}
      </section>
   </div>;
}

/**
 * `later`: the years after the Bible's time are open, with their list, and what is picked beside it, where the list never
 * moves (owner 2026-12-22). `chapter` null: they have the chart to themselves.
 */
export function MainDetails({ entry, chapter, later, onClose, onPick, onShowInChart, ...props }: Omit<React.ComponentProps<typeof ChapterDetail>, 'chapter'> & {
   chapter: Chapter | null; later: [number, number] | null;
   entry: EntryRef | null; onClose(): void; onPick(id: string): void; onShowInChart(chapterId: string): void;
}): React.ReactElement {
   const { store, params } = props, t = useT();
   const picked = entry && <SelectionPanel {...{ store, params, entry, onClose, onShowInChart }} />;
   return <>
      {later ? <div className="main-later-details">
         <LaterDetails {...{ store, params, onPick }} window={later} selected={entry?.row.id ?? null} />
         <div className="main-later-pick">{picked ?? <p className="panel main-detail">{t('timeline.main.later.pick')}</p>}</div>
      </div> : picked}
      {chapter && <ChapterDetail {...props} chapter={chapter} />}
   </>;
}
