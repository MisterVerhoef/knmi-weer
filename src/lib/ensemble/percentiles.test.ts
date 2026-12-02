import { describe, expect, it } from "vitest";

import {
  collectMemberValues,
  percentile,
  precipitationChancePercent,
} from "./percentiles";

describe("percentile", () => {
  it("returns null for an empty list", () => {
    expect(percentile([], 50)).toBeNull();
  });

  it("returns the only value at any percentile", () => {
    expect(percentile([7], 10)).toBe(7);
    expect(percentile([7], 90)).toBe(7);
  });

  it("interpolates the 10th and 90th of eleven equally spaced values", () => {
    const values = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
    expect(percentile(values, 10)).toBe(10);
    expect(percentile(values, 50)).toBe(50);
    expect(percentile(values, 90)).toBe(90);
  });

  it("ignores non-finite values", () => {
    expect(percentile([1, Number.NaN, 3], 0)).toBe(1);
    expect(percentile([1, Number.POSITIVE_INFINITY, 3], 100)).toBe(3);
  });
});

describe("precipitationChancePercent", () => {
  it("returns the share of members at or above the threshold", () => {
    expect(precipitationChancePercent([0, 0, 0.1, 2], 0.1)).toBe(50);
  });

  it("returns null without finite values", () => {
    expect(precipitationChancePercent([], 0.1)).toBeNull();
  });
});

describe("collectMemberValues", () => {
  it("collects the control series and _member companions for one day", () => {
    const daily = {
      time: ["2026-12-04", "2026-12-05"],
      temperature_2m_min: [3, 1],
      temperature_2m_min_member01: [2, 0],
      temperature_2m_min_member02: [4, -1],
      temperature_2m_max: [8, 6],
      precipitation_sum: [0, 1],
    };
    expect(collectMemberValues(daily, "temperature_2m_min", 0).sort((a, b) => a - b)).toEqual([
      2, 3, 4,
    ]);
    expect(collectMemberValues(daily, "temperature_2m_min", 1).sort((a, b) => a - b)).toEqual([
      -1, 0, 1,
    ]);
  });

  it("skips nulls and unrelated keys", () => {
    const daily = {
      temperature_2m_min: [5, null],
      temperature_2m_min_member01: [null, 2],
      temperature_2m_min_mean: [9, 9],
      temperature_2m_max: [10, 10],
    };
    expect(collectMemberValues(daily, "temperature_2m_min", 0)).toEqual([5]);
    expect(collectMemberValues(daily, "temperature_2m_min", 1)).toEqual([2]);
  });
});
