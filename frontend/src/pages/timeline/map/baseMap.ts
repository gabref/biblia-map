import { startTransition, useEffect, useState } from 'react';
import { feature, mesh } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import { geoPath } from 'd3-geo';
import type { MultiLineString } from 'geojson';
import overviewUrl from 'world-atlas/land-110m.json?url';
import detailUrl from 'world-atlas/land-50m.json?url';
import bordersUrl from 'world-atlas/countries-110m.json?url';
import { useAsyncData } from '../../../hooks/useAsyncData';
import { cached } from '../../../timeline/data/cache';
import { coastlineProjection, ZOOM_MAX } from './projection';

export const COAST_DETAIL_ZOOM = 2;
type AtlasLayer = 'land' | 'detail' | 'borders';
const urls = { land: overviewUrl, detail: detailUrl, borders: bordersUrl };

function whenIdle(run: () => void): () => void {
   if (typeof window.requestIdleCallback === 'function') {
      const cancel = window.cancelIdleCallback?.bind(window);
      const handle = window.requestIdleCallback(run, { timeout: 2000 });
      return () => cancel?.(handle);
   }
   const handle = window.setTimeout(run, 200);
   return () => window.clearTimeout(handle);
}

function loadBase(which: AtlasLayer) {
   const url = urls[which];
   return cached(url, async () => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(String(response.status));
      if (which === 'detail') await new Promise<void>(resolve => whenIdle(resolve));
      const topology: Topology<{ land: GeometryCollection; countries: GeometryCollection }> = await response.json();
      if (which === 'borders') return { land: null, borders: mesh(topology, topology.objects.countries, (a, b) => a !== b) };
      if (which === 'detail') await new Promise<void>(resolve => whenIdle(resolve));
      const projection = coastlineProjection(which === 'land' ? COAST_DETAIL_ZOOM : ZOOM_MAX);
      return { land: geoPath(projection)(feature(topology, topology.objects.land)), borders: null };
   });
}
export function useBaseMap(which: Exclude<AtlasLayer, 'detail'>, enabled: boolean): {
   land: string | null; borders: MultiLineString | null; error: Error | null; retry(): void;
} {
   const [ attempt, setAttempt ] = useState(0);
   const state = useAsyncData(() => enabled ? loadBase(which) : Promise.resolve(null), [ which, enabled, attempt ]);
   return { land: state.data?.land ?? null, borders: state.data?.borders ?? null, error: state.error,
      retry: () => setAttempt(n => n + 1) };
}

/** Mount the overview first. No zoom or lens action starts detail work. */
export function useDetailedCoastline(overviewReady: boolean): string | null {
   const [ path, setPath ] = useState<string | null>(null);
   useEffect(() => {
      if (!overviewReady) return;
      let active = true;
      let cancelIdle: (() => void) | undefined;
      let paint = window.requestAnimationFrame(() => {
         // The second callback runs after the browser has had a chance to paint the overview.
         paint = window.requestAnimationFrame(() => {
            cancelIdle = whenIdle(() => {
               cancelIdle = undefined;
               if (!active) return;
               void loadBase('detail').then(({ land }) => {
                  if (active) startTransition(() => setPath(land));
               }).catch(() => { /* Keep the overview. The cache allows another attempt on return. */ });
            });
         });
      });
      return () => {
         active = false;
         window.cancelAnimationFrame(paint);
         cancelIdle?.();
      };
   }, [ overviewReady ]);
   return path;
}
