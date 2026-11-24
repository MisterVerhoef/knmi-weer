import type { IControl, Map as MaplibreMap } from "maplibre-gl";

import {
  PDOK_TERRAIN_TILESET_URL,
  TERRAIN_MAX_MEMORY_MB,
  TERRAIN_OPACITY,
} from "@/lib/radar/terrain";

export const TERRAIN_LAYER_ID = "pdok-ahn-terrain";

type DeckOverlay = IControl & {
  setProps: (props: { layers: unknown[] }) => void;
};

export type TerrainOverlayHandle = {
  overlay: DeckOverlay;
  map: MaplibreMap;
};

type DeckModules = {
  MapLibreOverlay: new (props: { interleaved: boolean; layers: unknown[] }) => DeckOverlay;
  Tile3DLayer: new (props: Record<string, unknown>) => unknown;
  Tiles3DLoader: unknown;
};

let modulesPromise: Promise<DeckModules> | null = null;

async function loadDeckModules(): Promise<DeckModules> {
  if (!modulesPromise) {
    modulesPromise = Promise.all([
      import("@deck.gl/maplibre"),
      import("@deck.gl/geo-layers"),
      import("@loaders.gl/3d-tiles"),
    ]).then(([maplibre, geoLayers, tiles]) => ({
      MapLibreOverlay: maplibre.MapLibreOverlay as DeckModules["MapLibreOverlay"],
      Tile3DLayer: geoLayers.Tile3DLayer as DeckModules["Tile3DLayer"],
      Tiles3DLoader: tiles.Tiles3DLoader,
    }));
  }
  return modulesPromise;
}

function createTerrainLayer(
  modules: DeckModules,
  options: { onTileLoad?: () => void; onError?: () => void },
): unknown {
  return new modules.Tile3DLayer({
    id: TERRAIN_LAYER_ID,
    data: PDOK_TERRAIN_TILESET_URL,
    loader: modules.Tiles3DLoader,
    opacity: TERRAIN_OPACITY,
    pickable: false,
    loadOptions: {
      "3d-tiles": { isTileset: true },
      tileset: {
        throttleRequests: true,
        maxRequests: 8,
        maximumMemoryUsage: TERRAIN_MAX_MEMORY_MB,
      },
    },
    onTileLoad: options.onTileLoad,
    onTilesetError: options.onError,
  });
}

/**
 * Attach the PDOK terrain tileset as a deck.gl overlay (separate canvas).
 * Interleaved mode loaded tiles but did not paint them over the BRT raster
 * in MapLibre 5, so relief was invisible. Overlaid mode is visible, stays
 * click-through (`pointer-events: none`), and keeps the radar readable
 * through the semi-transparent mesh. B3 can revisit interleaving for
 * building occlusion.
 */
export async function mountTerrainOverlay(
  map: MaplibreMap,
  options: { onTileLoad?: () => void; onError?: () => void } = {},
): Promise<TerrainOverlayHandle> {
  const modules = await loadDeckModules();
  const overlay = new modules.MapLibreOverlay({
    interleaved: false,
    layers: [createTerrainLayer(modules, options)],
  });
  map.addControl(overlay);
  return { overlay, map };
}

/** Drop the overlay and free its tiles. Safe to call twice. */
export function unmountTerrainOverlay(handle: TerrainOverlayHandle | null): void {
  if (!handle) {
    return;
  }
  try {
    handle.overlay.setProps({ layers: [] });
  } catch {
    // Overlay may already have been detached.
  }
  try {
    handle.map.removeControl(handle.overlay);
  } catch {
    // Already removed (map torn down).
  }
}
