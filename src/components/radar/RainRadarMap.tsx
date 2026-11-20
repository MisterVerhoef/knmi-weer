"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

import { RADAR_NL_BBOX } from "@/lib/radar/constants";
import type { MapFitPadding } from "@/lib/radar/map-fit-padding";
import {
  RADAR_MAP_FILL_MIN_ZOOM,
  RADAR_MAP_FIT_BOUNDS,
  RADAR_MAP_FIT_MAX_ZOOM,
  RADAR_MAP_MAX_ZOOM,
  RADAR_MAP_MIN_ZOOM,
} from "@/lib/radar/map-view";

const MAP_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" rel="noopener noreferrer" target="_blank">OpenStreetMap</a> · ' +
  '<a href="https://www.pdok.nl" rel="noopener noreferrer" target="_blank">PDOK</a> BRT grijs · ' +
  '<a href="https://dataplatform.knmi.nl/dataset/nl-rdr-data-rtcor-5m-1-0" rel="noopener noreferrer" target="_blank">KNMI</a> neerslagradar';

/** Keyless global underlay (desaturated in CSS); NL detail from PDOK BRT grijs on top. */
const OSM_UNDERLAY_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

const PDOK_BRT_URL =
  "https://service.pdok.nl/brt/achtergrondkaart/wmts/v2_0/grijs/EPSG:3857/{z}/{x}/{y}.png";

const RADAR_BOUNDS = L.latLngBounds(
  [RADAR_NL_BBOX.minLat, RADAR_NL_BBOX.minLon],
  [RADAR_NL_BBOX.maxLat, RADAR_NL_BBOX.maxLon],
);

const VIEW_FIT_BOUNDS = L.latLngBounds(
  [RADAR_MAP_FIT_BOUNDS.minLat, RADAR_MAP_FIT_BOUNDS.minLon],
  [RADAR_MAP_FIT_BOUNDS.maxLat, RADAR_MAP_FIT_BOUNDS.maxLon],
);

const NL_MAX_BOUNDS = RADAR_BOUNDS.pad(0.15);

const RADAR_OVERLAY_OPACITY = 0.7;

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
};

const OSM_UNDERLAY_PANE = "mapOsmUnderlayPane";
const PDOK_BASEMAP_PANE = "mapPdokPane";

function ensureBasemapPanes(map: L.Map): void {
  if (!map.getPane(OSM_UNDERLAY_PANE)) {
    const osmPane = map.createPane(OSM_UNDERLAY_PANE);
    osmPane.classList.add("map-osm-underlay-pane");
    osmPane.style.zIndex = "200";
  }
  if (!map.getPane(PDOK_BASEMAP_PANE)) {
    const pdokPane = map.createPane(PDOK_BASEMAP_PANE);
    pdokPane.classList.add("map-pdok-pane");
    pdokPane.style.zIndex = "250";
  }
}

function addBaseMap(map: L.Map): { pdok: L.TileLayer; underlay: L.TileLayer } {
  ensureBasemapPanes(map);

  const underlay = L.tileLayer(OSM_UNDERLAY_URL, {
    maxZoom: RADAR_MAP_MAX_ZOOM,
    minZoom: RADAR_MAP_MIN_ZOOM,
    attribution: "",
    pane: OSM_UNDERLAY_PANE,
  });

  const pdok = L.tileLayer(PDOK_BRT_URL, {
    maxZoom: RADAR_MAP_MAX_ZOOM,
    minZoom: RADAR_MAP_MIN_ZOOM,
    attribution: "",
    opacity: 0.9,
    pane: PDOK_BASEMAP_PANE,
  });

  underlay.addTo(map);
  pdok.addTo(map);

  return { pdok, underlay };
}

function panToMarkerIfOutsideView(
  map: L.Map,
  latitude: number,
  longitude: number,
): void {
  const point = L.latLng(latitude, longitude);
  const bounds = map.getBounds().pad(-0.12);
  if (!bounds.contains(point)) {
    map.panTo(point, { animate: true });
  }
}

function clampViewToNl(
  map: L.Map,
  container: HTMLElement,
  fitPadding?: MapFitPadding,
  preferNlFill?: boolean,
): void {
  map.invalidateSize({ animate: false });
  const pad = fitPadding ?? { top: 16, right: 16, bottom: 16, left: 16 };
  const fitPaddingLeaflet = L.point(pad.left + pad.right, pad.top + pad.bottom);

  const boundsZoom = map.getBoundsZoom(
    VIEW_FIT_BOUNDS,
    false,
    fitPaddingLeaflet,
  );
  const floorZoom = preferNlFill
    ? Math.max(RADAR_MAP_MIN_ZOOM, RADAR_MAP_FILL_MIN_ZOOM)
    : RADAR_MAP_MIN_ZOOM;
  const desiredZoom = Math.min(
    RADAR_MAP_FIT_MAX_ZOOM,
    Math.max(floorZoom, Math.ceil(boundsZoom - 1e-9)),
  );
  map.setView(VIEW_FIT_BOUNDS.getCenter(), desiredZoom, { animate: false });

  const center = map.getCenter();
  if (!NL_MAX_BOUNDS.contains(center)) {
    map.panInsideBounds(NL_MAX_BOUNDS, { animate: false });
  }

  syncMapViewDataset(container, map, null);
}

function syncMapViewDataset(
  container: HTMLElement,
  map: L.Map,
  marker?: { lat: number; lng: number } | null,
): void {
  const center = map.getCenter();
  container.dataset.mapZoom = String(map.getZoom());
  container.dataset.mapMinZoom = String(RADAR_MAP_MIN_ZOOM);
  container.dataset.mapCenterLat = center.lat.toFixed(3);
  container.dataset.mapCenterLng = center.lng.toFixed(3);
  if (marker) {
    container.dataset.mapMarkerLat = marker.lat.toFixed(3);
    container.dataset.mapMarkerLng = marker.lng.toFixed(3);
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
}: RainRadarMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const overlayRef = useRef<L.ImageOverlay | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);
  const initialViewAppliedRef = useRef(false);
  const lastLayoutWidthRef = useRef(0);
  const lastLayoutHeightRef = useRef(0);
  const fitPaddingRef = useRef(fitPadding);
  const preferNlFillRef = useRef(preferNlFill);
  const onFrameOverlayErrorRef = useRef(onFrameOverlayError);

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
    const container = containerRef.current;
    if (!container || mapRef.current) {
      return;
    }

    const map = L.map(container, {
      center: [52.2, 5.3],
      zoom: RADAR_MAP_MIN_ZOOM,
      minZoom: RADAR_MAP_MIN_ZOOM,
      maxZoom: RADAR_MAP_MAX_ZOOM,
      maxBounds: NL_MAX_BOUNDS,
      maxBoundsViscosity: 1,
      scrollWheelZoom: true,
      attributionControl: true,
      zoomControl: false,
    });

    addBaseMap(map);

    L.control
      .zoom({
        position: "topright",
      })
      .addTo(map);

    map.attributionControl.setPrefix(false);
    map.attributionControl.addAttribution(MAP_ATTRIBUTION);

    let marker: L.CircleMarker | null = null;
    if (placeName) {
      marker = L.circleMarker([latitude, longitude], {
        radius: 8,
        color: "var(--foreground)",
        weight: 2,
        fillColor: "#ffffff",
        fillOpacity: 0.95,
      });
      marker.addTo(map);
      marker.bindTooltip(placeName, {
        permanent: true,
        direction: "top",
        offset: [0, -10],
        className: "radar-marker-label",
      });
    }

    mapRef.current = map;
    markerRef.current = marker;
    initialViewAppliedRef.current = false;

    const applyInitialView = () => {
      if (initialViewAppliedRef.current) {
        return;
      }
      const { clientWidth, clientHeight } = container;
      if (clientWidth < 32 || clientHeight < 32) {
        return;
      }
      clampViewToNl(
        map,
        container,
        fitPaddingRef.current,
        preferNlFillRef.current,
      );
      initialViewAppliedRef.current = true;
    };

    const reportView = () => {
      const point = markerRef.current?.getLatLng();
      syncMapViewDataset(
        container,
        map,
        point ? { lat: point.lat, lng: point.lng } : null,
      );
    };

    map.on("moveend", reportView);
    map.whenReady(() => {
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          applyInitialView();
          reportView();
        });
      });
    });

    const resizeObserver = new ResizeObserver(() => {
      const { clientWidth, clientHeight } = container;
      if (!initialViewAppliedRef.current) {
        applyInitialView();
        lastLayoutWidthRef.current = clientWidth;
        lastLayoutHeightRef.current = clientHeight;
        return;
      }
      map.invalidateSize({ animate: false });
      const widthDelta = Math.abs(clientWidth - lastLayoutWidthRef.current);
      const heightDelta = Math.abs(clientHeight - lastLayoutHeightRef.current);
      if (widthDelta > 48 || heightDelta > 48) {
        lastLayoutWidthRef.current = clientWidth;
        lastLayoutHeightRef.current = clientHeight;
        clampViewToNl(
          map,
          container,
          fitPaddingRef.current,
          preferNlFillRef.current,
        );
      }
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      map.off("moveend", reportView);
      map.remove();
      mapRef.current = null;
      overlayRef.current = null;
      markerRef.current = null;
      initialViewAppliedRef.current = false;
    };
  }, [latitude, longitude, placeName]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) {
      return;
    }
    if (!placeName) {
      if (markerRef.current) {
        map.removeLayer(markerRef.current);
        markerRef.current = null;
      }
      return;
    }
    if (!markerRef.current) {
      const marker = L.circleMarker([latitude, longitude], {
        radius: 8,
        color: "var(--foreground)",
        weight: 2,
        fillColor: "#ffffff",
        fillOpacity: 0.95,
      });
      marker.addTo(map);
      marker.bindTooltip(placeName, {
        permanent: true,
        direction: "top",
        offset: [0, -10],
        className: "radar-marker-label",
      });
      markerRef.current = marker;
      return;
    }
    markerRef.current.setLatLng([latitude, longitude]);
    markerRef.current.getTooltip()?.setContent(placeName);
    panToMarkerIfOutsideView(map, latitude, longitude);
    const container = containerRef.current;
    if (container) {
      const markerPoint = { lat: latitude, lng: longitude };
      map.once("moveend", () => syncMapViewDataset(container, map, markerPoint));
      syncMapViewDataset(container, map, markerPoint);
    }
  }, [latitude, longitude, placeName]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) {
      return;
    }

    if (overlayRef.current) {
      map.removeLayer(overlayRef.current);
      overlayRef.current = null;
    }

    if (!frameUrl) {
      return;
    }

    const overlay = L.imageOverlay(frameUrl, RADAR_BOUNDS, {
      opacity: RADAR_OVERLAY_OPACITY,
      interactive: false,
      alt: "",
    });
    overlay.addTo(map);
    const img = overlay.getElement() as HTMLImageElement | undefined;
    if (img) {
      img.alt = "";
      img.title = "";
      img.setAttribute("aria-hidden", "true");
      img.dataset.testid = "rain-radar-overlay-img";
      img.onerror = () => {
        window.requestAnimationFrame(() => {
          if (!img.complete || img.naturalWidth === 0) {
            map.removeLayer(overlay);
            overlayRef.current = null;
            onFrameOverlayErrorRef.current?.();
          }
        });
      };
    }
    overlayRef.current = overlay;
  }, [frameUrl, frameTime]);

  useEffect(() => {
    const map = mapRef.current;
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
        );
      });
    });
  }, [layoutEpoch, fitPadding, preferNlFill]);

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
      role="img"
      aria-label={
        frameTime
          ? `Regenradarkaart rond ${frameTime}`
          : "Regenradarkaart van Nederland"
      }
    />
  );
}