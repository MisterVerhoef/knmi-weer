import type { ModelGridValue } from "@/lib/model-grid/types";
import { isDaylight } from "@/lib/weather/daylight";

import { haversineDistanceKm } from "./haversine";
import type { MapStation, MarkerCondition } from "./types";

/** Grid points are ~20 km apart; farther than this, show no icon. */
export const STATION_CONDITION_MAX_KM = 40;

/** Weather picture of the nearest model grid point, or null when none is close. */
export function nearestModelCondition(
  latitude: number,
  longitude: number,
  values: ModelGridValue[],
  maxKm = STATION_CONDITION_MAX_KM,
  now: Date = new Date(),
): MarkerCondition | null {
  let best: ModelGridValue | null = null;
  let bestKm = Infinity;
  for (const value of values) {
    if (value.weatherCode === null) {
      continue;
    }
    const km = haversineDistanceKm(latitude, longitude, value.latitude, value.longitude);
    if (km < bestKm) {
      best = value;
      bestKm = km;
    }
  }
  if (!best || best.weatherCode === null || bestKm > maxKm) {
    return null;
  }
  // Unknown is_day is never assumed to be day: fall back to a sun-elevation
  // check at the grid point for the hour in question.
  const isDay =
    best.isDay === null || best.isDay === undefined
      ? isDaylight(best.latitude, best.longitude, now)
      : best.isDay;
  return { code: best.weatherCode, isDay, source: "model" };
}

/**
 * Stations with the model weather picture attached. Returns the input list
 * unchanged when there are no model values (so memoised props stay stable).
 * `validTime` is the model hour the values belong to (ISO, UTC).
 */
export function withModelConditions(
  stations: MapStation[],
  values: ModelGridValue[],
  validTime: string | null = null,
): MapStation[] {
  if (values.length === 0 || stations.length === 0) {
    return stations;
  }
  const now = validTime ? new Date(validTime) : new Date();
  return stations.map((station) => {
    const condition = nearestModelCondition(
      station.latitude,
      station.longitude,
      values,
      STATION_CONDITION_MAX_KM,
      now,
    );
    return condition ? { ...station, condition: { ...condition, validTime } } : station;
  });
}
