import { STATION_COLLECTION } from "./constants";
import { haversineDistanceKm } from "./haversine";
import type { MapStation, StationObservation, StationObservationResponse } from "./types";
import {
  formatIntegerNl,
  formatTempIntegerNl,
  formatWindForceNl,
  formatWindForceShortNl,
  isWindstil,
  windArrowTowardsDeg,
} from "@/lib/weather/format";
import { weatherConditionText } from "@/lib/weather/weather-code";

export type MapBounds = {
  west: number;
  south: number;
  east: number;
  north: number;
};

/**
 * Stations inside the viewport bounds, expanded by `marginRatio` of the span
 * on every side. Only handles west < east (no antimeridian wrapping).
 */
export function stationsInView(
  stations: MapStation[],
  bounds: MapBounds,
  marginRatio = 0.15,
): MapStation[] {
  const marginLon = (bounds.east - bounds.west) * marginRatio;
  const marginLat = (bounds.north - bounds.south) * marginRatio;

  const west = bounds.west - marginLon;
  const east = bounds.east + marginLon;
  const south = bounds.south - marginLat;
  const north = bounds.north + marginLat;

  return stations.filter(
    (station) =>
      station.longitude >= west &&
      station.longitude <= east &&
      station.latitude >= south &&
      station.latitude <= north,
  );
}

/**
 * Dutch aria-label for a station marker, e.g.
 * `Station De Bilt: 11 °C, volgens model onweer, wind Bft 3 (matig)`.
 * The weather picture only appears next to a temperature, like the icon.
 */
export function stationMarkerLabel(station: MapStation): string {
  const observation = station.observation;
  const parts: string[] = [];

  if (observation.temperatureC !== undefined) {
    parts.push(`${formatIntegerNl(observation.temperatureC)} °C`);
    const condition = station.condition;
    if (condition) {
      parts.push(`volgens model ${weatherConditionText(condition.code, condition.isDay)}`);
    }
  }
  if (observation.windSpeed10mKmh !== undefined) {
    parts.push(`wind ${formatWindForceNl(observation.windSpeed10mKmh)}`);
  }

  if (parts.length === 0) {
    return `Station ${station.name}: geen meting`;
  }
  if (observation.temperatureC === undefined) {
    parts.push("meet alleen wind");
  }
  return `Station ${station.name}: ${parts.join(", ")}`;
}

/**
 * Builds the same response shape as /api/station so the existing
 * MeasuredWeatherCard can render any chosen station.
 */
export function stationToResponse(
  station: MapStation,
  from: { latitude: number; longitude: number } | null,
  retrievedAt: string,
): StationObservationResponse {
  const distanceKm =
    from === null
      ? 0
      : Math.round(
          haversineDistanceKm(
            from.latitude,
            from.longitude,
            station.latitude,
            station.longitude,
          ) * 10,
        ) / 10;

  return {
    station: {
      id: station.id,
      name: station.name,
      latitude: station.latitude,
      longitude: station.longitude,
      distanceKm,
    },
    observation: station.observation,
    source: {
      provider: "knmi-edr",
      collection: STATION_COLLECTION,
      retrievedAt,
    },
  };
}

/** Marker temperature text, e.g. "11°", or "–" when unknown. */
export function stationDisplayTemperature(station: MapStation): string {
  const temperature = station.observation.temperatureC;
  if (temperature === undefined || !Number.isFinite(temperature)) {
    return "–";
  }
  return formatTempIntegerNl(temperature);
}

/**
 * App-scale zoom from which station markers show the temperature chip.
 * Below it the marker is a small dot without text (still focusable).
 * App scale = the scale the dataset reports: map.getZoom() + 1.
 */
export const STATION_MARKER_CHIP_MIN_ZOOM = 7;

/** Should the marker at this app-scale zoom show the temperature chip? */
export function stationMarkerShowsTemperature(appZoom: number): boolean {
  return appZoom >= STATION_MARKER_CHIP_MIN_ZOOM;
}

/** Observations older than this are treated as a stale server cache entry. */
export const STATIONS_STALE_AFTER_MS = 60 * 60 * 1000;

/** True when the newest observation is missing, unparsable or older than an hour. */
export function stationsObservationIsStale(
  observationTime: string | null,
  nowMs: number,
): boolean {
  if (!observationTime) {
    return true;
  }
  const ms = Date.parse(observationTime);
  if (!Number.isFinite(ms)) {
    return true;
  }
  return nowMs - ms > STATIONS_STALE_AFTER_MS;
}

/** What a station marker shows: temperature, wind (arrow + Bft), or a dot. */
export type StationMarkerKind = "temperature" | "wind" | "none";

function isNumber(value: number | undefined): value is number {
  return value !== undefined && Number.isFinite(value);
}

export function stationMarkerKind(observation: StationObservation): StationMarkerKind {
  if (isNumber(observation.temperatureC)) {
    return "temperature";
  }
  if (isNumber(observation.windSpeed10mKmh)) {
    return "wind";
  }
  return "none";
}

/** True for stations without temperature that do report wind. */
export function stationMeasuresOnlyWind(observation: StationObservation): boolean {
  return stationMarkerKind(observation) === "wind";
}

/** Copy shown in the popover and the Gemeten card for wind-only stations. */
export const WIND_ONLY_NOTE = "Dit station meet alleen wind";

/** Marker wind text, e.g. "Bft 3". */
export function stationMarkerWindText(observation: StationObservation): string {
  return isNumber(observation.windSpeed10mKmh)
    ? formatWindForceShortNl(observation.windSpeed10mKmh)
    : "";
}

/**
 * CSS rotation (degrees, clockwise from north, matching the up-pointing SVG
 * in the chip) for an arrow pointing where the wind blows to; KNMI reports
 * the direction the wind comes from. Null when the direction is unknown.
 * Same convention as the atmosphere field arrows and the card icons.
 */
export function windArrowRotation(observation: StationObservation): number | null {
  if (!isNumber(observation.windDirectionDeg)) {
    return null;
  }
  if (isNumber(observation.windSpeed10mKmh) && isWindstil(observation.windSpeed10mKmh)) {
    return null;
  }
  return Math.round(windArrowTowardsDeg(observation.windDirectionDeg));
}

/** Nearest station that measures temperature (the "Gemeten" card needs it). */
export function nearestMeasuringStation(
  stations: MapStation[],
  latitude: number,
  longitude: number,
): MapStation | null {
  let best: MapStation | null = null;
  let bestKm = Infinity;
  for (const station of stations) {
    if (!isNumber(station.observation.temperatureC)) {
      continue;
    }
    const km = haversineDistanceKm(latitude, longitude, station.latitude, station.longitude);
    if (km < bestKm) {
      best = station;
      bestKm = km;
    }
  }
  return best;
}

/**
 * The "Gemeten" card's nearest measurement: the per-location /api/station
 * answer or the nearest station from the map's /api/stations list, whichever
 * is newer. Either may be missing (error) or come from an old cache entry,
 * so the panel never says "niet beschikbaar" while the map shows a fresh
 * measurement nearby. Equal times prefer the map list (one source).
 */
export function freshestMeasurement(
  fromRoute: StationObservationResponse | null,
  fromStations: StationObservationResponse | null,
): StationObservationResponse | null {
  if (!fromRoute || !fromStations) {
    return fromStations ?? fromRoute;
  }
  const routeMs = Date.parse(fromRoute.observation.time);
  const stationsMs = Date.parse(fromStations.observation.time);
  if (!Number.isFinite(stationsMs)) {
    return fromRoute;
  }
  if (!Number.isFinite(routeMs)) {
    return fromStations;
  }
  return routeMs > stationsMs ? fromRoute : fromStations;
}
