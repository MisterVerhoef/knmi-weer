"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type {
  ImageSource as MaplibreImageSource,
  Map as MaplibreMap,
  MapMouseEvent as MaplibreMouseEvent,
  MapSourceDataEvent,
  Marker as MaplibreMarker,
} from "maplibre-gl";

import { RADAR_NL_BBOX } from "@/lib/radar/constants";
import { clampFitPaddingToCanvas, type MapFitPadding } from "@/lib/radar/map-fit-padding";
import {
  basemapPaint,
  buildMapStyle,
  type BasemapTheme,
  appZoomToMaplibre,
  MAP_ATTRIBUTION,
  maplibreZoomToApp,
  OSM_LAYER_ID,
  padBBox,
  PDOK_LAYER_ID,
  radarImageCoordinates,
  RADAR_LAYER_ID,
  RADAR_OVERLAY_OPACITY,
  RADAR_SOURCE_ID,
} from "@/lib/radar/map-style";
import {
  RADAR_MAP_FILL_MIN_ZOOM,
  RADAR_MAP_FIT_BOUNDS,
  RADAR_MAP_FIT_MAX_ZOOM,
  RADAR_MAP_MAX_ZOOM,
  RADAR_MAP_MAX_ZOOM_3D,
  RADAR_MAP_MIN_ZOOM,
} from "@/lib/radar/map-view";
import { layoutStationMarkers, type Box } from "@/lib/station/marker-layout";
import {
  stationDisplayTemperature,
  stationMarkerKind,
  stationMeasuresOnlyWind,
  WIND_ONLY_NOTE,
  stationMarkerWindText,
  windArrowRotation,
  stationMarkerLabel,
  stationMarkerShowsTemperature,
  stationsInView,
  type MapBounds,
} from "@/lib/station/map-stations";
import {
  clampStationPopoverPlacement,
  parseChromeBottomPx,
  stationObservationSummary,
} from "@/lib/station/station-popover";
import type { MapStation } from "@/lib/station/types";
import {
  MODEL_GRID_MAX_ZOOM,
  MODEL_GRID_MIN_LABEL_SPACING_PX,
  MODEL_GRID_MIN_LABEL_SPACING_WIDE_PX,
  MODEL_GRID_STEP_LAT,
  MODEL_GRID_STEP_LON,
} from "@/lib/model-grid/constants";
import { modelGridLabel, modelGridStride, thinModelGrid } from "@/lib/model-grid/grid";
import { labelHitsPlaceName, MAJOR_PLACE_NAMES, placeNameScreenBox } from "@/lib/model-grid/place-names";
import type { ModelGridValue } from "@/lib/model-grid/types";
import {
  describeWeather,
  weatherConditionText,
  weatherGlyphFor,
  type WeatherGlyphKind,
} from "@/lib/weather/weather-code";
import { isDaylight } from "@/lib/weather/daylight";
import {
  formatAmsterdamClock,
  formatOneDecimalNl,
  windDirectionToCompass,
  windSpeedToBeaufort,
} from "@/lib/weather/format";
import { createWeatherGlyphSvg } from "@/components/icons/weather-glyphs";
import { applyMap3dMode, MAP_3D_KEY } from "@/lib/radar/map-3d";
import { registerHillshadeProtocol } from "@/lib/radar/hillshade-protocol";
import {
  buildingsShouldBeActive,
  HILLSHADE_LAYER_ID,
  HILLSHADE_MAX_ZOOM,
  HILLSHADE_SOURCE_ID,
  isDistantPitchedLabel,
  mapAttributionFor,
  TERRAIN_MIN_ZOOM,
  terrainShouldBeActive,
} from "@/lib/radar/terrain";
import { usePersistentFlag } from "@/lib/use-persistent-flag";
import { useResolvedTheme } from "@/lib/theme/use-resolved-theme";

import { Map3dControl } from "./map-3d-control";
import { MapRecenterControl } from "./map-recenter-control";
import { atmosphereArrowSize } from "@/lib/atmosphere/samples";
import type { AtmosphereSample } from "@/lib/atmosphere/types";
import { cloudSampleAtLngLat } from "@/lib/clouds/samples";
import type { CloudSample } from "@/lib/clouds/types";
import type { WarningView } from "@/lib/warnings/types";
import {
  raiseWarningOverlay,
  removeWarningOverlay,
  syncWarningOverlay,
  WARNINGS_FILL_LAYER_ID,
} from "./warnings-overlay";

import {
  mountAtmosphereOverlay,
  removeAtmosphereOverlayDom,
  unmountAtmosphereOverlay,
  updateAtmosphereOverlay,
  type AtmosphereOverlayHandle,
} from "./atmosphere-overlay";
import {
  mountCloudsOverlay,
  unmountCloudsOverlay,
  updateCloudsOverlay,
  type CloudsOverlayHandle,
} from "./clouds-overlay";
import {
  mountBuildingsOverlay,
  unmountTerrainOverlay,
  type BuildingsTileset,
  type TerrainOverlayHandle,
} from "./terrain-overlay";
import { WeatherConditionIcon } from "@/components/icons/WeatherIcons";

/** MapLibre GL JS is lazy-loaded inside the map effect; this is its module type. */
type MaplibreModule = typeof import("maplibre-gl");

type RainRadarMapProps = {
  latitude: number;
  longitude: number;
  placeName: string;
  frameUrl: string | null;
  frameTime: string | null;
  className?: string;
  /** Increment after surrounding layout changes (panel/sheet) to refit NL bounds. */
  layoutEpoch?: number;
  fitPadding?: MapFitPadding;
  /** Full-bleed map: frame Netherlands on load (still respects user min/max zoom). */
  preferNlFill?: boolean;
  onFrameOverlayError?: () => void;
  /** All KNMI stations with their latest observation (markers, silent on error). */
  stations?: MapStation[];
  /** Currently selected station id (gets the `station-marker--selected` style). */
  selectedStationId?: string | null;
  /** Called when a station marker is clicked/activated (null clears). */
  onStationSelect?: (station: MapStation | null) => void;
  /** Map chrome hidden (mobile sheet expanded): popover anchors above the peek. */
  hideMapChrome?: boolean;
  /**
   * "Verwachting (model)" grid values for the current hour (empty = layer
   * off). Shown as non-interactive labels that always give way to stations.
   */
  modelValues?: ModelGridValue[];
  /** Model layer hidden because the map is zoomed in past MODEL_GRID_MAX_ZOOM. */
  onModelZoomHiddenChange?: (hidden: boolean) => void;
  /** Wind/temperature arrows at height for the selected atmosphere level. */
  atmosphereSamples?: AtmosphereSample[];
  /** Low/mid/high cloud cover cells for the selected band (empty = layer off). */
  cloudSamples?: CloudSample[];
  /** Cloud layer toggled on (may still have no visible cells when the sky is clear). */
  cloudsOn?: boolean;
  /** Active public warning areas (empty = none). */
  warnings?: WarningView[];
};

/** Same extent the previous map's `RADAR_BOUNDS` covered (KNMI radar composite). */
const NL_MAX_BOUNDS_PADDED = padBBox(RADAR_NL_BBOX, 0.15);
/** Padded NL max bounds as lng/lat pairs for MapLibre's `maxBounds`. */
const NL_MAX_BOUNDS_LNG_LAT: [[number, number], [number, number]] = [
  [NL_MAX_BOUNDS_PADDED.minLon, NL_MAX_BOUNDS_PADDED.minLat],
  [NL_MAX_BOUNDS_PADDED.maxLon, NL_MAX_BOUNDS_PADDED.maxLat],
];

const VIEW_FIT_BOUNDS_LNG_LAT: [[number, number], [number, number]] = [
  [RADAR_MAP_FIT_BOUNDS.minLon, RADAR_MAP_FIT_BOUNDS.minLat],
  [RADAR_MAP_FIT_BOUNDS.maxLon, RADAR_MAP_FIT_BOUNDS.maxLat],
];

const VIEW_FIT_CENTER: [number, number] = [
  (RADAR_MAP_FIT_BOUNDS.minLon + RADAR_MAP_FIT_BOUNDS.maxLon) / 2,
  (RADAR_MAP_FIT_BOUNDS.minLat + RADAR_MAP_FIT_BOUNDS.maxLat) / 2,
];

/** Image source coordinates for the KNMI radar frame (see RADAR_NL_BBOX). */
const RADAR_COORDS = radarImageCoordinates();

const DEFAULT_FIT_PADDING: MapFitPadding = {
  top: 16,
  right: 16,
  bottom: 16,
  left: 16,
};

/** Only fit once the container has a real size (same threshold as before). */
const MIN_CONTAINER_SIZE = 32;
/** Refit NL only after a layout change larger than this (px). */
const RESIZE_REFIT_DELTA = 48;
/** Pan to the marker when it falls outside the view shrunk by this ratio. */
const MARKER_VIEW_PAD = 0.12;
/** Never leave data-radar-frame="loading" hanging (e.g. at min zoom). */
const FRAME_SETTLE_TIMEOUT_MS = 10_000;

/** Margin ratio around the map bounds for station markers (see stationsInView). */
const STATION_VIEW_MARGIN = 0.15;
/** Throttle for recomputing station markers on moveend/zoomend. */
const STATION_SYNC_THROTTLE_MS = 120;
/** Approximate marker element height used to place the popover above it. */
const STATION_MARKER_HEIGHT_PX = 28;
/** Breakpoint below which the popover reserves the bottom-sheet peek area. */
const SMALL_SCREEN_QUERY = "(max-width: 1023px)";

type StationMarkerElements = {
  button: HTMLButtonElement;
  temp: HTMLSpanElement;
  arrow: HTMLSpanElement;
  icon: HTMLSpanElement;
};

/** Weather pictogram size on map markers (px). */
const MARKER_GLYPH_PX = 16;
/** Weather pictogram size on model grid labels (px): smaller, they are background. */
const MODEL_LABEL_GLYPH_PX = 12;

/** Glyph for a marker condition, or null without one. */
function markerGlyph(condition: { code: number; isDay: boolean } | null | undefined) {
  return condition ? weatherGlyphFor(describeWeather(condition.code).icon, condition.isDay) : null;
}

/** Swap the pictogram only when the glyph changes (markers re-sync often). */
function setMarkerGlyph(
  host: HTMLElement,
  glyph: WeatherGlyphKind | null,
  sizePx: number = MARKER_GLYPH_PX,
): void {
  const next = glyph ?? "";
  if (host.dataset.glyph !== next) {
    host.dataset.glyph = next;
    host.replaceChildren(...(glyph ? [createWeatherGlyphSvg(glyph, sizePx)] : []));
  }
  host.hidden = glyph === null;
}

function createMarkerElement(placeName: string): {
  element: HTMLElement;
  label: HTMLElement;
} {
  const element = document.createElement("div");
  element.className = "radar-marker";
  element.setAttribute("aria-hidden", "true");
  const label = document.createElement("div");
  label.className = "radar-marker-label";
  label.textContent = placeName;
  const dot = document.createElement("div");
  dot.className = "radar-marker-dot";
  element.append(label, dot);
  return { element, label };
}

/** A real <button> so station markers are clickable and keyboard-focusable. */
function createStationMarkerElement(): StationMarkerElements {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "station-marker focus-ring";
  button.dataset.testid = "station-marker";
  const arrow = document.createElement("span");
  arrow.className = "station-marker__arrow";
  arrow.setAttribute("aria-hidden", "true");
  // 12 px SVG arrow (pointing up; rotated to where the wind blows to).
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 12 12");
  svg.setAttribute("width", "12");
  svg.setAttribute("height", "12");
  svg.setAttribute("focusable", "false");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", "M6 1 L10.5 7 H7.4 V11 H4.6 V7 H1.5 Z");
  path.setAttribute("fill", "currentColor");
  svg.append(path);
  arrow.append(svg);
  const icon = document.createElement("span");
  icon.className = "station-marker__icon";
  icon.setAttribute("aria-hidden", "true");
  icon.dataset.testid = "station-marker-icon";
  icon.hidden = true;
  const temp = document.createElement("span");
  temp.className = "station-marker__temp";
  temp.setAttribute("aria-hidden", "true");
  button.append(arrow, icon, temp);
  return { button, temp, arrow, icon };
}

function applyStationMarkerState(
  elements: StationMarkerElements,
  station: MapStation,
  showTemperature: boolean,
  selected: boolean,
): void {
  const kind = stationMarkerKind(station.observation);
  // Wind-only stations show an arrow + Bft instead of a bare "–"; stations
  // without temperature or wind are a small dot.
  const showText = showTemperature && kind !== "none";
  const rotation = kind === "wind" ? windArrowRotation(station.observation) : null;
  elements.temp.textContent =
    kind === "temperature"
      ? stationDisplayTemperature(station)
      : kind === "wind"
        ? stationMarkerWindText(station.observation)
        : "";
  // Weather picture (model) next to the temperature; never on wind-only chips.
  const glyph = kind === "temperature" ? markerGlyph(station.condition) : null;
  setMarkerGlyph(elements.icon, glyph);
  elements.button.dataset.condition = glyph ?? "";
  elements.arrow.hidden = rotation === null;
  elements.arrow.style.transform = rotation === null ? "" : `rotate(${rotation}deg)`;
  elements.button.setAttribute("aria-label", stationMarkerLabel(station));
  elements.button.dataset.stationId = station.id;
  elements.button.dataset.kind = kind;
  elements.button.classList.toggle("station-marker--chip", showText);
  elements.button.classList.toggle("station-marker--dot", !showText);
  elements.button.classList.toggle("station-marker--wind", kind === "wind");
  elements.button.classList.toggle("station-marker--selected", selected);
  elements.button.setAttribute("aria-pressed", selected ? "true" : "false");
}

/** Priority for collision layout: temperature > wind > dot, nearer the place first. */
function stationLayoutPriority(
  station: MapStation,
  point: { x: number; y: number },
  focus: { x: number; y: number } | null,
): number {
  const kind = stationMarkerKind(station.observation);
  const kindScore = kind === "temperature" ? 3 : kind === "wind" ? 2 : 1;
  const distance = focus ? Math.hypot(point.x - focus.x, point.y - focus.y) : 0;
  return kindScore * 100_000 - Math.min(distance, 99_999);
}

/** Stable empty list so effects do not re-run on every render. */
const NO_MODEL_VALUES: ModelGridValue[] = [];
const NO_ATMOSPHERE_SAMPLES: AtmosphereSample[] = [];
const NO_CLOUD_SAMPLES: CloudSample[] = [];


/** Extra space around model labels so the grid stays airy. */
const MODEL_LABEL_PADDING_PX = 3;

/** A model grid label: plain text, hidden from assistive tech (see caption). */
/**
 * Grid stride so labels sit at least `minSpacingPx` apart; zooming in brings
 * every point back.
 */
function modelGridStrideFor(map: MaplibreMap, minSpacingPx: number): 1 | 2 | 4 {
  const center = map.getCenter();
  const origin = map.project([center.lng, center.lat]);
  const east = map.project([center.lng + MODEL_GRID_STEP_LON, center.lat]);
  const north = map.project([center.lng, center.lat + MODEL_GRID_STEP_LAT]);
  return modelGridStride(east.x - origin.x, origin.y - north.y, minSpacingPx);
}

function isNarrowViewport(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(max-width: 1023px)").matches;
}

/**
 * Model values to show: those in view, thinned to a coarser grid so labels sit
 * far enough apart on every viewport (wider minimum on wide viewports), and
 * without labels that would cover a major place name (e.g. a 9° chip on
 * Purmerend).
 */
function modelValuesForView(map: MaplibreMap, values: ModelGridValue[]): ModelGridValue[] {
  const inView = modelValuesInView(values, stationBoundsOf(map), STATION_VIEW_MARGIN);
  const narrow = isNarrowViewport();
  const minSpacingPx = narrow
    ? MODEL_GRID_MIN_LABEL_SPACING_PX
    : MODEL_GRID_MIN_LABEL_SPACING_WIDE_PX;
  const thinned = thinModelGrid(inView, modelGridStrideFor(map, minSpacingPx));
  const pitch = map.getPitch();
  const viewportHeight = map.getContainer().clientHeight;
  const places = MAJOR_PLACE_NAMES.map((place) => ({
    name: place.name,
    at: map.project([place.longitude, place.latitude]),
  }));
  return thinned.filter((value) => {
    const at = map.project([value.longitude, value.latitude]);
    if (isDistantPitchedLabel(at.y, viewportHeight, pitch)) {
      return false;
    }
    return !labelHitsPlaceName(at, places);
  });
}

function createModelLabelElement(): HTMLDivElement {
  const element = document.createElement("div");
  element.className = "model-grid-label";
  element.dataset.testid = "model-grid-label";
  element.setAttribute("aria-hidden", "true");
  const icon = document.createElement("span");
  icon.className = "model-grid-label__icon";
  icon.hidden = true;
  const text = document.createElement("span");
  text.className = "model-grid-label__text";
  element.append(icon, text);
  return element;
}

/** Temperature text plus weather pictogram of one model label. */
function applyModelLabel(element: HTMLDivElement, value: ModelGridValue): void {
  const [icon, text] = element.children as unknown as [HTMLSpanElement, HTMLSpanElement];
  text.textContent = modelGridLabel(value.temperatureC);
  // Unknown is_day is never assumed to be day: sun-elevation safety net.
  const isDay = value.isDay ?? isDaylight(value.latitude, value.longitude, new Date());
  const glyph = markerGlyph(
    value.weatherCode === null ? null : { code: value.weatherCode, isDay },
  );
  setMarkerGlyph(icon, glyph, MODEL_LABEL_GLYPH_PX);
  element.dataset.condition = glyph ?? "";
  element.title =
    value.weatherCode === null
      ? ""
      : `${modelGridLabel(value.temperatureC)}, ${weatherConditionText(value.weatherCode, isDay)} (model)`;
}

/** Grid values inside the view bounds expanded by `marginRatio`. */
function modelValuesInView(
  values: ModelGridValue[],
  bounds: MapBounds,
  marginRatio: number,
): ModelGridValue[] {
  const marginLon = (bounds.east - bounds.west) * marginRatio;
  const marginLat = (bounds.north - bounds.south) * marginRatio;
  return values.filter(
    (value) =>
      value.longitude >= bounds.west - marginLon &&
      value.longitude <= bounds.east + marginLon &&
      value.latitude >= bounds.south - marginLat &&
      value.latitude <= bounds.north + marginLat,
  );
}

/** Element box relative to the container, or null when not rendered. */
function relativeBox(element: Element | null | undefined, container: HTMLElement): Box | null {
  if (!element) {
    return null;
  }
  const rect = element.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) {
    return null;
  }
  const origin = container.getBoundingClientRect();
  return {
    left: rect.left - origin.left,
    top: rect.top - origin.top,
    right: rect.right - origin.left,
    bottom: rect.bottom - origin.top,
  };
}

function stationBoundsOf(map: MaplibreMap): MapBounds {
  const bounds = map.getBounds();
  return {
    west: bounds.getWest(),
    south: bounds.getSouth(),
    east: bounds.getEast(),
    north: bounds.getNorth(),
  };
}

/**
 * Keep the container dataset in sync for e2e/debugging. Zoom is reported on
 * the app scale: our raster sources use 256px tiles, so MapLibre renders one
 * zoom step further in than the app scale at the same numeric zoom
 * (see map-style.ts) — reported zoom = map.getZoom() + 1.
 */
function syncMapViewDataset(
  container: HTMLElement,
  map: MaplibreMap,
  marker?: { lat: number; lng: number } | null,
): void {
  const center = map.getCenter();
  container.dataset.mapZoom = String(
    Math.round(maplibreZoomToApp(map.getZoom())),
  );
  container.dataset.mapMinZoom = String(RADAR_MAP_MIN_ZOOM);
  container.dataset.mapCenterLat = center.lat.toFixed(3);
  container.dataset.mapCenterLng = center.lng.toFixed(3);
  container.dataset.mapPitch = String(Math.round(map.getPitch()));
  container.dataset.mapBearing = String(Math.round(map.getBearing()));
  if (marker) {
    container.dataset.mapMarkerLat = marker.lat.toFixed(3);
    container.dataset.mapMarkerLng = marker.lng.toFixed(3);
  }
}

function currentMarkerPoint(
  marker: MaplibreMarker | null,
): { lat: number; lng: number } | null {
  const lngLat = marker?.getLngLat();
  return lngLat ? { lat: lngLat.lat, lng: lngLat.lng } : null;
}

/** Is the point inside the view shrunk by a 12% margin on each side? */
function isInsideViewPadded(map: MaplibreMap, lat: number, lng: number): boolean {
  const bounds = map.getBounds();
  const latMargin = (bounds.getNorth() - bounds.getSouth()) * MARKER_VIEW_PAD;
  const lngMargin = (bounds.getEast() - bounds.getWest()) * MARKER_VIEW_PAD;
  return (
    lat >= bounds.getSouth() + latMargin &&
    lat <= bounds.getNorth() - latMargin &&
    lng >= bounds.getWest() + lngMargin &&
    lng <= bounds.getEast() - lngMargin
  );
}

function panToMarkerIfOutsideView(
  map: MaplibreMap,
  latitude: number,
  longitude: number,
): void {
  if (!isInsideViewPadded(map, latitude, longitude)) {
    // Keep the current zoom, just centre on the marker (plain re-centre).
    map.easeTo({ center: [longitude, latitude], duration: 400 });
  }
}

/** How far the search card, radar bar and sheet overlap this map canvas. */
function chromeInsetsFor(container: HTMLElement): {
  top: number;
  right: number;
  bottom: number;
  left: number;
} {
  const mapRect = container.getBoundingClientRect();
  const header = document.querySelector("[data-testid='map-search-overlay']");
  let top = 0;
  if (header instanceof HTMLElement && header.getClientRects().length > 0) {
    const box = header.getBoundingClientRect();
    top = Math.max(0, box.bottom - mapRect.top);
  }
  let bottomTop = mapRect.bottom;
  for (const testid of ["rain-radar-chrome", "weather-bottom-sheet"]) {
    const el = document.querySelector(`[data-testid='${testid}']`);
    if (!(el instanceof HTMLElement) || el.getClientRects().length === 0) {
      continue;
    }
    const box = el.getBoundingClientRect();
    if (box.top < bottomTop && box.bottom > mapRect.top) {
      bottomTop = box.top;
    }
  }
  return {
    top: Math.round(top),
    right: 12,
    bottom: Math.round(Math.max(0, mapRect.bottom - bottomTop)),
    left: 12,
  };
}

/**
 * If the place marker is still on the canvas but hidden under the radar bar
 * or the search card (e.g. after opening the legend on 375), nudge the view
 * so the pin sits in the remaining map. Does not run when the user has
 * panned the pin off the canvas.
 */
function keepMarkerClearOfChrome(
  map: MaplibreMap,
  container: HTMLElement,
  latitude: number,
  longitude: number,
): void {
  const point = map.project([longitude, latitude]);
  const width = container.clientWidth;
  const height = container.clientHeight;
  if (point.x < 0 || point.x > width || point.y < 0 || point.y > height) {
    return;
  }
  // Fully expanded sheet covers almost the whole map; do not try to fit
  // the pin into a hole that is too small for MapLibre.
  const app = document.querySelector(".map-first-app");
  if (app?.getAttribute("data-sheet-snap") === "expanded") {
    return;
  }
  const insets = chromeInsetsFor(container);
  const remainingWidth = width - insets.left - insets.right;
  const remainingHeight = height - insets.top - insets.bottom;
  if (remainingWidth < 48 || remainingHeight < 48) {
    return;
  }
  const margin = 8;
  const minX = insets.left + margin;
  const maxX = width - insets.right - margin;
  const minY = insets.top + margin;
  const maxY = height - insets.bottom - margin;
  let dx = 0;
  let dy = 0;
  if (point.x < minX) {
    dx = point.x - minX;
  } else if (point.x > maxX) {
    dx = point.x - maxX;
  }
  if (point.y < minY) {
    dy = point.y - minY;
  } else if (point.y > maxY) {
    dy = point.y - maxY;
  }
  if (dx === 0 && dy === 0) {
    return;
  }
  // Pan only — keep the zoom, so stations just outside the current view
  // (e.g. Wijdenes north of Amsterdam) stay on the map.
  const camera = map.project(map.getCenter());
  const next = map.unproject([camera.x + dx, camera.y + dy]);
  map.easeTo({ center: [next.lng, next.lat], duration: 400 });
}

/**
 * Frame the Netherlands: fit RADAR_MAP_FIT_BOUNDS with the given padding,
 * clamp the zoom to [max(minZoom, fill min zoom), RADAR_MAP_FIT_MAX_ZOOM] on
 * the app scale, keep the centre inside the padded NL max bounds and sync
 * the dataset.
 */
function clampViewToNlInner(
  map: MaplibreMap,
  fitPadding: MapFitPadding | undefined,
  preferNlFill: boolean | undefined,
): void {
  map.resize();
  const canvas = map.getCanvas();
  const pad = clampFitPaddingToCanvas(
    fitPadding ?? DEFAULT_FIT_PADDING,
    canvas.clientWidth,
    canvas.clientHeight,
  );
  if (!pad) {
    // 0 px canvas (hidden/collapsed): nothing to frame now; the next resize
    // or layout change frames NL again.
    return;
  }
  const fit = map.cameraForBounds(VIEW_FIT_BOUNDS_LNG_LAT, {
    padding: { top: pad.top, right: pad.right, bottom: pad.bottom, left: pad.left },
  });
  // Floor the fitting zoom (like a bounds-zoom fit does) after converting
  // the MapLibre camera zoom back to the app scale.
  const fitZoomApp = maplibreZoomToApp(
    fit?.zoom ?? appZoomToMaplibre(RADAR_MAP_MIN_ZOOM),
  );
  const boundsZoom = Math.floor(fitZoomApp + 1e-9);
  const floorZoom = preferNlFill
    ? Math.max(RADAR_MAP_MIN_ZOOM, RADAR_MAP_FILL_MIN_ZOOM)
    : RADAR_MAP_MIN_ZOOM;
  const desiredZoom = Math.min(
    RADAR_MAP_FIT_MAX_ZOOM,
    Math.max(floorZoom, boundsZoom),
  );
  map.jumpTo({
    center: VIEW_FIT_CENTER,
    zoom: appZoomToMaplibre(desiredZoom),
  });

  // Mobile (D6): centre NL in the free map area between the overlays (plate
  // left, radar card + sheet below) instead of the canvas centre, so the
  // place pin is not hidden under the plate or the radar card.
  if (fitPadding?.centerInPadding) {
    const dx = (pad.right - pad.left) / 2;
    const dy = (pad.bottom - pad.top) / 2;
    if (dx !== 0 || dy !== 0) {
      map.jumpTo({
        center: map.unproject([
          canvas.clientWidth / 2 + dx,
          canvas.clientHeight / 2 + dy,
        ]),
      });
    }
  }

  // Keep the centre inside the padded NL max bounds.
  const center = map.getCenter();
  const clampedLng = Math.min(
    NL_MAX_BOUNDS_PADDED.maxLon,
    Math.max(NL_MAX_BOUNDS_PADDED.minLon, center.lng),
  );
  const clampedLat = Math.min(
    NL_MAX_BOUNDS_PADDED.maxLat,
    Math.max(NL_MAX_BOUNDS_PADDED.minLat, center.lat),
  );
  if (clampedLng !== center.lng || clampedLat !== center.lat) {
    map.jumpTo({ center: [clampedLng, clampedLat] });
  }

}

/**
 * Per map: is the current view still the automatic NL fit? Any camera move
 * that clampViewToNl did not start (user gesture, zoom button, recenter)
 * ends it, so a later overlay-only padding change does not undo it.
 */
const autoFitState = new WeakMap<MaplibreMap, { fitting: boolean; auto: boolean }>();

export function trackAutoFit(map: MaplibreMap): void {
  if (autoFitState.has(map)) {
    return;
  }
  autoFitState.set(map, { fitting: false, auto: true });
  map.on("movestart", () => {
    const state = autoFitState.get(map);
    if (state && !state.fitting) {
      state.auto = false;
    }
  });
}

function sameFitPaddingExceptBottom(a: MapFitPadding, b: MapFitPadding): boolean {
  return (
    a.top === b.top &&
    a.left === b.left &&
    a.right === b.right &&
    Boolean(a.centerInPadding) === Boolean(b.centerInPadding)
  );
}

function isAutoFitView(map: MaplibreMap): boolean {
  return autoFitState.get(map)?.auto ?? true;
}

function clampViewToNl(
  map: MaplibreMap,
  container: HTMLElement,
  fitPadding: MapFitPadding | undefined,
  preferNlFill: boolean | undefined,
  marker: MaplibreMarker | null,
): void {
  const fitState = autoFitState.get(map);
  if (fitState) {
    fitState.fitting = true;
  }
  try {
    clampViewToNlInner(map, fitPadding, preferNlFill);
  } finally {
    if (fitState) {
      fitState.fitting = false;
      fitState.auto = true;
    }
  }
  syncMapViewDataset(container, map, currentMarkerPoint(marker));
}

/** Add the radar image source + raster layer above the basemap layers. */
function ensureRadarSource(
  map: MaplibreMap,
  url: string,
): MaplibreImageSource | null {
  try {
    const existing = map.getSource(RADAR_SOURCE_ID) as
      | MaplibreImageSource
      | undefined;
    if (existing) {
      return existing;
    }
    if (!map.isStyleLoaded()) {
      return null;
    }
    map.addSource(RADAR_SOURCE_ID, {
      type: "image",
      url,
      coordinates: RADAR_COORDS,
    });
    map.addLayer(
      {
        id: RADAR_LAYER_ID,
        type: "raster",
        source: RADAR_SOURCE_ID,
        paint: {
          "raster-opacity": RADAR_OVERLAY_OPACITY,
          "raster-fade-duration": 0,
        },
      },
      // Relief shading stays above the radar so slopes remain readable.
      map.getLayer(HILLSHADE_LAYER_ID) ? HILLSHADE_LAYER_ID : undefined,
    );
    raiseWarningOverlay(map);
    return map.getSource(RADAR_SOURCE_ID) as MaplibreImageSource;
  } catch {
    return null;
  }
}

function removeRadarOverlay(map: MaplibreMap): void {
  try {
    if (map.getLayer(RADAR_LAYER_ID)) {
      map.removeLayer(RADAR_LAYER_ID);
    }
    if (map.getSource(RADAR_SOURCE_ID)) {
      map.removeSource(RADAR_SOURCE_ID);
    }
  } catch {
    // Style not ready (yet) — nothing to remove.
  }
}

/**
 * D6-S2: pas de basemapkleuren (alleen OSM-onderlaag + PDOK-laag) aan op het
 * opgeloste thema. De radarlaag, hillshade, terrain, waarschuwingen, wolken,
 * atmosfeer en modelgrid blijven onaangeroerd. Vangt een nog niet geladen
 * style af; de "load"-handler past het thema dan opnieuw toe.
 */
function applyBasemapTheme(
  map: MaplibreMap,
  theme: BasemapTheme,
  container: HTMLElement,
): void {
  container.dataset.basemapTheme = theme;
  const paint = basemapPaint(theme);
  try {
    for (const [layerId, props] of Object.entries(paint)) {
      for (const [property, value] of Object.entries(props ?? {})) {
        map.setPaintProperty(layerId, property, value);
      }
    }
    // Read-only debug/e2e: de toegepast brightness-min van de PDOK-laag
    // (0.9 in dark, 0 in light) om een dark→light wissel te verifiëren.
    container.dataset.basemapPdokBrightnessMin = String(
      map.getPaintProperty(PDOK_LAYER_ID, "raster-brightness-min"),
    );
  } catch {
    // Style not loaded yet — re-applied on the map "load" event.
  }
}

export function RainRadarMap({
  latitude,
  longitude,
  placeName,
  frameUrl,
  frameTime,
  className,
  layoutEpoch,
  fitPadding,
  preferNlFill,
  onFrameOverlayError,
  stations,
  selectedStationId,
  onStationSelect,
  hideMapChrome,
  modelValues = NO_MODEL_VALUES,
  onModelZoomHiddenChange,
  atmosphereSamples = NO_ATMOSPHERE_SAMPLES,
  cloudSamples = NO_CLOUD_SAMPLES,
  cloudsOn = false,
  warnings = [],
}: RainRadarMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MaplibreMap | null>(null);
  const maplibreRef = useRef<MaplibreModule | null>(null);
  const [mapState, setMapState] = useState<MaplibreMap | null>(null);
  // D6-S2: het opgeloste thema (data-theme of prefers-color-scheme) bepaalt
  // de basemapkleuren; via een ref zodat de eenmalige map-setup de
  // merkbare waarde bij mount gebruikt.
  const resolvedTheme = useResolvedTheme();
  const basemapThemeRef = useRef<BasemapTheme>(resolvedTheme);
  basemapThemeRef.current = resolvedTheme;
  // B1: opt-in 3D mode (tilt + rotate), remembered; 2D stays the default.
  const [map3d, setMap3d] = usePersistentFlag(MAP_3D_KEY, false);
  const map3dRef = useRef(map3d);
  map3dRef.current = map3d;
  const terrainOverlayRef = useRef<TerrainOverlayHandle | null>(null);
  const atmosphereOverlayRef = useRef<AtmosphereOverlayHandle | null>(null);
  const atmosphereWantedRef = useRef(false);
  /** Monotonic mount id: only the latest mount may keep its handle on the map. */
  const atmosphereMountSeqRef = useRef(0);
  const cloudsOverlayRef = useRef<CloudsOverlayHandle | null>(null);
  const cloudsWantedRef = useRef(false);
  const buildingsWantedRef = useRef(false);
  const buildingsTilesetRef = useRef<BuildingsTileset | null>(null);
  const readyTimerRef = useRef(0);
  const attribControlRef = useRef<InstanceType<MaplibreModule["AttributionControl"]> | null>(null);
  const attribHtmlRef = useRef(mapAttributionFor({ terrain: false, buildings: false }));
  const map3dControlRef = useRef<Map3dControl | null>(null);
  const recenterControlRef = useRef<MapRecenterControl | null>(null);
  const recenterRef = useRef<() => void>(() => {});
  const placeNameRef = useRef(placeName);
  placeNameRef.current = placeName;
  const locationRef = useRef({ latitude, longitude });
  locationRef.current = { latitude, longitude };
  const toggleMap3dRef = useRef(() => setMap3d((value) => !value));
  const map3dAppliedRef = useRef(false);
  const markerRef = useRef<MaplibreMarker | null>(null);
  const markerLabelRef = useRef<HTMLElement | null>(null);
  const initialViewAppliedRef = useRef(false);
  const lastLayoutWidthRef = useRef(0);
  const lastLayoutHeightRef = useRef(0);
  const fitPaddingRef = useRef(fitPadding);
  const lastFitRef = useRef<{
    layoutEpoch: number | undefined;
    padding: MapFitPadding | undefined;
    preferNlFill: boolean | undefined;
  } | null>(null);
  const preferNlFillRef = useRef(preferNlFill);
  const onFrameOverlayErrorRef = useRef(onFrameOverlayError);
  const frameUrlRef = useRef<string | null>(frameUrl);
  const frameTokenRef = useRef(0);
  const erroredFrameRef = useRef<string | null>(null);
  const pendingFrameUrlRef = useRef<string | null>(null);

  // --- KNMI station markers + popover ---
  const stationsRef = useRef<MapStation[]>([]);
  const stationsByIdRef = useRef<Map<string, MapStation>>(new Map());
  const stationMarkersRef = useRef<Map<string, MaplibreMarker>>(new Map());
  const stationMarkerElsRef = useRef<Map<string, StationMarkerElements>>(new Map());
  // --- "Verwachting (model)" grid labels (A5) ---
  const modelValuesRef = useRef<ModelGridValue[]>(modelValues);
  const modelMarkersRef = useRef<Map<string, MaplibreMarker>>(new Map());
  const modelLabelElsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const onModelZoomHiddenChangeRef = useRef(onModelZoomHiddenChange);
  const modelZoomHiddenRef = useRef(false);

  useEffect(() => {
    onModelZoomHiddenChangeRef.current = onModelZoomHiddenChange;
  }, [onModelZoomHiddenChange]);
  const onStationSelectRef = useRef(onStationSelect);
  const selectedStationIdRef = useRef(selectedStationId);
  const hideMapChromeRef = useRef(hideMapChrome);
  const [popoverHost, setPopoverHost] = useState<HTMLDivElement | null>(null);
  const popoverHostRef = useRef<HTMLDivElement | null>(null);
  const [popoverStation, setPopoverStation] = useState<MapStation | null>(null);
  const popoverStationRef = useRef<MapStation | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [popoverPos, setPopoverPos] = useState<{ left: number; top: number } | null>(
    null,
  );
  const syncTimerRef = useRef(0);
  const lastSyncRef = useRef(0);

  // --- Atmosphere arrow tooltip (hover on desktop, tap on touch) ---
  /** Latest samples, for hit-testing arrows on map hover/click. */
  const atmosphereSamplesRef = useRef<AtmosphereSample[]>([]);
  const [arrowTooltipHost, setArrowTooltipHost] = useState<HTMLDivElement | null>(null);
  const arrowTooltipHostRef = useRef<HTMLDivElement | null>(null);
  const [arrowTooltip, setArrowTooltip] = useState<{
    sample: AtmosphereSample;
    x: number;
    y: number;
  } | null>(null);
  const arrowTooltipElRef = useRef<HTMLDivElement | null>(null);
  const [arrowTooltipPos, setArrowTooltipPos] = useState<{
    left: number;
    top: number;
  } | null>(null);
  const cloudSamplesRef = useRef<CloudSample[]>(NO_CLOUD_SAMPLES);
  const [cloudTooltip, setCloudTooltip] = useState<{
    sample: CloudSample;
    x: number;
    y: number;
  } | null>(null);
  const cloudTooltipElRef = useRef<HTMLDivElement | null>(null);
  const [cloudTooltipPos, setCloudTooltipPos] = useState<{
    left: number;
    top: number;
  } | null>(null);

  useEffect(() => {
    fitPaddingRef.current = fitPadding;
  }, [fitPadding]);

  useEffect(() => {
    preferNlFillRef.current = preferNlFill;
  }, [preferNlFill]);

  useEffect(() => {
    onFrameOverlayErrorRef.current = onFrameOverlayError;
  }, [onFrameOverlayError]);

  useEffect(() => {
    onStationSelectRef.current = onStationSelect;
  }, [onStationSelect]);

  useEffect(() => {
    selectedStationIdRef.current = selectedStationId;
  }, [selectedStationId]);

  useEffect(() => {
    hideMapChromeRef.current = hideMapChrome;
  }, [hideMapChrome]);

  useEffect(() => {
    popoverStationRef.current = popoverStation;
  }, [popoverStation]);

  /** Reserve the bottom-sheet peek / chrome area on small screens or when chrome is hidden. */
  const bottomReserveOf = useCallback((container: HTMLElement): number => {
    const smallScreen = window.matchMedia(SMALL_SCREEN_QUERY).matches;
    if (!hideMapChromeRef.current && !smallScreen) {
      return 0;
    }
    return parseChromeBottomPx(
      getComputedStyle(container).getPropertyValue("--weather-chrome-bottom"),
    );
  }, []);

  /** Position the open popover near its marker, kept inside the map container. */
  const positionPopover = useCallback(() => {
    const map = mapRef.current;
    const container = containerRef.current;
    const popover = popoverRef.current;
    const station = popoverStationRef.current;
    if (!map || !container || !popover || !station) {
      return;
    }
    const point = map.project([station.longitude, station.latitude]);
    const offset = stationMarkersRef.current.get(station.id)?.getOffset();
    const placement = clampStationPopoverPlacement({
      pointX: point.x + (offset?.x ?? 0),
      pointY: point.y + (offset?.y ?? 0),
      popoverWidth: popover.offsetWidth || 220,
      popoverHeight: popover.offsetHeight || 140,
      containerWidth: container.clientWidth,
      containerHeight: container.clientHeight,
      bottomReserve: bottomReserveOf(container),
      avoid: [
        relativeBox(
          document.querySelector('[data-testid="map-search-overlay"]'),
          container,
        ),
      ].filter((box): box is Box => box !== null),
      markerHeight: STATION_MARKER_HEIGHT_PX,
    });
    setPopoverPos(placement);
  }, [bottomReserveOf]);

  useEffect(() => {
    toggleMap3dRef.current = () => setMap3d((value) => !value);
  }, [setMap3d]);

  useEffect(() => {
    recenterRef.current = () => {
      const map = mapRef.current;
      const { latitude: lat, longitude: lon } = locationRef.current;
      if (!map || !placeNameRef.current) {
        return;
      }
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const target = { center: [lon, lat] as [number, number] };
      if (reducedMotion) {
        map.jumpTo(target);
      } else {
        map.easeTo({ ...target, duration: 400 });
      }
    };
  }, []);

  const refreshSceneReady = useCallback((map: MaplibreMap) => {
    const container = containerRef.current;
    if (!container) {
      return;
    }
    const terrainOn = container.dataset.terrain === "on";
    const buildingsOn = container.dataset.buildings === "on";
    if (terrainOn) {
      try {
        if (
          map.getSource(HILLSHADE_SOURCE_ID) &&
          map.isSourceLoaded(HILLSHADE_SOURCE_ID)
        ) {
          container.dataset.terrainReady = "true";
        }
      } catch {
        // Style is swapping; the next tick retries.
      }
    }
    if (buildingsOn && buildingsTilesetRef.current?.isLoaded()) {
      container.dataset.buildingsReady = "true";
    }
    const waiting =
      (terrainOn && container.dataset.terrain !== "error" && container.dataset.terrainReady !== "true") ||
      (buildingsOn &&
        container.dataset.buildings !== "error" &&
        container.dataset.buildingsReady !== "true");
    if (waiting) {
      container.dataset.map3dLoading = "true";
      if (!container.querySelector("[data-testid='map-3d-loading']")) {
        const label = document.createElement("p");
        label.className = "map-3d-loading";
        label.dataset.testid = "map-3d-loading";
        label.setAttribute("role", "status");
        label.textContent = "3D laden…";
        container.appendChild(label);
      }
      if (!readyTimerRef.current) {
        readyTimerRef.current = window.setInterval(() => {
          const current = mapRef.current;
          if (current) {
            refreshSceneReady(current);
          }
        }, 200);
      }
      return;
    }
    delete container.dataset.map3dLoading;
    container.querySelector("[data-testid='map-3d-loading']")?.remove();
    if (readyTimerRef.current) {
      window.clearInterval(readyTimerRef.current);
      readyTimerRef.current = 0;
    }
  }, []);

  const syncHillshade = useCallback((map: MaplibreMap, on: boolean) => {
    const removeHillshade = () => {
      if (map.getLayer(HILLSHADE_LAYER_ID)) {
        map.removeLayer(HILLSHADE_LAYER_ID);
      }
      if (map.getSource(HILLSHADE_SOURCE_ID)) {
        map.removeSource(HILLSHADE_SOURCE_ID);
      }
    };
    try {
      if (!on) {
        removeHillshade();
        return;
      }
      const maplibre = maplibreRef.current;
      if (maplibre) {
        registerHillshadeProtocol(maplibre);
      }
      if (!map.getSource(HILLSHADE_SOURCE_ID)) {
        map.addSource(HILLSHADE_SOURCE_ID, {
          type: "raster",
          tiles: ["nlhillshade://{z}/{x}/{y}"],
          tileSize: 256,
          minzoom: 5,
          maxzoom: HILLSHADE_MAX_ZOOM,
        });
      }
      if (!map.getLayer(HILLSHADE_LAYER_ID)) {
        map.addLayer({
          id: HILLSHADE_LAYER_ID,
          type: "raster",
          source: HILLSHADE_SOURCE_ID,
          paint: {
            "raster-opacity": 1,
            "raster-fade-duration": 0,
            "raster-resampling": "linear",
          },
        });
      }
    } catch {
      // Style not finished yet; the next move/zoom retries. Don't flag an error
      // for that, or the relief layer would stay off after a timing miss.
    }
  }, []);

  const syncTerrainLayer = useCallback((map: MaplibreMap) => {
    const overlayCallbacks = {
      onBuildingsTileset: (tileset: BuildingsTileset) => {
        buildingsTilesetRef.current = tileset;
        refreshSceneReady(map);
      },
      onBuildingsTileLoad: () => {
        refreshSceneReady(map);
      },
      onBuildingsError: () => {
        if (containerRef.current && containerRef.current.dataset.buildings === "on") {
          containerRef.current.dataset.buildings = "error";
        }
        refreshSceneReady(map);
      },
    };
    const zoom = maplibreZoomToApp(map.getZoom());
    const map3dOn = map3dRef.current;
    const terrainOn = terrainShouldBeActive({ map3d: map3dOn, zoom });
    const buildingsOn = buildingsShouldBeActive({ map3d: map3dOn, zoom });
    const container = containerRef.current;
    if (container) {
      const terrainWasOn = container.dataset.terrain === "on";
      const buildingsWereOn = container.dataset.buildings === "on";
      container.dataset.terrain = terrainOn ? "on" : "off";
      container.dataset.buildings = buildingsOn ? "on" : "off";
      if (!terrainOn || !terrainWasOn) {
        delete container.dataset.terrainReady;
      }
      if (!buildingsOn || !buildingsWereOn) {
        delete container.dataset.buildingsReady;
      }
    }
    recenterControlRef.current?.setVisible(Boolean(placeNameRef.current) && zoom >= TERRAIN_MIN_ZOOM);
    const maplibre = maplibreRef.current;
    const nextAttribution = mapAttributionFor({ terrain: terrainOn, buildings: buildingsOn });
    if (
      maplibre &&
      attribControlRef.current &&
      attribHtmlRef.current !== nextAttribution
    ) {
      map.removeControl(attribControlRef.current);
      const next = new maplibre.AttributionControl({
        compact: false,
        customAttribution: nextAttribution,
      });
      map.addControl(next, "bottom-right");
      attribControlRef.current = next;
      attribHtmlRef.current = nextAttribution;
    }
    syncHillshade(map, terrainOn);
    if (!buildingsOn) {
      buildingsWantedRef.current = false;
      buildingsTilesetRef.current = null;
      if (terrainOverlayRef.current) {
        unmountTerrainOverlay(terrainOverlayRef.current);
        terrainOverlayRef.current = null;
        atmosphereMountSeqRef.current += 1;
        unmountAtmosphereOverlay(atmosphereOverlayRef.current);
        atmosphereOverlayRef.current = null;
        atmosphereWantedRef.current = false;
        unmountCloudsOverlay(cloudsOverlayRef.current);
        cloudsOverlayRef.current = null;
        cloudsWantedRef.current = false;
      }
      refreshSceneReady(map);
      return;
    }
    buildingsWantedRef.current = true;
    if (terrainOverlayRef.current) {
      refreshSceneReady(map);
      return;
    }
    void mountBuildingsOverlay(map, overlayCallbacks).then((handle) => {
      if (!buildingsWantedRef.current || mapRef.current !== map) {
        unmountTerrainOverlay(handle);
        return;
      }
      terrainOverlayRef.current = handle;
      refreshSceneReady(map);
    });
    refreshSceneReady(map);
  }, [refreshSceneReady, syncHillshade]);

  // Apply the 2D/3D mode. The first application restores the remembered mode
  // without animation; later toggles ease (instant under reduced motion).
  useEffect(() => {
    const map = mapState;
    if (!map) {
      return;
    }
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const maxAppZoom = map3d ? RADAR_MAP_MAX_ZOOM_3D : RADAR_MAP_MAX_ZOOM;
    const maxMlZoom = appZoomToMaplibre(maxAppZoom);
    if (!map3d && map.getZoom() > maxMlZoom + 1e-6) {
      map.jumpTo({ zoom: maxMlZoom });
    }
    map.setMaxZoom(maxMlZoom);
    applyMap3dMode(map, map3d, { reducedMotion, animate: map3dAppliedRef.current });
    map3dAppliedRef.current = true;
    map3dControlRef.current?.setOn(map3d);
    const container = containerRef.current;
    if (container) {
      container.dataset.map3d = map3d ? "on" : "off";
    }
    syncTerrainLayer(map);
  }, [mapState, map3d, syncTerrainLayer]);

  /**
   * Collision layout: stations move out of the way of the location marker
   * (dot + place label) and of each other; markers that still do not fit are
   * hidden (lower priority first). The selected station is always shown.
   */
  const layoutMarkers = useCallback((inView: MapStation[]) => {
    const map = mapRef.current;
    const container = containerRef.current;
    if (!map || !container) {
      return;
    }
    const obstacles: Box[] = [];
    const locationElement = markerRef.current?.getElement();
    if (locationElement) {
      for (const child of Array.from(locationElement.children)) {
        const box = relativeBox(child, container);
        if (box) {
          obstacles.push(box);
        }
      }
    }
    const location = markerRef.current?.getLngLat();
    const focus = location ? map.project(location) : null;
    const selectedId = selectedStationIdRef.current;
    const items = [];
    for (const station of inView) {
      const elements = stationMarkerElsRef.current.get(station.id);
      if (!elements) {
        continue;
      }
      const point = map.project([station.longitude, station.latitude]);
      items.push({
        id: station.id,
        x: point.x,
        y: point.y,
        width: elements.button.offsetWidth || 32,
        height: elements.button.offsetHeight || 24,
        priority: stationLayoutPriority(station, point, focus),
        pinned: station.id === selectedId,
      });
    }
    // While the "Verwachting (model)" layer is on, the model labels win: they
    // are placed first (only the location marker and the selected station are
    // in their way) and the dimmed stations give way to them.
    const modelItems = [];
    for (const [id, marker] of modelMarkersRef.current) {
      const element = modelLabelElsRef.current.get(id);
      if (!element) {
        continue;
      }
      const point = map.project(marker.getLngLat());
      modelItems.push({
        id,
        x: point.x,
        y: point.y,
        width: element.offsetWidth || 28,
        height: element.offsetHeight || 20,
        priority: focus ? -Math.hypot(point.x - focus.x, point.y - focus.y) : 0,
      });
    }
    const modelActive = modelItems.length > 0;
    const modelBoxes: Box[] = [];
    if (modelActive) {
      const selectedItem = items.find((item) => item.pinned);
      const modelObstacles = [...obstacles];
      if (selectedItem) {
        modelObstacles.push({
          left: selectedItem.x - selectedItem.width / 2,
          top: selectedItem.y - selectedItem.height,
          right: selectedItem.x + selectedItem.width / 2,
          bottom: selectedItem.y,
        });
      }
      const modelPlacements = layoutStationMarkers(modelItems, modelObstacles, {
        padding: MODEL_LABEL_PADDING_PX,
        preferredSpotOnly: true,
      });
      for (const [id, placement] of modelPlacements) {
        modelLabelElsRef.current
          .get(id)
          ?.classList.toggle("model-grid-label--hidden", !placement.visible);
        if (placement.visible) {
          modelBoxes.push(placement.box);
        }
      }
    }

    const placeNameObstacles = MAJOR_PLACE_NAMES.map((place) =>
      placeNameScreenBox(place.name, map.project([place.longitude, place.latitude])),
    );
    const placements = layoutStationMarkers(items, [...obstacles, ...modelBoxes], {
      softObstacles: placeNameObstacles,
    });
    for (const [id, placement] of placements) {
      const marker = stationMarkersRef.current.get(id);
      const elements = stationMarkerElsRef.current.get(id);
      if (!marker || !elements) {
        continue;
      }
      marker.setOffset([placement.offsetX, placement.offsetY]);
      const hidden = !placement.visible;
      elements.button.classList.toggle("station-marker--hidden", hidden);
      elements.button.classList.toggle(
        "station-marker--dimmed",
        modelActive && id !== selectedId,
      );
      elements.button.tabIndex = hidden ? -1 : 0;
      if (hidden) {
        elements.button.setAttribute("aria-hidden", "true");
      } else {
        elements.button.removeAttribute("aria-hidden");
      }
      elements.button.dataset.offset = `${placement.offsetX},${placement.offsetY}`;
    }
  }, []);

  /** Diff model labels against the grid values inside the current view. */
  const syncModelMarkers = useCallback(() => {
    const map = mapRef.current;
    const maplibregl = maplibreRef.current;
    if (!map || !maplibregl) {
      return;
    }
    const zoomHidden =
      modelValuesRef.current.length > 0 &&
      maplibreZoomToApp(map.getZoom()) > MODEL_GRID_MAX_ZOOM + 0.01;
    if (zoomHidden !== modelZoomHiddenRef.current) {
      modelZoomHiddenRef.current = zoomHidden;
      onModelZoomHiddenChangeRef.current?.(zoomHidden);
    }
    const inView = zoomHidden ? [] : modelValuesForView(map, modelValuesRef.current);
    const desired = new Map(inView.map((value) => [value.id, value]));
    for (const [id, marker] of modelMarkersRef.current) {
      if (!desired.has(id)) {
        marker.remove();
        modelMarkersRef.current.delete(id);
        modelLabelElsRef.current.delete(id);
      }
    }
    for (const value of inView) {
      let element = modelLabelElsRef.current.get(value.id);
      if (!element) {
        element = createModelLabelElement();
        element.dataset.pointId = value.id;
        const marker = new maplibregl.Marker({ element, anchor: "bottom" })
          .setLngLat([value.longitude, value.latitude])
          .addTo(map);
        modelMarkersRef.current.set(value.id, marker);
        modelLabelElsRef.current.set(value.id, element);
      }
      applyModelLabel(element, value);
    }
  }, []);

  /**
   * Diff station markers against the stations inside the current view:
   * marker objects are reused per station id, never fully rebuilt.
   */
  const syncStationMarkers = useCallback(() => {
    const map = mapRef.current;
    const maplibregl = maplibreRef.current;
    if (!map || !maplibregl) {
      return;
    }
    const inView = stationsInView(
      stationsRef.current,
      stationBoundsOf(map),
      STATION_VIEW_MARGIN,
    );
    const desiredIds = new Set(inView.map((station) => station.id));

    for (const [id, marker] of stationMarkersRef.current) {
      if (!desiredIds.has(id)) {
        marker.remove();
        stationMarkersRef.current.delete(id);
        stationMarkerElsRef.current.delete(id);
      }
    }

    const showTemperature = stationMarkerShowsTemperature(
      maplibreZoomToApp(map.getZoom()),
    );
    const selectedId = selectedStationIdRef.current;

    for (const station of inView) {
      const existing = stationMarkersRef.current.get(station.id);
      const elements = stationMarkerElsRef.current.get(station.id);
      if (existing && elements) {
        existing.setLngLat([station.longitude, station.latitude]);
        applyStationMarkerState(
          elements,
          station,
          showTemperature,
          station.id === selectedId,
        );
        continue;
      }
      const created = createStationMarkerElement();
      // Keep map gestures (drag) and the map "click" (which closes the
      // popover) from firing when the marker button is pressed.
      for (const type of ["mousedown", "mouseup", "touchstart", "touchend"] as const) {
        created.button.addEventListener(type, (domEvent) => {
          domEvent.stopPropagation();
        });
      }
      created.button.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        const current = stationsByIdRef.current.get(station.id);
        if (!current) {
          return;
        }
        onStationSelectRef.current?.(current);
        popoverStationRef.current = current;
        setPopoverStation(current);
      });
      applyStationMarkerState(
        created,
        station,
        showTemperature,
        station.id === selectedId,
      );
      const marker = new maplibregl.Marker({
        element: created.button,
        anchor: "bottom",
      })
        .setLngLat([station.longitude, station.latitude])
        .addTo(map);
      stationMarkersRef.current.set(station.id, marker);
      stationMarkerElsRef.current.set(station.id, created);
    }

    syncModelMarkers();
    layoutMarkers(inView);

    if (popoverStationRef.current) {
      positionPopover();
    }
  }, [positionPopover, layoutMarkers, syncModelMarkers]);

  /** Throttled recompute of the station markers (no requests involved). */
  const scheduleStationSync = useCallback(() => {
    const elapsed = performance.now() - lastSyncRef.current;
    window.clearTimeout(syncTimerRef.current);
    if (elapsed >= STATION_SYNC_THROTTLE_MS) {
      lastSyncRef.current = performance.now();
      syncStationMarkers();
    } else {
      syncTimerRef.current = window.setTimeout(() => {
        lastSyncRef.current = performance.now();
        syncStationMarkers();
      }, STATION_SYNC_THROTTLE_MS - elapsed);
    }
  }, [syncStationMarkers]);

  const closePopover = useCallback((restoreFocus: boolean) => {
    const station = popoverStationRef.current;
    popoverStationRef.current = null;
    setPopoverStation(null);
    setPopoverPos(null);
    if (restoreFocus && station) {
      stationMarkerElsRef.current.get(station.id)?.button.focus();
    }
  }, []);

  /**
   * Picking for atmosphere arrows only: nearest sample whose projected arrow
   * covers the given container point. Runs on plain map mouse events, so it
   * never steals pan/zoom and never blocks chips, controls or radar chrome
   * (the deck overlay itself stays pointer-events: none).
   */
  const hitArrowSample = useCallback(
    (point: { x: number; y: number }): AtmosphereSample | null => {
      const map = mapRef.current;
      if (!map) {
        return null;
      }
      let best: AtmosphereSample | null = null;
      let bestDist = Infinity;
      for (const sample of atmosphereSamplesRef.current) {
        // 2D projection: without terrain the rendered arrow ignores height.
        const projected = map.project([sample.longitude, sample.latitude]);
        const radius = Math.max(16, atmosphereArrowSize(sample.windSpeedKmh) / 2 + 8);
        const dist = Math.hypot(projected.x - point.x, projected.y - point.y);
        if (dist <= radius && dist < bestDist) {
          best = sample;
          bestDist = dist;
        }
      }
      return best;
    },
    [],
  );

  const hitCloudSample = useCallback((point: { x: number; y: number }): CloudSample | null => {
    const map = mapRef.current;
    if (!map || cloudSamplesRef.current.length === 0) {
      return null;
    }
    const lngLat = map.unproject([point.x, point.y]);
    return cloudSampleAtLngLat(cloudSamplesRef.current, lngLat.lng, lngLat.lat);
  }, []);

  /** Hover: arrow tooltip wins; otherwise a cloud cell tooltip. */
  const handleArrowMouseMove = useCallback(
    (event: MaplibreMouseEvent) => {
      const arrow = hitArrowSample(event.point);
      if (arrow) {
        setCloudTooltip(null);
        setArrowTooltip((prev) => {
          if (
            prev &&
            prev.sample.id === arrow.id &&
            Math.hypot(prev.x - event.point.x, prev.y - event.point.y) < 4
          ) {
            return prev;
          }
          return { sample: arrow, x: event.point.x, y: event.point.y };
        });
        return;
      }
      setArrowTooltip(null);
      const cloud = hitCloudSample(event.point);
      setCloudTooltip((prev) => {
        if (!cloud) {
          return null;
        }
        if (
          prev &&
          prev.sample.id === cloud.id &&
          Math.hypot(prev.x - event.point.x, prev.y - event.point.y) < 4
        ) {
          return prev;
        }
        return { sample: cloud, x: event.point.x, y: event.point.y };
      });
    },
    [hitArrowSample, hitCloudSample],
  );

  /** Keep an open arrow tooltip anchored to its arrow while panning. */
  const handleArrowMapMove = useCallback(() => {
    const map = mapRef.current;
    setArrowTooltip((prev) => {
      if (!prev || !map) {
        return prev;
      }
      const projected = map.project([prev.sample.longitude, prev.sample.latitude]);
      return { ...prev, x: projected.x, y: projected.y };
    });
    setCloudTooltip((prev) => {
      if (!prev || !map) {
        return prev;
      }
      const projected = map.project([prev.sample.longitude, prev.sample.latitude]);
      return { ...prev, x: projected.x, y: projected.y };
    });
  }, []);

  const handleZoomStart = useCallback(() => {
    if (popoverStationRef.current) {
      closePopover(false);
    }
    setArrowTooltip(null);
    setCloudTooltip(null);
  }, [closePopover]);

  const handleMapClick = useCallback(
    (event: MaplibreMouseEvent) => {
      if (popoverStationRef.current) {
        closePopover(true);
      }
      // Tap/click: pin the arrow tooltip, or close it on empty map.
      const arrow = hitArrowSample(event.point);
      if (arrow) {
        setCloudTooltip(null);
        setArrowTooltip({ sample: arrow, x: event.point.x, y: event.point.y });
        return;
      }
      const cloud = hitCloudSample(event.point);
      setArrowTooltip(null);
      setCloudTooltip(cloud ? { sample: cloud, x: event.point.x, y: event.point.y } : null);
    },
    [closePopover, hitArrowSample, hitCloudSample],
  );

  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) {
      return;
    }

    let cancelled = false;
    let map: MaplibreMap | null = null;
    let resizeObserver: ResizeObserver | null = null;
    const stationMarkers = stationMarkersRef.current;
    const modelMarkers = modelMarkersRef.current;
    const modelLabelEls = modelLabelElsRef.current;
    const stationMarkerEls = stationMarkerElsRef.current;

    const setup = async () => {
      // Lazy-load MapLibre GL JS and its stylesheet only when the map mounts
      // (RainRadarLazy already keeps this section client-only via next/dynamic).
      const maplibregl = (await import("maplibre-gl")).default;
      await import("maplibre-gl/dist/maplibre-gl.css");
      if (cancelled || mapRef.current || !containerRef.current) {
        return;
      }
      maplibreRef.current = maplibregl;

      map = new maplibregl.Map({
        container,
        style: buildMapStyle(basemapThemeRef.current),
        center: [5.3, 52.2],
        // Zoom values stay on the app scale; convert at the MapLibre
        // boundary (256px raster tiles => MapLibre zoom = app zoom - 1).
        zoom: appZoomToMaplibre(RADAR_MAP_MIN_ZOOM),
        minZoom: appZoomToMaplibre(RADAR_MAP_MIN_ZOOM),
        maxZoom: appZoomToMaplibre(RADAR_MAP_MAX_ZOOM),
        maxBounds: NL_MAX_BOUNDS_LNG_LAT,
        zoomSnap: 1,
        scrollZoom: true,
        // 2D by default: no rotation/pitch. The "3D" control (B1) enables
        // the pitch/rotate gestures (see applyMap3dMode).
        dragRotate: false,
        pitchWithRotate: true,
        rollEnabled: false,
        touchPitch: false,
        maxPitch: 0,
        keyboard: true,
        attributionControl: false,
      });
      map.touchZoomRotate.disableRotation();
      map.keyboard.disableRotation();

      map.addControl(
        new maplibregl.NavigationControl({
          showCompass: false,
          visualizePitch: false,
        }),
        "top-right",
      );
      const map3dControl = new Map3dControl(() => toggleMap3dRef.current());
      map3dControlRef.current = map3dControl;
      map.addControl(map3dControl, "top-right");
      const recenterControl = new MapRecenterControl(() => recenterRef.current());
      recenterControlRef.current = recenterControl;
      map.addControl(recenterControl, "top-right");
      const attribution = new maplibregl.AttributionControl({
        compact: false,
        customAttribution: MAP_ATTRIBUTION,
      });
      map.addControl(attribution, "bottom-right");
      attribControlRef.current = attribution;
      attribHtmlRef.current = MAP_ATTRIBUTION;

      mapRef.current = map;
      initialViewAppliedRef.current = false;
      container.dataset.radarFrame = "none";
      container.dataset.basemapTheme = basemapThemeRef.current;
      setMapState(map);

      // Host for the station popover: lives inside the map container so it
      // stays below the overlay chrome (search stack, time bar, legend).
      const popoverHostElement = document.createElement("div");
      popoverHostElement.className = "station-popover-host";
      container.appendChild(popoverHostElement);
      popoverHostRef.current = popoverHostElement;
      setPopoverHost(popoverHostElement);

      // Host for the atmosphere arrow tooltip (pointer-events: none, so it
      // never blocks map gestures, chips or chrome).
      const arrowTooltipHostElement = document.createElement("div");
      arrowTooltipHostElement.className = "atmosphere-tooltip-host";
      container.appendChild(arrowTooltipHostElement);
      arrowTooltipHostRef.current = arrowTooltipHostElement;
      setArrowTooltipHost(arrowTooltipHostElement);

      const applyInitialView = () => {
        if (initialViewAppliedRef.current || !map) {
          return;
        }
        const { clientWidth, clientHeight } = container;
        if (clientWidth < MIN_CONTAINER_SIZE || clientHeight < MIN_CONTAINER_SIZE) {
          return;
        }
        clampViewToNl(
          map,
          container,
          fitPaddingRef.current,
          preferNlFillRef.current,
          markerRef.current,
        );
        initialViewAppliedRef.current = true;
      };

      const reportView = () => {
        if (!map) {
          return;
        }
        syncMapViewDataset(container, map, currentMarkerPoint(markerRef.current));
        syncTerrainLayer(map);
      };

      trackAutoFit(map);
      map.on("moveend", reportView);
      // Panning/zooming never triggers requests; it only recomputes which
      // station markers are inside the view (throttled).
      map.on("moveend", scheduleStationSync);
      map.on("zoomend", scheduleStationSync);
      map.on("mousemove", handleArrowMouseMove);
      map.on("move", handleArrowMapMove);
      map.on("click", handleMapClick);
      // Zooming moves the bubble away from the popover: close it.
      map.on("zoomstart", handleZoomStart);

      map.on("load", () => {
        if (!map) {
          return;
        }
        // Read-only debug flag: the OSM underlay is greyed via raster-saturation
        // -1 (replaces the old CSS filter on the basemap pane).
        try {
          const saturation = map.getPaintProperty(
            OSM_LAYER_ID,
            "raster-saturation",
          );
          container.dataset.basemapGrey = saturation === -1 ? "true" : "false";
        } catch {
          container.dataset.basemapGrey = "false";
        }
        // Basemapkleuren opnieuw toepassen voor het geval het thema
        // veranderde terwijl de style laadde.
        applyBasemapTheme(map, basemapThemeRef.current, container);
        // Radar overlay source/layer above the basemap; apply a frame that
        // arrived while the style was still loading.
        const pendingUrl = pendingFrameUrlRef.current ?? frameUrlRef.current;
        if (pendingUrl) {
          pendingFrameUrlRef.current = null;
          ensureRadarSource(map, pendingUrl);
        }
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => {
            applyInitialView();
            reportView();
            syncStationMarkers();
          });
        });
      });

      map.on("sourcedata", (event: MapSourceDataEvent) => {
        if (event.sourceId !== RADAR_SOURCE_ID || !map) {
          return;
        }
        if (map.isSourceLoaded(RADAR_SOURCE_ID)) {
          container.dataset.radarFrame = "loaded";
        }
      });

      map.on("error", (event) => {
        const sourceId = (event as unknown as { sourceId?: string }).sourceId;
        if (sourceId !== RADAR_SOURCE_ID || !map) {
          return;
        }
        // Report a failing radar frame once per frame URL.
        const current = frameUrlRef.current;
        if (!current || erroredFrameRef.current === current) {
          return;
        }
        erroredFrameRef.current = current;
        container.dataset.radarFrame = "none";
        onFrameOverlayErrorRef.current?.();
      });

      resizeObserver = new ResizeObserver(() => {
        if (!map) {
          return;
        }
        const { clientWidth, clientHeight } = container;
        if (!initialViewAppliedRef.current) {
          applyInitialView();
          lastLayoutWidthRef.current = clientWidth;
          lastLayoutHeightRef.current = clientHeight;
          return;
        }
        map.resize();
        const widthDelta = Math.abs(clientWidth - lastLayoutWidthRef.current);
        const heightDelta = Math.abs(clientHeight - lastLayoutHeightRef.current);
        if (widthDelta > RESIZE_REFIT_DELTA || heightDelta > RESIZE_REFIT_DELTA) {
          lastLayoutWidthRef.current = clientWidth;
          lastLayoutHeightRef.current = clientHeight;
          clampViewToNl(
            map,
            container,
            fitPaddingRef.current,
            preferNlFillRef.current,
            markerRef.current,
          );
        }
      });
      resizeObserver.observe(container);
    };

    void setup();

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      window.clearTimeout(syncTimerRef.current);
      if (map) {
        map.off("moveend", scheduleStationSync);
        map.off("zoomend", scheduleStationSync);
        map.off("mousemove", handleArrowMouseMove);
        map.off("move", handleArrowMapMove);
        map.off("click", handleMapClick);
        map.off("zoomstart", handleZoomStart);
        unmountTerrainOverlay(terrainOverlayRef.current);
        terrainOverlayRef.current = null;
        unmountAtmosphereOverlay(atmosphereOverlayRef.current);
        atmosphereOverlayRef.current = null;
        unmountCloudsOverlay(cloudsOverlayRef.current);
        cloudsOverlayRef.current = null;
        buildingsWantedRef.current = false;
        buildingsTilesetRef.current = null;
        if (readyTimerRef.current) {
          window.clearInterval(readyTimerRef.current);
          readyTimerRef.current = 0;
        }
        container.querySelector("[data-testid='map-3d-loading']")?.remove();
        attribControlRef.current = null;
        map.remove();
      }
      mapRef.current = null;
      maplibreRef.current = null;
      markerRef.current = null;
      markerLabelRef.current = null;
      pendingFrameUrlRef.current = null;
      initialViewAppliedRef.current = false;
      stationMarkers.clear();
      stationMarkerEls.clear();
      modelMarkers.clear();
      modelLabelEls.clear();
      popoverHostRef.current?.remove();
      popoverHostRef.current = null;
      setPopoverHost(null);
      arrowTooltipHostRef.current?.remove();
      arrowTooltipHostRef.current = null;
      setArrowTooltipHost(null);
      setArrowTooltip(null);
      setMapState(null);
    };
  }, [
    scheduleStationSync,
    handleMapClick,
    handleZoomStart,
    handleArrowMouseMove,
    handleArrowMapMove,
    syncStationMarkers,
    syncTerrainLayer,
  ]);

  // D6-S2: themawissel na het aanmaken van de kaart — alleen de basemap
  // (OSM + PDOK) krijgt nieuwe paint-waarden; radar-, hillshade-, terrain-,
  // waarschuwings-, wolken-, atmosfeer- en modellagen blijven ongemoeid.
  useEffect(() => {
    const map = mapRef.current;
    const container = containerRef.current;
    if (!map || !container) {
      return;
    }
    applyBasemapTheme(map, resolvedTheme, container);
  }, [resolvedTheme]);

  useEffect(() => {
    const map = mapState;
    const maplibregl = maplibreRef.current;
    const container = containerRef.current;
    if (!map || !maplibregl) {
      return;
    }
    if (!placeName) {
      markerRef.current?.remove();
      markerRef.current = null;
      markerLabelRef.current = null;
      return;
    }
    if (!markerRef.current) {
      const { element, label } = createMarkerElement(placeName);
      markerLabelRef.current = label;
      const marker = new maplibregl.Marker({ element, anchor: "center" })
        .setLngLat([longitude, latitude])
        .addTo(map);
      markerRef.current = marker;
    } else {
      markerRef.current.setLngLat([longitude, latitude]);
      if (markerLabelRef.current) {
        markerLabelRef.current.textContent = placeName;
      }
      panToMarkerIfOutsideView(map, latitude, longitude);
    }
    if (container) {
      const markerPoint = { lat: latitude, lng: longitude };
      map.once("moveend", () => syncMapViewDataset(container, map, markerPoint));
      syncMapViewDataset(container, map, markerPoint);
    }
    // The place label is an obstacle for the station layout: re-run it.
    scheduleStationSync();
  }, [mapState, latitude, longitude, placeName, scheduleStationSync]);

  useEffect(() => {
    frameUrlRef.current = frameUrl;
    const map = mapState;
    const container = containerRef.current;
    if (!map || !container) {
      return;
    }

    if (!frameUrl) {
      removeRadarOverlay(map);
      container.dataset.radarFrame = "none";
      delete container.dataset.radarAppliedTime;
      return;
    }

    container.dataset.radarFrame = "loading";
    const token = ++frameTokenRef.current;
    // MapLibre v5 image sources load from a URL: updateImage({ url }) aborts
    // the previous request and fetches the new one. The parent hands us
    // blob: URLs that it revokes once the next frame arrives, but fetches
    // already in flight keep their reference to the blob, and the stale
    // request is aborted above before the new one starts.
    const existing = map.getSource(RADAR_SOURCE_ID) as
      | MaplibreImageSource
      | undefined;
    if (existing) {
      existing.updateImage({ url: frameUrl, coordinates: RADAR_COORDS });
    } else if (!ensureRadarSource(map, frameUrl)) {
      // Style not ready yet; the map "load" handler applies this URL.
      pendingFrameUrlRef.current = frameUrl;
    }
    // Independent preload of the same blob URL so loading always settles,
    // including at min zoom where MapLibre sourcedata may not fire.
    const image = new Image();
    const settle = (state: "loaded" | "none", notifyError = false) => {
      if (token !== frameTokenRef.current || frameUrlRef.current !== frameUrl) {
        return;
      }
      container.dataset.radarFrame = state;
      if (state === "loaded" && frameTime) {
        container.dataset.radarAppliedTime = frameTime;
      } else if (state === "none") {
        delete container.dataset.radarAppliedTime;
      }
      if (!notifyError) {
        return;
      }
      if (erroredFrameRef.current === frameUrl) {
        return;
      }
      erroredFrameRef.current = frameUrl;
      onFrameOverlayErrorRef.current?.();
    };
    image.onload = () => settle("loaded");
    image.onerror = () => settle("none", true);
    image.src = frameUrl;
    const timeoutId = window.setTimeout(() => {
      if (container.dataset.radarFrame === "loading") {
        settle("none", true);
      }
    }, FRAME_SETTLE_TIMEOUT_MS);

    return () => {
      window.clearTimeout(timeoutId);
      image.onload = null;
      image.onerror = null;
    };
  }, [mapState, frameUrl, frameTime]);

  useEffect(() => {
    const map = mapState;
    const container = containerRef.current;
    if (!map || !container || layoutEpoch === undefined) {
      return;
    }
    const last = lastFitRef.current;
    if (
      last &&
      last.layoutEpoch === layoutEpoch &&
      last.preferNlFill === preferNlFill &&
      fitPadding &&
      last.padding &&
      sameFitPaddingExceptBottom(last.padding, fitPadding)
    ) {
      if (last.padding.bottom === fitPadding.bottom) {
        // Same values: nothing to do.
        return;
      }
      // Alleen de hoogte van de overlay onderaan wijzigde (bijv. de legenda
      // van de radarkaart open of dicht): herfit de kaart niet opnieuw, anders
      // verschuift het hele beeld (centrum én zoom) bij elke legenda-aktie.
      // Houd wel de locatiestip boven de (hogere) radarkaart: als de stip onder
      // de kaart dreigt te vallen, pan dan verticaal net genoeg — zonder zoom
      // — om de stip zichtbaar te houden. Een door de gebruiker verschoven kaart
      // wordt nooit overschreven.
      if (isAutoFitView(map)) {
        const { latitude, longitude } = locationRef.current;
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => {
            keepMarkerClearOfChrome(map, container, latitude, longitude);
          });
        });
      }
      lastFitRef.current = {
        layoutEpoch,
        padding: fitPaddingRef.current,
        preferNlFill: preferNlFillRef.current,
      };
      return;
    }
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        clampViewToNl(
          map,
          container,
          fitPaddingRef.current,
          preferNlFillRef.current,
          markerRef.current,
        );
        lastFitRef.current = {
          layoutEpoch,
          padding: fitPaddingRef.current,
          preferNlFill: preferNlFillRef.current,
        };
      });
    });
  }, [mapState, layoutEpoch, fitPadding, preferNlFill]);

  useEffect(() => {
    const map = mapState;
    const container = containerRef.current;
    if (!map || !container || !placeNameRef.current) {
      return;
    }
    const sync = () => {
      keepMarkerClearOfChrome(map, container, latitude, longitude);
    };
    const id = window.requestAnimationFrame(sync);
    const observer = new ResizeObserver(() => sync());
    observer.observe(container);
    const chrome = document.querySelector("[data-testid='rain-radar-chrome']");
    if (chrome) {
      observer.observe(chrome);
    }
    return () => {
      window.cancelAnimationFrame(id);
      observer.disconnect();
    };
  }, [mapState, layoutEpoch, latitude, longitude, placeName]);

  // New station list (or first arrival): update refs and re-sync the markers
  // that are inside the view. Panning/zooming never triggers this.
  useEffect(() => {
    stationsRef.current = stations ?? [];
    stationsByIdRef.current = new Map(
      stationsRef.current.map((station) => [station.id, station]),
    );
    syncStationMarkers();
  }, [stations, syncStationMarkers]);

  // New model values (layer toggled, new hour or new data): re-sync labels.
  useEffect(() => {
    modelValuesRef.current = modelValues;
    syncStationMarkers();
  }, [modelValues, syncStationMarkers]);

  useEffect(() => {
    const map = mapState;
    const container = containerRef.current;
    if (!map) {
      return;
    }
    const samples = atmosphereSamples;
    const wanted = samples.length > 0;
    atmosphereWantedRef.current = wanted;
    atmosphereSamplesRef.current = samples;
    if (container) {
      container.dataset.atmosphere = wanted ? "on" : "off";
      if (!wanted) {
        delete container.dataset.atmosphereReady;
      }
    }
    if (!wanted) {
      // Invalidate any mount still in flight, then tear the overlay down:
      // remove the control *and* its holder/canvas from the DOM, so no
      // stale arrow frame can stay painted over the map.
      atmosphereMountSeqRef.current += 1;
      setArrowTooltip(null);
      unmountAtmosphereOverlay(atmosphereOverlayRef.current);
      atmosphereOverlayRef.current = null;
      removeAtmosphereOverlayDom(map);
      return;
    }
    if (atmosphereOverlayRef.current) {
      void updateAtmosphereOverlay(atmosphereOverlayRef.current, samples).then(() => {
        if (containerRef.current && atmosphereWantedRef.current) {
          containerRef.current.dataset.atmosphereReady = "true";
        }
      });
      return;
    }
    const seq = ++atmosphereMountSeqRef.current;
    void mountAtmosphereOverlay(map, samples).then((handle) => {
      if (
        seq !== atmosphereMountSeqRef.current ||
        !atmosphereWantedRef.current ||
        mapRef.current !== map
      ) {
        // A newer mount won, the layer was turned off, or the map was
        // replaced: this handle must not stay on the map.
        unmountAtmosphereOverlay(handle);
        return;
      }
      atmosphereOverlayRef.current = handle;
      if (containerRef.current) {
        containerRef.current.dataset.atmosphereReady = "true";
      }
    });
  }, [mapState, atmosphereSamples]);

  useEffect(() => {
    const map = mapState;
    const container = containerRef.current;
    if (!map) {
      return;
    }
    const samples = cloudSamples;
    const layerOn = cloudsOn;
    const wanted = layerOn && samples.length > 0;
    cloudsWantedRef.current = wanted;
    cloudSamplesRef.current = samples;
    if (container) {
      container.dataset.clouds = layerOn ? "on" : "off";
      if (!layerOn) {
        delete container.dataset.cloudsReady;
      } else if (!wanted) {
        // Layer on but no cells yet (loading or clear sky): keep flag, no overlay.
        container.dataset.cloudsReady = samples.length === 0 && layerOn ? "true" : "";
        if (!container.dataset.cloudsReady) {
          delete container.dataset.cloudsReady;
        }
      }
    }
    if (!wanted) {
      unmountCloudsOverlay(cloudsOverlayRef.current);
      cloudsOverlayRef.current = null;
      setCloudTooltip(null);
      if (layerOn && containerRef.current) {
        containerRef.current.dataset.cloudsReady = "true";
      }
      return;
    }
    if (cloudsOverlayRef.current) {
      void updateCloudsOverlay(cloudsOverlayRef.current, samples, map3d).then(() => {
        if (containerRef.current && cloudsWantedRef.current) {
          containerRef.current.dataset.cloudsReady = "true";
        }
      });
      return;
    }
    void mountCloudsOverlay(map, samples, map3d).then((handle) => {
      if (!cloudsWantedRef.current || mapRef.current !== map) {
        unmountCloudsOverlay(handle);
        return;
      }
      cloudsOverlayRef.current = handle;
      if (containerRef.current) {
        containerRef.current.dataset.cloudsReady = "true";
      }
    });
  }, [mapState, cloudSamples, cloudsOn, map3d]);

  useEffect(() => {
    const map = mapState;
    const container = containerRef.current;
    if (!map) {
      return;
    }
    const features = warnings.reduce(
      (count, warning) => count + warning.parts.filter((part) => part.geometry).length,
      0,
    );
    const apply = () => {
      if (container) {
        container.dataset.warningsStyle = map.isStyleLoaded() ? "yes" : "no";
      }
      try {
        syncWarningOverlay(map, warnings);
        const ready = Boolean(map.getLayer(WARNINGS_FILL_LAYER_ID)) || features === 0;
        if (container) {
          container.dataset.warnings = features > 0 && ready ? "on" : features > 0 ? "pending" : "off";
          container.dataset.warningsFeatures = String(features);
          container.dataset.warningsLayer = ready ? "ready" : "missing";
        }
        return ready;
      } catch (error) {
        if (container) {
          container.dataset.warningsLayer = "error";
          const message = error instanceof Error ? error.message : "unknown";
          container.dataset.warningsError = message.slice(0, 80);
        }
        return false;
      }
    };
    const onStyleData = () => {
      if (apply()) {
        map.off("styledata", onStyleData);
        map.off("load", onStyleData);
      }
    };
    if (!apply()) {
      map.on("load", onStyleData);
      map.on("styledata", onStyleData);
    }
    return () => {
      map.off("load", onStyleData);
      map.off("styledata", onStyleData);
      removeWarningOverlay(map);
      if (container) {
        delete container.dataset.warnings;
        delete container.dataset.warningsFeatures;
        delete container.dataset.warningsLayer;
      }
    };
  }, [mapState, warnings]);

  // Reflect the selected station on the existing markers (no rebuild).
  // A selection change from outside the map (e.g. "Terug naar dichtstbijzijnde"
  // in the panel) closes a popover that belongs to another station.
  useEffect(() => {
    const open = popoverStationRef.current;
    if (open && open.id !== selectedStationId) {
      closePopover(false);
    }
    syncStationMarkers();
  }, [selectedStationId, syncStationMarkers, closePopover]);

  // Measure + place the popover once it is rendered (and on host/map ready).
  useLayoutEffect(() => {
    if (!popoverStation) {
      setPopoverPos(null);
      return;
    }
    positionPopover();
  }, [popoverStation, popoverHost, mapState, positionPopover]);

  // Escape closes the popover and returns focus to the station marker.
  useEffect(() => {
    if (!popoverStation) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        closePopover(true);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [popoverStation, closePopover]);

  // Escape also closes the atmosphere arrow tooltip.
  useEffect(() => {
    if (!arrowTooltip && !cloudTooltip) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setArrowTooltip(null);
        setCloudTooltip(null);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [arrowTooltip, cloudTooltip]);

  // Measure + place the arrow tooltip once rendered, kept inside the map.
  useLayoutEffect(() => {
    if (!arrowTooltip || !arrowTooltipElRef.current || !containerRef.current) {
      setArrowTooltipPos(null);
      return;
    }
    const container = containerRef.current;
    const element = arrowTooltipElRef.current;
    const width = element.offsetWidth || 180;
    const height = element.offsetHeight || 96;
    setArrowTooltipPos({
      left: Math.min(
        Math.max(8, arrowTooltip.x + 14),
        Math.max(8, container.clientWidth - width - 8),
      ),
      top: Math.min(
        Math.max(8, arrowTooltip.y + 16),
        Math.max(8, container.clientHeight - height - 8),
      ),
    });
  }, [arrowTooltip, arrowTooltipHost]);

  useLayoutEffect(() => {
    if (!cloudTooltip || !cloudTooltipElRef.current || !containerRef.current) {
      setCloudTooltipPos(null);
      return;
    }
    const container = containerRef.current;
    const element = cloudTooltipElRef.current;
    const width = element.offsetWidth || 180;
    const height = element.offsetHeight || 80;
    setCloudTooltipPos({
      left: Math.min(
        Math.max(8, cloudTooltip.x + 14),
        Math.max(8, container.clientWidth - width - 8),
      ),
      top: Math.min(
        Math.max(8, cloudTooltip.y + 16),
        Math.max(8, container.clientHeight - height - 8),
      ),
    });
  }, [cloudTooltip, arrowTooltipHost]);

  const popoverSummary = popoverStation
    ? stationObservationSummary(popoverStation)
    : null;

  return (
    <div
      ref={containerRef}
      className={
        className ??
        "h-[min(55vh,22rem)] w-full overflow-hidden rounded-lg border border-[var(--border)]"
      }
      data-testid="rain-radar-map"
      data-clouds="off"
      id="map-focus-target"
      tabIndex={-1}
      // role="group" (not "img") so the station marker buttons inside the map
      // container stay accessible to assistive technology.
      role="group"
      aria-label={
        frameTime
          ? `Regenradarkaart rond ${frameTime}`
          : "Regenradarkaart van Nederland"
      }
    >
      {popoverStation && popoverHost && popoverSummary
        ? createPortal(
            <div
              ref={popoverRef}
              className="station-popover"
              role="dialog"
              aria-label={`Meting ${popoverStation.name}`}
              data-testid="station-popover"
              style={
                popoverPos
                  ? { left: popoverPos.left, top: popoverPos.top }
                  : { left: 0, top: 0, visibility: "hidden" }
              }
            >
              <div className="station-popover__header">
                <p className="station-popover__title">{popoverStation.name}</p>
                <button
                  type="button"
                  className="station-popover__close focus-ring"
                  aria-label="Sluit"
                  data-testid="station-popover-close"
                  onClick={() => closePopover(true)}
                >
                  ×
                </button>
              </div>
              <dl className="station-popover__rows">
                <div className="station-popover__row">
                  <dt>Gemeten</dt>
                  <dd data-testid="station-popover-time">
                    {popoverSummary.measuredAt}
                  </dd>
                </div>
                {popoverSummary.temperature ? (
                  <div className="station-popover__row">
                    <dt>Temperatuur</dt>
                    <dd>{popoverSummary.temperature}</dd>
                  </div>
                ) : null}
                {popoverSummary.condition && popoverStation.condition ? (
                  <div className="station-popover__row" data-testid="station-popover-condition">
                    <dt>
                      Weerbeeld (model
                      {popoverSummary.conditionTime ? `, ${popoverSummary.conditionTime}` : ""})
                    </dt>
                    <dd className="station-popover__condition">
                      <WeatherConditionIcon
                        kind={describeWeather(popoverStation.condition.code).icon}
                        isDay={popoverStation.condition.isDay}
                        size={16}
                      />
                      {popoverSummary.condition}
                    </dd>
                  </div>
                ) : null}
                {popoverSummary.wind ? (
                  <div className="station-popover__row">
                    <dt>Wind</dt>
                    <dd>{popoverSummary.wind}</dd>
                  </div>
                ) : null}
                {popoverSummary.precipitationLastHour ? (
                  <div className="station-popover__row">
                    <dt>Neerslag (afgelopen uur)</dt>
                    <dd>{popoverSummary.precipitationLastHour}</dd>
                  </div>
                ) : null}
              </dl>
              {stationMeasuresOnlyWind(popoverStation.observation) ? (
                <p
                  className="station-popover__note"
                  data-testid="station-popover-wind-only"
                >
                  {WIND_ONLY_NOTE}.
                </p>
              ) : null}
            </div>,
            popoverHost,
          )
        : null}
      {arrowTooltip && arrowTooltipHost
        ? createPortal(
            <div
              ref={arrowTooltipElRef}
              className="atmosphere-tooltip"
              role="tooltip"
              data-testid="atmosphere-tooltip"
              style={
                arrowTooltipPos
                  ? { left: arrowTooltipPos.left, top: arrowTooltipPos.top }
                  : { left: 0, top: 0, visibility: "hidden" }
              }
            >
              <p className="atmosphere-tooltip__title">
                Wind op {arrowTooltip.sample.levelLabel}
              </p>
              <dl className="atmosphere-tooltip__rows">
                <div className="atmosphere-tooltip__row">
                  <dt>Hoogte</dt>
                  <dd data-testid="atmosphere-tooltip-height">
                    {arrowTooltip.sample.levelLabel}
                  </dd>
                </div>
                <div className="atmosphere-tooltip__row">
                  <dt>Richting</dt>
                  <dd data-testid="atmosphere-tooltip-direction">
                    van {windDirectionToCompass(arrowTooltip.sample.windDirectionDeg)}
                  </dd>
                </div>
                <div className="atmosphere-tooltip__row">
                  <dt>Windkracht</dt>
                  <dd data-testid="atmosphere-tooltip-wind">
                    Bft {windSpeedToBeaufort(arrowTooltip.sample.windSpeedKmh)}
                  </dd>
                </div>
                <div className="atmosphere-tooltip__row">
                  <dt>Temperatuur</dt>
                  <dd data-testid="atmosphere-tooltip-temperature">
                    {formatOneDecimalNl(arrowTooltip.sample.temperatureC)} °C
                  </dd>
                </div>
              </dl>
            </div>,
            arrowTooltipHost,
          )
        : null}
      {cloudTooltip && arrowTooltipHost
        ? createPortal(
            <div
              ref={cloudTooltipElRef}
              className="atmosphere-tooltip"
              role="tooltip"
              data-testid="clouds-tooltip"
              style={
                cloudTooltipPos
                  ? { left: cloudTooltipPos.left, top: cloudTooltipPos.top }
                  : { left: 0, top: 0, visibility: "hidden" }
              }
            >
              <p className="atmosphere-tooltip__title" data-testid="clouds-tooltip-cover">
                {cloudTooltip.sample.bandLabel} · {cloudTooltip.sample.coverPct} %
              </p>
              {cloudTooltip.sample.validTime ? (
                <dl className="atmosphere-tooltip__rows">
                  <div className="atmosphere-tooltip__row">
                    <dt>Modeluur</dt>
                    <dd data-testid="clouds-tooltip-hour" className="tabular-nums">
                      {formatAmsterdamClock(cloudTooltip.sample.validTime)}
                    </dd>
                  </div>
                </dl>
              ) : null}
            </div>,
            arrowTooltipHost,
          )
        : null}
    </div>
  );
}
