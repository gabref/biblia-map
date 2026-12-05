import { useId, useRef, useState } from 'react';
import { useLocale, useT } from '../../../i18n';
import type { Prophecy } from '../../../timeline/contract';
import { useResolvedEntry } from '../../../timeline/data/hooks';
import type { TimelineStore } from '../../../timeline/data/store';
import { whenBounds, whenMid } from '../../../timeline/format/dates';
import { chapterName } from '../../../timeline/format/entries';
import { createLabelBoxes, textWidth } from '../../../timeline/scale/packing';
import { chapterColor } from '../../../timeline/format/colors';
import { txt } from '../../../timeline/format/text';
import { verseRangeLabel } from '../../../timeline/format/verses';
import { buildPeriodSegments } from '../../../timeline/scale/periods';
import { createTimeScale } from '../../../timeline/scale/timeScale';
import { clampWindow, panWindow, zoomWindow } from '../../../timeline/scale/windows';
import { ChartTable } from '../../../timeline/ui/ChartTable';
import { HoverCard, useHoverCard } from '../../../timeline/ui/HoverCard';
import { PeriodStrip } from '../../../timeline/ui/PeriodStrip';
import { ReviewMark } from '../../../timeline/ui/ReviewMark';
import { UnverifiedLinksNote } from '../../../timeline/ui/UnverifiedLinksNote';
import { useDragPan, useTimeChartWheel } from '../../../timeline/ui/wheel';
import { ZoneHandles } from '../../../timeline/ui/ZoneHandles';
import { ZoomBar } from '../../../timeline/ui/ZoomBar';
import { formatWindow, parseWindow, setViewParams, useViewParam } from '../../../timeline/urlState';
import { FAN, fanHeight, fanMarks, fanWidths, fulfilmentStyle, spanPieces, type ChartWindow, type Hit, type Mode } from './fanLayout';
import { Glyph } from './ProphecyList';
import { axisYear, dateText, fulfilmentDate, fulfilmentName, zoneName } from './prophecyText';

type HoverItem = Hit | { prophecy: Prophecy; fulfilment: null };

interface Props {
   store: TimelineStore; prophecy: Prophecy | null; mode: Mode; year: number | null; years: number[];
   hits: Hit[]; isolated: string | null; onHit(hit: Hit): void; onSelect(prophecy: Prophecy): void;
}

export function FanChart({ store, prophecy, mode, year, years, hits, isolated, onHit, onSelect }: Props): React.ReactElement {
   const t = useT(), locale = useLocale();
   const axis = store.core().axis;
   const bounds: ChartWindow = [axis.start, axis.end];
   const raw = parseWindow(useViewParam('win'));
   const win = raw && clampWindow(...raw, bounds);
   const changeWindow = (w: ChartWindow | null) => setViewParams({ win: formatWindow(w && clampWindow(...w, bounds)) });
   const [modern, setModern] = useState<number>(FAN.MODERN), [future, setFuture] = useState<number>(FAN.FUTURE);
   const widths = fanWidths(modern, future);
   const eras = store.eras().flatMap(era => {
      const { lo, hi } = whenBounds(era.when);
      return lo !== null && hi !== null ? [{ lo, hi, title: txt(era.short ?? era.title, locale) }] : [];
   });
   const scale = createTimeScale({ axis, x0: FAN.X0, width: FAN.AW, widths, window: win, eras,
      futureSlots: Math.max(1, ...hits.map(h => h.fulfilment.order ?? 0)) });
   const height = fanHeight(mode, hits.length);
   const segments = buildPeriodSegments(store.eras(), locale, bounds);
   if (!segments.length) {
      const label = t('timeline.prophecies.zone.bible');
      segments.push({ lo: axis.start, hi: axis.end, title: label, label, gap: false });
   }
   const marks = fanMarks(hits, mode, scale, { ...widths, modern, future });
   const byId = new Map(marks.map(m => [m.fulfilment.id, m]));
   const origins = new Set(mode === 'fan' && prophecy ? [prophecy] : hits.map(h => h.prophecy));
   const drawing = useRef<HTMLDivElement>(null);
   const hover = useHoverCard<HoverItem>();
   const resizing = useRef(false);
   const drag = useRef<{ origin: ChartWindow; fraction: number } | null>(null);
   const pan = useDragPan(drawing, { enabled: !!win, onPan(fraction, firstMove) {
      if (!win || resizing.current) return;
      if (firstMove || !drag.current) {
         hover.leave();
         drag.current = { origin: win, fraction: 0 };
      }
      drag.current.fraction -= fraction * FAN.W / (scale.mainEnd - scale.mainStart);
      const next = panWindow(drag.current.origin, drag.current.fraction, bounds);
      if (next[0] !== win[0]) changeWindow(next);
   } });
   useTimeChartWheel(drawing, (factor, fraction) => {
      hover.leave();
      const pixel = Math.max(scale.mainStart, Math.min(scale.mainEnd, fraction * FAN.W));
      changeWindow(zoomWindow(win, factor, scale.invert(pixel) ?? undefined, bounds));
   });
   function enter(e: React.PointerEvent<SVGElement>, hit: HoverItem) {
      if (e.buttons) return;
      const bounds = drawing.current!.getBoundingClientRect();
      hover.enter(hit, e.clientX - bounds.left, e.clientY - bounds.top);
   }
   const arrow = useId();
   const counts = { main: 0, modern: 0, future: 0, gap: 0 };
   hits.forEach(({ fulfilment: f }) => counts[f.zoneEnd ?? f.zone]++);
   const yearLabel = year === null ? '—' : axisYear(year, locale);
   const title = mode === 'fan' && prophecy ? txt(prophecy.title, locale) : t('timeline.prophecies.convergeTitle', { year: yearLabel });
   const summary = t('timeline.prophecies.takeaway', { name: title, bible: counts.main, ...counts });
   const windowLabel = win ? dateText({ lo: win[0], hi: win[1], q: 'between', p: 'year' }, locale) : t('timeline.period.all');
   const hovered = hover.card?.item;
   const hoveredFulfilment = hovered?.fulfilment;
   const event = useResolvedEntry(store, hoveredFulfilment?.event ?? null).entry;
   const originLabels = createLabelBoxes();
   const targetX = mode === 'conv' ? marks.find(m => m.x !== null)?.x : null;
   const today = scale.x(new Date().getFullYear());
   return <section className="pf-well pf-fan" aria-label={t('timeline.prophecies.modeFan')}>
      <div className="pf-toolbar">
         <div className="tl-seg">
            {(['fan', 'conv'] as const).map(m => <button key={m} aria-pressed={mode === m}
               onClick={() => setViewParams({ mode: m === 'conv' ? m : null, year: m === 'conv' && year !== null ? String(year) : null })}>
               {t(m === 'fan' ? 'timeline.prophecies.modeFan' : 'timeline.prophecies.modeConv')}</button>)}
         </div>
         <div className="pf-controls" role="group" aria-label={t('timeline.prophecies.showZones')}>
            <span>{t('timeline.prophecies.showZones')}</span>
            <button aria-pressed={!!modern} onClick={() => setModern(modern ? 0 : FAN.MODERN)}>{t('timeline.prophecies.zoneModern')}</button>
            <button aria-pressed={!!future} onClick={() => setFuture(future ? 0 : FAN.FUTURE)}>{t('timeline.prophecies.zoneFuture')}</button>
         </div>
      </div>
      {mode === 'fan' && prophecy ? <header>
         <p className="eyebrow">{prophecy.refs.map(r => verseRangeLabel(r, locale)).join(', ')} · {prophecy.spoken
            ? dateText(prophecy.spoken, locale) : <span>{t('timeline.prophecies.spokenNotVerified')}</span>}</p>
         <h2>{title}</h2><ReviewMark review={prophecy.review} /><UnverifiedLinksNote count={prophecy.unverifiedLinks} />
         <p className="caption">{t('timeline.prophecies.fanSub', { count: hits.length })}</p>
      </header> : mode === 'conv' && <div className="pf-controls"><span>{t('timeline.prophecies.convergesOn')}</span>
         {years.map(y => <button key={y} aria-pressed={y === year} onClick={() => setViewParams({ year: String(y) })}>
            {axisYear(y, locale)}</button>)}<small>{t('timeline.prophecies.convNote')}</small></div>}
      <ZoomBar label={windowLabel} onZoomIn={() => changeWindow(zoomWindow(win, 1.5, undefined, bounds))}
         onZoomOut={() => changeWindow(zoomWindow(win, 1 / 1.5, undefined, bounds))} hint={t('timeline.prophecies.zoomHint')} />
      <small>{t('timeline.prophecies.hovNote')}</small>
      <PeriodStrip segments={segments} window={win} onWindow={changeWindow} />
      <div className="pf-drawing" ref={drawing} onPointerLeave={hover.leave}
         onPointerDownCapture={e => { resizing.current = e.target instanceof Element && !!e.target.closest('.tl-zone-handle'); }}
         onClickCapture={e => { if (pan.dragged()) e.stopPropagation(); }}>
         <svg viewBox={`0 0 ${FAN.W} ${height}`} role="img" aria-label={summary}>
            <defs><marker id={arrow} viewBox="0 0 6 6" refX="5" refY="3" markerWidth="6" markerHeight="6" orient="auto">
               <path d="M0 0L6 3L0 6Z" fill="var(--ink-2)" /></marker></defs>
            {eras.map((era, i) => {
               const a = Math.max(scale.mainStart, scale.x(era.lo)!), b = Math.min(scale.mainEnd, scale.x(era.hi)!);
               return b > a && <g key={i}><rect x={a} width={b - a} height={height} fill={i % 2 ? 'var(--surface)' : 'var(--surface-hover)'} />
                  {b - a > era.title.length * 6 && <text x={(a + b) / 2} y={22} textAnchor="middle">{era.title}</text>}</g>;
            })}
            {([
               ['gap', scale.mainEnd, scale.gapEnd, 'var(--zone-gap)', '⋯'],
               ['modern', scale.gapEnd, scale.modernEnd, 'var(--zone-modern)', t('timeline.prophecies.zoneModern')],
               ['future', scale.modernEnd, scale.end, 'var(--gilt-soft)', t('timeline.prophecies.zoneFuture')],
            ] as const).map(([z, a, b, fill, label]) => <g key={z}>
               <rect x={a} width={b - a} height={height} fill={fill} />
               {b - a > label.length * 6 && <text x={(a + b) / 2} y={22} textAnchor="middle">{label}</text>}</g>)}
            {modern > 0 && today !== null && <g>
               <line x1={today} x2={today} y1={28} y2={height - 4} stroke="var(--line-strong)" strokeDasharray="3 3" />
               {modern >= 70 && <text x={today - 4} y={38} textAnchor="end">{t('timeline.entry.today')}</text>}
            </g>}
            <path d={`M${FAN.X0} ${FAN.Y_LAND}H${scale.end}`} stroke="var(--line-strong)" />
            {scale.ticks(88, locale).filter(tick => tick.zone !== 'modern' || modern > 40).map(tick => <g key={tick.year}>
               <path d={`M${tick.x} ${FAN.Y_LAND}v5`} stroke="var(--ink-2)" />
               <text x={tick.x} y={FAN.Y_LAND + 19} textAnchor="middle">{axisYear(tick.year, locale)}</text></g>)}
            {[...origins].map(p => {
               const y = whenMid(p.spoken), x = y === null ? null : scale.x(y);
               if (x === null || !scale.inMain(x)) return null;
               const label = chapterName(p.chapters[0], store, locale);
               return <g key={p.id} data-origin={p.id} transform={`translate(${x} ${FAN.Y_ORIGIN})`}
                  onPointerEnter={e => enter(e, { prophecy: p, fulfilment: null })} onPointerLeave={hover.leave}
                  onClick={() => { hover.click(); onSelect(p); }}>
                  <path d="M0 -7L7 0 0 7 -7 0Z" fill="var(--gilt)" />
                  {label && originLabels.fits(x + 9, FAN.Y_ORIGIN - 16, textWidth(label), 14) &&
                     <text x={9} y={-7}>{label}</text>}
               </g>;
            })}
            {marks.map(m => {
               const f = m.fulfilment, style = fulfilmentStyle(f.kind), ch = store.get(m.prophecy.chapters[0]);
               const color = isolated === f.id ? 'var(--select)' : ch?.kind === 'chapter' ? chapterColor(ch.row.book) : 'var(--ink-2)';
               const parent = f.extends ? byId.get(f.extends) : null;
               return <g key={f.id} color={color} opacity={isolated && isolated !== f.id ? 0.15 : 1}>
                  {m.path && <path d={m.path} fill="none" stroke="currentColor" strokeWidth={style.width} strokeDasharray={style.dash} />}
                  {m.folded && mode === 'fan' && m.x !== null && <Glyph kind={f.kind} x={m.x} y={m.y} />}
                  {m.glyphX !== null && <g data-landing={f.id} onPointerEnter={e => enter(e, m)} onPointerLeave={hover.leave}
                     onClick={() => { hover.click(); onHit(m); }}>
                     <circle cx={m.glyphX} cy={m.y} r="9" fill="transparent" /><Glyph kind={f.kind} x={m.glyphX} y={m.y} />
                     {f.beforeWriting && mode === 'fan' && <text x={m.glyphX} y={m.y - 12} textAnchor={m.glyphX < 140 ? 'start' : 'end'}>{t('timeline.prophecies.beforeWriting')}</text>}
                     {mode === 'fan' && (f.zoneEnd ?? f.zone) === 'gap' && <text x={m.glyphX} y={m.y - 10} textAnchor="middle">{fulfilmentDate(f, locale)}</text>}
                  </g>}
                  {mode === 'fan' && <g>
                     {spanPieces(f, scale, { ...widths, modern, future }).map((part, i) => <line key={i} x1={part.a} x2={part.b}
                        y1={m.rowY} y2={m.rowY} stroke="currentColor" strokeWidth={part.gap ? 1.6 : 4} strokeDasharray={part.gap ? '2 3' : undefined} />)}
                     {m.x !== null && <>
                        {parent?.x != null && <path d={`M${parent.x} ${parent.rowY + 5}V${m.rowY}H${m.x + (parent.x < m.x ? -7 : 7)}`}
                           stroke="var(--ink-2)" fill="none" markerEnd={`url(#${arrow})`} />}
                        <Glyph kind={f.kind} x={m.x} y={m.rowY} />
                     </>}
                     <text x={m.x !== null && m.x < FAN.W / 2 ? FAN.W - 14 : 14} y={m.rowY + 4}
                        textAnchor={m.x !== null && m.x < FAN.W / 2 ? 'end' : 'start'}>
                        {fulfilmentName(f, store, locale)} · {t(`timeline.fulfilment.${f.kind}`)} · {fulfilmentDate(f, locale)}</text>
                  </g>}
               </g>;
            })}
            {targetX != null && <g>
               <circle cx={targetX} cy={FAN.Y_LAND} r="6" fill="var(--bg-sunken)" stroke="var(--select)" strokeWidth="2" />
               <text x={targetX} y={FAN.Y_LAND - 12} textAnchor={targetX > FAN.W - 60 ? 'end' : 'middle'}>{yearLabel}</text>
            </g>}
            {(['modern', 'future'] as const).map((zone, i) => {
               if ((zone === 'modern' ? modern : future) || !counts[zone]) return null;
               return <text key={zone} x={(zone === 'modern' ? scale.gapEnd : scale.modernEnd) - 5}
                  y={FAN.Y_LAND - 44 - i * 16} textAnchor="end">
                  {t('timeline.prophecies.foldedHits', { zone: t(`timeline.prophecies.zone.${zone}`), count: counts[zone] })} →</text>;
            })}
            <ZoneHandles viewWidth={FAN.W} height={height} top={32} bottom={FAN.Y_LAND - 16}
               handles={[{ zone: 'modern', x: scale.gapEnd, width: modern, min: 0, max: 340, def: FAN.MODERN, snap: 26 },
                  { zone: 'future', x: scale.modernEnd, width: future, min: 0, max: 260, def: FAN.FUTURE, snap: 26 }]}
               onChange={(zone, n) => zone === 'modern' ? setModern(n) : setFuture(n)} />
         </svg>
         {hover.card && hovered && <HoverCard {...hover.card} viewWidth={drawing.current!.clientWidth} viewHeight={drawing.current!.clientHeight}>
            {hoveredFulfilment ? <>
               <strong>{event && event.kind === 'event' ? txt(event.row.title, locale) : fulfilmentName(hoveredFulfilment, store, locale)}</strong>
               <span>{fulfilmentDate(hoveredFulfilment, locale)}</span><span>{txt(hovered.prophecy.title, locale)}</span>
            </> : <><strong>{txt(hovered.prophecy.title, locale)}</strong><span>{dateText(hovered.prophecy.spoken, locale)}</span></>}
            <small>{t('timeline.prophecies.hovNote')}</small>
         </HoverCard>}
      </div>
      <ChartTable caption={summary} columns={[
         { key: 'kind', label: t('timeline.prophecies.kind') }, { key: 'label', label: t('timeline.prophecies.label') },
         { key: 'when', label: t('timeline.entry.when') }, { key: 'zone', label: t('timeline.prophecies.fulfilledIn') },
         { key: 'extends', label: t('timeline.prophecies.extends') },
      ]} rows={hits.map(({ fulfilment: f }) => {
         const parent = f.extends && store.get(f.extends);
         return { kind: t(`timeline.fulfilment.${f.kind}`), label: fulfilmentName(f, store, locale), when: fulfilmentDate(f, locale),
            zone: zoneName(f, locale), extends: parent && parent.kind === 'fulfilment' ? fulfilmentName(parent.row, store, locale) : '—' };
      })} />
   </section>;
}
