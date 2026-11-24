import { unstable_cache } from "next/cache";

import {
  FORECAST_DATASET,
  FORECAST_LAYER,
  FORECAST_LAYER_WHITELIST,
  FORECAST_MAX_REFERENCE_AGE_MS,
  FORECAST_STEP_COUNT,
  FORECAST_STEP_MINUTES,
  FORECAST_TIMES_CACHE_SECONDS,
  RADAR_DATASET,
  RADAR_DEFAULT_FRAME_COUNT,
  RADAR_LAYER,
  RADAR_STYLE,
  RADAR_NL_BBOX,
  RADAR_TIMES_CACHE_SECONDS,
  RADAR_WMS_FETCH_TIMEOUT_MS,
  WMS_ANONYMOUS_BASE,
  WMS_AUTH_BASE,
} from "./constants";
import { RadarUpstreamError, type RadarErrorCode } from "./errors";
import { buildForecastTimes, parseForecastDimensions } from "./forecast";
import { expandWmsTimeDimension, isValidRadarFrameTime } from "./parse-time";

export type RadarTimesPayload = {
  times: string[];
  defaultTime: string;
  layer: string;
  style: string;
  bbox: typeof RADAR_NL_BBOX;
  intervalMinutes: number;
  usingApiKey: boolean;
  source: {
    dataset: string;
    retrievedAt: string;
  };
};

type WmsAuth = {
  baseUrl: string;
  headers: HeadersInit;
  usingApiKey: boolean;
};

const ANONYMOUS_WMS_AUTH: WmsAuth = {
  baseUrl: WMS_ANONYMOUS_BASE,
  headers: {},
  usingApiKey: false,
};

export function resolveWmsAuth(): WmsAuth {
  // WMS uses only KNMI_WMS_API_KEY. KNMI_API_KEY is reserved for EDR stations
  // and is not valid for the radar WMS endpoint.
  const key = process.env.KNMI_WMS_API_KEY?.trim();
  if (key) {
    return {
      baseUrl: WMS_AUTH_BASE,
      headers: { Authorization: key },
      usingApiKey: true,
    };
  }
  return ANONYMOUS_WMS_AUTH;
}

/** True when an upstream 403 body reports a quota / rate-limit, not a missing key. */
export function isQuotaExceededBody(body: string): boolean {
  return body.toLowerCase().includes("quota exceeded");
}

export function classifyWmsHttpStatus(
  status: number,
  bodyText = "",
): { code: RadarErrorCode; httpStatus: number } {
  if (status === 429 || (status === 403 && isQuotaExceededBody(bodyText))) {
    return { code: "rate_limited", httpStatus: 429 };
  }
  if (status === 401 || status === 403) {
    return { code: "missing_key", httpStatus: 503 };
  }
  return { code: "radar_unavailable", httpStatus: 503 };
}

async function throwForWmsFailure(response: Response): Promise<void> {
  if (response.ok) {
    return;
  }
  let bodyText = "";
  if (response.status === 403) {
    bodyText = await response.text().catch(() => "");
  }
  const classified = classifyWmsHttpStatus(response.status, bodyText);
  throw new RadarUpstreamError(classified.code, classified.httpStatus);
}

/** Prefer the WMS API key when configured; always keep anonymous as fallback. */
export function resolveWmsAuthCandidates(): WmsAuth[] {
  const primary = resolveWmsAuth();
  if (primary.usingApiKey) {
    return [primary, ANONYMOUS_WMS_AUTH];
  }
  return [primary];
}

function buildWmsUrl(
  baseUrl: string,
  params: Record<string, string>,
  dataset: string = RADAR_DATASET,
): URL {
  const url = new URL(baseUrl);
  url.searchParams.set("DATASET", dataset);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return url;
}

type CapabilitiesFetchOptions = {
  /** Bypass Next's fetch cache (used when the cached copy proved stale). */
  fresh?: boolean;
};

async function fetchWmsCapabilitiesXml(
  auth: WmsAuth,
  dataset: string = RADAR_DATASET,
  options: CapabilitiesFetchOptions = {},
): Promise<{ xml: string; auth: WmsAuth }> {
  const url = buildWmsUrl(
    auth.baseUrl,
    {
      SERVICE: "WMS",
      REQUEST: "GetCapabilities",
    },
    dataset,
  );

  let response: Response;
  try {
    response = await fetch(url.toString(), {
      headers: auth.headers,
      signal: AbortSignal.timeout(RADAR_WMS_FETCH_TIMEOUT_MS),
      ...(options.fresh
        ? { cache: "no-store" as const }
        : { next: { revalidate: RADAR_TIMES_CACHE_SECONDS } }),
    });
  } catch {
    throw new RadarUpstreamError("upstream_error", 503);
  }

  await throwForWmsFailure(response);

  return { xml: await response.text(), auth };
}

async function fetchWmsCapabilitiesWithFallback(
  dataset: string = RADAR_DATASET,
  options: CapabilitiesFetchOptions = {},
): Promise<{
  xml: string;
  auth: WmsAuth;
}> {
  const candidates = resolveWmsAuthCandidates();
  let lastError: RadarUpstreamError | null = null;

  for (const candidate of candidates) {
    try {
      return await fetchWmsCapabilitiesXml(candidate, dataset, options);
    } catch (error) {
      if (error instanceof RadarUpstreamError) {
        lastError = error;
        if (error.code === "missing_key" && candidate.usingApiKey) {
          continue;
        }
      }
      throw error;
    }
  }

  throw lastError ?? new RadarUpstreamError("radar_unavailable", 503);
}

function extractTimeDimension(capabilitiesXml: string): string | null {
  const layerPattern = new RegExp(
    `<Name>${RADAR_LAYER}</Name>[\\s\\S]*?<Dimension[^>]*name="time"[^>]*>([^<]+)</Dimension>`,
    "i",
  );
  const match = layerPattern.exec(capabilitiesXml);
  return match?.[1]?.trim() ?? null;
}

async function fetchRadarTimesUncached(
  options: CapabilitiesFetchOptions = {},
): Promise<RadarTimesPayload> {
  const { xml, auth } = await fetchWmsCapabilitiesWithFallback(RADAR_DATASET, options);
  const dimension = extractTimeDimension(xml);

  if (!dimension) {
    throw new RadarUpstreamError("radar_unavailable", 503);
  }

  const times = expandWmsTimeDimension(dimension, {
    maxFrames: RADAR_DEFAULT_FRAME_COUNT,
    sinceMs: RADAR_DEFAULT_FRAME_COUNT * 5 * 60 * 1000,
  });

  if (times.length === 0) {
    throw new RadarUpstreamError("radar_unavailable", 503);
  }

  const defaultTime = times[times.length - 1];

  return {
    times,
    defaultTime,
    layer: RADAR_LAYER,
    style: RADAR_STYLE,
    bbox: RADAR_NL_BBOX,
    intervalMinutes: 5,
    usingApiKey: auth.usingApiKey,
    source: {
      dataset: RADAR_DATASET,
      retrievedAt: new Date().toISOString(),
    },
  };
}

const getCachedRadarTimes = unstable_cache(
  () => fetchRadarTimesUncached(),
  ["radar-wms-times"],
  { revalidate: RADAR_TIMES_CACHE_SECONDS },
);

/**
 * A cached times list older than this is not served. Next's data cache is
 * stale-while-revalidate: after a long idle period the first request got the
 * list from the last visit (hours old) while a refresh ran in the background.
 * Its oldest frames then fell outside the frame route's window, giving
 * "Ongeldige regenradar-aanvraag" and a radar hours behind.
 */
export function isCachedPayloadStale(
  retrievedAt: string | undefined,
  maxAgeSeconds: number,
  nowMs: number = Date.now(),
): boolean {
  const retrievedMs = retrievedAt ? new Date(retrievedAt).getTime() : Number.NaN;
  if (Number.isNaN(retrievedMs)) {
    return true;
  }
  return nowMs - retrievedMs > maxAgeSeconds * 2 * 1000;
}

export async function getRadarTimes(): Promise<RadarTimesPayload> {
  const cached = await getCachedRadarTimes();
  if (!isCachedPayloadStale(cached?.source?.retrievedAt, RADAR_TIMES_CACHE_SECONDS)) {
    return cached;
  }
  // Stale (or unreadable) cache entry: fetch the live list now. The data
  // cache refreshes itself in the background on this same request.
  return fetchRadarTimesUncached({ fresh: true });
}

export type ForecastTimesPayload = {
  /** Latest forecast issue (reference) time. */
  referenceTime: string;
  /** The 25 valid forecast times: reference + 0..120 min, step 5 min. */
  times: string[];
  layer: string;
  style: string;
  bbox: typeof RADAR_NL_BBOX;
  intervalMinutes: number;
  stepCount: number;
  usingApiKey: boolean;
  source: {
    dataset: string;
    retrievedAt: string;
  };
};

async function fetchForecastTimesUncached(
  options: CapabilitiesFetchOptions = {},
): Promise<ForecastTimesPayload> {
  const { xml, auth } = await fetchWmsCapabilitiesWithFallback(
    FORECAST_DATASET,
    options,
  );
  const dimensions = parseForecastDimensions(xml);

  if (!dimensions) {
    throw new RadarUpstreamError("radar_unavailable", 503);
  }

  const referenceTime = dimensions.referenceTimeDefault;
  const times = buildForecastTimes(referenceTime);

  if (times.length !== FORECAST_STEP_COUNT) {
    throw new RadarUpstreamError("radar_unavailable", 503);
  }

  // The `time` dimension must still cover the reference (issue) time.
  if (new Date(dimensions.timeEnd).getTime() < new Date(referenceTime).getTime()) {
    throw new RadarUpstreamError("radar_unavailable", 503);
  }

  // A stale reference means the nowcast feed itself is stuck.
  if (Date.now() - new Date(referenceTime).getTime() > FORECAST_MAX_REFERENCE_AGE_MS) {
    throw new RadarUpstreamError("radar_unavailable", 503);
  }

  return {
    referenceTime,
    times,
    layer: FORECAST_LAYER,
    style: RADAR_STYLE,
    bbox: RADAR_NL_BBOX,
    intervalMinutes: FORECAST_STEP_MINUTES,
    stepCount: FORECAST_STEP_COUNT,
    usingApiKey: auth.usingApiKey,
    source: {
      dataset: FORECAST_DATASET,
      retrievedAt: new Date().toISOString(),
    },
  };
}

const getCachedForecastTimes = unstable_cache(
  () => fetchForecastTimesUncached(),
  ["radar-wms-forecast-times"],
  { revalidate: FORECAST_TIMES_CACHE_SECONDS },
);

export async function getForecastTimes(): Promise<ForecastTimesPayload> {
  const cached = await getCachedForecastTimes();
  if (!isCachedPayloadStale(cached?.source?.retrievedAt, FORECAST_TIMES_CACHE_SECONDS)) {
    return cached;
  }
  return fetchForecastTimesUncached({ fresh: true });
}

export type RadarGetMapParams = {
  time: string;
  width: number;
  height: number;
  layer?: string;
  style?: string;
};

type WmsGetMapRequest = {
  dataset: string;
  layer: string;
  style: string;
  time: string;
  width: number;
  height: number;
  extraParams?: Record<string, string>;
};

async function fetchWmsGetMapForAuth(
  auth: WmsAuth,
  request: WmsGetMapRequest,
): Promise<{ body: ArrayBuffer; contentType: string }> {
  const bbox = `${RADAR_NL_BBOX.minLon},${RADAR_NL_BBOX.minLat},${RADAR_NL_BBOX.maxLon},${RADAR_NL_BBOX.maxLat}`;

  const url = buildWmsUrl(
    auth.baseUrl,
    {
      SERVICE: "WMS",
      VERSION: "1.1.1",
      REQUEST: "GetMap",
      LAYERS: request.layer,
      STYLES: request.style,
      SRS: "EPSG:4326",
      BBOX: bbox,
      WIDTH: String(request.width),
      HEIGHT: String(request.height),
      FORMAT: "image/png",
      TRANSPARENT: "TRUE",
      TIME: request.time,
      ...(request.extraParams ?? {}),
    },
    request.dataset,
  );

  let response: Response;
  try {
    response = await fetch(url.toString(), {
      headers: auth.headers,
      signal: AbortSignal.timeout(RADAR_WMS_FETCH_TIMEOUT_MS),
    });
  } catch {
    throw new RadarUpstreamError("upstream_error", 503);
  }

  await throwForWmsFailure(response);

  const contentType = response.headers.get("content-type") ?? "image/png";
  const body = await response.arrayBuffer();

  return { body, contentType };
}

async function fetchWmsGetMapWithFallback(
  request: WmsGetMapRequest,
): Promise<{ body: ArrayBuffer; contentType: string }> {
  const candidates = resolveWmsAuthCandidates();
  let lastError: RadarUpstreamError | null = null;

  for (const candidate of candidates) {
    try {
      return await fetchWmsGetMapForAuth(candidate, request);
    } catch (error) {
      if (error instanceof RadarUpstreamError) {
        lastError = error;
        if (error.code === "missing_key" && candidate.usingApiKey) {
          continue;
        }
      }
      throw error;
    }
  }

  throw lastError ?? new RadarUpstreamError("radar_unavailable", 503);
}

export async function fetchRadarFramePng(
  params: RadarGetMapParams,
): Promise<{ body: ArrayBuffer; contentType: string }> {
  return fetchWmsGetMapWithFallback({
    dataset: RADAR_DATASET,
    layer: params.layer ?? RADAR_LAYER,
    style: params.style ?? RADAR_STYLE,
    time: params.time,
    width: params.width,
    height: params.height,
  });
}

export type ForecastGetMapParams = {
  /** Forecast issue (reference) time, ISO8601 UTC. */
  reference: string;
  /** Valid forecast time (reference + 0..120 min), ISO8601 UTC. */
  time: string;
  width: number;
  height: number;
  layer?: string;
  style?: string;
};

/**
 * One nowcast GetMap frame: TIME=<valid time> plus
 * DIM_reference_time=<issue time> on the forecast dataset.
 */
export async function fetchForecastFramePng(
  params: ForecastGetMapParams,
): Promise<{ body: ArrayBuffer; contentType: string }> {
  const layer = params.layer ?? FORECAST_LAYER;
  if (!(FORECAST_LAYER_WHITELIST as readonly string[]).includes(layer)) {
    throw new RadarUpstreamError("invalid_params", 400);
  }

  return fetchWmsGetMapWithFallback({
    dataset: FORECAST_DATASET,
    layer,
    style: params.style ?? RADAR_STYLE,
    time: params.time,
    width: params.width,
    height: params.height,
    extraParams: { DIM_reference_time: params.reference },
  });
}

async function fetchRadarLegendForAuth(
  auth: WmsAuth,
): Promise<{ body: ArrayBuffer; contentType: string }> {
  const url = buildWmsUrl(auth.baseUrl, {
    SERVICE: "WMS",
    VERSION: "1.1.1",
    REQUEST: "GetLegendGraphic",
    LAYER: RADAR_LAYER,
    STYLE: RADAR_STYLE,
    FORMAT: "image/png",
  });

  let response: Response;
  try {
    response = await fetch(url.toString(), {
      headers: auth.headers,
      signal: AbortSignal.timeout(RADAR_WMS_FETCH_TIMEOUT_MS),
    });
  } catch {
    throw new RadarUpstreamError("upstream_error", 503);
  }

  await throwForWmsFailure(response);

  return {
    body: await response.arrayBuffer(),
    contentType: response.headers.get("content-type") ?? "image/png",
  };
}

export async function fetchRadarLegendPng(): Promise<{
  body: ArrayBuffer;
  contentType: string;
}> {
  const candidates = resolveWmsAuthCandidates();
  let lastError: RadarUpstreamError | null = null;

  for (const candidate of candidates) {
    try {
      return await fetchRadarLegendForAuth(candidate);
    } catch (error) {
      if (error instanceof RadarUpstreamError) {
        lastError = error;
        if (error.code === "missing_key" && candidate.usingApiKey) {
          continue;
        }
      }
      throw error;
    }
  }

  throw lastError ?? new RadarUpstreamError("radar_unavailable", 503);
}

/**
 * Validates frame times without depending on the cached times list (which can
 * lag behind the WMS dimension and cause 400 invalid_params for valid frames).
 */
export async function isTimeInRecentRadarWindow(time: string): Promise<boolean> {
  if (!isValidRadarFrameTime(time)) {
    return false;
  }

  const timeMs = new Date(time).getTime();
  if (Number.isNaN(timeMs)) {
    return false;
  }

  const now = Date.now();
  const maxAgeMs =
    (RADAR_DEFAULT_FRAME_COUNT + 4) * 5 * 60 * 1000;
  if (timeMs > now + 10 * 60 * 1000) {
    return false;
  }
  if (now - timeMs > maxAgeMs) {
    return false;
  }

  return true;
}