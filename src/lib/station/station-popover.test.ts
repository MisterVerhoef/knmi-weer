import { describe, expect, it } from "vitest";

import {
  clampStationPopoverPlacement,
  parseChromeBottomPx,
  stationObservationSummary,
} from "./station-popover";
import type { MapStation } from "./types";

const station: MapStation = {
  id: "0-20000-0-06260",
  name: "De Bilt",
  latitude: 52.101,
  longitude: 5.177,
  observation: {
    time: "2026-11-19T17:10:00Z",
    temperatureC: 11.4,
    windSpeed10mKmh: 18.2,
    windDirectionDeg: 225,
    precipitationLastHourMm: 0.2,
  },
};

describe("stationObservationSummary", () => {
  it("formats time (Europe/Amsterdam), temperature, wind and precipitation", () => {
    const summary = stationObservationSummary(station);
    // 17:10Z = 18:10 in Europe/Amsterdam (winter time, CET = UTC+1).
    expect(summary.measuredAt).toBe("18:10");
    expect(summary.temperature).toBe("11 °C");
    expect(summary.wind).toBe("Bft 3 (matig) · ZW");
    expect(summary.precipitationLastHour).toBe("0,2 mm");
  });

  it("omits missing values", () => {
    const sparse: MapStation = {
      ...station,
      observation: { time: "2026-11-19T17:10:00Z", windSpeed10mKmh: 5.4 },
    };
    const summary = stationObservationSummary(sparse);
    expect(summary.temperature).toBeNull();
    expect(summary.wind).toBe("Bft 1 (zwak)");
    expect(summary.precipitationLastHour).toBeNull();
  });

  it("keeps wind speed without a compass point when direction is missing", () => {
    const noDir: MapStation = {
      ...station,
      observation: { time: "2026-11-19T17:10:00Z", windSpeed10mKmh: 12, windDirectionDeg: undefined },
    };
    expect(stationObservationSummary(noDir).wind).toBe("Bft 3 (matig)");
  });
});

describe("parseChromeBottomPx", () => {
  it("parses a px value", () => {
    expect(parseChromeBottomPx("112px")).toBe(112);
    expect(parseChromeBottomPx(" 7.5px ")).toBe(7.5);
  });

  it("returns 0 for empty or non-px values", () => {
    expect(parseChromeBottomPx("")).toBe(0);
    expect(parseChromeBottomPx(null)).toBe(0);
    expect(parseChromeBottomPx(undefined)).toBe(0);
    expect(parseChromeBottomPx("7rem")).toBe(0);
  });

  it("never returns a negative value", () => {
    expect(parseChromeBottomPx("-20px")).toBe(0);
  });
});

describe("clampStationPopoverPlacement", () => {
  const base = {
    pointX: 400,
    pointY: 300,
    popoverWidth: 200,
    popoverHeight: 120,
    containerWidth: 800,
    containerHeight: 600,
  };

  it("prefers above the marker, horizontally centered on it", () => {
    expect(clampStationPopoverPlacement(base)).toEqual({
      left: 300,
      top: 300 - 28 - 10 - 120,
    });
  });

  it("clamps horizontally inside the container", () => {
    const left = clampStationPopoverPlacement({ ...base, pointX: 10 });
    expect(left.left).toBe(8);
    const right = clampStationPopoverPlacement({ ...base, pointX: 795 });
    expect(right.left).toBe(800 - 200 - 8);
  });

  it("falls back below the marker when there is no room above", () => {
    const placement = clampStationPopoverPlacement({ ...base, pointY: 60 });
    expect(placement.top).toBe(60 + 10);
  });

  it("respects the bottom reserve (sheet peek area)", () => {
    const placement = clampStationPopoverPlacement({
      ...base,
      pointY: 590,
      bottomReserve: 112,
    });
    // maxTop = 600 - 112 - 120 - 8 = 360; above = 590-28-10-120 = 432 > 360
    // -> below = 600 -> clamped to 360.
    expect(placement.top).toBe(360);
  });

  it("keeps the popover inside when the container is smaller than the popover", () => {
    const placement = clampStationPopoverPlacement({
      ...base,
      containerWidth: 150,
      containerHeight: 100,
      bottomReserve: 40,
    });
    expect(placement.left).toBe(8);
    expect(placement.top).toBe(8);
  });

  it("rounds the result to whole pixels", () => {
    const placement = clampStationPopoverPlacement({
      ...base,
      pointX: 401,
      popoverWidth: 201,
    });
    expect(placement.left).toBe(Math.round(401 - 201 / 2));
    expect(Number.isInteger(placement.top)).toBe(true);
  });
});

describe("clampStationPopoverPlacement avoids overlay chrome", () => {
  it("goes below the marker when the search card covers the spot above", () => {
    const placement = clampStationPopoverPlacement({
      pointX: 300,
      pointY: 200,
      popoverWidth: 140,
      popoverHeight: 80,
      containerWidth: 800,
      containerHeight: 600,
      avoid: [{ left: 0, top: 0, right: 360, bottom: 150 }],
    });
    expect(placement.top).toBeGreaterThanOrEqual(200);
  });
});

describe("stationObservationSummary condition", () => {
  it("names the model weather picture, or null without one", () => {
    expect(stationObservationSummary(station).condition).toBeNull();
    expect(stationObservationSummary(station).conditionTime).toBeNull();
    expect(
      stationObservationSummary({
        ...station,
        condition: { code: 81, isDay: true, source: "model" },
      }).condition,
    ).toBe("Buien");
  });

  it("formats the model valid time of the condition in Europe/Amsterdam", () => {
    const summary = stationObservationSummary({
      ...station,
      condition: {
        code: 3,
        isDay: false,
        source: "model",
        validTime: "2026-11-19T14:00:00Z",
      },
    });
    expect(summary.condition).toBe("Bewolkt");
    // 14:00 UTC = 15:00 in Europe/Amsterdam (winter time, CET = UTC+1).
    expect(summary.conditionTime).toBe("model 15:00");
  });
});
