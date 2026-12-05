import { useRef, useState } from 'react';
import { useAsyncData } from '../../../hooks/useAsyncData';
import { bookName, useLocale, useT } from '../../../i18n';
import type { Chapter, Prophecy } from '../../../timeline/contract';
import type { TimelineStore } from '../../../timeline/data/store';
import { chapterColor } from '../../../timeline/format/colors';
import { whenBounds } from '../../../timeline/format/dates';
import { chapterName } from '../../../timeline/format/entries';
import { txt } from '../../../timeline/format/text';
import { textWidth } from '../../../timeline/scale/packing';
import { createTimeScale } from '../../../timeline/scale/timeScale';
import { ChartTable } from '../../../timeline/ui/ChartTable';
import { HoverCard, useHoverCard } from '../../../timeline/ui/HoverCard';
import { ReviewMark } from '../../../timeline/ui/ReviewMark';
import { UnverifiedLinksNote } from '../../../timeline/ui/UnverifiedLinksNote';
import { useDragPan, useTimeChartWheel } from '../../../timeline/ui/wheel';
import { ZoomBar } from '../../../timeline/ui/ZoomBar';
import { BAND, bandDateWindow, bandLayout, type ChartWindow } from './fanLayout';
import { axisYear, dateText } from './prophecyText';

function WriterNames({ chapter, store }: { chapter: Chapter; store: TimelineStore }) {
   const locale = useLocale();
   const peopleLoaded = store.has('people.json');
   const { data } = useAsyncData(() => Promise.all(chapter.writers.map(id => store.resolve(id))),
      [chapter.writers, store, peopleLoaded]);
   const names = data?.flatMap(person => person?.kind === 'person' ? [txt(person.row.name, locale)] : []);
   return <span>{names?.join(', ') || txt(chapter.writersLabel, locale)}</span>;
}

export function CanonBand({ store, selected, onSelect }: {
   store: TimelineStore; selected: string | null; onSelect(p: Prophecy): void;
}): React.ReactElement {
   const t = useT(), locale = useLocale();
   const chapters = store.chapters(), count = chapters.length;
   const [position, setPosition] = useState<ChartWindow>([0, count]);
   const span = Math.round(position[1] - position[0]), full = span >= count;
   const start = Math.round(position[0]), end = start + span;
   const window: ChartWindow = [start, end];
   const drawing = useRef<HTMLDivElement>(null), hover = useHoverCard<Chapter>();
   const lastClick = useRef<{ chapter: string; prophecy: string } | null>(null);
   function move(a: number, size: number) {
      hover.leave();
      const left = Math.max(0, Math.min(count - size, a));
      setPosition([left, left + size]);
   }
   function zoom(factor: number, fraction = 0.5) {
      const size = Math.min(count, Math.max(1, Math.round(span / factor)));
      move(start + (span - size) * fraction, size);
   }
   useTimeChartWheel(drawing, (factor, x) => zoom(factor, Math.min(1, Math.max(0, (x * BAND.W - BAND.GUTTER) / BAND.BW))));
   const drag = useDragPan(drawing, { enabled: !full, onPan: dx => move(position[0] - dx * span * BAND.W / BAND.BW, span) });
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
   const { columns, marks } = bandLayout(visible, window, main);
   const ticks = mainScale.ticks(40, locale);
   const dateLabels = domain ? [{ year: domain[0], x: 0 }, ...ticks.filter(tick => tick.x >= 40 && tick.x <= BAND.FHT - 40),
      { year: domain[1], x: BAND.FHT }] : ticks;
   const summary = t('timeline.prophecies.bandAlt', { count: visible.length });
   const bookLabel = (ch: Chapter) => bookName(ch.book, locale) ?? '';
   const firstChapter = visible[0], last = visible.at(-1);
   const label = full || !firstChapter || !last ? t('timeline.prophecies.bandAll') :
      chapterName(firstChapter.id, store, locale) + '–' + (firstChapter.book === last.book ? last.chapter : chapterName(last.id, store, locale));
   function selectChapter(ch: Chapter) {
      hover.click();
      if (drag.dragged() || !ch.prophecies.length) return;
      const previous = lastClick.current;
      const i = previous?.chapter === ch.id && previous.prophecy === selected ? ch.prophecies.indexOf(selected) + 1 : 0;
      const next = store.get(ch.prophecies[i % ch.prophecies.length]);
      if (next?.kind === 'prophecy') {
         lastClick.current = { chapter: ch.id, prophecy: next.row.id };
         onSelect(next.row);
      }
   }
   const hovered = hover.card?.item;
   return <section className="pf-well" aria-label={t('timeline.prophecies.bandTitle')}>
      <h2>{t('timeline.prophecies.bandTitle')}</h2><p>{t('timeline.prophecies.bandDescription')}</p>
      <ZoomBar label={label} onZoomOut={() => zoom(1 / 1.6)} onZoomIn={() => zoom(1.6)}
         onBack={() => move(start - Math.max(1, span / 2), span)} onForward={() => move(start + Math.max(1, span / 2), span)}
         onAll={() => move(0, count)} allPressed={full} hint={t('timeline.prophecies.bandHint')} />
      <small>{t('timeline.prophecies.bandNote')}</small>
      <div className="pf-drawing pf-band" ref={drawing} onPointerLeave={hover.leave}>
         <svg viewBox={`0 0 ${BAND.W} ${BAND.H}`} role="img" aria-label={summary}>
            {dateLabels.map(tick => <g key={tick.year}>
               <text x={BAND.GUTTER - 10} y={BAND.FY + tick.x + 4} textAnchor="end">{axisYear(tick.year, locale)}</text>
               <path d={`M${BAND.GUTTER} ${BAND.FY + tick.x}h${BAND.BW}`} stroke="var(--line)" /></g>)}
            {columns.map(({ ch, x, width }, i) => <g key={ch.book}>
               <rect x={x} y={24} width={width} height={52} fill={i % 2 ? 'var(--surface)' : 'var(--surface-hover)'} />
               <line x1={x} x2={x} y1={BAND.BY} y2={BAND.FY + BAND.FHT} stroke="var(--line)" />
               {width > textWidth(bookLabel(ch)) + 4 && <text x={x + width / 2} y={69} textAnchor="middle">{bookLabel(ch)}</text>}
            </g>)}
            {marks.map(({ ch, x, width, point }) => {
               if (!point) return null;
               const active = selected !== null && ch.prophecies.includes(selected);
               const color = chapterColor(ch.book);
               return <g key={ch.id} data-chapter={ch.id} className={ch.prophecies.length ? 'pf-pick' : undefined}
                  onClick={() => selectChapter(ch)} onPointerLeave={hover.leave} onPointerEnter={e => {
                     if (e.buttons) return;
                     const box = drawing.current!.getBoundingClientRect();
                     hover.enter(ch, e.clientX - box.left, e.clientY - box.top);
                  }}>
                  <rect x={x} y={BAND.BY} width={Math.max(0.5, width - 1)} height={BAND.BH} fill={color} />
                  {width > textWidth(String(ch.chapter)) + 6 && <text className="pf-ch-number" x={x + width / 2}
                     y={BAND.BY + 17} textAnchor="middle">{ch.chapter}</text>}
                  {active && <path d={`M${x - 4} 12h8l-4 7Z`} fill="var(--select)" />}
                  <g transform={`translate(${point[0]} ${point[1]})`}>
                     {ch.prophecies.length > 0 && <circle r="7" stroke="var(--gilt)" strokeWidth="2" fill="var(--bg-sunken)" />}
                     <circle r="4" fill={color} stroke={active ? 'var(--select)' : 'var(--line)'} />
                  </g>
               </g>;
            })}
         </svg>
         {hover.card && hovered && <HoverCard {...hover.card} viewWidth={drawing.current!.clientWidth} viewHeight={drawing.current!.clientHeight}>
            <strong>{chapterName(hovered.id, store, locale)}</strong><span>{dateText(hovered.written, locale)}</span>
            <WriterNames chapter={hovered} store={store} />
            {hovered.prophecies.map(id => {
               const p = store.get(id);
               return p?.kind === 'prophecy' && <span key={id}>{txt(p.row.title, locale)}</span>;
            })}
            <ReviewMark review={hovered.review} /><UnverifiedLinksNote count={hovered.unverifiedLinks} />
            {hovered.prophecies.length > 0 && <small>{t('timeline.prophecies.bandHover')}</small>}
         </HoverCard>}
      </div>
      <p className="caption">{t('timeline.prophecies.bandCaption')}</p>
      <ChartTable caption={summary} columns={[{ key: 'chapter', label: t('timeline.prophecies.chapter') },
         { key: 'written', label: t('timeline.entry.written') }]} rows={visible.map(ch => ({
         chapter: chapterName(ch.id, store, locale), written: dateText(ch.written, locale),
      }))} />
   </section>;
}
