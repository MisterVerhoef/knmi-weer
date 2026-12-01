import { modelGridHourIndex } from "@/lib/model-grid/grid";

import { CLOUDS_STEP_LAT, CLOUDS_STEP_LON, cloudBandById } from "./constants";
import type { CloudSample, CloudsResponse } from "./types";

/** Skip nearly clear cells so the map stays readable. */
export const CLOUD_MIN_COVER_PCT = 8;

/** Stops for the Dutch "Bewolking (%)" legend, matching cloudFillColor. */
export const CLOUD_COVER_STOPS = [0, 25, 50, 75, 100] as const;

export function cloudsHourIndex(times: string[], atMs: number): number {
  return modelGridHourIndex(times, atMs);
}

/**
 * Tiny overlap on each side of a cell so antialiasing does not leave a
 * hairline crack between neighbouring cells. The cells still tile the
 * same coarse grid; only the edges overlap slightly.
 */
export const CLOUD_CELL_OVERLAP = 1.01;

export function cloudCellPolygon(
  longitude: number,
  latitude: number,
  heightM: number,
): [number, number, number][] {
  const dLon = (CLOUDS_STEP_LON / 2) * CLOUD_CELL_OVERLAP;
  const dLat = (CLOUDS_STEP_LAT / 2) * CLOUD_CELL_OVERLAP;
  return [
    [longitude - dLon, latitude - dLat, heightM],
    [longitude + dLon, latitude - dLat, heightM],
    [longitude + dLon, latitude + dLat, heightM],
    [longitude - dLon, latitude + dLat, heightM],
  ];
}

/**
 * Blue-grey anchors for the cover scale: nearly transparent slate at 0 %,
 * clearly visible mid blue-grey at 25 %, stepping to a darker slate at
 * 100 %. Alpha is capped at 102 (0.40) so place names and precipitation
 * colours stay readable even at full cover, in 2D, 3D and on small screens.
 * One ramp drives both the deck.gl cells and the legend gradient.
 */
const CLOUD_FILL_RAMP: ReadonlyArray<readonly [number, number, number, number, number]> = [
  [0, 168, 178, 190, 36],
  [25, 104, 120, 142, 80],
  [50, 80, 98, 128, 88],
  [75, 58, 72, 100, 96],
  [100, 40, 50, 72, 102],
];

/** Blue-grey ramp as cover goes from 0 to 100 %: darker per step, with a modest, capped opacity rise. */
export function cloudFillColor(coverPct: number): [number, number, number, number] {
  const pct = Math.min(100, Math.max(0, coverPct));
  let lower = CLOUD_FILL_RAMP[0];
  let upper = CLOUD_FILL_RAMP[CLOUD_FILL_RAMP.length - 1];
  for (let i = 0; i < CLOUD_FILL_RAMP.length - 1; i += 1) {
    const from = CLOUD_FILL_RAMP[i];
    const to = CLOUD_FILL_RAMP[i + 1];
    if (pct >= from[0] && pct <= to[0]) {
      lower = from;
      upper = to;
      break;
    }
  }
  const span = upper[0] - lower[0];
  const f = span === 0 ? 0 : (pct - lower[0]) / span;
  return [
    Math.round(lower[1] + (upper[1] - lower[1]) * f),
    Math.round(lower[2] + (upper[2] - lower[2]) * f),
    Math.round(lower[3] + (upper[3] - lower[3]) * f),
    Math.round(lower[4] + (upper[4] - lower[4]) * f),
  ];
}

export function buildCloudCoverGradient(): string {
  // Stepped swatches so 0 / 25 / 50 / 75 / 100 stay distinct in the legend,
  // using the same colours and alpha as the map cells.
  const parts: string[] = [];
  for (let i = 0; i < CLOUD_COVER_STOPS.length; i += 1) {
    const stop = CLOUD_COVER_STOPS[i];
    const [r, g, b, a] = cloudFillColor(stop);
    const color = `rgba(${r},${g},${b},${(a / 255).toFixed(3)})`;
    const start = i === 0 ? 0 : (CLOUD_COVER_STOPS[i - 1] + stop) / 2;
    const end =
      i === CLOUD_COVER_STOPS.length - 1
        ? 100
        : (stop + CLOUD_COVER_STOPS[i + 1]) / 2;
    parts.push(`${color} ${start}%`, `${color} ${stop}%`, `${color} ${end}%`);
  }
  return `linear-gradient(to right, ${parts.join(", ")})`;
}

export function cloudSamplesAt(
  data: CloudsResponse,
  bandId: string,
  hourIndex: number,
): CloudSample[] {
  const band = cloudBandById(bandId);
  if (!band || hourIndex < 0) {
    return [];
  }
  const samples: CloudSample[] = [];
  for (const point of data.points) {
    const series = point.bands[band.id];
    const cover = series?.coverPct[hourIndex];
    if (typeof cover !== "number" || cover < CLOUD_MIN_COVER_PCT) {
      continue;
    }
    samples.push({
      id: `${point.id}-${band.id}`,
      latitude: point.latitude,
      longitude: point.longitude,
      heightM: band.heightM,
      bandId: band.id,
      bandLabel: band.longLabel,
      coverPct: Math.round(cover),
      validTime: data.times[hourIndex],
    });
  }
  return samples;
}

/** Cell under a map lng/lat, or null. Prefers the closest cell centre. */
export function cloudSampleAtLngLat(
  samples: CloudSample[],
  longitude: number,
  latitude: number,
): CloudSample | null {
  const halfLon = (CLOUDS_STEP_LON / 2) * CLOUD_CELL_OVERLAP;
  const halfLat = (CLOUDS_STEP_LAT / 2) * CLOUD_CELL_OVERLAP;
  let best: CloudSample | null = null;
  let bestDist = Infinity;
  for (const sample of samples) {
    const dLon = Math.abs(sample.longitude - longitude);
    const dLat = Math.abs(sample.latitude - latitude);
    if (dLon <= halfLon && dLat <= halfLat) {
      const dist = dLon * dLon + dLat * dLat;
      if (dist < bestDist) {
        best = sample;
        bestDist = dist;
      }
    }
  }
  return best;
}

export function parseCloudsResponse(body: unknown): CloudsResponse | null {
  if (!body || typeof body !== "object") {
    return null;
  }
  const data = body as CloudsResponse;
  if (!Array.isArray(data.times) || !Array.isArray(data.points) || !Array.isArray(data.bands)) {
    return null;
  }
  if (data.times.length === 0 || data.points.length === 0) {
    return null;
  }
  return data;
}
