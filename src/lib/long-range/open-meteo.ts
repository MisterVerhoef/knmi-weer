import { unstable_cache } from "next/cache";

import { roundCoordinate } from "@/lib/weather/validation";
import { resolveWeatherCode } from "@/lib/weather/weather-code";

import {
  LONG_RANGE_CACHE_SECONDS,
  LONG_RANGE_DAILY_PARAMS,
  LONG_RANGE_FETCH_TIMEOUT_MS,
  LONG_RANGE_FIRST_DAY,
  LONG_RANGE_FORECAST_DAYS,
  LONG_RANGE_LAST_DAY,
  LONG_RANGE_MODEL,
  LONG_RANGE_TIMEZONE,
  OPEN_METEO_LONG_RANGE_CUSTOMER_BASE,
  OPEN_METEO_LONG_RANGE_PUBLIC_BASE,
} from "./constants";
import type {
  LongRangeDay,
  LongRangeResponse,
  OpenMeteoDailyPayload,
} from "./types";

function requireNumber(value: number | null | undefined, field: string): number {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    throw new Error(`Missing or invalid upstream field: ${field}`);
  }
  return value;
}

function requireDate(value: string | undefined, field: string): string {
  if (!value || !/^\d{4}-\d{2}-\d{2}/.test(value)) {
    throw new Error(`Missing or invalid upstream field: ${field}`);
  }
  return value.slice(0, 10);
}

export function buildLongRangeOpenMeteoUrl(
  latitude: number,
  longitude: number,
): string {
  const apiKey = process.env.OPEN_METEO_API_KEY?.trim();
  const base = apiKey
    ? OPEN_METEO_LONG_RANGE_CUSTOMER_BASE
    : OPEN_METEO_LONG_RANGE_PUBLIC_BASE;

  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    models: LONG_RANGE_MODEL,
    timezone: LONG_RANGE_TIMEZONE,
    forecast_days: String(LONG_RANGE_FORECAST_DAYS),
    daily: LONG_RANGE_DAILY_PARAMS.join(","),
    wind_speed_unit: "kmh",
  });

  if (apiKey) {
    params.set("apikey", apiKey);
  }

  return `${base}?${params.toString()}`;
}

export function mapLongRangePayload(
  payload: OpenMeteoDailyPayload,
  latitude: number,
  longitude: number,
  retrievedAt: string,
): LongRangeResponse {
  const daily = payload.daily;
  const times = daily?.time;
  if (!daily || !times?.length) {
    throw new Error("Incomplete long-range forecast");
  }

  const start = LONG_RANGE_FIRST_DAY - 1;
  const end = Math.min(LONG_RANGE_LAST_DAY, times.length);
  const days: LongRangeDay[] = [];

  for (let i = start; i < end; i += 1) {
    const date = requireDate(times[i], `daily.time[${i}]`);
    const precipitationSum = requireNumber(
      daily.precipitation_sum?.[i],
      "precipitation_sum",
    );
    days.push({
      date,
      temperatureMin: requireNumber(
        daily.temperature_2m_min?.[i],
        "temperature_2m_min",
      ),
      temperatureMax: requireNumber(
        daily.temperature_2m_max?.[i],
        "temperature_2m_max",
      ),
      precipitationSum,
      windSpeedMax: requireNumber(
        daily.wind_speed_10m_max?.[i],
        "wind_speed_10m_max",
      ),
      windDirectionDominant: requireNumber(
        daily.wind_direction_10m_dominant?.[i],
        "wind_direction_10m_dominant",
      ),
      weatherCode: resolveWeatherCode(
        daily.weather_code?.[i] ?? undefined,
        precipitationSum,
        50,
      ),
    });
  }

  return {
    status: "ok",
    location: {
      latitude: payload.latitude ?? latitude,
      longitude: payload.longitude ?? longitude,
      timezone: LONG_RANGE_TIMEZONE,
    },
    days,
    source: {
      provider: "open-meteo",
      model: LONG_RANGE_MODEL,
      retrievedAt,
    },
  };
}

export function unavailableLongRangeResponse(retrievedAt: string): LongRangeResponse {
  return {
    status: "unavailable",
    location: null,
    days: [],
    source: {
      provider: "open-meteo",
      model: LONG_RANGE_MODEL,
      retrievedAt,
    },
  };
}

async function fetchLongRangeForecast(
  latitude: number,
  longitude: number,
): Promise<LongRangeResponse> {
  const url = buildLongRangeOpenMeteoUrl(latitude, longitude);
  const retrievedAt = new Date().toISOString();

  let response: Response;
  try {
    response = await fetch(url, {
      signal: AbortSignal.timeout(LONG_RANGE_FETCH_TIMEOUT_MS),
      next: { revalidate: LONG_RANGE_CACHE_SECONDS },
    });
  } catch {
    return unavailableLongRangeResponse(retrievedAt);
  }

  if (!response.ok) {
    return unavailableLongRangeResponse(retrievedAt);
  }

  let payload: OpenMeteoDailyPayload;
  try {
    payload = (await response.json()) as OpenMeteoDailyPayload;
  } catch {
    return unavailableLongRangeResponse(retrievedAt);
  }

  try {
    return mapLongRangePayload(payload, latitude, longitude, retrievedAt);
  } catch {
    return unavailableLongRangeResponse(retrievedAt);
  }
}

export async function getLongRangeForecast(
  lat: number,
  lon: number,
): Promise<LongRangeResponse> {
  const latitude = roundCoordinate(lat);
  const longitude = roundCoordinate(lon);

  const cached = unstable_cache(
    () => fetchLongRangeForecast(latitude, longitude),
    [
      "knmi-long-range",
      LONG_RANGE_MODEL,
      latitude.toFixed(2),
      longitude.toFixed(2),
    ],
    { revalidate: LONG_RANGE_CACHE_SECONDS },
  );

  return cached();
}

/** Exposed for unit tests (bypasses Next.js data cache). */
export async function fetchLongRangeForecastForTests(
  lat: number,
  lon: number,
): Promise<LongRangeResponse> {
  return fetchLongRangeForecast(roundCoordinate(lat), roundCoordinate(lon));
}
