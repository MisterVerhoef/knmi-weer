import { describe, expect, it } from "vitest";

import type { ModelGridValue } from "@/lib/model-grid/types";

import { nearestModelCondition, withModelConditions } from "./station-conditions";
import type { MapStation } from "./types";

const grid: ModelGridValue[] = [
  { id: "a", latitude: 52.1, longitude: 5.1, temperatureC: 8, weatherCode: 95, isDay: true },
  { id: "b", latitude: 52.3, longitude: 4.8, temperatureC: 9, weatherCode: 0, isDay: false },
  { id: "c", latitude: 52.12, longitude: 5.18, temperatureC: 9, weatherCode: null, isDay: true },
];

const station: MapStation = {
  id: "06260",
  name: "De Bilt",
  latitude: 52.1,
  longitude: 5.18,
  observation: { time: "2026-11-24T20:00:00Z", temperatureC: 8 },
};

describe("nearestModelCondition", () => {
  it("takes the nearest point that has a weather code", () => {
    expect(nearestModelCondition(52.1, 5.18, grid)).toEqual({
      code: 95,
      isDay: true,
      source: "model",
    });
    expect(nearestModelCondition(52.31, 4.79, grid)).toEqual({
      code: 0,
      isDay: false,
      source: "model",
    });
  });

  it("returns null far away from the grid (e.g. offshore platforms)", () => {
    expect(nearestModelCondition(54.9, 4.0, grid)).toBeNull();
  });

  it("falls back to a sun-elevation check when is_day is unknown (never assumes day)", () => {
    const [point] = grid;
    const unknown = [{ ...point!, isDay: null }];
    // 12:00 UTC = 13:00 in the Netherlands: day. 22:00 UTC = 23:00: night.
    expect(
      nearestModelCondition(52.1, 5.1, unknown, undefined, new Date("2026-11-24T12:00:00Z"))
        ?.isDay,
    ).toBe(true);
    expect(
      nearestModelCondition(52.1, 5.1, unknown, undefined, new Date("2026-11-24T22:00:00Z"))
        ?.isDay,
    ).toBe(false);
  });
});

describe("withModelConditions", () => {
  it("attaches the condition and keeps the list identical without model data", () => {
    const list = [station];
    expect(withModelConditions(list, [])).toBe(list);
    expect(withModelConditions(list, grid)[0]?.condition?.code).toBe(95);
  });

  it("passes the model valid time through to the condition", () => {
    const [withTime] = withModelConditions([station], grid, "2026-11-24T12:00:00.000Z");
    expect(withTime?.condition).toEqual({
      code: 95,
      isDay: true,
      source: "model",
      validTime: "2026-11-24T12:00:00.000Z",
    });
    expect(withModelConditions([station], grid)[0]?.condition?.validTime).toBeNull();
  });
});
