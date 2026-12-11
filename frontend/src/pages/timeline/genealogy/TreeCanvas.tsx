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
import { ChartTable } from '../../../timeline/ui/ChartTable';
import { LegendDisclosure } from '../../../timeline/ui/DotLegend';
import { useTimelineNarrow } from '../../../timeline/ui/TimelineFilters';
import { usePanZoom, type PanZoomView } from '../../../timeline/ui/panZoom';
import { fitZoom, limitOffset, OPEN_REACH, openHeight, openView, type Highlight, type TreeLayout, type TreePill } from './treeLayout';

import { drawTree, type MeasureName } from './treeDrawing';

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
/** Phones and touch: the pills that open or close generations get a 44px target. */
const TAP = '(max-width: 760px), (pointer: coarse)';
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

/** SVG text uses the same variable font as the canvas measurer. Re-run after
 * localized faces load so the label boxes never keep fallback-font widths. */
function useNameMeasure(ref: React.RefObject<HTMLDivElement | null>): MeasureName | undefined {
   const [measure, setMeasure] = useState<MeasureName>();
   useLayoutEffect(() => {
      if (!ref.current || typeof CanvasRenderingContext2D === 'undefined') return;
      const context = document.createElement('canvas').getContext('2d');
      if (!context) return;
      const family = getComputedStyle(ref.current).fontFamily;
      const redraw = () => setMeasure((): MeasureName => (text, px, bold) => {
         context.font = `${bold ? 650 : 400} ${px}px ${family}`;
         const m = context.measureText(text);
         return { width: m.width, height: m.fontBoundingBoxAscent + m.fontBoundingBoxDescent || 0 };
      });
      redraw();
      document.fonts?.addEventListener('loadingdone', redraw);
      return () => document.fonts?.removeEventListener('loadingdone', redraw);
   }, [ref]);
   return measure;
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
   const viewport = treeCoverage(pan.view, size, 0);
   const measureName = useNameMeasure(ref);
   const { labels, pills, pillHeight, font, declutter, links, visible, spouses, married, stubs, overflow } =
      drawTree(layout, byId, target, locale, viewport, coverage, k, phone, measureName);
   const [jumpGroup, setJumpGroup] = useState<string | null>(null);
   useEffect(() => setJumpGroup(null), [selected]);
   const closeBelow = new Set(layout.pills.filter(p => p.kind === 'close').map(p => p.child));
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
         <svg role="group" aria-label={summary} width="100%" height="100%">
            <g ref={layer} data-tree-drawing="" transform={`translate(${x} ${y}) scale(${k})`}>
               {links.map(link =>
                  <path key={link.id} className={cx('gen-link', link.lit && 'gen-lit')} d={link.d} strokeDasharray={link.dash}
                     data-routed={link.routed || undefined} data-track={link.id} data-from={link.from} data-to={link.to} />)}
               {spouses.map(pair => <path key={pair.id} className="gen-spouse" d={pair.d} data-from={pair.from} data-to={pair.to} />)}
               {tap && pills.map(({ p, w, left, y }) => p.kind !== 'gap' && <rect key={p.id} className="gen-pill-hit"
                  x={left + w / 2 - Math.max(w, hit) / 2} y={y - hit / 2} width={Math.max(w, hit)} height={hit} onClick={() => clickPill(p)} />)}
               {layout.nodes.map(n => {
                  const active = n.id === selected;
                  const name = txt(n.person.name, locale), label = labels.get(n.id);
                  if (!visible.has(n.id) && !label) return null;
                  const color = n.onTimeline ? paletteVar(n.person.color) : 'var(--ink-3)';
                  const hollow = n.person.sex === 'female';
                  return <g key={n.id} className={cx('gen-person', n.lit && 'gen-lit')} onClick={() => clickName(n.id)}
                     onDoubleClick={() => {
                        if (!closeBelow.has(n.id) || pan.dragged()) return;
                        cancelClick();
                        for (const p of layout.pills) if (p.kind === 'close' && p.child === n.id) toggleRun(p);
                     }}>
                     <title>{name}</title>
                     {visible.has(n.id) && <>
                        {active && <circle cx={n.x} cy={n.y} r={10} className="gen-halo" />}
                        {/* The ring stays wide enough for the spouse links without touching row markers. */}
                        {married.has(n.id) && <ellipse cx={n.x} cy={n.y} rx={8} ry={6} className="gen-spouse" />}
                        <circle cx={n.x} cy={n.y} r={active ? 6 : 4.5} fill={hollow ? 'var(--bg-sunken)' : color}
                           stroke={hollow ? color : 'var(--bg-sunken)'} strokeWidth={hollow ? (active ? 2.8 : 1.8) : 1} />
                     </>}
                     {label && <text x={label.x} y={label.y} textAnchor={label.anchor} dominantBaseline="central" fontSize={font}>{label.name}</text>}
                  </g>;
               })}
               {stubs.map(({ id, d, label, lit, dash, jumps, node }) => {
                  const go = () => jumps.length === 1 ? clickName(jumps[0].peer.id) : setJumpGroup(node.id);
                  return <g key={id} role="button" className={cx('gen-stub gen-clickable', lit && 'gen-lit')}
                     tabIndex={label.left >= viewport.left && label.right <= viewport.right &&
                        label.top >= viewport.top && label.bottom <= viewport.bottom ? 0 : undefined}
                     aria-label={jumps.length === 1 ? jumps[0].title : t('timeline.genealogy.linkedTo') + ' ' + jumps.length}
                     onClick={() => { if (!pan.dragged()) go(); }} onKeyDown={e => {
                        if (e.key !== 'Enter' && e.key !== ' ') return;
                        e.preventDefault();
                        if (!e.repeat) go();
                     }}>
                     <path className={cx('gen-link', lit && 'gen-lit')} d={d} strokeDasharray={dash}
                        data-from={node.id} data-to={jumps.length === 1 ? jumps[0].peer.id : undefined} />
                     <text x={label.x} y={label.y} textAnchor={label.anchor} dominantBaseline="central"
                        fontSize={phone ? font : Math.max(8.5 / k, Math.min(font, 11))}>{label.name}</text>
                  </g>;
               })}
               {pills.map(({ p, w, left, y }) => <g key={p.id} className={cx('gen-pill', p.kind !== 'gap' && 'gen-clickable')} data-side={p.side || undefined} data-marker={p.id}
                  role={p.kind !== 'gap' ? 'button' : undefined} aria-label={p.kind !== 'gap' ? p.title : undefined}
                  tabIndex={p.kind !== 'gap' && left * k + x >= 0 && (left + w) * k + x <= size.w &&
                     y * k + pan.view.y >= 0 && y * k + pan.view.y <= size.h ? 0 : undefined}
                  onClick={() => clickPill(p)} onKeyDown={event => {
                     if (p.kind === 'gap' || (event.key !== 'Enter' && event.key !== ' ')) return;
                     event.preventDefault();
                     if (!event.repeat) toggleRun(p);
                  }}>
                  <title>{p.kind === 'gap' ? t('timeline.genealogy.gap', { count: 1 }) : p.title}</title>
                  <rect x={left} y={y - pillHeight / 2} width={w} height={pillHeight} rx={pillHeight / 2} strokeDasharray={p.dash} />
                  {!declutter && <text x={left + w / 2} y={y} textAnchor="middle" dominantBaseline="central" fontSize={font}>{p.label}</text>}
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
      {jumpGroup && <div className="gen-jump-list">
         {(stubs.find(stub => stub.node.id === jumpGroup && stub.jumps.length > 1)?.jumps ?? overflow.get(jumpGroup) ?? [])
            .map(jump => <button key={jump.peer.id} type="button" onClick={() => clickName(jump.peer.id)}>{jump.name}</button>)}
         <button type="button" onClick={() => setJumpGroup(null)}>{t('shell.close')}</button>
      </div>}
      {overflow.size > 0 && <details className="gen-jump-list">
         <summary>{t('timeline.genealogy.linkedTo')}</summary>
         {[...overflow].map(([id, peers]) => <div key={id}>
            <span>{txt(byId.get(id)!.person.name, locale)}</span>
            {peers.map(jump => <button key={jump.peer.id} type="button" onClick={() => clickName(jump.peer.id)}>{jump.name}</button>)}
         </div>)}
      </details>}
      <LegendDisclosure><div className="gen-legend">{legend.map(key => <span key={key}>
         <i aria-hidden="true" className={cx('gen-sample', (key === 'legal' || key === 'gapLegal') && 'gen-legal')}>
            {(key === 'gapBlood' || key === 'gapLegal') && <b>⋯</b>}</i>{t(`timeline.genealogy.legend.${key}`)}</span>)}</div></LegendDisclosure>
      <p className="caption">{t('timeline.genealogy.caption')}</p>
      <FamilyTable layout={layout} summary={summary} />
   </>;
}
