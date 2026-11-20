import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/station/knmi-edr", () => ({
  getAllStationObservations: vi.fn(),
}));

import { StationUpstreamError } from "@/lib/station/errors";
import { getAllStationObservations } from "@/lib/station/knmi-edr";
import type { StationsResponse } from "@/lib/station/types";

import { GET } from "./route";

const mockResponse: StationsResponse = {
  stations: [
    {
      id: "0-20000-0-06260",
      name: "De Bilt",
      latitude: 52.101,
      longitude: 5.177,
      observation: {
        time: "2026-11-19T18:10:00Z",
        temperatureC: 9.4,
        windSpeed10mKmh: 13.7,
        windDirectionDeg: 200,
      },
    },
  ],
  source: {
    provider: "knmi-edr",
    collection: "10-minute-in-situ-meteorological-observations",
    retrievedAt: "2026-11-19T18:15:00.000Z",
    observationTime: "2026-11-19T18:10:00Z",
  },
};

describe("GET /api/stations", () => {
  const apiKey = "route-test-secret-key";

  beforeEach(() => {
    vi.mocked(getAllStationObservations).mockReset();
    process.env.KNMI_API_KEY = apiKey;
  });

  afterEach(() => {
    delete process.env.KNMI_API_KEY;
  });

  it("returns stations JSON with cache headers, ignoring query params", async () => {
    vi.mocked(getAllStationObservations).mockResolvedValue(mockResponse);

    const response = await GET(
      new Request("http://localhost/api/stations?lat=52.09&lon=5.12"),
    );

    expect(response.status).toBe(200);
    const cacheControl = response.headers.get("Cache-Control") ?? "";
    expect(cacheControl).toContain("public, max-age=60");
    expect(cacheControl).toContain("s-maxage=600");
    expect(cacheControl).toContain("stale-while-revalidate=300");

    const body = await response.json();
    expect(body).toEqual(mockResponse);
    expect(JSON.stringify(body)).not.toContain(apiKey);
  });

  it("maps missing API key to 503 station_unavailable", async () => {
    vi.mocked(getAllStationObservations).mockRejectedValue(
      new StationUpstreamError("station_unavailable", 503),
    );

    const response = await GET(new Request("http://localhost/api/stations"));

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      error: {
        code: "station_unavailable",
        message: "KNMI station measurements are not configured.",
      },
    });
  });

  it("maps upstream rate limits to 429", async () => {
    vi.mocked(getAllStationObservations).mockRejectedValue(
      new StationUpstreamError("rate_limited", 429),
    );

    const response = await GET(new Request("http://localhost/api/stations"));

    expect(response.status).toBe(429);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "rate_limited" },
    });
  });

  it("passes through upstream error statuses", async () => {
    vi.mocked(getAllStationObservations).mockRejectedValue(
      new StationUpstreamError("upstream_error", 502),
    );

    const response = await GET(new Request("http://localhost/api/stations"));

    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "upstream_error" },
    });
  });

  it("maps unexpected errors to 503", async () => {
    vi.mocked(getAllStationObservations).mockRejectedValue(new Error("boom"));

    const response = await GET(new Request("http://localhost/api/stations"));

    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body).toMatchObject({
      error: { code: "upstream_error" },
    });
    expect(JSON.stringify(body)).not.toContain(apiKey);
  });
});
