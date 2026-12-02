export const WEATHER_MODEL = "knmi_harmonie_arome_netherlands" as const;

/**
 * Panel forecast model (Open-Meteo KNMI Forecast API).
 * HARMONIE-AROME covers the first ~2.5 days; after that Open-Meteo continues
 * with ECMWF IFS HRES 9 km, up to 15 days.
 * https://open-meteo.com/en/docs/knmi-api
 *
 * Map layers (model-grid, atmosphere) keep using WEATHER_MODEL (HARMONIE only).
 */
export const FORECAST_MODEL = "knmi_seamless" as const;

/** Open-Meteo documents HARMONIE AROME as "up to 2.5 days". */
export const HARMONIE_HORIZON_HOURS = 60;

/** Daily + hourly horizon for knmi_seamless (Open-Meteo max for this model). */
export const FORECAST_DAYS = 15;

export const WEATHER_TIMEZONE = "Europe/Amsterdam" as const;

/** Approximate interval until the next hourly KNMI model run. */
export const CACHE_REVALIDATE_SECONDS = 3600;

export const FETCH_TIMEOUT_MS = 8000;

export const HOURLY_FORECAST_HOURS = 48;

/** KNMI HARMONIE AROME Netherlands model domain (approximate). */
export const MODEL_DOMAIN = {
  latMin: 49,
  latMax: 56,
  lonMin: 0,
  lonMax: 11,
} as const;

export const OPEN_METEO_PUBLIC_BASE =
  "https://api.open-meteo.com/v1/forecast" as const;

export const OPEN_METEO_CUSTOMER_BASE =
  "https://customer-api.open-meteo.com/v1/forecast" as const;

export const HOURLY_PARAMS = [
  "temperature_2m",
  "precipitation",
  "wind_speed_10m",
  "wind_direction_10m",
  "cloud_cover",
  "weather_code",
  "is_day",
] as const;

export const CURRENT_PARAMS = [...HOURLY_PARAMS] as const;
export const DAILY_PARAMS = [
  "temperature_2m_max",
  "temperature_2m_min",
  "precipitation_sum",
  "weather_code",
  "wind_speed_10m_max",
  "wind_direction_10m_dominant",
] as const;
