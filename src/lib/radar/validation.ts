import {
  RADAR_FRAME_HEIGHT,
  RADAR_FRAME_WIDTH,
  RADAR_LAYER,
  RADAR_LAYER_WHITELIST,
  RADAR_MAX_HEIGHT,
  RADAR_MAX_WIDTH,
  RADAR_NL_BBOX,
  RADAR_STYLE,
  RADAR_STYLE_WHITELIST,
} from "./constants";
import type { RadarErrorCode } from "./errors";
import { isValidRadarFrameTime } from "./parse-time";

export type RadarValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; code: RadarErrorCode; message: string };

export function assertWhitelistedLayer(layer: string): RadarValidationResult<string> {
  if (!(RADAR_LAYER_WHITELIST as readonly string[]).includes(layer)) {
    return {
      ok: false,
      code: "invalid_params",
      message: "Layer is not allowed.",
    };
  }
  return { ok: true, value: layer };
}

export function assertWhitelistedStyle(style: string): RadarValidationResult<string> {
  if (!(RADAR_STYLE_WHITELIST as readonly string[]).includes(style)) {
    return {
      ok: false,
      code: "invalid_params",
      message: "Style is not allowed.",
    };
  }
  return { ok: true, value: style };
}

export function parseRadarFrameQuery(searchParams: URLSearchParams): RadarValidationResult<{
  time: string;
  width: number;
  height: number;
  layer: string;
  style: string;
}> {
  const time = searchParams.get("time")?.trim() ?? "";
  if (!isValidRadarFrameTime(time)) {
    return {
      ok: false,
      code: "invalid_params",
      message: "Parameter time must be a valid 5-minute ISO8601 instant (UTC).",
    };
  }

  const layer = searchParams.get("layer")?.trim() || RADAR_LAYER;
  const layerCheck = assertWhitelistedLayer(layer);
  if (!layerCheck.ok) {
    return layerCheck;
  }

  const style = searchParams.get("style")?.trim() || RADAR_STYLE;
  const styleCheck = assertWhitelistedStyle(style);
  if (!styleCheck.ok) {
    return styleCheck;
  }

  const widthRaw = searchParams.get("width");
  const heightRaw = searchParams.get("height");
  const width = widthRaw === null ? RADAR_FRAME_WIDTH : Number(widthRaw);
  const height = heightRaw === null ? RADAR_FRAME_HEIGHT : Number(heightRaw);

  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width < 64 ||
    height < 64 ||
    width > RADAR_MAX_WIDTH ||
    height > RADAR_MAX_HEIGHT
  ) {
    return {
      ok: false,
      code: "invalid_params",
      message: "Image width and height must be between 64 and 1024.",
    };
  }

  return {
    ok: true,
    value: { time, width, height, layer, style },
  };
}

export function parseRadarBboxQuery(
  searchParams: URLSearchParams,
): RadarValidationResult<{ minLon: number; minLat: number; maxLon: number; maxLat: number }> {
  const bboxRaw = searchParams.get("bbox");
  if (bboxRaw === null) {
    return { ok: true, value: { ...RADAR_NL_BBOX } };
  }

  const parts = bboxRaw.split(",").map((p) => Number(p.trim()));
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) {
    return {
      ok: false,
      code: "invalid_params",
      message: "bbox must be four comma-separated numbers.",
    };
  }

  const [minLon, minLat, maxLon, maxLat] = parts;

  if (
    minLon < RADAR_NL_BBOX.minLon ||
    maxLon > RADAR_NL_BBOX.maxLon ||
    minLat < RADAR_NL_BBOX.minLat ||
    maxLat > RADAR_NL_BBOX.maxLat ||
    minLon >= maxLon ||
    minLat >= maxLat
  ) {
    return {
      ok: false,
      code: "invalid_params",
      message: "bbox must lie within the Netherlands radar extent.",
    };
  }

  return { ok: true, value: { minLon, minLat, maxLon, maxLat } };
}

/** Cache key fragment for immutable radar frames. */
export function radarFrameCacheKey(time: string): string {
  return time.replace(/:/g, "_");
}