import { beforeEach, describe, expect, it, vi } from "vitest";

import { RadarUpstreamError } from "@/lib/radar/errors";
import { buildForecastTimes } from "@/lib/radar/forecast";

const SECRET = "super-secret-test-key-123";
process.env.KNMI_API_KEY = SECRET;

const mockPayload = {
  referenceTime: "2026-11-20T10:10:00Z",
  times: buildForecastTimes("2026-11-20T10:10:00Z"),
  layer: "precipitation_nowcast",
  style: "rainrate-blue-to-purple/shaded",
  bbox: { minLon: 0, minLat: 48.8953, maxLon: 10.8564, maxLat: 55.9736 },
  intervalMinutes: 5,
  stepCount: 25,
  usingApiKey: true,
  source: {
    dataset: "radar_forecast_2.0a",
    retrievedAt: "2026-11-20T10:12:00.000Z",
  },
};

vi.mock("next/cache", () => ({
  unstable_cache: <T extends (...args: unknown[]) => unknown>(fn: T) => fn,
}));

const getForecastTimesMock = vi.fn(async () => mockPayload);

vi.mock("@/lib/radar/wms", () => ({
  getForecastTimes: () => getForecastTimesMock(),
}));

import { GET } from "./route";

describe("GET /api/radar/forecast/times", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getForecastTimesMock.mockImplementation(async () => mockPayload);
  });

  it("geeft referenceTime en 25 tijden met s-maxage=120", async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    const cache = response.headers.get("Cache-Control") ?? "";
    expect(cache).toContain("s-maxage=120");
    expect(cache).toContain("must-revalidate");
    const body = await response.json();
    expect(body.referenceTime).toBe("2026-11-20T10:10:00Z");
    expect(body.times).toHaveLength(25);
    expect(body.times[24]).toBe("2026-11-20T12:10:00Z");
    expect(body.layer).toBe("precipitation_nowcast");
    expect(body.source.dataset).toBe("radar_forecast_2.0a");
  });

  it("mapt upstream errors naar 503 JSON", async () => {
    getForecastTimesMock.mockRejectedValue(
      new RadarUpstreamError("radar_unavailable", 503),
    );
    const response = await GET();
    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body.error.code).toBe("radar_unavailable");
  });

  it("mapt rate_limited naar 429 JSON", async () => {
    getForecastTimesMock.mockRejectedValue(
      new RadarUpstreamError("rate_limited", 429),
    );
    const response = await GET();
    expect(response.status).toBe(429);
    const body = await response.json();
    expect(body.error.code).toBe("rate_limited");
  });

  it("lekt geen API-sleutel in body of headers", async () => {
    const response = await GET();
    const text = await response.text();
    expect(text).not.toContain(SECRET);
    for (const [name, value] of response.headers.entries()) {
      expect(value).not.toContain(SECRET);
      expect(name.toLowerCase()).not.toBe("authorization");
    }
  });
});
