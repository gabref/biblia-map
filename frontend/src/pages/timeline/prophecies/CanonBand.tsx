import { Fragment, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { bookName, useLocale, useT } from '../../../i18n';
import type { Chapter, Prophecy } from '../../../timeline/contract';
import { useResolvedEntry } from '../../../timeline/data/hooks';
import type { TimelineStore } from '../../../timeline/data/store';
import { chapterColor } from '../../../timeline/format/colors';
import { countYears, formatRange, singleYear, whenBounds } from '../../../timeline/format/dates';
import { chapterName } from '../../../timeline/format/entries';
import { txt } from '../../../timeline/format/text';
import { textWidth } from '../../../timeline/scale/packing';
import { createTimeScale } from '../../../timeline/scale/timeScale';
import { zoomAnchor, type AnchorScale } from '../../../timeline/scale/windows';
import { ChartScroll, laneLabelStyle, useChartScroll, useDrawnWidth, type ChartScrollScale } from '../../../timeline/ui/ChartScroll';
import { ChartTable } from '../../../timeline/ui/ChartTable';
import { ChartCard, markAnchor, useChartCard, useChartPointer } from '../../../timeline/ui/ChartCard';
import { ReviewMark } from '../../../timeline/ui/ReviewMark';
import { useTimelineNarrow, useTimelineScroll } from '../../../timeline/ui/TimelineFilters';
import { UnverifiedLinksNote } from '../../../timeline/ui/UnverifiedLinksNote';
import { useCommittedRef } from '../../../timeline/ui/useCommittedRef';
import { WindowTrack } from '../../../timeline/ui/WindowTrack';
import { usePinchWindow, useWindowGesture } from '../../../timeline/ui/useWindowGesture';
import { useTimeChartWheel } from '../../../timeline/ui/wheel';
import { ZoomBar } from '../../../timeline/ui/ZoomBar';
import { BAND, bandDateWindow, bandGutterLabels, bandLayout, bandWidth, exactLanding, type ChartWindow } from './fanLayout';
import { notableFromCounts } from '../../../timeline/scale/ticks';
import { axisYear, dateText } from './prophecyText';

function WriterName({ id, store }: { id: string; store: TimelineStore }) {
   const locale = useLocale();
   const { entry } = useResolvedEntry(store, id);
   return entry?.kind === 'person' ? txt(entry.row.name, locale) || id : id;
}

/** The band's window is a range of chapter indices, drawn across the `bw` units (BW, `bandWidth`) after the book gutter. */
export function bandScale(start: number, end: number, bw: number = BAND.BW): ChartScrollScale & AnchorScale {
   const span = Math.max(1, end - start), mainEnd = BAND.GUTTER + bw;
   return {
      mainStart: BAND.GUTTER, mainEnd,
      x: value => BAND.GUTTER + (value - start) * bw / span,
      invert: x => x < BAND.GUTTER || x > mainEnd ? null : start + (x - BAND.GUTTER) * span / bw,
   };
}

export function CanonBand({ store, selected, onSelect }: {
   store: TimelineStore; selected: string | null; onSelect(p: Prophecy): void;
}): React.ReactElement {
   const t = useT(), locale = useLocale();
   const narrow = useTimelineNarrow(), coarse = useMediaQuery('(pointer: coarse)'), scroll = useTimelineScroll();
   const chapters = store.chapters(), count = chapters.length;
   const [position, setPosition] = useState<ChartWindow>([0, count]);
   const committed = position[1] - position[0] >= count ? null : position;
   const pinchPreview = usePinchWindow(committed);
   const drawn = pinchPreview.window ?? [0, count];
   const span = Math.round(drawn[1] - drawn[0]), full = span >= count;
   const start = Math.round(drawn[0]), end = start + span;
   const window: ChartWindow = [start, end];
   const chart = useChartScroll();
   const drawing = chart.host;
   const { isTouchClick, ...pointer } = useChartPointer();
   const cards = useChartCard<{ chapter: Chapter; selected: string | null; link: boolean }>(position,
      item => item.selected === selected);
   /**
    * The drawing's width in viewBox units: BAND.W, or the box's own width where that is narrower (font-aware layout), so
    * the 11-unit text prints at 11 px or more; the band (`bw`) gives up the difference, the gutter keeps its width.
    */
   const { width: W } = useDrawnWidth(() => chart.api.current?.scroller ?? null, BAND.W);
   const bw = bandWidth(W);
   const lastClick = useRef<{ chapter: string; prophecy: string | null } | null>(null);
   function move(a: number, size: number) {
      cards.close();
      const left = Math.max(0, Math.min(count - size, a));
      setPosition([left, left + size]);
   }
   function zoom(factor: number, fraction = 0.5) {
      const size = Math.min(count, Math.max(1, Math.round(span / factor)));
      move(start + (span - size) * fraction, size);
   }
   useTimeChartWheel(drawing, (factor, x) => zoom(factor, Math.min(1, Math.max(0, (x * W - BAND.GUTTER) / bw))));
   const scale = useMemo(() => bandScale(start, end, bw), [start, end, bw]);
   const gesture = useWindowGesture(chart, { scale, width: W, window: committed, bounds: [0, count],
      pinchPreview, onWindow: next => setPosition(next ?? [0, count]), onStart: cards.close, minSpan: 1,
      panRange(from, fraction) {
         const left = Math.max(0, Math.min(count - span, Math.round(from[0] + span * fraction)));
         return [left, left + span];
      },
      zoomRange(from, factor, value) {
         const [lo, hi] = from ?? [0, count], oldSpan = hi - lo;
         const size = Math.min(count, Math.max(1, Math.round(oldSpan / factor)));
         const left = Math.max(0, Math.min(count - size, Math.round(lo + (oldSpan - size) * (value - lo) / oldSpan)));
         return size === count ? null : [left, left + size];
      } }, scroll);
   const { visible, columns, marks, dateLabels, yOf, landings } = useMemo(() => {
      const eras = store.eras().flatMap(e => {
         const { lo, hi } = whenBounds(e.when);
         return lo !== null && hi !== null ? [{ lo, hi }] : [];
      });
      const axis = store.core().axis;
      const visible = chapters.slice(start, end);
      const domain = full ? null : bandDateWindow(visible, eras, axis);
      const mainScale = createTimeScale({ axis: domain ? { ...axis, start: domain[0], end: domain[1] } : axis,
         eras, x0: 0, width: BAND.FHT, window: null, widths: { gap: 0, future: 0, modern: 0 } });
      const main = (y: number) => Math.min(1, Math.max(0, (mainScale.x(y) ?? BAND.FHT) / BAND.FHT));
      // The gutter's years (P-1, item 7): this axis is when chapters were written, so the selected prophecy's chapters'
      // writing years lead (exact or circa; a "between" date as a range), design review I-5. Its landings are only thin
      // gilt lines, unlabelled: they are not writing years.
      const [ lo, hi ] = domain ?? [ axis.start, axis.end ];
      const entry = selected ? store.get(selected) : null;
      const prophecy = entry?.kind === 'prophecy' ? entry.row : null;
      const written: number[] = [], ranges: Array<[ number, number ]> = [];
      for (const id of prophecy?.chapters ?? []) {
         const when = chapters.find(ch => ch.id === id)?.written ?? null;
         const year = singleYear(when);
         if (year !== null) written.push(year);
         else if (when && !('from' in when) && when.q === 'between' && when.lo !== null && when.hi !== null) ranges.push([ when.lo, when.hi ]);
      }
      const landings = (prophecy?.fulfilments ?? []).flatMap(f => {
         const year = exactLanding(f);
         return year !== null && year >= lo && year <= hi ? [ year ] : [];
      });
      // Years many chapters were written in come before era boundaries; round years only where the chapters are (m-12).
      const years = visible.flatMap(ch => { const year = singleYear(ch.written); return year === null ? [] : [ year ]; });
      const counts = countYears(years);
      const content: [ number, number ] | undefined = years.length ? [ Math.min(...years), Math.max(...years) ] : undefined;
      const dateLabels = bandGutterLabels({ lo, hi, y: year => mainScale.x(year), selected: written, ranges,
         notable: notableFromCounts(counts), content, eras: eras.flatMap(era => [ era.lo, era.hi ]) })
         .map(label => ({ ...label, x: label.y }));
      const yOf = (year: number) => mainScale.x(year);
      return { visible, dateLabels, yOf, landings, ...bandLayout(visible, [start, end], main, bw) };
   }, [chapters, start, end, store, full, selected, bw]);
   const summary = t('timeline.prophecies.bandAlt', { count: visible.length });
   const gutterText = (tick: { year: number; range?: [ number, number ] }) => tick.range ? formatRange(...tick.range, locale) : axisYear(tick.year, locale);
   const firstChapter = visible[0], last = visible.at(-1);
   const label = full || !firstChapter || !last ? t('timeline.prophecies.bandAll') :
      chapterName(firstChapter.id, store, locale) + '–' + (firstChapter.book === last.book ? last.chapter : chapterName(last.id, store, locale));
   function selectChapter(ch: Chapter, e: React.MouseEvent<SVGElement>) {
      if (gesture.dragged()) return;
      const previous = lastClick.current;
      const same = previous?.chapter === ch.id && previous.prophecy === selected;
      const i = same && selected ? ch.prophecies.indexOf(selected) + 1 : 0;
      const next = store.get(ch.prophecies[i % ch.prophecies.length]);
      const prophecy = next?.kind === 'prophecy' ? next.row : null;
      const nextSelection = prophecy?.id ?? selected;
      lastClick.current = { chapter: ch.id, prophecy: nextSelection };
      if (prophecy) onSelect(prophecy);
      if (!isTouchClick(e) && (!same || nextSelection !== selected) && (ch.writers.length || ch.writersLabel || ch.prophecies.length)) {
         cards.open({ chapter: ch, selected: nextSelection, link: !!prophecy }, markAnchor(e.currentTarget));
      }
   }
   const { card } = cards;
   const chapter = card?.item.chapter;
   const title = t('timeline.prophecies.bandTitle');
   const tableRows = useMemo(() => visible.map(ch => ({
      chapter: chapterName(ch.id, store, locale), written: dateText(ch.written, locale),
   })), [visible, store, locale]);
   /**
    * The zoom buttons (as Main's, final audit I-1): around the selected prophecy's first chapter on screen, else the
    * chapter in the middle of what is on screen (on a phone, the scrolled-to part), which keeps its place. The selection
    * is never touched.
    */
   function zoomButton(factor: number) {
      cards.close();
      const api = chart.api.current;
      const prefer = selected ? visible.flatMap((ch, i) => ch.prophecies.includes(selected) ? [ start + i + 0.5 ] : []) : [];
      const at = zoomAnchor(scale, api?.view() ?? [ 0, W ], prefer, api?.unitPx() ?? 1);
      if (!at) return zoom(factor);
      const size = Math.min(count, Math.max(1, Math.round(span / factor)));
      const left = Math.max(0, Math.min(count - size, Math.round(at.value - at.fraction * size)));
      gesture.zoomTo(size >= count ? null : [ left, left + size ], at);
   }
   const zoomBar = <ZoomBar label={label} onZoomOut={() => zoomButton(1 / 1.6)} onZoomIn={() => zoomButton(1.6)}
      onBack={() => move(start - Math.max(1, span / 2), span)} onForward={() => move(start + Math.max(1, span / 2), span)}
      onAll={() => move(0, count)} allPressed={full} hint={t(coarse ? 'timeline.prophecies.bandHintTouch' : 'timeline.prophecies.bandHint')} keepAll />;
   const actions = useCommittedRef(selectChapter);
   const markNodes = useRef(new Map<string, SVGGElement>());
   const staticLayer = useMemo(() => {
      const bookLabel = (ch: Chapter) => bookName(ch.book, locale) ?? '';
      return <g>
         {columns.map(({ ch, x, width }, i) => <g key={ch.book}>
            <rect x={x} y={24} width={width} height={52} fill={i % 2 ? 'var(--surface)' : 'var(--surface-hover)'} />
            <line x1={x} x2={x} y1={BAND.BY} y2={BAND.FY + BAND.FHT} stroke="var(--line)" />
            {width > textWidth(bookLabel(ch)) + 4 && <text x={x + width / 2} y={69} textAnchor="middle">{bookLabel(ch)}</text>}
         </g>)}
         {marks.map(({ ch, x, width, point }) => {
            if (!point) return null;
            const color = chapterColor(ch.book);
            return <g key={ch.id} data-chapter={ch.id} className={ch.prophecies.length ? 'pf-pick' : undefined}
               ref={el => { if (el) markNodes.current.set(ch.id, el); else markNodes.current.delete(ch.id); }}
               onClick={e => actions.current(ch, e)}>
               <rect x={x} y={BAND.BY} width={Math.max(0.5, width - 1)} height={BAND.BH} fill={color} />
               {width > textWidth(String(ch.chapter)) + 6 && <text className="pf-ch-number" x={x + width / 2}
                  y={BAND.BY + 17} textAnchor="middle">{ch.chapter}</text>}
               <g transform={`translate(${point[0]} ${point[1]})`}>
                  {ch.prophecies.length > 0 && <circle r="7" stroke="var(--gilt)" strokeWidth="2" fill="var(--bg-sunken)" />}
                  <circle r="4" fill={color} stroke="var(--pf-chapter-stroke, var(--line))" />
               </g>
               </g>;
            })}
      </g>;
   }, [columns, marks, locale, actions, drawing]);
   const activeMarks = useMemo(() => selected ? marks.filter(({ ch, point }) => point && ch.prophecies.includes(selected)) : [], [marks, selected]);
   const highlighted = useRef(new Set<SVGGElement>());
   useLayoutEffect(() => {
      const next = new Set<SVGGElement>();
      for (const { ch } of activeMarks) {
         const el = markNodes.current.get(ch.id);
         if (el) { el.style.setProperty('--pf-chapter-stroke', 'var(--select)'); next.add(el); }
      }
      for (const el of highlighted.current) if (!next.has(el)) el.style.removeProperty('--pf-chapter-stroke');
      highlighted.current = next;
   }, [activeMarks, staticLayer]);
   return <section className="pf-well pf-band-well" aria-label={title}>
      <h2>{title}</h2><p>{t('timeline.prophecies.bandDescription')}</p>
      {!narrow && <>{zoomBar}<small>{t(coarse ? 'timeline.prophecies.bandNoteTouch' : 'timeline.prophecies.bandNote')}</small></>}
      <ChartScroll ref={chart.api} width={W} label={title} scale={scale} window={window}
         hostProps={{ className: 'pf-drawing pf-band' }}>
         <svg viewBox={`0 0 ${W} ${BAND.H}`} role="img" aria-label={summary} {...pointer}>
            <g pointerEvents="none">
         {dateLabels.map(tick => <g key={tick.year} data-kind={tick.kind}>
            {/* A range (a "between" date, or selected years a line apart) is a light band, never one exact year. */}
            {tick.range && <rect x={BAND.GUTTER} width={bw} y={BAND.FY + (yOf(tick.range[0]) ?? tick.x)}
               height={Math.max(1, (yOf(tick.range[1]) ?? tick.x) - (yOf(tick.range[0]) ?? tick.x))} fill="var(--select)" opacity={0.12} />}
            {tick.labelY !== undefined && <path className="pf-band-leader" d={`M${BAND.GUTTER - 8} ${BAND.FY + tick.labelY}L${BAND.GUTTER} ${BAND.FY + tick.x}`}
               stroke="var(--select)" fill="none" />}
            <text className="pf-band-date" x={BAND.GUTTER - 10} y={BAND.FY + (tick.labelY ?? tick.x) + 4} textAnchor="end"
               fontWeight={tick.kind === 'selected' || tick.kind === 'range' ? 700 : undefined}>{gutterText(tick)}</text>
            <path d={`M${BAND.GUTTER} ${BAND.FY + tick.x}h${bw}`} stroke={tick.kind === 'selected' ? 'var(--select)' : 'var(--line)'}
               strokeDasharray={tick.kind === 'range' ? '3 3' : undefined} /></g>)}
               {landings.map(year => { const at = yOf(year); return at !== null && <path key={year} className="pf-band-landing"
                  d={`M${BAND.GUTTER} ${BAND.FY + at}h${bw}`} stroke="var(--gilt)" opacity={0.6} />; })}
            </g>
            <WindowTrack width={W} start={BAND.GUTTER} end={BAND.GUTTER + bw}>
               {staticLayer}
               <g pointerEvents="none">{activeMarks.map(({ ch, x }) =>
                  <path key={ch.id} d={`M${x - 4} 12h8l-4 7Z`} fill="var(--select)" />)}</g>
            </WindowTrack>
         </svg>
         {/* Scroll mode: the gutter's years stay at the left edge while the band scrolls (design 4.2). */}
         <div className="tl-lane-labels">{dateLabels.map(tick => <span key={tick.year} className="tl-lane-label" aria-hidden="true"
            style={laneLabelStyle(BAND.FY + (tick.labelY ?? tick.x) - 8, W)}>{gutterText(tick)}</span>)}</div>
         {card && chapter && <ChartCard anchor={card.anchor} name={chapterName(chapter.id, store, locale)}
            dialog={cards.dialog} onClose={cards.close} detailsAbove details={card.item.link ? 'prophecy-selection-details' : undefined}>
            <strong>{chapterName(chapter.id, store, locale)}</strong>
            <span>{chapter.writers.length ? chapter.writers.map((id, i) => <Fragment key={id}>
               {i > 0 && ', '}<WriterName id={id} store={store} />
            </Fragment>) : txt(chapter.writersLabel, locale)}</span>
            {chapter.prophecies.map(id => {
               const p = store.get(id);
               return p?.kind === 'prophecy' && <span key={id}>{txt(p.row.title, locale)}</span>;
            })}
            <ReviewMark review={chapter.review} /><UnverifiedLinksNote count={chapter.unverifiedLinks} />
         </ChartCard>}
      </ChartScroll>
      {narrow && zoomBar}
      {/* The gilt lines are landings, not writing years: said once a prophecy draws them (design re-review N-2). */}
      <p className="caption">{t('timeline.prophecies.bandCaption')}{landings.length > 0 && ' ' + t('timeline.prophecies.bandLandings')}</p>
      <ChartTable caption={summary} columns={[{ key: 'chapter', label: t('timeline.prophecies.chapter') },
         { key: 'written', label: t('timeline.entry.written') }]} rows={tableRows} />
   </section>;
}
