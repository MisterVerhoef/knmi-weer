export const KNMI_EDR_BASE = "https://api.dataplatform.knmi.nl/edr/v1" as const;

export const STATION_COLLECTION =
  "10-minute-in-situ-meteorological-observations" as const;

export const STATION_LIST_CACHE_SECONDS = 86_400;

export const STATION_OBSERVATION_CACHE_SECONDS = 600;

export const STATION_FETCH_TIMEOUT_MS = 8000;

export const OBSERVATION_LOOKBACK_MS = 3 * 60 * 60 * 1000;

export const STATION_PARAMETERS = [
  "ta",
  "ff",
  "dd",
  "gff",
  "rh",
  "pp",
  "R1H",
  "rg",
] as const;