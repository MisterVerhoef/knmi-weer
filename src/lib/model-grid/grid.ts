import { formatAmsterdamClock, formatIntegerNl } from "@/lib/weather/format";

import {
  MODEL_GRID_BOUNDS,
  MODEL_GRID_STEP_LAT,
  MODEL_GRID_STEP_LON,
} from "./constants";
import type { ModelGridResponse, ModelGridValue } from "./types";

export type GridCoordinate = { id: string; latitude: number; longitude: number };

function steps(min: number, max: number, step: number): number[] {
  const values: number[] = [];
  const count = Math.floor((max - min) / step + 1e-9);
  for (let i = 0; i <= count; i++) {
    values.push(Math.round((min + i * step) * 100) / 100);
  }
  return values;
}

/** The fixed coarse grid (row-major, south to north, west to east). */
export function buildModelGridCoordinates(
  bounds: typeof MODEL_GRID_BOUNDS = MODEL_GRID_BOUNDS,
  stepLat: number = MODEL_GRID_STEP_LAT,
  stepLon: number = MODEL_GRID_STEP_LON,
): GridCoordinate[] {
  const points: GridCoordinate[] = [];
  for (const latitude of steps(bounds.minLat, bounds.maxLat, stepLat)) {
    for (const longitude of steps(bounds.minLon, bounds.maxLon, stepLon)) {
      points.push({
        id: `${latitude.toFixed(2)}_${longitude.toFixed(2)}`,
        latitude,
        longitude,
      });
    }
  }
  return points;
}

/**
 * Index of the hour that contains `nowMs` (times are hourly, ascending).
 * Returns -1 when `now` is before the first or more than an hour after the
 * last entry (the cached data no longer covers "now").
 */
export function modelGridHourIndex(times: string[], nowMs: number): number {
  let index = -1;
  for (let i = 0; i < times.length; i++) {
    const start = Date.parse(times[i]);
    if (Number.isNaN(start)) {
      continue;
    }
    if (start <= nowMs) {
      index = i;
    } else {
      break;
    }
  }
  if (index === -1) {
    return -1;
  }
  const start = Date.parse(times[index]);
  return nowMs - start < 60 * 60 * 1000 ? index : -1;
}

/** Points with a value for the given hour (null values are skipped). */
export function modelGridValuesAt(
  grid: Pick<ModelGridResponse, "points">,
  hourIndex: number,
): ModelGridValue[] {
  if (hourIndex < 0) {
    return [];
  }
  const values: ModelGridValue[] = [];
  for (const point of grid.points) {
    const value = point.values[hourIndex];
    if (typeof value === "number" && Number.isFinite(value)) {
      values.push({
        id: point.id,
        latitude: point.latitude,
        longitude: point.longitude,
        temperatureC: value,
        weatherCode: point.weatherCodes?.[hourIndex] ?? null,
        isDay: point.isDay?.[hourIndex] == null ? null : point.isDay[hourIndex] === 1,
      });
    }
  }
  return values;
}

/** Map label, e.g. "7°" (same rounding as the station markers). */
export function modelGridLabel(temperatureC: number): string {
  const rounded = Math.round(temperatureC);
  // Avoid "-0°" for values between -0.5 and 0.
  return `${formatIntegerNl(rounded === 0 ? 0 : rounded)}°`;
}

/**
 * Screen-reader / caption summary, e.g.
 * "Verwachting (model) voor 13:00: 2° tot 9° in Nederland (HARMONIE, Open-Meteo)."
 */
export function modelGridSummary(values: ModelGridValue[], validTime: string): string {
  const clock = formatAmsterdamClock(validTime);
  if (values.length === 0) {
    return `Verwachting (model) voor ${clock}: geen waarden.`;
  }
  let min = Infinity;
  let max = -Infinity;
  for (const value of values) {
    min = Math.min(min, value.temperatureC);
    max = Math.max(max, value.temperatureC);
  }
  const range =
    modelGridLabel(min) === modelGridLabel(max)
      ? modelGridLabel(min)
      : `${modelGridLabel(min)} tot ${modelGridLabel(max)}`;
  return `Verwachting (model) voor ${clock}: ${range} in Nederland (HARMONIE, Open-Meteo).`;
}

/** Narrow an unknown JSON body to a ModelGridResponse (client side). */
export function parseModelGridResponse(body: unknown): ModelGridResponse | null {
  if (!body || typeof body !== "object") {
    return null;
  }
  const candidate = body as Partial<ModelGridResponse>;
  if (!Array.isArray(candidate.times) || !Array.isArray(candidate.points)) {
    return null;
  }
  const pointsOk = candidate.points.every(
    (point) =>
      point &&
      typeof point.id === "string" &&
      Number.isFinite(point.latitude) &&
      Number.isFinite(point.longitude) &&
      Array.isArray(point.values),
  );
  return pointsOk ? (candidate as ModelGridResponse) : null;
}

/**
 * Stride (1, 2 or 4) so neighbouring labels sit at least `minSpacingPx`
 * apart, given the on-screen spacing of one grid step on each axis.
 */
export function modelGridStride(
  stepPxX: number,
  stepPxY: number,
  minSpacingPx: number,
): 1 | 2 | 4 {
  const spacing = Math.min(Math.abs(stepPxX), Math.abs(stepPxY));
  if (!(spacing > 0)) {
    return 1;
  }
  if (spacing >= minSpacingPx) {
    return 1;
  }
  return spacing * 2 >= minSpacingPx ? 2 : 4;
}

/** Keep only grid points whose row and column index are multiples of `stride`. */
export function thinModelGrid<T extends { latitude: number; longitude: number }>(
  values: T[],
  stride: number,
): T[] {
  if (stride <= 1) {
    return values;
  }
  return values.filter((value) => {
    const row = Math.round((value.latitude - MODEL_GRID_BOUNDS.minLat) / MODEL_GRID_STEP_LAT);
    const column = Math.round((value.longitude - MODEL_GRID_BOUNDS.minLon) / MODEL_GRID_STEP_LON);
    return row % stride === 0 && column % stride === 0;
  });
}
