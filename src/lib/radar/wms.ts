import { unstable_cache } from "next/cache";

import {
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
import { RadarUpstreamError } from "./errors";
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
  const key =
    process.env.KNMI_WMS_API_KEY?.trim() || process.env.KNMI_API_KEY?.trim();
  if (key) {
    return {
      baseUrl: WMS_AUTH_BASE,
      headers: { Authorization: key },
      usingApiKey: true,
    };
  }
  return ANONYMOUS_WMS_AUTH;
}

/** Prefer API key when configured; always keep anonymous as fallback. */
export function resolveWmsAuthCandidates(): WmsAuth[] {
  const primary = resolveWmsAuth();
  if (primary.usingApiKey) {
    return [primary, ANONYMOUS_WMS_AUTH];
  }
  return [primary];
}

function buildWmsUrl(baseUrl: string, params: Record<string, string>): URL {
  const url = new URL(baseUrl);
  url.searchParams.set("DATASET", RADAR_DATASET);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return url;
}

async function fetchWmsCapabilitiesXml(
  auth: WmsAuth,
): Promise<{ xml: string; auth: WmsAuth }> {
  const url = buildWmsUrl(auth.baseUrl, {
    SERVICE: "WMS",
    REQUEST: "GetCapabilities",
  });

  let response: Response;
  try {
    response = await fetch(url.toString(), {
      headers: auth.headers,
      signal: AbortSignal.timeout(RADAR_WMS_FETCH_TIMEOUT_MS),
      next: { revalidate: RADAR_TIMES_CACHE_SECONDS },
    });
  } catch {
    throw new RadarUpstreamError("upstream_error", 503);
  }

  if (response.status === 429) {
    throw new RadarUpstreamError("rate_limited", 429);
  }

  if (response.status === 401 || response.status === 403) {
    throw new RadarUpstreamError("missing_key", 503);
  }

  if (!response.ok) {
    throw new RadarUpstreamError("radar_unavailable", 503);
  }

  return { xml: await response.text(), auth };
}

async function fetchWmsCapabilitiesWithFallback(): Promise<{
  xml: string;
  auth: WmsAuth;
}> {
  const candidates = resolveWmsAuthCandidates();
  let lastError: RadarUpstreamError | null = null;

  for (const candidate of candidates) {
    try {
      return await fetchWmsCapabilitiesXml(candidate);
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

async function fetchRadarTimesUncached(): Promise<RadarTimesPayload> {
  const { xml, auth } = await fetchWmsCapabilitiesWithFallback();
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
  fetchRadarTimesUncached,
  ["radar-wms-times"],
  { revalidate: RADAR_TIMES_CACHE_SECONDS },
);

export async function getRadarTimes(): Promise<RadarTimesPayload> {
  return getCachedRadarTimes();
}

export type RadarGetMapParams = {
  time: string;
  width: number;
  height: number;
  layer?: string;
  style?: string;
};

async function fetchRadarFrameForAuth(
  auth: WmsAuth,
  params: RadarGetMapParams,
): Promise<{ body: ArrayBuffer; contentType: string }> {
  const layer = params.layer ?? RADAR_LAYER;
  const style = params.style ?? RADAR_STYLE;

  const bbox = `${RADAR_NL_BBOX.minLon},${RADAR_NL_BBOX.minLat},${RADAR_NL_BBOX.maxLon},${RADAR_NL_BBOX.maxLat}`;

  const url = buildWmsUrl(auth.baseUrl, {
    SERVICE: "WMS",
    VERSION: "1.1.1",
    REQUEST: "GetMap",
    LAYERS: layer,
    STYLES: style,
    SRS: "EPSG:4326",
    BBOX: bbox,
    WIDTH: String(params.width),
    HEIGHT: String(params.height),
    FORMAT: "image/png",
    TRANSPARENT: "TRUE",
    TIME: params.time,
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

  if (response.status === 401 || response.status === 403) {
    throw new RadarUpstreamError("missing_key", 503);
  }

  if (response.status === 429) {
    throw new RadarUpstreamError("rate_limited", 429);
  }

  if (!response.ok) {
    throw new RadarUpstreamError("radar_unavailable", 503);
  }

  const contentType = response.headers.get("content-type") ?? "image/png";
  const body = await response.arrayBuffer();

  return { body, contentType };
}

export async function fetchRadarFramePng(
  params: RadarGetMapParams,
): Promise<{ body: ArrayBuffer; contentType: string }> {
  const candidates = resolveWmsAuthCandidates();
  let lastError: RadarUpstreamError | null = null;

  for (const candidate of candidates) {
    try {
      return await fetchRadarFrameForAuth(candidate, params);
    } catch (error) {
      if (error instanceof RadarUpstreamError) {
        lastError = error;
        if (error.code === "missing_key" && candidate.usingApiKey) {
          continue;
        }
        if (error.code === "rate_limited" && candidates.length > 1) {
          continue;
        }
      }
      throw error;
    }
  }

  throw lastError ?? new RadarUpstreamError("radar_unavailable", 503);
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

  if (response.status === 401 || response.status === 403) {
    throw new RadarUpstreamError(
      auth.usingApiKey ? "missing_key" : "radar_unavailable",
      503,
    );
  }

  if (response.status === 429) {
    throw new RadarUpstreamError("rate_limited", 429);
  }

  if (!response.ok) {
    throw new RadarUpstreamError("radar_unavailable", 503);
  }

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
        if (error.code === "rate_limited" && candidates.length > 1) {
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