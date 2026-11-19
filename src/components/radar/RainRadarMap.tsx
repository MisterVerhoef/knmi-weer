"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

import { RADAR_NL_BBOX } from "@/lib/radar/constants";

const PDOK_BRT_ATTRIBUTION =
  '<a href="https://www.pdok.nl" rel="noopener noreferrer" target="_blank">PDOK</a> · BRT Achtergrondkaart';
const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" rel="noopener noreferrer" target="_blank">OpenStreetMap</a>';
const KNMI_RADAR_ATTRIBUTION =
  '<a href="https://dataplatform.knmi.nl/dataset/nl-rdr-data-rtcor-5m-1-0" rel="noopener noreferrer" target="_blank">KNMI</a> neerslagradar';

const PDOK_BRT_URL =
  "https://service.pdok.nl/brt/achtergrondkaart/wmts/v2_0/standaard/EPSG:3857/{z}/{x}/{y}.png";

const OSM_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

const NL_BOUNDS = L.latLngBounds(
  [RADAR_NL_BBOX.minLat, RADAR_NL_BBOX.minLon],
  [RADAR_NL_BBOX.maxLat, RADAR_NL_BBOX.maxLon],
);

const RADAR_OVERLAY_OPACITY = 0.7;

type RainRadarMapProps = {
  latitude: number;
  longitude: number;
  placeName: string;
  frameUrl: string | null;
  frameTime: string | null;
};

function addBaseMap(map: L.Map): { pdok: L.TileLayer; osm: L.TileLayer } {
  const pdok = L.tileLayer(PDOK_BRT_URL, {
    maxZoom: 19,
    minZoom: 5,
    attribution: PDOK_BRT_ATTRIBUTION,
  });

  const osm = L.tileLayer(OSM_URL, {
    maxZoom: 19,
    minZoom: 5,
    attribution: OSM_ATTRIBUTION,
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

export function RainRadarMap({
  latitude,
  longitude,
  placeName,
  frameUrl,
  frameTime,
}: RainRadarMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const overlayRef = useRef<L.ImageOverlay | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) {
      return;
    }

    const map = L.map(containerRef.current, {
      center: [latitude, longitude],
      zoom: 7,
      scrollWheelZoom: true,
      attributionControl: true,
    });

    addBaseMap(map);

    const attribution = L.control.attribution({ prefix: false });
    attribution.addAttribution(KNMI_RADAR_ATTRIBUTION);
    attribution.addTo(map);

    map.fitBounds(NL_BOUNDS, { padding: [8, 8] });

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

    mapRef.current = map;
    markerRef.current = marker;

    return () => {
      map.remove();
      mapRef.current = null;
      overlayRef.current = null;
      markerRef.current = null;
    };
  }, [latitude, longitude, placeName]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !markerRef.current) {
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

  return (
    <div
      ref={containerRef}
      className="h-[min(55vh,22rem)] w-full overflow-hidden rounded-lg border border-[var(--border)]"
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