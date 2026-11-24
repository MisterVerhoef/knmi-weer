import { describe, expect, it } from "vitest";

import { MODEL_GRID_BOUNDS } from "./constants";
import {
  buildModelGridCoordinates,
  modelGridHourIndex,
  modelGridLabel,
  modelGridSummary,
  modelGridStride,
  modelGridValuesAt,
  parseModelGridResponse,
  thinModelGrid,
} from "./grid";

describe("buildModelGridCoordinates", () => {
  it("builds one coarse, regular grid over the Netherlands (≤ 250 points)", () => {
    const points = buildModelGridCoordinates();
    expect(points.length).toBe(16 * 14);
    expect(points.length).toBeLessThanOrEqual(250);
    expect(new Set(points.map((point) => point.id)).size).toBe(points.length);
    expect(points[0]).toEqual({ id: "50.70_3.30", latitude: 50.7, longitude: 3.3 });
    const last = points[points.length - 1];
    expect(last.latitude).toBe(MODEL_GRID_BOUNDS.maxLat);
    expect(last.longitude).toBe(MODEL_GRID_BOUNDS.maxLon);
  });
});

describe("modelGridHourIndex", () => {
  const times = ["2026-11-24T11:00:00.000Z", "2026-11-24T12:00:00.000Z", "2026-11-24T13:00:00.000Z"];

  it("picks the hour that contains now", () => {
    expect(modelGridHourIndex(times, Date.parse("2026-11-24T11:00:00Z"))).toBe(0);
    expect(modelGridHourIndex(times, Date.parse("2026-11-24T12:59:00Z"))).toBe(1);
    expect(modelGridHourIndex(times, Date.parse("2026-11-24T13:30:00Z"))).toBe(2);
  });

  it("returns -1 before the first or more than an hour after the last time", () => {
    expect(modelGridHourIndex(times, Date.parse("2026-11-24T10:59:00Z"))).toBe(-1);
    expect(modelGridHourIndex(times, Date.parse("2026-11-24T14:00:00Z"))).toBe(-1);
    expect(modelGridHourIndex([], Date.now())).toBe(-1);
  });
});

describe("modelGridValuesAt / labels / summary", () => {
  const grid = {
    points: [
      { id: "a", latitude: 52, longitude: 4.5, values: [1.6, 2.4] },
      { id: "b", latitude: 52.2, longitude: 4.8, values: [null, 8.6] },
      { id: "c", latitude: 52.4, longitude: 5.1, values: [-0.4, null] },
    ],
  };

  it("skips null values and resolves one hour", () => {
    expect(modelGridValuesAt(grid, 0).map((value) => value.id)).toEqual(["a", "c"]);
    expect(modelGridValuesAt(grid, 1).map((value) => value.temperatureC)).toEqual([2.4, 8.6]);
    expect(modelGridValuesAt(grid, -1)).toEqual([]);
  });

  it("rounds labels like the station markers", () => {
    expect(modelGridLabel(1.6)).toBe("2°");
    expect(modelGridLabel(-0.4)).toBe("0°");
    expect(modelGridLabel(-3.6)).toBe("-4°");
  });

  it("summarises the range for screen readers, clearly as model forecast", () => {
    const summary = modelGridSummary(modelGridValuesAt(grid, 1), "2026-11-24T12:00:00.000Z");
    expect(summary).toBe(
      "Verwachting (model) voor 13:00: 2° tot 9° in Nederland (HARMONIE, Open-Meteo).",
    );
    expect(modelGridSummary([], "2026-11-24T12:00:00.000Z")).toContain("geen waarden");
  });
});

describe("parseModelGridResponse", () => {
  it("accepts a valid body and rejects garbage", () => {
    expect(parseModelGridResponse(null)).toBeNull();
    expect(parseModelGridResponse({ times: [], points: [{ id: 1 }] })).toBeNull();
    const body = {
      times: ["2026-11-24T12:00:00.000Z"],
      points: [{ id: "a", latitude: 52, longitude: 5, values: [3] }],
    };
    expect(parseModelGridResponse(body)).toBe(body);
  });
});

describe("modelGridStride", () => {
  it("houdt het volle raster bij genoeg ruimte", () => {
    expect(modelGridStride(70, 64, 60)).toBe(1);
  });
  it("neemt elk tweede punt bij ~36 px (mobiel)", () => {
    expect(modelGridStride(36, 40, 60)).toBe(2);
  });
  it("neemt elk vierde punt als het nog dichter is", () => {
    expect(modelGridStride(18, 20, 60)).toBe(4);
  });
  it("valt terug op 1 bij ongeldige maten", () => {
    expect(modelGridStride(0, Number.NaN, 60)).toBe(1);
  });
});

describe("thinModelGrid", () => {
  const points = buildModelGridCoordinates();
  it("laat bij stride 1 alles staan", () => {
    expect(thinModelGrid(points, 1)).toHaveLength(points.length);
  });
  it("houdt bij stride 2 ongeveer een kwart over, op vaste rasterposities", () => {
    const thinned = thinModelGrid(points, 2);
    expect(thinned.length).toBeGreaterThan(points.length / 5);
    expect(thinned.length).toBeLessThan(points.length / 3);
    expect(thinned.some((p) => p.latitude === MODEL_GRID_BOUNDS.minLat && p.longitude === MODEL_GRID_BOUNDS.minLon)).toBe(true);
    expect(thinModelGrid(points, 2)).toEqual(thinned);
  });
});

describe("modelGridValuesAt weather picture", () => {
  it("passes the hour's weather code and day flag through", () => {
    const [value] = modelGridValuesAt(
      {
        points: [
          {
            id: "p",
            latitude: 52,
            longitude: 5,
            values: [3, 4],
            weatherCodes: [61, 95],
            isDay: [1, 0],
          },
        ],
      },
      1,
    );
    expect(value).toMatchObject({ temperatureC: 4, weatherCode: 95, isDay: false });
  });

  it("uses null for older payloads without weather fields", () => {
    const [value] = modelGridValuesAt(
      { points: [{ id: "p", latitude: 52, longitude: 5, values: [3] }] },
      0,
    );
    expect(value).toMatchObject({ weatherCode: null, isDay: null });
  });
});
