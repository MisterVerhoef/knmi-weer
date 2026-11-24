import { unstable_cache } from "next/cache";

import {
  CACHE_REVALIDATE_SECONDS,
  CURRENT_PARAMS,
  FETCH_TIMEOUT_MS,
  HOURLY_FORECAST_HOURS,
  HOURLY_PARAMS,
  OPEN_METEO_CUSTOMER_BASE,
  OPEN_METEO_PUBLIC_BASE,
  WEATHER_MODEL,
  WEATHER_TIMEZONE,
} from "./constants";
import { WeatherUpstreamError } from "./errors";
import type {
  OpenMeteoForecastPayload,
  WeatherConditions,
  WeatherForecastResponse,
} from "./types";
import { resolveWeatherCode } from "./weather-code";

/** `isDay` only when Open-Meteo sent a valid is_day (0/1). */
function dayFlag(value: number | null | undefined): { isDay?: boolean } {
  return value === 0 || value === 1 ? { isDay: value === 1 } : {};
}
import { roundCoordinate } from "./validation";

function requireNumber(value: number | null | undefined, field: string): number {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    throw new WeatherUpstreamError(
      "upstream_error",
      502,
      `Missing or invalid upstream field: ${field}`,
    );
  }
  return value;
}

function requireString(value: string | undefined, field: string): string {
  if (!value) {
    throw new WeatherUpstreamError(
      "upstream_error",
      502,
      `Missing upstream field: ${field}`,
    );
  }
  return value;
}

export function buildOpenMeteoUrl(latitude: number, longitude: number): string {
  const apiKey = process.env.OPEN_METEO_API_KEY?.trim();
  const base = apiKey ? OPEN_METEO_CUSTOMER_BASE : OPEN_METEO_PUBLIC_BASE;

  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    models: WEATHER_MODEL,
    timezone: WEATHER_TIMEZONE,
    forecast_hours: String(HOURLY_FORECAST_HOURS),
    current: CURRENT_PARAMS.join(","),
    hourly: HOURLY_PARAMS.join(","),
  });

  if (apiKey) {
    params.set("apikey", apiKey);
  }

  return `${base}?${params.toString()}`;
}

export function mapOpenMeteoPayload(
  payload: OpenMeteoForecastPayload,
  latitude: number,
  longitude: number,
  retrievedAt: string,
): WeatherForecastResponse {
  const current = payload.current;
  const hourly = payload.hourly;

  if (!current || !hourly?.time?.length) {
    throw new WeatherUpstreamError("upstream_error", 502, "Incomplete forecast");
  }

  const sliceCount = Math.min(HOURLY_FORECAST_HOURS, hourly.time.length);

  const hourlyRows: WeatherConditions[] = [];
  for (let i = 0; i < sliceCount; i++) {
    const precipitation = requireNumber(
      hourly.precipitation?.[i],
      "precipitation",
    );
    const cloudCover = requireNumber(hourly.cloud_cover?.[i], "cloud_cover");
    hourlyRows.push({
      time: requireString(hourly.time[i], `hourly.time[${i}]`),
      temperature2m: requireNumber(hourly.temperature_2m?.[i], "temperature_2m"),
      precipitation,
      windSpeed10m: requireNumber(hourly.wind_speed_10m?.[i], "wind_speed_10m"),
      windDirection10m: requireNumber(
        hourly.wind_direction_10m?.[i],
        "wind_direction_10m",
      ),
      cloudCover,
      weatherCode: resolveWeatherCode(
        hourly.weather_code?.[i] ?? undefined,
        precipitation,
        cloudCover,
      ),
      ...dayFlag(hourly.is_day?.[i]),
    });
  }

  const currentPrecipitation = requireNumber(
    current.precipitation,
    "precipitation",
  );
  const currentCloudCover = requireNumber(current.cloud_cover, "cloud_cover");

  return {
    location: {
      latitude: payload.latitude ?? latitude,
      longitude: payload.longitude ?? longitude,
      timezone: WEATHER_TIMEZONE,
    },
    current: {
      time: requireString(current.time, "current.time"),
      temperature2m: requireNumber(current.temperature_2m, "temperature_2m"),
      precipitation: currentPrecipitation,
      windSpeed10m: requireNumber(current.wind_speed_10m, "wind_speed_10m"),
      windDirection10m: requireNumber(
        current.wind_direction_10m,
        "wind_direction_10m",
      ),
      cloudCover: currentCloudCover,
      weatherCode: resolveWeatherCode(
        current.weather_code,
        currentPrecipitation,
        currentCloudCover,
      ),
      ...dayFlag(current.is_day),
    },
    hourly: hourlyRows,
    source: {
      provider: "open-meteo",
      model: WEATHER_MODEL,
      retrievedAt,
    },
  };
}

async function fetchOpenMeteoForecast(
  latitude: number,
  longitude: number,
): Promise<WeatherForecastResponse> {
  const url = buildOpenMeteoUrl(latitude, longitude);
  const retrievedAt = new Date().toISOString();

  let response: Response;
  try {
    response = await fetch(url, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      next: { revalidate: CACHE_REVALIDATE_SECONDS },
    });
  } catch (error) {
    const isTimeout =
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError");
    throw new WeatherUpstreamError(
      "upstream_error",
      503,
      isTimeout ? "Open-Meteo request timed out" : "Open-Meteo request failed",
    );
  }

  if (!response.ok) {
    if (response.status === 429) {
      throw new WeatherUpstreamError("rate_limited", 429);
    }
    const httpStatus = response.status >= 500 ? 503 : 502;
    throw new WeatherUpstreamError("upstream_error", httpStatus);
  }

  let payload: OpenMeteoForecastPayload;
  try {
    payload = (await response.json()) as OpenMeteoForecastPayload;
  } catch {
    throw new WeatherUpstreamError("upstream_error", 502);
  }

  return mapOpenMeteoPayload(payload, latitude, longitude, retrievedAt);
}

export async function getWeatherForecast(
  lat: number,
  lon: number,
): Promise<WeatherForecastResponse> {
  const latitude = roundCoordinate(lat);
  const longitude = roundCoordinate(lon);

  const cached = unstable_cache(
    () => fetchOpenMeteoForecast(latitude, longitude),
    [
      "knmi-weather",
      WEATHER_MODEL,
      latitude.toFixed(2),
      longitude.toFixed(2),
    ],
    { revalidate: CACHE_REVALIDATE_SECONDS },
  );

  return cached();
}

/** Exposed for unit tests (bypasses Next.js data cache). */
export async function fetchWeatherForecastForTests(
  lat: number,
  lon: number,
): Promise<WeatherForecastResponse> {
  return fetchOpenMeteoForecast(roundCoordinate(lat), roundCoordinate(lon));
}