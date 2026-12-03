import { findNearestStation } from "@/lib/station/haversine";

import {
  AIR_FETCH_TIMEOUT_MS,
  LUCHTMEETNET_BASE,
  MAX_STATION_DISTANCE_KM,
  MEASURED_COMPONENTS,
  MEASURED_DROP_AFTER_MS,
  MEASURED_STALE_AFTER_MS,
  MEASURED_TTL_MS,
  STALE_IF_ERROR_MS,
} from "./constants";
import stationCatalog from "./luchtmeetnet-stations.json";
import { createTtlCache } from "./ttl-cache";
import type { AirMeasured, MeasuredValues } from "./types";

export type LuchtmeetnetStation = {
  id: string;
  name: string;
  lat: number;
  lon: number;
  components: string[];
};

type Component = (typeof MEASURED_COMPONENTS)[number];

const STATIONS = stationCatalog as LuchtmeetnetStation[];

/**
 * Nearest station from the bundled catalog (RIVM/Luchtmeetnet; regenerate
 * with scripts/gen-luchtmeetnet-stations.py). Null when none is within
 * MAX_STATION_DISTANCE_KM.
 */
export function nearestAirStation(
  lat: number,
  lon: number,
  stations: LuchtmeetnetStation[] = STATIONS,
  maxKm: number = MAX_STATION_DISTANCE_KM,
): { station: LuchtmeetnetStation; distanceKm: number } | null {
  if (stations.length === 0) return null;
  const { station, distanceKm } = findNearestStation(
    lat,
    lon,
    stations.map((s) => ({ ...s, latitude: s.lat, longitude: s.lon })),
  );
  if (distanceKm > maxKm) return null;
  return { station, distanceKm };
}

type MeasurementsPayload = {
  data?: { value?: number; timestamp_measured?: string }[];
};

/** Newest finite value of a Luchtmeetnet measurements payload (desc order). */
export function parseLatestMeasurement(
  payload: MeasurementsPayload,
): { value: number; time: string } | null {
  for (const row of payload.data ?? []) {
    if (
      typeof row.value === "number" &&
      Number.isFinite(row.value) &&
      row.value >= 0 &&
      typeof row.timestamp_measured === "string" &&
      Number.isFinite(Date.parse(row.timestamp_measured))
    ) {
      return { value: row.value, time: row.timestamp_measured };
    }
  }
  return null;
}

async function fetchLatest(
  stationId: string,
  formula: Component,
  fetchImpl: typeof fetch,
): Promise<{ value: number; time: string } | null> {
  const url = new URL(`${LUCHTMEETNET_BASE}/stations/${stationId}/measurements`);
  url.searchParams.set("formula", formula);
  url.searchParams.set("page", "1");
  url.searchParams.set("order_by", "timestamp_measured");
  url.searchParams.set("order_direction", "desc");
  const response = await fetchImpl(url, {
    signal: AbortSignal.timeout(AIR_FETCH_TIMEOUT_MS),
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`http_${response.status}`);
  return parseLatestMeasurement((await response.json()) as MeasurementsPayload);
}

type StationReading = { values: MeasuredValues; time: string | null };

const FIELD: Record<Component, keyof MeasuredValues> = {
  PM25: "pm25",
  PM10: "pm10",
  NO2: "no2",
};

async function fetchStationReading(
  station: LuchtmeetnetStation,
  fetchImpl: typeof fetch,
): Promise<StationReading> {
  const wanted = MEASURED_COMPONENTS.filter((c) => station.components.includes(c));
  const results = await Promise.allSettled(
    wanted.map((c) => fetchLatest(station.id, c, fetchImpl)),
  );
  if (results.length > 0 && results.every((r) => r.status === "rejected")) {
    throw new Error("upstream_error");
  }
  const values: MeasuredValues = {};
  let newest: number | null = null;
  results.forEach((r, i) => {
    if (r.status !== "fulfilled" || !r.value) return;
    values[FIELD[wanted[i]]] = r.value.value;
    const t = Date.parse(r.value.time);
    if (newest === null || t > newest) newest = t;
  });
  return {
    values,
    time: newest === null ? null : new Date(newest).toISOString(),
  };
}

const readingCache = createTtlCache<StationReading>({
  ttlMs: MEASURED_TTL_MS,
  staleIfErrorMs: STALE_IF_ERROR_MS,
});

export function resetMeasuredCache(): void {
  readingCache.clear();
}

/** Never throws. */
export async function getAirMeasured(
  lat: number,
  lon: number,
  now: Date = new Date(),
  fetchImpl: typeof fetch = fetch,
): Promise<AirMeasured> {
  const nearest = nearestAirStation(lat, lon);
  if (!nearest) return { status: "no_station" };
  const { station, distanceKm } = nearest;

  let reading: StationReading;
  try {
    reading = await readingCache.get(station.id, () =>
      fetchStationReading(station, fetchImpl),
    );
  } catch {
    return { status: "unavailable" };
  }
  if (!reading.time || Object.keys(reading.values).length === 0) {
    return { status: "unavailable" };
  }
  const age = now.getTime() - Date.parse(reading.time);
  if (age > MEASURED_DROP_AFTER_MS) return { status: "unavailable" };

  return {
    status: age > MEASURED_STALE_AFTER_MS ? "stale" : "ok",
    station: {
      id: station.id,
      name: station.name,
      distanceKm: Math.round(distanceKm * 10) / 10,
    },
    time: reading.time,
    values: reading.values,
  };
}
