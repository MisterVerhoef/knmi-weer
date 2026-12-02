import { MODEL_DOMAIN } from "@/lib/weather/constants";

export const SAVED_LOCATION_KEY = "knmi-weer-location-v1";

export type ChosenLocation = {
  latitude: number;
  longitude: number;
  name: string;
};

export function isInModelDomain(lat: number, lon: number): boolean {
  return (
    lat >= MODEL_DOMAIN.latMin &&
    lat <= MODEL_DOMAIN.latMax &&
    lon >= MODEL_DOMAIN.lonMin &&
    lon <= MODEL_DOMAIN.lonMax
  );
}

export function readSavedLocation(): ChosenLocation | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(SAVED_LOCATION_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as ChosenLocation;
    if (
      typeof parsed.latitude !== "number" ||
      typeof parsed.longitude !== "number" ||
      typeof parsed.name !== "string"
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function writeSavedLocation(location: ChosenLocation): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(SAVED_LOCATION_KEY, JSON.stringify(location));
  } catch {
    /* ignore quota / private mode */
  }
}

const MAX_PLACE_NAME_LENGTH = 80;

/** Trimmed, control-character-free place name; null when empty or too long. */
export function sanitizePlaceName(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") {
    return null;
  }
  const name = raw.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  if (name.length === 0 || name.length > MAX_PLACE_NAME_LENGTH) {
    return null;
  }
  return name;
}

/**
 * Location from a (shared) URL. Anything that is missing, not a number or
 * outside the model domain yields null, so the app falls back to the saved
 * place (or the empty prompt) instead of requesting a forecast it can't make.
 */
export function parseLocationFromSearchParams(
  params: URLSearchParams,
): ChosenLocation | null {
  const latRaw = params.get("lat");
  const lonRaw = params.get("lon");
  const name = sanitizePlaceName(params.get("naam"));

  if (!latRaw || !lonRaw || !name) {
    return null;
  }

  const latitude = Number(latRaw);
  const longitude = Number(lonRaw);

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    !isInModelDomain(latitude, longitude)
  ) {
    return null;
  }

  return { latitude, longitude, name };
}

const SHARED_TIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?Z$/;

/** Radar time as written in the URL: UTC, minute precision («2026-12-02T18:30Z»). */
export function formatSharedTime(iso: string): string | null {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) {
    return null;
  }
  return `${new Date(ms).toISOString().slice(0, 16)}Z`;
}

/** Optional radar time from a shared URL («t»); null when absent or malformed. */
export function parseSharedTimeFromSearchParams(
  params: URLSearchParams,
): string | null {
  const raw = params.get("t");
  if (!raw || !SHARED_TIME_RE.test(raw)) {
    return null;
  }
  return formatSharedTime(raw);
}

export function buildLocationSearchParams(
  location: ChosenLocation,
  sharedTime: string | null = null,
): URLSearchParams {
  const params = new URLSearchParams();
  params.set("lat", String(location.latitude));
  params.set("lon", String(location.longitude));
  params.set("naam", location.name);
  if (sharedTime) {
    params.set("t", sharedTime);
  }
  return params;
}

/** Absolute, copyable link to this place (and radar time) on the given origin. */
export function buildShareUrl(
  origin: string,
  location: ChosenLocation,
  sharedTime: string | null = null,
): string {
  return `${origin}/?${buildLocationSearchParams(location, sharedTime).toString()}`;
}
