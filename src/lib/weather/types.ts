import type { EnsembleSpreadResponse } from "@/lib/ensemble/types";
import type { FORECAST_MODEL, WEATHER_TIMEZONE } from "./constants";

export type WeatherErrorCode =
  | "invalid_params"
  | "out_of_domain"
  | "upstream_error"
  | "rate_limited";

export type WeatherErrorBody = {
  error: {
    code: WeatherErrorCode;
    message: string;
  };
};

export type WeatherLocation = {
  latitude: number;
  longitude: number;
  timezone: typeof WEATHER_TIMEZONE;
};

export type WeatherConditions = {
  time: string;
  temperature2m: number;
  precipitation: number;
  windSpeed10m: number;
  windDirection10m: number;
  cloudCover: number;
  weatherCode: number;
  /** Daylight (Open-Meteo is_day); absent in older cached responses. */
  isDay?: boolean;
};

export type DailyForecast = {
  date: string;
  temperatureMin: number;
  temperatureMax: number;
  precipitationSum: number;
  windSpeedMax: number;
  windDirectionDominant: number;
  weatherCode: number;
};

export type WeatherForecastResponse = {
  location: WeatherLocation;
  current: WeatherConditions;
  hourly: WeatherConditions[];
  /** Daily ECMWF (and late HARMONIE) rows; the UI starts after the model switch. */
  daily: DailyForecast[];
  /**
   * Local Europe/Amsterdam ISO time (YYYY-MM-DDTHH:MM) at which knmi_seamless
   * switches from HARMONIE-AROME to ECMWF IFS: current.time + 2.5 days.
   */
  modelSwitchAt: string;
  source: {
    provider: "open-meteo";
    model: typeof FORECAST_MODEL;
    retrievedAt: string;
  };
  /**
   * Optional ECMWF ensemble spread for day rows. Absent or
   * `{ status: "unavailable" }` means: show the forecast without a band.
   */
  ensemble?: EnsembleSpreadResponse;
};

/** Raw Open-Meteo forecast payload (subset we use). */
export type OpenMeteoForecastPayload = {
  latitude?: number;
  longitude?: number;
  current?: {
    time?: string;
    temperature_2m?: number;
    precipitation?: number;
    wind_speed_10m?: number;
    wind_direction_10m?: number;
    cloud_cover?: number;
    weather_code?: number;
    is_day?: number;
  };
  hourly?: {
    time?: string[];
    temperature_2m?: (number | null)[];
    precipitation?: (number | null)[];
    wind_speed_10m?: (number | null)[];
    wind_direction_10m?: (number | null)[];
    cloud_cover?: (number | null)[];
    weather_code?: (number | null)[];
    is_day?: (number | null)[];
  };
  daily?: {
    time?: string[];
    temperature_2m_max?: (number | null)[];
    temperature_2m_min?: (number | null)[];
    precipitation_sum?: (number | null)[];
    weather_code?: (number | null)[];
    wind_speed_10m_max?: (number | null)[];
    wind_direction_10m_dominant?: (number | null)[];
  };
};
