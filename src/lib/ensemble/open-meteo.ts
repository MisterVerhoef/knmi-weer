import { unstable_cache } from "next/cache";

import { WEATHER_TIMEZONE } from "@/lib/weather/constants";
import { WeatherUpstreamError } from "@/lib/weather/errors";
import { roundCoordinate } from "@/lib/weather/validation";

import {
  ENSEMBLE_CACHE_REVALIDATE_SECONDS,
  ENSEMBLE_CUSTOMER_BASE,
  ENSEMBLE_DAILY_PARAMS,
  ENSEMBLE_FETCH_TIMEOUT_MS,
  ENSEMBLE_FORECAST_DAYS,
  ENSEMBLE_HIGH_PERCENTILE,
  ENSEMBLE_LOW_PERCENTILE,
  ENSEMBLE_MIN_MEMBERS,
  ENSEMBLE_MODEL,
  ENSEMBLE_PUBLIC_BASE,
  PRECIPITATION_CHANCE_THRESHOLD_MM,
} from "./constants";
import {
  collectMemberValues,
  percentile,
  precipitationChancePercent,
} from "./percentiles";
import type {
  EnsembleDaySpread,
  EnsembleSpreadOk,
  EnsembleSpreadResponse,
  OpenMeteoEnsemblePayload,
} from "./types";

export function buildEnsembleUrl(latitude: number, longitude: number): string {
  const apiKey = process.env.OPEN_METEO_API_KEY?.trim();
  const base = apiKey ? ENSEMBLE_CUSTOMER_BASE : ENSEMBLE_PUBLIC_BASE;

  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    models: ENSEMBLE_MODEL,
    timezone: WEATHER_TIMEZONE,
    forecast_days: String(ENSEMBLE_FORECAST_DAYS),
    daily: ENSEMBLE_DAILY_PARAMS.join(","),
  });

  if (apiKey) {
    params.set("apikey", apiKey);
  }

  return `${base}?${params.toString()}`;
}

export function mapEnsemblePayload(
  payload: OpenMeteoEnsemblePayload,
  retrievedAt: string,
): EnsembleSpreadOk {
  const daily = payload.daily;
  const times = daily?.time;
  if (!daily || !times?.length) {
    throw new WeatherUpstreamError(
      "upstream_error",
      502,
      "Incomplete ensemble forecast",
    );
  }

  const days: EnsembleDaySpread[] = [];
  for (let i = 0; i < times.length; i++) {
    const date = times[i];
    if (!date) {
      continue;
    }
    const mins = collectMemberValues(daily, "temperature_2m_min", i);
    const maxs = collectMemberValues(daily, "temperature_2m_max", i);
    const precips = collectMemberValues(daily, "precipitation_sum", i);
    if (
      mins.length < ENSEMBLE_MIN_MEMBERS ||
      maxs.length < ENSEMBLE_MIN_MEMBERS ||
      precips.length < ENSEMBLE_MIN_MEMBERS
    ) {
      continue;
    }
    const temperatureLow = percentile(mins, ENSEMBLE_LOW_PERCENTILE);
    const temperatureHigh = percentile(maxs, ENSEMBLE_HIGH_PERCENTILE);
    const precipitationLow = percentile(precips, ENSEMBLE_LOW_PERCENTILE);
    const precipitationHigh = percentile(precips, ENSEMBLE_HIGH_PERCENTILE);
    const precipitationChance = precipitationChancePercent(
      precips,
      PRECIPITATION_CHANCE_THRESHOLD_MM,
    );
    if (
      temperatureLow == null ||
      temperatureHigh == null ||
      precipitationLow == null ||
      precipitationHigh == null ||
      precipitationChance == null
    ) {
      continue;
    }
    days.push({
      date,
      temperatureLow,
      temperatureHigh: Math.max(temperatureHigh, temperatureLow),
      precipitationChance,
      precipitationLow,
      precipitationHigh: Math.max(precipitationHigh, precipitationLow),
    });
  }

  if (days.length === 0) {
    throw new WeatherUpstreamError(
      "upstream_error",
      502,
      "Incomplete ensemble forecast",
    );
  }

  return {
    status: "ok",
    days,
    source: {
      provider: "open-meteo",
      model: ENSEMBLE_MODEL,
      retrievedAt,
    },
  };
}

async function fetchEnsembleSpread(
  latitude: number,
  longitude: number,
): Promise<EnsembleSpreadOk> {
  const url = buildEnsembleUrl(latitude, longitude);
  const retrievedAt = new Date().toISOString();

  let response: Response;
  try {
    response = await fetch(url, {
      signal: AbortSignal.timeout(ENSEMBLE_FETCH_TIMEOUT_MS),
      next: { revalidate: ENSEMBLE_CACHE_REVALIDATE_SECONDS },
    });
  } catch (error) {
    const isTimeout =
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError");
    throw new WeatherUpstreamError(
      "upstream_error",
      503,
      isTimeout ? "Ensemble request timed out" : "Ensemble request failed",
    );
  }

  if (!response.ok) {
    if (response.status === 429) {
      throw new WeatherUpstreamError("rate_limited", 429);
    }
    const httpStatus = response.status >= 500 ? 503 : 502;
    throw new WeatherUpstreamError("upstream_error", httpStatus);
  }

  let payload: OpenMeteoEnsemblePayload;
  try {
    payload = (await response.json()) as OpenMeteoEnsemblePayload;
  } catch {
    throw new WeatherUpstreamError("upstream_error", 502);
  }

  return mapEnsemblePayload(payload, retrievedAt);
}

export async function getEnsembleSpread(
  lat: number,
  lon: number,
): Promise<EnsembleSpreadOk> {
  const latitude = roundCoordinate(lat);
  const longitude = roundCoordinate(lon);

  const cached = unstable_cache(
    () => fetchEnsembleSpread(latitude, longitude),
    [
      "knmi-ensemble",
      ENSEMBLE_MODEL,
      String(ENSEMBLE_FORECAST_DAYS),
      latitude.toFixed(2),
      longitude.toFixed(2),
    ],
    { revalidate: ENSEMBLE_CACHE_REVALIDATE_SECONDS },
  );

  return cached();
}

/**
 * Same as getEnsembleSpread, but never throws: the weather forecast can
 * still be shown without a spread band.
 */
export async function getEnsembleSpreadSafe(
  lat: number,
  lon: number,
): Promise<EnsembleSpreadResponse> {
  try {
    return await getEnsembleSpread(lat, lon);
  } catch {
    return { status: "unavailable" };
  }
}

/** Exposed for unit tests (bypasses Next.js data cache). */
export async function fetchEnsembleSpreadForTests(
  lat: number,
  lon: number,
): Promise<EnsembleSpreadOk> {
  return fetchEnsembleSpread(roundCoordinate(lat), roundCoordinate(lon));
}
