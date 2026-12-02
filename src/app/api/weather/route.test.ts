import { beforeEach, describe, expect, it, vi } from "vitest";

import type { WeatherForecastResponse } from "@/lib/weather/types";

vi.mock("@/lib/weather/open-meteo", () => ({
  getWeatherForecast: vi.fn(),
}));

vi.mock("@/lib/ensemble/open-meteo", () => ({
  getEnsembleSpreadSafe: vi.fn(),
}));

import { getEnsembleSpreadSafe } from "@/lib/ensemble/open-meteo";
import { WeatherUpstreamError } from "@/lib/weather/errors";
import { getWeatherForecast } from "@/lib/weather/open-meteo";

import { GET } from "./route";

const mockForecast: WeatherForecastResponse = {
  location: {
    latitude: 52.37,
    longitude: 4.89,
    timezone: "Europe/Amsterdam",
  },
  current: {
    time: "2026-11-19T18:30",
    temperature2m: 9.7,
    precipitation: 0,
    windSpeed10m: 6.8,
    windDirection10m: 162,
    cloudCover: 100,
    weatherCode: 3,
  },
  hourly: [],
  daily: [],
  modelSwitchAt: "2026-11-22T06:30",
  source: {
    provider: "open-meteo",
    model: "knmi_seamless",
    retrievedAt: "2026-11-19T17:00:00.000Z",
  },
};

const mockEnsembleOk = {
  status: "ok" as const,
  days: [
    {
      date: "2026-11-22",
      temperatureLow: 1,
      temperatureHigh: 9,
      precipitationChance: 40,
      precipitationLow: 0,
      precipitationHigh: 1.2,
    },
  ],
  source: {
    provider: "open-meteo" as const,
    model: "ecmwf_ifs025" as const,
    retrievedAt: "2026-11-19T17:00:00.000Z",
  },
};

describe("GET /api/weather", () => {
  beforeEach(() => {
    vi.mocked(getWeatherForecast).mockReset();
    vi.mocked(getEnsembleSpreadSafe).mockReset();
    vi.mocked(getEnsembleSpreadSafe).mockResolvedValue(mockEnsembleOk);
  });

  it("returns 400 for invalid query parameters", async () => {
    const response = await GET(
      new Request("http://localhost/api/weather?lat=foo&lon=4"),
    );
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "invalid_params" },
    });
  });

  it("returns 400 for out-of-domain coordinates", async () => {
    const response = await GET(
      new Request("http://localhost/api/weather?lat=60&lon=4"),
    );
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "out_of_domain" },
    });
  });

  it("returns forecast JSON with cache headers", async () => {
    vi.mocked(getWeatherForecast).mockResolvedValue(mockForecast);

    const response = await GET(
      new Request("http://localhost/api/weather?lat=52.37&lon=4.89"),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toContain("s-maxage=3600");
    await expect(response.json()).resolves.toEqual({
      ...mockForecast,
      ensemble: mockEnsembleOk,
    });
  });

  it("keeps the forecast when the ensemble call is unavailable", async () => {
    vi.mocked(getWeatherForecast).mockResolvedValue(mockForecast);
    vi.mocked(getEnsembleSpreadSafe).mockResolvedValue({ status: "unavailable" });

    const response = await GET(
      new Request("http://localhost/api/weather?lat=52.37&lon=4.89"),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ...mockForecast,
      ensemble: { status: "unavailable" },
    });
  });

  it("maps upstream failures to structured errors", async () => {
    vi.mocked(getWeatherForecast).mockRejectedValue(
      new WeatherUpstreamError("rate_limited", 429),
    );

    const response = await GET(
      new Request("http://localhost/api/weather?lat=52.37&lon=4.89"),
    );

    expect(response.status).toBe(429);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "rate_limited" },
    });
  });
});