import { unstable_cache } from "next/cache";

import {
  CACHE_REVALIDATE_SECONDS,
  CURRENT_PARAMS,
  DAILY_PARAMS,
  FETCH_TIMEOUT_MS,
  FORECAST_DAYS,
  FORECAST_MODEL,
  HOURLY_PARAMS,
  OPEN_METEO_CUSTOMER_BASE,
  OPEN_METEO_PUBLIC_BASE,
  WEATHER_TIMEZONE,
} from "./constants";
import { WeatherUpstreamError } from "./errors";
import { modelSwitchAtFromCurrent } from "./seamless";
import type {
  DailyForecast,
  OpenMeteoForecastPayload,
  WeatherConditions,
  WeatherForecastResponse,
} from "./types";
import { resolveDailyWeatherCode, resolveWeatherCode } from "./weather-code";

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
    models: FORECAST_MODEL,
    timezone: WEATHER_TIMEZONE,
    forecast_days: String(FORECAST_DAYS),
    wind_speed_unit: "kmh",
    current: CURRENT_PARAMS.join(","),
    hourly: HOURLY_PARAMS.join(","),
    daily: DAILY_PARAMS.join(","),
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

  const hourlyRows: WeatherConditions[] = [];
  for (let i = 0; i < hourly.time.length; i++) {
    const temperature = hourly.temperature_2m?.[i];
    const precipitationRaw = hourly.precipitation?.[i];
    const windSpeed = hourly.wind_speed_10m?.[i];
    const windDirection = hourly.wind_direction_10m?.[i];
    const cloudCoverRaw = hourly.cloud_cover?.[i];
    if (
      temperature == null ||
      precipitationRaw == null ||
      windSpeed == null ||
      windDirection == null ||
      cloudCoverRaw == null
    ) {
      continue;
    }
    const precipitation = requireNumber(precipitationRaw, "precipitation");
    const cloudCover = requireNumber(cloudCoverRaw, "cloud_cover");
    hourlyRows.push({
      time: requireString(hourly.time[i], `hourly.time[${i}]`),
      temperature2m: temperature,
      precipitation,
      windSpeed10m: windSpeed,
      windDirection10m: windDirection,
      cloudCover,
      weatherCode: resolveWeatherCode(
        hourly.weather_code?.[i] ?? undefined,
        precipitation,
        cloudCover,
      ),
      ...dayFlag(hourly.is_day?.[i]),
    });
  }

  if (hourlyRows.length === 0) {
    throw new WeatherUpstreamError("upstream_error", 502, "Incomplete forecast");
  }

  const dailyRows: DailyForecast[] = [];
  const daily = payload.daily;
  if (daily?.time?.length) {
    for (let i = 0; i < daily.time.length; i++) {
      const temperatureMax = daily.temperature_2m_max?.[i];
      const temperatureMin = daily.temperature_2m_min?.[i];
      const precipitationSum = daily.precipitation_sum?.[i];
      const windSpeedMax = daily.wind_speed_10m_max?.[i];
      const windDirectionDominant = daily.wind_direction_10m_dominant?.[i];
      if (
        temperatureMax == null ||
        temperatureMin == null ||
        precipitationSum == null ||
        windSpeedMax == null ||
        windDirectionDominant == null
      ) {
        continue;
      }
      dailyRows.push({
        date: requireString(daily.time[i], `daily.time[${i}]`),
        temperatureMin,
        temperatureMax,
        precipitationSum,
        windSpeedMax,
        windDirectionDominant,
        weatherCode: resolveDailyWeatherCode(
          daily.weather_code?.[i],
          precipitationSum,
        ),
      });
    }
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
    daily: dailyRows,
    modelSwitchAt: modelSwitchAtFromCurrent(requireString(current.time, "current.time")),
    source: {
      provider: "open-meteo",
      model: FORECAST_MODEL,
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
      FORECAST_MODEL,
      "15d",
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