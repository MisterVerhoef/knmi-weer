import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { StationObservationResponse } from "@/lib/station/types";

vi.mock("@/lib/station/knmi-edr", () => ({
  getStationObservation: vi.fn(),
}));

import { StationUpstreamError } from "@/lib/station/errors";
import { getStationObservation } from "@/lib/station/knmi-edr";

import { GET } from "./route";

const mockStation: StationObservationResponse = {
  station: {
    id: "0-20000-0-06260",
    name: "De Bilt",
    latitude: 52.101,
    longitude: 5.177,
    distanceKm: 4.2,
  },
  observation: {
    time: "2026-11-19T18:10:00Z",
    temperatureC: 9.4,
    windSpeed10mKmh: 13.7,
    windDirectionDeg: 200,
  },
  source: {
    provider: "knmi-edr",
    collection: "10-minute-in-situ-meteorological-observations",
    retrievedAt: "2026-11-19T18:15:00.000Z",
  },
};

describe("GET /api/station", () => {
  beforeEach(() => {
    vi.mocked(getStationObservation).mockReset();
  });

  afterEach(() => {
    delete process.env.KNMI_API_KEY;
  });

  it("returns 400 for invalid query parameters", async () => {
    const response = await GET(
      new Request("http://localhost/api/station?lat=foo&lon=4"),
    );
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "invalid_params" },
    });
  });

  it("returns station JSON with cache headers", async () => {
    vi.mocked(getStationObservation).mockResolvedValue(mockStation);

    const response = await GET(
      new Request("http://localhost/api/station?lat=52.09&lon=5.12"),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toContain("s-maxage=600");
    await expect(response.json()).resolves.toEqual(mockStation);
  });

  it("maps missing API key to station_unavailable", async () => {
    vi.mocked(getStationObservation).mockRejectedValue(
      new StationUpstreamError("station_unavailable", 503),
    );

    const response = await GET(
      new Request("http://localhost/api/station?lat=52.09&lon=5.12"),
    );

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "station_unavailable" },
    });
  });

  it("maps upstream rate limits", async () => {
    vi.mocked(getStationObservation).mockRejectedValue(
      new StationUpstreamError("rate_limited", 429),
    );

    const response = await GET(
      new Request("http://localhost/api/station?lat=52.09&lon=5.12"),
    );

    expect(response.status).toBe(429);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "rate_limited" },
    });
  });
});