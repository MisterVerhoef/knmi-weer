import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RadarUpstreamError } from "@/lib/radar/errors";
import { observationFrameCache } from "@/lib/radar/frame-memory-cache";

const mockTimes = {
  times: ["2026-11-19T18:40:00Z", "2026-11-19T18:45:00Z", "2026-11-19T18:50:00Z"],
  defaultTime: "2026-11-19T18:50:00Z",
  layer: "precipitation_real_time",
  style: "rainrate-blue-to-purple/shaded",
  bbox: { minLon: 3.2, minLat: 50.65, maxLon: 7.35, maxLat: 53.75 },
  intervalMinutes: 5,
  usingApiKey: false,
  source: { dataset: "nl_rdr_data_rtcor_5m_1.0", retrievedAt: "2026-11-19T18:55:00.000Z" },
};

vi.mock("next/cache", () => ({
  unstable_cache: <T extends (...args: unknown[]) => unknown>(fn: T) => fn,
}));

vi.mock("@/lib/radar/wms", () => ({
  isTimeInRecentRadarWindow: vi.fn(async (time: string) =>
    mockTimes.times.includes(time),
  ),
  fetchRadarFramePng: vi.fn(async () => ({
    body: new Uint8Array([137, 80, 78, 71]).buffer,
    contentType: "image/png",
  })),
}));

import { fetchRadarFramePng } from "@/lib/radar/wms";
import { GET } from "./route";

describe("GET /api/radar/frame", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    observationFrameCache.clear();
    vi.mocked(fetchRadarFramePng).mockResolvedValue({
      body: new Uint8Array([137, 80, 78, 71]).buffer,
      contentType: "image/png",
    });
  });

  afterEach(() => {
    observationFrameCache.clear();
  });

  it("zet immutable cache headers", async () => {
    const request = new Request(
      "http://localhost/api/radar/frame?time=2026-11-19T18:50:00Z",
    );
    const response = await GET(request);
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toContain("immutable");
    expect(response.headers.get("Content-Type")).toBe("image/png");
  });

  it("weigert ongeldige tijd", async () => {
    const request = new Request(
      "http://localhost/api/radar/frame?time=invalid",
    );
    const response = await GET(request);
    expect(response.status).toBe(400);
  });

  it("weigert tijd buiten venster", async () => {
    const request = new Request(
      "http://localhost/api/radar/frame?time=2020-01-01T00:00:00Z",
    );
    const response = await GET(request);
    expect(response.status).toBe(400);
  });

  it("geeft 429 JSON bij rate_limited zonder eerder frame", async () => {
    vi.mocked(fetchRadarFramePng).mockRejectedValue(
      new RadarUpstreamError("rate_limited", 429),
    );
    const response = await GET(
      new Request("http://localhost/api/radar/frame?time=2026-11-19T18:50:00Z"),
    );
    expect(response.status).toBe(429);
    const body = await response.json();
    expect(body.error.code).toBe("rate_limited");
  });

  it("serveert een stale frame (200, X-Radar-Stale) bij rate_limited na eerder succes", async () => {
    const url = "http://localhost/api/radar/frame?time=2026-11-19T18:50:00Z";
    const first = await GET(new Request(url));
    expect(first.status).toBe(200);

    vi.mocked(fetchRadarFramePng).mockRejectedValue(
      new RadarUpstreamError("rate_limited", 429),
    );
    const second = await GET(new Request(url));
    expect(second.status).toBe(200);
    expect(second.headers.get("X-Radar-Stale")).toBe("rate_limited");
    expect(second.headers.get("Cache-Control")).toBe("public, max-age=60");
    expect(second.headers.get("Content-Type")).toBe("image/png");
  });

  it("serveert het laatste goede frame als een andere tijd rate-limited is", async () => {
    const first = await GET(
      new Request("http://localhost/api/radar/frame?time=2026-11-19T18:45:00Z"),
    );
    expect(first.status).toBe(200);

    vi.mocked(fetchRadarFramePng).mockRejectedValue(
      new RadarUpstreamError("rate_limited", 429),
    );
    const second = await GET(
      new Request("http://localhost/api/radar/frame?time=2026-11-19T18:50:00Z"),
    );
    expect(second.status).toBe(200);
    expect(second.headers.get("X-Radar-Stale")).toBe("rate_limited");
  });
});
