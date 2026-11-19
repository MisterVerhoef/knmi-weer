import { beforeEach, describe, expect, it, vi } from "vitest";

const mockPayload = {
  times: ["2026-11-19T18:45:00Z", "2026-11-19T18:50:00Z"],
  defaultTime: "2026-11-19T18:50:00Z",
  layer: "precipitation_real_time",
  style: "rainrate-blue-to-purple/shaded",
  bbox: { minLon: 3.2, minLat: 50.65, maxLon: 7.35, maxLat: 53.75 },
  intervalMinutes: 5,
  usingApiKey: true,
  source: {
    dataset: "nl_rdr_data_rtcor_5m_1.0",
    retrievedAt: "2026-11-19T18:55:00.000Z",
  },
};

vi.mock("@/lib/radar/wms", () => ({
  getRadarTimes: vi.fn(async () => mockPayload),
}));

import { GET } from "./route";

describe("GET /api/radar/times", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("cached korte s-maxage", async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    const cache = response.headers.get("Cache-Control") ?? "";
    expect(cache).toContain("s-maxage=180");
    const body = await response.json();
    expect(body.times).toHaveLength(2);
    expect(body.defaultTime).toBe("2026-11-19T18:50:00Z");
  });
});