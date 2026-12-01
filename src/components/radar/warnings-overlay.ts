import type { GeoJSONSource, Map as MaplibreMap } from "maplibre-gl";

import { WARNING_COLORS } from "@/lib/warnings/constants";
import type { WarningView } from "@/lib/warnings/types";

export const WARNINGS_SOURCE_ID = "knmi-warnings";
export const WARNINGS_FILL_LAYER_ID = "knmi-warnings-fill";
export const WARNINGS_LINE_LAYER_ID = "knmi-warnings-line";

/** One hatched pattern image per KNMI warning colour. */
const WARNING_HATCH_IMAGE_IDS = {
  yellow: "knmi-warning-hatch-yellow",
  orange: "knmi-warning-hatch-orange",
  red: "knmi-warning-hatch-red",
} as const;

/** Solid border width for the warning outline. */
const WARNING_LINE_WIDTH = 3.5;

function hexToRgb(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.replace("#", ""), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/**
 * Diagonal stripes in the warning colour with transparent gaps, so radar
 * cells underneath stay visible and unshifted (a solid tint over purple
 * radar would read as code oranje).
 */
function buildHatchImageData(hex: string): { width: number; height: number; data: Uint8ClampedArray } {
  const size = 12;
  const stripe = 4;
  const [r, g, b] = hexToRgb(hex);
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = (y * size + x) * 4;
      if ((x + y) % size < stripe) {
        data[i] = r;
        data[i + 1] = g;
        data[i + 2] = b;
        data[i + 3] = 255;
      }
    }
  }
  return { width: size, height: size, data };
}

/** Register the hatch patterns; re-add after a style reload wiped them. */
function ensureWarningHatchImages(map: MaplibreMap): void {
  for (const [color, hex] of Object.entries(WARNING_COLORS) as [keyof typeof WARNING_COLORS, string][]) {
    const imageId = WARNING_HATCH_IMAGE_IDS[color];
    try {
      if (!map.hasImage(imageId)) {
        map.addImage(imageId, buildHatchImageData(hex));
      }
    } catch {
      // Style not ready; syncWarningOverlay is retried on load / styledata.
    }
  }
}

export function warningsToFeatureCollection(warnings: WarningView[]): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = [];
  for (const warning of warnings) {
    for (const part of warning.parts) {
      if (!part.geometry) {
        continue;
      }
      features.push({
        type: "Feature",
        id: part.id,
        properties: {
          color: part.color,
          fill: WARNING_COLORS[part.color],
          warningId: warning.id,
        },
        geometry: part.geometry as GeoJSON.Polygon | GeoJSON.MultiPolygon,
      });
    }
  }
  return { type: "FeatureCollection", features };
}


export function syncWarningOverlay(map: MaplibreMap, warnings: WarningView[]): void {
  const data = warningsToFeatureCollection(warnings);
  const existing = map.getSource(WARNINGS_SOURCE_ID) as GeoJSONSource | undefined;
  if (existing) {
    existing.setData(data);
  } else {
    map.addSource(WARNINGS_SOURCE_ID, { type: "geojson", data });
  }
  ensureWarningHatchImages(map);
  // Re-create the layers so a style from an older paint (solid 0.45 fill,
  // 2px line) is fully replaced instead of keeping stale paint properties.
  if (map.getLayer(WARNINGS_FILL_LAYER_ID)) {
    map.removeLayer(WARNINGS_FILL_LAYER_ID);
  }
  map.addLayer({
    id: WARNINGS_FILL_LAYER_ID,
    type: "fill",
    source: WARNINGS_SOURCE_ID,
    paint: {
      "fill-pattern": [
        "match",
        ["get", "color"],
        "yellow",
        WARNING_HATCH_IMAGE_IDS.yellow,
        "orange",
        WARNING_HATCH_IMAGE_IDS.orange,
        "red",
        WARNING_HATCH_IMAGE_IDS.red,
        WARNING_HATCH_IMAGE_IDS.yellow,
      ],
    },
  });
  if (map.getLayer(WARNINGS_LINE_LAYER_ID)) {
    map.removeLayer(WARNINGS_LINE_LAYER_ID);
  }
  map.addLayer({
    id: WARNINGS_LINE_LAYER_ID,
    type: "line",
    source: WARNINGS_SOURCE_ID,
    paint: {
      "line-color": ["get", "fill"],
      "line-width": WARNING_LINE_WIDTH,
      "line-opacity": 1,
    },
  });
  raiseWarningOverlay(map);
}

/** Keep the warning fill above later overlays such as the radar. */
export function raiseWarningOverlay(map: MaplibreMap): void {
  try {
    if (map.getLayer(WARNINGS_FILL_LAYER_ID)) {
      map.moveLayer(WARNINGS_FILL_LAYER_ID);
    }
    if (map.getLayer(WARNINGS_LINE_LAYER_ID)) {
      map.moveLayer(WARNINGS_LINE_LAYER_ID);
    }
  } catch {
    // Style not ready.
  }
}

export function removeWarningOverlay(map: MaplibreMap): void {
  try {
    if (map.getLayer(WARNINGS_LINE_LAYER_ID)) {
      map.removeLayer(WARNINGS_LINE_LAYER_ID);
    }
    if (map.getLayer(WARNINGS_FILL_LAYER_ID)) {
      map.removeLayer(WARNINGS_FILL_LAYER_ID);
    }
    if (map.getSource(WARNINGS_SOURCE_ID)) {
      map.removeSource(WARNINGS_SOURCE_ID);
    }
  } catch {
    // Style already gone.
  }
}
