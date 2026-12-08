import { unstable_cache } from "next/cache";

import { upstreamFetch } from "@/lib/http/upstream-fetch";

import { buildModelGridCoordinates, type GridCoordinate } from "@/lib/model-grid/grid";
import {
  OPEN_METEO_CUSTOMER_BASE,
  OPEN_METEO_PUBLIC_BASE,
} from "@/lib/weather/constants";

import {
  ATMOSPHERE_BOUNDS,
  ATMOSPHERE_CACHE_SECONDS,
  ATMOSPHERE_FETCH_TIMEOUT_MS,
  ATMOSPHERE_FORECAST_HOURS,
  ATMOSPHERE_HEIGHT_LEVELS,
  ATMOSPHERE_LEVELS,
  ATMOSPHERE_PRESSURE_LEVELS,
  ATMOSPHERE_STEP_LAT,
  ATMOSPHERE_STEP_LON,
  EUROPE_ATMOSPHERE_MODEL,
  NL_ATMOSPHERE_MODEL,
  atmosphereFieldPrefix,
  atmosphereHourlyFields,
  type AtmosphereLevel,
} from "./constants";
import type {
  AtmosphereErrorCode,
  AtmospherePoint,
  AtmospherePointSeries,
  AtmosphereResponse,
} from "./types";

export class AtmosphereUpstreamError extends Error {
  readonly code: AtmosphereErrorCode;
  readonly httpStatus: number;

  constructor(code: AtmosphereErrorCode, httpStatus: number, message?: string) {
    super(message ?? code);
    this.name = "AtmosphereUpstreamError";
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

type OpenMeteoHourly = Record<string, (number | null)[] | number[] | undefined>;

type OpenMeteoLocationPayload = {
  hourly?: OpenMeteoHourly;
};

export function buildAtmosphereGridCoordinates(): GridCoordinate[] {
  return buildModelGridCoordinates(
    ATMOSPHERE_BOUNDS,
    ATMOSPHERE_STEP_LAT,
    ATMOSPHERE_STEP_LON,
  );
}

export function buildAtmosphereUrl(
  points: GridCoordinate[],
  model: AtmosphereLevel["model"],
): string {
  const apiKey = process.env.OPEN_METEO_API_KEY?.trim();
  const base = apiKey ? OPEN_METEO_CUSTOMER_BASE : OPEN_METEO_PUBLIC_BASE;
  const params = new URLSearchParams({
    latitude: points.map((point) => point.latitude.toFixed(2)).join(","),
    longitude: points.map((point) => point.longitude.toFixed(2)).join(","),
    models: model,
    hourly: atmosphereHourlyFields(model),
    forecast_hours: String(ATMOSPHERE_FORECAST_HOURS),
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

function seriesForLevel(
  hourly: OpenMeteoHourly | undefined,
  level: AtmosphereLevel,
  hourCount: number,
): AtmospherePointSeries {
  const prefix = atmosphereFieldPrefix(level);
  const temperature = asNumberList(hourly?.[`temperature_${prefix}`]);
  const windSpeed = asNumberList(hourly?.[`wind_speed_${prefix}`]);
  const windDirection = asNumberList(hourly?.[`wind_direction_${prefix}`]);
  const pad = (list: (number | null)[]) =>
    Array.from({ length: hourCount }, (_, hour) => list[hour] ?? null);
  return {
    temperatureC: pad(temperature).map((value) =>
      value === null ? null : Math.round(value * 10) / 10,
    ),
    windSpeedKmh: pad(windSpeed).map((value) =>
      value === null ? null : Math.round(value * 10) / 10,
    ),
    windDirectionDeg: pad(windDirection).map((value) =>
      value === null ? null : Math.round(value),
    ),
  };
}

export function mapAtmospherePayload(
  nlPayload: unknown,
  europePayload: unknown,
  points: GridCoordinate[],
  retrievedAt: string,
): AtmosphereResponse {
  const toRows = (payload: unknown): OpenMeteoLocationPayload[] =>
    Array.isArray(payload)
      ? (payload as OpenMeteoLocationPayload[])
      : payload && typeof payload === "object"
        ? [payload as OpenMeteoLocationPayload]
        : [];

  const nlRows = toRows(nlPayload);
  const europeRows = toRows(europePayload);
  if (nlRows.length !== points.length) {
    throw new AtmosphereUpstreamError(
      "upstream_error",
      502,
      `Expected ${points.length} NL locations, got ${nlRows.length}`,
    );
  }
  if (europeRows.length !== points.length) {
    throw new AtmosphereUpstreamError(
      "upstream_error",
      502,
      `Expected ${points.length} Europe locations, got ${europeRows.length}`,
    );
  }

  const unixTimes = (nlRows[0]?.hourly?.time ?? europeRows[0]?.hourly?.time ?? []) as number[];
  if (unixTimes.length === 0) {
    throw new AtmosphereUpstreamError("upstream_error", 502, "No hourly times");
  }
  const times = unixTimes.map((seconds) => new Date(seconds * 1000).toISOString());

  const mapped: AtmospherePoint[] = points.map((point, index) => {
    const levels: Record<string, AtmospherePointSeries> = {};
    for (const level of ATMOSPHERE_HEIGHT_LEVELS) {
      levels[level.id] = seriesForLevel(nlRows[index]?.hourly, level, times.length);
    }
    for (const level of ATMOSPHERE_PRESSURE_LEVELS) {
      levels[level.id] = seriesForLevel(europeRows[index]?.hourly, level, times.length);
    }
    return {
      id: point.id,
      latitude: point.latitude,
      longitude: point.longitude,
      levels,
    };
  });

  return {
    times,
    levels: ATMOSPHERE_LEVELS.map((level) => ({
      id: level.id,
      kind: level.kind,
      model: level.model,
      resolutionKm: level.resolutionKm,
      heightM: level.heightM,
      shortLabel: level.shortLabel,
      domainLabel: level.domainLabel,
      ...(level.kind === "pressure" ? { pressureHpa: level.pressureHpa } : {}),
    })),
    points: mapped,
    source: {
      provider: "open-meteo",
      models: [NL_ATMOSPHERE_MODEL, EUROPE_ATMOSPHERE_MODEL],
      retrievedAt,
    },
  };
}

async function fetchAtmosphereModel(
  points: GridCoordinate[],
  model: AtmosphereLevel["model"],
): Promise<unknown> {
  const url = buildAtmosphereUrl(points, model);
  let response: Response;
  try {
    response = await upstreamFetch(url, {
      signal: AbortSignal.timeout(ATMOSPHERE_FETCH_TIMEOUT_MS),
    });
  } catch {
    throw new AtmosphereUpstreamError("upstream_error", 503, "Open-Meteo request failed");
  }
  if (!response.ok) {
    if (response.status === 429) {
      throw new AtmosphereUpstreamError("rate_limited", 429);
    }
    throw new AtmosphereUpstreamError("upstream_error", response.status >= 500 ? 503 : 502);
  }
  try {
    return await response.json();
  } catch {
    throw new AtmosphereUpstreamError("upstream_error", 502);
  }
}

async function fetchAtmosphere(): Promise<AtmosphereResponse> {
  const points = buildAtmosphereGridCoordinates();
  const retrievedAt = new Date().toISOString();
  const [nlPayload, europePayload] = await Promise.all([
    fetchAtmosphereModel(points, NL_ATMOSPHERE_MODEL),
    fetchAtmosphereModel(points, EUROPE_ATMOSPHERE_MODEL),
  ]);
  return mapAtmospherePayload(nlPayload, europePayload, points, retrievedAt);
}

const cachedAtmosphere = unstable_cache(fetchAtmosphere, ["knmi-atmosphere", "v1"], {
  revalidate: ATMOSPHERE_CACHE_SECONDS,
});

/** Cached layers: at most one pair of upstream requests per hour for all users. */
export async function getAtmosphere(): Promise<AtmosphereResponse> {
  return cachedAtmosphere();
}

/** Exposed for unit tests (bypasses the Next.js data cache). */
export async function fetchAtmosphereForTests(): Promise<AtmosphereResponse> {
  return fetchAtmosphere();
}
