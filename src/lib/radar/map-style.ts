import type {
  Coordinates,
  RasterLayerSpecification,
  RasterSourceSpecification,
  StyleSpecification,
} from "maplibre-gl";

import { RADAR_NL_BBOX } from "./constants";

/** Keyless global underlay (greyed out via raster paint properties). */
export const OSM_TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

/** Dutch basemap detail (BRT grijs) from PDOK, drawn on top of the OSM underlay. */
export const PDOK_BRT_TILE_URL =
  "https://service.pdok.nl/brt/achtergrondkaart/wmts/v2_0/grijs/EPSG:3857/{z}/{x}/{y}.png";

export const OSM_SOURCE_ID = "osm";
export const PDOK_SOURCE_ID = "pdok";
/** Layer ids match their source ids so paint props read as getPaintProperty("osm", …). */
export const OSM_LAYER_ID = "osm";
export const PDOK_LAYER_ID = "pdok";
export const RADAR_SOURCE_ID = "radar-frame";
export const RADAR_LAYER_ID = "radar-frame";

/** KNMI radar frame overlay opacity (unchanged from the previous map setup). */
export const RADAR_OVERLAY_OPACITY = 0.7;

/** Single attribution line; sources carry no attribution of their own. */
export const MAP_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" rel="noopener noreferrer" target="_blank">OpenStreetMap</a>, ' +
  '<a href="https://www.pdok.nl" rel="noopener noreferrer" target="_blank">PDOK</a> BRT, ' +
  '<a href="https://dataplatform.knmi.nl" rel="noopener noreferrer" target="_blank">KNMI</a>';

/**
 * MapLibre's camera assumes 512 px tiles per zoom step, but our raster sources
 * serve 256 px tiles (`tileSize: 256`). MapLibre therefore requests covering
 * tiles at `map zoom + log2(512 / 256) = map zoom + 1`, i.e. a MapLibre map at
 * camera zoom z renders the same scale as the app's 256 px-tile zoom scale
 * at z + 1.
 *
 * Every zoom value in this app (constants, `data-map-zoom`, clamps) stays on
 * that app scale; convert only at the MapLibre boundary with
 * {@link appZoomToMaplibre} / {@link maplibreZoomToApp} so the reported
 * zoom keeps the scale the e2e tests assert on (e.g. zoom >= 8 on Amsterdam).
 */
export const MAPLIBRE_RASTER_TILE_SIZE = 256;
export const APP_TO_MAPLIBRE_ZOOM_OFFSET = Math.log2(
  512 / MAPLIBRE_RASTER_TILE_SIZE,
); // = 1

/** App-scale zoom (256 px raster tiles) -> MapLibre camera zoom. */
export function appZoomToMaplibre(zoom: number): number {
  return zoom - APP_TO_MAPLIBRE_ZOOM_OFFSET;
}

/** MapLibre camera zoom -> app-scale zoom (what we report in the DOM). */
export function maplibreZoomToApp(zoom: number): number {
  return zoom + APP_TO_MAPLIBRE_ZOOM_OFFSET;
}

type BBox = {
  minLon: number;
  minLat: number;
  maxLon: number;
  maxLat: number;
};

/**
 * Extends each side of the bbox by `ratio` of its own size (in degrees),
 * like padding a lat/lng bounds object.
 */
export function padBBox(bbox: BBox, ratio: number): BBox {
  const heightBuffer = Math.abs(bbox.minLat - bbox.maxLat) * ratio;
  const widthBuffer = Math.abs(bbox.minLon - bbox.maxLon) * ratio;
  return {
    minLon: bbox.minLon - widthBuffer,
    minLat: bbox.minLat - heightBuffer,
    maxLon: bbox.maxLon + widthBuffer,
    maxLat: bbox.maxLat + heightBuffer,
  };
}

/** [[west, north], [east, north], [east, south], [west, south]] for the radar image source. */
export function radarImageCoordinates(): Coordinates {
  const { minLon, minLat, maxLon, maxLat } = RADAR_NL_BBOX;
  return [
    [minLon, maxLat],
    [maxLon, maxLat],
    [maxLon, minLat],
    [minLon, minLat],
  ];
}

export type BasemapTheme = "light" | "dark";

type RasterPaint = RasterLayerSpecification["paint"];

/**
 * Paint values for the two basemap layers (OSM underlay + PDOK BRT grijs).
 * Light keeps the original grey map; dark inverts brightness (min > max) so
 * the white land of the light basemap becomes near-black while staying grey.
 *
 * Elk thema zet ALLE vijf de raster-sleutels expliciet op BEIDE lagen:
 * bij een runtime wissel (applyBasemapTheme) houdt MapLibre anders de
 * vorige waarde van een sleutel die niet opnieuw wordt gezet, waardoor een
 * dark→light wissel donkere brightness/saturation/contrast zou houden.
 * De light-waarden zijn exact de MapLibre-defaults (PDOK) resp. de oude
 * waarden (OSM), zodat light er identiek uitziet als bij direct laden.
 */
export function basemapPaint(theme: BasemapTheme): {
  [OSM_LAYER_ID]: RasterPaint;
  [PDOK_LAYER_ID]: RasterPaint;
} {
  if (theme === "dark") {
    return {
      [OSM_LAYER_ID]: {
        "raster-opacity": 1,
        "raster-saturation": -1,
        "raster-brightness-min": 0.92,
        "raster-brightness-max": 0.08,
        "raster-contrast": -0.1,
      },
      [PDOK_LAYER_ID]: {
        "raster-opacity": 0.9,
        "raster-saturation": -1,
        "raster-brightness-min": 0.9,
        "raster-brightness-max": 0.1,
        "raster-contrast": -0.05,
      },
    };
  }
  return {
    [OSM_LAYER_ID]: {
      // Fully grey underlay (replaces the old CSS filter on the basemap pane).
      "raster-opacity": 1,
      "raster-saturation": -1,
      "raster-brightness-min": 0.1,
      "raster-brightness-max": 1,
      "raster-contrast": -0.12,
    },
    [PDOK_LAYER_ID]: {
      // MapLibre-defaults expliciet, zodat een dark→light wissel ze reset.
      "raster-opacity": 0.9,
      "raster-saturation": 0,
      "raster-brightness-min": 0,
      "raster-brightness-max": 1,
      "raster-contrast": 0,
    },
  };
}

/**
 * Inline basemap style: grey OSM underlay with PDOK BRT grijs on top.
 * No external style URL and no per-source attribution (a single custom
 * AttributionControl line is used instead).
 */
export function buildMapStyle(theme: BasemapTheme = "light"): StyleSpecification {
  const paint = basemapPaint(theme);
  const osmSource: RasterSourceSpecification = {
    type: "raster",
    tiles: [OSM_TILE_URL],
    tileSize: MAPLIBRE_RASTER_TILE_SIZE,
    maxzoom: 19,
  };
  const pdokSource: RasterSourceSpecification = {
    type: "raster",
    tiles: [PDOK_BRT_TILE_URL],
    tileSize: MAPLIBRE_RASTER_TILE_SIZE,
    maxzoom: 19,
  };
  return {
    version: 8,
    name: "knmi-weer-basemap",
    sources: {
      [OSM_SOURCE_ID]: osmSource,
      [PDOK_SOURCE_ID]: pdokSource,
    },
    layers: [
      {
        id: OSM_LAYER_ID,
        type: "raster",
        source: OSM_SOURCE_ID,
        paint: paint[OSM_LAYER_ID],
      },
      {
        id: PDOK_LAYER_ID,
        type: "raster",
        source: PDOK_SOURCE_ID,
        paint: paint[PDOK_LAYER_ID],
      },
    ],
  };
}
