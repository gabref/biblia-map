import { geoProjection, type GeoProjection, type GeoRawProjection } from 'd3-geo';
import type { Position, Territory } from '../../../timeline/contract';

export const MAP_W = 900, MAP_H = 560;
export const KXW = 10, KYW = MAP_H / 45;
export const ZOOM_MIN = MAP_W / (360 * KXW), ZOOM_MAX = 16;
export interface MapView { lon: number; lat: number; zoom: number }
export const START_VIEW: MapView = { lon: 32, lat: 34, zoom: 1.875 };
export type Bounds = Territory['bbox'];
const ratio = KXW / KYW;
const raw: GeoRawProjection = (lambda, phi) => [ lambda * ratio, phi ];
raw.invert = (x, y) => [ x / ratio, y ];

export function mapProjection(view: MapView, width = MAP_W, height = MAP_H): GeoProjection {
   return geoProjection(raw).scale(KYW * (view.zoom * 180 / Math.PI))
      .center([ view.lon, view.lat ]).translate([ width / 2, height / 2 ])
      .clipExtent([ [ -20, -20 ], [ width + 20, height + 20 ] ]);
}
export function pxPerDegree(view: MapView): number { return KXW * view.zoom; }
export function viewBounds(view: MapView, width = MAP_W, height = MAP_H): Bounds {
   const dx = width / (2 * pxPerDegree(view)), dy = height / (2 * KYW * view.zoom);
   return [ view.lon - dx, view.lat - dy, view.lon + dx, view.lat + dy ];
}
export function clampView(view: MapView): MapView {
   const zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, view.zoom));
   const dx = MAP_W / (2 * KXW * zoom), dy = MAP_H / (2 * KYW * zoom);
   return { zoom, lon: Math.max(-180 + dx, Math.min(180 - dx, view.lon)),
      lat: dy >= 72 ? 12 : Math.max(-60 + dy, Math.min(84 - dy, view.lat)) };
}
export function zoomAt(view: MapView, factor: number, [ x, y ]: Position): MapView {
   const zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, view.zoom * factor));
   const change = 1 / view.zoom - 1 / zoom;
   return clampView({ zoom, lon: view.lon + (x - MAP_W / 2) * change / KXW,
      lat: view.lat - (y - MAP_H / 2) * change / KYW });
}
export function fitBounds([ west, south, east, north ]: Bounds, pad = 0.78): MapView {
   return clampView({ lon: (west + east) / 2, lat: (south + north) / 2,
      zoom: pad * Math.min(MAP_W / ((east - west) * KXW), MAP_H / ((north - south) * KYW)) });
}
