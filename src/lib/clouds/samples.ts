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

export function cloudCellPolygon(
  longitude: number,
  latitude: number,
  heightM: number,
): [number, number, number][] {
  // Leave a hairline gap so neighbouring cells do not smear together.
  const dLon = (CLOUDS_STEP_LON / 2) * 0.92;
  const dLat = (CLOUDS_STEP_LAT / 2) * 0.92;
  return [
    [longitude - dLon, latitude - dLat, heightM],
    [longitude + dLon, latitude - dLat, heightM],
    [longitude + dLon, latitude + dLat, heightM],
    [longitude - dLon, latitude + dLat, heightM],
  ];
}

/** Light sky-blue → opaque white-grey as cover goes from 0 to 100 %. */
export function cloudFillColor(coverPct: number): [number, number, number, number] {
  const t = Math.min(1, Math.max(0, coverPct / 100));
  const r = Math.round(186 + t * 69);
  const g = Math.round(204 + t * 51);
  const b = Math.round(222 + t * 33);
  const a = Math.round(30 + t * 170);
  return [r, g, b, a];
}

export function buildCloudCoverGradient(): string {
  const parts = CLOUD_COVER_STOPS.map((stop) => {
    const [r, g, b, a] = cloudFillColor(stop);
    const pct = stop;
    return `rgba(${r},${g},${b},${(a / 255).toFixed(3)}) ${pct}%`;
  });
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
    });
  }
  return samples;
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
