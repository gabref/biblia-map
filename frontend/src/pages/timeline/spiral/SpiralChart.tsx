import { Minus, Plus, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useEffectEvent, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { IconButton } from '../../../components/ui/Button';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { bookName, translate, useLocale, useT, type Locale } from '../../../i18n';
import { AppLink } from '../../../routing/AppLink';
import type { RouteParams } from '../../../routing/routes';
import type { Chapter, Person } from '../../../timeline/contract';
import type { TimelineStore } from '../../../timeline/data/store';
import { bookTextColor, chapterColor, paletteVar } from '../../../timeline/format/colors';
import { chapterName } from '../../../timeline/format/entries';
import { txt } from '../../../timeline/format/text';
import { createLabelBoxes, textWidth } from '../../../timeline/scale/packing';
import { batchedMarkAnchor, ChartCard, markAnchor, useChartCard, useChartPointer } from '../../../timeline/ui/ChartCard';
import { GapHatch } from '../../../timeline/ui/GapHatch';
import { UnverifiedLinksNote } from '../../../timeline/ui/UnverifiedLinksNote';
import { ReviewMark } from '../../../timeline/ui/ReviewMark';
import { usePanZoom, type PanZoomView } from '../../../timeline/ui/panZoom';
import { useCommittedRef } from '../../../timeline/ui/useCommittedRef';
import { useTimeChartWheel } from '../../../timeline/ui/wheel';
import { LATER_ERA } from '../../../timeline/scale/windows';
import { setViewParams } from '../../../timeline/urlState';
import { LegendDisclosure, sectionLegend } from '../../../timeline/ui/DotLegend';
import { chapterBibliaMapHref, chapterWriter, personDates, prophecyName } from './SpiralPanels';
import { formatDated, formatYear, singleYear } from '../../../timeline/format/dates';
import { tickLabel, type Tick } from '../../../timeline/scale/ticks';
import { SPIRAL, chapterFulfilments, referenceChords, spineTicks, spiralArc, spiralPoint, spiralTickYears, spiralYearLabels, type SpiralLayout } from './spiralGeometry';

export const LABELS = ['books', 'events', 'people', 'eras', 'years'] as const;
export type Label = typeof LABELS[number];
type Hit = Chapter | Person;

const zones = [
   { start: 0, end: 1 }, { start: 1, end: 1.03, band: 'gap', dash: '2 4', later: true },
   { start: 1.03, end: 1.11, band: 'var(--zone-modern)', later: true }, { start: 1.11, end: 1.17, band: 'var(--viz-grid)', dash: '1 4' },
].map(z => ({ ...z, guide: spiralArc(z.start, z.end), path: z.band && spiralArc(z.start, z.end, 4) }));

// Use the very same polyline as the drawing. A narrow box can touch a segment even when its endpoints miss it.
const spine = zones.flatMap(({ guide }) => {
   const points = guide.split(/ [ML]/).map(p => p.replace(/^[ML]/, '').split(' ').map(Number));
   return points.slice(1).map(([x1, y1], i) => {
      const [x0, y0] = points[i];
      return x0 <= x1 ? { x0, y0, x1, y1 } : { x0: x1, y0: y1, x1: x0, y1: y0 };
   });
});
function crossesSpine(left: number, top: number, right: number, bottom: number): boolean {
   return spine.some(({ x0, y0, x1, y1 }) => {
      if (x1 < left || x0 > right) return false;
      const slope = x0 === x1 ? 0 : (y1 - y0) / (x1 - x0);
      const a = x0 === x1 ? y0 : y0 + slope * (Math.max(left, x0) - x0);
      const b = x0 === x1 ? y1 : y0 + slope * (Math.min(right, x1) - x0);
      return Math.max(a, b) >= top && Math.min(a, b) <= bottom;
   });
}
const EVENT_LABEL_MAX = 120;
const LABEL_GAP = 4;
const BOOK_GAP = 8;
const BOOK_INSET = (BOOK_GAP - LABEL_GAP) / 2;

/** Where the gap's length may go, nearest the prototype's spot (t 1.015, 28 out) first. */
const GAP_LABEL_SPOTS: ReadonlyArray<[ number, number ]> = [ 1.015, 1.02, 1.01, 1.025, 1.005 ]
   .flatMap(t => [ 28, 40, 52, -14, -26 ].map(offset => [ t, offset ] as [ number, number ]));
/** `year`: a year label on the spine (it gets a tick across the spine, review n-2); `bold`: the chosen chapter's year. */
export interface SpiralLabel { text: string; x: number; y: number; fill: string; year?: number; bold?: boolean }
/** Where a label drawn at (x, y), centred, stands: its box in viewBox units. */
function labelBox({ text, x, y, bold }: Pick<SpiralLabel, 'text' | 'x' | 'y' | 'bold'>, font: number) {
   const em = font / 12, w = textWidth(text, font, bold ? 700 : 400);
   return { x: x - w / 2, y: y - 11 * em, w, h: 15 * em };
}
/**
 * The spiral's own labels. They never depend on the chapter that is chosen or under the pointer, so choosing one moves
 * none of them (owner rule 2026-12-22); `chosenLabels` adds what belongs to it.
 * `font` is the label size in viewBox units: 12, or more where the drawing is scaled down (a tablet, design 1.3).
 * `short`: a phone below the zoom where every label fits (review I-8): only "Today" and the era boundary years that
 * fit, so the spiral has years from the first view.
 */
export function chartLabels(layout: SpiralLayout, labels: Set<Label>, locale: Locale, ticks: readonly Tick[], font = 12, short = false): SpiralLabel[] {
   const boxes = createLabelBoxes();
   const bookBoxes = createLabelBoxes();
   const placed: SpiralLabel[] = [];
   const em = font / 12;
   const marks = [...layout.positions.values(), ...(labels.has('events') ? layout.events.map(e => e.point) : [])];
   // Free-standing labels yield to the spine and marks. Year labels intentionally annotate the spine itself.
   function place(t: number, offset: number, text: string, fill = 'var(--ink-2)', clearOfMarks = false, year?: number, book?: { needsSpace: boolean }): boolean {
      // The short set's labels are large in drawing units: their distance from the spine grows with them.
      const [x, y] = spiralPoint(t, short && offset < 0 ? offset * em : offset);
      const { x: left, y: top, w: width, h: height } = labelBox({ text, x, y }, font);
      if (clearOfMarks && (crossesSpine(left - 3, top - 3, left + width + 3, top + height + 3)
         || marks.some(([dx, dy]) => dx > left - 6 && dx < left + width + 6 && dy > top - 6 && dy < top + height + 6))) return false;
      if (left <= 28 || left + width >= SPIRAL.W - 28 || y <= 32 || y >= SPIRAL.H - 32) return false;
      // Widen book boxes only horizontally, so vertically staggered names still fit.
      if (book && !bookBoxes.free(left - BOOK_INSET, top, width + BOOK_INSET * 2, height, LABEL_GAP)) {
         book.needsSpace ||= boxes.free(left, top, width, height, LABEL_GAP);
         return false;
      }
      if (!boxes.fits(left, top, width, height, LABEL_GAP)) return false;
      if (book) bookBoxes.fits(left - BOOK_INSET, top, width + BOOK_INSET * 2, height, LABEL_GAP);
      placed.push({ x, y, text, fill, year });
      return true;
   }
   // Today, in the selection colour (prototype "oggi"): placed first so it is always there.
   place(layout.time(new Date().getFullYear()), 22, translate(locale, 'timeline.entry.today'), 'var(--select)');
   if (short) {
      // The era years follow the "Years" switch, as the full labels do (code re-review m-2).
      if (!labels.has('years')) return placed;
      const bounds = [ ...new Set(layout.eras.flatMap(era => [ era.lo, era.hi ])) ];
      spiralYearLabels(bounds, locale, (year, text) => place(layout.time(year), -9, text, 'var(--ink-2)', false, year));
      return placed;
   }
   // The zones after the Bible's time, with the gap's length (prototype): before the other labels, so they always show.
   // The gap's length: the prototype's spot, else the nearest free one along the gap, never over chapter dots.
   const gap = translate(locale, 'timeline.spiral.gapYears');
   GAP_LABEL_SPOTS.some(([ t, offset ]) => place(t, offset, gap, 'var(--ink-2)', true));
   place(1.07, 30, translate(locale, 'timeline.zone.modern'));
   place(1.15, 30, translate(locale, 'timeline.zone.future'));
   // A book's name beyond its dots, or a nearby free position farther out.
   if (labels.has('books')) for (const { book, t, rim } of layout.books) {
      const name = bookName(book, locale) ?? String(book), color = bookTextColor(book);
      const offset = Math.max(35, (rim ?? 8) + 14);
      const packing = { needsSpace: false };
      const placeBook = (at: number) => place(t, at, name, color, true, undefined, packing);
      if ([offset, offset + 8, offset + 16].some(placeBook)) continue;
      // The mark and spine guard is for free labels; a book keeps its old spot when no guarded one is free (design N-1).
      if (place(t, 35, name, color, false, undefined, packing)) continue;
      // Stagger a label farther out only if an otherwise valid spot was too close to another book.
      if (packing.needsSpace && [offset + 24, offset + 32, offset + 40].some(placeBook)) continue;
      // Last resort, the old placement: a book name is never dropped for the wider book gap alone.
      place(t, 35, name, color);
   }
   if (labels.has('events')) for (const { event, year } of layout.events) {
      const text = txt(event.short ?? event.title, locale);
      if (event.importance === 'major' && textWidth(text, font) <= EVENT_LABEL_MAX) {
         [-12, -20, -28, -36].some(at => place(layout.time(year), at, text, 'var(--ink-2)', true));
      }
   }
   if (labels.has('eras')) for (const era of layout.eras) {
      const t = (layout.time(era.lo) + layout.time(era.hi)) / 2;
      [-32, -40, -48].some(at => place(t, at, txt(era.event.short ?? era.event.title, locale), 'var(--ink-2)', true));
   }
   if (labels.has('years')) {
      spiralYearLabels(spiralTickYears(ticks), locale, (year, text) => place(layout.time(year), -9, text, 'var(--ink-2)', false, year));
   }
   return placed;
}
type Box = ReturnType<typeof labelBox>;
function apart(a: Box, b: Box): boolean {
   return a.x + a.w <= b.x || a.x >= b.x + b.w || a.y + a.h <= b.y || a.y >= b.y + b.h;
}
/**
 * The spiral's labels with what the chosen chapter adds: its year, exact and bold in the selection colour (review I-1),
 * and room for its numbered periods. No other label moves for them. The year takes the first spot (inside the spine,
 * else outside) free of the other labels, so 607 and 625 both show (design re-review N-3), and of the chapter's own ring
 * and numbers; with none, one free of the ring and numbers. A label left under the year or a number is not drawn while
 * that chapter is chosen; nor is the plain label of the same year. Only a date that names one year (exact or circa) is
 * labelled, never a range (PM ruling).
 */
export function chosenLabels(resting: readonly SpiralLabel[], layout: SpiralLayout, chapter: Pick<Chapter, 'id' | 'written'> | undefined,
   chords: ReturnType<typeof referenceChords>, locale: Locale, font = 12, short = false): SpiralLabel[] {
   const em = font / 12, year = chapter ? singleYear(chapter.written) : null, ring = chapter && layout.positions.get(chapter.id);
   // The letters themselves: the room kept above and below a label at rest is not needed here.
   const ink = (label: SpiralLabel): Box => { const box = labelBox(label, font); return { ...box, y: box.y + 1.5 * em, h: box.h - 3 * em }; };
   const around = ([ x, y ]: readonly [ number, number ], r: number): Box => ({ x: x - r, y: y - r, w: 2 * r, h: 2 * r });
   const numbers = chords.map(chord => around(chord.label, 8));
   const shown = resting.filter(label => label.year !== year && numbers.every(number => apart(ink(label), number)));
   if (year === null) return shown;
   const spots = [ -9, 9, 16, 24, -22 ].map((offset): SpiralLabel => {
      const [ x, y ] = spiralPoint(layout.time(year), short && offset < 0 ? offset * em : offset);
      return { x, y, text: formatYear(year, locale), fill: 'var(--select)', year, bold: true };
   });
   const free = (boxes: Box[]) => spots.find(spot => boxes.every(box => apart(ink(spot), box)));
   const chosen = ring ? [ ...numbers, around(ring, 7) ] : numbers;
   const own = free([ ...chosen, ...shown.map(ink) ]) ?? free(chosen) ?? spots[0];
   return [ ...shown.filter(label => apart(ink(label), ink(own))), own ];
}

function Legend(): React.ReactElement {
   const t = useT(), coarse = useMediaQuery('(pointer: coarse)');
   return <div className="tl-legend spiral-legend">
      {(['chapter', 'composed', 'book'] as const).map(kind => <span key={kind}><i data-mark={kind} />{t(`timeline.writtenFrom.${kind}`)}</span>)}
      {sectionLegend(t).map(item => <span key={item.label}><i style={{ background: item.color }} />{item.label}</span>)}
      <span><i style={{ background: chapterColor(1) }} /><i style={{ background: chapterColor(2) }} />{t('timeline.legend.sections')}</span>
      <span><i data-shape="diamond" />{t('timeline.spiral.legend.event')}</span>
      <span><i data-shape="bar" style={{ background: 'var(--gilt)' }} />{t('timeline.spiral.legend.fulfilment')}</span>
      <span><i data-shape="bar" />{t(coarse ? 'timeline.spiral.legend.personTouch' : 'timeline.spiral.legend.person')}</span>
   </div>;
}

/**
 * Phones (design 5.12, 1.8): the drawing sits in a pan-and-zoom layer (1x to 3x) and the text labels wait for 2x.
 * Landscape counts only for touch screens, so a short desktop window keeps today's spiral.
 */
export const SPIRAL_PHONE = '(max-width: 760px), (orientation: landscape) and (max-height: 500px) and (pointer: coarse)';
/** Touch tablets (under 1100px, a coarse pointer) get the same pinch, pan and zoom tools; their labels stay at 1x. */
export const SPIRAL_TOUCH = '(width < 1100px) and (pointer: coarse)';
const PAN_MIN = 1, PAN_MAX = 3, LABELS_FROM = 2;
/** On a phone the labels are sized to reach 11px on screen by this zoom (design 1.3); they show from 11px. */
const LABELS_AT = 2.5;
const START: PanZoomView = { x: 0, y: 0, k: 1 };
/** A touch tap looks this many screen pixels around the finger for a chapter mark (a mouse uses 4.5 drawing units). */
const TOUCH_SLOP = 6;

/** Keep the zoomed drawing over the whole viewport: no empty margin, and nothing to pan at 1x. */
export function clampSpiralView(view: PanZoomView, size: { w: number; h: number }): PanZoomView {
   return {
      k: view.k,
      x: Math.min(0, Math.max(size.w * (1 - view.k), view.x)),
      y: Math.min(0, Math.max(size.h * (1 - view.k), view.y)),
   };
}

export function SpiralChart({ store, params, layout, labels, eraId, chapter, summary, onHover, pinnedChapter, pinnedPerson, onPerson, onPick, viewport, regionLabel }: {
   store: TimelineStore; params: RouteParams; layout: SpiralLayout; labels: Set<Label>; eraId?: string; chapter?: Chapter; summary: string;
   onHover(chapter: Chapter | undefined): void; pinnedChapter?: Chapter; pinnedPerson: string | null; onPerson(id: string | null): void;
   /** Narrow pages (design 4.5): a tap on an era or a chapter also opens the selection sheet. */
   onPick?(kind: 'era' | 'chapter', id: string): void;
   /** Receives the drawing element, focusable when narrow: the sheet returns focus there. */
   viewport?: React.RefObject<HTMLDivElement | null>;
   /** Name of the drawing's region when it is focusable (narrow). */
   regionLabel?: string;
}): React.ReactElement {
   const t = useT(), locale = useLocale();
   const container = useRef<HTMLDivElement>(null);
   const phone = useMediaQuery(SPIRAL_PHONE);
   // The pan-and-zoom layer: phones and touch tablets. Desktop keeps the Ctrl/⌘ + wheel spiral scale.
   const layer = useMediaQuery(SPIRAL_TOUCH) || phone;
   const [zoom, setZoom] = useState(1);
   const { isTouchClick, ...pointer } = useChartPointer();
   // Loading the prophecy titles rebuilds the layout but must not dismiss the card that requested them.
   const positions = useCommittedRef(layout.positions);
   const cardView = useMemo(() => ({ store, labels, zoom }), [store, labels, zoom]);
   const cards = useChartCard<Hit>(cardView, item => 'chapter' in item
      ? !onPick && item.id === pinnedChapter?.id && layout.positions.has(item.id)
      : item.id === pinnedPerson);
   const { close: closeCard } = cards;
   const chapterTransform = useRef<SVGGElement>(null);
   const [hoveredPerson, setHoveredPerson] = useState<Person | null>(null);
   // The clamp reads the ref (it runs inside usePanZoom's updates); the render reads the state.
   const size = useRef({ w: 0, h: 0 });
   const [box, setBox] = useState({ w: 0, h: 0 });
   const transformLayer = useRef<SVGGElement>(null);
   const pan = usePanZoom({ min: PAN_MIN, max: PAN_MAX, initial: START, clamp: v => clampSpiralView(v, size.current),
      draw(v) {
         closeCard();
         const unit = size.current.w ? SPIRAL.W / size.current.w : 1;
         transformLayer.current?.setAttribute('transform', `translate(${v.x * unit} ${v.y * unit}) scale(${v.k})`);
      } });
   const view = layer ? pan.view : START;
   const bindPan = pan.bind;
   const setDrawing = useCallback((el: HTMLDivElement | null) => {
      container.current = el;
      if (viewport) viewport.current = el;
      bindPan(layer ? el : null);
   }, [layer, bindPan, viewport]);
   const rescale = useEffectEvent((w: number, h: number) => {
      const previous = size.current;
      if (previous.w === w && previous.h === h) return;
      size.current = { w, h };
      setBox({ w, h });
      const v = pan.view;
      // Keep the same part of the drawing in view when the viewport is resized (rotation, the 62dvh cap).
      if (previous.w > 0 && previous.h > 0 && w > 0) pan.setView({ k: v.k, x: v.x * w / previous.w, y: v.y * h / previous.h });
   });
   useLayoutEffect(() => {
      const el = container.current;
      if (!el) return;
      const measure = () => rescale(el.clientWidth, el.clientHeight);
      measure();
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      return () => observer.disconnect();
   }, []);
   const resetPan = useEffectEvent(() => pan.setView(START));
   // Leaving the phone and touch layouts (rotation, a wider window) drops the pan and zoom: desktop has none.
   useEffect(() => { if (!layer) resetPan(); }, [layer]);
   const { card } = cards;
   useEffect(() => {
      // The batched dots do not need the prophecy file. An open card does, so it can name the prophecies.
      if (card && 'chapter' in card.item && card.item.prophecies.length) {
         void store.load(['prophecies.json']).catch(() => undefined);
      }
   }, [card, store]);
   const chords = useMemo(() => referenceChords(layout, chapter), [layout, chapter]);
   const fulfilments = useMemo(() => chapterFulfilments(layout, store, chapter), [layout, store, chapter]);
   // A tablet or a desktop column draws the 860-wide spiral smaller than 860px: the labels grow so they stay 11px on
   // screen (1.3; final audit I-5, M-17: 9.2px at 1024, 10.4px at 1440). A phone sizes them from the measured drawing
   // so they reach 11px by LABELS_AT, whatever the height cap left.
   const font = !box.w ? 12 : phone ? Math.max(12, Math.ceil(11 * SPIRAL.W / (box.w * LABELS_AT)))
      : Math.max(12, Math.ceil(11 * SPIRAL.W / box.w));
   // Ticks across the spine at the year labels (prototype), and today's in the selection colour.
   // The spine's own years: round ones, those with many chapters or events first (owner rule 2026-12-09).
   const ticks = useMemo(() => layout.scale.ticks(12, locale, { notable: layout.notable }), [layout, locale]);
   const todayTick = useMemo(() => spineTicks([ layout.time(new Date().getFullYear()) ], 6), [layout]);
   const restingLabels = useMemo(() => chartLabels(layout, labels, locale, ticks, font), [layout, labels, locale, ticks, font]);
   const fullLabels = useMemo(() => chosenLabels(restingLabels, layout, chapter, chords, locale, font), [restingLabels, layout, chapter, chords, locale, font]);
   // On a phone below the full labels' zoom: a short set at 11px on screen for this zoom (review I-8).
   const shortFont = phone && box.w ? Math.ceil(11 * SPIRAL.W / (box.w * view.k)) : 0;
   const shortLabels = useMemo(() => shortFont ? chosenLabels(chartLabels(layout, labels, locale, ticks, shortFont, true), layout, chapter, [], locale, shortFont, true) : [],
      [layout, labels, locale, ticks, shortFont, chapter]);
   const showText = !phone || (view.k >= LABELS_FROM && !!box.w && font * box.w / SPIRAL.W * view.k >= 11 - 1e-6);
   const labelsToDraw = showText ? fullLabels : shortLabels;
   // A tick across the spine only where a year label is drawn (review n-2); the selected year's in the selection colour.
   const yearTicks = useMemo(() => spineTicks(labelsToDraw.filter(l => l.year !== undefined && !l.bold).map(l => layout.time(l.year!))), [labelsToDraw, layout]);
   const selectedTick = useMemo(() => spineTicks(labelsToDraw.filter(l => l.bold).map(l => layout.time(l.year!)), 6), [labelsToDraw, layout]);
   const bands = useMemo(() => layout.eras.map(e => spiralArc(layout.time(e.lo), layout.time(e.hi), 4)), [layout]);
   const position = chapter && layout.positions.get(chapter.id);
   const visiblePerson = (labels.has('people') && hoveredPerson?.id) || pinnedPerson;

   function hover(item: Hit | null) {
      onHover(item && 'chapter' in item ? item : undefined);
      setHoveredPerson(item && 'born' in item ? item : null);
   }

   function selectChapter(mark: Chapter, tap: boolean) {
      setViewParams({ pin: mark.id });
      onPick?.('chapter', mark.id);
      onHover(undefined);
      const point = layout.positions.get(mark.id);
      if (!tap && !onPick && mark.id !== pinnedChapter?.id && point && chapterTransform.current &&
         (mark.writers.length || mark.writersLabel || mark.prophecies.length)) {
         cards.open(mark, batchedMarkAnchor(chapterTransform.current, () => positions.current.get(mark.id), 3));
      }
   }
   function selectPerson(person: Person, e: React.MouseEvent<SVGElement>) {
      e.stopPropagation();
      if (pan.dragged()) return;
      const active = person.id === pinnedPerson;
      onPerson(active ? null : person.id);
      hover(null);
      if (!active && !isTouchClick(e)) {
         cards.open(person, markAnchor(e.currentTarget));
      }
   }

   useTimeChartWheel(container, factor => {
      // The spiral scale is a desktop control; on phones and touch tablets the wheel zooms the pan-and-zoom layer.
      if (layer) return;
      // Keep even the outermost future zone in the fixed viewBox.
      setZoom(z => Math.max(0.65, Math.min(1.07, z * factor)));
      hover(null);
   });
   function hit(svg: SVGSVGElement, clientX: number, clientY: number, pointerType?: string): Chapter | null {
      const view = layer ? pan.live.current : START;
      const rect = svg.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      // Undo the pan-and-zoom layer (element pixels), then the viewBox scale, then the spiral scale.
      const x = (clientX - rect.left - view.x) / view.k * SPIRAL.W / rect.width;
      const y = (clientY - rect.top - view.y) / view.k * SPIRAL.H / rect.height;
      const radius = pointerType === 'touch' ? Math.max(4.5, TOUCH_SLOP * SPIRAL.W / rect.width / view.k) : 4.5;
      return layout.grid.nearest((x - SPIRAL.CX) / zoom + SPIRAL.CX, (y - SPIRAL.CY) / zoom + SPIRAL.CY, radius);
   }
   function pickPerson(target: EventTarget): Person | null {
      const id = (target as Element).closest('[data-person]')?.getAttribute('data-person');
      const entry = id && store.get(id);
      return entry && entry.kind === 'person' ? entry.row : null;
   }
   // On a phone the full labels wait for 2x and for 11px on screen (design 1.3); until then the short set and the table.
   // usePanZoom works in element pixels; the layer's transform is in viewBox units.
   const unit = box.w ? SPIRAL.W / box.w : 1;
   const actions = useCommittedRef({ hover, selectPerson, hit, isTouchClick });
   const eraNodes = useRef(new Map<string, SVGElement>());
   const personNodes = useRef(new Map<string, SVGGElement>());
   const hatch = useId();
   const eraLayer = useMemo(() => {
      const pickable = (id: string) => ({ 'data-era': id,
         ref: (el: SVGElement | null) => { if (el) eraNodes.current.set(id, el); else eraNodes.current.delete(id); } });
      const band = (z: typeof zones[number]) => z.path && <path key={z.start} d={z.path} fill="none" strokeWidth={44}
         stroke={`var(--spiral-era-stroke, ${z.band === 'gap' ? `url(#${hatch})` : z.band})`} strokeOpacity="var(--spiral-era-opacity, 1)" />;
      return <g>
      <GapHatch id={hatch} />
      <g {...layout.later.length ? pickable(LATER_ERA) : undefined}>{zones.filter(z => z.later).map(band)}</g>
      {zones.filter(z => !z.later).map(band)}
      {layout.eras.map((e, i) => <path key={e.event.id} {...pickable(e.event.id)} d={bands[i]} fill="none" strokeWidth={84}
         stroke="var(--spiral-era-stroke, var(--ink-3))" strokeOpacity={`var(--spiral-era-opacity, ${i % 2 ? 0.11 : 0.05})`} />)}
      <g fill="none" stroke="var(--ink-3)" pointerEvents="none">{zones.map(z => <path key={z.start} d={z.guide} strokeDasharray={z.dash} />)}</g>
   </g>; }, [layout, bands, hatch]);
   const peopleLayer = useMemo(() => labels.has('people') && <g>{layout.arcs.map(({ person, d, edges }) =>
      <g key={person.id} data-person={person.id} data-pinned={false} fill="none" stroke="var(--spiral-person-stroke, var(--ink-2))"
         ref={el => { if (el) personNodes.current.set(person.id, el); else personNodes.current.delete(person.id); }}
         onClick={e => {
            const svg = e.currentTarget.ownerSVGElement;
            // Where a chapter lies on the arc, a pointer still picks the chapter first.
            if (e.detail && svg && actions.current.hit(svg, e.clientX, e.clientY, actions.current.isTouchClick(e) ? 'touch' : undefined)) return;
            actions.current.selectPerson(person, e);
         }}
         onPointerEnter={e => { if (e.pointerType !== 'touch') actions.current.hover(person); }}
         onPointerLeave={() => actions.current.hover(null)}>
         <path d={d} stroke="transparent" strokeWidth={7} pointerEvents="stroke" />
         <g pointerEvents="none" strokeWidth="var(--spiral-person-width, 1.7)"><path d={d} />
            {edges.map((edge, i) => <path key={i} d={edge.d} opacity={edge.opacity} />)}</g>
      </g>)}</g>, [labels, layout, locale, actions]);
   const eventLayer = useMemo(() => labels.has('events') && layout.events.map(({ event, point: [x, y] }) =>
      // The title keeps the full name reachable when the label was left out (too long or no free spot).
      <path key={event.id} d={`M${x},${y - 4}l4,4 -4,4 -4,-4z`} fill={paletteVar(event.color)}><title>{txt(event.title, locale)}</title></path>),
      [labels, layout, locale]);
   const chapterLayer = useMemo(() => [...layout.paths].map(([color, d]) => <path key={color} data-chapter-marks="" d={d} fill={color} />), [layout]);
   useLayoutEffect(() => {
      const node = eraId && eraNodes.current.get(eraId);
      if (!node) return;
      node.style.setProperty('--spiral-era-stroke', 'var(--select)');
      node.style.setProperty('--spiral-era-opacity', '0.2');
      return () => {
         node.style.removeProperty('--spiral-era-stroke');
         node.style.removeProperty('--spiral-era-opacity');
      };
   }, [eraId, eraLayer]);
   useLayoutEffect(() => {
      const pinned = pinnedPerson ? personNodes.current.get(pinnedPerson) : undefined;
      const visible = visiblePerson ? personNodes.current.get(visiblePerson) : undefined;
      const hovered = hoveredPerson;
      if (pinned) {
         pinned.dataset.pinned = 'true';
         pinned.style.setProperty('--spiral-person-stroke', 'var(--select)');
      }
      if (visible) {
         visible.style.setProperty('--spiral-person-width', '3');
         if (visible !== pinned && hovered) visible.style.setProperty('--spiral-person-stroke', paletteVar(hovered.color));
      }
      return () => {
         if (pinned) {
            pinned.dataset.pinned = 'false';
            pinned.style.removeProperty('--spiral-person-stroke');
         }
         if (visible) {
            visible.style.removeProperty('--spiral-person-width');
            visible.style.removeProperty('--spiral-person-stroke');
         }
      };
   }, [pinnedPerson, visiblePerson, peopleLayer, hoveredPerson]);
   const focusable = !!regionLabel;
   /** The zoom buttons keep the selected chapter where it is on screen (review I-8); none selected: the middle. */
   function zoomAnchor(): [ number, number ] | undefined {
      if (!position || !box.w) return undefined;
      const v = pan.live.current, unit = SPIRAL.W / box.w;
      const x = v.x + v.k * (SPIRAL.CX + (position[0] - SPIRAL.CX) * zoom) / unit, y = v.y + v.k * (SPIRAL.CY + (position[1] - SPIRAL.CY) * zoom) / unit;
      return [ Math.max(0, Math.min(box.w, x)), Math.max(0, Math.min(box.h, y)) ];
   }
   return <div className="spiral-well">
      <p className="spiral-focus">{chapter ? <>
         <strong><AppLink href={chapterBibliaMapHref(chapter, params)}>{chapterName(chapter.id, store, locale)}</AppLink></strong> · {chapter.written
            ? t('timeline.spiral.writtenOn', { date: formatDated(chapter.written, locale) })
            : t('timeline.spiral.unverifiedDate')}
      </> : t('timeline.spiral.noSelection')}</p>
      <div className="spiral-drawing" ref={setDrawing} data-zoomed={layer && view.k > 1 ? '' : undefined}
         style={layer ? { touchAction: view.k > 1 ? 'none' : 'pan-y' } : undefined}
         {...focusable && { tabIndex: 0, role: 'region', 'aria-label': regionLabel }}>
         <svg viewBox={`0 0 ${SPIRAL.W} ${SPIRAL.H}`} role="img" aria-label={summary} {...pointer}
            style={font !== 12 ? { '--spiral-font': `${font}px` } as React.CSSProperties : undefined}
            onPointerMove={e => {
               if (e.pointerType === 'touch' || (layer && (e.buttons || pan.dragging()))) return;
               hover(hit(e.currentTarget, e.clientX, e.clientY) ?? pickPerson(e.target));
            }}
            onPointerLeave={() => hover(null)}
            onClick={e => {
               if (pan.dragged()) return;
               const tap = isTouchClick(e);
               const mark = hit(e.currentTarget, e.clientX, e.clientY, tap ? 'touch' : undefined);
               if (mark) selectChapter(mark, tap);
               else {
                  const id = (e.target as Element).closest('[data-era]')?.getAttribute('data-era');
                  if (id) {
                     setViewParams({ era: id });
                     onPick?.('era', id);
                  }
                  hover(null);
               }
            }}>
            <g ref={transformLayer} data-pan-zoom="" transform={layer ? `translate(${view.x * unit} ${view.y * unit}) scale(${view.k})` : undefined}>
               <g ref={chapterTransform} transform={`translate(${SPIRAL.CX} ${SPIRAL.CY}) scale(${zoom}) translate(${-SPIRAL.CX} ${-SPIRAL.CY})`}>
                  {eraLayer}
                  {peopleLayer}
                  <g pointerEvents="none">
                     {yearTicks && <path className="spiral-year-ticks" d={yearTicks} stroke="var(--ink-2)" strokeWidth={1.2} />}
                     {selectedTick && <path className="spiral-selected-year" d={selectedTick} stroke="var(--select)" strokeWidth={2} />}
                     <path className="spiral-today" d={todayTick} stroke="var(--select)" strokeWidth={1.6} />
                     {eventLayer}
                     {[...fulfilments].map(time => <path key={time} data-fulfilment-mark="" d={`M${spiralPoint(time, -6)}L${spiralPoint(time, 6)}`} stroke="var(--gilt)" strokeWidth={3} />)}
                     {chapterLayer}
                     {labelsToDraw.map(({ x, y, text, fill, bold }, i) => <text key={i} className="spiral-label" x={x} y={y} textAnchor="middle" fill={fill}
                        style={showText ? undefined : { fontSize: shortFont }} data-short={showText ? undefined : ''}
                        fontWeight={bold ? 700 : undefined} data-selected-year={bold ? '' : undefined}>{text}</text>)}
                     {position && <circle cx={position[0]} cy={position[1]} r={6} fill="none" stroke="var(--select)" strokeWidth={2} />}
                     {chords.map(({ n, path, forward, end, label }) => <g key={n}>
                        <path d={path} stroke="var(--ink-2)" strokeWidth={1.8} fill="none" strokeDasharray={forward ? '5 3' : undefined} />
                        {end !== label && <path d={`M${end}L${label}`} stroke="var(--ink-2)" />}
                        <circle cx={label[0]} cy={label[1]} r={7} fill="var(--surface)" stroke="var(--ink-2)" />
                        {showText && <text x={label[0]} y={label[1] + 4} textAnchor="middle" fill="var(--ink)">{n}</text>}
                     </g>)}
                  </g>
               </g>
            </g>
         </svg>
         {layer && <div className="spiral-tools">
            <IconButton size="lg" variant="secondary" label={t('verse.graph.zoomIn')} disabled={view.k >= PAN_MAX}
               onClick={() => pan.zoomBy(1.25, zoomAnchor())}><Plus size={20} aria-hidden="true" /></IconButton>
            <IconButton size="lg" variant="secondary" label={t('verse.graph.zoomOut')} disabled={view.k <= PAN_MIN}
               onClick={() => pan.zoomBy(0.8, zoomAnchor())}><Minus size={20} aria-hidden="true" /></IconButton>
            <IconButton size="lg" variant="secondary" label={t('timeline.spiral.reset')}
               disabled={view.k === 1 && view.x === 0 && view.y === 0 && zoom === 1}
               onClick={() => { pan.setView(START); setZoom(1); }}><RotateCcw size={20} aria-hidden="true" /></IconButton>
         </div>}
         {card && ('chapter' in card.item
            ? <ChartCard anchor={card.anchor} name={chapterName(card.item.id, store, locale)} dialog={cards.dialog} onClose={closeCard}
               details="spiral-chapter-details">
               <strong>{chapterName(card.item.id, store, locale)}</strong>
               {(card.item.writers.length > 0 || card.item.writersLabel) &&
                  <div>{t('timeline.entry.writer')} · {chapterWriter(card.item, store, locale)}</div>}
               {card.item.prophecies.map((id, i) => <div key={id}>{prophecyName(id, i, store, locale)}</div>)}
               <ReviewMark review={card.item.review} /><UnverifiedLinksNote count={card.item.unverifiedLinks} />
            </ChartCard>
            : <ChartCard anchor={card.anchor} name={txt(card.item.name, locale)} dialog={cards.dialog} onClose={closeCard}>
               <strong>{txt(card.item.name, locale)}</strong><div>{personDates(card.item, locale)}</div>
            </ChartCard>)}
      </div>
      <div className="spiral-well-foot"><LegendDisclosure><Legend /></LegendDisclosure></div>
   </div>;
}
