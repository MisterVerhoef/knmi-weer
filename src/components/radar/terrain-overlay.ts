import type { IControl, Map as MaplibreMap } from "maplibre-gl";

import {
  BUILDINGS_MAX_MEMORY_MB,
  PDOK_BUILDINGS_TILESET_URL,
  PDOK_TERRAIN_TILESET_URL,
  TERRAIN_MAX_MEMORY_MB,
  TERRAIN_OPACITY,
} from "@/lib/radar/terrain";

export const TERRAIN_LAYER_ID = "pdok-ahn-terrain";
export const BUILDINGS_LAYER_ID = "pdok-buildings";

type DeckOverlay = IControl & {
  setProps: (props: { layers: unknown[] }) => void;
};

export type TerrainOverlayHandle = {
  overlay: DeckOverlay;
  map: MaplibreMap;
};

export type OverlayLayerFlags = {
  terrain: boolean;
  buildings: boolean;
};

type DeckModules = {
  MapLibreOverlay: new (props: { interleaved: boolean; layers: unknown[] }) => DeckOverlay;
  Tile3DLayer: new (props: Record<string, unknown>) => unknown;
  Tiles3DLoader: unknown;
};

export type OverlayCallbacks = {
  onTerrainTileLoad?: () => void;
  onBuildingsTileLoad?: () => void;
  onTerrainError?: () => void;
  onBuildingsError?: () => void;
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

/** Stronger relief shading than the default (low ambient, higher diffuse). */
const TERRAIN_MATERIAL = {
  ambient: 0.18,
  diffuse: 0.85,
  shininess: 8,
};

function createTerrainLayer(modules: DeckModules, callbacks: OverlayCallbacks): unknown {
  return new modules.Tile3DLayer({
    id: TERRAIN_LAYER_ID,
    data: PDOK_TERRAIN_TILESET_URL,
    loader: modules.Tiles3DLoader,
    opacity: TERRAIN_OPACITY,
    pickable: false,
    _lighting: "pbr",
    _subLayerProps: {
      scenegraph: {
        _lighting: "pbr",
        material: TERRAIN_MATERIAL,
      },
    },
    loadOptions: {
      "3d-tiles": { isTileset: true },
      tileset: {
        throttleRequests: true,
        maxRequests: 8,
        maximumMemoryUsage: TERRAIN_MAX_MEMORY_MB,
      },
    },
    onTileLoad: callbacks.onTerrainTileLoad,
    onTilesetError: callbacks.onTerrainError,
  });
}

function createBuildingsLayer(modules: DeckModules, callbacks: OverlayCallbacks): unknown {
  return new modules.Tile3DLayer({
    id: BUILDINGS_LAYER_ID,
    data: PDOK_BUILDINGS_TILESET_URL,
    loader: modules.Tiles3DLoader,
    opacity: 1,
    pickable: false,
    loadOptions: {
      "3d-tiles": { isTileset: true },
      tileset: {
        throttleRequests: true,
        maxRequests: 6,
        maximumMemoryUsage: BUILDINGS_MAX_MEMORY_MB,
      },
    },
    onTileLoad: callbacks.onBuildingsTileLoad,
    onTilesetError: callbacks.onBuildingsError,
  });
}

function layersFor(
  modules: DeckModules,
  flags: OverlayLayerFlags,
  callbacks: OverlayCallbacks,
): unknown[] {
  const layers: unknown[] = [];
  if (flags.terrain) {
    layers.push(createTerrainLayer(modules, callbacks));
  }
  if (flags.buildings) {
    layers.push(createBuildingsLayer(modules, callbacks));
  }
  return layers;
}

/**
 * Attach PDOK 3D Tiles (terrain and/or buildings) as a deck.gl overlay.
 * Overlaid (not interleaved): interleaved hid the mesh under the BRT raster.
 */
export async function mountTerrainOverlay(
  map: MaplibreMap,
  flags: OverlayLayerFlags,
  callbacks: OverlayCallbacks = {},
): Promise<TerrainOverlayHandle> {
  const modules = await loadDeckModules();
  const overlay = new modules.MapLibreOverlay({
    interleaved: false,
    layers: layersFor(modules, flags, callbacks),
  });
  map.addControl(overlay);
  return { overlay, map };
}

/** Update which 3D-tile layers are on without remounting the overlay. */
export async function updateTerrainOverlay(
  handle: TerrainOverlayHandle,
  flags: OverlayLayerFlags,
  callbacks: OverlayCallbacks = {},
): Promise<void> {
  const modules = await loadDeckModules();
  handle.overlay.setProps({ layers: layersFor(modules, flags, callbacks) });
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
