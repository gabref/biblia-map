import { useState } from 'react';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { useLocale, useT, type Locale } from '../../../i18n';
import { AppLink } from '../../../routing/AppLink';
import { timelineHref, type RouteParams } from '../../../routing/routes';
import type { Chapter, Prophecy } from '../../../timeline/contract';
import type { TimelineStore } from '../../../timeline/data/store';
import { formatRange } from '../../../timeline/format/dates';
import { chapterName, entryName, refersState } from '../../../timeline/format/entries';
import { txt } from '../../../timeline/format/text';
import type { TimeScale } from '../../../timeline/scale/timeScale';
import { ChartDetailsLink } from '../../../timeline/ui/ChartCard';
import { ReviewMark } from '../../../timeline/ui/ReviewMark';
import { useTimelineNarrow } from '../../../timeline/ui/TimelineFilters';
import { markVisible, rangeText } from './mainLayout';
import { referenceText, whoSpeaks, type Target } from './whoSpeaks';

export interface ChapterProps { store: TimelineStore; chapter: Chapter; prophecies: Prophecy[]; params: RouteParams }
/** Compact strip (M-2): "written 625 B.C.E. → 607–537 B.C.E." with the first reference, "+n" for the others. */
export function compactDates(chapter: Chapter, store: TimelineStore, locale: Locale, t: ReturnType<typeof useT>, refs = chapter.refersTo ?? []): string {
   const date = rangeText(chapter.written, locale);
   if (!refs.length) return t('timeline.main.writtenOn', { date });
   const first = referenceText(refs[0], store, locale).date;
   return t('timeline.main.writtenRefers', { date, refers: first + (refs.length > 1 ? ` +${refs.length - 1}` : '') });
}
/** What it needs is reserved at every size (main.css): the chart under it never moves with the chapter (owner 2026-12-22). */
export function ChapterHeader({ store, chapter, prophecies, params, onPrev, onNext }: ChapterProps & {
   onPrev?(): void; onNext?(): void;
}): React.ReactElement {
   const t = useT(), locale = useLocale();
   // Narrow (design 5.8): one compact strip; "is about" and the prophecy chips are in "Chapter in focus" below.
   const narrow = useTimelineNarrow();
   const state = refersState(chapter, store.set, chapter.unverifiedLinks), refs = chapter.refersTo ?? [];
   // What two lines always hold, with a count of the others: the panel below has them all.
   const few = useMediaQuery('(width < 1240px)') ? 1 : 3;
   const review = <ReviewMark review={chapter.review} />;
   const written = <span className="main-chapter-written">{chapter.written ? compactDates(chapter, store, locale, t, narrow ? refs : [])
      : t('timeline.main.dateNotVerified')} {narrow ? review : <ChartDetailsLink panelId="main-chapter-details" />}</span>;
   return <header className="main-chapter-header" data-compact={narrow || undefined}>
      <div className="main-chapter-heading"><span className={narrow ? 'visually-hidden' : 'eyebrow'}>{t('timeline.main.selectedChapter')}</span>
         <strong>{chapterName(chapter.id, store, locale)}</strong> {narrow ? written : review}</div>
      {narrow && <div className="main-chapter-steps">
         <button type="button" className="main-mini" aria-label={t('timeline.main.prevChapter')} disabled={!onPrev} onClick={onPrev}>‹</button>
         <button type="button" className="main-mini" aria-label={t('timeline.main.nextChapter')} disabled={!onNext} onClick={onNext}>›</button>
      </div>}
      {!narrow && written}
      {!narrow && refs.slice(0, few).map((r, i) => {
         const ref = referenceText(r, store, locale);
         // A target with no name ("Period") shows only its dates (design n-4).
         return <span key={i} className="main-reference"><small>{ref.direction} {ref.mode}</small> {ref.named && <>{ref.name} </>}<small>{ref.date}</small></span>;
      })}
      {!narrow && refs.length > few && <span className="main-reference">+{refs.length - few}</span>}
      {!narrow && state !== 'items' && <span className="main-reference">{t(state === 'selfAnchored' ? 'timeline.main.isTheEvent'
         : state === 'notVerified' ? 'timeline.confidence.unverified' : 'timeline.main.notResearched')}</span>}
      {!narrow && prophecies.map(p => <AppLink key={p.id} className="main-reference main-gold" href={timelineHref('prophecies', params, [['sel', p.id]])}>
         ◇ {t('timeline.main.prophecyChip')} · {txt(p.title, locale)} · {t('timeline.main.fulfilmentsCount', { count: p.fulfilments.length })}</AppLink>)}
   </header>;
}
/** In place of the chapter while the years after the Bible's time have the chart: they have none. */
export function LaterHeader(): React.ReactElement {
   const t = useT(), narrow = useTimelineNarrow();
   return <header className="main-chapter-header" data-compact={narrow || undefined} tabIndex={-1}>
      <div className="main-chapter-heading">{!narrow && <span className="eyebrow">{t('timeline.main.later.eyebrow')}</span>}
         <strong>{t('timeline.main.later.title')}</strong> {narrow && <span className="main-chapter-written">{t('timeline.main.later.eyebrow')}</span>}</div>
      {!narrow && <span className="main-chapter-written">{t('timeline.main.later.intro')}</span>}
   </header>;
}
export function WhoSpeaksBar({ store, target, scale, windowed, book, onClear, onChapter }: {
   store: TimelineStore; target: Target; scale: TimeScale; windowed: boolean; book: number | null;
   onClear(): void; onChapter(id: string): void;
}): React.ReactElement {
   const t = useT(), locale = useLocale();
   const [open, setOpen] = useState(false);
   const matches = whoSpeaks(store, target);
   function shown(id: string) {
      const entry = store.get(id);
      return entry?.kind === 'chapter' && (!book || entry.row.book === book) && markVisible(entry.row, scale);
   }
   const chapters = matches.chapters.filter(shown);
   const prophecies = store.prophecies().filter(p => matches.prophecies.includes(p.id) && shown(p.chapters[0]));
   const entry = 'id' in target && store.get(target.id);
   const yearsBadge = target.kind === 'years' || (entry && entry.kind === 'event' && entry.row.scope === 'world' && !matches.chapters.length);
   /** Nothing the Bible speaks of or was written meanwhile: a codex, a dynasty of the ninth century. */
   const elsewhere = entry && entry.kind === 'event' && !matches.chapters.length && !matches.prophecies.length;
   const label = entry ? entryName(entry, store, locale) : target.kind === 'years'
      ? t('timeline.main.aroundYear', { year: formatRange(target.lo, target.hi, locale) }) : t('timeline.main.stillFuture');
   return <div className="main-who">
      <div className="main-row">
         {(chapters.length + prophecies.length > 0) && <button className="main-mini" type="button" aria-expanded={open}
            aria-label={t(open ? 'timeline.main.listHide' : 'timeline.main.listShow')} onClick={() => setOpen(!open)}>
            {open ? '▾' : '▸'} {t('timeline.main.list')}</button>}
         {elsewhere ? <strong>{label}</strong> : <>
         <strong className="main-gold">{t(target.kind === 'group' ? 'timeline.main.worldPower' : yearsBadge
            ? 'timeline.main.writtenOrReferred' : 'timeline.main.whoSpeaks')}</strong>
         <span>{label}</span><small>{t('timeline.main.targetCount', { chapters: chapters.length, prophecies: prophecies.length })}</small>
         {windowed && <small>{t('timeline.main.inWindow')}</small>}</>}
         <button type="button" className="main-mini" onClick={onClear}>{t('timeline.main.clearTarget')}</button>
      </div>
      {open && <div className="main-row">
         {prophecies.slice(0, 6).map(p => <button type="button" className="main-chip main-gold" key={p.id}
            onClick={() => onChapter(p.chapters[0])}>◇ {txt(p.title, locale)}</button>)}
         {chapters.slice(0, 16).map(id => <button type="button" className="main-chip" key={id}
            onClick={() => onChapter(id)}>{chapterName(id, store, locale)}</button>)}
      </div>}
   </div>;
}
