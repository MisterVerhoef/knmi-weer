import { afterEach, describe, expect, it, vi } from "vitest";

import { WEATHER_MODEL } from "@/lib/weather/constants";

import { buildModelGridCoordinates } from "./grid";
import {
  buildModelGridUrl,
  fetchModelGridForTests,
  mapModelGridPayload,
  ModelGridUpstreamError,
} from "./open-meteo";

const points = [
  { id: "52.00_4.50", latitude: 52, longitude: 4.5 },
  { id: "52.20_4.80", latitude: 52.2, longitude: 4.8 },
];

const payload = [
  {
    latitude: 51.996,
    longitude: 4.503,
    hourly: {
      time: [1795518000, 1795521600],
      temperature_2m: [1.66, 2.6],
      weather_code: [95, 2],
      is_day: [1, 0],
    },
  },
  {
    latitude: 52.204,
    longitude: 4.799,
    hourly: { time: [1795518000, 1795521600], temperature_2m: [null, 3.1] },
  },
];

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("buildModelGridUrl", () => {
  it("batches every grid point into one HARMONIE request", () => {
    const grid = buildModelGridCoordinates();
    const url = new URL(buildModelGridUrl(grid));
    expect(url.origin + url.pathname).toBe("https://api.open-meteo.com/v1/forecast");
    expect(url.searchParams.get("latitude")?.split(",")).toHaveLength(grid.length);
    expect(url.searchParams.get("longitude")?.split(",")).toHaveLength(grid.length);
    expect(url.searchParams.get("models")).toBe(WEATHER_MODEL);
    expect(url.searchParams.get("hourly")).toBe("temperature_2m,weather_code,is_day");
    expect(url.searchParams.get("timeformat")).toBe("unixtime");
    expect(url.searchParams.get("forecast_hours")).toBe("12");
    expect(url.searchParams.get("past_hours")).toBe("2");
    expect(url.toString().length).toBeLessThan(4000);
  });

  it("uses the customer endpoint when OPEN_METEO_API_KEY is set", () => {
    vi.stubEnv("OPEN_METEO_API_KEY", "grid-key");
    const url = new URL(buildModelGridUrl(points));
    expect(url.hostname).toBe("customer-api.open-meteo.com");
    expect(url.searchParams.get("apikey")).toBe("grid-key");
  });
});

describe("mapModelGridPayload", () => {
  it("keeps the regular grid coordinates and converts times to ISO", () => {
    const grid = mapModelGridPayload(payload, points, "2026-11-24T11:05:00.000Z");
    expect(grid.times).toEqual(["2026-11-24T11:00:00.000Z", "2026-11-24T12:00:00.000Z"]);
    expect(grid.points[0]).toEqual({
      id: "52.00_4.50",
      latitude: 52,
      longitude: 4.5,
      values: [1.7, 2.6],
      weatherCodes: [95, 2],
      isDay: [1, 0],
    });
    expect(grid.points[1].values).toEqual([null, 3.1]);
    // Missing weather fields (older payloads) map to null, not to a guess.
    expect(grid.points[1].weatherCodes).toEqual([null, null]);
    expect(grid.points[1].isDay).toEqual([null, null]);
    expect(grid.source).toEqual({
      provider: "open-meteo",
      model: WEATHER_MODEL,
      retrievedAt: "2026-11-24T11:05:00.000Z",
    });
  });

  it("rejects a response with the wrong number of locations", () => {
    expect(() => mapModelGridPayload([payload[0]], points, "x")).toThrow(ModelGridUpstreamError);
    expect(() => mapModelGridPayload({}, points, "x")).toThrow(ModelGridUpstreamError);
  });
});

describe("fetchModelGridForTests", () => {
  it("makes exactly one upstream request for the whole grid", async () => {
    const grid = buildModelGridCoordinates();
    const rows = grid.map(() => ({ hourly: { time: [1795518000], temperature_2m: [4.2] } }));
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(rows), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const result = await fetchModelGridForTests();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.points).toHaveLength(grid.length);
  });

  it("maps 429 to rate_limited", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 429 })));
    await expect(fetchModelGridForTests()).rejects.toMatchObject({
      code: "rate_limited",
      httpStatus: 429,
    });
  });
});
