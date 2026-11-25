import {
  NL_COVERAGE_HEIGHT,
  NL_COVERAGE_LAT0,
  NL_COVERAGE_LON0,
  NL_COVERAGE_STEP,
  NL_COVERAGE_WIDTH,
  nlHillshadeCoverage,
} from "./nl-coverage";

/** How strongly slopes catch the light. Flats stay near zero so they do not tint the map. */
export const HILLSHADE_EXAGGERATION = 5;
export const HILLSHADE_AZIMUTH_DEG = 315;
export const HILLSHADE_ALTITUDE_DEG = 40;
/** |Lambert delta| that reaches full highlight or shadow strength. */
export const HILLSHADE_CONTRAST = 0.2;
export const HILLSHADE_HIGHLIGHT_ALPHA = 0.8;
/** 0.72 made Vaals on 390 too dark for place names; 0.64 keeps the slopes. */
export const HILLSHADE_SHADOW_ALPHA = 0.64;
/**
 * Skip cells whose 3×3 elevation range is below this (metres). Mapzen tiles
 * over water (IJ, Oosterdok) have a metre or two of noise that painted as
 * faint vertical smudges once the hillshade was overzoomed.
 */
export const HILLSHADE_MIN_RELIEF_M = 4;

const EARTH_CIRCUMFERENCE_M = 2 * Math.PI * 6_378_137;

export function decodeTerrarium(r: number, g: number, b: number): number {
  return r * 256 + g + b / 256 - 32_768;
}

/** Ground metres per pixel for a 256px Web Mercator tile at this latitude. */
export function mercatorMetersPerPixel(latDeg: number, zoom: number, tileSize = 256): number {
  return (Math.cos((latDeg * Math.PI) / 180) * EARTH_CIRCUMFERENCE_M) / (tileSize * 2 ** zoom);
}

export function tilePixelLonLat(
  zoom: number,
  tileX: number,
  tileY: number,
  pixelX: number,
  pixelY: number,
  tileSize = 256,
): { lon: number; lat: number } {
  const n = 2 ** zoom;
  const fx = (tileX + (pixelX + 0.5) / tileSize) / n;
  const fy = (tileY + (pixelY + 0.5) / tileSize) / n;
  const lon = fx * 360 - 180;
  const lat = (180 / Math.PI) * Math.atan(Math.sinh(Math.PI * (1 - 2 * fy)));
  return { lon, lat };
}

export function tileLonLatBounds(
  zoom: number,
  tileX: number,
  tileY: number,
): { west: number; south: number; east: number; north: number } {
  const nw = tilePixelLonLat(zoom, tileX, tileY, -0.5, -0.5);
  const se = tilePixelLonLat(zoom, tileX, tileY, 255.5, 255.5);
  return { west: nw.lon, north: nw.lat, east: se.lon, south: se.lat };
}

const COVERAGE_WEST = NL_COVERAGE_LON0;
const COVERAGE_SOUTH = NL_COVERAGE_LAT0;
const COVERAGE_EAST = NL_COVERAGE_LON0 + NL_COVERAGE_STEP * NL_COVERAGE_WIDTH;
const COVERAGE_NORTH = NL_COVERAGE_LAT0 + NL_COVERAGE_STEP * NL_COVERAGE_HEIGHT;

/** False when the tile is entirely outside the fade grid (no relief to draw). */
export function tileIntersectsNlCoverage(zoom: number, tileX: number, tileY: number): boolean {
  const bounds = tileLonLatBounds(zoom, tileX, tileY);
  return (
    bounds.east >= COVERAGE_WEST &&
    bounds.west <= COVERAGE_EAST &&
    bounds.north >= COVERAGE_SOUTH &&
    bounds.south <= COVERAGE_NORTH
  );
}

/**
 * Signed light delta for one cell. 0 on a flat, positive on a lit slope,
 * negative in shadow. `elevations` is row-major and includes the cell.
 */
export function reliefDelta(
  elevations: Float32Array,
  width: number,
  x: number,
  y: number,
  cellMeters: number,
  exaggeration = HILLSHADE_EXAGGERATION,
  azimuthDeg = HILLSHADE_AZIMUTH_DEG,
  altitudeDeg = HILLSHADE_ALTITUDE_DEG,
): number {
  const sample = (sx: number, sy: number) => {
    const cx = Math.min(width - 1, Math.max(0, sx));
    const cy = Math.min(Math.floor(elevations.length / width) - 1, Math.max(0, sy));
    return elevations[cy * width + cx] ?? 0;
  };
  const z1 = sample(x - 1, y - 1);
  const z2 = sample(x, y - 1);
  const z3 = sample(x + 1, y - 1);
  const z4 = sample(x - 1, y);
  const z6 = sample(x + 1, y);
  const z7 = sample(x - 1, y + 1);
  const z8 = sample(x, y + 1);
  const z9 = sample(x + 1, y + 1);
  const dzdx = (z3 + 2 * z6 + z9 - (z1 + 2 * z4 + z7)) / (8 * cellMeters);
  const dzdy = (z7 + 2 * z8 + z9 - (z1 + 2 * z2 + z3)) / (8 * cellMeters);
  const slope = Math.atan(Math.hypot(dzdx, dzdy) * exaggeration);
  const aspect = Math.atan2(dzdy, -dzdx);
  const azimuth = (azimuthDeg * Math.PI) / 180;
  const altitude = (altitudeDeg * Math.PI) / 180;
  const lambert =
    Math.sin(altitude) * Math.cos(slope) +
    Math.cos(altitude) * Math.sin(slope) * Math.cos(azimuth - aspect);
  return lambert - Math.sin(altitude);
}

/**
 * Elevation range in the 3×3 neighbourhood around (x, y), in metres.
 * Used to ignore noisy, almost-flat water and polders.
 */
export function localReliefMeters(
  elevations: Float32Array,
  width: number,
  x: number,
  y: number,
): number {
  const height = Math.floor(elevations.length / width);
  let min = Infinity;
  let max = -Infinity;
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      const cx = Math.min(width - 1, Math.max(0, x + dx));
      const cy = Math.min(height - 1, Math.max(0, y + dy));
      const z = elevations[cy * width + cx] ?? 0;
      if (z < min) min = z;
      if (z > max) max = z;
    }
  }
  return max - min;
}

export type HillshadeRgba = {
  pixels: Uint8ClampedArray;
  width: number;
  height: number;
};

/**
 * RGBA hillshade. `elevations` is a halo grid (tile plus one pixel). The
 * painted tile is the inner `tileSize` square. Coverage fades the paint to 0
 * outside the Netherlands; flats stay transparent.
 */
export function renderHillshadeTile(options: {
  elevations: Float32Array;
  haloSize: number;
  tileSize: number;
  cellMeters: number;
  zoom: number;
  tileX: number;
  tileY: number;
}): HillshadeRgba {
  const { elevations, haloSize, tileSize, cellMeters, zoom, tileX, tileY } = options;
  const pixels = new Uint8ClampedArray(tileSize * tileSize * 4);
  for (let py = 0; py < tileSize; py += 1) {
    for (let px = 0; px < tileSize; px += 1) {
      const { lon, lat } = tilePixelLonLat(zoom, tileX, tileY, px, py, tileSize);
      const coverage = nlHillshadeCoverage(lon, lat);
      const out = (py * tileSize + px) * 4;
      if (coverage <= 0) {
        continue;
      }
      const relief = localReliefMeters(elevations, haloSize, px + 1, py + 1);
      if (relief < HILLSHADE_MIN_RELIEF_M) {
        continue;
      }
      const delta = reliefDelta(elevations, haloSize, px + 1, py + 1, cellMeters);
      if (Math.abs(delta) < 0.02) {
        continue;
      }
      const strength = Math.min(1, (Math.abs(delta) - 0.02) / HILLSHADE_CONTRAST) * coverage;
      if (delta > 0) {
        pixels[out] = 255;
        pixels[out + 1] = 255;
        pixels[out + 2] = 255;
        pixels[out + 3] = Math.round(255 * strength * HILLSHADE_HIGHLIGHT_ALPHA);
      } else {
        pixels[out] = 42;
        pixels[out + 1] = 48;
        pixels[out + 2] = 56;
        pixels[out + 3] = Math.round(255 * strength * HILLSHADE_SHADOW_ALPHA);
      }
    }
  }
  return { pixels, width: tileSize, height: tileSize };
}
