import {
  OPEN_METEO_CUSTOMER_BASE,
  OPEN_METEO_PUBLIC_BASE,
  WEATHER_TIMEZONE,
} from "@/lib/weather/constants";

/** ECMWF IFS HRES at native 9 km, via Open-Meteo (up to 15 days, daily). */
export const LONG_RANGE_MODEL = "ecmwf_ifs" as const;

export const LONG_RANGE_MODEL_LABEL_NL = "ECMWF IFS (9 km)" as const;

export const LONG_RANGE_TIMEZONE = WEATHER_TIMEZONE;

/** Same cadence as the HARMONIE weather route; ECMWF updates every 6 hours. */
export const LONG_RANGE_CACHE_SECONDS = 3600;

export const LONG_RANGE_FETCH_TIMEOUT_MS = 8000;

/** Inclusive 1-based forecast days: after the ~48h HARMONIE window, up to day 15. */
export const LONG_RANGE_FIRST_DAY = 3;
export const LONG_RANGE_LAST_DAY = 15;

/** Open-Meteo returns today as day 1; request enough days to reach day 15. */
export const LONG_RANGE_FORECAST_DAYS = 16;

export const LONG_RANGE_DAILY_PARAMS = [
  "temperature_2m_max",
  "temperature_2m_min",
  "precipitation_sum",
  "weather_code",
  "wind_speed_10m_max",
  "wind_direction_10m_dominant",
] as const;

export const OPEN_METEO_LONG_RANGE_PUBLIC_BASE = OPEN_METEO_PUBLIC_BASE;
export const OPEN_METEO_LONG_RANGE_CUSTOMER_BASE = OPEN_METEO_CUSTOMER_BASE;

export const OPEN_METEO_ECMWF_DOCS_URL =
  "https://open-meteo.com/en/docs/ecmwf-api" as const;

export const ECMWF_HOME_URL = "https://www.ecmwf.int" as const;
