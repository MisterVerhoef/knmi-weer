import {
  FORECAST_LAYER,
  FORECAST_MAX_REFERENCE_AGE_MS,
  FORECAST_STEP_COUNT,
  FORECAST_STEP_MINUTES,
} from "./constants";
import { isValidRadarFrameTime } from "./parse-time";

const STEP_MS = FORECAST_STEP_MINUTES * 60 * 1000;

/** How far a reference (issue) time may lie in the future. */
const MAX_REFERENCE_FUTURE_MS = 10 * 60 * 1000;

export type ForecastDimensions = {
  /** Default `reference_time` (latest forecast issue time). */
  referenceTimeDefault: string;
  /** End of the `reference_time` dimension range. */
  referenceTimeEnd: string;
  /** End of the `time` dimension range (latest valid forecast time). */
  timeEnd: string;
};

function parseDimensionRange(value: string): { start: string; end: string; period: string } | null {
  const parts = value.trim().split("/");
  if (parts.length !== 3) {
    return null;
  }
  const [start, end, period] = parts.map((p) => p.trim());
  if (!start || !end || !period) {
    return null;
  }
  return { start, end, period };
}

/**
 * Finds the FORECAST_LAYER `<Layer>` block in WMS GetCapabilities XML
 * (namespace-less tags) and parses its `reference_time` and `time` Dimensions.
 */
export function parseForecastDimensions(
  capabilitiesXml: string,
): ForecastDimensions | null {
  const nameToken = `<Name>${FORECAST_LAYER}</Name>`;
  const start = capabilitiesXml.indexOf(nameToken);
  if (start === -1) {
    return null;
  }

  // The layer's own Dimensions appear before any nested/sibling layer Name.
  const rest = capabilitiesXml.slice(start + nameToken.length);
  const nextName = rest.indexOf("<Name>");
  const block = nextName === -1 ? rest : rest.slice(0, nextName);

  let referenceAttrs = "";
  let referenceValue = "";
  let timeValue = "";

  const dimensionPattern = /<Dimension\b([^>]*)>([^<]*)<\/Dimension>/gi;
  for (const match of block.matchAll(dimensionPattern)) {
    const attrs = match[1];
    const value = match[2].trim();
    const nameMatch = /name="([^"]+)"/i.exec(attrs);
    if (!nameMatch) {
      continue;
    }
    if (nameMatch[1] === "reference_time") {
      referenceAttrs = attrs;
      referenceValue = value;
    } else if (nameMatch[1] === "time") {
      timeValue = value;
    }
  }

  if (!referenceValue || !timeValue) {
    return null;
  }

  const referenceRange = parseDimensionRange(referenceValue);
  const timeRange = parseDimensionRange(timeValue);
  if (!referenceRange || !timeRange) {
    return null;
  }

  const referenceTimeEnd = referenceRange.end;
  const timeEnd = timeRange.end;

  const defaultMatch = /default="([^"]+)"/i.exec(referenceAttrs);
  const referenceTimeDefault = (
    defaultMatch?.[1]?.trim() || referenceTimeEnd
  ).replace(/\.\d{3}Z$/, "Z");

  if (
    !isValidRadarFrameTime(referenceTimeDefault) ||
    Number.isNaN(new Date(referenceTimeEnd).getTime()) ||
    Number.isNaN(new Date(timeEnd).getTime())
  ) {
    return null;
  }

  return { referenceTimeDefault, referenceTimeEnd, timeEnd };
}

function toGridIso(ms: number): string {
  return new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");
}

/**
 * The 25 valid forecast times for a forecast issued at `referenceIso`:
 * R+0, R+5, ..., R+120 min (ISO8601 UTC, Z suffix, no millis).
 */
export function buildForecastTimes(referenceIso: string): string[] {
  const referenceMs = new Date(referenceIso).getTime();
  if (Number.isNaN(referenceMs)) {
    return [];
  }

  const times: string[] = [];
  for (let step = 0; step < FORECAST_STEP_COUNT; step += 1) {
    times.push(toGridIso(referenceMs + step * STEP_MS));
  }
  return times;
}

/**
 * True only if both instants are valid 5-minute-grid UTC times, `time` is
 * reference + k*5min with k in 0..24, and the reference is not more than
 * 10 minutes in the future and not older than FORECAST_MAX_REFERENCE_AGE_MS.
 */
export function isValidForecastRequest(
  reference: string,
  time: string,
  now: Date = new Date(),
): boolean {
  if (!isValidRadarFrameTime(reference) || !isValidRadarFrameTime(time)) {
    return false;
  }

  const referenceMs = new Date(reference).getTime();
  const timeMs = new Date(time).getTime();
  const nowMs = now.getTime();

  const leadMs = timeMs - referenceMs;
  if (leadMs < 0 || leadMs % STEP_MS !== 0) {
    return false;
  }
  const step = leadMs / STEP_MS;
  if (step > FORECAST_STEP_COUNT - 1) {
    return false;
  }

  if (referenceMs > nowMs + MAX_REFERENCE_FUTURE_MS) {
    return false;
  }
  if (nowMs - referenceMs > FORECAST_MAX_REFERENCE_AGE_MS) {
    return false;
  }

  return true;
}

/** Lead time in whole minutes of `time` relative to the forecast `reference`. */
export function forecastLeadMinutes(reference: string, time: string): number {
  const leadMs = new Date(time).getTime() - new Date(reference).getTime();
  return Math.round(leadMs / 60_000);
}

/** Colon-free cache key for an immutable forecast frame. */
export function forecastCacheKey(reference: string, time: string): string {
  const ref = reference.replace(/:/g, "_");
  const t = time.replace(/:/g, "_");
  return `fc_${ref}_${t}`;
}
