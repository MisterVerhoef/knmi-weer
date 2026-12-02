/** Open-Meteo Ensemble API: ECMWF IFS 0.25° (~25 km), 51 members, 15 days. */
export const ENSEMBLE_MODEL = "ecmwf_ifs025" as const;

export const ENSEMBLE_FORECAST_DAYS = 15;

export const ENSEMBLE_PUBLIC_BASE =
  "https://ensemble-api.open-meteo.com/v1/ensemble" as const;

export const ENSEMBLE_CUSTOMER_BASE =
  "https://customer-ensemble-api.open-meteo.com/v1/ensemble" as const;

export const ENSEMBLE_DAILY_PARAMS = [
  "temperature_2m_min",
  "temperature_2m_max",
  "precipitation_sum",
] as const;

/** 10th–90th percentile envelope of the ensemble. */
export const ENSEMBLE_LOW_PERCENTILE = 10;
export const ENSEMBLE_HIGH_PERCENTILE = 90;

/** Measurable daily precipitation threshold (mm). */
export const PRECIPITATION_CHANCE_THRESHOLD_MM = 0.1;

export const ENSEMBLE_CACHE_REVALIDATE_SECONDS = 3600;
export const ENSEMBLE_FETCH_TIMEOUT_MS = 8000;

/** Minimum valid members before a day is kept. */
export const ENSEMBLE_MIN_MEMBERS = 10;
