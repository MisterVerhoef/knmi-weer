import type { IControl, Map as MaplibreMap } from "maplibre-gl";

import {
  BUILDINGS_MAX_MEMORY_MB,
  BUILDINGS_MAX_REQUESTS,
  BUILDINGS_MAX_SCREEN_SPACE_ERROR,
  PDOK_BUILDINGS_TILESET_URL,
} from "@/lib/radar/terrain";

export const BUILDINGS_LAYER_ID = "pdok-buildings";

type DeckOverlay = IControl & {
  setProps: (props: { layers: unknown[] }) => void;
  getCanvas?: () => HTMLCanvasElement | null;
};

export type TerrainOverlayHandle = {
  overlay: DeckOverlay;
  map: MaplibreMap;
};

export type BuildingsTileset = {
  isLoaded: () => boolean;
};

type DeckModules = {
  MapLibreOverlay: new (props: { interleaved: boolean; layers: unknown[] }) => DeckOverlay;
  Tile3DLayer: new (props: Record<string, unknown>) => unknown;
  Tiles3DLoader: unknown;
};

export type OverlayCallbacks = {
  onBuildingsTileLoad?: () => void;
  onBuildingsTileset?: (tileset: BuildingsTileset) => void;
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
        maxRequests: BUILDINGS_MAX_REQUESTS,
        maximumMemoryUsage: BUILDINGS_MAX_MEMORY_MB,
        // A 390px view makes the same tile fewer pixels than 1280. The default
        // error (8) then keeps the centre on an empty parent tile. 2 reaches
        // the same leaf buildings on both widths.
        maximumScreenSpaceError: BUILDINGS_MAX_SCREEN_SPACE_ERROR,
      },
    },
    onTilesetLoad: (tileset: BuildingsTileset) => {
      callbacks.onBuildingsTileset?.(tileset);
    },
    onTileLoad: callbacks.onBuildingsTileLoad,
    onTilesetError: callbacks.onBuildingsError,
  });
}

/**
 * The overlaid deck canvas is a MapLibre control, so it lives in the
 * top-left control corner (z-index above the markers) and is only as aligned
 * as that corner. Park it over the map canvas, under the marker elements,
 * so buildings cover the whole view and the pin stays visible.
 */
function placeOverlayUnderMarkers(map: MaplibreMap): boolean {
  const host = map.getCanvasContainer();
  // Deck tags its control element with this class during construction, before
  // the canvas exists. getCanvas() is still null at that moment, so the
  // canvas parent cannot be used as the handle.
  const holder = map
    .getContainer()
    .querySelector<HTMLElement>(".maplibregl-ctrl-top-left .deck-widget-container");
  if (!holder || !host || holder.parentElement === host) {
    return Boolean(host?.querySelector(":scope > .deck-map-overlay"));
  }
  holder.classList.add("deck-map-overlay");
  holder.style.left = "0";
  holder.style.top = "0";
  holder.style.zIndex = "1";
  holder.style.pointerEvents = "none";
  host.appendChild(holder);
  return true;
}

/**
 * PDOK building tiles only. Relief is a hillshade raster, not this overlay:
 * the terrain mesh is a coloured land-and-water model and was painting a
 * plate over the basemap.
 */
export async function mountBuildingsOverlay(
  map: MaplibreMap,
  callbacks: OverlayCallbacks = {},
): Promise<TerrainOverlayHandle> {
  const modules = await loadDeckModules();
  const overlay = new modules.MapLibreOverlay({
    interleaved: false,
    layers: [createBuildingsLayer(modules, callbacks)],
  });
  map.addControl(overlay);
  if (!placeOverlayUnderMarkers(map)) {
    let frames = 0;
    const retry = () => {
      if (placeOverlayUnderMarkers(map) || frames >= 30) {
        return;
      }
      frames += 1;
      requestAnimationFrame(retry);
    };
    requestAnimationFrame(retry);
  }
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
    // Already removed (map torn down, or the canvas was reparented).
  }
}
