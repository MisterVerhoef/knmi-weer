import { MODEL_DOMAIN } from "./constants";
import type { WeatherErrorCode } from "./types";

export type ParsedCoordinates =
  | { ok: true; lat: number; lon: number }
  | { ok: false; code: WeatherErrorCode; message: string };

export function parseWeatherQueryParams(
  latRaw: string | null,
  lonRaw: string | null,
): ParsedCoordinates {
  if (
    latRaw === null ||
    lonRaw === null ||
    latRaw.trim() === "" ||
    lonRaw.trim() === ""
  ) {
    return {
      ok: false,
      code: "invalid_params",
      message: "Parameters lat and lon are required.",
    };
  }

  const lat = Number(latRaw);
  const lon = Number(lonRaw);

  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return {
      ok: false,
      code: "invalid_params",
      message: "Parameters lat and lon must be valid numbers.",
    };
  }

  if (
    lat < MODEL_DOMAIN.latMin ||
    lat > MODEL_DOMAIN.latMax ||
    lon < MODEL_DOMAIN.lonMin ||
    lon > MODEL_DOMAIN.lonMax
  ) {
    return {
      ok: false,
      code: "out_of_domain",
      message:
        "Coordinates are outside the KNMI HARMONIE AROME Netherlands model domain.",
    };
  }

  return { ok: true, lat, lon };
}

/** Cache key granularity: two decimal places (~1 km). */
export function roundCoordinate(value: number): number {
  return Math.round(value * 100) / 100;
}