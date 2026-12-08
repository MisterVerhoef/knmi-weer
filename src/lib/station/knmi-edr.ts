import { unstable_cache } from "next/cache";

import { upstreamFetch } from "@/lib/http/upstream-fetch";

import {
  KNMI_EDR_BASE,
  STATION_COLLECTION,
  STATION_FETCH_TIMEOUT_MS,
  STATION_LIST_CACHE_SECONDS,
  STATION_OBSERVATION_CACHE_SECONDS,
  STATIONS_AREA_CACHE_SECONDS,
  STATIONS_AREA_POLYGON_WKT,
  STATION_PARAMETERS,
} from "./constants";
import { StationUpstreamError } from "./errors";
import { findNearestStation } from "./haversine";
import {
  buildAreaDatetimeRange,
  buildObservationDatetimeRange,
  parseStationCoverage,
  parseStationLocations,
  parseStationsArea,
} from "./parse";
import type {
  CoverageCollectionPayload,
  CoverageJson,
  KnmiLocationsPayload,
  StationObservationResponse,
  StationsResponse,
} from "./types";
import { roundCoordinate } from "@/lib/weather/validation";

function requireApiKey(): string {
  const key = process.env.KNMI_API_KEY?.trim();
  if (!key) {
    throw new StationUpstreamError("station_unavailable", 503);
  }
  return key;
}

async function fetchKnmiEdr(
  path: string,
  searchParams?: Record<string, string>,
): Promise<unknown> {
  const apiKey = requireApiKey();
  const url = new URL(`${KNMI_EDR_BASE}${path}`);
  if (searchParams) {
    for (const [key, value] of Object.entries(searchParams)) {
      url.searchParams.set(key, value);
    }
  }

  let response: Response;
  try {
    response = await upstreamFetch(url, {
      headers: { Authorization: apiKey },
      signal: AbortSignal.timeout(STATION_FETCH_TIMEOUT_MS),
    });
  } catch (error) {
    const isTimeout =
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError");
    throw new StationUpstreamError(
      "upstream_error",
      503,
      isTimeout ? "KNMI EDR request timed out" : "KNMI EDR request failed",
    );
  }

  if (!response.ok) {
    if (response.status === 429) {
      throw new StationUpstreamError("rate_limited", 429);
    }
    const httpStatus = response.status >= 500 ? 503 : 502;
    throw new StationUpstreamError("upstream_error", httpStatus);
  }

  try {
    return await response.json();
  } catch {
    throw new StationUpstreamError("upstream_error", 502);
  }
}

async function fetchStationList(): Promise<
  ReturnType<typeof parseStationLocations>
> {
  const payload = (await fetchKnmiEdr(
    `/collections/${STATION_COLLECTION}/locations`,
  )) as KnmiLocationsPayload;
  return parseStationLocations(payload);
}

const getCachedStationList = unstable_cache(
  fetchStationList,
  ["knmi-edr-station-list", STATION_COLLECTION],
  { revalidate: STATION_LIST_CACHE_SECONDS },
);

async function fetchAllStationObservations(): Promise<StationsResponse> {
  const stationList = await getCachedStationList();

  // Single /area request for all stations; the datetime range is computed here
  // so the cache key stays stable.
  const payload = (await fetchKnmiEdr(
    `/collections/${STATION_COLLECTION}/area`,
    {
      coords: STATIONS_AREA_POLYGON_WKT,
      datetime: buildAreaDatetimeRange(),
      "parameter-name": STATION_PARAMETERS.join(","),
      f: "CoverageJSON",
    },
  )) as CoverageCollectionPayload;

  const stations = parseStationsArea(payload, stationList);

  let observationTime: string | null = null;
  for (const station of stations) {
    if (observationTime === null || station.observation.time > observationTime) {
      observationTime = station.observation.time;
    }
  }

  return {
    stations,
    source: {
      provider: "knmi-edr",
      collection: STATION_COLLECTION,
      retrievedAt: new Date().toISOString(),
      observationTime,
    },
  };
}

const getCachedStationsArea = unstable_cache(
  fetchAllStationObservations,
  ["knmi-edr-stations-area", STATION_COLLECTION],
  { revalidate: STATIONS_AREA_CACHE_SECONDS },
);

/**
 * Older than this, a cached observation is not served: Next's data cache is
 * stale-while-revalidate, so after a quiet period the first visitor got the
 * measurement of the previous visit (hours old) while the refresh ran in
 * the background.
 */
export const STATION_OBSERVATION_MAX_AGE_MS = 60 * 60 * 1000;

/** At most one live (cache-bypassing) fetch per key per this interval. */
const LIVE_REFETCH_THROTTLE_MS = 2 * 60 * 1000;
const lastLiveFetchMs = new Map<string, number>();

/**
 * May this instance bypass the cache for `key` now? Protects the EDR quota
 * when a station simply has no recent data (every request would refetch).
 */
export function claimLiveRefetch(key: string, nowMs = Date.now()): boolean {
  const last = lastLiveFetchMs.get(key) ?? 0;
  if (nowMs - last < LIVE_REFETCH_THROTTLE_MS) {
    return false;
  }
  lastLiveFetchMs.set(key, nowMs);
  return true;
}

/** True when an observation time is missing, unreadable or over an hour old. */
export function observationIsTooOld(time: string | null | undefined, nowMs = Date.now()): boolean {
  const ms = time ? Date.parse(time) : Number.NaN;
  return !Number.isFinite(ms) || nowMs - ms > STATION_OBSERVATION_MAX_AGE_MS;
}

/** Latest observation of every Dutch KNMI station (one cached EDR /area call). */
export async function getAllStationObservations(): Promise<StationsResponse> {
  const cached = await getCachedStationsArea();
  if (!observationIsTooOld(cached.source.observationTime) || !claimLiveRefetch("area")) {
    return cached;
  }
  // Stale cache entry: fetch live (the data cache refreshes in the background).
  try {
    return await fetchAllStationObservations();
  } catch {
    return cached;
  }
}

/** Bypass Next.js data cache for unit tests. */
export async function getAllStationObservationsForTests(): Promise<StationsResponse> {
  return fetchAllStationObservations();
}

async function fetchLatestObservation(
  stationId: string,
): Promise<ReturnType<typeof parseStationCoverage>> {
  const payload = (await fetchKnmiEdr(
    `/collections/${STATION_COLLECTION}/locations/${encodeURIComponent(stationId)}`,
    {
      datetime: buildObservationDatetimeRange(),
      "parameter-name": STATION_PARAMETERS.join(","),
    },
  )) as CoverageJson;

  return parseStationCoverage(payload);
}

export async function getStationObservation(
  lat: number,
  lon: number,
): Promise<StationObservationResponse> {
  const latitude = roundCoordinate(lat);
  const longitude = roundCoordinate(lon);
  const retrievedAt = new Date().toISOString();

  const stations = await getCachedStationList();
  const { station, distanceKm } = findNearestStation(latitude, longitude, stations);

  const cachedObservation = unstable_cache(
    () => fetchLatestObservation(station.id),
    [
      "knmi-edr-observation",
      STATION_COLLECTION,
      station.id,
    ],
    { revalidate: STATION_OBSERVATION_CACHE_SECONDS },
  );

  let observation = await cachedObservation();
  if (observationIsTooOld(observation.time) && claimLiveRefetch(`station:${station.id}`)) {
    try {
      observation = await fetchLatestObservation(station.id);
    } catch {
      // Keep the cached (older) measurement rather than failing.
    }
  }

  return {
    station: {
      id: station.id,
      name: station.name,
      latitude: station.latitude,
      longitude: station.longitude,
      distanceKm: Math.round(distanceKm * 10) / 10,
    },
    observation,
    source: {
      provider: "knmi-edr",
      collection: STATION_COLLECTION,
      retrievedAt,
    },
  };
}

/** Bypass Next.js data cache for unit tests. */
export async function getStationObservationForTests(
  lat: number,
  lon: number,
): Promise<StationObservationResponse> {
  const latitude = roundCoordinate(lat);
  const longitude = roundCoordinate(lon);
  const retrievedAt = new Date().toISOString();

  const stations = await fetchStationList();
  const { station, distanceKm } = findNearestStation(latitude, longitude, stations);
  const observation = await fetchLatestObservation(station.id);

  return {
    station: {
      id: station.id,
      name: station.name,
      latitude: station.latitude,
      longitude: station.longitude,
      distanceKm: Math.round(distanceKm * 10) / 10,
    },
    observation,
    source: {
      provider: "knmi-edr",
      collection: STATION_COLLECTION,
      retrievedAt,
    },
  };
}