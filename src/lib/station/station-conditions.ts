import type { ModelGridValue } from "@/lib/model-grid/types";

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
  return { code: best.weatherCode, isDay: best.isDay ?? true, source: "model" };
}

/**
 * Stations with the model weather picture attached. Returns the input list
 * unchanged when there are no model values (so memoised props stay stable).
 */
export function withModelConditions(
  stations: MapStation[],
  values: ModelGridValue[],
): MapStation[] {
  if (values.length === 0 || stations.length === 0) {
    return stations;
  }
  return stations.map((station) => {
    const condition = nearestModelCondition(station.latitude, station.longitude, values);
    return condition ? { ...station, condition } : station;
  });
}
