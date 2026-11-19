import { RADAR_NL_BBOX } from "./constants";

/** Lowest zoom where PDOK BRT standaard/EPSG:3857 serves tiles reliably. */
export const RADAR_MAP_MIN_ZOOM = 6;
export const RADAR_MAP_MAX_ZOOM = 19;
export const RADAR_MAP_FIT_MAX_ZOOM = 9;

/** Map-first layout: initial view should frame mainland NL, not sit at minZoom. */
export const RADAR_MAP_FILL_MIN_ZOOM = 7;

/**
 * Geographic extent for the initial map view (Netherlands). The KNMI radar
 * image uses {@link RADAR_NL_BBOX}; fitting that full composite on a large map
 * would pin zoom at minZoom and show Western Europe.
 */
export const RADAR_MAP_FIT_BOUNDS = {
  minLon: 3.2,
  minLat: 50.65,
  maxLon: 7.35,
  maxLat: 53.75,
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