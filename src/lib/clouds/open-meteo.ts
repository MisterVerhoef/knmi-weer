import { unstable_cache } from "next/cache";

import { upstreamFetch } from "@/lib/http/upstream-fetch";

import { buildModelGridCoordinates, type GridCoordinate } from "@/lib/model-grid/grid";
import {
  OPEN_METEO_CUSTOMER_BASE,
  OPEN_METEO_PUBLIC_BASE,
} from "@/lib/weather/constants";

import {
  CLOUD_BANDS,
  CLOUD_HOURLY_FIELDS,
  CLOUDS_BOUNDS,
  CLOUDS_CACHE_SECONDS,
  CLOUDS_FETCH_TIMEOUT_MS,
  CLOUDS_FORECAST_HOURS,
  CLOUDS_MODEL,
  CLOUDS_STEP_LAT,
  CLOUDS_STEP_LON,
  type CloudBandId,
} from "./constants";
import type {
  CloudPoint,
  CloudPointSeries,
  CloudsErrorCode,
  CloudsResponse,
} from "./types";

export class CloudsUpstreamError extends Error {
  readonly code: CloudsErrorCode;
  readonly httpStatus: number;

  constructor(code: CloudsErrorCode, httpStatus: number, message?: string) {
    super(message ?? code);
    this.name = "CloudsUpstreamError";
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

type OpenMeteoHourly = Record<string, (number | null)[] | number[] | undefined>;

type OpenMeteoLocationPayload = {
  hourly?: OpenMeteoHourly;
};

export function buildCloudsGridCoordinates(): GridCoordinate[] {
  return buildModelGridCoordinates(CLOUDS_BOUNDS, CLOUDS_STEP_LAT, CLOUDS_STEP_LON);
}

export function buildCloudsUrl(points: GridCoordinate[]): string {
  const apiKey = process.env.OPEN_METEO_API_KEY?.trim();
  const base = apiKey ? OPEN_METEO_CUSTOMER_BASE : OPEN_METEO_PUBLIC_BASE;
  const params = new URLSearchParams({
    latitude: points.map((point) => point.latitude.toFixed(2)).join(","),
    longitude: points.map((point) => point.longitude.toFixed(2)).join(","),
    models: CLOUDS_MODEL,
    hourly: CLOUD_HOURLY_FIELDS,
    forecast_hours: String(CLOUDS_FORECAST_HOURS),
    timezone: "GMT",
    timeformat: "unixtime",
  });
  if (apiKey) {
    params.set("apikey", apiKey);
  }
  return `${base}?${params.toString()}`;
}

function asNumberList(value: unknown): (number | null)[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.map((item) =>
    typeof item === "number" && Number.isFinite(item) ? item : null,
  );
}

function seriesForField(
  hourly: OpenMeteoHourly | undefined,
  field: string,
  hourCount: number,
): CloudPointSeries {
  const values = asNumberList(hourly?.[field]);
  return {
    coverPct: Array.from({ length: hourCount }, (_, hour) => {
      const value = values[hour];
      return value === null || value === undefined ? null : Math.round(value);
    }),
  };
}

export function mapCloudsPayload(
  payload: unknown,
  points: GridCoordinate[],
  retrievedAt: string,
): CloudsResponse {
  const rows: OpenMeteoLocationPayload[] = Array.isArray(payload)
    ? (payload as OpenMeteoLocationPayload[])
    : payload && typeof payload === "object"
      ? [payload as OpenMeteoLocationPayload]
      : [];
  if (rows.length !== points.length) {
    throw new CloudsUpstreamError(
      "upstream_error",
      502,
      `Expected ${points.length} locations, got ${rows.length}`,
    );
  }

  const unixTimes = (rows[0]?.hourly?.time ?? []) as number[];
  if (unixTimes.length === 0) {
    throw new CloudsUpstreamError("upstream_error", 502, "No hourly times");
  }
  const times = unixTimes.map((seconds) => new Date(seconds * 1000).toISOString());

  const mapped: CloudPoint[] = points.map((point, index) => {
    const hourly = rows[index]?.hourly;
    const bands = {} as Record<CloudBandId, CloudPointSeries>;
    for (const band of CLOUD_BANDS) {
      bands[band.id] = seriesForField(hourly, band.field, times.length);
    }
    return {
      id: point.id,
      latitude: point.latitude,
      longitude: point.longitude,
      bands,
    };
  });

  return {
    times,
    bands: CLOUD_BANDS.map((band) => ({
      id: band.id,
      heightM: band.heightM,
      shortLabel: band.shortLabel,
      longLabel: band.longLabel,
    })),
    points: mapped,
    source: {
      provider: "open-meteo",
      model: CLOUDS_MODEL,
      retrievedAt,
    },
  };
}

async function fetchCloudsUpstream(points: GridCoordinate[]): Promise<unknown> {
  const url = buildCloudsUrl(points);
  let response: Response;
  try {
    response = await upstreamFetch(url, {
      signal: AbortSignal.timeout(CLOUDS_FETCH_TIMEOUT_MS),
    });
  } catch {
    throw new CloudsUpstreamError("upstream_error", 503, "Open-Meteo request failed");
  }
  if (!response.ok) {
    if (response.status === 429) {
      throw new CloudsUpstreamError("rate_limited", 429);
    }
    throw new CloudsUpstreamError("upstream_error", response.status >= 500 ? 503 : 502);
  }
  try {
    return await response.json();
  } catch {
    throw new CloudsUpstreamError("upstream_error", 502);
  }
}

async function fetchClouds(): Promise<CloudsResponse> {
  const points = buildCloudsGridCoordinates();
  const retrievedAt = new Date().toISOString();
  const payload = await fetchCloudsUpstream(points);
  return mapCloudsPayload(payload, points, retrievedAt);
}

export const getClouds = unstable_cache(fetchClouds, ["knmi-clouds", "v1"], {
  revalidate: CLOUDS_CACHE_SECONDS,
});
