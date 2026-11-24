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

/** Mesh opacity: relief stays visible, the radar and BRT remain readable. */
export const TERRAIN_OPACITY = 0.62;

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
