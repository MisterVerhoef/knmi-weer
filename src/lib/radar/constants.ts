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

export const FRAME_PLAY_MS = 500;
export const FRAME_HOLD_LAST_MS = 1000;