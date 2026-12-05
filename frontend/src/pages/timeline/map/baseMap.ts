import { useState } from 'react';
import { feature, mesh } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import type { FeatureCollection, MultiLineString } from 'geojson';
import landUrl from 'world-atlas/land-50m.json?url';
import bordersUrl from 'world-atlas/countries-110m.json?url';
import { useAsyncData } from '../../../hooks/useAsyncData';
import { cached } from '../../../timeline/data/cache';

type AtlasLayer = 'land' | 'borders';
function loadBase(which: AtlasLayer) {
   const url = which === 'land' ? landUrl : bordersUrl;
   return cached(url, async () => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(String(response.status));
      const topology: Topology<{ land: GeometryCollection; countries: GeometryCollection }> = await response.json();
      return which === 'land' ? { land: feature(topology, topology.objects.land), borders: null }
         : { land: null, borders: mesh(topology, topology.objects.countries, (a, b) => a !== b) };
   });
}
export function useBaseMap(which: AtlasLayer, enabled: boolean): {
   land: FeatureCollection | null; borders: MultiLineString | null; error: Error | null; retry(): void;
} {
   const [ attempt, setAttempt ] = useState(0);
   const state = useAsyncData(() => enabled ? loadBase(which) : Promise.resolve(null), [ which, enabled, attempt ]);
   return { land: state.data?.land ?? null, borders: state.data?.borders ?? null, error: state.error,
      retry: () => setAttempt(n => n + 1) };
}
