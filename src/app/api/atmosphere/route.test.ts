import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/atmosphere/open-meteo", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/atmosphere/open-meteo")>();
  return { ...actual, getAtmosphere: vi.fn() };
});

import { AtmosphereUpstreamError, getAtmosphere } from "@/lib/atmosphere/open-meteo";
import type { AtmosphereResponse } from "@/lib/atmosphere/types";

import { GET } from "./route";

const data: AtmosphereResponse = {
  times: ["2026-11-25T01:00:00.000Z"],
  levels: [
    {
      id: "nl-100m",
      kind: "height",
      model: "knmi_harmonie_arome_netherlands",
      resolutionKm: 2,
      heightM: 100,
      shortLabel: "100 m",
      domainLabel: "NL-model (2 km)",
    },
  ],
  points: [
    {
      id: "52.10_5.10",
      latitude: 52.1,
      longitude: 5.1,
      levels: {
        "nl-100m": { temperatureC: [0.5], windSpeedKmh: [24], windDirectionDeg: [95] },
      },
    },
  ],
  source: {
    provider: "open-meteo",
    models: ["knmi_harmonie_arome_netherlands", "knmi_harmonie_arome_europe"],
    retrievedAt: "2026-11-25T01:05:00.000Z",
  },
};

describe("GET /api/atmosphere", () => {
  beforeEach(() => {
    vi.mocked(getAtmosphere).mockReset();
  });

  it("returns the cached layers with CDN cache headers", async () => {
    vi.mocked(getAtmosphere).mockResolvedValue(data);
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toContain("s-maxage=1800");
    expect(await response.json()).toEqual(data);
  });

  it("maps rate limits and other failures", async () => {
    vi.mocked(getAtmosphere).mockRejectedValue(new AtmosphereUpstreamError("rate_limited", 429));
    const limited = await GET();
    expect(limited.status).toBe(429);
    expect((await limited.json()).error.code).toBe("rate_limited");

    vi.mocked(getAtmosphere).mockRejectedValue(new Error("boom"));
    const failed = await GET();
    expect(failed.status).toBe(503);
    expect((await failed.json()).error.code).toBe("upstream_error");
  });
});
