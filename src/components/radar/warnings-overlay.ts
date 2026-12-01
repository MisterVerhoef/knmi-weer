import type { ExpressionSpecification, GeoJSONSource, Map as MaplibreMap } from "maplibre-gl";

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
          warningId: warning.id,
        },
        geometry: part.geometry as GeoJSON.Polygon | GeoJSON.MultiPolygon,
      });
    }
  }
  return { type: "FeatureCollection", features };
}

function colorMatch(): ExpressionSpecification {
  return [
    "match",
    ["get", "color"],
    "red",
    WARNING_COLORS.red,
    "orange",
    WARNING_COLORS.orange,
    WARNING_COLORS.yellow,
  ] as ExpressionSpecification;
}

export function syncWarningOverlay(map: MaplibreMap, warnings: WarningView[]): void {
  if (!map.isStyleLoaded()) {
    return;
  }
  const data = warningsToFeatureCollection(warnings);
  const existing = map.getSource(WARNINGS_SOURCE_ID) as GeoJSONSource | undefined;
  if (existing) {
    existing.setData(data);
    return;
  }
  map.addSource(WARNINGS_SOURCE_ID, { type: "geojson", data });
  map.addLayer({
    id: WARNINGS_FILL_LAYER_ID,
    type: "fill",
    source: WARNINGS_SOURCE_ID,
    paint: {
      "fill-color": colorMatch(),
      "fill-opacity": 0.32,
    },
  });
  map.addLayer({
    id: WARNINGS_LINE_LAYER_ID,
    type: "line",
    source: WARNINGS_SOURCE_ID,
    paint: {
      "line-color": colorMatch(),
      "line-width": 1.5,
      "line-opacity": 0.9,
    },
  });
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
