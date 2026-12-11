import { useState } from 'react';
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
import { markVisible, pinColors, rangeText } from './mainLayout';
import { referenceText, whoSpeaks, type Target } from './whoSpeaks';

export interface ChapterProps { store: TimelineStore; chapter: Chapter; prophecies: Prophecy[]; params: RouteParams }
/** Compact strip (M-2): "written 625 B.C.E. → 607–537 B.C.E." with the first reference, "+n" for the others. */
export function compactDates(chapter: Chapter, store: TimelineStore, locale: Locale, t: ReturnType<typeof useT>): string {
   const date = rangeText(chapter.written, locale), refs = chapter.refersTo ?? [];
   if (!refs.length) return t('timeline.main.writtenOn', { date });
   const first = referenceText(refs[0], store, locale).date;
   return t('timeline.main.writtenRefers', { date, refers: first + (refs.length > 1 ? ` +${refs.length - 1}` : '') });
}
export function ChapterHeader({ store, chapter, prophecies, params, pins, onUnpin, onPrev, onNext }: ChapterProps & {
   pins: readonly string[]; onUnpin(id: string): void; onPrev?(): void; onNext?(): void;
}): React.ReactElement {
   const t = useT(), locale = useLocale();
   // Narrow (design 5.8): one compact strip; "is about" and the prophecy chips are in "Chapter in focus" below.
   const narrow = useTimelineNarrow();
   const state = refersState(chapter, store.set, chapter.unverifiedLinks);
   return <header className="main-chapter-header" data-compact={narrow || undefined}>
      <div className="main-chapter-heading"><span className={narrow ? 'visually-hidden' : 'eyebrow'}>{t('timeline.main.selectedChapter')}</span>
         <strong>{chapterName(chapter.id, store, locale)}</strong> <ReviewMark review={chapter.review} />
         {narrow && <span className="main-chapter-written">{chapter.written ? compactDates(chapter, store, locale, t)
            : t('timeline.main.dateNotVerified')}</span>}</div>
      {narrow && <div className="main-chapter-steps">
         <button type="button" className="main-mini" aria-label={t('timeline.main.prevChapter')} disabled={!onPrev} onClick={onPrev}>‹</button>
         <button type="button" className="main-mini" aria-label={t('timeline.main.nextChapter')} disabled={!onNext} onClick={onNext}>›</button>
      </div>}
      {!narrow && <span>{chapter.written ? t('timeline.main.writtenOn', { date: rangeText(chapter.written, locale) }) : t('timeline.main.dateNotVerified')}</span>}
      {!narrow && chapter.refersTo?.map((r, i) => {
         const ref = referenceText(r, store, locale);
         // A target with no name ("Period") shows only its dates (design n-4).
         return <span key={i} className="main-reference"><small>{ref.direction} {ref.mode}</small> {ref.named && <>{ref.name} </>}<small>{ref.date}</small></span>;
      })}
      {pins.length > 0 && <ChartDetailsLink panelId="main-chapter-details" />}
      {!narrow && state !== 'items' && <span className="main-reference">{t(state === 'selfAnchored' ? 'timeline.main.isTheEvent'
         : state === 'notVerified' ? 'timeline.confidence.unverified' : 'timeline.main.notResearched')}</span>}
      {!narrow && prophecies.map(p => <AppLink key={p.id} className="main-reference main-gold" href={timelineHref('prophecies', params, [['sel', p.id]])}>
         ◇ {t('timeline.main.prophecyChip')} · {txt(p.title, locale)} · {t('timeline.main.fulfilmentsCount', { count: p.fulfilments.length })}</AppLink>)}
      {!!pins.length && <div className="main-pins"><small>{t('timeline.main.pinned')}</small>{pins.map((id, i) => {
         const name = chapterName(id, store, locale), entry = store.get(id);
         const dates = entry?.kind === 'chapter' ? [...new Set((entry.row.refersTo ?? [])
            .filter(r => r.at).map(r => rangeText(r.at, locale)))].join(' · ') : '';
         return <span key={id} className="main-reference"><i style={{ background: pinColors[i] }} />{name}
            {dates && <small className="main-pin-dates">{dates}</small>}
            <button type="button" className="main-mini" aria-label={t('timeline.main.unpin', { name })} onClick={() => onUnpin(id)}>×</button></span>;
      })}</div>}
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
   const label = entry ? entryName(entry, store, locale) : target.kind === 'years'
      ? t('timeline.main.aroundYear', { year: formatRange(target.lo, target.hi, locale) }) : t('timeline.main.stillFuture');
   return <div className="main-who">
      <div className="main-row">
         {(chapters.length + prophecies.length > 0) && <button className="main-mini" type="button" aria-expanded={open}
            aria-label={t(open ? 'timeline.main.listHide' : 'timeline.main.listShow')} onClick={() => setOpen(!open)}>
            {open ? '▾' : '▸'} {t('timeline.main.list')}</button>}
         <strong className="main-gold">{t(target.kind === 'group' ? 'timeline.main.worldPower' : yearsBadge
            ? 'timeline.main.writtenOrReferred' : 'timeline.main.whoSpeaks')}</strong>
         <span>{label}</span><small>{t('timeline.main.targetCount', { chapters: chapters.length, prophecies: prophecies.length })}</small>
         {windowed && <small>{t('timeline.main.inWindow')}</small>}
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
