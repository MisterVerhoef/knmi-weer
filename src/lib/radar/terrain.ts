import { MAP_ATTRIBUTION } from "@/lib/radar/map-style";

/**
 * Official PDOK 3D Basisvoorziening tileset (AHN-derived terrain).
 * Loaded directly in the browser — never proxied through Vercel.
 * The `tileset.json` path is identical to `…/3dtiles?f=json` and has a
 * `.json` suffix so loaders.gl treats it as a tileset (not a tile).
 */
export const PDOK_TERRAIN_TILESET_URL =
  "https://api.pdok.nl/kadaster/3d-basisvoorziening/ogc/v1/collections/terreinen/3dtiles/tileset.json";

/**
 * App-scale zoom at which terrain tiles start loading in 3D.
 * The Netherlands overview (~8) stays off, so the first view stays light.
 */
export const TERRAIN_MIN_ZOOM = 9;

/**
 * Mesh opacity. 0.62 washed the relief out to a flat grey tilt (B2 review);
 * 0.88 keeps hills readable while the radar still shows through.
 */
export const TERRAIN_OPACITY = 0.88;

/** GPU cache cap for the tileset (MB), to keep phones usable. */
export const TERRAIN_MAX_MEMORY_MB = 48;

/** Kadaster / AHN credit, appended only while the terrain layer is on (CC BY 4.0). */
export const TERRAIN_ATTRIBUTION =
  '<a href="https://www.pdok.nl" rel="noopener noreferrer" target="_blank">Kadaster / 3D Basisvoorziening</a> (CC BY 4.0), bron <a href="https://www.ahn.nl" rel="noopener noreferrer" target="_blank">AHN</a>';

export function terrainShouldBeActive(options: {
  map3d: boolean;
  zoom: number;
}): boolean {
  return options.map3d && options.zoom >= TERRAIN_MIN_ZOOM;
}

/**
 * Official PDOK 3D Basisvoorziening buildings (LoD 2.2, else 1.3).
 * Same direct-from-PDOK rule as the terrain tileset; never proxied.
 */
export const PDOK_BUILDINGS_TILESET_URL =
  "https://api.pdok.nl/kadaster/3d-basisvoorziening/ogc/v1/collections/gebouwen/3dtiles/tileset.json";

/**
 * App-scale zoom at which building tiles start. Later than terrain, as in
 * the plan (~14). The 2D zoom cap is 13, so this only applies in 3D.
 */
export const BUILDINGS_MIN_ZOOM = 14;

/** GPU cache cap for the buildings tileset (MB). */
export const BUILDINGS_MAX_MEMORY_MB = 32;

export function buildingsShouldBeActive(options: {
  map3d: boolean;
  zoom: number;
}): boolean {
  return options.map3d && options.zoom >= BUILDINGS_MIN_ZOOM;
}

/** Single attribution line: base sources, plus Kadaster/AHN when terrain is on. */
export function mapAttributionFor(terrainActive: boolean): string {
  return terrainActive
    ? `${MAP_ATTRIBUTION}, ${TERRAIN_ATTRIBUTION}`
    : MAP_ATTRIBUTION;
}

/**
 * At a strong pitch the top of the view is the far horizon: labels there
 * collapse into an unreadable band. Hide those (screen Y is 0 at the top).
 */
export const DISTANT_LABEL_PITCH_FROM = 35;
export const DISTANT_LABEL_FAR_FRACTION = 0.38;

export function isDistantPitchedLabel(
  screenY: number,
  viewportHeight: number,
  pitch: number,
  options: { pitchFrom?: number; farFraction?: number } = {},
): boolean {
  const pitchFrom = options.pitchFrom ?? DISTANT_LABEL_PITCH_FROM;
  const farFraction = options.farFraction ?? DISTANT_LABEL_FAR_FRACTION;
  if (pitch < pitchFrom || viewportHeight <= 0) {
    return false;
  }
  return screenY < viewportHeight * farFraction;
}
