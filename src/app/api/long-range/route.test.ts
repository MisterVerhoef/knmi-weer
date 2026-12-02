import { beforeEach, describe, expect, it, vi } from "vitest";

import type { LongRangeResponse } from "@/lib/long-range/types";

vi.mock("@/lib/long-range/open-meteo", async () => {
  const actual = await vi.importActual<typeof import("@/lib/long-range/open-meteo")>(
    "@/lib/long-range/open-meteo",
  );
  return {
    ...actual,
    getLongRangeForecast: vi.fn(),
  };
});

import { getLongRangeForecast } from "@/lib/long-range/open-meteo";

import { GET } from "./route";

const okBody: LongRangeResponse = {
  status: "ok",
  location: {
    latitude: 52.37,
    longitude: 4.89,
    timezone: "Europe/Amsterdam",
  },
  days: [
    {
      date: "2026-12-04",
      temperatureMin: 2,
      temperatureMax: 8,
      precipitationSum: 1.2,
      windSpeedMax: 24,
      windDirectionDominant: 225,
      weatherCode: 2,
    },
  ],
  source: {
    provider: "open-meteo",
    model: "ecmwf_ifs",
    retrievedAt: "2026-12-02T09:00:00.000Z",
  },
};

describe("GET /api/long-range", () => {
  beforeEach(() => {
    vi.mocked(getLongRangeForecast).mockReset();
  });

  it("returns 200 with a calm unavailable body for invalid coordinates", async () => {
    const response = await GET(
      new Request("http://localhost/api/long-range?lat=foo&lon=4"),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as LongRangeResponse;
    expect(body.status).toBe("unavailable");
    expect(body.days).toEqual([]);
  });

  it("returns daily rows with cache headers", async () => {
    vi.mocked(getLongRangeForecast).mockResolvedValue(okBody);
    const response = await GET(
      new Request("http://localhost/api/long-range?lat=52.37&lon=4.89"),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toContain("s-maxage=1800");
    await expect(response.json()).resolves.toEqual(okBody);
  });

  it("stays on HTTP 200 when the upstream call throws", async () => {
    vi.mocked(getLongRangeForecast).mockRejectedValue(new Error("boom"));
    const response = await GET(
      new Request("http://localhost/api/long-range?lat=52.37&lon=4.89"),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as LongRangeResponse;
    expect(body.status).toBe("unavailable");
    expect(body.days).toEqual([]);
  });
});
