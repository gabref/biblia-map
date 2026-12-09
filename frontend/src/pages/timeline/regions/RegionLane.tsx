import { WindowTrack, windowClip } from '../../../timeline/ui/WindowTrack';
import { memo, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { ChevronRight } from 'lucide-react';
import { cx } from '../../../lib/cx';
import { useLocale, useT } from '../../../i18n';
import type { Chapter, TimelineEvent } from '../../../timeline/contract';
import type { TimelineStore } from '../../../timeline/data/store';
import { chapterColor, paletteVar } from '../../../timeline/format/colors';
import { edgeKnown } from '../../../timeline/format/dates';
import { chapterName } from '../../../timeline/format/entries';
import { txt } from '../../../timeline/format/text';
import { textWidth } from '../../../timeline/scale/packing';
import type { Tick, TimeScale } from '../../../timeline/scale/timeScale';
import { laneLabelStyle } from '../../../timeline/ui/ChartScroll';
import { HoverCard, useHoverCard } from '../../../timeline/ui/HoverCard';
import { LifeBar } from '../../../timeline/ui/LifeBar';
import { useCommittedRef } from '../../../timeline/ui/useCommittedRef';
import { ReviewMark } from '../../../timeline/ui/ReviewMark';
import { UnverifiedLinksNote } from '../../../timeline/ui/UnverifiedLinksNote';
import { regionDate } from './regionDates';
import { barShape, chapterDotSize, GUTTER, stripIntensity, VIEW_WIDTH, type FamilyLayout } from './regionsLayout';

interface Props {
   family: FamilyLayout; scale: TimeScale; store: TimelineStore; span: number;
   selected: string | null; onSelect(id: string): void; onToggle(id: string): void;
   /** Scroll mode (under 900px): lane names and their toggles are sticky HTML labels, event taps open the sheet. */
   narrow: boolean;
   touch: boolean;
   /** Event marks picked by a tap (narrow, or a touch at any width): one, or every event whose hit area holds the tap. */
   onEvents(ids: string[]): void;
   /** A chapter dot picked by a tap (narrow, or a touch at any width): the sheet names the chapter and its writers (R-3). */
   onChapter(id: string): void;
   /** The shared year axis (`regionTicks`), the same for every lane and the cursor strip. */
   ticks: readonly Tick[];
}

/** Screen px around a tap that count as touching a diamond: half of a 44px target. */
const TAP_RADIUS = 22;

// The shared entrance-animation hook stops observing at the first intersection.
// Lanes must also unmount when they leave the margin and retain their measured height.
function useLaneVisibility() {
   const ref = useRef<HTMLDivElement>(null);
   const lastHeight = useRef(0);
   const [ visible, setVisible ] = useState(typeof IntersectionObserver === 'undefined');
   useEffect(() => {
      if (!ref.current || typeof IntersectionObserver === 'undefined') return;
      const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { rootMargin: '600px 0px' });
      observer.observe(ref.current);
      return () => observer.disconnect();
   }, []);
   useLayoutEffect(() => {
      const el = ref.current;
      if (!visible || !el) return;
      const measure = () => { lastHeight.current = el.getBoundingClientRect().height; };
      measure();
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      return () => observer.disconnect();
   }, [visible]);
   return { ref, visible, lastHeight };
}

function ChapterHint({ chapter, store }: { chapter: Chapter; store: TimelineStore }): React.ReactElement {
   const locale = useLocale();
   const writers = chapter.writers.flatMap(id => {
      const entry = store.get(id);
      return entry?.kind === 'person' ? [ txt(entry.row.name, locale) ] : [];
   });
   return <><strong>{chapterName(chapter.id, store, locale)}</strong>
      <div>{regionDate(chapter.written, locale)}</div>
      <div>{txt(chapter.writersLabel, locale) || writers.join(', ')}</div>
      <ReviewMark review={chapter.review} /><UnverifiedLinksNote count={chapter.unverifiedLinks} />
   </>;
}

export const RegionLane = memo(function RegionLane(props: Props): React.ReactElement {
   const { family } = props;
   const { ref, visible, lastHeight } = useLaneVisibility();
   // The narrow scroller uses the natural SVG width, so its height is known
   // before IntersectionObserver mounts the drawing.
   const placeholderHeight = props.narrow ? family.height : lastHeight.current || (family.rows[0].strip ? (props.touch ? 44 : 36) : 120);
   return <div ref={ref} className="regions-lane" style={visible ? undefined : { height: placeholderHeight }}>
      {visible && <LaneDrawing {...props} />}
   </div>;
});

function LaneDrawing({ family, scale, store, span, selected, onSelect, onToggle, narrow, touch, onEvents, onChapter, ticks: axisTicks }: Props): React.ReactElement {
   const t = useT(), locale = useLocale();
   const ref = useRef<HTMLDivElement>(null);
   const tooltipId = useId();
   const hover = useHoverCard<{ body: React.ReactNode; eventId?: string }>();
   const { card } = hover;
   const { height, rows } = family;
   const region = txt(family.region.name, locale);
   const dots = chapterDotSize(span);
   function show(e: PointerEvent<SVGElement>, body: React.ReactNode) {
      if (e.buttons) return;
      const rect = ref.current!.getBoundingClientRect();
      hover.enter({ body }, e.clientX - rect.left, e.clientY - rect.top, e.pointerType);
   }
   function showEvent(event: TimelineEvent, x: number, y: number, pointerType?: string) {
      const body = <><strong>{txt(event.title, locale)}</strong><div>{regionDate(event.when, locale)}</div>
         <ReviewMark review={event.review} /><UnverifiedLinksNote count={event.unverifiedLinks} /></>;
      hover.enter({ body, eventId: event.id }, x / VIEW_WIDTH * ref.current!.clientWidth, y / height * ref.current!.clientHeight, pointerType);
   }
   // The pointer that pressed an event mark: a touch must not open the card through focus or click (1.6).
   const pressed = useRef<string | null>(null);
   /**
    * The events a tap touches, by distance to their diamonds (design 1.2): every event whose hit area holds the tap or
    * whose diamond is within TAP_RADIUS px. Two or more diamonds that close open the list; otherwise the nearest wins.
    */
   function eventsAt(e: MouseEvent, id: string): string[] {
      if (!e.detail) return [ id ];
      const box = ref.current!.querySelector('svg')!.getBoundingClientRect();
      const sx = (box.width || VIEW_WIDTH) / VIEW_WIDTH, sy = (box.height || height) / height;
      const held = new Set([...ref.current!.querySelectorAll<HTMLElement>('.regions-event-hit')].filter(el => {
         const r = el.getBoundingClientRect();
         return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      }).map(el => el.dataset.event!)).add(id);
      const ranked = rows.flatMap(row => row.events).map(({ event, x, y }) => ({ id: event.id,
         d: Math.hypot(box.left + x * sx - e.clientX, box.top + y * sy - e.clientY) }))
         .filter(m => held.has(m.id) || m.d <= TAP_RADIUS).sort((a, b) => a.d - b.d);
      const close = ranked.filter(m => m.d <= TAP_RADIUS);
      return close.length > 1 ? close.map(m => m.id) : [ ranked[0].id ];
   }
   function kingsLabel(row: FamilyLayout['rows'][number]) {
      const offices = [...new Set(row.kings.map(king => king.period.of!))];
      return offices.map(id => {
         if (id === 'kingdom-of-judah') return t('timeline.regions.kingsOfJudah');
         if (id === 'kingdom-of-israel') return t('timeline.regions.kingsOfIsrael');
         const group = store.get(id);
         return group?.kind === 'group' ? t('timeline.regions.kingsOf', { name: txt(group.row.name, locale) }) : '';
      }).join(' · ');
   }
   function pick(e: MouseEvent, id?: string) {
      e.stopPropagation();
      hover.click();
      if (id) onSelect(id);
   }
   // A tap names the chapter in the sheet; the writer is one row away. A mouse click keeps selecting the writer.
   function chapterAt(e: MouseEvent, chapter: Chapter): Chapter {
      if (!e.detail) return chapter;
      const box = ref.current!.querySelector('svg')!.getBoundingClientRect();
      const sx = (box.width || VIEW_WIDTH) / VIEW_WIDTH, sy = (box.height || height) / height;
      let best = chapter, bestD = Infinity;
      for (const { chapter: c, x, y } of rows.flatMap(row => row.chapters)) {
         const d = Math.hypot(box.left + x * sx - e.clientX, box.top + y * sy - e.clientY);
         if (d <= TAP_RADIUS && d < bestD) { best = c; bestD = d; }
      }
      return best;
   }
   function tapChapter(e: MouseEvent, chapter: Chapter) {
      if (narrow || touch) { e.stopPropagation(); hover.click(); onChapter(chapterAt(e, chapter).id); }
      else pick(e, chapter.writers.includes(selected ?? '') ? selected! : chapter.writers[0]);
   }
   const actions = useCommittedRef({ pick, tapChapter, show, onToggle, click: hover.click, leave: hover.leave });
   // Gridlines only where a major tick is labelled (R-1); the selected year's line is the selection colour.
   const ticks = useMemo(() => axisTicks.filter(tick => tick.label && !tick.minor), [axisTicks]);
   const drawing = useMemo(() =>
      <svg className="regions-drawing" viewBox={`0 0 ${VIEW_WIDTH} ${height}`} role="img"
         aria-label={t('timeline.regions.laneLabel', { region, people: family.people, events: family.events })}>
         {rows.map(row => <rect key={row.lane.region.id} x={0} y={row.y} width={VIEW_WIDTH} height={row.height - 1} fill="var(--surface-hover)" />)}
         {rows.map(row => {
            const { lane, strip, y, kings } = row;
            const left = lane.region.parent ? 34 : 22;
            return <g key={lane.region.id}>
               <text className="regions-lane-name" x={left} y={y + 16} fontWeight={lane.region.parent ? 500 : 700}>{txt(lane.region.name, locale)}</text>
               {strip && <text x={left} y={y + 30} className="regions-hit"
                  onClick={e => { e.stopPropagation(); actions.current.click(); actions.current.onToggle(lane.region.id); }}>
                  {t('timeline.regions.stripSummary', { people: strip.people, events: strip.events })}
               </text>}
               {!!kings.length && <text x={GUTTER - 8} y={kings[0].y + 4} textAnchor="end">
                  {kingsLabel(row)}
               </text>}
            </g>;
         })}
         <WindowTrack width={VIEW_WIDTH} start={GUTTER} end={scale.mainEnd}>
         {ticks.map(tick => <g key={tick.zone + tick.year} pointerEvents="none">
            <line x1={tick.x} x2={tick.x} y1={family.top ? 0 : family.header - 4} y2={height}
               stroke={tick.kind === 'selected' ? 'var(--select)' : 'var(--viz-grid)'} strokeOpacity={tick.kind === 'selected' ? 0.55 : 1} />
         </g>)}
         {rows.map(row => {
            const { lane, strip } = row, name = txt(lane.region.name, locale);
            return <g key={lane.region.id}>
               {strip && <g onClick={e => { e.stopPropagation(); actions.current.click(); actions.current.onToggle(lane.region.id); }} className="regions-hit">
                  <rect x={GUTTER} y={row.y + 6} width={scale.mainEnd - GUTTER} height={22} fill="transparent" />
                  {strip.cells.map(cell => {
                     const intensity = stripIntensity(cell.people.length, cell.events.length, cell.chapters);
                     return intensity !== null && <rect key={cell.x} x={cell.x} y={row.y + 6} height={22}
                        width={Math.min(8, scale.mainEnd - cell.x) - 0.5} fill="var(--accent)" fillOpacity={intensity}
                        onPointerEnter={e => actions.current.show(e, <><strong>{name}</strong><div>{t('timeline.regions.stripSummary', { people: cell.people.length, events: cell.events.length })}</div>
                           {cell.chapters > 0 && <div>{t('timeline.regions.chaptersWritten')} · {cell.chapters}</div>}
                           {cell.people.map(p => txt(p.name, locale)).concat(cell.events.map(ev => txt(ev.title, locale))).join(', ')}</>)}
                        onPointerLeave={() => actions.current.leave()} />;
                  })}
                  {strip.underlines.map(({ x1, x2 }, i) => <rect key={i} x={x1} y={row.y + 25} width={Math.max(2, x2 - x1)} height={3} fill="var(--select)" pointerEvents="none" />)}
               </g>}
               {row.groups.map(({ group, x1, x2, y, label }) => {
                  const color = group.scope === 'world' ? 'var(--canon-revelation)' : 'var(--canon-history)';
                  return <g key={group.id}><title>{txt(group.name, locale)} · {regionDate(group.when, locale)}</title>
                     <rect x={x1} y={y} width={Math.max(1, x2 - x1)} height={15} fill={color} fillOpacity={0.16} stroke={color} strokeWidth={0.6} />
                     {label && <text x={x1 + 4} y={y + 11}>{label}</text>}</g>;
               })}
               {row.books.map(b => <text key={b.book} x={b.x} y={b.y} textAnchor="middle" fill={chapterColor(b.book)}>{b.name}</text>)}
               {row.chapters.map(({ chapter, x, y }) => <g key={chapter.id} className="regions-hit"
                  onClick={e => actions.current.tapChapter(e, chapter)}
                  onPointerEnter={e => actions.current.show(e, <ChapterHint chapter={chapter} store={store} />)} onPointerLeave={() => actions.current.leave()}>
                  <circle cx={x} cy={y} r={narrow || touch ? TAP_RADIUS * family.eventRowHeight / 13 : Math.max(4, dots.r + 2)} fill="transparent" />
                  <circle cx={x} cy={y} r={dots.r} fill={chapterColor(chapter.book)}
                     stroke={chapter.writers.includes(selected ?? '') ? 'var(--select)' : undefined} strokeWidth={2} />
                  {dots.numbered && <text className="regions-number" x={x} y={y + 3} textAnchor="middle">{chapter.chapter}</text>}
               </g>)}
               {row.kings.map((king, i) => <g key={king.person.id + ':' + king.index} className="regions-hit" onClick={e => actions.current.pick(e, king.person.id)}>
                  <title>{txt(king.person.name, locale)} · {regionDate(king.period.when, locale)}</title>
                  <rect x={king.x1} y={king.y - 7} width={Math.max(1.5, king.x2 - king.x1 - 1)} height={14}
                     fill={selected === king.person.id ? 'var(--select)' : i % 2 ? 'color-mix(in oklab, var(--canon-history) 62%, var(--bg-sunken))' : 'var(--canon-history)'} />
                  {king.label && <text x={king.labelX} y={king.labelY} className={cx(king.inside && 'regions-in-bar', selected === king.person.id && 'regions-selected-king')}>{king.label}</text>}
               </g>)}
               {row.periods.map(p => {
                  const active = selected === p.person.id, shape = barShape(p.period.role);
                  const color = active ? 'var(--select)' : paletteVar(p.person.color);
                  return <g key={p.person.id + ':' + p.index} onClick={e => actions.current.pick(e, p.person.id)} className="regions-hit">
                     <title>{txt(p.person.name, locale)} · {regionDate(p.period.when, locale)}</title>
                     <LifeBar x1={p.x1} x2={Math.max(p.x1 + 3, p.x2)} y={p.y} height={shape === 'solid' ? (active ? 7 : 6) : shape === 'hollow' ? 4.8 : 1.8}
                        color={color} hollow={shape === 'hollow'} bornKnown={!p.first || edgeKnown(p.person.born)} diedKnown={!p.last || edgeKnown(p.person.died)} />
                     <rect x={p.x1 - 2} y={p.y - 6} width={Math.max(6, p.x2 - p.x1 + 4)} height={12} fill="transparent" />
                     {p.label && <text x={p.labelX} y={p.labelY} fontWeight={active ? 700 : 500}>{p.label}</text>}
                  </g>;
               })}
               {row.events.map(({ event, x, y, label }) => <g key={event.id}>
                  <path d={`M${x} ${y - 3.4}l3.4 3.4 -3.4 3.4 -3.4 -3.4z`} fill={paletteVar(event.color)} />
                  {label && <text x={x + 7} y={y + 4}>{label}</text>}
               </g>)}
            </g>;
         })}
         {family.connections.map((c, i) => {
            const mid = (c.fromX + c.toX) / 2;
            return <path key={i} d={`M${c.fromX} ${c.fromY} C${mid} ${c.fromY} ${mid} ${c.toY} ${c.toX} ${c.toY}`}
               fill="none" pointerEvents="none" stroke={c.person.id === selected ? 'var(--select)' : paletteVar(c.person.color)} strokeDasharray="2 2" />;
         })}
         </WindowTrack>
      </svg>, [family, scale, store, span, selected, locale, t, actions, ticks, narrow, touch]);
   return <div ref={ref} onPointerLeave={hover.leave} onClickCapture={hover.click}>
      {drawing}
      {narrow ? <div className="tl-lane-labels">{rows.map(({ lane, strip, y, height: rowHeight }) => {
         const name = txt(lane.region.name, locale);
         // The SVG keeps the name for screen readers; the button is named by its label, the visible name is hidden.
         return <div key={lane.region.id} className={cx('tl-lane-label regions-lane-label', lane.region.parent && 'regions-lane-child')}
            // The hit area is the row's own band (44px, or the whole of a shorter row): it never reaches a neighbour (1.2).
            style={{ ...laneLabelStyle(y + 1, VIEW_WIDTH), '--lane-row-h': `${rowHeight}px` } as React.CSSProperties}>
            <button type="button" aria-expanded={!strip} aria-label={t(strip ? 'timeline.regions.expand' : 'timeline.regions.collapse', { name })}
               onClick={e => { e.stopPropagation(); onToggle(lane.region.id); }}>
               <ChevronRight aria-hidden="true" size={14} /><span aria-hidden="true">{name}</span>
            </button>
         </div>;
      })}</div> : rows.map(({ lane, strip, y, height: rowHeight }) => {
         const name = txt(lane.region.name, locale);
         return <button type="button" className="regions-chevron" key={lane.region.id} aria-expanded={!strip}
            aria-label={t(strip ? 'timeline.regions.expand' : 'timeline.regions.collapse', { name })}
            style={{ left: (lane.region.parent ? 14 : 2) / VIEW_WIDTH * 100 + '%', top: (y + (touch && strip ? rowHeight / 2 : 11)) / height * 100 + '%' }}
            onClick={e => { e.stopPropagation(); onToggle(lane.region.id); }}><ChevronRight aria-hidden="true" size={14} /></button>;
      })}
      <div className="regions-event-window" data-window-clip="" style={windowClip(VIEW_WIDTH, GUTTER, scale.mainEnd)}>
      <div className="regions-event-window" data-window-track="">
      {rows.flatMap(row => row.events.map(({ event, x, y, label }) => {
         const open = (pointerType?: string) => showEvent(event, x, y, pointerType);
         // On touch an unlabelled diamond sits in the middle of its (44px minimum) target.
         const centred = touch && !label;
         return <button type="button" className={cx('regions-event-hit', centred && 'regions-event-hit--centred')} key={event.id}
            data-event={event.id} aria-label={txt(event.title, locale)}
            aria-describedby={card?.item.eventId === event.id ? tooltipId : undefined}
            style={{ left: (centred ? x : x - 4) / VIEW_WIDTH * 100 + '%', top: y / height * 100 + '%',
               width: (11 + textWidth(label)) / VIEW_WIDTH * 100 + '%', height: family.eventRowHeight / height * 100 + '%' }}
            onPointerDown={e => { pressed.current = e.pointerType; }}
            onPointerEnter={e => { if (!e.buttons) open(e.pointerType); }} onPointerLeave={hover.leave}
            onFocus={() => { if (pressed.current !== 'touch') open(); }}
            onBlur={() => { pressed.current = null; hover.leave(); }}
            onClick={e => {
               e.stopPropagation();
               const touch = pressed.current === 'touch';
               pressed.current = null;
               // A tap selects (4.5): the sheet, with a list when the tap holds several events. A mouse click keeps the card.
               if (narrow || touch) { hover.leave(); onEvents(eventsAt(e, event.id)); }
               else open();
            }} onKeyDown={e => { if (e.key === 'Escape') hover.leave(); }} />;
      }))}
      </div></div>
      {card && <HoverCard x={card.x} y={card.y} viewWidth={ref.current!.clientWidth} viewHeight={ref.current!.clientHeight}><div id={tooltipId}>{card.item.body}</div></HoverCard>}
   </div>;
}
