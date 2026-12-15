import { describe, expect, it } from "vitest";

import { RADAR_NL_BBOX } from "./constants";
import {
  APP_TO_MAPLIBRE_ZOOM_OFFSET,
  appZoomToMaplibre,
  basemapPaint,
  buildMapStyle,
  maplibreZoomToApp,
  MAP_ATTRIBUTION,
  OSM_LAYER_ID,
  OSM_SOURCE_ID,
  OSM_TILE_URL,
  padBBox,
  PDOK_LAYER_ID,
  PDOK_SOURCE_ID,
  PDOK_BRT_TILE_URL,
  radarImageCoordinates,
} from "./map-style";

type Paint = Record<string, number>;

function asNums(paint: unknown): Paint {
  return paint as Paint;
}

function layerPaint(
  style: ReturnType<typeof buildMapStyle>,
  layerId: string,
): Paint {
  const layers = style.layers as { id: string; paint?: Paint }[];
  return layers.find((layer) => layer.id === layerId)?.paint ?? {};
}

describe("buildMapStyle", () => {
  const style = buildMapStyle();

  it("uses the exact OSM and PDOK tile URLs without proxying", () => {
    const sources = style.sources as Record<
      string,
      { tiles?: string[]; attribution?: string }
    >;
    expect(sources[OSM_SOURCE_ID]?.tiles).toEqual([
      "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    ]);
    expect(sources[PDOK_SOURCE_ID]?.tiles).toEqual([
      "https://service.pdok.nl/brt/achtergrondkaart/wmts/v2_0/grijs/EPSG:3857/{z}/{x}/{y}.png",
    ]);
    expect(OSM_TILE_URL).toBe("https://tile.openstreetmap.org/{z}/{x}/{y}.png");
    expect(PDOK_BRT_TILE_URL).toContain("service.pdok.nl/brt/achtergrondkaart");
  });

  it("serves 256px tiles with maxzoom 19 on both raster sources", () => {
    const sources = style.sources as Record<
      string,
      { tileSize: number; maxzoom: number; type: string }
    >;
    for (const id of [OSM_SOURCE_ID, PDOK_SOURCE_ID]) {
      expect(sources[id]?.type).toBe("raster");
      expect(sources[id]?.tileSize).toBe(256);
      expect(sources[id]?.maxzoom).toBe(19);
    }
  });

  it("carries no per-source attribution strings", () => {
    const sources = style.sources as Record<string, { attribution?: string }>;
    for (const source of Object.values(sources)) {
      expect(source.attribution ?? "").toBe("");
    }
    expect(MAP_ATTRIBUTION).toContain("OpenStreetMap");
    expect(MAP_ATTRIBUTION).toContain("PDOK");
    expect(MAP_ATTRIBUTION).toContain("KNMI");
    expect(MAP_ATTRIBUTION).toContain("openstreetmap.org/copyright");
    expect(MAP_ATTRIBUTION).toContain("pdok.nl");
    expect(MAP_ATTRIBUTION).toContain("dataplatform.knmi.nl");
  });

  it("greys out the OSM layer via raster-saturation -1 and puts PDOK on top", () => {
    const layers = style.layers as {
      id: string;
      source: string;
      paint?: Record<string, number>;
    }[];
    const osm = layers.find((layer) => layer.id === OSM_LAYER_ID);
    const pdok = layers.find((layer) => layer.id === PDOK_LAYER_ID);
    expect(osm?.source).toBe(OSM_SOURCE_ID);
    expect(osm?.paint?.["raster-saturation"]).toBe(-1);
    expect(osm?.paint?.["raster-brightness-min"]).toBeCloseTo(0.1);
    expect(osm?.paint?.["raster-brightness-max"]).toBe(1);
    expect(osm?.paint?.["raster-contrast"]).toBeCloseTo(-0.12);
    expect(pdok?.source).toBe(PDOK_SOURCE_ID);
    expect(pdok?.paint?.["raster-opacity"]).toBeCloseTo(0.9);
    expect(layers.indexOf(pdok!)).toBeGreaterThan(layers.indexOf(osm!));
  });

  it("contains no external style URL beyond the two tile hosts", () => {
    expect(style).not.toHaveProperty("glyphs");
    expect(style).not.toHaveProperty("sprite");
    const serialized = JSON.stringify(style);
    expect(serialized).not.toMatch(/https?:\/\/(?!tile\.openstreetmap\.org|service\.pdok\.nl)/);
  });
});

describe("basemapPaint", () => {
  it("light is exact de oude waarden (ongewijzigd grijs kaartbeeld)", () => {
    const raw = basemapPaint("light");
    const paint = {
      [OSM_LAYER_ID]: asNums(raw[OSM_LAYER_ID]),
      [PDOK_LAYER_ID]: asNums(raw[PDOK_LAYER_ID]),
    };
    expect(paint[OSM_LAYER_ID]).toEqual({
      "raster-opacity": 1,
      "raster-saturation": -1,
      "raster-brightness-min": 0.1,
      "raster-brightness-max": 1,
      "raster-contrast": -0.12,
    });
    // PDOK light = de MapLibre-defaults expliciet gezet, zodat een
    // dark→light wissel de donkere waarden reset.
    expect(paint[PDOK_LAYER_ID]).toEqual({
      "raster-opacity": 0.9,
      "raster-saturation": 0,
      "raster-brightness-min": 0,
      "raster-brightness-max": 1,
      "raster-contrast": 0,
    });
    // Light theme van buildMapStyle moet exact gelijk zijn aan de oude style.
    expect(layerPaint(buildMapStyle("light"), OSM_LAYER_ID)).toEqual(
      paint[OSM_LAYER_ID],
    );
    expect(layerPaint(buildMapStyle("light"), PDOK_LAYER_ID)).toEqual(
      paint[PDOK_LAYER_ID],
    );
    expect(layerPaint(buildMapStyle(), OSM_LAYER_ID)).toEqual(
      paint[OSM_LAYER_ID],
    );
  });

  it("dark inverteert de helderheid (min > max) en houdt de kaart grijs", () => {
    const raw = basemapPaint("dark");
    const osm = asNums(raw[OSM_LAYER_ID]);
    const pdok = asNums(raw[PDOK_LAYER_ID]);
    expect(osm["raster-opacity"]).toBe(1);
    expect(osm["raster-saturation"]).toBe(-1);
    expect(osm["raster-brightness-min"]).toBeGreaterThan(osm["raster-brightness-max"]);
    expect(osm["raster-brightness-min"]).toBeCloseTo(0.92);
    expect(osm["raster-brightness-max"]).toBeCloseTo(0.08);
    expect(osm["raster-contrast"]).toBeCloseTo(-0.1);
    expect(pdok["raster-opacity"]).toBeCloseTo(0.9);
    expect(pdok["raster-saturation"]).toBe(-1);
    expect(pdok["raster-brightness-min"]).toBeGreaterThan(pdok["raster-brightness-max"]);
    expect(pdok["raster-brightness-min"]).toBeCloseTo(0.9);
    expect(pdok["raster-brightness-max"]).toBeCloseTo(0.1);
    expect(pdok["raster-contrast"]).toBeCloseTo(-0.05);
    // Ook in dark blijft de OSM-onderlaag grijs (data-basemap-grey).
    expect(layerPaint(buildMapStyle("dark"), OSM_LAYER_ID)["raster-saturation"]).toBe(-1);
  });

  it("beide thema's zetten voor elke laag exact dezelfde set sleutels", () => {
    // MapLibre houdt een paint-waarde vast als een sleutel bij een runtime
    // wissel niet opnieuw wordt gezet; beide thema's moeten daarom per laag
    // exact dezelfde vijf sleutels definiëren.
    const fiveKeys = [
      "raster-opacity",
      "raster-saturation",
      "raster-brightness-min",
      "raster-brightness-max",
      "raster-contrast",
    ];
    for (const layerId of [OSM_LAYER_ID, PDOK_LAYER_ID] as const) {
      const lightKeys = Object.keys(asNums(basemapPaint("light")[layerId])).sort();
      const darkKeys = Object.keys(asNums(basemapPaint("dark")[layerId])).sort();
      expect(lightKeys).toEqual([...fiveKeys].sort());
      expect(darkKeys).toEqual(lightKeys);
    }
  });
});

describe("zoom conversion (256px tiles in MapLibre)", () => {
  it("offsets MapLibre camera zoom by exactly 1 versus the app scale", () => {
    expect(APP_TO_MAPLIBRE_ZOOM_OFFSET).toBe(1);
    expect(appZoomToMaplibre(8)).toBe(7);
    expect(maplibreZoomToApp(7)).toBe(8);
  });

  it("round-trips", () => {
    for (const zoom of [6, 8, 10, 19]) {
      expect(maplibreZoomToApp(appZoomToMaplibre(zoom))).toBe(zoom);
    }
  });
});

describe("padBBox", () => {
  it("pads each side by the given ratio of its own size", () => {
    const padded = padBBox(RADAR_NL_BBOX, 0.15);
    const height = RADAR_NL_BBOX.maxLat - RADAR_NL_BBOX.minLat;
    const width = RADAR_NL_BBOX.maxLon - RADAR_NL_BBOX.minLon;
    expect(padded.minLat).toBeCloseTo(RADAR_NL_BBOX.minLat - 0.15 * height);
    expect(padded.maxLat).toBeCloseTo(RADAR_NL_BBOX.maxLat + 0.15 * height);
    expect(padded.minLon).toBeCloseTo(RADAR_NL_BBOX.minLon - 0.15 * width);
    expect(padded.maxLon).toBeCloseTo(RADAR_NL_BBOX.maxLon + 0.15 * width);
  });
});

describe("radarImageCoordinates", () => {
  it("maps the KNMI radar bbox corners in MapLibre order", () => {
    const coords = radarImageCoordinates();
    expect(coords).toEqual([
      [RADAR_NL_BBOX.minLon, RADAR_NL_BBOX.maxLat],
      [RADAR_NL_BBOX.maxLon, RADAR_NL_BBOX.maxLat],
      [RADAR_NL_BBOX.maxLon, RADAR_NL_BBOX.minLat],
      [RADAR_NL_BBOX.minLon, RADAR_NL_BBOX.minLat],
    ]);
  });
});
