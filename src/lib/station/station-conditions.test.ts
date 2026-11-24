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

  it("treats an unknown is_day as day", () => {
    const [point] = grid;
    expect(
      nearestModelCondition(52.1, 5.1, [{ ...point!, isDay: null }])?.isDay,
    ).toBe(true);
  });
});

describe("withModelConditions", () => {
  it("attaches the condition and keeps the list identical without model data", () => {
    const list = [station];
    expect(withModelConditions(list, [])).toBe(list);
    expect(withModelConditions(list, grid)[0]?.condition?.code).toBe(95);
  });
});
