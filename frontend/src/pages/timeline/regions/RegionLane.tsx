import { WindowTrack, windowClip } from '../../../timeline/ui/WindowTrack';
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { ChevronRight } from 'lucide-react';
import { cx } from '../../../lib/cx';
import { useLocale, useT } from '../../../i18n';
import type { Chapter } from '../../../timeline/contract';
import type { TimelineStore } from '../../../timeline/data/store';
import { bookTextColor, chapterColor, paletteVar } from '../../../timeline/format/colors';
import { txt } from '../../../timeline/format/text';
import { textWidth } from '../../../timeline/scale/packing';
import type { Tick, TimeScale } from '../../../timeline/scale/timeScale';
import { laneLabelStyle } from '../../../timeline/ui/ChartScroll';
import { markAnchor, useChartPointer, type CardAnchor } from '../../../timeline/ui/ChartCard';
import { EventSummary } from '../../../timeline/ui/EventSummary';
import { LifeBar } from '../../../timeline/ui/LifeBar';
import { useCommittedRef } from '../../../timeline/ui/useCommittedRef';
import { ReviewMark } from '../../../timeline/ui/ReviewMark';
import { UnverifiedLinksNote } from '../../../timeline/ui/UnverifiedLinksNote';
import { regionDate } from './regionDates';
import { barShape, chapterDotSize, fadesEnd, fadesStart, fitText, GUTTER, stripIntensity, type FamilyLayout, type PeriodMark } from './regionsLayout';
import type { RegionYearSource } from './regionYear';

export type RegionCard = { id: string; name: string; body: React.ReactNode; cardOnly?: boolean };

interface Props {
   family: FamilyLayout; scale: TimeScale; store: TimelineStore; span: number;
   /** The drawing's width in viewBox units: VIEW_WIDTH, or the box's own width where that is narrower (font-aware layout). */
   viewWidth: number;
   openCard(item: RegionCard, anchor: CardAnchor): void; onSelect(id: string): void; onToggle(id: string): void;
   /** Scroll mode (under 900px): lane names and their toggles are sticky HTML labels, event taps open the sheet. */
   narrow: boolean;
   /** Whether clicking a person opens the page’s selection sheet, independently of chart scroll mode. */
   pageNarrow: boolean;
   touch: boolean;
   /** Event marks picked by a tap (narrow, or a touch at any width): one, or every event whose hit area holds the tap. */
   onEvents(ids: string[]): void;
   /** A chapter dot picked by a tap (narrow, or a touch at any width): the sheet names the chapter and its writers (R-3). */
   onChapter(id: string): void;
   /** The shared year axis (`regionTicks`, `selectTicks`), the same for every lane and the cursor strip. */
   ticks: readonly Tick[];
   /** The cursor year (live pointer samples through the source, else `year`): who is alive then lights up (R2-6). */
   yearSource: RegionYearSource; yearKey: string; year: number;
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

/** The card of a bar whose name did not fit (design review M-6): name, role, years. */
function BarCard({ mark }: { mark: PeriodMark }): React.ReactElement {
   const t = useT(), locale = useLocale();
   return <><strong>{txt(mark.person.name, locale)}</strong>
      <div>{t(`timeline.periodRole.${mark.period.role}`)} · {regionDate(mark.period.when, locale)}</div></>;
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

function LaneDrawing({ family, scale, store, span, openCard, onSelect, onToggle, narrow, pageNarrow, touch, onEvents, onChapter, ticks,
   yearSource, yearKey, year, viewWidth }: Props): React.ReactElement {
   const t = useT(), locale = useLocale();
   const ref = useRef<HTMLDivElement>(null);
   const { height, rows, selected } = family;
   const region = txt(family.region.name, locale);
   const dots = chapterDotSize(span);
   const { isTouchClick, ...pointer } = useChartPointer();
   /**
    * The events a tap touches, by distance to their diamonds (design 1.2): every event whose hit area holds the tap or
    * whose diamond is within TAP_RADIUS px. Two or more diamonds that close open the list; otherwise the nearest wins.
    */
   function eventsAt(e: MouseEvent, id: string): string[] {
      if (!e.detail) return [ id ];
      const box = ref.current!.querySelector('svg')!.getBoundingClientRect();
      const sx = (box.width || viewWidth) / viewWidth, sy = (box.height || height) / height;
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
   /** One line per office (R2-10): the two fixed Judah / Israel labels, else "Kings of" + the kingdom's short name. */
   function kingsLabels(row: FamilyLayout['rows'][number]) {
      const offices = [...new Set(row.kings.map(king => king.period.of!))];
      return offices.flatMap(id => {
         if (id === 'kingdom-of-judah') return [ t('timeline.regions.kingsOfJudah') ];
         if (id === 'kingdom-of-israel') return [ t('timeline.regions.kingsOfIsrael') ];
         // Italian elides "d’Israele" (design review M-8): a fixed key, like Judah and Israel.
         if (id === 'united-kingdom-of-israel') return [ t('timeline.regions.kingsOfUnitedIsrael') ];
         const group = store.get(id);
         return group?.kind === 'group' ? [ t('timeline.regions.kingsOf', { name: txt(group.row.short ?? group.row.name, locale) }) ] : [];
      });
   }
   function pick(e: MouseEvent<SVGElement>, id?: string, mark?: PeriodMark, tap = isTouchClick(e)) {
      e.stopPropagation();
      if (!id) return;
      if (!pageNarrow && !tap && mark && !mark.label) {
         // Beside the whole mark: the click also writes the name by the bar.
         openCard({ id, name: txt(mark.person.name, locale), body: <BarCard mark={mark} /> }, markAnchor(e.currentTarget));
      }
      onSelect(id);
   }
   // A tap names the chapter in the sheet; the writer is one row away. A mouse click keeps selecting the writer.
   function chapterAt(e: MouseEvent, chapter: Chapter): Chapter {
      if (!e.detail) return chapter;
      const box = ref.current!.querySelector('svg')!.getBoundingClientRect();
      const sx = (box.width || viewWidth) / viewWidth, sy = (box.height || height) / height;
      let best = chapter, bestD = Infinity;
      for (const { chapter: c, x, y } of rows.flatMap(row => row.chapters)) {
         const d = Math.hypot(box.left + x * sx - e.clientX, box.top + y * sy - e.clientY);
         if (d <= TAP_RADIUS && d < bestD) { best = c; bestD = d; }
      }
      return best;
   }
   function tapChapter(e: MouseEvent<SVGElement>, chapter: Chapter) {
      const tap = isTouchClick(e);
      if (narrow || (tap && touch)) { e.stopPropagation(); onChapter(chapterAt(e, chapter).id); }
      else pick(e, chapter.writers.includes(selected ?? '') ? selected! : chapter.writers[0], undefined, tap);
   }
   function pickGroup(e: MouseEvent<SVGElement>, item: RegionCard) {
      e.stopPropagation();
      if (!isTouchClick(e)) openCard(item, markAnchor(e.currentTarget));
   }
   const actions = useCommittedRef({ pick, tapChapter, onToggle, pickGroup });
   // The marks do not take the ticks: selected years redraw the lines behind them, not a lane without the person.
   const marks = useMemo(() => <>
         {rows.map(row => {
            const { lane, strip } = row;
            // Where a scrolled kingdom's name rests on a phone: after the lane's own, with its arrow and padding.
            const rest = textWidth(txt(lane.region.short ?? lane.region.name, locale), 11, 700) + 40;
            const kings = row.kings.map((king, i) => {
               const active = selected === king.person.id, mid = (king.x1 + king.x2) / 2;
               return <g key={king.person.id + ':' + king.index} className="regions-hit regions-king" data-person={king.person.id} data-lo={king.bounds.lo} data-hi={king.bounds.hi}
                  data-selected={active || undefined} onClick={e => actions.current.pick(e, king.person.id, king)}>
                  {/* The native title stays on named bars, which do not open a card. */}
                  {king.label && <title>{txt(king.person.name, locale)} · {regionDate(king.period.when, locale)}</title>}
                  <rect className="regions-bar" x={king.x1} y={king.y - 7} width={Math.max(1.5, king.x2 - king.x1 - 1)} height={14}
                     fill={active ? 'var(--select)' : i % 2 ? 'color-mix(in oklab, var(--canon-history) 62%, var(--bg-sunken))' : 'var(--canon-history)'}
                     stroke={active ? 'var(--ink)' : undefined} strokeWidth={active ? 1.2 : undefined} />
                  {/* A name below the row hangs from its bar on a thin leader (R2-16). */}
                  {king.label && !king.inside && <line x1={mid} x2={mid} y1={king.y + 7} y2={king.labelY - 9} stroke="var(--ink-3)" strokeOpacity={0.6} />}
                  {king.label && <text x={king.labelX} y={king.labelY} textAnchor={king.inside ? 'start' : 'middle'}
                     className={cx(king.inside ? 'regions-in-bar' : 'regions-name', active && 'regions-selected-king')}>{king.label}</text>}
               </g>;
            });
            // A name added by the selection goes over the leaders of the kings after it (with none, the last king stays last).
            kings.push(...kings.splice(row.kings.findIndex(king => king.added), 1));
            return <g key={lane.region.id}>
               {strip && <g className="regions-hit" data-strip={lane.region.id} onClick={e => {
                  e.stopPropagation();
                  actions.current.onToggle(lane.region.id);
               }}>
                  {/* The whole strip expands the lane, including empty cells (R2-11). */}
                  <rect x={GUTTER} y={row.y + 6} width={scale.mainEnd - GUTTER} height={22} fill="transparent" />
                  {strip.cells.map(cell => {
                     const intensity = stripIntensity(cell.people.length, cell.events.length, cell.chapters);
                     return intensity !== null && <rect key={cell.x} x={cell.x} y={row.y + 6} height={22} pointerEvents="none"
                        width={Math.min(8, scale.mainEnd - cell.x) - 0.5} fill="var(--accent)" fillOpacity={intensity} />;
                  })}
                  {row.underlines?.map(({ x1, x2 }, i) => <rect key={i} x={x1} y={row.y + 25} width={Math.max(2, x2 - x1)} height={3} fill="var(--select)" pointerEvents="none" />)}
               </g>}
               {row.groups.map(({ group, x1, x2, y, label }) => {
                  const color = group.scope === 'world' ? 'var(--canon-revelation)' : 'var(--canon-history)';
                  const name = txt(group.name, locale);
                  return <g key={group.id} data-group={group.id} className={!label ? 'regions-hit' : undefined}
                     onClick={!label ? e => actions.current.pickGroup(e, { id: group.id, name, cardOnly: true, body: <><strong>{name}</strong>
                        <div>{t(`timeline.groupKind.${group.kind}`)} · {regionDate(group.when, locale)}</div></> }) : undefined}>
                     {label && <title>{txt(group.name, locale)} · {regionDate(group.when, locale)}</title>}
                     <rect x={x1} y={y} width={Math.max(1, x2 - x1)} height={15} fill={color} fillOpacity={0.16} stroke={color} strokeWidth={0.6} />
                     {label && <text x={x1 + 4} y={y + 11} data-room={x2 - x1 - 8 - textWidth(label)} data-rest={rest} style={{ fill: `light-dark(color-mix(in oklab, ${color} 50%, var(--ink)), color-mix(in oklab, ${color} 68%, var(--ink)))` }}>{label}</text>}</g>;
               })}
               {/* Book names: the shared text shade of a book colour, ≥ 4.5:1 in both themes (design review N-3, I-4). */}
               {row.books.map(b => <text key={b.book + ':' + b.x} x={b.x} y={b.y} textAnchor="middle" className="regions-book"
                  style={{ fill: bookTextColor(b.book) }}>{b.name}</text>)}
               {row.chapters.map(({ chapter, x, y, overflow }) => {
                  const ringed = chapter.writers.includes(selected ?? '');
                  // Hover: a ring one unit out (R2-15), toggled on the node so the memoised drawing is not rebuilt.
                  return <g key={chapter.id} className="regions-hit regions-chapter" data-chapter={chapter.id} opacity={overflow ? 0.5 : undefined}
                     onClick={e => actions.current.tapChapter(e, chapter)}
                     onPointerEnter={e => { e.currentTarget.setAttribute('data-hover', ''); }}
                     onPointerLeave={e => { e.currentTarget.removeAttribute('data-hover'); }}>
                     <circle cx={x} cy={y} r={narrow || touch ? TAP_RADIUS * family.eventRowHeight / 13 : Math.max(4, dots.r + 2)} fill="transparent" />
                     <circle cx={x} cy={y} r={dots.r} fill={chapterColor(chapter.book)} fillOpacity={ringed ? 1 : 0.8}
                        stroke={ringed ? 'var(--select)' : undefined} strokeWidth={1} />
                     <circle className="regions-dot-hover" cx={x} cy={y} r={dots.r + 1} fill="none" stroke="var(--ink)" strokeWidth={1.4} />
                     {dots.numbered && <text className="regions-number" x={x} y={y + 3} textAnchor="middle">{chapter.chapter}</text>}
                  </g>;
               })}
               {kings}
               {row.events.map(({ event, x, y, label }) => <g key={event.id}>
                  <path data-event-diamond={event.id} d={`M${x} ${y - 3.4}l3.4 3.4 -3.4 3.4 -3.4 -3.4z`} fill={paletteVar(event.color)} />
                  {label && <text x={x + 7} y={y + 4} className="regions-soft">{label}</text>}
               </g>)}
               {/* After the events: a selected name may lie over them. */}
               {row.periods.map(p => {
                  const active = selected === p.person.id, shape = barShape(p.period.role);
                  const color = active ? 'var(--select)' : paletteVar(p.person.color);
                  // The selected bar is full ink and thicker, whatever its shape (R2-8).
                  const height = active ? 7 : shape === 'solid' ? 6 : shape === 'hollow' ? 4.8 : 1.8;
                  // An added name has its plate as target: one box around both would lie over names between them.
                  const labelled = !!p.label && !p.added;
                  const x2 = Math.max(p.x1 + 3, p.x2), left = labelled ? Math.min(p.x1, p.labelX) : p.x1, width = textWidth(p.label, 11, 700);
                  const hitTop = labelled && p.labelY < p.y ? p.labelY - 10 : p.y - 6;
                  return <g key={p.person.id + ':' + p.index} onClick={e => actions.current.pick(e, p.person.id, p)} className="regions-hit regions-period"
                     data-lo={p.bounds.lo} data-hi={p.bounds.hi} data-selected={active || undefined} style={{ '--bar': color } as React.CSSProperties}>
                     {p.label && <title>{txt(p.person.name, locale)} · {regionDate(p.period.when, locale)}</title>}
                     <g className="regions-bar"><LifeBar x1={p.x1} x2={x2} y={p.y} height={height}
                        color={color} hollow={shape === 'hollow' && !active} bornKnown={!fadesStart(p)} diedKnown={!fadesEnd(p)} /></g>
                     {p.added && <rect className="regions-plate" x={p.labelX - 2} y={p.labelY - 9} width={width + 4} height={11} />}
                     {/* The hit box covers the bar and its name, and washes on hover (R2-18). */}
                     <rect className="regions-row-hit" x={left - 2} y={hitTop}
                        width={Math.max(x2, labelled ? p.labelX + width : 0) + 5 - left} height={(labelled ? Math.max(p.y, p.labelY - 4) : p.y) + 6 - hitTop} fill="transparent" />
                     {p.label && <text className="regions-name" x={p.labelX} y={p.labelY} fontWeight={active ? 700 : 500}>{p.label}</text>}
                  </g>;
               })}
            </g>;
         })}
         {family.connections.map(c => {
            const mid = (c.fromX + c.toX) / 2, active = c.person.id === selected;
            return <path key={c.person.id + ':' + c.index} d={`M${c.fromX} ${c.fromY} C${mid} ${c.fromY} ${mid} ${c.toY} ${c.toX} ${c.toY}`}
               fill="none" pointerEvents="none" stroke={active ? 'var(--select)' : paletteVar(c.person.color)} strokeDasharray="2 2"
               strokeOpacity={active ? 1 : 0.6} strokeWidth={active ? 1.4 : 1} />;
         })}
      </>, [family, scale, store, span, locale, t, actions, narrow, touch]);
   // Who is alive at the cursor year lights up (R2-6): a direct attribute write in the cursor's frame, so the memoised
   // drawing is not rebuilt as the pointer moves. CSS dims the bars and names without `data-live`.
   useLayoutEffect(() => {
      const nodes = [...ref.current!.querySelectorAll<SVGGElement>('g[data-lo]')].map(node =>
         ({ node, lo: Number(node.dataset.lo), hi: Number(node.dataset.hi) }));
      const apply = () => {
         const at = yearSource.get(yearKey) ?? year;
         for (const { node, lo, hi } of nodes) {
            const live = at >= lo && at <= hi;
            if (live !== node.hasAttribute('data-live')) node.toggleAttribute('data-live', live);
         }
      };
      apply();
      return yearSource.subscribe(apply);
   }, [marks, yearSource, yearKey, year]);
   // A phone shows a part of the chart: a kingdom's name stays beside the lane's, at the start of what is on screen of its band.
   useLayoutEffect(() => {
      const scroller = narrow && ref.current!.closest('.tl-chart-scroll');
      const names = [...ref.current!.querySelectorAll<SVGTextElement>('text[data-room]')];
      if (!scroller || !names.length) return;
      const follow = () => {
         for (const name of names) {
            const shift = Math.max(0, Math.min(Number(name.dataset.room), scroller.scrollLeft + Number(name.dataset.rest) - Number(name.getAttribute('x'))));
            name.style.transform = shift ? `translateX(${shift}px)` : '';
         }
      };
      follow();
      scroller.addEventListener('scroll', follow, { passive: true });
      return () => {
         scroller.removeEventListener('scroll', follow);
         for (const name of names) name.style.transform = '';
      };
   }, [marks, narrow]);
   return <div ref={ref} {...pointer}>
      <svg className="regions-drawing" viewBox={`0 0 ${viewWidth} ${height}`} role="img"
         aria-label={t('timeline.regions.laneLabel', { region, people: family.people, events: family.events })}>
         {/* A top-level lane is a band, a child lane shows the well; a rule closes every lane (R2-25). */}
         {rows.map(row => <g key={row.lane.region.id}>
            <rect x={0} y={row.y} width={viewWidth} height={row.height} fill={row.lane.region.parent ? 'transparent' : 'var(--surface-hover)'} />
            <line x1={0} x2={viewWidth} y1={row.y + row.height - 0.5} y2={row.y + row.height - 0.5} stroke="var(--line)" />
         </g>)}
         <line x1={GUTTER} x2={GUTTER} y1={family.top ? 0 : family.header} y2={height} stroke="var(--line-strong)" />
         {rows.map(row => {
            const { lane, strip, y, kings } = row;
            const left = lane.region.parent ? 34 : 22;
            // The short name, cut at the gutter (R2-10); the full name stays in the title and the lane's aria-label.
            const name = txt(lane.region.name, locale), shown = fitText(txt(lane.region.short ?? lane.region.name, locale), GUTTER - left - 6, 11, lane.region.parent ? 500 : 700);
            return <g key={lane.region.id}>
               <text className={cx('regions-lane-name', lane.region.parent && 'regions-lane-child')} x={left} y={y + 16}
                  fontWeight={lane.region.parent ? 500 : 700}>{shown !== name && <title>{name}</title>}{shown}</text>
               {strip && <text x={left} y={y + 30} className="regions-hit"
                  onClick={e => { e.stopPropagation(); actions.current.onToggle(lane.region.id); }}>
                  {t('timeline.regions.stripSummary', { people: strip.people, events: strip.events })}
               </text>}
               {!!kings.length && kingsLabels(row).map((office, i) => <text key={i} className="regions-kings-label"
                  x={GUTTER - 8} y={kings[0].y + 4 + i * 12} textAnchor="end">{fitText(office, GUTTER - 14)}</text>)}
            </g>;
         })}
         <WindowTrack width={viewWidth} start={GUTTER} end={scale.mainEnd}>
            {/* Gridlines only where the axis at rest has a label (R-1), and at every selected year, in the selection colour. */}
            {ticks.map(tick => <line key={tick.zone + tick.year} pointerEvents="none" x1={tick.x} x2={tick.x} y1={family.top ? 0 : family.header - 4} y2={height}
               stroke={tick.kind === 'selected' ? 'var(--select)' : 'var(--viz-grid)'} strokeOpacity={tick.kind === 'selected' ? 0.55 : 1} />)}
            {marks}
         </WindowTrack>
      </svg>
      {narrow ? <div className="tl-lane-labels">{rows.map(({ lane, strip, y, height: rowHeight }) => {
         const name = txt(lane.region.name, locale), short = txt(lane.region.short ?? lane.region.name, locale);
         // The SVG keeps the name for screen readers; the button is named by its label, the visible name is hidden. Its label
         // has the words one sees, for those who press by voice.
         return <div key={lane.region.id} className={cx('tl-lane-label regions-lane-label', lane.region.parent && 'regions-lane-child')}
            // On touch the button starts on the row's top and keeps the small backing aligned with its SVG label.
            style={{ ...laneLabelStyle(y + 1, viewWidth), '--lane-hit-h': `min(var(--tap-min), ${rowHeight}px)` } as React.CSSProperties}>
            <button type="button" aria-expanded={!strip} aria-label={t(strip ? 'timeline.regions.expand' : 'timeline.regions.collapse', { name: name.startsWith(short) ? name : short })}
               onClick={e => { e.stopPropagation(); onToggle(lane.region.id); }}>
               <span className="regions-lane-toggle-label" aria-hidden="true"><ChevronRight size={14} />{short}</span>
            </button>
         </div>;
      })}</div> : rows.map(({ lane, strip, y, height: rowHeight }) => {
         const name = txt(lane.region.name, locale);
         return <button type="button" className="regions-chevron" key={lane.region.id} aria-expanded={!strip}
            aria-label={t(strip ? 'timeline.regions.expand' : 'timeline.regions.collapse', { name })}
            style={{ left: (lane.region.parent ? 14 : 2) / viewWidth * 100 + '%', top: (y + (touch && strip ? rowHeight / 2 : 11)) / height * 100 + '%' }}
            onClick={e => { e.stopPropagation(); onToggle(lane.region.id); }}><ChevronRight aria-hidden="true" size={14} /></button>;
      })}
      <div className="regions-event-window" data-window-clip="" style={windowClip(viewWidth, GUTTER, scale.mainEnd)}>
      <div className="regions-event-window" data-window-track="">
      {rows.flatMap(row => row.events.map(({ event, x, y, label }) => {
         const name = txt(event.title, locale);
         // On touch an unlabelled diamond sits in the middle of its (44px minimum) target.
         const centred = touch && !label;
         return <button type="button" className={cx('regions-event-hit', centred && 'regions-event-hit--centred')} key={event.id}
            data-event={event.id} aria-label={name}
            style={{ left: (centred ? x : x - 4) / viewWidth * 100 + '%', top: y / height * 100 + '%',
               width: (11 + textWidth(label)) / viewWidth * 100 + '%', height: family.eventRowHeight / height * 100 + '%' }}
            onClick={e => {
               e.stopPropagation();
               const tap = isTouchClick(e);
               if (narrow || tap) {
                  // The 44px targets reach over a selected name beside the events: a tap on it stays the person's.
                  if (selected && e.detail && document.elementsFromPoint?.(e.clientX, e.clientY).some(el => el.closest('g[data-selected]'))) onSelect(selected);
                  else onEvents(eventsAt(e, event.id));
                  return;
               }
               if (label !== name || event.summary) {
                  const body = <>{event.summary ? <EventSummary event={event} /> : <><strong>{name}</strong>
                     <ReviewMark review={event.review} /></>}<UnverifiedLinksNote count={event.unverifiedLinks} /></>;
                  // The button extends across the label, so position from the diamond in the SVG.
                  const diamond = ref.current?.querySelector(`[data-event-diamond=${JSON.stringify(event.id)}]`);
                  openCard({ id: event.id, name, body }, markAnchor(diamond ?? e.currentTarget, e.currentTarget));
               }
               onSelect(event.id);
            }} />;
      }))}
      </div></div>
   </div>;
}
