import { Fragment, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { bookName, translate, useLocale, useT, type Locale } from '../../../i18n';
import { AppLink } from '../../../routing/AppLink';
import { chapterHref, researchHref, timelineHref, type RouteParams } from '../../../routing/routes';
import { jwFinderChapterHref } from '../../../routing/externalLinks';
import type { Chapter, Person, RefersTo, When } from '../../../timeline/contract';
import type { TimelineStore } from '../../../timeline/data/store';
import { chapterColor } from '../../../timeline/format/colors';
import { formatDated, formatYear, isSpan, whenAlternatives } from '../../../timeline/format/dates';
import { chapterName, entryName, refersState } from '../../../timeline/format/entries';
import { txt } from '../../../timeline/format/text';
import { LATER_YEARS } from '../../../timeline/scale/windows';
import { Disclosure } from '../../../timeline/ui/Disclosure';
import { ReviewMark } from '../../../timeline/ui/ReviewMark';
import { SourceList } from '../../../timeline/ui/SourceList';
import { UnverifiedLinksNote } from '../../../timeline/ui/UnverifiedLinksNote';
import { setViewParams } from '../../../timeline/urlState';
import { elsewhere } from '../../../timeline/weight';
import type { SpiralEra, SpiralLayout } from './spiralGeometry';

export function spiralDate(when: When | null, locale: Locale): string {
   const main = formatDated(when, locale);
   const alternatives = whenAlternatives(when).map(alt => {
      const jw = translate(locale, 'timeline.entry.jwChronology');
      if (alt.chronology === 'secular') return formatDated(alt, locale);
      if (isSpan(alt) && (alt.from?.chronology || alt.to?.chronology)) {
         return [alt.from, alt.to].map(edge =>
            formatDated(edge, locale) + (edge && !edge.chronology ? ' · ' + jw : '')).join('–');
      }
      return formatDated(alt, locale) + ' · ' + jw;
   });
   return alternatives.length ? [main, translate(locale, 'timeline.entry.altDating'), ...alternatives].join(' · ') : main;
}

export function writtenDate(chapter: Chapter, locale: Locale): string {
   return chapter.written ? spiralDate(chapter.written, locale) : translate(locale, 'timeline.spiral.unverifiedDate');
}

export function personDates(person: Person, locale: Locale): string {
   const dates = [];
   if (person.born || person.died) dates.push(spiralDate({ from: person.born, to: person.died }, locale));
   if (!person.born || !person.died) {
      const activity = person.periods.map(p => spiralDate(p.when, locale));
      if (activity.length) dates.push(translate(locale, 'timeline.spiral.active', { dates: [...new Set(activity)].join(', ') }));
   }
   return dates.join(' · ');
}

function names(ids: string[], store: TimelineStore, locale: Locale): string {
   return ids.map(id => {
      const entry = store.get(id);
      return entry ? entryName(entry, store, locale) : id;
   }).join(', ');
}

export function chapterWriter(chapter: Chapter, store: TimelineStore, locale: Locale): string {
   return txt(chapter.writersLabel, locale) || names(chapter.writers, store, locale) || '—';
}

export function prophecyName(id: string, index: number, store: TimelineStore, locale: Locale): string {
   const entry = store.get(id);
   return entry?.kind === 'prophecy' ? txt(entry.row.title, locale) : translate(locale, 'timeline.spiral.prophecy', { n: index + 1 });
}

function targetName(ref: RefersTo, store: TimelineStore, locale: Locale): string {
   if (ref.label) return txt(ref.label, locale);
   switch (ref.target) {
      case 'event': return names([ref.event], store, locale);
      case 'person': return names([ref.person], store, locale);
      case 'period': return names([...ref.places, ...ref.regions], store, locale) || translate(locale, 'timeline.period.label');
      case 'future': return translate(locale, 'timeline.zone.future');
   }
}

/** Phones (design 5.12): the era lists are capped and the era list and panel merge into one accordion. */
export const SPIRAL_LANDSCAPE = '(orientation: landscape) and (max-height: 500px) and (pointer: coarse)';
export const SPIRAL_PHONE_LIST = `(max-width: 760px), ${SPIRAL_LANDSCAPE}`;
/**
 * The era lists are capped wherever the timeline is narrow or the phone is held sideways (PM ruling, wave D): the
 * uncapped era panel is about 5,000px tall on a tablet. Desktop keeps the full lists.
 */
export const SPIRAL_LIST_CAP = `(width < 900px), ${SPIRAL_LANDSCAPE}`;

/** The first few rows and a "Show all (n)" button while capped. */
function Capped<T>({ items, limit, onShowAll, children }: {
   items: T[]; limit: number | undefined; onShowAll(): void; children(item: T): React.ReactNode;
}): React.ReactElement {
   const t = useT();
   const shown = limit === undefined ? items : items.slice(0, limit);
   return <>
      <ul>{shown.map(children)}</ul>
      {shown.length < items.length && <Button size="sm" variant="ghost" className="spiral-show-all" onClick={onShowAll}>
         {t('timeline.spiral.showAll', { count: items.length })}</Button>}
   </>;
}

export function EraPanel({ era, layout, params, heading = true, className = 'spiral-panel spiral-summary' }: {
   /** null: the years after the Bible's time. */
   era: SpiralEra | null; layout: SpiralLayout; params: RouteParams;
   /** false where the era's name is already shown (the accordion row, the sheet title). */
   heading?: boolean; className?: string;
}): React.ReactElement {
   const t = useT(), locale = useLocale();
   const capped = useMediaQuery(SPIRAL_LIST_CAP);
   const landscape = useMediaQuery(SPIRAL_LANDSCAPE);
   const limit = landscape ? 2 : capped ? 8 : era ? undefined : 20;
   // Expanded lists are local: callers key the panel by era, so another era starts collapsed.
   const [ open, setOpen ] = useState({ events: false, texts: false, world: false, people: false });
   const showAll = (list: keyof typeof open) => setOpen({ ...open, [list]: true });
   const [ lo, hi ] = era ? [ era.lo, era.hi ] : LATER_YEARS;
   const windowParam: Array<[string, string]> = [['win', lo + '..' + hi]];
   const dated = era ? layout.dated.filter(e => lo <= e.year && e.year <= hi) : layout.later;
   const lists = ([
      [ 'events', dated.filter(({ event }) => !event.textKind && !elsewhere(event)), 'timeline.spiral.events' ],
      [ 'texts', dated.filter(({ event }) => event.textKind), 'timeline.main.later.list' ],
      [ 'world', dated.filter(({ event }) => !event.textKind && elsewhere(event)), 'timeline.main.pill.world' ],
   ] as const).filter(([ list, items ]) => items.length > 0 || (era && list === 'events')).map(([ list, items, title ]) => <Fragment key={list}><h3>{t(title)}</h3>
      <Capped items={items} limit={open[list] ? undefined : limit} onShowAll={() => showAll(list)}>
         {({ event }) => <li className="spiral-event-row" key={event.id}>
            <span>{spiralDate(event.when, locale)}</span><span>{txt(event.title, locale)} <ReviewMark review={event.review} /></span>
            {event.unverifiedLinks > 0 && <UnverifiedLinksNote count={event.unverifiedLinks} />}
         </li>}
      </Capped></Fragment>);
   const people = layout.people.filter(p => p.lo <= hi && p.hi >= lo);
   return <section className={className}>
      <p className="eyebrow">{era ? t('timeline.spiral.eraOf', { n: layout.eras.indexOf(era) + 1, total: layout.eras.length }) : t('timeline.main.later.eyebrow')}</p>
      {heading && <h2>{era ? txt(era.event.title, locale) : t('timeline.main.later.title')}</h2>}
      <div>{era ? <>{spiralDate(era.event.when, locale)} · {t('timeline.spiral.span', { count: hi - lo })} <ReviewMark review={era.event.review} /></>
         : t('timeline.main.from', { date: formatYear(lo, locale) })}</div>
      {era && <>
         <UnverifiedLinksNote count={era.event.unverifiedLinks} />
         {era.event.sources.length > 0 && <Disclosure label={t('timeline.entry.sources')}>
            <SourceList sources={era.event.sources} params={params} />
         </Disclosure>}
         <h3>{t('timeline.spiral.booksWritten')}</h3>
         <div className="tl-row-links">{[...era.books].map(([book, count]) => <span className="tl-badge" key={book}>
            <i className="spiral-swatch" style={{ background: chapterColor(book) }} />{bookName(book, locale)} · {count}</span>)}
            {!era.books.size && <p>{t('timeline.spiral.noBooks')}</p>}</div>
      </>}
      <div className="spiral-summary-lists">
         {era ? <><div>{lists}</div>
         <div><h3>{t('timeline.spiral.alive')}</h3>
            <Capped items={people} limit={open.people ? undefined : limit} onShowAll={() => showAll('people')}>
               {({ person }) => <li key={person.id}>
                  <strong>{txt(person.name, locale)}</strong> <ReviewMark review={person.review} /><div>{personDates(person, locale)}</div><UnverifiedLinksNote count={person.unverifiedLinks} />
               </li>}
            </Capped></div></> : lists.map(list => <div key={list.key}>{list}</div>)}
      </div>
      <div className="tl-row-links">
         <AppLink href={timelineHref('regions', params, windowParam)}>{t('timeline.spiral.openRegions')}</AppLink>
         <AppLink href={timelineHref('main', params, windowParam)}>{t('timeline.spiral.openMain')}</AppLink>
      </div>
   </section>;
}

export function chapterBibliaMapHref(chapter: Chapter, params: RouteParams): string {
   return chapterHref({ bookNumber: chapter.book, chapterNumber: chapter.chapter }, params);
}

export function ChapterPanel({ chapter, store, params, pinned, sheet = false }: {
   chapter: Chapter | undefined; store: TimelineStore; params: RouteParams; pinned: boolean;
   /** In the selection sheet: the sheet's title names the chapter and its footer opens it in BibliaMap. */
   sheet?: boolean;
}): React.ReactElement {
   const locale = useLocale(), t = useT(), all = store.chapters();
   const index = chapter ? all.indexOf(chapter) : -1;
   const buttons = <div className="tl-seg">
      {pinned && chapter && <button type="button" onClick={() => setViewParams({ pin: null })}
         aria-label={t('timeline.spiral.unpin', { chapter: chapterName(chapter.id, store, locale) })}>×</button>}
      <button type="button" aria-label={t('read.nav.prev')} disabled={index < 1}
         onClick={() => setViewParams({ pin: all[index - 1].id })}>‹</button>
      <button type="button" aria-label={t('read.nav.next')} disabled={index + 1 >= all.length}
         onClick={() => setViewParams({ pin: all[index + 1].id })}>›</button>
   </div>;
   if (!chapter) return <section className="spiral-panel"><h2>{t('timeline.spiral.chapter')}</h2><p>{t('timeline.spiral.noChapter')}</p>{buttons}</section>;
   const title = chapterName(chapter.id, store, locale);
   const state = refersState(chapter, store.set, chapter.unverifiedLinks);
   const jw = jwFinderChapterHref(chapter.book, chapter.chapter, { lang: locale, publicationSymbol: undefined });
   const research = store.researchIndex()?.byEntry[chapter.id] ?? [];
   return <section id={sheet ? undefined : 'spiral-chapter-details'} className={sheet ? 'spiral-chapter spiral-chapter--sheet' : 'spiral-panel spiral-chapter tl-card-panel'}>
      <div className="spiral-panel-head"><p className="eyebrow">{t('timeline.spiral.chapter')}</p>{buttons}</div>
      <div className="tl-entry-heading" style={{ borderColor: chapterColor(chapter.book) }}>
         {!sheet && <h2>{title}</h2>}<ReviewMark review={chapter.review} />
      </div>
      <div className="tl-row-links"><span className="tl-badge">{t('timeline.spiral.writtenOn', { date: writtenDate(chapter, locale) })}</span>
         {chapter.writtenFrom && <span className="tl-badge">{t(`timeline.writtenFrom.${chapter.writtenFrom}`)}</span>}</div>
      <dl><dt>{t('timeline.entry.writer')}</dt><dd>{chapterWriter(chapter, store, locale)}</dd>
         <dt>{t('timeline.entry.place')}</dt><dd>{txt(chapter.placeName, locale) || names([...chapter.places, ...chapter.regions], store, locale) || '—'}</dd></dl>
      <h3>{t('timeline.spiral.refersTo')}</h3>
      {state === 'items' ? <ol>{chapter.refersTo!.map((ref, i) => <li className="spiral-ref-row" key={i}>
         <span>{i + 1} · {t(`timeline.mode.${ref.mode ?? 'about'}`)} {ref.forward === true ? '→' : ref.forward === false ? '←' : ''}</span>
         <span><strong>{targetName(ref, store, locale)}</strong><br />{ref.target === 'future' ? t('timeline.year.future') : spiralDate(ref.at, locale)}</span>
      </li>)}</ol> : <p>{t(`timeline.refers.${state}`)}</p>}
      <UnverifiedLinksNote count={chapter.unverifiedLinks} />
      {chapter.prophecies.length > 0 && <><h3>{t('timeline.spiral.propsOfChapter')}</h3>
         <ul>{chapter.prophecies.map((id, i) => <li key={id}><AppLink href={timelineHref('prophecies', params, [['sel', id]])}>
            {prophecyName(id, i, store, locale)}</AppLink></li>)}</ul></>}
      <h3>{t('timeline.entry.sources')}</h3><SourceList sources={chapter.sources} params={params} />
      <div className="tl-row-links">
         {!sheet && <AppLink href={chapterBibliaMapHref(chapter, params)}>{t('timeline.entry.openBibliaMap', { ref: title })}</AppLink>}
         {jw && <a href={jw} target="_blank" rel="noreferrer">{t('timeline.entry.openJw', { ref: title })}</a>}
         <AppLink href={researchHref(research.length === 1 ? research[0] : undefined, params)}>{t('timeline.research.read')}</AppLink>
      </div>
   </section>;
}
