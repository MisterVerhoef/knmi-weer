import { modelGridHourIndex } from "@/lib/model-grid/grid";
import { windArrowTowardsDeg, windSpeedToBeaufort } from "@/lib/weather/format";

import { atmosphereLevelById, type AtmosphereLevel } from "./constants";
import type { AtmosphereResponse, AtmosphereSample } from "./types";

/**
 * deck.gl IconLayer `getAngle` for the wind arrow.
 *
 * Open-Meteo `wind_direction` is the meteorological source bearing (where the
 * wind comes FROM). The drawn arrow points where it blows TO, the same
 * bearing as the station chips and the card icons (`windArrowTowardsDeg`:
 * 0° = north, clockwise). CSS `rotate()` is clockwise too, but the WebGL
 * IconLayer shader (the one MapLibre's overlay runs) rotates an up-pointing
 * icon counter-clockwise and then flips y into clip space. Passing the
 * clockwise bearing straight through mirrors every arrow, so the layer gets
 * the opposite angle: 270° from the west → 270 (CCW) = east; 225° from the
 * southwest → 315 (CCW) = northeast.
 */
export function windArrowAngleDeg(windDirectionDeg: number): number {
  return (360 - windArrowTowardsDeg(windDirectionDeg)) % 360;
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
  const levelLabel =
    level?.shortLabel ?? atmosphereLevelById(levelId)?.shortLabel ?? `${heightM} m`;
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
      levelLabel,
      temperatureC,
      windSpeedKmh,
      windDirectionDeg,
    });
  }
  return samples;
}

/**
 * Arrow length in px: clearly longer with stronger wind, so calm vs Bft 6+
 * is readable at a glance (Bft 0 ≈ 16 px, Bft 6 ≈ 29 px, Bft 12 = 44 px,
 * clamped by the layer's sizeMinPixels/sizeMaxPixels).
 */
export function atmosphereArrowSize(windSpeedKmh: number): number {
  const bft = windSpeedToBeaufort(windSpeedKmh);
  return Math.max(16, Math.round(14 + bft * 2.5));
}

/** Temperature colour stops shared by the arrows and the legend scale. */
export type AtmosphereTempStop = { t: number; c: [number, number, number] };

export const ATMOSPHERE_TEMP_STOPS: AtmosphereTempStop[] = [
  { t: -10, c: [37, 99, 180] },
  { t: 0, c: [56, 132, 196] },
  { t: 10, c: [234, 179, 8] },
  { t: 22, c: [220, 38, 38] },
];

/** Blue (cold) → amber → red (warm). */
export function atmosphereArrowColor(temperatureC: number): [number, number, number, number] {
  const stops = ATMOSPHERE_TEMP_STOPS;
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

/** Legend gradient (°C) with exactly the arrow colour stops. */
export function buildAtmosphereTempGradient(): string {
  const min = ATMOSPHERE_TEMP_STOPS[0].t;
  const max = ATMOSPHERE_TEMP_STOPS[ATMOSPHERE_TEMP_STOPS.length - 1].t;
  const parts = ATMOSPHERE_TEMP_STOPS.map((stop) => {
    const pct = ((stop.t - min) / (max - min)) * 100;
    return `rgb(${stop.c[0]} ${stop.c[1]} ${stop.c[2]}) ${pct.toFixed(1)}%`;
  });
  return `linear-gradient(to right, ${parts.join(", ")})`;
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
