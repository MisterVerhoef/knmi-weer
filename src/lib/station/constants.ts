export const KNMI_EDR_BASE = "https://api.dataplatform.knmi.nl/edr/v1" as const;

export const STATION_COLLECTION =
  "10-minute-in-situ-meteorological-observations" as const;

export const STATION_LIST_CACHE_SECONDS = 86_400;

export const STATION_OBSERVATION_CACHE_SECONDS = 600;

export const STATION_FETCH_TIMEOUT_MS = 8000;

export const OBSERVATION_LOOKBACK_MS = 3 * 60 * 60 * 1000;

export const STATIONS_AREA_CACHE_SECONDS = 600;

export const STATIONS_AREA_LOOKBACK_MS = 60 * 60 * 1000;

/**
 * WKT polygon covering the Netherlands plus North Sea platforms
 * (intentionally excludes the Caribbean stations).
 */
export const STATIONS_AREA_POLYGON_WKT =
  "POLYGON((2.5 50.5, 7.6 50.5, 7.6 55.8, 2.5 55.8, 2.5 50.5))" as const;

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