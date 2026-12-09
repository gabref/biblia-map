import { useLocale, useT } from '../../../i18n';
import type { FulfilmentKind, Prophecy } from '../../../timeline/contract';
import type { TimelineStore } from '../../../timeline/data/store';
import { chapterColor } from '../../../timeline/format/colors';
import { chapterName } from '../../../timeline/format/entries';
import { txt } from '../../../timeline/format/text';
import { createTimeScale } from '../../../timeline/scale/timeScale';
import { ReviewMark } from '../../../timeline/ui/ReviewMark';
import { VirtualList } from '../../../timeline/ui/VirtualList';
import { fulfilmentStyle, landingX } from './fanLayout';
import { KINDS, toggleValue, ZONES, type ProphecyFilters } from './prophecyFilters';
import { zoneName } from './prophecyText';

export function Glyph({ kind, x = 0, y = 0 }: { kind: FulfilmentKind; x?: number; y?: number }): React.ReactElement {
   const { glyph } = fulfilmentStyle(kind);
   if (glyph === 'diamondOpen' || glyph === 'diamond') {
      return <path transform={`translate(${x} ${y})`} d="M0 -5 L5 0 0 5 -5 0 Z" stroke="currentColor"
         fill={glyph === 'diamond' ? 'currentColor' : 'var(--surface)'} />;
   }
   return <circle cx={x} cy={y} r={glyph === 'big' ? 5 : 3.5} stroke="currentColor"
      fill={glyph === 'ring' ? 'var(--surface)' : 'currentColor'} />;
}

export function KindIcon({ kind }: { kind: FulfilmentKind }): React.ReactElement {
   return <svg width="14" height="14" viewBox="-7 -7 14 14" aria-hidden="true"><Glyph kind={kind} /></svg>;
}

/** "Kind" and "Fulfilled in" chips: in the list from 900px, in the filters sheet when narrow. */
export function ListFilterChips({ filters, onFilters }: {
   filters: ProphecyFilters; onFilters(next: ProphecyFilters): void;
}): React.ReactElement {
   const t = useT();
   return <>
      <div className="pf-controls" role="group" aria-label={t('timeline.prophecies.kind')}>
         <span>{t('timeline.prophecies.kind')}</span>
         {KINDS.map(k => <button key={k} aria-pressed={filters.kinds.includes(k)}
            onClick={() => onFilters({ ...filters, kinds: toggleValue(filters.kinds, k) })}>
            <KindIcon kind={k} /> {t(`timeline.fulfilment.${k}`)}</button>)}
      </div>
      <div className="pf-controls" role="group" aria-label={t('timeline.prophecies.fulfilledIn')}>
         <span>{t('timeline.prophecies.fulfilledIn')}</span>
         {ZONES.map(z => <button key={z} aria-pressed={filters.zones.includes(z)}
            aria-label={t('timeline.prophecies.fulfilledIn') + ' · ' + t(`timeline.prophecies.zone.${z}`)}
            onClick={() => onFilters({ ...filters, zones: toggleValue(filters.zones, z) })}>
            {t(`timeline.prophecies.zone.${z}`)}</button>)}
      </div>
   </>;
}

/** Where one prophecy's fulfilments land on the 176-unit mini-timeline. */
function miniMarks(p: Prophecy, store: TimelineStore) {
   const scale = createTimeScale({ axis: store.core().axis, x0: 4, width: 168, widths: { gap: 10, modern: 36, future: 26 },
      window: null, eras: [], futureSlots: Math.max(1, ...p.fulfilments.map(f => f.order ?? 0)) });
   return p.fulfilments.flatMap(f => {
      const x = landingX(f, scale);
      return x === null ? [] : [ { f, x } ];
   });
}
const TRACK = 'M3 9H100 M104 4l-3 5 3 5 M110 9H146';
const MINI_W = 176;

/**
 * Narrow (design 5.13): the track stretches to the card's width and the marks are placed in percent,
 * so they keep their size and only the track stretches.
 */
function StretchedTimeline({ p, store }: { p: Prophecy; store: TimelineStore }): React.ReactElement {
   return <span className="pf-mini" aria-hidden="true">
      <svg viewBox={`0 0 ${MINI_W} 18`} preserveAspectRatio="none">
         <path d={TRACK} fill="none" stroke="var(--line-strong)" vectorEffect="non-scaling-stroke" />
         <path d="M146 9H173" stroke="var(--line-strong)" strokeDasharray="2 2" vectorEffect="non-scaling-stroke" />
      </svg>
      {miniMarks(p, store).map(({ f, x }) => <span key={f.id} style={{ left: `${x / MINI_W * 100}%` }}><KindIcon kind={f.kind} /></span>)}
   </span>;
}

export function ProphecyList({ store, selected, onSelect, filters, controls, cards }: {
   store: TimelineStore; selected: string | null; onSelect(p: Prophecy): void; filters: ProphecyFilters;
   /** The chips when they sit in the list (from 900px); nothing when they are in the filters sheet. */
   controls?: React.ReactNode;
   /** Narrow: a plain list of cards. Titles wrap, so the rows have no fixed height to virtualise. */
   cards: boolean;
}): React.ReactElement {
   const locale = useLocale(), t = useT();
   const { kinds: activeKinds, zones: activeZones } = filters;
   const rows = store.prophecies().filter(p => !p.fulfilments.length
      ? activeKinds.length === KINDS.length && activeZones.length === ZONES.length
      : p.fulfilments.some(f => {
         const zone = f.zoneEnd ?? f.zone;
         return activeKinds.includes(f.kind) && activeZones.includes(zone === 'modern' || zone === 'future' ? zone : 'bible');
      }));
   const title = t('timeline.prophecies.list', { count: rows.length });
   const color = (p: Prophecy) => {
      const chapter = store.get(p.chapters[0]);
      return chapter?.kind === 'chapter' ? chapterColor(chapter.row.book) : undefined;
   };
   const meta = (p: Prophecy) => [ chapterName(p.chapters[0], store, locale),
      t('timeline.prophecies.convCount', { count: p.fulfilments.length }),
      [ ...new Set(p.fulfilments.map(f => zoneName(f, locale))) ].join(', ') ].filter(Boolean).join(' · ');
   return <section className="pf-panel pf-list" aria-label={title}>
      <h2>{title}</h2>
      {controls}
      {cards ? <ul className="pf-cards" aria-label={title}>{rows.map(p => <li key={p.id}>
         <button className="pf-list-card" aria-pressed={selected === p.id} onClick={() => onSelect(p)}>
            <strong>{txt(p.title, locale)} <ReviewMark review={p.review} /></strong>
            <small>{meta(p)}</small>
            <span className="pf-mini-wrap" style={{ color: color(p) }}><StretchedTimeline p={p} store={store} /></span>
         </button>
      </li>)}</ul> : <>
         <div className="pf-list-columns eyebrow" aria-hidden="true"><span>{t('timeline.prophecies.colProphecy')}</span>
            <span>{t('timeline.prophecies.colStrip')}</span></div>
         <VirtualList items={rows} label={title} rowHeight={52} maxHeight={520} renderRow={p =>
            <button className="pf-list-row" aria-pressed={selected === p.id} onClick={() => onSelect(p)}>
               <span><strong>{txt(p.title, locale)} <ReviewMark review={p.review} /></strong><small>{meta(p)}</small></span>
               <svg viewBox={`0 0 ${MINI_W} 18`} width={MINI_W} height="18" aria-hidden="true" style={{ color: color(p) }}>
                  <path d={TRACK} fill="none" stroke="var(--line-strong)" />
                  <path d="M146 9H173" stroke="var(--line-strong)" strokeDasharray="2 2" />
                  {miniMarks(p, store).map(({ f, x }) => <Glyph key={f.id} kind={f.kind} x={x} y={9} />)}
               </svg>
            </button>} />
      </>}
   </section>;
}
