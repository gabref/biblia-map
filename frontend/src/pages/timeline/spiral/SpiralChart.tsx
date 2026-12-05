import { useMemo, useRef, useState } from 'react';
import { bookName, translate, useLocale, useT, type Locale } from '../../../i18n';
import type { Chapter, Person } from '../../../timeline/contract';
import type { TimelineStore } from '../../../timeline/data/store';
import { chapterColor, paletteVar } from '../../../timeline/format/colors';
import { formatDated } from '../../../timeline/format/dates';
import { chapterName } from '../../../timeline/format/entries';
import { txt } from '../../../timeline/format/text';
import { createLabelBoxes, textWidth } from '../../../timeline/scale/packing';
import { HoverCard } from '../../../timeline/ui/HoverCard';
import { UnverifiedLinksNote } from '../../../timeline/ui/UnverifiedLinksNote';
import { ReviewMark } from '../../../timeline/ui/ReviewMark';
import { useTimeChartWheel } from '../../../timeline/ui/wheel';
import { setViewParams } from '../../../timeline/urlState';
import { sectionLegend } from '../../../timeline/ui/DotLegend';
import { chapterWriter, personDates, prophecyName, writtenDate } from './SpiralPanels';
import { SPIRAL, chapterFulfilments, referenceChords, spiralArc, spiralPoint, type SpiralEra, type SpiralLayout } from './spiralGeometry';

export const LABELS = ['books', 'events', 'people', 'eras', 'years'] as const;
export type Label = typeof LABELS[number];
type Hit = Chapter | Person;

const zones = [
   { start: 0, end: 1 }, { start: 1, end: 1.03, band: '--zone-gap', dash: '2 4' },
   { start: 1.03, end: 1.11, band: '--zone-modern' }, { start: 1.11, end: 1.17, band: '--zone-gap', dash: '1 4' },
].map(z => ({ ...z, guide: spiralArc(z.start, z.end), path: z.band && spiralArc(z.start, z.end, 4) }));

function chartLabels(layout: SpiralLayout, labels: Set<Label>, locale: Locale, chords: ReturnType<typeof referenceChords>) {
   const boxes = createLabelBoxes();
   for (const { label: [x, y] } of chords) boxes.fits(x - 9, y - 9, 18, 18);
   const placed: Array<{ text: string; x: number; y: number; fill: string }> = [];
   function place(t: number, offset: number, text: string, fill = 'var(--ink-2)') {
      const [x, y] = spiralPoint(t, offset), width = textWidth(text, 12);
      const left = x - width / 2;
      if (left > 28 && left + width < SPIRAL.W - 28 && y > 32 && y < SPIRAL.H - 32 && boxes.fits(left, y - 11, width, 15, 2)) {
         placed.push({ x, y, text, fill });
      }
   }
   if (labels.has('books')) for (const { book, t } of layout.books) place(t, 35, bookName(book, locale) ?? String(book), chapterColor(book));
   if (labels.has('events')) for (const { event, year } of layout.events) {
      if (event.importance === 'major') place(layout.time(year), -12, txt(event.short ?? event.title, locale));
   }
   if (labels.has('eras')) for (const era of layout.eras) {
      place((layout.time(era.lo) + layout.time(era.hi)) / 2, -32, txt(era.event.short ?? era.event.title, locale));
   }
   if (labels.has('years')) {
      const ticks = [...layout.scale.ticks(12, locale).map(t => t.year), 1914, 2000];
      for (const year of ticks) place(layout.time(year), -9, formatDated({ lo: year, hi: year, q: 'exact', p: 'year' }, locale));
   }
   place(1.015, 28, translate(locale, 'timeline.zone.gap'));
   place(1.07, 30, translate(locale, 'timeline.zone.modern'));
   place(1.15, 30, translate(locale, 'timeline.zone.future'));
   return placed;
}

function Legend(): React.ReactElement {
   const t = useT();
   return <div className="tl-legend spiral-legend">
      {(['chapter', 'composed', 'book'] as const).map(kind => <span key={kind}><i data-mark={kind} />{t(`timeline.writtenFrom.${kind}`)}</span>)}
      {sectionLegend(t).map(item => <span key={item.label}><i style={{ background: item.color }} />{item.label}</span>)}
      <span><i style={{ background: chapterColor(1) }} /><i style={{ background: chapterColor(2) }} />{t('timeline.legend.sections')}</span>
      <span><i data-shape="diamond" />{t('timeline.spiral.legend.event')}</span>
      <span><i data-shape="bar" style={{ background: 'var(--gilt)' }} />{t('timeline.spiral.legend.fulfilment')}</span>
      <span><i data-shape="bar" />{t('timeline.spiral.legend.person')}</span>
   </div>;
}

export function SpiralChart({ store, layout, labels, era, chapter, summary, onHover, pinnedPerson, onPerson }: {
   store: TimelineStore; layout: SpiralLayout; labels: Set<Label>; era?: SpiralEra; chapter?: Chapter; summary: string;
   onHover(chapter: Chapter | undefined): void; pinnedPerson: string | null; onPerson(id: string | null): void;
}): React.ReactElement {
   const t = useT(), locale = useLocale();
   const container = useRef<HTMLDivElement>(null);
   const [zoom, setZoom] = useState(1);
   const [card, setCard] = useState<{ item: Hit; x: number; y: number } | null>(null);
   const dismissed = useRef<Hit | null>(null);
   const chords = useMemo(() => referenceChords(layout, chapter), [layout, chapter]);
   const fulfilments = useMemo(() => chapterFulfilments(layout, store, chapter), [layout, store, chapter]);
   const labelsToDraw = useMemo(() => chartLabels(layout, labels, locale, chords), [layout, labels, locale, chords]);
   const bands = useMemo(() => layout.eras.map(e => spiralArc(layout.time(e.lo), layout.time(e.hi), 4)), [layout]);
   const position = chapter && layout.positions.get(chapter.id);
   const visiblePerson = labels.has('people') && card && 'born' in card.item ? card.item.id : pinnedPerson;

   function hover(item: Hit | null, clientX: number, clientY: number) {
      if (item && dismissed.current === item) return;
      dismissed.current = null;
      onHover(item && 'chapter' in item ? item : undefined);
      if (!item) { setCard(null); return; }
      const rect = container.current!.getBoundingClientRect();
      setCard(previous => previous?.item === item ? previous : { item, x: clientX - rect.left, y: clientY - rect.top });
   }

   useTimeChartWheel(container, factor => {
      // Keep even the outermost future zone in the fixed viewBox.
      setZoom(z => Math.max(0.65, Math.min(1.07, z * factor)));
      hover(null, 0, 0);
   });
   function hit(svg: SVGSVGElement, clientX: number, clientY: number): Chapter | null {
      const rect = svg.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      const x = (clientX - rect.left) * SPIRAL.W / rect.width;
      const y = (clientY - rect.top) * SPIRAL.H / rect.height;
      return layout.grid.nearest((x - SPIRAL.CX) / zoom + SPIRAL.CX, (y - SPIRAL.CY) / zoom + SPIRAL.CY, 4.5);
   }
   function pickPerson(target: EventTarget): Person | null {
      const id = (target as Element).closest('[data-person]')?.getAttribute('data-person');
      const entry = id && store.get(id);
      return entry && entry.kind === 'person' ? entry.row : null;
   }
   const visibleCard = card && ('chapter' in card.item || labels.has('people')) ? card : null;
   return <div className="spiral-well">
      <div className="spiral-drawing" ref={container}>
         <svg viewBox={`0 0 ${SPIRAL.W} ${SPIRAL.H}`} role="img" aria-label={summary}
            onPointerMove={e => hover(hit(e.currentTarget, e.clientX, e.clientY) ?? pickPerson(e.target), e.clientX, e.clientY)}
            onPointerLeave={() => hover(null, 0, 0)}
            onClick={e => {
               const mark = hit(e.currentTarget, e.clientX, e.clientY), person = pickPerson(e.target);
               if (mark) setViewParams({ pin: mark.id });
               else if (person) onPerson(person.id === pinnedPerson ? null : person.id);
               else {
                  const id = (e.target as Element).closest('[data-era]')?.getAttribute('data-era');
                  if (id) setViewParams({ era: id });
               }
               dismissed.current = mark ?? person;
               onHover(undefined);
               setCard(null);
            }}>
            <g transform={`translate(${SPIRAL.CX} ${SPIRAL.CY}) scale(${zoom}) translate(${-SPIRAL.CX} ${-SPIRAL.CY})`}>
               {zones.map(z => z.path && <path key={z.start} d={z.path} fill="none" stroke={`var(${z.band})`} strokeWidth={44} />)}
               {layout.eras.map((e, i) => <path key={e.event.id} data-era={e.event.id} d={bands[i]} fill="none" strokeWidth={84}
                  stroke={e === era ? 'var(--select)' : 'var(--ink-3)'} strokeOpacity={e === era ? 0.2 : i % 2 ? 0.11 : 0.05} />)}
               <g fill="none" stroke="var(--ink-3)" pointerEvents="none">{zones.map(z => <path key={z.start} d={z.guide} strokeDasharray={z.dash} />)}</g>
               {labels.has('people') && layout.arcs.map(({ person, d, edges }) => <g key={person.id} data-person={person.id} data-pinned={pinnedPerson === person.id}
                  fill="none" stroke={pinnedPerson === person.id ? 'var(--select)' : visiblePerson === person.id ? paletteVar(person.color) : 'var(--ink-2)'}
                  onPointerEnter={e => hover(person, e.clientX, e.clientY)} onPointerLeave={() => hover(null, 0, 0)}>
                  <path d={d} stroke="transparent" strokeWidth={7} pointerEvents="stroke" />
                  <g pointerEvents="none" strokeWidth={visiblePerson === person.id ? 3 : 1.7}><path d={d} />
                     {edges.map((edge, i) => <path key={i} d={edge.d} opacity={edge.opacity} />)}</g>
               </g>)}
               <g pointerEvents="none">
                  {labels.has('events') && layout.events.map(({ event, point: [x, y] }) => <path key={event.id}
                     d={`M${x},${y - 4}l4,4 -4,4 -4,-4z`} fill={paletteVar(event.color)} />)}
                  {[...fulfilments].map(time => <path key={time} data-fulfilment-mark="" d={`M${spiralPoint(time, -6)}L${spiralPoint(time, 6)}`} stroke="var(--gilt)" strokeWidth={3} />)}
                  {[...layout.paths].map(([color, d]) => <path key={color} data-chapter-marks="" d={d} fill={color} />)}
                  {labelsToDraw.map(({ x, y, text, fill }, i) => <text key={i} x={x} y={y} textAnchor="middle" fill={fill}>{text}</text>)}
                  {position && <circle cx={position[0]} cy={position[1]} r={6} fill="none" stroke="var(--select)" strokeWidth={2} />}
                  {chords.map(({ n, path, forward, end, label }) => <g key={n}>
                     <path d={path} stroke="var(--ink-2)" strokeWidth={1.8} fill="none" strokeDasharray={forward ? '5 3' : undefined} />
                     {end !== label && <path d={`M${end}L${label}`} stroke="var(--ink-2)" />}
                     <circle cx={label[0]} cy={label[1]} r={7} fill="var(--surface)" stroke="var(--ink-2)" />
                     <text x={label[0]} y={label[1] + 4} textAnchor="middle" fill="var(--ink)">{n}</text>
                  </g>)}
               </g>
            </g>
         </svg>
         {visibleCard && <HoverCard x={visibleCard.x} y={visibleCard.y} viewWidth={container.current?.clientWidth ?? 0} viewHeight={container.current?.clientHeight ?? 0}>
            {'chapter' in visibleCard.item ? <>
               <strong>{chapterName(visibleCard.item.id, store, locale)}</strong>
               <div>{t('timeline.spiral.writtenOn', { date: writtenDate(visibleCard.item, locale) })}</div>
               <div>{t('timeline.entry.writer')} · {chapterWriter(visibleCard.item, store, locale)}</div>
               {visibleCard.item.prophecies.map((id, i) => <div key={id}>{prophecyName(id, i, store, locale)}</div>)}
            </> : <><strong>{txt(visibleCard.item.name, locale)}</strong><div>{personDates(visibleCard.item, locale)}</div></>}
            <ReviewMark review={visibleCard.item.review} /><UnverifiedLinksNote count={visibleCard.item.unverifiedLinks} />
         </HoverCard>}
      </div>
      <Legend />
   </div>;
}
