import { MODEL_GRID_BOUNDS } from "@/lib/model-grid/constants";
import { WEATHER_MODEL } from "@/lib/weather/constants";

/**
 * Wind and temperature at height (B4).
 *
 * NL 50–300 m comes from the 2 km HARMONIE inset; pressure levels come from
 * the European 5.5 km model (Frank, 19 nov 2026). One fixed coarse grid,
 * two cached Open-Meteo requests, no request on pan/zoom.
 */

export const NL_ATMOSPHERE_MODEL = WEATHER_MODEL;
export const EUROPE_ATMOSPHERE_MODEL = "knmi_harmonie_arome_europe" as const;

export const ATMOSPHERE_BOUNDS = MODEL_GRID_BOUNDS;

/** ~28 km east-west and ~33 km north-south at 52° N — coarser than the 2 m grid. */
export const ATMOSPHERE_STEP_LON = 0.4;
export const ATMOSPHERE_STEP_LAT = 0.3;

export const ATMOSPHERE_FORECAST_HOURS = 12;
export const ATMOSPHERE_CACHE_SECONDS = 3600;
export const ATMOSPHERE_FETCH_TIMEOUT_MS = 12_000;

export const ATMOSPHERE_LABEL = "Atmosfeer" as const;

export const DEFAULT_ATMOSPHERE_LEVEL_ID = "nl-100m" as const;

export type AtmosphereHeightLevel = {
  id: `nl-${50 | 100 | 200 | 300}m`;
  kind: "height";
  model: typeof NL_ATMOSPHERE_MODEL;
  resolutionKm: 2;
  heightM: 50 | 100 | 200 | 300;
  shortLabel: string;
  domainLabel: "NL-model (2 km)";
};

export type AtmospherePressureLevel = {
  id: `eu-${925 | 850 | 700 | 500 | 300}hPa`;
  kind: "pressure";
  model: typeof EUROPE_ATMOSPHERE_MODEL;
  resolutionKm: 5.5;
  /** Approximate height above sea level (Open-Meteo). */
  heightM: number;
  pressureHpa: 925 | 850 | 700 | 500 | 300;
  shortLabel: string;
  domainLabel: "5,5 km-model";
};

export type AtmosphereLevel = AtmosphereHeightLevel | AtmospherePressureLevel;

export const ATMOSPHERE_HEIGHT_LEVELS: readonly AtmosphereHeightLevel[] = [
  {
    id: "nl-50m",
    kind: "height",
    model: NL_ATMOSPHERE_MODEL,
    resolutionKm: 2,
    heightM: 50,
    shortLabel: "50 m",
    domainLabel: "NL-model (2 km)",
  },
  {
    id: "nl-100m",
    kind: "height",
    model: NL_ATMOSPHERE_MODEL,
    resolutionKm: 2,
    heightM: 100,
    shortLabel: "100 m",
    domainLabel: "NL-model (2 km)",
  },
  {
    id: "nl-200m",
    kind: "height",
    model: NL_ATMOSPHERE_MODEL,
    resolutionKm: 2,
    heightM: 200,
    shortLabel: "200 m",
    domainLabel: "NL-model (2 km)",
  },
  {
    id: "nl-300m",
    kind: "height",
    model: NL_ATMOSPHERE_MODEL,
    resolutionKm: 2,
    heightM: 300,
    shortLabel: "300 m",
    domainLabel: "NL-model (2 km)",
  },
];

export const ATMOSPHERE_PRESSURE_LEVELS: readonly AtmospherePressureLevel[] = [
  {
    id: "eu-925hPa",
    kind: "pressure",
    model: EUROPE_ATMOSPHERE_MODEL,
    resolutionKm: 5.5,
    heightM: 800,
    pressureHpa: 925,
    shortLabel: "925 hPa",
    domainLabel: "5,5 km-model",
  },
  {
    id: "eu-850hPa",
    kind: "pressure",
    model: EUROPE_ATMOSPHERE_MODEL,
    resolutionKm: 5.5,
    heightM: 1500,
    pressureHpa: 850,
    shortLabel: "850 hPa",
    domainLabel: "5,5 km-model",
  },
  {
    id: "eu-700hPa",
    kind: "pressure",
    model: EUROPE_ATMOSPHERE_MODEL,
    resolutionKm: 5.5,
    heightM: 3000,
    pressureHpa: 700,
    shortLabel: "700 hPa",
    domainLabel: "5,5 km-model",
  },
  {
    id: "eu-500hPa",
    kind: "pressure",
    model: EUROPE_ATMOSPHERE_MODEL,
    resolutionKm: 5.5,
    heightM: 5600,
    pressureHpa: 500,
    shortLabel: "500 hPa",
    domainLabel: "5,5 km-model",
  },
  {
    id: "eu-300hPa",
    kind: "pressure",
    model: EUROPE_ATMOSPHERE_MODEL,
    resolutionKm: 5.5,
    heightM: 9200,
    pressureHpa: 300,
    shortLabel: "300 hPa",
    domainLabel: "5,5 km-model",
  },
];

export const ATMOSPHERE_LEVELS: readonly AtmosphereLevel[] = [
  ...ATMOSPHERE_HEIGHT_LEVELS,
  ...ATMOSPHERE_PRESSURE_LEVELS,
];

export function atmosphereLevelById(id: string): AtmosphereLevel | undefined {
  return ATMOSPHERE_LEVELS.find((level) => level.id === id);
}

export function atmosphereHourlyFields(model: AtmosphereLevel["model"]): string {
  if (model === NL_ATMOSPHERE_MODEL) {
    return ATMOSPHERE_HEIGHT_LEVELS.flatMap((level) => [
      `temperature_${level.heightM}m`,
      `wind_speed_${level.heightM}m`,
      `wind_direction_${level.heightM}m`,
    ]).join(",");
  }
  return ATMOSPHERE_PRESSURE_LEVELS.flatMap((level) => [
    `temperature_${level.pressureHpa}hPa`,
    `wind_speed_${level.pressureHpa}hPa`,
    `wind_direction_${level.pressureHpa}hPa`,
  ]).join(",");
}

export function atmosphereFieldPrefix(level: AtmosphereLevel): string {
  return level.kind === "height"
    ? `${level.heightM}m`
    : `${level.pressureHpa}hPa`;
}

/** Visible caption under the control, including the 5,5 km label where it applies. */
export function atmosphereLevelCaption(level: AtmosphereLevel): string {
  if (level.kind === "pressure") {
    const km = level.heightM >= 1000 ? `${(level.heightM / 1000).toString().replace(".", ",")} km` : `${level.heightM} m`;
    return `${level.shortLabel} · ~${km} · ${level.domainLabel}`;
  }
  return `${level.shortLabel} · ${level.domainLabel}`;
}
