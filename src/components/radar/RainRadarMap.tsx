"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type {
  ImageSource as MaplibreImageSource,
  Map as MaplibreMap,
  MapSourceDataEvent,
  Marker as MaplibreMarker,
} from "maplibre-gl";

import { RADAR_NL_BBOX } from "@/lib/radar/constants";
import type { MapFitPadding } from "@/lib/radar/map-fit-padding";
import {
  buildMapStyle,
  appZoomToMaplibre,
  MAP_ATTRIBUTION,
  maplibreZoomToApp,
  OSM_LAYER_ID,
  padBBox,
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
  RADAR_MAP_MIN_ZOOM,
} from "@/lib/radar/map-view";
import {
  stationDisplayTemperature,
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
};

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
  const temp = document.createElement("span");
  temp.className = "station-marker__temp";
  temp.setAttribute("aria-hidden", "true");
  button.append(temp);
  return { button, temp };
}

function applyStationMarkerState(
  elements: StationMarkerElements,
  station: MapStation,
  showTemperature: boolean,
  selected: boolean,
): void {
  elements.temp.textContent = stationDisplayTemperature(station);
  elements.button.setAttribute("aria-label", stationMarkerLabel(station));
  elements.button.dataset.stationId = station.id;
  elements.button.classList.toggle("station-marker--chip", showTemperature);
  elements.button.classList.toggle("station-marker--dot", !showTemperature);
  elements.button.classList.toggle("station-marker--selected", selected);
  elements.button.setAttribute("aria-pressed", selected ? "true" : "false");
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

/**
 * Frame the Netherlands: fit RADAR_MAP_FIT_BOUNDS with the given padding,
 * clamp the zoom to [max(minZoom, fill min zoom), RADAR_MAP_FIT_MAX_ZOOM] on
 * the app scale, keep the centre inside the padded NL max bounds and sync
 * the dataset.
 */
function clampViewToNl(
  map: MaplibreMap,
  container: HTMLElement,
  fitPadding: MapFitPadding | undefined,
  preferNlFill: boolean | undefined,
  marker: MaplibreMarker | null,
): void {
  map.resize();
  const pad = fitPadding ?? DEFAULT_FIT_PADDING;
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
    map.addLayer({
      id: RADAR_LAYER_ID,
      type: "raster",
      source: RADAR_SOURCE_ID,
      paint: {
        "raster-opacity": RADAR_OVERLAY_OPACITY,
        "raster-fade-duration": 0,
      },
    });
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
}: RainRadarMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MaplibreMap | null>(null);
  const maplibreRef = useRef<MaplibreModule | null>(null);
  const [mapState, setMapState] = useState<MaplibreMap | null>(null);
  const markerRef = useRef<MaplibreMarker | null>(null);
  const markerLabelRef = useRef<HTMLElement | null>(null);
  const initialViewAppliedRef = useRef(false);
  const lastLayoutWidthRef = useRef(0);
  const lastLayoutHeightRef = useRef(0);
  const fitPaddingRef = useRef(fitPadding);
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
    const placement = clampStationPopoverPlacement({
      pointX: point.x,
      pointY: point.y,
      popoverWidth: popover.offsetWidth || 220,
      popoverHeight: popover.offsetHeight || 140,
      containerWidth: container.clientWidth,
      containerHeight: container.clientHeight,
      bottomReserve: bottomReserveOf(container),
      markerHeight: STATION_MARKER_HEIGHT_PX,
    });
    setPopoverPos(placement);
  }, [bottomReserveOf]);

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

    if (popoverStationRef.current) {
      positionPopover();
    }
  }, [positionPopover]);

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

  const handleMapClick = useCallback(() => {
    if (popoverStationRef.current) {
      closePopover(true);
    }
  }, [closePopover]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) {
      return;
    }

    let cancelled = false;
    let map: MaplibreMap | null = null;
    let resizeObserver: ResizeObserver | null = null;
    const stationMarkers = stationMarkersRef.current;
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
        style: buildMapStyle(),
        center: [5.3, 52.2],
        // Zoom values stay on the app scale; convert at the MapLibre
        // boundary (256px raster tiles => MapLibre zoom = app zoom - 1).
        zoom: appZoomToMaplibre(RADAR_MAP_MIN_ZOOM),
        minZoom: appZoomToMaplibre(RADAR_MAP_MIN_ZOOM),
        maxZoom: appZoomToMaplibre(RADAR_MAP_MAX_ZOOM),
        maxBounds: NL_MAX_BOUNDS_LNG_LAT,
        zoomSnap: 1,
        scrollZoom: true,
        // No rotation/pitch.
        dragRotate: false,
        pitchWithRotate: false,
        rollEnabled: false,
        touchPitch: false,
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
      map.addControl(
        new maplibregl.AttributionControl({
          compact: false,
          customAttribution: MAP_ATTRIBUTION,
        }),
        "bottom-right",
      );

      mapRef.current = map;
      initialViewAppliedRef.current = false;
      container.dataset.radarFrame = "none";
      setMapState(map);

      // Host for the station popover: lives inside the map container so it
      // stays below the overlay chrome (search stack, time bar, legend).
      const popoverHostElement = document.createElement("div");
      popoverHostElement.className = "station-popover-host";
      container.appendChild(popoverHostElement);
      popoverHostRef.current = popoverHostElement;
      setPopoverHost(popoverHostElement);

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
      };

      map.on("moveend", reportView);
      // Panning/zooming never triggers requests; it only recomputes which
      // station markers are inside the view (throttled).
      map.on("moveend", scheduleStationSync);
      map.on("zoomend", scheduleStationSync);
      map.on("click", handleMapClick);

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
        map.off("click", handleMapClick);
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
      popoverHostRef.current?.remove();
      popoverHostRef.current = null;
      setPopoverHost(null);
      setMapState(null);
    };
  }, [scheduleStationSync, handleMapClick, syncStationMarkers]);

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
  }, [mapState, latitude, longitude, placeName]);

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
    // Independent preload of the same blob URL for a reliable error signal
    // (the map "error" event does not always carry the source id); "loaded"
    // is reported via the sourcedata handler below.
    const image = new Image();
    image.onerror = () => {
      if (token !== frameTokenRef.current || frameUrlRef.current !== frameUrl) {
        return;
      }
      if (erroredFrameRef.current === frameUrl) {
        return;
      }
      erroredFrameRef.current = frameUrl;
      container.dataset.radarFrame = "none";
      onFrameOverlayErrorRef.current?.();
    };
    image.src = frameUrl;
  }, [mapState, frameUrl, frameTime]);

  useEffect(() => {
    const map = mapState;
    const container = containerRef.current;
    if (!map || !container || layoutEpoch === undefined) {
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
      });
    });
  }, [mapState, layoutEpoch, fitPadding, preferNlFill]);

  // New station list (or first arrival): update refs and re-sync the markers
  // that are inside the view. Panning/zooming never triggers this.
  useEffect(() => {
    stationsRef.current = stations ?? [];
    stationsByIdRef.current = new Map(
      stationsRef.current.map((station) => [station.id, station]),
    );
    syncStationMarkers();
  }, [stations, syncStationMarkers]);

  // Reflect the selected station on the existing markers (no rebuild).
  useEffect(() => {
    syncStationMarkers();
  }, [selectedStationId, syncStationMarkers]);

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
            </div>,
            popoverHost,
          )
        : null}
    </div>
  );
}
