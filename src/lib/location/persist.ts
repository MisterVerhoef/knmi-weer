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

export function parseLocationFromSearchParams(
  params: URLSearchParams,
): ChosenLocation | null {
  const latRaw = params.get("lat");
  const lonRaw = params.get("lon");
  const name = params.get("naam");

  if (!latRaw || !lonRaw || !name) {
    return null;
  }

  const latitude = Number(latRaw);
  const longitude = Number(lonRaw);

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return null;
  }

  return { latitude, longitude, name };
}

export function buildLocationSearchParams(
  location: ChosenLocation,
): URLSearchParams {
  const params = new URLSearchParams();
  params.set("lat", String(location.latitude));
  params.set("lon", String(location.longitude));
  params.set("naam", location.name);
  return params;
}