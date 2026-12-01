import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/clouds/open-meteo", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/clouds/open-meteo")>();
  return { ...actual, getClouds: vi.fn() };
});

import { CloudsUpstreamError, getClouds } from "@/lib/clouds/open-meteo";
import type { CloudsResponse } from "@/lib/clouds/types";

import { GET } from "./route";

const data: CloudsResponse = {
  times: ["2026-12-01T10:00:00.000Z"],
  bands: [
    { id: "low", heightM: 800, shortLabel: "Laag", longLabel: "Lage bewolking" },
  ],
  points: [
    {
      id: "52.10_5.10",
      latitude: 52.1,
      longitude: 5.1,
      bands: {
        low: { coverPct: [40] },
        mid: { coverPct: [10] },
        high: { coverPct: [0] },
      },
    },
  ],
  source: {
    provider: "open-meteo",
    model: "knmi_harmonie_arome_netherlands",
    retrievedAt: "2026-12-01T10:05:00.000Z",
  },
};

describe("GET /api/clouds", () => {
  beforeEach(() => {
    vi.mocked(getClouds).mockReset();
  });

  it("returns the cached layers with CDN cache headers", async () => {
    vi.mocked(getClouds).mockResolvedValue(data);
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toContain("s-maxage=1800");
    expect(await response.json()).toEqual(data);
  });

  it("maps rate limits and other failures", async () => {
    vi.mocked(getClouds).mockRejectedValue(new CloudsUpstreamError("rate_limited", 429));
    const limited = await GET();
    expect(limited.status).toBe(429);
    expect((await limited.json()).error.code).toBe("rate_limited");

    vi.mocked(getClouds).mockRejectedValue(new Error("boom"));
    const failed = await GET();
    expect(failed.status).toBe(503);
    expect((await failed.json()).error.code).toBe("upstream_error");
  });
});
