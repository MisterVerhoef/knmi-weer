import { modelGridHourIndex } from "@/lib/model-grid/grid";
import { windArrowTowardsDeg, windSpeedToBeaufort } from "@/lib/weather/format";

import { atmosphereLevelById, type AtmosphereLevel } from "./constants";
import type { AtmosphereResponse, AtmosphereSample } from "./types";

/**
 * deck.gl IconLayer getAngle for the wind arrow: a clockwise bearing from
 * north (0° = screen up, matching the up-pointing icon). The arrow points
 * where the wind is going, so the meteorological "from" bearing is flipped
 * 180° — see windArrowTowardsDeg, the one convention for the whole app.
 */
export function windArrowAngleDeg(windDirectionDeg: number): number {
  return windArrowTowardsDeg(windDirectionDeg);
}

export function atmosphereHourIndex(times: string[], atMs: number): number {
  return modelGridHourIndex(times, atMs);
}

export function atmosphereSamplesAt(
  data: AtmosphereResponse,
  levelId: string,
  hourIndex: number,
): AtmosphereSample[] {
  const level = data.levels.find((item) => item.id === levelId);
  const heightM = level?.heightM ?? atmosphereLevelById(levelId)?.heightM ?? 0;
  if (hourIndex < 0 || hourIndex >= data.times.length) {
    return [];
  }
  const samples: AtmosphereSample[] = [];
  for (const point of data.points) {
    const series = point.levels[levelId];
    const temperatureC = series?.temperatureC[hourIndex];
    const windSpeedKmh = series?.windSpeedKmh[hourIndex];
    const windDirectionDeg = series?.windDirectionDeg[hourIndex];
    if (
      typeof temperatureC !== "number" ||
      typeof windSpeedKmh !== "number" ||
      typeof windDirectionDeg !== "number"
    ) {
      continue;
    }
    samples.push({
      id: point.id,
      latitude: point.latitude,
      longitude: point.longitude,
      heightM,
      temperatureC,
      windSpeedKmh,
      windDirectionDeg,
    });
  }
  return samples;
}

export function atmosphereArrowSize(windSpeedKmh: number): number {
  const bft = windSpeedToBeaufort(windSpeedKmh);
  return 18 + bft * 2;
}

/** Blue (cold) → amber → red (warm). */
export function atmosphereArrowColor(temperatureC: number): [number, number, number, number] {
  const stops: { t: number; c: [number, number, number] }[] = [
    { t: -10, c: [37, 99, 180] },
    { t: 0, c: [56, 132, 196] },
    { t: 10, c: [234, 179, 8] },
    { t: 22, c: [220, 38, 38] },
  ];
  if (temperatureC <= stops[0].t) {
    return [...stops[0].c, 230];
  }
  if (temperatureC >= stops[stops.length - 1].t) {
    return [...stops[stops.length - 1].c, 230];
  }
  for (let i = 1; i < stops.length; i += 1) {
    if (temperatureC <= stops[i].t) {
      const a = stops[i - 1];
      const b = stops[i];
      const u = (temperatureC - a.t) / (b.t - a.t);
      return [
        Math.round(a.c[0] + (b.c[0] - a.c[0]) * u),
        Math.round(a.c[1] + (b.c[1] - a.c[1]) * u),
        Math.round(a.c[2] + (b.c[2] - a.c[2]) * u),
        230,
      ];
    }
  }
  return [...stops[stops.length - 1].c, 230];
}

export function isPressureLevel(level: AtmosphereLevel): boolean {
  return level.kind === "pressure";
}

export function parseAtmosphereResponse(payload: unknown): AtmosphereResponse | null {
  if (!payload || typeof payload !== "object") {
    return null;
  }
  const data = payload as AtmosphereResponse;
  if (!Array.isArray(data.times) || !Array.isArray(data.points) || !Array.isArray(data.levels)) {
    return null;
  }
  return data;
}
