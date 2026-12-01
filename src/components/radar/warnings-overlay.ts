import type { GeoJSONSource, Map as MaplibreMap } from "maplibre-gl";

import { WARNING_COLORS } from "@/lib/warnings/constants";
import type { WarningView } from "@/lib/warnings/types";

export const WARNINGS_SOURCE_ID = "knmi-warnings";
export const WARNINGS_FILL_LAYER_ID = "knmi-warnings-fill";
export const WARNINGS_LINE_LAYER_ID = "knmi-warnings-line";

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
  if (!map.getLayer(WARNINGS_FILL_LAYER_ID)) {
    map.addLayer({
      id: WARNINGS_FILL_LAYER_ID,
      type: "fill",
      source: WARNINGS_SOURCE_ID,
      paint: {
        "fill-color": ["get", "fill"],
        "fill-opacity": 0.45,
      },
    });
  }
  if (!map.getLayer(WARNINGS_LINE_LAYER_ID)) {
    map.addLayer({
      id: WARNINGS_LINE_LAYER_ID,
      type: "line",
      source: WARNINGS_SOURCE_ID,
      paint: {
        "line-color": ["get", "fill"],
        "line-width": 2,
        "line-opacity": 0.95,
      },
    });
  }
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
