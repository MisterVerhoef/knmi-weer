import { roundCoordinate } from "@/lib/weather/validation";
import { WEATHER_TIMEZONE } from "@/lib/weather/constants";

import {
  AIR_CUSTOMER_BASE,
  AIR_FETCH_TIMEOUT_MS,
  AIR_HOURLY_PARAMS,
  AIR_PUBLIC_BASE,
  CAMS_TTL_MS,
  STALE_IF_ERROR_MS,
} from "./constants";
import { eaqiBand, POLLEN_LABELS, pollenLevel } from "./eaqi";
import type { AirModel, AirPollen, PollenKey } from "./types";
import { createTtlCache } from "./ttl-cache";

type CamsPayload = {
  hourly?: { time?: string[] } & Record<string, (number | null)[] | string[] | undefined>;
};

export class AirUpstreamError extends Error {
  constructor(message = "upstream_error") {
    super(message);
    this.name = "AirUpstreamError";
  }
}

/** Current hour in Europe/Amsterdam as "YYYY-MM-DDTHH:00". */
export function amsterdamHourKey(now: Date): string {
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: WEATHER_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:00`;
}

function num(series: unknown, index: number): number | null {
  if (!Array.isArray(series)) return null;
  const v = series[index];
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

const POLLEN_FIELDS: [PollenKey, string][] = [
  ["alder", "alder_pollen"],
  ["birch", "birch_pollen"],
  ["grass", "grass_pollen"],
];

/**
 * Picks the current hour from the CAMS payload. Pollen is only listed when
 * the model reports a concentration of at least 1 grain/m³, so outside the
 * season (nulls or zeros) nothing is shown.
 */
export function parseCamsPayload(payload: CamsPayload, now: Date): AirModel {
  const hourly = payload.hourly;
  const times = hourly?.time;
  if (!hourly || !Array.isArray(times) || times.length === 0) {
    return { status: "unavailable" };
  }
  const key = amsterdamHourKey(now);
  const index = times.indexOf(key);
  if (index < 0) return { status: "unavailable" };

  const eaqi = num(hourly.european_aqi, index);
  const pm25 = num(hourly.pm2_5, index);
  const pm10 = num(hourly.pm10, index);
  const no2 = num(hourly.nitrogen_dioxide, index);
  if (eaqi === null && pm25 === null && pm10 === null && no2 === null) {
    return { status: "unavailable" };
  }

  const pollen: AirPollen[] = [];
  for (const [pollenKey, field] of POLLEN_FIELDS) {
    const value = num(hourly[field], index);
    if (value !== null && value >= 1) {
      pollen.push({
        key: pollenKey,
        label: POLLEN_LABELS[pollenKey],
        value,
        level: pollenLevel(value),
      });
    }
  }

  const band = eaqi === null ? null : eaqiBand(eaqi);
  return {
    status: "ok",
    time: times[index],
    eaqi,
    eaqiLevel: band?.level ?? null,
    eaqiLabel: band?.label ?? null,
    pm25,
    pm10,
    no2,
    pollen,
  };
}

export function buildCamsUrl(lat: number, lon: number): string {
  const apiKey = process.env.OPEN_METEO_API_KEY;
  const url = new URL(apiKey ? AIR_CUSTOMER_BASE : AIR_PUBLIC_BASE);
  url.searchParams.set("latitude", lat.toFixed(2));
  url.searchParams.set("longitude", lon.toFixed(2));
  url.searchParams.set("hourly", AIR_HOURLY_PARAMS.join(","));
  url.searchParams.set("timezone", WEATHER_TIMEZONE);
  url.searchParams.set("forecast_days", "2");
  url.searchParams.set("domains", "cams_europe");
  if (apiKey) url.searchParams.set("apikey", apiKey);
  return url.toString();
}

export async function fetchCamsPayload(
  lat: number,
  lon: number,
  fetchImpl: typeof fetch = fetch,
): Promise<CamsPayload> {
  let response: Response;
  try {
    response = await fetchImpl(buildCamsUrl(lat, lon), {
      signal: AbortSignal.timeout(AIR_FETCH_TIMEOUT_MS),
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
  } catch {
    throw new AirUpstreamError();
  }
  if (!response.ok) throw new AirUpstreamError(`http_${response.status}`);
  try {
    return (await response.json()) as CamsPayload;
  } catch {
    throw new AirUpstreamError();
  }
}

const camsCache = createTtlCache<CamsPayload>({
  ttlMs: CAMS_TTL_MS,
  staleIfErrorMs: STALE_IF_ERROR_MS,
});

export function resetCamsCache(): void {
  camsCache.clear();
}

/** Never throws: the panel falls back to "unavailable". */
export async function getAirModel(
  lat: number,
  lon: number,
  now: Date = new Date(),
  fetchImpl?: typeof fetch,
): Promise<AirModel> {
  const la = roundCoordinate(lat);
  const lo = roundCoordinate(lon);
  try {
    const payload = await camsCache.get(`${la.toFixed(2)},${lo.toFixed(2)}`, () =>
      fetchCamsPayload(la, lo, fetchImpl),
    );
    return parseCamsPayload(payload, now);
  } catch {
    return { status: "unavailable" };
  }
}
