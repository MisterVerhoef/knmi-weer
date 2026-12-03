import {
  formatDistanceKmNl,
  formatMeasuredClock,
  formatObservationAgeNl,
} from "@/lib/weather/format";

import { FAR_STATION_DISTANCE_KM } from "./constants";

/**
 * Subtitle under "Gemeten · <station>". Close by: "1 km · gemeten 09:20".
 * Far away (beyond FAR_STATION_DISTANCE_KM): the distance is flagged, e.g.
 * "dichtstbijzijnde station op 18 km · gemeten 09:20".
 */
export function formatMeasuredStationSubtitle(
  distanceKm: number,
  timeIso: string,
  stale: boolean,
  now: Date = new Date(),
): string {
  const distance =
    distanceKm > FAR_STATION_DISTANCE_KM
      ? `dichtstbijzijnde station op ${formatDistanceKmNl(distanceKm)}`
      : formatDistanceKmNl(distanceKm);
  const age = stale ? formatObservationAgeNl(timeIso, now) : null;
  return `${distance} · ${formatMeasuredClock(timeIso)}${stale ? ` · verouderd${age ? ` (${age})` : ""}` : ""}`;
}
