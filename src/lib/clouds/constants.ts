import {
  ATMOSPHERE_BOUNDS,
  ATMOSPHERE_CACHE_SECONDS,
  ATMOSPHERE_FETCH_TIMEOUT_MS,
  ATMOSPHERE_FORECAST_HOURS,
  ATMOSPHERE_STEP_LAT,
  ATMOSPHERE_STEP_LON,
  NL_ATMOSPHERE_MODEL,
} from "@/lib/atmosphere/constants";

/**
 * Low/mid/high cloud cover (B5) from the NL HARMONIE 2 km model.
 * Same coarse grid and cache as the B4 atmosphere layer. No extra key or quota.
 */

export const CLOUDS_MODEL = NL_ATMOSPHERE_MODEL;
export const CLOUDS_BOUNDS = ATMOSPHERE_BOUNDS;
export const CLOUDS_STEP_LON = ATMOSPHERE_STEP_LON;
export const CLOUDS_STEP_LAT = ATMOSPHERE_STEP_LAT;
export const CLOUDS_FORECAST_HOURS = ATMOSPHERE_FORECAST_HOURS;
export const CLOUDS_CACHE_SECONDS = ATMOSPHERE_CACHE_SECONDS;
export const CLOUDS_FETCH_TIMEOUT_MS = ATMOSPHERE_FETCH_TIMEOUT_MS;

export const CLOUDS_LABEL = "Bewolking" as const;
export const CLOUDS_DOMAIN_LABEL = "NL-model (2 km)" as const;
export const DEFAULT_CLOUD_BAND_ID = "low" as const;

export const CLOUD_HOURLY_FIELDS =
  "cloud_cover_low,cloud_cover_mid,cloud_cover_high" as const;

export type CloudBandId = "low" | "mid" | "high";

export type CloudBand = {
  id: CloudBandId;
  field: "cloud_cover_low" | "cloud_cover_mid" | "cloud_cover_high";
  /** Representative height of the band, used only in 3D. */
  heightM: number;
  shortLabel: string;
  longLabel: string;
};

export const CLOUD_BANDS: readonly CloudBand[] = [
  {
    id: "low",
    field: "cloud_cover_low",
    heightM: 800,
    shortLabel: "Laag",
    longLabel: "Lage bewolking",
  },
  {
    id: "mid",
    field: "cloud_cover_mid",
    heightM: 3000,
    shortLabel: "Middel",
    longLabel: "Middelhoge bewolking",
  },
  {
    id: "high",
    field: "cloud_cover_high",
    heightM: 8000,
    shortLabel: "Hoog",
    longLabel: "Hoge bewolking",
  },
] as const;

export function cloudBandById(id: string): CloudBand | undefined {
  return CLOUD_BANDS.find((band) => band.id === id);
}

export function cloudBandCaption(band: CloudBand): string {
  return `${band.longLabel} · ${CLOUDS_DOMAIN_LABEL}`;
}
