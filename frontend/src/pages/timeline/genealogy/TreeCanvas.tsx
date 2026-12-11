import { flushSync } from 'react-dom';
import { LocateFixed, Maximize, Minus, Plus } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { IconButton } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { useLocale, useT } from '../../../i18n';
import { cx } from '../../../lib/cx';
import { paletteVar } from '../../../timeline/format/colors';
import { txt } from '../../../timeline/format/text';
import { textWidth } from '../../../timeline/scale/packing';
import { ChartTable } from '../../../timeline/ui/ChartTable';
import { LegendDisclosure } from '../../../timeline/ui/DotLegend';
import { useTimelineNarrow } from '../../../timeline/ui/TimelineFilters';
import { usePanZoom, type PanZoomView } from '../../../timeline/ui/panZoom';
import { fitZoom, limitOffset, OPEN_REACH, openHeight, openView, packPills, type Highlight, type TreeLayout, type TreeNode, type TreePill } from './treeLayout';

interface TreeCoverage { left: number; right: number; top: number; bottom: number }
function treeCoverage({ x, y, k }: PanZoomView, { w, h }: { w: number; h: number }, margin: number): TreeCoverage {
   return { left: (-x - w * margin) / k, right: (w * (1 + margin) - x) / k,
      top: (-y - h * margin) / k, bottom: (h * (1 + margin) - y) / k };
}

interface Props {
   layout: TreeLayout; selected: string; summary: string; select(id: string): void; toggleRun(pill: TreePill): void;
   /** The selected person's name, for the message shown when they have no node in this tree. */
   name: string;
   /** Receives the viewport element: the focus target when a sheet opened from the tree closes. */
   viewportRef?: React.RefObject<HTMLDivElement | null>;
   /** What "Light up" shows: the opening view frames those people (design review I-9). */
   highlight?: Highlight;
}
const legend = ['blood', 'legal', 'gapBlood', 'gapLegal'] as const;
/** Phones: the tools sit inside the viewport and the bar above it goes (design §5.11). */
/**
 * The phone tree (a short viewport with floating tools) on phones and on every touch screen: a 960px-high viewport that
 * takes every touch would trap the page's scroll on a tablet (design 1.2, 5.11).
 */
const PHONE = '(max-width: 760px), (pointer: coarse)';
/** The phone tree's label size on screen, at every zoom (design 1.3). */
const PHONE_FONT = 11;
/** Phones and touch: the pills that open or close generations get a 44px target. */
const TAP = '(max-width: 760px), (pointer: coarse)';
/** Below this zoom (desktop) the tree is an overview: no pills, only the highlighted names, whole (review m-9). */
const OVERVIEW = 0.6;
/** How far (screen px) a pill may be pushed from its link before it is left out (code re-review m-3). */
const PILL_SHIFT = 48;

function FamilyTable({ layout, summary }: Pick<Props, 'layout' | 'summary'>): React.ReactElement {
   const t = useT(), locale = useLocale();
   const rows = useMemo(() => {
      const byId = new Map(layout.nodes.map(n => [n.id, n]));
      const incoming = new Map<string, Array<{ name: string; kind: string }>>();
      function add(to: string, from: string, kind: string) {
         const entry = { name: txt(byId.get(from)!.person.name, locale), kind };
         const list = incoming.get(to);
         if (list) list.push(entry);
         else incoming.set(to, [entry]);
      }
      for (const link of layout.links) {
         const gap = link.via === 'ancestor';
         const key = gap ? (link.kind === 'legal' ? 'gapLegal' : 'gapBlood') : link.kind;
         const kind = link.hiddenCount ? t(`timeline.genealogy.kind.${link.kind}`) + ' · ' +
            t('timeline.genealogy.hidden', { count: link.hiddenCount }) : t(`timeline.genealogy.legend.${key}`);
         add(link.to, link.from, link.hiddenCount && gap ? kind + ' · ' + t('timeline.genealogy.gap', { count: 1 }) : kind);
      }
      for (const pair of layout.spouses) add(pair.b, pair.a, t('timeline.genealogy.spouse'));
      return layout.nodes.flatMap(n => (incoming.get(n.id) ?? [{ name: '—', kind: '—' }]).map(link => ({
         person: txt(n.person.name, locale), generation: String(n.row + 1), linked: link.name, kind: link.kind,
      })));
   }, [layout, t, locale]);
   return <ChartTable caption={summary} columns={[
      { key: 'person', label: t('timeline.kind.person') }, { key: 'generation', label: t('timeline.genealogy.generation') },
      { key: 'linked', label: t('timeline.genealogy.linkedTo') }, { key: 'kind', label: t('timeline.genealogy.linkKind') },
   ]} rows={rows} />;
}

/** The tree, or a message in its place when the selected person has no node in the tree shown. */
export function TreeCanvas(props: Props): React.ReactElement {
   const t = useT();
   if (props.layout.nodes.some(n => n.id === props.selected)) return <TreeView {...props} />;
   return <div className="gen-well gen-empty">
      <EmptyState title={t('timeline.genealogy.notInTree', { name: props.name })} />
   </div>;
}

function TreeView({ layout, selected, summary, select, toggleRun, viewportRef, highlight = 'anc' }: Props): React.ReactElement {
   const t = useT(), locale = useLocale();
   const phone = useMediaQuery(PHONE), tap = useMediaQuery(TAP);
   // Narrow, a tap on a name opens the selection sheet at once: a second tap would land on its scrim.
   const narrow = useTimelineNarrow();
   const ref = useRef<HTMLDivElement | null>(null);
   const [size, setSize] = useState({ w: 800, h: 700 });
   useLayoutEffect(() => {
      function measure() {
         const box = ref.current!.getBoundingClientRect();
         if (box.width && box.height) setSize(s => s.w === box.width && s.h === box.height ? s : { w: box.width, h: box.height });
      }
      measure();
      const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
      observer?.observe(ref.current!);
      window.addEventListener('resize', measure);
      return () => { observer?.disconnect(); window.removeEventListener('resize', measure); };
   }, []);
   const { fit, min, max } = fitZoom(layout, size);
   // A short opening band: the box shrinks to it (desktop; the phone tree has its own short box), review I-9.
   const boxHeight = useMemo(() => phone ? undefined : openHeight(layout.nodes, layout.nodes.find(n => n.id === selected)!, size.w, highlight),
      [phone, layout, selected, size.w, highlight]);
   const byId = useMemo(() => new Map(layout.nodes.map(n => [n.id, n])), [layout]);
   const target = byId.get(selected)!;
   function centred(k: number): PanZoomView {
      return { k, x: size.w / 2 - target.x * k, y: size.h / 2 - target.y * k };
   }
   /** Opening a person: centred across, the generations above them from the top of the box (not its middle). */
   function opened(k: number): PanZoomView { return openView(layout.nodes, target, size, k, highlight); }
   function clamp({ x, y, k }: PanZoomView): PanZoomView {
      return { k, x: limitOffset(x, size.w, layout.width * k), y: limitOffset(y, size.h, layout.height * k, OPEN_REACH) };
   }
   const layer = useRef<SVGGElement>(null);
   const [expanded, setExpanded] = useState<{ from: PanZoomView; coverage: TreeCoverage } | null>(null);
   const coverageRef = useRef<TreeCoverage>(treeCoverage(centred(1), size, 1));
   // The opening view is worked out once, on mount (review I-1): usePanZoom reads `initial` only then, and openView
   // tries many windows. Later openings go through the layout effect below.
   const [ initial ] = useState(() => clamp(opened(1)));
   const pan = usePanZoom({ min, programmaticMin: Math.min(min, fit), max, initial, clamp,
      draw(v) {
         const next = treeCoverage(v, size, 0), current = coverageRef.current;
         if (next.left < current.left || next.right > current.right || next.top < current.top || next.bottom > current.bottom) {
            // Update only the visible set before the ref can paint uncovered space.
            const coverage = treeCoverage(v, size, 1);
            flushSync(() => setExpanded({ from: pan.view, coverage }));
         }
         layer.current?.setAttribute('transform', `translate(${v.x} ${v.y}) scale(${v.k})`);
      } });
   const coverage = expanded?.from === pan.view ? expanded.coverage : treeCoverage(pan.view, size, 1);
   useLayoutEffect(() => { coverageRef.current = coverage; }, [coverage]);
   function wholeTree() {
      pan.setView(centred(fit));
   }
   const bind = useCallback((el: HTMLDivElement | null) => {
      ref.current = el;
      if (viewportRef) viewportRef.current = el;
      pan.bind(el);
   }, [pan.bind, viewportRef]);
   useLayoutEffect(() => {
      pan.setView(opened(pan.view.k));
   }, [selected, target.x, target.y, layout.width, layout.height, size, highlight]);
   const { x, y, k } = pan.view;
   function inView(left: number, top: number, w: number, h: number) {
      return left + w >= coverage.left && left <= coverage.right &&
         top + h >= coverage.top && top <= coverage.bottom;
   }
   const visible = new Set(layout.nodes.filter(n => inView(n.x - 8, n.y - 8, 16, 16)).map(n => n.id));
   function visibleEdge(from: string, to: string) {
      const a = byId.get(from), b = byId.get(to);
      return a && b && inView(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(a.x - b.x), Math.abs(a.y - b.y));
   }
   const spouses = layout.spouses.filter(pair => visibleEdge(pair.a, pair.b));
   const married = new Set(spouses.flatMap(pair => [pair.a, pair.b]));
   const closeBelow = new Map(layout.pills.filter(p => p.kind === 'close').map(p => [p.child, p]));
   // Delay the single click only where a double click has a second meaning.
   const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
   function cancelClick() { if (pending.current !== null) clearTimeout(pending.current); }
   useEffect(() => cancelClick, [layout]);
   function clickName(id: string) {
      if (pan.dragged()) return;
      cancelClick();
      if (closeBelow.has(id) && !narrow) pending.current = setTimeout(() => select(id), 350);
      else select(id);
   }
   // Keep the readable names whole. When a zoom or a crowded row leaves no room, dots remain
   // selectable and the selected name and highlighted names get first choice of space.
   const font = phone ? PHONE_FONT / k : Math.max(11, 8.5 / k);
   const declutter = phone && layout.rowH * k < PHONE_FONT * 1.2;
   const overview = !phone && k < OVERVIEW;
   const pillHeight = declutter ? 14 : Math.max(14, font + 2);
   const labelX = (n: TreeNode) => n.x + (n.id === selected ? Math.max(12, 12 / k) : 10);
   function labelBox(n: TreeNode, name: string) {
      return { x: labelX(n), y: n.y - font * 0.6,
         w: textWidth(name, font, n.lit ? 650 : 400), h: font * 1.2 };
   }
   const pillWidth = (p: TreePill) => declutter ? p.w : Math.max(p.w, textWidth(p.label, font) + 8);
   const shown = overview ? [] : layout.pills.map(p => {
      const w = pillWidth(p);
      const left = p.after ? p.after.x + pillWidth(p.after) / 2 + 4 / k : p.x - w / 2;
      return { p, w, left };
   }).filter(({ p, w, left }) => inView(left - PILL_SHIFT / k, p.y - pillHeight / 2, w + 2 * PILL_SHIFT / k, pillHeight));
   const activeBox = labelBox(target, txt(target.person.name, locale));
   const packed = packPills(shown.map(({ p, w, left }) => ({ left, w, y: p.y, fixed: p.kind === 'hidden' })),
      [{ left: activeBox.x, right: activeBox.x + activeBox.w, top: activeBox.y, bottom: activeBox.y + activeBox.h }],
      pillHeight, 4 / k, PILL_SHIFT / k);
   const pills = shown.flatMap((pill, i) => {
      const left = packed[i];
      return left !== null && inView(left, pill.p.y - pillHeight / 2, pill.w, pillHeight) ? [{ ...pill, left }] : [];
   });
   const labels = new Map<string, string>();
   const candidates = layout.nodes.filter(n => n.id === selected || (!declutter && (!overview || n.lit)));
   const lit = candidates.filter(n => n.lit);
   const first = lit.reduce<TreeNode | undefined>((a, n) => !a || n.row < a.row ? n : a, undefined);
   const last = lit.reduce<TreeNode | undefined>((a, n) => !a || n.row > a.row ? n : a, undefined);
   const obstacles: Array<{ x: number; y: number; w: number; h: number; pad: number }> = [];
   for (const n of layout.nodes) {
      if (!visible.has(n.id)) continue;
      const rx = n.id === selected ? 10 : married.has(n.id) ? 8 : 5;
      const ry = n.id !== selected && married.has(n.id) ? 6 : rx;
      obstacles.push({ x: n.x - rx, y: n.y - ry, w: rx * 2, h: ry * 2, pad: 1 / k });
   }
   for (const { p, w, left } of pills) obstacles.push({ x: left, y: p.y - pillHeight / 2, w, h: pillHeight, pad: 0 });
   for (const n of new Set([target, first, last, ...lit, ...candidates])) {
      if (!n) continue;
      const name = txt(n.person.name, locale);
      const { x, y, w, h } = labelBox(n, name);
      if (!inView(x, y, w, h)) continue;
      if (n.id !== selected && obstacles.some(b =>
         x + w + b.pad > b.x && b.x + b.w + b.pad > x && y + h + b.pad > b.y && b.y + b.h + b.pad > y)) continue;
      obstacles.push({ x, y, w, h, pad: 2 / k });
      labels.set(n.id, name);
   }
   function clickPill(p: TreePill) { if (!pan.dragged() && p.kind !== 'gap') toggleRun(p); }
   // Touch: a transparent 44px target behind each pill that opens or closes generations. It is drawn
   // under the people, so a tap on a dot or a name next to the pill still selects that person.
   const hit = 44 / k;
   const zoomOut = () => pan.zoomBy(0.8), zoomIn = () => pan.zoomBy(1.25), centre = () => pan.setView(centred(k));
   return <>
      {!phone && <div className="tl-zoom gen-viewbar">
         <button type="button" aria-label={t('verse.graph.zoomOut')} disabled={k <= min} onClick={zoomOut}>−</button>
         <output className="gen-zoom" aria-label={t('timeline.zoom.level')}>{Math.round(k * 100)}%</output>
         <button type="button" aria-label={t('verse.graph.zoomIn')} disabled={k >= max} onClick={zoomIn}>+</button>
         <button type="button" onClick={wholeTree}>{t('timeline.genealogy.wholeTree')}</button>
         <button type="button" onClick={centre}>{t('timeline.genealogy.centre')}</button>
         {/* Narrow, the hint is in "About this view" (design §4.1). */}
         {!narrow && <span className="caption">{t('timeline.genealogy.hint')}</span>}
      </div>}
      {/* A short opening band: the box shrinks to it, never under MIN_BOX (review I-9, prototype hv). */}
      <div className="gen-well"><div className="gen-viewport" ref={bind} tabIndex={0} role="region" aria-label={t('timeline.genealogy.title')}
         style={boxHeight ? { maxHeight: boxHeight } : undefined}>
         <svg role="img" aria-label={summary} width="100%" height="100%">
            <g ref={layer} data-tree-drawing="" transform={`translate(${x} ${y}) scale(${k})`}>
               {layout.links.map((link, i) => visibleEdge(link.from, link.to) &&
                  <path key={i} className={cx('gen-link', link.lit && 'gen-lit')} d={link.d} strokeDasharray={link.dash} />)}
               {spouses.map(pair => <path key={pair.a + '/' + pair.b} className="gen-spouse" d={pair.d} />)}
               {tap && pills.map(({ p, w, left }) => p.kind !== 'gap' && <rect key={p.id} className="gen-pill-hit"
                  x={left + w / 2 - Math.max(w, hit) / 2} y={p.y - hit / 2} width={Math.max(w, hit)} height={hit} onClick={() => clickPill(p)} />)}
               {layout.nodes.map(n => {
                  const active = n.id === selected;
                  const name = txt(n.person.name, locale), label = labels.get(n.id);
                  if (!visible.has(n.id) && !label) return null;
                  const color = n.onTimeline ? paletteVar(n.person.color) : 'var(--ink-3)';
                  const hollow = n.person.sex === 'female';
                  return <g key={n.id} className={cx('gen-person', n.lit && 'gen-lit')} onClick={() => clickName(n.id)}
                     onDoubleClick={() => { const pill = closeBelow.get(n.id); if (pill && !pan.dragged()) { cancelClick(); toggleRun(pill); } }}>
                     <title>{name}</title>
                     {visible.has(n.id) && <>
                        {active && <circle cx={n.x} cy={n.y} r={10} className="gen-halo" />}
                        {/* The ring stays wide enough for the spouse links without touching row markers. */}
                        {married.has(n.id) && <ellipse cx={n.x} cy={n.y} rx={8} ry={6} className="gen-spouse" />}
                        <circle cx={n.x} cy={n.y} r={active ? 6 : 4.5} fill={hollow ? 'var(--bg-sunken)' : color}
                           stroke={hollow ? color : 'var(--bg-sunken)'} strokeWidth={hollow ? (active ? 2.8 : 1.8) : 1} />
                     </>}
                     {label && <text x={labelX(n)} y={n.y} dominantBaseline="central" fontSize={font}>{label}</text>}
                  </g>;
               })}
               {pills.map(({ p, w, left }) => <g key={p.id} className={cx('gen-pill', p.kind !== 'gap' && 'gen-clickable')}
                  onClick={() => clickPill(p)}>
                  <title>{p.kind === 'gap' ? t('timeline.genealogy.gap', { count: 1 }) : p.title}</title>
                  <rect x={left} y={p.y - pillHeight / 2} width={w} height={pillHeight} rx={pillHeight / 2} strokeDasharray={p.dash} />
                  {!declutter && <text x={left + w / 2} y={p.y} textAnchor="middle" dominantBaseline="central" fontSize={font}>{p.label}</text>}
               </g>)}
            </g>
         </svg>
      </div>
      {phone && <>
         <output className="gen-zoom gen-zoom-float" aria-label={t('timeline.zoom.level')}>{Math.round(k * 100)}%</output>
         <div className="gen-tools">
            <IconButton variant="secondary" label={t('verse.graph.zoomIn')} disabled={k >= max} onClick={zoomIn}>
               <Plus size={20} aria-hidden="true" /></IconButton>
            <IconButton variant="secondary" label={t('verse.graph.zoomOut')} disabled={k <= min} onClick={zoomOut}>
               <Minus size={20} aria-hidden="true" /></IconButton>
            <IconButton variant="secondary" label={t('timeline.genealogy.wholeTree')} onClick={wholeTree}>
               <Maximize size={20} aria-hidden="true" /></IconButton>
            <IconButton variant="secondary" label={t('timeline.genealogy.centre')} onClick={centre}>
               <LocateFixed size={20} aria-hidden="true" /></IconButton>
         </div>
      </>}
      </div>
      <LegendDisclosure><div className="gen-legend">{legend.map(key => <span key={key}>
         <i aria-hidden="true" className={cx('gen-sample', (key === 'legal' || key === 'gapLegal') && 'gen-legal')}>
            {(key === 'gapBlood' || key === 'gapLegal') && <b>⋯</b>}</i>{t(`timeline.genealogy.legend.${key}`)}</span>)}</div></LegendDisclosure>
      <p className="caption">{t('timeline.genealogy.caption')}</p>
      <FamilyTable layout={layout} summary={summary} />
   </>;
}
