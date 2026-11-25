import { RADAR_NL_BBOX } from "./constants";

/** Lowest zoom where PDOK BRT standaard/EPSG:3857 serves tiles reliably. */
export const RADAR_MAP_MIN_ZOOM = 6;
/**
 * Deepest zoom (app scale). The radar (1 km), the stations and the model grid
 * carry no extra information beyond city level; deeper only gave an empty,
 * blurry map.
 */
export const RADAR_MAP_MAX_ZOOM = 13;
/**
 * Deepest zoom in 3D only, so PDOK building tiles (from ~14) can be read.
 * 2D stays capped at {@link RADAR_MAP_MAX_ZOOM}: the radar and the model
 * grid add nothing beyond city level.
 */
export const RADAR_MAP_MAX_ZOOM_3D = 16;
export const RADAR_MAP_FIT_MAX_ZOOM = 10;

/** Map-first layout: initial view should frame mainland NL, not sit at minZoom. */
export const RADAR_MAP_FILL_MIN_ZOOM = 8;

/**
 * Geographic extent for the initial map view (Netherlands). The KNMI radar
 * image uses {@link RADAR_NL_BBOX}; fitting that full composite on a large map
 * would pin zoom at minZoom and show Western Europe.
 */
export const RADAR_MAP_FIT_BOUNDS = {
  minLon: 3.35,
  minLat: 50.75,
  maxLon: 7.22,
  maxLat: 53.58,
} as const;

function assertFitWithinRadar(): void {
  const fit = RADAR_MAP_FIT_BOUNDS;
  const radar = RADAR_NL_BBOX;
  if (
    fit.minLon < radar.minLon ||
    fit.minLat < radar.minLat ||
    fit.maxLon > radar.maxLon ||
    fit.maxLat > radar.maxLat
  ) {
    throw new Error("RADAR_MAP_FIT_BOUNDS must lie within RADAR_NL_BBOX");
  }
}

assertFitWithinRadar();