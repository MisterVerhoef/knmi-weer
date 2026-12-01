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
  /** The exact deck control element (holder) created for this overlay. */
  holder: HTMLElement | null;
  /** Set on unmount: a late placement retry must not re-insert the holder. */
  detached: boolean;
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

/**
 * Move this overlay's own holder into the canvas host so the arrow canvas
 * covers the whole map (the top-left control corner only covers part of it).
 * Returns true once the holder is a direct child of the canvas host.
 */
function placeAtmosphereOverlay(map: MaplibreMap, holder: HTMLElement): boolean {
  const host = map.getCanvasContainer();
  if (!host) {
    return false;
  }
  // Always tag, even if the holder is already under the canvas host —
  // otherwise e2e and the unmount sweep cannot find it.
  holder.classList.add("deck-map-overlay", "deck-atmosphere-overlay");
  holder.setAttribute("data-testid", "atmosphere-overlay");
  holder.style.left = "0";
  holder.style.top = "0";
  // z-index 1: visually under the station chips (z-index 2) and the place
  // pin (z-index 3), so a field arrow never slices through a chip.
  holder.style.zIndex = "1";
  holder.style.pointerEvents = "none";
  if (holder.parentElement !== host) {
    host.appendChild(holder);
  }
  return holder.parentElement === host;
}

/** The deck control element added by `map.addControl` for this overlay only. */
function addedHolder(map: MaplibreMap, before: Set<Element>): HTMLElement | null {
  const holders = Array.from(
    map.getContainer().querySelectorAll<HTMLElement>(".deck-widget-container"),
  );
  return holders.find((node) => !before.has(node)) ?? null;
}

export async function mountAtmosphereOverlay(
  map: MaplibreMap,
  samples: AtmosphereSample[],
): Promise<AtmosphereOverlayHandle> {
  const modules = await loadDeckModules();
  // Snapshot before addControl so we can tell our own holder apart from the
  // clouds/terrain overlay holders that share the control corner.
  const before = new Set(
    Array.from(
      map
        .getContainer()
        .querySelectorAll(".maplibregl-ctrl-top-left .deck-widget-container"),
    ),
  );
  const overlay = new modules.MapLibreOverlay({
    interleaved: false,
    layers: samples.length > 0 ? [createArrowLayer(modules, samples)] : [],
  });
  map.addControl(overlay);
  const handle: AtmosphereOverlayHandle = {
    overlay,
    map,
    holder: addedHolder(map, before),
    detached: false,
  };
  if (handle.holder && placeAtmosphereOverlay(map, handle.holder)) {
    return handle;
  }
  // The holder may appear a frame later (style still swapping):
  // retry on animation frames, but never after the handle was detached.
  let frames = 0;
  const retry = () => {
    if (handle.detached) {
      return;
    }
    if (!handle.holder) {
      handle.holder = addedHolder(map, before);
    }
    if (handle.holder && placeAtmosphereOverlay(map, handle.holder)) {
      return;
    }
    if (frames >= 30) {
      return;
    }
    frames += 1;
    requestAnimationFrame(retry);
  };
  requestAnimationFrame(retry);
  return handle;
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
  // Stop a pending placement retry from re-inserting the holder.
  handle.detached = true;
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
  // removeControl only detaches the holder through deck's onRemove; if that
  // chain breaks, the arrow canvas would stay painted over the map. Remove
  // this handle's own holder explicitly, wherever it ended up.
  try {
    handle.holder?.remove();
  } catch {
    // already detached
  }
}

/**
 * Remove every atmosphere overlay holder (and its canvas) from the map
 * container. Used when the layer is off: no `.deck-atmosphere-overlay` may
 * survive, not even one leaked by an earlier race.
 */
export function removeAtmosphereOverlayDom(map: MaplibreMap): void {
  try {
    map
      .getContainer()
      .querySelectorAll(".deck-atmosphere-overlay")
      .forEach((element) => element.remove());
  } catch {
    // map torn down
  }
}
