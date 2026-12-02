/**
 * Linear-interpolation percentile (inclusive, 0–100).
 * Returns null when there are no finite values.
 */
export function percentile(values: number[], p: number): number | null {
  const sorted = values.filter(Number.isFinite).slice().sort((a, b) => a - b);
  if (sorted.length === 0) {
    return null;
  }
  if (p <= 0) {
    return sorted[0] ?? null;
  }
  if (p >= 100) {
    return sorted[sorted.length - 1] ?? null;
  }
  const index = (sorted.length - 1) * (p / 100);
  const lo = Math.floor(index);
  const hi = Math.ceil(index);
  const low = sorted[lo];
  const high = sorted[hi];
  if (low == null) {
    return null;
  }
  if (hi === lo || high == null) {
    return low;
  }
  return low + (high - low) * (index - lo);
}

export function precipitationChancePercent(
  values: number[],
  thresholdMm: number,
): number | null {
  const finite = values.filter(Number.isFinite);
  if (finite.length === 0) {
    return null;
  }
  const wet = finite.filter((value) => value >= thresholdMm).length;
  return (wet / finite.length) * 100;
}

/**
 * Collect the control series plus `_memberNN` companions for one day index.
 */
export function collectMemberValues(
  daily: Record<string, (number | null)[] | string[] | undefined>,
  prefix: string,
  index: number,
): number[] {
  const values: number[] = [];
  const pattern = new RegExp(`^${escapeRegExp(prefix)}(?:_member\\d+)?$`);
  for (const [key, series] of Object.entries(daily)) {
    if (!pattern.test(key) || !Array.isArray(series)) {
      continue;
    }
    const value = series[index];
    if (typeof value === "number" && Number.isFinite(value)) {
      values.push(value);
    }
  }
  return values;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
