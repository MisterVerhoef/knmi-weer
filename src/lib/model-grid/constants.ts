/**
 * Coarse HARMONIE model grid for the map ("Verwachting (model)").
 *
 * One fixed grid over the Netherlands is fetched in a single batched
 * Open-Meteo request and cached on the server; the client only shows the
 * points inside the current view. Panning/zooming never triggers a request.
 */

/** Grid extent: the NL map view (RADAR_MAP_FIT_BOUNDS) plus a small margin. */
export const MODEL_GRID_BOUNDS = {
  minLon: 3.3,
  maxLon: 7.2,
  minLat: 50.7,
  maxLat: 53.7,
} as const;

/** ~20 km east-west and ~22 km north-south at 52° N. */
export const MODEL_GRID_STEP_LON = 0.3;
export const MODEL_GRID_STEP_LAT = 0.2;

/** Hours of forecast per point, so an older cache entry still covers "now". */
export const MODEL_GRID_FORECAST_HOURS = 12;

/** Past hours so the grid can follow the radar observation window (~−2 u). */
export const MODEL_GRID_PAST_HOURS = 2;

/** HARMONIE runs hourly; one upstream request per hour at most. */
export const MODEL_GRID_CACHE_SECONDS = 3600;

export const MODEL_GRID_FETCH_TIMEOUT_MS = 10_000;

export const MODEL_GRID_VARIABLE = "temperature_2m" as const;

/** Hourly fields requested per point: temperature plus the weather picture. */
export const MODEL_GRID_HOURLY_FIELDS = "temperature_2m,weather_code,is_day" as const;

/** Visible layer label (also used as the screen-reader name). */
export const MODEL_GRID_LABEL = "Verwachting (model)" as const;

/** Above this app zoom the ~20 km grid says nothing more: the layer hides. */
export const MODEL_GRID_MAX_ZOOM = 10;

/** Shown instead of the labels above {@link MODEL_GRID_MAX_ZOOM}. */
export const MODEL_GRID_ZOOM_HINT = "Zoom uit voor het modelraster" as const;

/**
 * Minimum on-screen distance between neighbouring labels on a narrow
 * viewport. Closer than this, only every second grid point (per axis) shows.
 */
export const MODEL_GRID_MIN_LABEL_SPACING_PX = 60;

/**
 * Minimum on-screen distance between neighbouring labels on a wide viewport
 * (desktop): the map is bigger, so the grid is thinned there too (~70 px).
 */
export const MODEL_GRID_MIN_LABEL_SPACING_WIDE_PX = 70;
