"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

import { RADAR_NL_BBOX } from "@/lib/radar/constants";

const PDOK_BRT_ATTRIBUTION =
  '<a href="https://www.pdok.nl" rel="noopener noreferrer" target="_blank">PDOK</a> · BRT Achtergrondkaart';
const KNMI_RADAR_ATTRIBUTION =
  '<a href="https://dataplatform.knmi.nl/dataset/nl-rdr-data-rtcor-5m-1-0" rel="noopener noreferrer" target="_blank">KNMI</a> neerslagradar';

const PDOK_BRT_URL =
  "https://service.pdok.nl/brt/achtergrondkaart/wmts/v2_0/WMTS/GetTile?layer=achtergrondkaart&style=default&tilematrixset=EPSG:3857&Service=WMTS&Request=GetTile&Version=1.0.0&Format=image/png&TileMatrix={z}&TileCol={x}&TileRow={y}";

type RainRadarMapProps = {
  latitude: number;
  longitude: number;
  frameUrl: string | null;
  frameTime: string | null;
};

export function RainRadarMap({
  latitude,
  longitude,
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
      zoom: 8,
      scrollWheelZoom: true,
      attributionControl: true,
    });

    L.tileLayer(PDOK_BRT_URL, {
      maxZoom: 19,
      attribution: PDOK_BRT_ATTRIBUTION,
    }).addTo(map);

    const attribution = L.control.attribution({ prefix: false });
    attribution.addAttribution(KNMI_RADAR_ATTRIBUTION);
    attribution.addTo(map);

    const marker = L.circleMarker([latitude, longitude], {
      radius: 8,
      color: "var(--foreground)",
      weight: 2,
      fillColor: "#ffffff",
      fillOpacity: 0.95,
    });
    marker.addTo(map);
    marker.bindTooltip("Gekozen locatie", { permanent: false, direction: "top" });

    mapRef.current = map;
    markerRef.current = marker;

    return () => {
      map.remove();
      mapRef.current = null;
      overlayRef.current = null;
      markerRef.current = null;
    };
  }, [latitude, longitude]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !markerRef.current) {
      return;
    }
    markerRef.current.setLatLng([latitude, longitude]);
    map.panTo([latitude, longitude], { animate: false });
  }, [latitude, longitude]);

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

    const southWest: L.LatLngTuple = [
      RADAR_NL_BBOX.minLat,
      RADAR_NL_BBOX.minLon,
    ];
    const northEast: L.LatLngTuple = [
      RADAR_NL_BBOX.maxLat,
      RADAR_NL_BBOX.maxLon,
    ];
    const bounds = L.latLngBounds(southWest, northEast);

    const overlay = L.imageOverlay(frameUrl, bounds, {
      opacity: 0.75,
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