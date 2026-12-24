import { useRef, useState } from 'react';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useT } from '../../i18n';
import type { ZoneWidths } from '../scale/timeScale';
import { useTimelineNarrow } from './TimelineFilters';

export interface ZoneHandleSpec {
   zone: keyof ZoneWidths; x: number; width: number; min: number; max: number; def: number; snap: number;
   /** Pulled well past its widest: the reader wants all of it. */
   onPast?(): void;
}
const zones = [ 'gap', 'modern', 'future' ] as const;

export function useZoneWidths(defaults: ZoneWidths, limits: { total: number; mainMin: number }) {
   const [ saved, save ] = useState({ widths: defaults, last: defaults });
   const budget = Math.max(0, limits.total - limits.mainMin);
   function fit(next: ZoneWidths): ZoneWidths {
      let remaining = budget;
      const result = { ...next };
      for (const zone of [ 'modern', 'future', 'gap' ] as const) {
         result[zone] = Math.min(remaining, Math.max(0, next[zone]));
         remaining -= result[zone];
      }
      if (!result.modern) result.gap = 0;
      return result;
   }
   function set(zone: keyof ZoneWidths, requested: number) {
      save(prev => {
         const widths = fit(prev.widths);
         const others = zones.reduce((sum, z) => sum + (z === zone ? 0 : widths[z]), 0);
         widths[zone] = Math.max(0, Math.min(requested, budget - others));
         if (!widths.modern) widths.gap = 0;
         const last = widths[zone] ? { ...prev.last, [zone]: widths[zone] } : prev.last;
         return { widths, last };
      });
   }
   const widths = fit(saved.widths);
   return { widths, set, toggle: (zone: keyof ZoneWidths) => set(zone, widths[zone] ? 0 : saved.last[zone] || defaults[zone]),
      onlyBible: () => save(prev => ({ ...prev, widths: { gap: 0, modern: 0, future: 0 } })),
      showAll: () => save(prev => ({ ...prev, widths: fit(prev.last) })),
   };
}

export function ZoneHandles({ handles, viewWidth, top, bottom, height, onChange }: {
   handles: readonly ZoneHandleSpec[]; viewWidth: number; top: number; bottom: number; height: number;
   onChange(zone: keyof ZoneWidths, width: number): void;
}): React.ReactElement {
   const t = useT();
   // A wide hit rect only for touch and phones (final phone audit M-2). On mouse screens it would catch clicks meant
   // for the marks beneath it.
   const coarse = useMediaQuery('(pointer: coarse)'), narrow = useTimelineNarrow();
   const hit = coarse || narrow ? 44 : 14;
   const drag = useRef<{ zone: keyof ZoneWidths; x: number; width: number; ratio: number } | null>(null);
   return <g>{handles.map(h => {
      // Split overlapping hit areas vertically so every closed zone can be reopened.
      const adjacent = handles.filter(v => v.x === h.x);
      const slice = (Math.min(height, bottom) - top) / adjacent.length;
      const y = top + slice * adjacent.indexOf(h);
      const grip = Math.min(30, Math.max(12, slice / 4));
      const toggle = () => onChange(h.zone, h.width ? 0 : Math.min(h.max, h.def));
      function resize(width: number) { onChange(h.zone, width < h.snap ? 0 : Math.min(h.max, Math.max(h.min, Math.round(width)))); }
      return <g key={h.zone} className="tl-zone-handle" tabIndex={0} role="separator" aria-orientation="vertical"
         aria-valuemin={0} aria-valuemax={Math.round(h.max)} aria-valuenow={Math.round(h.width)}
         aria-label={t(h.width ? 'timeline.zone.handleOpen' : 'timeline.zone.handleClosed', { zone: t(`timeline.zone.${h.zone}`) })}
         onDoubleClick={toggle} onKeyDown={e => {
            if (e.key === 'Enter') toggle();
            else if (e.key === 'ArrowLeft') resize(h.width ? h.width + 8 : Math.max(h.snap, h.min));
            else if (e.key === 'ArrowRight') resize(h.width <= h.min ? 0 : h.width - 8);
            else return;
            e.preventDefault();
         }} onPointerDown={e => {
            if (e.button !== 0) return;
            const width = e.currentTarget.ownerSVGElement?.getBoundingClientRect().width || viewWidth;
            drag.current = { zone: h.zone, x: e.clientX, width: h.width, ratio: viewWidth / width };
            e.currentTarget.setPointerCapture(e.pointerId);
         }} onPointerMove={e => {
            const start = drag.current;
            if (start?.zone !== h.zone) return;
            const width = start.width + (start.x - e.clientX) * start.ratio;
            if (!h.onPast || width < h.max * 1.5) return resize(width);
            drag.current = null;
            // Closed again, the zone is as wide as before the pull.
            onChange(h.zone, start.width);
            h.onPast();
         }} onLostPointerCapture={() => { drag.current = null; }}>
         <rect x={h.x - hit / 2} y={y} width={hit} height={slice} fill="transparent" />
         <rect x={h.x - 2.5} y={y + (slice - grip) / 2} width={5} height={grip} rx={2.5} fill={h.width ? 'var(--line-strong)' : 'var(--accent)'} />
      </g>;
   })}</g>;
}
