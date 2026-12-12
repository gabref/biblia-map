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
   layout: TreeLayout; selected: string; summary: string; select(id: string, source?: 'stub'): void; toggleRun(pill: TreePill): void;
   /** The selected person's name, for the message shown when they have no node in this tree. */
   name: string;
   /** Receives the viewport element: the focus target when a sheet opened from the tree closes. */
   viewportRef?: React.RefObject<HTMLDivElement | null>;
   /** What "Light up" shows: the opening view frames those people (design review I-9). */
   highlight?: Highlight;
}
const legend = ['blood', 'legal', 'gapBlood', 'gapLegal'] as const;
const singular = { children: 'child', parents: 'parent', descendants: 'descendant', ancestors: 'ancestor' } as const;
/** Phones: the tools sit inside the viewport and the bar above it goes (design §5.11). */
/**
 * The phone tree (a short viewport with floating tools) on phones and on every touch screen: a 960px-high viewport that
 * takes every touch would trap the page's scroll on a tablet (design 1.2, 5.11).
 */
const PHONE = '(max-width: 760px), (pointer: coarse)';
/** Phones and touch: the pills that open or close generations get a 44px target. */
const TAP = '(max-width: 760px), (pointer: coarse)';
const initialSize = { w: 800, h: 700 };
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
      const redraw = () => setMeasure((): MeasureName => (text, px, bold, italic) => {
         context.font = `${italic ? 'italic ' : ''}${bold ? 650 : 400} ${px}px ${family}`;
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
   const [measuredSize, setSize] = useState<typeof initialSize>();
   const size = measuredSize ?? initialSize;
   useLayoutEffect(() => {
      function measure() {
         const box = ref.current!.getBoundingClientRect();
         setSize(s => box.width && box.height ?
            (s?.w === box.width && s.h === box.height ? s : { w: box.width, h: box.height }) : s ?? initialSize);
      }
      measure();
      const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
      observer?.observe(ref.current!);
      window.addEventListener('resize', measure);
      return () => { observer?.disconnect(); window.removeEventListener('resize', measure); };
   }, []);
   const { fit, min, max } = fitZoom(layout, size);
   // Keep a screen-space gutter for left-facing names in a compact overview.
   const wholeFit = fit < 0.6 ? Math.min(fit, (size.w - Math.min(144, size.w * 0.37)) / layout.width) : fit;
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
      const centredX = limitOffset(x, size.w, layout.width * k);
      // On a phone, put most of the fit gutter on the trunk side of the tree.
      const overviewX = phone && wholeFit < fit && k <= wholeFit ? Math.max(centredX, size.w - layout.width * k - 20) : centredX;
      return { k, x: overviewX, y: limitOffset(y, size.h, layout.height * k, OPEN_REACH) };
   }
   const layer = useRef<SVGGElement>(null);
   const pan = usePanZoom({ min, programmaticMin: Math.min(min, wholeFit), max, initial: { x: 0, y: 0, k: 1 }, clamp,
      draw(v) {
         // Keep the overscanned drawing fixed for the duration of a gesture. Reflow
         // labels and routes once, when panZoom commits the new viewport.
         layer.current?.setAttribute('transform', `translate(${v.x} ${v.y}) scale(${v.k})`);
         if (layer.current && !layer.current.hasAttribute('data-tree-preview')) layer.current.setAttribute('data-tree-preview', '');
      } });
   useLayoutEffect(() => layer.current?.removeAttribute('data-tree-preview'), [pan.view]);
   function wholeTree() {
      pan.setView(centred(wholeFit));
   }
   const bind = useCallback((el: HTMLDivElement | null) => {
      ref.current = el;
      if (viewportRef) viewportRef.current = el;
      pan.bind(el);
   }, [pan.bind, viewportRef]);
   const previousTarget = useRef<{ selected: string; highlight: Highlight; x: number; y: number }>(null);
   useLayoutEffect(() => {
      if (!measuredSize) return;
      const { x, y, k } = pan.live.current;
      const previous = previousTarget.current;
      if (previous?.selected === selected && previous.highlight === highlight) {
         // Use the last laid-out dot and the live transform, including any pan
         // or zoom since that layout. Keep its screen position as the box resizes.
         const sx = previous.x * k + x, sy = previous.y * k + y;
         pan.setView({ k, x: sx - target.x * k, y: sy - target.y * k });
      } else {
         pan.setView(opened(k));
      }
      previousTarget.current = { selected, highlight, x: target.x, y: target.y };
   }, [selected, target.x, target.y, layout.width, layout.height, measuredSize, highlight]);
   const { x, y, k } = pan.view;
   const measureName = useNameMeasure(ref);
   const { labels, pills, pillHeight, font, stubFont, declutter, links, visible, spouses, married, stubs } =
      useMemo(() => drawTree(layout, byId, target, locale, treeCoverage({ x, y, k }, size, 0),
         treeCoverage({ x, y, k }, size, 1), k, phone, measureName, count => t('timeline.genealogy.stub.more', { count })),
      [layout, byId, target, locale, x, y, k, size, phone, measureName, t]);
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
   function clickStub(id: string) {
      if (pan.dragged()) return;
      cancelClick();
      select(id, 'stub');
      ref.current?.focus({ preventScroll: true });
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
      </div>}
      {/* A short opening band: the box shrinks to it, never under MIN_BOX (review I-9, prototype hv). */}
      <div className="gen-well"><div className="gen-viewport" ref={bind} tabIndex={0} role="region" aria-label={t('timeline.genealogy.title')}
         style={boxHeight ? { maxHeight: boxHeight } : undefined}>
         <svg role="group" aria-label={summary} width="100%" height="100%">
            <g ref={layer} data-tree-drawing="" data-selected={selected} transform={`translate(${x} ${y}) scale(${k})`}>
               {links.map(link =>
                  <path key={link.id} className={cx('gen-link', link.lit && 'gen-lit', link.faint && 'gen-faint')} d={link.d} strokeDasharray={link.dash}
                     data-preview-link={link.preview || undefined}
                     data-routed={link.routed || undefined} data-track={link.id}
                     data-from={link.from} data-to={link.to} />)}
               {spouses.map(pair => <path key={pair.id} className={cx('gen-spouse', pair.faint && 'gen-faint', pair.lit && 'gen-lit')}
                  d={pair.d} data-preview-link={pair.preview || undefined} data-from={pair.from} data-to={pair.to} />)}
               {stubs.map(({ id, label, peer }) => {
                  const height = tap ? hit : 24 / k, width = Math.max(height, label.right - label.left);
                  const left = Math.max(-x / k, Math.min((label.left + label.right - width) / 2, (size.w - x) / k - width));
                  const top = Math.max(-y / k, Math.min(label.y - height / 2, (size.h - y) / k - height));
                  return <rect key={id} className="gen-stub-hit" aria-hidden="true"
                     x={left} y={top} width={width} height={height}
                     onClick={() => clickStub(peer.id)} />;
               })}
               {tap && pills.map(({ p, w, left, y }) => p.kind !== 'gap' && <rect key={p.id} className="gen-pill-hit"
                  x={left + w / 2 - Math.max(w, hit) / 2} y={y - hit / 2} width={Math.max(w, hit)} height={hit} onClick={() => clickPill(p)} />)}
               {layout.nodes.map(n => {
                  const active = n.id === selected;
                  const name = txt(n.person.name, locale), label = labels.get(n.id);
                  if (!visible.has(n.id) && !label) return null;
                  const color = n.onTimeline ? paletteVar(n.person.color) : 'var(--ink-3)';
                  const hollow = n.person.sex === 'female';
                  return <g key={n.id} className={cx('gen-person', n.lit && 'gen-lit')} data-person={n.id} onClick={() => clickName(n.id)}
                     onDoubleClick={() => {
                        if (!closeBelow.has(n.id) || pan.dragged()) return;
                        cancelClick();
                        for (const p of layout.pills) if (p.kind === 'close' && p.child === n.id) toggleRun(p);
                     }}>
                     <title>{name}</title>
                     {label?.leader && <path className="gen-name-leader" d={label.leader} aria-hidden="true" />}
                     {visible.has(n.id) && <>
                        {active && <circle cx={n.x} cy={n.y} r={10} className="gen-halo" />}
                        {/* The ring stays wide enough for the spouse links without touching row markers. */}
                        {married.has(n.id) && <ellipse cx={n.x} cy={n.y} rx={8} ry={6} className="gen-spouse" />}
                        <circle cx={n.x} cy={n.y} r={active ? 6 : 4.5} fill={hollow ? 'var(--bg-sunken)' : color}
                           stroke={hollow ? color : 'var(--bg-sunken)'} strokeWidth={hollow ? (active ? 2.8 : 1.8) : 1} />
                     </>}
                     {label && <text x={label.x} y={label.y} textAnchor={label.anchor} dominantBaseline="central"
                        fontSize={font} strokeWidth={3 / k}>{label.name}</text>}
                  </g>;
               })}
               {pills.map(({ p, w, left, y }) => <g key={p.id} className={cx('gen-pill', p.kind !== 'gap' && 'gen-clickable')} data-side={p.side || undefined} data-marker={p.id}
                  role={p.kind !== 'gap' ? 'button' : undefined} aria-label={p.kind !== 'gap' ? p.title : undefined}
                  tabIndex={p.kind !== 'gap' && left * k + x >= 0 && (left + w) * k + x <= size.w &&
                     y * k + pan.view.y >= 0 && y * k + pan.view.y <= size.h ? 0 : undefined}
                  onClick={() => clickPill(p)} onKeyDown={event => {
                     if (p.kind === 'gap' || (event.key !== 'Enter' && event.key !== ' ')) return;
                     event.preventDefault();
                     if (!event.repeat) {
                        toggleRun(p);
                        ref.current?.focus({ preventScroll: true });
                     }
                  }}>
                  <title>{p.kind === 'gap' ? t('timeline.genealogy.gap', { count: 1 }) : p.title}</title>
                  <rect x={left} y={y - pillHeight / 2} width={w} height={pillHeight} rx={pillHeight / 2} strokeDasharray={p.dash} />
                  {!declutter && <text x={left + w / 2} y={y} textAnchor="middle" dominantBaseline="central" fontSize={font}>{p.label}</text>}
               </g>)}
               {stubs.map(({ id, d, label, lit, dash, peer, node, link, length, group }) => {
                  if (group) {
                     // One stub for several relatives of one kind the same way: each name selects its own person.
                     // One person takes the singular title ("Parent of Levi: Jacob").
                     const one = group.peers.length === 1;
                     const title = one ? t(`timeline.genealogy.stub.${singular[group.kind]}`, {
                        name: txt(node.person.name, locale), peer: txt(group.peers[0].person.name, locale),
                     }) : t(`timeline.genealogy.stub.${group.kind}`, {
                        name: txt(node.person.name, locale), peers: group.peers.map(p => txt(p.person.name, locale)).join(', '),
                     });
                     return <g key={id} role="button" className={cx('gen-stub gen-clickable', lit && 'gen-lit')}
                        tabIndex={-1} aria-label={title} data-length={length}
                        onClick={() => clickStub(peer.id)} onKeyDown={e => {
                           if (e.key !== 'Enter' && e.key !== ' ') return;
                           e.preventDefault();
                           if (!e.repeat) clickStub(peer.id);
                        }}>
                        <title>{title}</title>
                        <path className={cx('gen-link', lit && 'gen-lit')} d={d} strokeDasharray={dash}
                           data-from={node.id} data-to={peer.id} data-peers={group.peers.map(p => p.id).join(' ')} />
                        <text x={label.x} y={label.y} textAnchor={label.anchor} dominantBaseline="central"
                           fontSize={stubFont} strokeWidth={3 / k}>
                           {group.parts.map((part, i) => <tspan key={i} onClick={e => {
                              e.stopPropagation();
                              clickStub(part.peer.id);
                           }}>{part.text}</tspan>)}
                        </text>
                     </g>;
                  }
                  const gap = link && (link.via === 'ancestor' || link.hiddenCount > 0);
                  const legal = link?.kind === 'legal' && !gap;
                  const relation = !link ? 'spouse' : link.from === peer.id ?
                     (gap ? 'ancestor' : peer.person.sex === 'female' ? 'mother' :
                        peer.person.sex === 'male' ? (legal ? 'legalFather' : 'father') : 'parent') :
                     (gap ? 'descendant' : 'child');
                  const title = t(`timeline.genealogy.stub.${relation}`, {
                     name: txt(node.person.name, locale), peer: txt(peer.person.name, locale),
                  }) + (legal && relation !== 'legalFather' ? ' · ' + t('timeline.genealogy.kind.legal') : '');
                  return <g key={id} role="button" className={cx('gen-stub gen-clickable', lit && 'gen-lit')}
                     tabIndex={-1} aria-label={title} data-length={length}
                     onClick={() => clickStub(peer.id)} onKeyDown={e => {
                        if (e.key !== 'Enter' && e.key !== ' ') return;
                        e.preventDefault();
                        if (!e.repeat) clickStub(peer.id);
                     }}>
                     <title>{title}</title>
                     <path className={cx(link ? 'gen-link' : 'gen-spouse', lit && 'gen-lit')} d={d} strokeDasharray={dash}
                        data-from={node.id} data-to={peer.id} />
                     <text x={label.x} y={label.y} textAnchor={label.anchor} dominantBaseline="central"
                        fontSize={stubFont} strokeWidth={3 / k}>{label.name}</text>
                  </g>;
               })}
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
      {/* The gestures, with the key under the tree (review #15); narrow, they are in "About this view" (design §4.1). */}
      <p className="caption">{t('timeline.genealogy.caption')}{!narrow && <> {t('timeline.genealogy.hint')}</>}</p>
      <FamilyTable layout={layout} summary={summary} />
   </>;
}
