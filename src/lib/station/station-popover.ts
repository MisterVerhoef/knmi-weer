import {
  formatAmsterdamClock,
  formatIntegerNl,
  formatMmNl,
  formatWindKmhNl,
  windDirectionToCompass,
} from "@/lib/weather/format";

import type { MapStation } from "./types";

/**
 * Display strings for the station popover (all Dutch, Europe/Amsterdam).
 */
export type StationObservationSummary = {
  /** Clock time of the observation in Europe/Amsterdam, e.g. "14:20" (shown after "Gemeten"). */
  measuredAt: string;
  /** e.g. "11 °C", or null when unknown. */
  temperature: string | null;
  /** e.g. "18 km/u · ZW", or null when no wind speed is known. */
  wind: string | null;
  /** Precipitation of the last hour, e.g. "0,2 mm", or null. */
  precipitationLastHour: string | null;
};

export function stationObservationSummary(
  station: MapStation,
): StationObservationSummary {
  const observation = station.observation;

  const temperature =
    observation.temperatureC !== undefined &&
    Number.isFinite(observation.temperatureC)
      ? `${formatIntegerNl(observation.temperatureC)} °C`
      : null;

  let wind: string | null = null;
  if (observation.windSpeed10mKmh !== undefined) {
    const speed = formatWindKmhNl(observation.windSpeed10mKmh);
    wind =
      observation.windDirectionDeg !== undefined
        ? `${speed} · ${windDirectionToCompass(observation.windDirectionDeg)}`
        : speed;
  }

  const precipitationLastHour =
    observation.precipitationLastHourMm !== undefined
      ? formatMmNl(observation.precipitationLastHourMm)
      : null;

  return {
    measuredAt: formatAmsterdamClock(observation.time),
    temperature,
    wind,
    precipitationLastHour,
  };
}

/** Parses a CSS length like "112px" (value of --weather-chrome-bottom) to px. */
export function parseChromeBottomPx(value: string | null | undefined): number {
  if (!value) {
    return 0;
  }
  const match = value.match(/(-?\d+(?:\.\d+)?)px/);
  if (!match) {
    return 0;
  }
  return Math.max(0, Number.parseFloat(match[1]!));
}

export type StationPopoverPlacement = {
  left: number;
  top: number;
};

export type ClampStationPopoverPlacementOptions = {
  /** Marker anchor point in container pixels (map.project of the station). */
  pointX: number;
  pointY: number;
  popoverWidth: number;
  popoverHeight: number;
  containerWidth: number;
  containerHeight: number;
  /** Pixels to keep free at the bottom (bottom-sheet peek / map chrome). */
  bottomReserve?: number;
  /** Height of the marker element (its anchor sits at the bottom). */
  markerHeight?: number;
  /** Gap between marker and popover. */
  gap?: number;
  /** Minimum distance to the container edges. */
  margin?: number;
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * Places the popover near the marker (preferring above it) while keeping it
 * fully inside the map container and above the reserved bottom area.
 */
export function clampStationPopoverPlacement(
  options: ClampStationPopoverPlacementOptions,
): StationPopoverPlacement {
  const margin = options.margin ?? 8;
  const gap = options.gap ?? 10;
  const markerHeight = options.markerHeight ?? 28;
  const bottomReserve = Math.max(0, options.bottomReserve ?? 0);

  const maxLeft = Math.max(
    margin,
    options.containerWidth - options.popoverWidth - margin,
  );
  const left = clamp(options.pointX - options.popoverWidth / 2, margin, maxLeft);

  const maxTop = Math.max(
    margin,
    options.containerHeight - bottomReserve - options.popoverHeight - margin,
  );
  const above =
    options.pointY - markerHeight - gap - options.popoverHeight;
  let top: number;
  if (above >= margin && above <= maxTop) {
    top = above;
  } else {
    // Not enough room above the marker: place it below, clamped inside.
    top = clamp(options.pointY + gap, margin, maxTop);
  }

  return { left: Math.round(left), top: Math.round(top) };
}
