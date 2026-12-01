import {
  formatAmsterdamClock,
  formatIntegerNl,
  formatMmNl,
  formatModelHourNl,
  formatWindForceNl,
  isWindstil,
  windDirectionToCompass,
} from "@/lib/weather/format";

import type { MapStation } from "./types";
import { weatherConditionText } from "@/lib/weather/weather-code";

/**
 * Display strings for the station popover (all Dutch, Europe/Amsterdam).
 */
export type StationObservationSummary = {
  /** Clock time of the observation in Europe/Amsterdam, e.g. "14:20" (shown after "Gemeten"). */
  measuredAt: string;
  /** e.g. "11 °C", or null when unknown. */
  temperature: string | null;
  /** e.g. "Bft 3 (matig) · ZW", or null when no wind speed is known. */
  wind: string | null;
  /** Precipitation of the last hour, e.g. "0,2 mm", or null. */
  precipitationLastHour: string | null;
  /** Weather picture of the nearest model point, e.g. "Onweer", or null. */
  condition: string | null;
  /** Model valid time of that picture in Europe/Amsterdam, e.g. "14:00", or null. */
  conditionTime: string | null;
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
    const speed = formatWindForceNl(observation.windSpeed10mKmh);
    wind =
      !isWindstil(observation.windSpeed10mKmh) &&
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
    condition: station.condition
      ? (() => {
          const text = weatherConditionText(station.condition.code, station.condition.isDay);
          return text.charAt(0).toUpperCase() + text.slice(1);
        })()
      : null,
    conditionTime: station.condition?.validTime
      ? formatModelHourNl(station.condition.validTime)
      : null,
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
  /**
   * Overlay chrome above the map (e.g. the search card), in container pixels.
   * Spots overlapping it are skipped (above first, then below).
   */
  avoid?: { left: number; top: number; right: number; bottom: number }[];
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
  const below = clamp(options.pointY + gap, margin, maxTop);
  const avoid = options.avoid ?? [];
  const hitsChrome = (candidateTop: number) =>
    avoid.some(
      (box) =>
        left < box.right &&
        box.left < left + options.popoverWidth &&
        candidateTop < box.bottom &&
        box.top < candidateTop + options.popoverHeight,
    );

  let top: number;
  if (above >= margin && above <= maxTop && !hitsChrome(above)) {
    top = above;
  } else {
    // Not enough room above the marker (or the search card is in the way):
    // place it below, clamped inside.
    top = below;
  }

  return { left: Math.round(left), top: Math.round(top) };
}
