import { LocateFixed, Maximize, Minus, Plus, X } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { IconButton } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { useLocale, useT } from '../../../i18n';
import { cx } from '../../../lib/cx';
import { paletteVar } from '../../../timeline/format/colors';
import { txt } from '../../../timeline/format/text';
import { ChartTable } from '../../../timeline/ui/ChartTable';
import { Disclosure } from '../../../timeline/ui/Disclosure';
import { LegendDisclosure } from '../../../timeline/ui/DotLegend';
import { useTimelineNarrow } from '../../../timeline/ui/TimelineFilters';
import { usePanZoom, type PanZoomView } from '../../../timeline/ui/panZoom';
import { fitZoom, limitOffset, OPEN_REACH, openHeight, openView, type Highlight, type TreeLayout, type TreePill } from './treeLayout';

import { drawTree, type MeasureName } from './treeDrawing';
import { usePlacement } from './usePlacement';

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
const legendKeys = ['selected', 'lit', 'blood', 'legal', 'gapBlood', 'gapLegal', 'faint', 'marriage', 'male', 'female', 'stub', 'pill'] as const;
/** The key (review #4): a sample of every mark the tree draws, with the stroke the drawing uses. */
function TreeLegend(): React.ReactElement {
   const t = useT();
   const line = (dash?: string, className = 'gen-link') =>
      <path className={className} d="M2 8 H26" strokeDasharray={dash} vectorEffect="non-scaling-stroke" />;
   const items: Array<[(typeof legendKeys)[number], React.ReactNode]> = [
      ['selected', <><circle cx={14} cy={8} r={7} className="gen-legend-halo" /><circle cx={14} cy={8} r={4} className="gen-legend-dot" /></>],
      ['lit', line(undefined, 'gen-link gen-lit')],
      ['blood', line()],
      // The dashes in the highlighted stroke, which shows them at key size (the thin grey hid them: design M6).
      ['legal', line('3 2', 'gen-link gen-legend-dash')],
      ['gapBlood', <>{line('5 3', 'gen-link gen-legend-dash')}<text x={14} y={8}>⋯</text></>],
      ['gapLegal', <>{line('1 3', 'gen-link gen-legend-dash')}<text x={14} y={8}>⋯</text></>],
      ['faint', line(undefined, 'gen-link gen-faint')],
      ['marriage', <><path className="gen-spouse" d="M5 6.4 H23 M5 9.6 H23" /><ellipse cx={5} cy={8} rx={4.5} ry={3.6} className="gen-spouse" />
         <ellipse cx={23} cy={8} rx={4.5} ry={3.6} className="gen-spouse" /></>],
      ['male', <circle cx={14} cy={8} r={4} className="gen-legend-dot" />],
      ['female', <circle cx={14} cy={8} r={3.6} className="gen-legend-dot gen-hollow" />],
      ['stub', <><path className="gen-link gen-stub-stem" d="M4 14 C4 9 14 6 22 6" /><circle className="gen-stub-tip" cx={23.8} cy={6} r={1.8} /></>],
      ['pill', <><rect x={3} y={2} width={22} height={12} rx={6} className="gen-legend-pill" /><text x={14} y={8}>+3</text></>],
   ];
   return <div className="gen-legend">{items.map(([key, sample]) => <span key={key}>
      <svg aria-hidden="true" className="gen-legend-sample" width={28} height={16} viewBox="0 0 28 16">{sample}</svg>
      {t(`timeline.genealogy.legend.${key}`)}</span>)}</div>;
}
const singular = { children: 'child', parents: 'parent', descendants: 'descendant', ancestors: 'ancestor' } as const;
/**
 * The phone tree on phones and on every touch screen (design 1.2, 5.11): the drawing between the top bar and the tab
 * bar, the tools in a column of their own beside it, no bar above it; markers and stubs get a 44px target.
 */
const PHONE = '(max-width: 760px), (pointer: coarse)';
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
   const phone = useMediaQuery(PHONE), tap = phone;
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
   // The selected person's parents, spouses and children off the highlighted line (the line has its own rule): the
   // opening view keeps them clear of the right edge, where their names would not fit.
   const family = useMemo(() => {
      const ids = new Set([...layout.links.filter(l => !l.hiddenCount && l.via !== 'ancestor' && (l.from === selected || l.to === selected))
         .map(l => l.from === selected ? l.to : l.from), ...layout.spouses.flatMap(({ a, b }) => a === selected ? [b] : b === selected ? [a] : [])]);
      return layout.nodes.filter(n => ids.has(n.id) && n.id !== selected && !n.lit);
   }, [layout, selected]);
   function opened(k: number): PanZoomView { return openView(layout.nodes, target, size, k, highlight, family); }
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
   const more = useCallback((count: number) => t('timeline.genealogy.stub.more', { count }), [t]);
   const { drawing, settling } = usePlacement(pan.view, [layout, byId, target, locale, size, phone, narrow, measureName, more],
      view => drawTree(layout, byId, target, locale, treeCoverage(view, size, 0), treeCoverage(view, size, 1), view.k, phone,
         measureName, more, narrow));
   const { labels, pills, pillHeight, font, stubFont, declutter, links, visible, spouses, married, stubs } = drawing;
   // Keep the focused marker at tabindex -1 until focus moves here. Removing tabindex first blurs it to the body.
   // Return to the same visible marker after the burst unless the user has moved focus elsewhere.
   // React calls the ref cleanup before removing the focused SVG node, including on an
   // immediate (single or cached) zoom step that never enters the settling state.
   const keepFocus = useCallback((node: SVGGElement | null) => () => {
      if (node === document.activeElement) ref.current?.focus({ preventScroll: true });
   }, []);
   const heldMarker = useRef<string>(undefined);
   useLayoutEffect(() => {
      const canvas = ref.current;
      if (settling) {
         const active = layer.current?.querySelector<SVGElement>('.gen-pill:focus, .gen-stub:focus');
         heldMarker.current = active?.dataset.marker;
         if (active) canvas?.focus({ preventScroll: true });
      } else if (heldMarker.current && canvas === document.activeElement) {
         canvas?.querySelector<SVGElement>(`[data-marker="${CSS.escape(heldMarker.current)}"][tabindex]`)?.focus({ preventScroll: true });
      }
   }, [settling]);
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
      if (settling || pan.dragged()) return;
      cancelClick();
      select(id, 'stub');
      ref.current?.focus({ preventScroll: true });
   }
   // A marker for several runs opens a card that names them (review #5); one run opens or closes at once.
   const [card, setCard] = useState<string | null>(null);
   const cardRef = useRef<HTMLDivElement>(null);
   useEffect(() => setCard(null), [layout]);
   // After a run opens or closes from the card, focus goes to the marker that now stands for the same run above the
   // same person once the new tree is drawn: of the other kind ("−1" after "Show"), holding one of its people. Else to
   // the tree itself (review: not to a marker that is gone; Codex round 2 #6: not to the other run's marker).
   const refocus = useRef<{ child: string; run: readonly string[]; kind: TreePill['kind'] } | null>(null);
   useEffect(() => {
      const want = refocus.current;
      if (want === null) return;
      refocus.current = null;
      const markers = [...ref.current?.querySelectorAll<SVGElement>(`.gen-pill[data-child="${CSS.escape(want.child)}"][tabindex]`) ?? []];
      const match = markers.find(el => el.dataset.kind === want.kind && (el.dataset.run?.split(' ') ?? []).some(id => want.run.includes(id)));
      (match ?? ref.current)?.focus({ preventScroll: true });
   }, [layout]);
   function activatePill(p: TreePill) {
      if (settling || p.kind === 'gap') return;
      if (p.parts) setCard(p.id);
      else toggleRun(p);
   }
   function clickPill(p: TreePill) { if (!pan.dragged()) activatePill(p); }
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
         data-settling={settling || undefined}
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
               {!settling && stubs.map(({ id, label, peer }) => {
                  const height = tap ? hit : 24 / k, width = Math.max(height, label.right - label.left);
                  const left = Math.max(-x / k, Math.min((label.left + label.right - width) / 2, (size.w - x) / k - width));
                  const top = Math.max(-y / k, Math.min(label.y - height / 2, (size.h - y) / k - height));
                  return <rect key={id} className="gen-stub-hit" aria-hidden="true"
                     x={left} y={top} width={width} height={height}
                     onClick={() => clickStub(peer.id)} />;
               })}
               {!settling && tap && pills.map(({ p, w, left, y }) => p.kind !== 'gap' && <rect key={p.id} className="gen-pill-hit"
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
                        fontSize={font} textLength={label.textLength} lengthAdjust="spacingAndGlyphs" strokeWidth={3 / k}>{label.name}</text>}
                  </g>;
               })}
               {pills.map(({ p, w, left, y }) => <g key={p.id} ref={keepFocus} className={cx('gen-pill', p.kind !== 'gap' && 'gen-clickable')} data-side={p.side || undefined} data-marker={p.id}
                  data-child={p.child} data-kind={p.kind} data-run={p.run.join(' ')}
                  role={p.kind !== 'gap' ? 'button' : undefined} aria-label={p.kind !== 'gap' ? p.title : undefined}
                  aria-hidden={settling || undefined} tabIndex={p.kind === 'gap' ? undefined : settling ? -1 :
                     left * k + x >= 0 && (left + w) * k + x <= size.w &&
                     y * k + pan.view.y >= 0 && y * k + pan.view.y <= size.h ? 0 : undefined}
                  aria-haspopup={p.parts ? 'dialog' : undefined}
                  onClick={() => clickPill(p)} onKeyDown={event => {
                     if (p.kind === 'gap' || (event.key !== 'Enter' && event.key !== ' ')) return;
                     event.preventDefault();
                     if (!event.repeat) {
                        activatePill(p);
                        if (!p.parts) ref.current?.focus({ preventScroll: true });
                     }
                  }}>
                  <title>{p.kind === 'gap' ? t('timeline.genealogy.gap', { count: 1 }) : p.title}</title>
                  <rect x={left} y={y - pillHeight / 2} width={w} height={pillHeight} rx={pillHeight / 2} strokeDasharray={p.dash} />
                  {!declutter && <text x={left + w / 2} y={y} textAnchor="middle" dominantBaseline="central" fontSize={font}>{p.label}</text>}
               </g>)}
               {stubs.map(({ id, d, label, lit, dash, peer, node, link, length, group, tip }) => {
                  const gap = link && (link.via === 'ancestor' || link.hiddenCount > 0);
                  const legal = link?.kind === 'legal' && !gap;
                  const relation = !link ? 'spouse' : link.from === peer.id ?
                     (gap ? 'ancestor' : peer.person.sex === 'female' ? 'mother' :
                        peer.person.sex === 'male' ? (legal ? 'legalFather' : 'father') : 'parent') :
                     (gap ? 'descendant' : 'child');
                  const single = () => t(`timeline.genealogy.stub.${relation}`, {
                     name: txt(node.person.name, locale), peer: txt(peer.person.name, locale),
                  }) + (legal && relation !== 'legalFather' ? ' · ' + t('timeline.genealogy.kind.legal') : '');
                  if (group) {
                     // One stub for several relatives of one kind the same way: each name selects its own person.
                     // One person takes the title of a stub of their own ("Mother of Boaz: Rahab").
                     const one = group.peers.length === 1 && group.peers[0] === peer && !!link;
                     const title = one ? single() : group.peers.length === 1 ? t(`timeline.genealogy.stub.${singular[group.kind]}`, {
                        name: txt(node.person.name, locale), peer: txt(group.peers[0].person.name, locale),
                     }) : t(`timeline.genealogy.stub.${group.kind}`, {
                        name: txt(node.person.name, locale), peers: group.peers.map(p => txt(p.person.name, locale)).join(', '),
                     });
                     return <g key={id} ref={keepFocus} role="button" className={cx('gen-stub gen-clickable', lit && 'gen-lit')}
                        aria-hidden={settling || undefined} tabIndex={-1} aria-label={title} data-length={length}
                        onClick={() => clickStub(peer.id)} onKeyDown={e => {
                           if (e.key !== 'Enter' && e.key !== ' ') return;
                           e.preventDefault();
                           if (!e.repeat) clickStub(peer.id);
                        }}>
                        <title>{title}</title>
                        <path className={cx('gen-link gen-stub-stem', lit && 'gen-lit')} d={d} strokeDasharray={dash || undefined}
                           data-from={node.id} data-to={peer.id} data-peers={group.peers.map(p => p.id).join(' ')} />
                        <circle className="gen-stub-tip" cx={tip.x} cy={tip.y} r={1.8} />
                        <text x={label.x} y={label.y} textAnchor={label.anchor} dominantBaseline="central"
                           fontSize={stubFont} strokeWidth={3 / k}>
                           {group.parts.map((part, i) => <tspan key={i} onClick={e => {
                              e.stopPropagation();
                              clickStub(part.peer.id);
                           }}>{part.text}</tspan>)}
                        </text>
                     </g>;
                  }
                  const title = single();
                  return <g key={id} ref={keepFocus} role="button" className={cx('gen-stub gen-clickable', lit && 'gen-lit')}
                     aria-hidden={settling || undefined} tabIndex={-1} aria-label={title} data-length={length}
                     onClick={() => clickStub(peer.id)} onKeyDown={e => {
                        if (e.key !== 'Enter' && e.key !== ' ') return;
                        e.preventDefault();
                        if (!e.repeat) clickStub(peer.id);
                     }}>
                     <title>{title}</title>
                     <path className={cx(link ? 'gen-link' : 'gen-spouse', 'gen-stub-stem', lit && 'gen-lit')} d={d}
                        strokeDasharray={dash || undefined} data-from={node.id} data-to={peer.id} />
                     <circle className="gen-stub-tip" cx={tip.x} cy={tip.y} r={1.8} />
                     <text x={label.x} y={label.y} textAnchor={label.anchor} dominantBaseline="central"
                        fontSize={stubFont} strokeWidth={3 / k}>{label.name}</text>
                  </g>;
               })}
            </g>
         </svg>
      </div>
      {card && <PillCard pill={layout.pills.find(p => p.id === card)}
         name={txt(byId.get(layout.pills.find(p => p.id === card)?.child ?? '')?.person.name, locale)} drawn={pills.find(item => item.p.id === card)} view={pan.view}
         size={size} pillHeight={pillHeight} cardRef={cardRef} toggleRun={toggleRun}
         onRun={p => { refocus.current = { child: p.child, run: p.run, kind: p.kind === 'close' ? 'hidden' : 'close' }; }}
         onClose={(focus = true) => {
            setCard(null);
            if (focus) (ref.current?.querySelector<SVGElement>(`[data-marker="${CSS.escape(card)}"][tabindex]`) ?? ref.current)?.focus({ preventScroll: true });
         }} />}
      {/* Phones: the tools in a column of their own beside the drawing, so they never cover a name (review #11). The
          column is outside the pan area: a finger there still scrolls the page past the tree. */}
      {phone && <div className="gen-tool-column">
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
      </div>}
      </div>
      <LegendDisclosure><TreeLegend /></LegendDisclosure>
      <p className="caption">{t('timeline.genealogy.caption')}</p>
      {/* The gestures in a small closed help under the key (ruling #15); narrow, they are in "About this view" (design §4.1). */}
      {!narrow && <Disclosure label={t('timeline.genealogy.howTo')}><p className="caption">{t('timeline.genealogy.hint')}</p></Disclosure>}
      <FamilyTable layout={layout} summary={summary} />
   </>;
}

/**
 * The card of a marker that stands for several runs (review #5): each run named, with its own button, and one for all.
 * It sits under the marker inside the tree's box, closes with its X, Escape, a click elsewhere or any change of tree.
 */
function PillCard({ pill, name, drawn, view, size, pillHeight, cardRef, toggleRun, onClose, onRun }: {
   pill: TreePill | undefined; name: string; drawn: { left: number; w: number; y: number } | undefined; view: PanZoomView;
   size: { w: number; h: number }; pillHeight: number; cardRef: React.RefObject<HTMLDivElement | null>;
   toggleRun(pill: TreePill): void; onClose(focus?: boolean): void; onRun(pill: TreePill): void;
}): React.ReactElement | null {
   const t = useT();
   const close = useRef(onClose);
   close.current = onClose;
   useEffect(() => {
      function escape(event: KeyboardEvent) {
         if (event.key !== 'Escape') return;
         event.preventDefault();
         close.current();
      }
      function outside(event: PointerEvent) {
         if (event.target instanceof Node && !cardRef.current?.contains(event.target)) close.current(false);
      }
      document.addEventListener('keydown', escape);
      document.addEventListener('pointerdown', outside, true);
      return () => {
         document.removeEventListener('keydown', escape);
         document.removeEventListener('pointerdown', outside, true);
      };
   }, [cardRef]);
   // Measured once drawn, and again when the page scrolls or the window changes: under the marker, or above it where
   // the room under it is too short; always inside the part of the tree's box on screen, between the sticky top bar
   // and the tab bar (on phones) or the window's edges, scrolling within itself when taller (Codex round 2).
   const [place, setPlace] = useState<{ top: number; maxHeight?: number } | null>(null);
   const [moved, setMoved] = useState(0);
   useEffect(() => {
      const again = () => setMoved(n => n + 1);
      window.addEventListener('scroll', again, { passive: true });
      window.addEventListener('resize', again);
      return () => {
         window.removeEventListener('scroll', again);
         window.removeEventListener('resize', again);
      };
   }, []);
   const width = Math.min(300, size.w - 16);
   const left = drawn ? Math.max(8, Math.min((drawn.left + drawn.w / 2) * view.k + view.x - width / 2, size.w - width - 8)) : 8;
   const markerTop = drawn ? (drawn.y - pillHeight / 2) * view.k + view.y : 0;
   const markerBottom = drawn ? (drawn.y + pillHeight / 2) * view.k + view.y : 0;
   useLayoutEffect(() => {
      const card = cardRef.current, well = card?.parentElement;
      if (!card || !well) return;
      const box = well.getBoundingClientRect();
      // The room the card may use, in the well's coordinates. On phones the app's bar is sticky at the top and its
      // tabs are docked at the foot; on a desktop the bar is a column at the side.
      const bar = document.querySelector('.sidebar')?.getBoundingClientRect();
      const head = bar && bar.height < window.innerHeight / 2 ? Math.max(0, bar.bottom) : 0;
      const nav = document.querySelector('.sidebar .nav-list')?.getBoundingClientRect();
      const foot = nav && nav.top > window.innerHeight / 2 ? nav.top : window.innerHeight;
      const roomTop = Math.max(0, head - box.top) + 8, roomBottom = Math.min(size.h, foot - box.top) - 8;
      const height = card.scrollHeight, room = Math.max(0, roomBottom - roomTop);
      const below = Math.max(roomTop, markerBottom + 6), above = markerTop - 6 - height;
      const top = below + height <= roomBottom ? below : above >= roomTop ? above :
         Math.max(roomTop, Math.min(below, roomBottom - height));
      const maxHeight = height > room ? room : undefined;
      setPlace(old => old && old.top === top && old.maxHeight === maxHeight ? old : { top, maxHeight });
   }, [cardRef, markerTop, markerBottom, size.h, pill, moved]);
   // The first action takes the focus once the card is placed and shown (it is hidden until then), and only then.
   const focused = useRef(false);
   useLayoutEffect(() => {
      if (!place || focused.current) return;
      focused.current = true;
      const card = cardRef.current, action = card?.querySelector<HTMLButtonElement>('li button, .gen-card-all');
      if (!card || !action) return;
      action.focus({ preventScroll: true });
      // In a card shorter than its contents (a very short visible area) the card itself scrolls to the action, not
      // the page (Codex round 3).
      const at = action.getBoundingClientRect(), shown = card.getBoundingClientRect();
      if (at.bottom > shown.bottom) card.scrollTop += at.bottom - shown.bottom;
      else if (at.top < shown.top) card.scrollTop -= shown.top - at.top;
   }, [place, cardRef]);
   if (!pill?.parts) return null;
   const parts = pill.parts;
   const closing = pill.kind === 'close';
   function run(target: TreePill) {
      onRun(target);
      toggleRun(target);
   }
   return <div ref={cardRef} role="dialog" aria-label={t(closing ? 'timeline.genealogy.card.opened' : 'timeline.genealogy.card.hidden', { name })}
      className="tl-pop gen-pill-card" style={{ left, top: place?.top ?? markerBottom + 6, width, maxHeight: place?.maxHeight,
         visibility: place ? undefined : 'hidden' }}>
      <button type="button" className="tl-pop-close" aria-label={t('timeline.card.close')} onClick={() => close.current()}>
         <span><X size={16} aria-hidden="true" /></span></button>
      <strong>{t(closing ? 'timeline.genealogy.card.opened' : 'timeline.genealogy.card.hidden', { name })}</strong>
      <ul>{parts.map(part => <li key={part.id}><span>{part.title}</span>
         <button type="button" aria-label={t(closing ? 'timeline.genealogy.card.closeOneLabel' : 'timeline.genealogy.card.openOneLabel', { run: part.title })}
            onClick={() => run(part)}>{t(closing ? 'timeline.genealogy.card.closeOne' : 'timeline.genealogy.card.openOne')}</button>
      </li>)}</ul>
      <button type="button" className="gen-card-all" onClick={() => run(pill)}>
         {t(closing ? 'timeline.genealogy.card.closeAll' : 'timeline.genealogy.card.openAll', { count: pill.run.length })}</button>
   </div>;
}
