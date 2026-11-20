/** KNMI real-time 5-minute precipitation radar (mm/u) via WMS. */
export const RADAR_DATASET = "nl_rdr_data_rtcor_5m_1.0" as const;

export const RADAR_LAYER = "precipitation_real_time" as const;

export const RADAR_STYLE = "rainrate-blue-to-purple/shaded" as const;

export const WMS_ANONYMOUS_BASE =
  "https://anonymous.api.dataplatform.knmi.nl/wms/adaguc-server" as const;

export const WMS_AUTH_BASE =
  "https://api.dataplatform.knmi.nl/wms/adaguc-server" as const;

/**
 * Full KNMI radar composite extent (WMS 1.1.1 EPSG:4326:
 * minLon, minLat, maxLon, maxLat — matches GetMap BBOX).
 */
export const RADAR_NL_BBOX = {
  minLon: 0,
  minLat: 48.895_305,
  maxLon: 10.856_454,
  maxLat: 55.973_601,
} as const;

export const RADAR_FRAME_WIDTH = 768;
export const RADAR_FRAME_HEIGHT = 768;

export const RADAR_MAX_WIDTH = 1024;
export const RADAR_MAX_HEIGHT = 1024;

export const RADAR_TIMES_CACHE_SECONDS = 180;
export const RADAR_LEGEND_CACHE_SECONDS = 3600;
/** Frames are immutable for a given ISO timestamp. */
export const RADAR_FRAME_CACHE_SECONDS = 86_400;

/** Default animation window: 24 × 5 minutes = 2 hours. */
export const RADAR_DEFAULT_FRAME_COUNT = 24;

export const RADAR_WMS_FETCH_TIMEOUT_MS = 12_000;

export const RADAR_LAYER_WHITELIST = [RADAR_LAYER] as const;

export const RADAR_STYLE_WHITELIST = [RADAR_STYLE] as const;

/**
 * KNMI radar nowcast (+0..+120 min) via WMS.
 * Dataset radar_forecast_2.0a: layer precipitation_nowcast with a `time`
 * dimension (valid forecast times) and a `reference_time` dimension
 * (forecast issue times, default = latest issue).
 */
export const FORECAST_DATASET = "radar_forecast_2.0a" as const;

export const FORECAST_LAYER = "precipitation_nowcast" as const;

/** A forecast issued at reference R has 25 steps: R, R+5, ... R+120 min. */
export const FORECAST_STEP_COUNT = 25;
export const FORECAST_STEP_MINUTES = 5;

export const FORECAST_TIMES_CACHE_SECONDS = 120;

/** A reference (issue) time older than 3 hours is considered stale. */
export const FORECAST_MAX_REFERENCE_AGE_MS = 3 * 60 * 60 * 1000;

export const FORECAST_LAYER_WHITELIST = [FORECAST_LAYER] as const;

export const FRAME_PLAY_MS = 500;
export const FRAME_HOLD_LAST_MS = 1000;