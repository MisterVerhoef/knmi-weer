import type { LONG_RANGE_MODEL, LONG_RANGE_TIMEZONE } from "./constants";

export type LongRangeStatus = "ok" | "unavailable";

export type LongRangeDay = {
  /** Local date (YYYY-MM-DD) in Europe/Amsterdam. */
  date: string;
  temperatureMin: number;
  temperatureMax: number;
  precipitationSum: number;
  windSpeedMax: number;
  windDirectionDominant: number;
  weatherCode: number;
};

export type LongRangeResponse = {
  status: LongRangeStatus;
  location: {
    latitude: number;
    longitude: number;
    timezone: typeof LONG_RANGE_TIMEZONE;
  } | null;
  days: LongRangeDay[];
  source: {
    provider: "open-meteo";
    model: typeof LONG_RANGE_MODEL;
    retrievedAt: string;
  };
};

export type OpenMeteoDailyPayload = {
  latitude?: number;
  longitude?: number;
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
