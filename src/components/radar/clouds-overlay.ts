import type { IControl, Map as MaplibreMap } from "maplibre-gl";

import { cloudCellPolygon, cloudFillColor } from "@/lib/clouds/samples";
import type { CloudSample } from "@/lib/clouds/types";

type DeckOverlay = IControl & {
  setProps: (props: { layers: unknown[] }) => void;
};

export type CloudsOverlayHandle = {
  overlay: DeckOverlay;
  map: MaplibreMap;
};

type DeckModules = {
  MapLibreOverlay: new (props: { interleaved: boolean; layers: unknown[] }) => DeckOverlay;
  SolidPolygonLayer: new (props: Record<string, unknown>) => unknown;
};

let modulesPromise: Promise<DeckModules> | null = null;

async function loadDeckModules(): Promise<DeckModules> {
  if (!modulesPromise) {
    modulesPromise = Promise.all([import("@deck.gl/maplibre"), import("@deck.gl/layers")]).then(
      ([maplibre, layers]) => ({
        MapLibreOverlay: maplibre.MapLibreOverlay as DeckModules["MapLibreOverlay"],
        SolidPolygonLayer: layers.SolidPolygonLayer as DeckModules["SolidPolygonLayer"],
      }),
    );
  }
  return modulesPromise;
}

function createCloudLayer(modules: DeckModules, samples: CloudSample[], map3d: boolean) {
  return new modules.SolidPolygonLayer({
    id: "knmi-cloud-cover",
    data: samples,
    filled: true,
    extruded: false,
    wireframe: false,
    getPolygon: (d: CloudSample) =>
      cloudCellPolygon(d.longitude, d.latitude, map3d ? d.heightM : 0),
    getFillColor: (d: CloudSample) => cloudFillColor(d.coverPct),
    parameters: { depthTest: map3d, depthMask: false },
    pickable: false,
    updateTriggers: {
      getPolygon: map3d,
    },
  });
}

function placeCloudsOverlay(map: MaplibreMap): boolean {
  const host = map.getCanvasContainer();
  const holders = map
    .getContainer()
    .querySelectorAll<HTMLElement>(".maplibregl-ctrl-top-left .deck-widget-container");
  const holder = Array.from(holders).find((node) => !node.classList.contains("deck-map-overlay"));
  if (!holder || !host) {
    return Boolean(host?.querySelector(":scope > .deck-clouds-overlay"));
  }
  holder.classList.add("deck-map-overlay", "deck-clouds-overlay");
  holder.style.left = "0";
  holder.style.top = "0";
  // Under atmosphere arrows and station chips (z-index 2).
  holder.style.zIndex = "1";
  holder.style.pointerEvents = "none";
  host.insertBefore(holder, host.firstChild);
  return true;
}

export async function mountCloudsOverlay(
  map: MaplibreMap,
  samples: CloudSample[],
  map3d: boolean,
): Promise<CloudsOverlayHandle> {
  const modules = await loadDeckModules();
  const overlay = new modules.MapLibreOverlay({
    interleaved: false,
    layers: samples.length > 0 ? [createCloudLayer(modules, samples, map3d)] : [],
  });
  map.addControl(overlay);
  if (!placeCloudsOverlay(map)) {
    let frames = 0;
    const retry = () => {
      if (placeCloudsOverlay(map) || frames >= 30) {
        return;
      }
      frames += 1;
      requestAnimationFrame(retry);
    };
    requestAnimationFrame(retry);
  }
  return { overlay, map };
}

export async function updateCloudsOverlay(
  handle: CloudsOverlayHandle,
  samples: CloudSample[],
  map3d: boolean,
): Promise<void> {
  const modules = await loadDeckModules();
  handle.overlay.setProps({
    layers: samples.length > 0 ? [createCloudLayer(modules, samples, map3d)] : [],
  });
}

export function unmountCloudsOverlay(handle: CloudsOverlayHandle | null): void {
  if (!handle) {
    return;
  }
  try {
    handle.overlay.setProps({ layers: [] });
  } catch {
    // already detached
  }
  try {
    handle.map.removeControl(handle.overlay);
  } catch {
    // map torn down
  }
}
