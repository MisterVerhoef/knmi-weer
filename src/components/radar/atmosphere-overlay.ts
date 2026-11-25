import type { IControl, Map as MaplibreMap } from "maplibre-gl";

import {
  atmosphereArrowColor,
  atmosphereArrowSize,
  windArrowAngleDeg,
} from "@/lib/atmosphere/samples";
import type { AtmosphereSample } from "@/lib/atmosphere/types";

export const ATMOSPHERE_LAYER_ID = "atmosphere-wind-arrows";

type DeckOverlay = IControl & {
  setProps: (props: { layers: unknown[] }) => void;
};

export type AtmosphereOverlayHandle = {
  overlay: DeckOverlay;
  map: MaplibreMap;
};

type DeckModules = {
  MapLibreOverlay: new (props: { interleaved: boolean; layers: unknown[] }) => DeckOverlay;
  IconLayer: new (props: Record<string, unknown>) => unknown;
};

let modulesPromise: Promise<DeckModules> | null = null;
let arrowIconUrl: string | null = null;

async function loadDeckModules(): Promise<DeckModules> {
  if (!modulesPromise) {
    modulesPromise = Promise.all([import("@deck.gl/maplibre"), import("@deck.gl/layers")]).then(
      ([maplibre, layers]) => ({
        MapLibreOverlay: maplibre.MapLibreOverlay as DeckModules["MapLibreOverlay"],
        IconLayer: layers.IconLayer as DeckModules["IconLayer"],
      }),
    );
  }
  return modulesPromise;
}

function arrowIcon(): string {
  if (arrowIconUrl) {
    return arrowIconUrl;
  }
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return "";
  }
  ctx.translate(size / 2, size / 2);
  ctx.beginPath();
  ctx.moveTo(0, -28);
  ctx.lineTo(13, 10);
  ctx.lineTo(3.5, 5);
  ctx.lineTo(3.5, 28);
  ctx.lineTo(-3.5, 28);
  ctx.lineTo(-3.5, 5);
  ctx.lineTo(-13, 10);
  ctx.closePath();
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = "rgba(20, 30, 40, 0.45)";
  ctx.lineWidth = 2;
  ctx.stroke();
  arrowIconUrl = canvas.toDataURL("image/png");
  return arrowIconUrl;
}

function createArrowLayer(
  modules: DeckModules,
  samples: AtmosphereSample[],
): unknown {
  const icon = arrowIcon();
  return new modules.IconLayer({
    id: ATMOSPHERE_LAYER_ID,
    data: samples,
    pickable: false,
    billboard: false,
    getPosition: (d: AtmosphereSample) => [d.longitude, d.latitude, d.heightM],
    getIcon: () => "arrow",
    iconAtlas: icon,
    iconMapping: {
      arrow: { x: 0, y: 0, width: 64, height: 64, anchorY: 32, mask: true },
    },
    getAngle: (d: AtmosphereSample) => windArrowAngleDeg(d.windDirectionDeg),
    getSize: (d: AtmosphereSample) => atmosphereArrowSize(d.windSpeedKmh),
    getColor: (d: AtmosphereSample) => atmosphereArrowColor(d.temperatureC),
    sizeUnits: "pixels",
    sizeMinPixels: 16,
    sizeMaxPixels: 44,
    parameters: { depthTest: false },
  });
}

function placeAtmosphereOverlay(map: MaplibreMap): boolean {
  const host = map.getCanvasContainer();
  const holders = map
    .getContainer()
    .querySelectorAll<HTMLElement>(".maplibregl-ctrl-top-left .deck-widget-container");
  const holder = Array.from(holders).find((node) => !node.classList.contains("deck-map-overlay"));
  if (!holder || !host) {
    return Boolean(host?.querySelector(":scope > .deck-atmosphere-overlay"));
  }
  holder.classList.add("deck-map-overlay", "deck-atmosphere-overlay");
  holder.style.left = "0";
  holder.style.top = "0";
  // z-index 1: visually under the station chips (z-index 2) and the place
  // pin (z-index 3), so a field arrow never slices through a chip.
  holder.style.zIndex = "1";
  holder.style.pointerEvents = "none";
  host.appendChild(holder);
  return true;
}

export async function mountAtmosphereOverlay(
  map: MaplibreMap,
  samples: AtmosphereSample[],
): Promise<AtmosphereOverlayHandle> {
  const modules = await loadDeckModules();
  const overlay = new modules.MapLibreOverlay({
    interleaved: false,
    layers: samples.length > 0 ? [createArrowLayer(modules, samples)] : [],
  });
  map.addControl(overlay);
  if (!placeAtmosphereOverlay(map)) {
    let frames = 0;
    const retry = () => {
      if (placeAtmosphereOverlay(map) || frames >= 30) {
        return;
      }
      frames += 1;
      requestAnimationFrame(retry);
    };
    requestAnimationFrame(retry);
  }
  return { overlay, map };
}

export async function updateAtmosphereOverlay(
  handle: AtmosphereOverlayHandle,
  samples: AtmosphereSample[],
): Promise<void> {
  const modules = await loadDeckModules();
  handle.overlay.setProps({
    layers: samples.length > 0 ? [createArrowLayer(modules, samples)] : [],
  });
}

export function unmountAtmosphereOverlay(handle: AtmosphereOverlayHandle | null): void {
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
