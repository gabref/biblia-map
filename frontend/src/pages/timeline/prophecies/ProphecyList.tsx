import { useState } from 'react';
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

const kinds: readonly FulfilmentKind[] = ['literal', 'partial', 'major', 'type', 'antitype'];
const zones = ['bible', 'modern', 'future'] as const;
function toggle<T>(values: readonly T[], value: T): readonly T[] {
   if (!values.includes(value)) return [...values, value];
   return values.length === 1 ? values : values.filter(v => v !== value);
}

export function ProphecyList({ store, selected, onSelect }: {
   store: TimelineStore; selected: string | null; onSelect(p: Prophecy): void;
}): React.ReactElement {
   const locale = useLocale(), t = useT();
   const [activeKinds, setKinds] = useState(kinds), [activeZones, setZones] = useState<readonly typeof zones[number][]>(zones);
   const rows = store.prophecies().filter(p => !p.fulfilments.length
      ? activeKinds.length === kinds.length && activeZones.length === zones.length
      : p.fulfilments.some(f => {
         const zone = f.zoneEnd ?? f.zone;
         return activeKinds.includes(f.kind) && activeZones.includes(zone === 'modern' || zone === 'future' ? zone : 'bible');
      }));
   const title = t('timeline.prophecies.list', { count: rows.length });
   return <section className="pf-panel pf-list" aria-label={title}>
      <h2>{title}</h2>
      <div className="pf-controls" role="group" aria-label={t('timeline.prophecies.kind')}>
         <span>{t('timeline.prophecies.kind')}</span>
         {kinds.map(k => <button key={k} aria-pressed={activeKinds.includes(k)} onClick={() => setKinds(toggle(activeKinds, k))}>
            <KindIcon kind={k} /> {t(`timeline.fulfilment.${k}`)}</button>)}
      </div>
      <div className="pf-controls" role="group" aria-label={t('timeline.prophecies.fulfilledIn')}>
         <span>{t('timeline.prophecies.fulfilledIn')}</span>
         {zones.map(z => <button key={z} aria-pressed={activeZones.includes(z)}
            aria-label={t('timeline.prophecies.fulfilledIn') + ' · ' + t(`timeline.prophecies.zone.${z}`)}
            onClick={() => setZones(toggle(activeZones, z))}>
            {t(`timeline.prophecies.zone.${z}`)}</button>)}
      </div>
      <div className="pf-list-columns eyebrow" aria-hidden="true"><span>{t('timeline.prophecies.colProphecy')}</span>
         <span>{t('timeline.prophecies.colStrip')}</span></div>
      <VirtualList items={rows} label={title} rowHeight={52} maxHeight={520} renderRow={p => {
         const chapter = store.get(p.chapters[0]);
         const scale = createTimeScale({ axis: store.core().axis, x0: 4, width: 168, widths: { gap: 10, modern: 36, future: 26 },
            window: null, eras: [], futureSlots: Math.max(1, ...p.fulfilments.map(f => f.order ?? 0)) });
         return <button className="pf-list-row" aria-pressed={selected === p.id} onClick={() => onSelect(p)}>
            <span><strong>{txt(p.title, locale)} <ReviewMark review={p.review} /></strong><small>{[chapterName(p.chapters[0], store, locale),
               t('timeline.prophecies.convCount', { count: p.fulfilments.length }),
               [...new Set(p.fulfilments.map(f => zoneName(f, locale)))].join(', ')].filter(Boolean).join(' · ')}</small></span>
            <svg viewBox="0 0 176 18" width="176" height="18" aria-hidden="true"
               style={{ color: chapter?.kind === 'chapter' ? chapterColor(chapter.row.book) : undefined }}>
               <path d="M3 9H100 M104 4l-3 5 3 5 M110 9H146" fill="none" stroke="var(--line-strong)" />
               <path d="M146 9H173" stroke="var(--line-strong)" strokeDasharray="2 2" />
               {p.fulfilments.map(f => {
                  const x = landingX(f, scale);
                  return x !== null && <Glyph key={f.id} kind={f.kind} x={x} y={9} />;
               })}
            </svg>
         </button>;
      }} />
   </section>;
}
