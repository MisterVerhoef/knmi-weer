const FIVE_MINUTES_MS = 5 * 60 * 1000;

/** Parse WMS Dimension interval (e.g. PT5M). */
export function parseIsoPeriodToMs(period: string): number | null {
  const normalized = period.trim().toUpperCase();
  if (normalized === "PT5M") {
    return FIVE_MINUTES_MS;
  }
  const match = /^PT(\d+)M$/.exec(normalized);
  if (match) {
    const minutes = Number(match[1]);
    if (Number.isFinite(minutes) && minutes > 0) {
      return minutes * 60 * 1000;
    }
  }
  return null;
}

/**
 * Expand a WMS time dimension value `start/end/period` into ISO8601 UTC instants.
 */
export function expandWmsTimeDimension(
  dimensionValue: string,
  options?: { maxFrames?: number; sinceMs?: number },
): string[] {
  const parts = dimensionValue.trim().split("/");
  if (parts.length !== 3) {
    return [];
  }

  const [startRaw, endRaw, periodRaw] = parts;
  const start = new Date(startRaw);
  const end = new Date(endRaw);
  const stepMs = parseIsoPeriodToMs(periodRaw);

  if (
    Number.isNaN(start.getTime()) ||
    Number.isNaN(end.getTime()) ||
    stepMs === null ||
    end.getTime() < start.getTime()
  ) {
    return [];
  }

  const sinceBoundary =
    options?.sinceMs !== undefined
      ? end.getTime() - options.sinceMs
      : start.getTime();

  const frames: string[] = [];
  for (let t = start.getTime(); t <= end.getTime(); t += stepMs) {
    if (t < sinceBoundary) {
      continue;
    }
    frames.push(new Date(t).toISOString().replace(/\.\d{3}Z$/, "Z"));
  }

  const maxFrames = options?.maxFrames;
  if (maxFrames !== undefined && frames.length > maxFrames) {
    return frames.slice(frames.length - maxFrames);
  }

  return frames;
}

/** RFC3339 instant on a 5-minute grid (UTC, Z suffix). */
export function isValidRadarFrameTime(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00Z$/.test(value)) {
    return false;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return false;
  }
  return date.getUTCMinutes() % 5 === 0 && date.getUTCSeconds() === 0;
}