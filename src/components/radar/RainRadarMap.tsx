"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

import { RADAR_NL_BBOX } from "@/lib/radar/constants";
import {
  RADAR_MAP_FIT_MAX_ZOOM,
  RADAR_MAP_MAX_ZOOM,
  RADAR_MAP_MIN_ZOOM,
} from "@/lib/radar/map-view";

const MAP_ATTRIBUTION =
  '<a href="https://www.pdok.nl" rel="noopener noreferrer" target="_blank">PDOK</a> · BRT Achtergrondkaart · <a href="https://dataplatform.knmi.nl/dataset/nl-rdr-data-rtcor-5m-1-0" rel="noopener noreferrer" target="_blank">KNMI</a> neerslagradar';

const PDOK_BRT_URL =
  "https://service.pdok.nl/brt/achtergrondkaart/wmts/v2_0/standaard/EPSG:3857/{z}/{x}/{y}.png";

const OSM_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

const NL_BOUNDS = L.latLngBounds(
  [RADAR_NL_BBOX.minLat, RADAR_NL_BBOX.minLon],
  [RADAR_NL_BBOX.maxLat, RADAR_NL_BBOX.maxLon],
);

const NL_MAX_BOUNDS = NL_BOUNDS.pad(0.15);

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
};

function addBaseMap(map: L.Map): { pdok: L.TileLayer; osm: L.TileLayer } {
  const pdok = L.tileLayer(PDOK_BRT_URL, {
    maxZoom: RADAR_MAP_MAX_ZOOM,
    minZoom: RADAR_MAP_MIN_ZOOM,
    attribution: "",
  });

  const osm = L.tileLayer(OSM_URL, {
    maxZoom: RADAR_MAP_MAX_ZOOM,
    minZoom: RADAR_MAP_MIN_ZOOM,
    attribution: "",
  });

  pdok.addTo(map);

  let switched = false;
  pdok.on("tileerror", () => {
    if (switched) {
      return;
    }
    switched = true;
    map.removeLayer(pdok);
    osm.addTo(map);
  });

  return { pdok, osm };
}

function clampViewToNl(map: L.Map, container: HTMLElement): void {
  map.invalidateSize({ animate: false });
  map.fitBounds(NL_BOUNDS, {
    padding: [12, 12],
    maxZoom: RADAR_MAP_FIT_MAX_ZOOM,
    animate: false,
  });

  if (map.getZoom() < RADAR_MAP_MIN_ZOOM) {
    map.setZoom(RADAR_MAP_MIN_ZOOM);
  }

  const center = map.getCenter();
  if (!NL_MAX_BOUNDS.contains(center)) {
    map.panInsideBounds(NL_MAX_BOUNDS, { animate: false });
  }

  container.dataset.mapZoom = String(map.getZoom());
  container.dataset.mapMinZoom = String(RADAR_MAP_MIN_ZOOM);
}

export function RainRadarMap({
  latitude,
  longitude,
  placeName,
  frameUrl,
  frameTime,
  className,
  layoutEpoch,
}: RainRadarMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const overlayRef = useRef<L.ImageOverlay | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);
  const initialViewAppliedRef = useRef(false);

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
    });

    addBaseMap(map);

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
      clampViewToNl(map, container);
      initialViewAppliedRef.current = true;
    };

    map.whenReady(() => {
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(applyInitialView);
      });
    });

    const resizeObserver = new ResizeObserver(() => {
      if (!initialViewAppliedRef.current) {
        applyInitialView();
      } else {
        map.invalidateSize({ animate: false });
      }
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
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

    const overlay = L.imageOverlay(frameUrl, NL_BOUNDS, {
      opacity: RADAR_OVERLAY_OPACITY,
      interactive: false,
      alt: frameTime
        ? `Regenradar ${frameTime}`
        : "Regenradar neerslag intensiteit",
    });
    overlay.addTo(map);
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
        clampViewToNl(map, container);
      });
    });
  }, [layoutEpoch]);

  return (
    <div
      ref={containerRef}
      className={
        className ??
        "h-[min(55vh,22rem)] w-full overflow-hidden rounded-lg border border-[var(--border)]"
      }
      data-testid="rain-radar-map"
      role="img"
      aria-label={
        frameTime
          ? `Regenradarkaart rond ${frameTime}`
          : "Regenradarkaart van Nederland"
      }
    />
  );
}