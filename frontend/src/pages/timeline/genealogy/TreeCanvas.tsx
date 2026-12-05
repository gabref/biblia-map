import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLocale, useT } from '../../../i18n';
import { cx } from '../../../lib/cx';
import { paletteVar } from '../../../timeline/format/colors';
import { txt } from '../../../timeline/format/text';
import { textWidth } from '../../../timeline/scale/packing';
import { ChartTable } from '../../../timeline/ui/ChartTable';
import { usePanZoom, type PanZoomView } from '../../../timeline/ui/panZoom';
import { fitZoom, type TreeLayout, type TreePill } from './treeLayout';

interface Props {
   layout: TreeLayout; selected: string; summary: string; select(id: string): void; toggleRun(pill: TreePill): void;
}
const legend = ['blood', 'legal', 'gapBlood', 'gapLegal'] as const;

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

function limitOffset(value: number, available: number, scaled: number) {
   const extra = available - scaled;
   return extra >= 0 ? extra / 2 : Math.max(extra, Math.min(0, value));
}

export function TreeCanvas({ layout, selected, summary, select, toggleRun }: Props): React.ReactElement {
   const t = useT(), locale = useLocale();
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
   const byId = useMemo(() => new Map(layout.nodes.map(n => [n.id, n])), [layout]);
   const target = byId.get(selected)!;
   function centred(k: number): PanZoomView {
      return { k, x: size.w / 2 - target.x * k, y: size.h / 2 - target.y * k };
   }
   const previousView = useRef<PanZoomView | null>(null);
   const fitting = useRef(false);
   function clamp(v: PanZoomView): PanZoomView {
      let { k, x, y } = v;
      const previous = previousView.current;
      // A very large tree can fit below 8%. Only Whole tree can enter that view.
      // Snap gestures to the normal floor while preserving their pointer anchor.
      if (previous && k < min && !fitting.current && !(k === fit && previous.k === fit)) {
         const fraction = k === previous.k ? 0 : (min - previous.k) / (k - previous.k);
         x = previous.x + (x - previous.x) * fraction;
         y = previous.y + (y - previous.y) * fraction;
         k = min;
      }
      return { k, x: limitOffset(x, size.w, layout.width * k), y: limitOffset(y, size.h, layout.height * k) };
   }
   const pan = usePanZoom({ min: Math.min(min, fit), max, initial: clamp(centred(1)), clamp });
   useLayoutEffect(() => { previousView.current = pan.view; }, [pan.view]);
   function wholeTree() {
      fitting.current = true;
      pan.setView(centred(fit));
      fitting.current = false;
   }
   const bind = useCallback((el: HTMLDivElement | null) => { ref.current = el; pan.bind(el); }, [pan.bind]);
   useLayoutEffect(() => {
      pan.setView(centred(pan.view.k));
   }, [selected, target.x, target.y, layout.width, layout.height, size]);
   const { x, y, k } = pan.view;
   function inView(left: number, top: number, w: number, h: number) {
      return x + (left + w) * k >= -200 && x + left * k <= size.w + 200 &&
         y + (top + h) * k >= -200 && y + top * k <= size.h + 200;
   }
   const visible = new Set(layout.nodes.filter(n => inView(n.x - 8, n.y - 8, 16, 16)).map(n => n.id));
   const spouses = layout.spouses.filter(pair => visible.has(pair.a) || visible.has(pair.b));
   const married = new Set(spouses.flatMap(pair => [pair.a, pair.b]));
   const closeBelow = new Map(layout.pills.filter(p => p.kind === 'close').map(p => [p.child, p]));
   // Delay the single click only where a double click has a second meaning.
   const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
   function cancelClick() { if (pending.current !== null) clearTimeout(pending.current); }
   useEffect(() => cancelClick, [layout]);
   function clickName(id: string) {
      if (pan.dragged()) return;
      cancelClick();
      if (closeBelow.has(id)) pending.current = setTimeout(() => select(id), 350);
      else select(id);
   }
   const font = Math.max(11, 8.5 / k);
   function pillWidth(p: TreePill) { return Math.max(p.w, textWidth(p.label, font) + 8); }
   return <>
      <div className="tl-zoom gen-viewbar">
         <button type="button" aria-label={t('verse.graph.zoomOut')} disabled={k <= min} onClick={() => pan.zoomBy(0.8)}>−</button>
         <output className="gen-zoom">{Math.round(k * 100)}%</output>
         <button type="button" aria-label={t('verse.graph.zoomIn')} disabled={k >= max} onClick={() => pan.zoomBy(1.25)}>+</button>
         <button type="button" onClick={wholeTree}>{t('timeline.genealogy.wholeTree')}</button>
         <button type="button" onClick={() => pan.setView(centred(k))}>{t('timeline.genealogy.centre')}</button>
         <span className="caption">{t('timeline.genealogy.hint')}</span>
      </div>
      <div className="gen-well"><div className="gen-viewport" ref={bind} tabIndex={0} role="region" aria-label={t('timeline.genealogy.title')}>
         <svg role="img" aria-label={summary} width="100%" height="100%">
            <g transform={`translate(${x} ${y}) scale(${k})`}>
               {layout.links.map((link, i) => (visible.has(link.from) || visible.has(link.to)) &&
                  <path key={i} className={cx('gen-link', link.lit && 'gen-lit')} d={link.d} strokeDasharray={link.dash} />)}
               {spouses.map(pair => <path key={pair.a + '/' + pair.b} className="gen-spouse" d={pair.d} />)}
               {layout.nodes.map(n => {
                  const active = n.id === selected;
                  const name = txt(n.person.name, locale);
                  // Leave room for the neighbour's dot even at the minimum readable font size.
                  const capacity = Math.max(1, Math.floor((layout.colW - 25) / textWidth('M', font)));
                  const label = name.length > capacity ? name.slice(0, capacity - 1) + '…' : name;
                  const drawLabel = inView(n.x + 10, n.y - font, textWidth(label, font), font * 1.5);
                  if (!visible.has(n.id) && !drawLabel) return null;
                  const color = n.onTimeline ? paletteVar(n.person.color) : 'var(--ink-3)';
                  const hollow = n.person.sex === 'female';
                  return <g key={n.id} className={cx('gen-person', n.lit && 'gen-lit')} onClick={() => clickName(n.id)}
                     onDoubleClick={() => { const pill = closeBelow.get(n.id); if (pill && !pan.dragged()) { cancelClick(); toggleRun(pill); } }}>
                     <title>{name}</title>
                     {visible.has(n.id) && <>
                        {active && <circle cx={n.x} cy={n.y} r={10} className="gen-halo" />}
                        {married.has(n.id) && <circle cx={n.x} cy={n.y} r={8} className="gen-spouse" />}
                        <circle cx={n.x} cy={n.y} r={active ? 6 : 4.5} fill={hollow ? 'var(--bg-sunken)' : color}
                           stroke={hollow ? color : 'var(--bg-sunken)'} strokeWidth={hollow ? (active ? 2.8 : 1.8) : 1} />
                     </>}
                     {drawLabel && <text x={n.x + 10} y={n.y} dominantBaseline="central" fontSize={font}>{label}</text>}
                  </g>;
               })}
               {layout.pills.map(p => {
                  const w = pillWidth(p), h = Math.max(14, font + 2);
                  const left = p.after ? p.after.x + pillWidth(p.after) / 2 + 4 / k : p.x - w / 2;
                  if (!inView(left, p.y - h / 2, w, h)) return null;
                  return <g key={p.id} className={cx('gen-pill', p.kind !== 'gap' && 'gen-clickable')}
                     onClick={() => { if (!pan.dragged() && p.kind !== 'gap') toggleRun(p); }}>
                     <title>{p.kind === 'gap' ? t('timeline.genealogy.gap', { count: 1 }) : p.label}</title>
                     <rect x={left} y={p.y - h / 2} width={w} height={h} rx={h / 2} strokeDasharray={p.dash} />
                     <text x={left + w / 2} y={p.y} textAnchor="middle" dominantBaseline="central" fontSize={font}>{p.label}</text>
                  </g>;
               })}
            </g>
         </svg>
      </div></div>
      <div className="gen-legend">{legend.map(key => <span key={key}>
         <i aria-hidden="true" className={cx('gen-sample', (key === 'legal' || key === 'gapLegal') && 'gen-legal')}>
            {(key === 'gapBlood' || key === 'gapLegal') && <b>⋯</b>}</i>{t(`timeline.genealogy.legend.${key}`)}</span>)}</div>
      <p className="caption">{t('timeline.genealogy.caption')}</p>
      <FamilyTable layout={layout} summary={summary} />
   </>;
}
