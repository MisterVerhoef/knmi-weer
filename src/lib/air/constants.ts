export const AIR_PUBLIC_BASE =
  "https://air-quality-api.open-meteo.com/v1/air-quality" as const;
export const AIR_CUSTOMER_BASE =
  "https://customer-air-quality-api.open-meteo.com/v1/air-quality" as const;

export const LUCHTMEETNET_BASE = "https://api.luchtmeetnet.nl/open_api" as const;

export const AIR_HOURLY_PARAMS = [
  "european_aqi",
  "pm2_5",
  "pm10",
  "nitrogen_dioxide",
  "alder_pollen",
  "birch_pollen",
  "grass_pollen",
] as const;

/** CAMS Europe is ~11 km; refresh the model block every 3 h. */
export const CAMS_TTL_MS = 3 * 60 * 60 * 1000;
/** Luchtmeetnet publishes hourly; 10 min keeps us far below 100 req/5 min. */
export const MEASURED_TTL_MS = 10 * 60 * 1000;
/** Serve an expired entry for this long when the upstream fails. */
export const STALE_IF_ERROR_MS = 24 * 60 * 60 * 1000;

export const AIR_FETCH_TIMEOUT_MS = 8000;

/** Beyond this distance a station says nothing about the user's location. */
export const MAX_STATION_DISTANCE_KM = 30;
/** Beyond this distance (but within MAX_STATION_DISTANCE_KM) the subtitle flags the station as far away. */
export const FAR_STATION_DISTANCE_KM = 15;
/** A measurement older than this is shown as stale. */
export const MEASURED_STALE_AFTER_MS = 3 * 60 * 60 * 1000;
/** A measurement older than this is not shown at all. */
export const MEASURED_DROP_AFTER_MS = 24 * 60 * 60 * 1000;

export const MEASURED_COMPONENTS = ["PM25", "PM10", "NO2"] as const;
