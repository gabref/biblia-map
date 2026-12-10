import { geoProjection, type GeoProjection, type GeoRawProjection } from 'd3-geo';
import type { Position, Territory } from '../../../timeline/contract';

export const MAP_W = 900, MAP_H = 560;
export const KXW = 10, KYW = MAP_H / 45;
export const ZOOM_MIN = MAP_W / (360 * KXW), ZOOM_MAX = 16;
export interface MapView { lon: number; lat: number; zoom: number }
/** The stage in SVG units. Desktop draws a 900x560 stage; phones draw the measured stage at 1:1. */
export interface MapSize { w: number; h: number }
export const MAP_SIZE: MapSize = { w: MAP_W, h: MAP_H };
export const START_VIEW: MapView = { lon: 32, lat: 34, zoom: 1.875 };
/** West, south, east, north: Greece's east coast to Persia, Egypt to the Black Sea coast (phone start view). */
export const BIBLE_LANDS_BBOX: Bounds = [ 24, 22, 54, 42 ];
export type Bounds = Territory['bbox'];
const ratio = KXW / KYW;
const raw: GeoRawProjection = (lambda, phi) => [ lambda * ratio, phi ];
raw.invert = (x, y) => [ x / ratio, y ];

export function mapProjection(view: MapView, width = MAP_W, height = MAP_H): GeoProjection {
   return geoProjection(raw).scale(KYW * (view.zoom * 180 / Math.PI))
      .center([ view.lon, view.lat ]).translate([ width / 2, height / 2 ])
      .clipExtent([ [ -20, -20 ], [ width + 20, height + 20 ] ]);
}
/** A fixed equirectangular plane in SVG units at zoom 1, with (0°, 0°) at its origin. */
export function coastlineProjection(maxZoom: number): GeoProjection {
   return mapProjection({ lon: 0, lat: 0, zoom: 1 }, 0, 0)
      .clipExtent(null).precision(Math.SQRT1_2 / maxZoom);
}
/** The same affine change of origin and scale that mapProjection applies to geographic points. */
export function coastlineTransform({ lon, lat, zoom }: MapView, { w, h }: MapSize): string {
   return `translate(${w / 2 - lon * KXW * zoom} ${h / 2 + lat * KYW * zoom}) scale(${zoom})`;
}
export function pxPerDegree(view: MapView): number { return KXW * view.zoom; }
/** The latitudes the map can show: from the Southern Ocean to the Arctic coasts. */
export const LAT_MIN = -60, LAT_MAX = 84;
/** The zoom at which the whole world fits the stage: its longitude across, its latitude down, whichever is tighter. */
export function zoomMin(size: MapSize = MAP_SIZE): number {
   return Math.min(size.w / (360 * KXW), size.h / ((LAT_MAX - LAT_MIN) * KYW));
}
export function viewBounds(view: MapView, width = MAP_W, height = MAP_H): Bounds {
   const dx = width / (2 * pxPerDegree(view)), dy = height / (2 * KYW * view.zoom);
   return [ view.lon - dx, view.lat - dy, view.lon + dx, view.lat + dy ];
}
export function clampView(view: MapView, size: MapSize = MAP_SIZE): MapView {
   const zoom = Math.max(zoomMin(size), Math.min(ZOOM_MAX, view.zoom));
   const dx = size.w / (2 * KXW * zoom), dy = size.h / (2 * KYW * zoom);
   // An axis with room to spare (the whole world on a wide or a tall stage) is centred.
   return { zoom, lon: dx >= 180 ? 0 : Math.max(-180 + dx, Math.min(180 - dx, view.lon)),
      lat: dy >= (LAT_MAX - LAT_MIN) / 2 ? (LAT_MAX + LAT_MIN) / 2 : Math.max(LAT_MIN + dy, Math.min(LAT_MAX - dy, view.lat)) };
}
export function zoomAt(view: MapView, factor: number, [ x, y ]: Position, size: MapSize = MAP_SIZE): MapView {
   const zoom = Math.max(zoomMin(size), Math.min(ZOOM_MAX, view.zoom * factor));
   const change = 1 / view.zoom - 1 / zoom;
   return clampView({ zoom, lon: view.lon + (x - size.w / 2) * change / KXW,
      lat: view.lat - (y - size.h / 2) * change / KYW }, size);
}
export function fitBounds([ west, south, east, north ]: Bounds, pad = 0.78, size: MapSize = MAP_SIZE): MapView {
   return clampView({ lon: (west + east) / 2, lat: (south + north) / 2,
      zoom: pad * Math.min(size.w / ((east - west) * KXW), size.h / ((north - south) * KYW)) }, size);
}
/** The opening view and the "home" button: `START_VIEW` on the desktop stage, the Bible lands fitted on a measured one. */
export function startView(size?: MapSize): MapView {
   return size ? fitBounds(BIBLE_LANDS_BBOX, undefined, size) : START_VIEW;
}
export function sameView(a: MapView, b: MapView): boolean {
   return a.lon === b.lon && a.lat === b.lat && a.zoom === b.zoom;
}
/** The whole-world button. */
export function worldView(size?: MapSize): MapView {
   return clampView({ lon: 0, lat: 12, zoom: zoomMin(size) }, size);
}
