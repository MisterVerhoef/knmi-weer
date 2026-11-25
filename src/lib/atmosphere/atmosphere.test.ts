import { afterEach, describe, expect, it, vi } from "vitest";

import { windSpeedToBeaufort } from "@/lib/weather/format";

import {
  ATMOSPHERE_HEIGHT_LEVELS,
  ATMOSPHERE_PRESSURE_LEVELS,
  DEFAULT_ATMOSPHERE_LEVEL_ID,
  EUROPE_ATMOSPHERE_MODEL,
  NL_ATMOSPHERE_MODEL,
  atmosphereHourlyFields,
  atmosphereLevelCaption,
  atmosphereLevelById,
} from "./constants";
import {
  buildAtmosphereGridCoordinates,
  buildAtmosphereUrl,
  mapAtmospherePayload,
} from "./open-meteo";
import {
  ATMOSPHERE_TEMP_STOPS,
  atmosphereArrowColor,
  atmosphereArrowSize,
  atmosphereHourIndex,
  atmosphereSamplesAt,
  buildAtmosphereTempGradient,
  windArrowAngleDeg,
} from "./samples";

const points = [
  { id: "52.00_4.50", latitude: 52, longitude: 4.5 },
  { id: "52.30_5.10", latitude: 52.3, longitude: 5.1 },
];

function hourlyFor(prefix: string, temps: number[], speeds: number[], dirs: number[]) {
  return {
    [`temperature_${prefix}`]: temps,
    [`wind_speed_${prefix}`]: speeds,
    [`wind_direction_${prefix}`]: dirs,
  };
}

const times = [1_795_518_000, 1_795_521_600];

const nlPayload = points.map((point, index) => ({
  latitude: point.latitude,
  longitude: point.longitude,
  hourly: {
    time: times,
    ...hourlyFor("50m", [1.2 + index, 1.4], [20, 22], [90, 100]),
    ...hourlyFor("100m", [0.5, 0.6], [24, 26], [95, 105]),
    ...hourlyFor("200m", [-0.2, -0.1], [30, 28], [100, 110]),
    ...hourlyFor("300m", [-1, -0.8], [34, 32], [110, 120]),
  },
}));

const europePayload = points.map((point) => ({
  latitude: point.latitude,
  longitude: point.longitude,
  hourly: {
    time: times,
    ...hourlyFor("925hPa", [2, 2.2], [40, 38], [80, 85]),
    ...hourlyFor("850hPa", [0, -0.2], [26, 25], [90, 98]),
    ...hourlyFor("700hPa", [-8, -8.5], [50, 48], [260, 270]),
    ...hourlyFor("500hPa", [-20, -21], [70, 68], [250, 255]),
    ...hourlyFor("300hPa", [-40, -41], [90, 88], [240, 245]),
  },
}));

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("atmosphere levels", () => {
  it("labels pressure levels as the 5,5 km model", () => {
    const level = atmosphereLevelById("eu-850hPa");
    expect(level?.domainLabel).toBe("5,5 km-model");
    expect(atmosphereLevelCaption(level!)).toContain("5,5 km-model");
    expect(atmosphereLevelCaption(level!)).toContain("850 hPa");
  });

  it("keeps 50–300 m on the NL 2 km model", () => {
    expect(ATMOSPHERE_HEIGHT_LEVELS).toHaveLength(4);
    expect(ATMOSPHERE_HEIGHT_LEVELS.every((level) => level.model === NL_ATMOSPHERE_MODEL)).toBe(
      true,
    );
    expect(ATMOSPHERE_PRESSURE_LEVELS.every((level) => level.resolutionKm === 5.5)).toBe(true);
    expect(atmosphereLevelById(DEFAULT_ATMOSPHERE_LEVEL_ID)?.shortLabel).toBe("100 m");
  });
});

describe("buildAtmosphereUrl", () => {
  it("requests NL height fields from the 2 km model", () => {
    const url = new URL(buildAtmosphereUrl(points, NL_ATMOSPHERE_MODEL));
    expect(url.origin + url.pathname).toBe("https://api.open-meteo.com/v1/forecast");
    expect(url.searchParams.get("models")).toBe(NL_ATMOSPHERE_MODEL);
    expect(url.searchParams.get("hourly")).toBe(atmosphereHourlyFields(NL_ATMOSPHERE_MODEL));
    expect(url.searchParams.get("hourly")).toContain("wind_speed_100m");
    expect(url.searchParams.get("hourly")).not.toContain("hPa");
    expect(url.searchParams.has("apikey")).toBe(false);
  });

  it("requests pressure levels from the European 5,5 km model", () => {
    const url = new URL(buildAtmosphereUrl(points, EUROPE_ATMOSPHERE_MODEL));
    expect(url.searchParams.get("models")).toBe(EUROPE_ATMOSPHERE_MODEL);
    expect(url.searchParams.get("hourly")).toContain("temperature_850hPa");
    expect(url.searchParams.get("hourly")).toContain("wind_direction_300hPa");
  });
});

describe("grid size", () => {
  it("stays coarse enough for a phone (well under 200 points)", () => {
    const grid = buildAtmosphereGridCoordinates();
    expect(grid.length).toBeGreaterThan(40);
    expect(grid.length).toBeLessThan(160);
  });
});

describe("mapAtmospherePayload", () => {
  it("merges NL and Europe series onto the same grid", () => {
    const mapped = mapAtmospherePayload(nlPayload, europePayload, points, "2026-11-25T01:00:00.000Z");
    expect(mapped.times).toHaveLength(2);
    expect(mapped.points).toHaveLength(2);
    expect(mapped.points[0].levels["nl-100m"].temperatureC[0]).toBe(0.5);
    expect(mapped.points[0].levels["eu-850hPa"].windSpeedKmh[0]).toBe(26);
    expect(mapped.source.models).toEqual([NL_ATMOSPHERE_MODEL, EUROPE_ATMOSPHERE_MODEL]);
  });
});

describe("samples", () => {
  it("picks one hour and points the arrow downwind", () => {
    const mapped = mapAtmospherePayload(nlPayload, europePayload, points, "2026-11-25T01:00:00.000Z");
    const hour = atmosphereHourIndex(mapped.times, Date.parse(mapped.times[0]) + 60_000);
    const samples = atmosphereSamplesAt(mapped, "nl-50m", hour);
    expect(hour).toBe(0);
    expect(samples).toHaveLength(2);
    expect(samples[0].windDirectionDeg).toBe(90);
    // 90° = from the east. Towards is west (CSS 270°); deck.gl is CCW, so 90.
    expect(windArrowAngleDeg(90)).toBe(90);
    // 225° = ZW ("from"). Towards is NE (CSS 45°); deck.gl needs 315° CCW.
    expect(windArrowAngleDeg(225)).toBe(315);
    expect(atmosphereArrowColor(-12)[2]).toBeGreaterThan(atmosphereArrowColor(20)[2]);
  });

  it("carries the level label for the tooltip (height and pressure)", () => {
    const mapped = mapAtmospherePayload(nlPayload, europePayload, points, "2026-11-25T01:00:00.000Z");
    const hour = atmosphereHourIndex(mapped.times, Date.parse(mapped.times[0]));
    expect(atmosphereSamplesAt(mapped, "nl-100m", hour)[0].levelLabel).toBe("100 m");
    expect(atmosphereSamplesAt(mapped, "eu-850hPa", hour)[0].levelLabel).toBe("850 hPa");
  });
});

/**
 * Screen-space tip of an up-pointing icon after deck.gl's WebGL IconLayer
 * rotation (the shader MapLibre's overlay actually runs).
 *
 * The vertex shader rotates in y-up pixel space with
 *   x' =  cos θ · x + sin θ · y
 *   y' = -sin θ · x + cos θ · y
 * then flips y into clip space, where +y is up. θ = 0 keeps the tip up.
 * A positive θ therefore turns the arrow counter-clockwise.
 */
function deckArrowTipScreen(angleDeg: number): { x: number; y: number } {
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  // Texture tip sits at the top of the icon: (0, -1) before rotation.
  const x = 0;
  const y = -1;
  const xr = cos * x + sin * y;
  const yr = -sin * x + cos * y;
  return { x: xr, y: -yr };
}

describe("field arrow direction (Open-Meteo wind_direction is the source)", () => {
  it("points 270° (from the west) due east and 225° (from the southwest) northeast", () => {
    // 270° meteorological = wind FROM the west, so the arrow blows TO the east (→).
    const fromWest = deckArrowTipScreen(windArrowAngleDeg(270));
    expect(fromWest.x).toBeGreaterThan(0.9);
    expect(Math.abs(fromWest.y)).toBeLessThan(0.1);

    // 225° = FROM the southwest (ZW). The arrow blows TO the northeast (↗).
    const fromSouthwest = deckArrowTipScreen(windArrowAngleDeg(225));
    expect(fromSouthwest.x).toBeGreaterThan(0.5);
    expect(fromSouthwest.y).toBeGreaterThan(0.5);
  });
});

describe("arrow size by Beaufort", () => {
  it("grows clearly from calm to Bft 6+ without covering the map", () => {
    const calm = atmosphereArrowSize(0); // Bft 0
    const bft3 = atmosphereArrowSize(20); // Bft 3
    const bft6 = atmosphereArrowSize(48); // Bft 6
    const bft12 = atmosphereArrowSize(130); // Bft 12
    expect(calm).toBeLessThan(bft3);
    expect(bft3).toBeLessThan(bft6);
    expect(bft6).toBeLessThan(bft12);
    // Calm vs Bft 6 must be plainly visible (>= 10 px difference).
    expect(bft6 - calm).toBeGreaterThanOrEqual(10);
    // Stays inside the layer clamp (sizeMinPixels 16, sizeMaxPixels 44).
    expect(calm).toBeGreaterThanOrEqual(16);
    expect(bft12).toBeLessThanOrEqual(44);
  });

  it("is clearly longer at Bft 7 than at Bft 1", () => {
    const bft1 = atmosphereArrowSize(5); // 1–5 km/u
    const bft7 = atmosphereArrowSize(55); // 50–61 km/u
    expect(windSpeedToBeaufort(5)).toBe(1);
    expect(windSpeedToBeaufort(55)).toBe(7);
    expect(bft7).toBeGreaterThan(bft1);
    expect(bft7 - bft1).toBeGreaterThanOrEqual(10);
    expect(bft1).toBeGreaterThanOrEqual(16);
    expect(bft7).toBeLessThanOrEqual(44);
  });
});

describe("temperature legend scale", () => {
  it("uses exactly the arrow colour stops", () => {
    const gradient = buildAtmosphereTempGradient();
    expect(gradient).toContain("linear-gradient(to right");
    for (const stop of ATMOSPHERE_TEMP_STOPS) {
      expect(gradient).toContain(`rgb(${stop.c[0]} ${stop.c[1]} ${stop.c[2]})`);
    }
    // Cold end first, warm end last.
    expect(gradient.indexOf("rgb(37 99 180)")).toBeLessThan(
      gradient.indexOf("rgb(220 38 38)"),
    );
  });

  it("interpolates between the stops like atmosphereArrowColor", () => {
    // 5 °C sits halfway between the 0 °C and 10 °C stops.
    const color = atmosphereArrowColor(5);
    const mid = [
      Math.round((56 + 234) / 2),
      Math.round((132 + 179) / 2),
      Math.round((196 + 8) / 2),
    ];
    expect(color[0]).toBe(mid[0]);
    expect(color[1]).toBe(mid[1]);
    expect(color[2]).toBe(mid[2]);
  });
});
