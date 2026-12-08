import { unstable_cache } from "next/cache";

import { upstreamFetch } from "@/lib/http/upstream-fetch";

import {
  OPEN_METEO_CUSTOMER_BASE,
  OPEN_METEO_PUBLIC_BASE,
  WEATHER_MODEL,
} from "@/lib/weather/constants";

import {
  MODEL_GRID_CACHE_SECONDS,
  MODEL_GRID_FETCH_TIMEOUT_MS,
  MODEL_GRID_FORECAST_HOURS,
  MODEL_GRID_HOURLY_FIELDS,
  MODEL_GRID_PAST_HOURS,
} from "./constants";
import { buildModelGridCoordinates, type GridCoordinate } from "./grid";
import type { ModelGridErrorCode, ModelGridResponse } from "./types";

export class ModelGridUpstreamError extends Error {
  readonly code: ModelGridErrorCode;
  readonly httpStatus: number;

  constructor(code: ModelGridErrorCode, httpStatus: number, message?: string) {
    super(message ?? code);
    this.name = "ModelGridUpstreamError";
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

type OpenMeteoLocationPayload = {
  hourly?: {
    time?: number[];
    temperature_2m?: (number | null)[];
    weather_code?: (number | null)[];
    is_day?: (number | null)[];
  };
};

/** One batched Open-Meteo request for every grid point (multi-location). */
export function buildModelGridUrl(points: GridCoordinate[]): string {
  const apiKey = process.env.OPEN_METEO_API_KEY?.trim();
  const base = apiKey ? OPEN_METEO_CUSTOMER_BASE : OPEN_METEO_PUBLIC_BASE;
  const params = new URLSearchParams({
    latitude: points.map((point) => point.latitude.toFixed(2)).join(","),
    longitude: points.map((point) => point.longitude.toFixed(2)).join(","),
    models: WEATHER_MODEL,
    hourly: MODEL_GRID_HOURLY_FIELDS,
    forecast_hours: String(MODEL_GRID_FORECAST_HOURS),
    past_hours: String(MODEL_GRID_PAST_HOURS),
    timezone: "GMT",
    timeformat: "unixtime",
  });
  if (apiKey) {
    params.set("apikey", apiKey);
  }
  return `${base}?${params.toString()}`;
}

/**
 * Map the Open-Meteo multi-location array onto our grid. The response is in
 * request order; the snapped model coordinates are ignored so the grid stays
 * regular on the map.
 */
export function mapModelGridPayload(
  payload: unknown,
  points: GridCoordinate[],
  retrievedAt: string,
): ModelGridResponse {
  const rows: OpenMeteoLocationPayload[] = Array.isArray(payload)
    ? (payload as OpenMeteoLocationPayload[])
    : payload && typeof payload === "object"
      ? [payload as OpenMeteoLocationPayload]
      : [];
  if (rows.length !== points.length) {
    throw new ModelGridUpstreamError(
      "upstream_error",
      502,
      `Expected ${points.length} locations, got ${rows.length}`,
    );
  }
  const unixTimes = rows[0]?.hourly?.time ?? [];
  if (unixTimes.length === 0) {
    throw new ModelGridUpstreamError("upstream_error", 502, "No hourly times");
  }
  const times = unixTimes.map((seconds) => new Date(seconds * 1000).toISOString());

  return {
    variable: "temperature_2m",
    unit: "°C",
    times,
    points: points.map((point, index) => {
      const hourly = rows[index]?.hourly;
      const series = hourly?.temperature_2m ?? [];
      const codes = hourly?.weather_code ?? [];
      const day = hourly?.is_day ?? [];
      return {
        id: point.id,
        latitude: point.latitude,
        longitude: point.longitude,
        values: times.map((_, hour) => {
          const value = series[hour];
          return typeof value === "number" && Number.isFinite(value)
            ? Math.round(value * 10) / 10
            : null;
        }),
        weatherCodes: times.map((_, hour) => {
          const code = codes[hour];
          return typeof code === "number" && Number.isInteger(code) ? code : null;
        }),
        isDay: times.map((_, hour) => {
          const flag = day[hour];
          return flag === 0 || flag === 1 ? flag : null;
        }),
      };
    }),
    source: { provider: "open-meteo", model: WEATHER_MODEL, retrievedAt },
  };
}

async function fetchModelGrid(): Promise<ModelGridResponse> {
  const points = buildModelGridCoordinates();
  const url = buildModelGridUrl(points);
  const retrievedAt = new Date().toISOString();

  let response: Response;
  try {
    response = await upstreamFetch(url, {
      signal: AbortSignal.timeout(MODEL_GRID_FETCH_TIMEOUT_MS),
    });
  } catch {
    throw new ModelGridUpstreamError("upstream_error", 503, "Open-Meteo request failed");
  }
  if (!response.ok) {
    if (response.status === 429) {
      throw new ModelGridUpstreamError("rate_limited", 429);
    }
    throw new ModelGridUpstreamError("upstream_error", response.status >= 500 ? 503 : 502);
  }
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new ModelGridUpstreamError("upstream_error", 502);
  }
  return mapModelGridPayload(payload, points, retrievedAt);
}

const cachedModelGrid = unstable_cache(fetchModelGrid, ["knmi-model-grid", "v2"], {
  revalidate: MODEL_GRID_CACHE_SECONDS,
});

/** Cached grid: at most one upstream request per hour for all users. */
export async function getModelGrid(): Promise<ModelGridResponse> {
  return cachedModelGrid();
}

/** Exposed for unit tests (bypasses the Next.js data cache). */
export async function fetchModelGridForTests(): Promise<ModelGridResponse> {
  return fetchModelGrid();
}
