import { MAP_ATTRIBUTION } from "@/lib/radar/map-style";

/**
 * App-scale zoom at which the relief hillshade starts in 3D.
 * The Netherlands overview (~8) stays off, so the first view stays light.
 */
export const TERRAIN_MIN_ZOOM = 9;

/** MapLibre source/layer for the faded hillshade (not a 3D mesh). */
export const HILLSHADE_SOURCE_ID = "nl-hillshade";
export const HILLSHADE_LAYER_ID = "nl-hillshade";
/** Overzoom past this: South Limburg reads clearly without a tile per street. */
export const HILLSHADE_MAX_ZOOM = 12;

/**
 * Relief credit. The shading comes from Mapzen Terrain Tiles (global, so the
 * national border can fade out) rather than the PDOK terrain mesh, which
 * painted land and water as a solid plate.
 */
export const HILLSHADE_ATTRIBUTION =
  '<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" rel="noopener noreferrer" target="_blank">Mapzen</a> Terrain Tiles (CC BY), AWS Open Data';

/** Kadaster / AHN credit, appended only while the buildings layer is on (CC BY 4.0). */
export const BUILDINGS_ATTRIBUTION =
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

/**
 * GPU cache cap for the buildings tileset (MB).
 * Screen-space error is tight so a phone-width view refines to the same
 * leaves as a desktop view (a looser error left the centre of a 390px map empty).
 */
export const BUILDINGS_MAX_MEMORY_MB = 48;
export const BUILDINGS_MAX_SCREEN_SPACE_ERROR = 2;
export const BUILDINGS_MAX_REQUESTS = 16;

export function buildingsShouldBeActive(options: {
  map3d: boolean;
  zoom: number;
}): boolean {
  return options.map3d && options.zoom >= BUILDINGS_MIN_ZOOM;
}

/** Base sources, plus hillshade and/or Kadaster credits for whatever is on. */
export function mapAttributionFor(active: { terrain: boolean; buildings: boolean }): string {
  const parts = [MAP_ATTRIBUTION];
  if (active.terrain) {
    parts.push(HILLSHADE_ATTRIBUTION);
  }
  if (active.buildings) {
    parts.push(BUILDINGS_ATTRIBUTION);
  }
  return parts.join(", ");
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
