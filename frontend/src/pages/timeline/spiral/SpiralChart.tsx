import { Minus, Plus, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { IconButton } from '../../../components/ui/Button';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { bookName, translate, useLocale, useT, type Locale } from '../../../i18n';
import type { Chapter, Person } from '../../../timeline/contract';
import type { TimelineStore } from '../../../timeline/data/store';
import { bookTextColor, chapterColor, paletteVar } from '../../../timeline/format/colors';
import { chapterName } from '../../../timeline/format/entries';
import { txt } from '../../../timeline/format/text';
import { createLabelBoxes, textWidth } from '../../../timeline/scale/packing';
import { ChartCard, isTouchClick, markAnchor, markButton, useChartCard } from '../../../timeline/ui/ChartCard';
import { UnverifiedLinksNote } from '../../../timeline/ui/UnverifiedLinksNote';
import { ReviewMark } from '../../../timeline/ui/ReviewMark';
import { usePanZoom, type PanZoomView } from '../../../timeline/ui/panZoom';
import { useCommittedRef } from '../../../timeline/ui/useCommittedRef';
import { useTimeChartWheel } from '../../../timeline/ui/wheel';
import { setViewParams } from '../../../timeline/urlState';
import { LegendDisclosure, sectionLegend } from '../../../timeline/ui/DotLegend';
import { chapterWriter, personDates, prophecyName } from './SpiralPanels';
import { formatYear, singleYear } from '../../../timeline/format/dates';
import { tickLabel, type Tick } from '../../../timeline/scale/ticks';
import { SPIRAL, chapterFulfilments, referenceChords, spineTicks, spiralArc, spiralPoint, spiralTickYears, spiralYearLabels, type SpiralEra, type SpiralLayout } from './spiralGeometry';

export const LABELS = ['books', 'events', 'people', 'eras', 'years'] as const;
export type Label = typeof LABELS[number];
type Hit = Chapter | Person;

const zones = [
   { start: 0, end: 1 }, { start: 1, end: 1.03, band: '--zone-gap', dash: '2 4' },
   { start: 1.03, end: 1.11, band: '--zone-modern' }, { start: 1.11, end: 1.17, band: '--zone-gap', dash: '1 4' },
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
/**
 * `font` is the label size in viewBox units: 12, or more where the drawing is scaled down (a tablet, design 1.3).
 * `short`: a phone below the zoom where every label fits (review I-8): only "Today", the selected year and the era
 * boundary years that fit, so the spiral has years from the first view.
 */
export function chartLabels(layout: SpiralLayout, labels: Set<Label>, locale: Locale, chords: ReturnType<typeof referenceChords>, ticks: readonly Tick[], font = 12, short = false) {
   const boxes = createLabelBoxes();
   const bookBoxes = createLabelBoxes();
   for (const { label: [x, y] } of chords) boxes.fits(x - 9, y - 9, 18, 18);
   /** `year`: a year label on the spine (it gets a tick across the spine, review n-2); `bold`: the selected chapter's year. */
   const placed: Array<{ text: string; x: number; y: number; fill: string; year?: number; bold?: boolean }> = [];
   const em = font / 12;
   const marks = [...layout.positions.values(), ...(labels.has('events') ? layout.events.map(e => e.point) : [])];
   // Free-standing labels yield to the spine and marks. Year labels intentionally annotate the spine itself.
   function place(t: number, offset: number, text: string, fill = 'var(--ink-2)', clearOfMarks = false, extra: { year?: number; bold?: boolean } = {}, book?: { needsSpace: boolean }): boolean {
      // The short set's labels are large in drawing units: their distance from the spine grows with them.
      const [x, y] = spiralPoint(t, short && offset < 0 ? offset * em : offset), width = textWidth(text, font, extra.bold ? 700 : 400);
      const left = x - width / 2, top = y - 11 * em, height = 15 * em;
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
      placed.push({ x, y, text, fill, ...extra });
      return true;
   }
   // The selected chapter's year (review I-1): first, exact, bold in the selection colour; book and era labels give
   // way. Inside the spine, else outside, else at its spot whatever it covers: it is always labelled.
   const selected = ticks.find(tick => tick.kind === 'selected');
   if (selected) {
      const t = layout.time(selected.year), text = formatYear(selected.year, locale), extra = { year: selected.year, bold: true };
      // Year labels that would sit under it inside the spine (607 beside 625): the selected one takes the first spot
      // clear of them, outside the spine if need be, so both show (design re-review N-3).
      const box = (at: number, offset: number, label: string, bold = false) => {
         const [ x, y ] = spiralPoint(at, short && offset < 0 ? offset * em : offset), w = textWidth(label, font, bold ? 700 : 400);
         return { left: x - w / 2 - 2, right: x + w / 2 + 2, top: y - 11 * em - 2, bottom: y + 4 * em + 2 };
      };
      const others = !labels.has('years') ? [] : (short ? layout.eras.flatMap(era => [ era.lo, era.hi ]) : spiralTickYears(ticks))
         .filter(year => year !== selected.year).map(year => box(layout.time(year), -9, tickLabel(year, locale, false)));
      const clear = (offset: number) => {
         const own = box(t, offset, text, true);
         return !others.some(b => b.left < own.right && own.left < b.right && b.top < own.bottom && own.top < b.bottom);
      };
      const all = [ -9, 9, 16, 24, -22 ];
      const spots = [ ...all.filter(clear), ...all.filter(offset => !clear(offset)) ];
      if (!spots.some(offset => place(t, offset, text, 'var(--select)', false, extra))) {
         const [ x, y ] = spiralPoint(t, short ? -9 * em : -9);
         placed.push({ x, y, text, fill: 'var(--select)', ...extra });
         const width = textWidth(text, font, 700);
         boxes.fits(x - width / 2, y - 11 * em, width, 15 * em, 0);
      }
   }
   // Today, in the selection colour (prototype "oggi"): placed first so it is always there.
   place(layout.time(new Date().getFullYear()), 22, translate(locale, 'timeline.entry.today'), 'var(--select)');
   if (short) {
      // The era years follow the "Years" switch, as the full labels do (code re-review m-2).
      if (!labels.has('years')) return placed;
      const bounds = [ ...new Set(layout.eras.flatMap(era => [ era.lo, era.hi ])) ].filter(year => year !== selected?.year);
      spiralYearLabels(bounds, locale, (year, text) => place(layout.time(year), -9, text, 'var(--ink-2)', false, { year }));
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
      const placeBook = (at: number) => place(t, at, name, color, true, {}, packing);
      if ([offset, offset + 8, offset + 16].some(placeBook)) continue;
      // The mark and spine guard is for free labels; a book keeps its old spot when no guarded one is free (design N-1).
      if (place(t, 35, name, color, false, {}, packing)) continue;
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
      spiralYearLabels(spiralTickYears(ticks).filter(year => year !== selected?.year), locale,
         (year, text) => place(layout.time(year), -9, text, 'var(--ink-2)', false, { year }));
   }
   return placed;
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

export function SpiralChart({ store, layout, labels, era, chapter, summary, onHover, pinnedChapter, pinnedPerson, onPerson, onPick, viewport, regionLabel }: {
   store: TimelineStore; layout: SpiralLayout; labels: Set<Label>; era?: SpiralEra; chapter?: Chapter; summary: string;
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
   const cards = useChartCard<Hit>();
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
   useEffect(closeCard, [closeCard, store, labels, view, zoom]);
   const card = cards.card && ('chapter' in cards.card.item ? cards.card.item.id === pinnedChapter?.id :
      cards.card.item.id === pinnedPerson) ? cards.card : null;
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
   // The spine's year ticks, once per render: round years, years with many chapters or events first, the selected
   // chapter's year exact (owner rule 2026-12-09).
   // Only a date that names one year (exact or circa) is an exact tick: a range never is (PM ruling).
   const chapterYear = chapter ? singleYear(chapter.written) : null;
   const selectedYears = useMemo(() => chapterYear === null ? undefined : [ chapterYear ], [chapterYear]);
   // The selected year's tick joins the years the spiral would show anyway: ticks() spaces on its straight scale and
   // would drop 607 beside 625, while on the spiral they can both fit (design re-review N-3; chartLabels decides).
   const ticks = useMemo(() => {
      const plain = layout.scale.ticks(12, locale, { notable: layout.notable });
      if (!selectedYears) return plain;
      const chosen = layout.scale.ticks(12, locale, { notable: layout.notable, selected: selectedYears }).filter(tick => tick.kind === 'selected');
      return [ ...chosen, ...plain.filter(tick => !chosen.some(c => c.year === tick.year)) ];
   }, [layout, locale, selectedYears]);
   const todayTick = useMemo(() => spineTicks([ layout.time(new Date().getFullYear()) ], 6), [layout]);
   const fullLabels = useMemo(() => chartLabels(layout, labels, locale, chords, ticks, font), [layout, labels, locale, chords, ticks, font]);
   // On a phone below the full labels' zoom: a short set at 11px on screen for this zoom (review I-8).
   const shortFont = phone && box.w ? Math.ceil(11 * SPIRAL.W / (box.w * view.k)) : 0;
   const shortLabels = useMemo(() => shortFont ? chartLabels(layout, labels, locale, [], ticks, shortFont, true) : [],
      [layout, labels, locale, ticks, shortFont]);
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

   function selectChapter(mark: Chapter, tap: boolean, trigger?: SVGElement) {
      setViewParams({ pin: mark.id });
      if (tap) onPick?.('chapter', mark.id);
      onHover(undefined);
      const point = layout.positions.get(mark.id);
      if (!tap && point && (mark.writers.length || mark.writersLabel || mark.prophecies.length)) {
         cards.open(mark, markAnchor(trigger ?? chapterTransform.current!, point));
      }
   }
   function selectPerson(person: Person, e: React.MouseEvent<SVGElement>) {
      e.stopPropagation();
      if (pan.dragged()) return;
      const active = person.id === pinnedPerson;
      onPerson(active ? null : person.id);
      hover(null);
      if (!active && !isTouchClick(e)) {
         // People are drawn as arcs without text labels. Use an actual point on the arc, not its bounding-box centre.
         const path = e.currentTarget.querySelector('path');
         const middle = path?.getPointAtLength?.(path.getTotalLength() / 2);
         cards.open(person, middle ? markAnchor(e.currentTarget, [middle.x, middle.y]) : markAnchor(e.currentTarget));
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
   const actions = useCommittedRef({ hover, selectPerson, hit });
   // The dots share paths for performance. One roving keyboard target reaches them without adding a node per chapter.
   const keyboardChapters = useMemo(() => [...layout.positions.keys()], [layout]);
   const [keyboardId, setKeyboardId] = useState<string>();
   const keyboardChapter = store.get(keyboardId ?? pinnedChapter?.id ?? keyboardChapters[0]);
   const keyboardPoint = keyboardChapter?.kind === 'chapter' && layout.positions.get(keyboardChapter.row.id);
   const eraNodes = useRef(new Map<string, SVGPathElement>());
   const personNodes = useRef(new Map<string, SVGGElement>());
   const eraLayer = useMemo(() => <g>
      {zones.map(z => z.path && <path key={z.start} d={z.path} fill="none" stroke={`var(${z.band})`} strokeWidth={44} />)}
      {layout.eras.map((e, i) => <path key={e.event.id} data-era={e.event.id} d={bands[i]} fill="none" strokeWidth={84}
         ref={el => { if (el) eraNodes.current.set(e.event.id, el); else eraNodes.current.delete(e.event.id); }}
         stroke="var(--spiral-era-stroke, var(--ink-3))" strokeOpacity={`var(--spiral-era-opacity, ${i % 2 ? 0.11 : 0.05})`} />)}
      <g fill="none" stroke="var(--ink-3)" pointerEvents="none">{zones.map(z => <path key={z.start} d={z.guide} strokeDasharray={z.dash} />)}</g>
   </g>, [layout, bands]);
   const peopleLayer = useMemo(() => labels.has('people') && <g>{layout.arcs.map(({ person, d, edges }) =>
      <g key={person.id} data-person={person.id} data-pinned={false} fill="none" stroke="var(--spiral-person-stroke, var(--ink-2))"
         ref={el => { if (el) personNodes.current.set(person.id, el); else personNodes.current.delete(person.id); }}
         {...markButton(txt(person.name, locale), e => {
            const svg = e.currentTarget.ownerSVGElement;
            // Where a chapter lies on the arc, a pointer still picks the chapter first.
            if (e.detail && svg && actions.current.hit(svg, e.clientX, e.clientY, (e.nativeEvent as PointerEvent).pointerType)) return;
            actions.current.selectPerson(person, e);
         })}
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
      const node = era && eraNodes.current.get(era.event.id);
      if (!node) return;
      node.style.setProperty('--spiral-era-stroke', 'var(--select)');
      node.style.setProperty('--spiral-era-opacity', '0.2');
      return () => {
         node.style.removeProperty('--spiral-era-stroke');
         node.style.removeProperty('--spiral-era-opacity');
      };
   }, [era, eraLayer]);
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
      <div className="spiral-drawing" ref={setDrawing} data-zoomed={layer && view.k > 1 ? '' : undefined}
         style={layer ? { touchAction: view.k > 1 ? 'none' : 'pan-y' } : undefined}
         {...focusable && { tabIndex: 0, role: 'region', 'aria-label': regionLabel }}>
         <svg viewBox={`0 0 ${SPIRAL.W} ${SPIRAL.H}`} role="group" aria-label={summary}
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
                     if (tap) onPick?.('era', id);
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
                  {keyboardPoint && keyboardChapter?.kind === 'chapter' && (() => {
                     const mark = keyboardChapter.row;
                     const button = markButton(chapterName(mark.id, store, locale), e => {
                        e.stopPropagation();
                        selectChapter(mark, false, e.currentTarget);
                     });
                     return <circle cx={keyboardPoint[0]} cy={keyboardPoint[1]} r={6} className="spiral-keyboard-mark"
                        fill="none" pointerEvents="none" {...button} onKeyDown={e => {
                           const step = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 :
                              e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : 0;
                           if (!step) { button.onKeyDown(e); return; }
                           e.preventDefault();
                           const i = keyboardChapters.indexOf(mark.id);
                           setKeyboardId(keyboardChapters[(i + step + keyboardChapters.length) % keyboardChapters.length]);
                        }} />;
                  })()}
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
            ? <ChartCard anchor={card.anchor} name={chapterName(card.item.id, store, locale)} dialog={cards.dialog} onClose={cards.dismiss}
               details="spiral-chapter-details">
               <strong>{chapterName(card.item.id, store, locale)}</strong>
               {(card.item.writers.length > 0 || card.item.writersLabel) &&
                  <div>{t('timeline.entry.writer')} · {chapterWriter(card.item, store, locale)}</div>}
               {card.item.prophecies.map((id, i) => <div key={id}>{prophecyName(id, i, store, locale)}</div>)}
               <ReviewMark review={card.item.review} /><UnverifiedLinksNote count={card.item.unverifiedLinks} />
            </ChartCard>
            : <ChartCard anchor={card.anchor} name={txt(card.item.name, locale)} dialog={cards.dialog} onClose={cards.dismiss}>
               <strong>{txt(card.item.name, locale)}</strong><div>{personDates(card.item, locale)}</div>
            </ChartCard>)}
      </div>
      <div className="spiral-well-foot"><LegendDisclosure><Legend /></LegendDisclosure></div>
   </div>;
}
