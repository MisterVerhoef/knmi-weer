import { unstable_cache } from "next/cache";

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
    response = await fetch(url, {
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

/** Latest observation of every Dutch KNMI station (one cached EDR /area call). */
export async function getAllStationObservations(): Promise<StationsResponse> {
  return getCachedStationsArea();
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

  const observation = await cachedObservation();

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