import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/model-grid/open-meteo", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/model-grid/open-meteo")>();
  return { ...actual, getModelGrid: vi.fn() };
});

import { getModelGrid, ModelGridUpstreamError } from "@/lib/model-grid/open-meteo";
import type { ModelGridResponse } from "@/lib/model-grid/types";

import { GET } from "./route";

const grid: ModelGridResponse = {
  variable: "temperature_2m",
  unit: "°C",
  times: ["2026-11-24T11:00:00.000Z"],
  points: [{ id: "52.10_5.10", latitude: 52.1, longitude: 5.1, values: [3.2] }],
  source: {
    provider: "open-meteo",
    model: "knmi_harmonie_arome_netherlands",
    retrievedAt: "2026-11-24T11:05:00.000Z",
  },
};

describe("GET /api/model-grid", () => {
  beforeEach(() => {
    vi.mocked(getModelGrid).mockReset();
  });

  it("returns the cached grid with CDN cache headers", async () => {
    vi.mocked(getModelGrid).mockResolvedValue(grid);
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toContain("s-maxage=1800");
    expect(await response.json()).toEqual(grid);
  });

  it("maps rate limits and other failures", async () => {
    vi.mocked(getModelGrid).mockRejectedValue(new ModelGridUpstreamError("rate_limited", 429));
    const limited = await GET();
    expect(limited.status).toBe(429);
    expect((await limited.json()).error.code).toBe("rate_limited");

    vi.mocked(getModelGrid).mockRejectedValue(new Error("boom"));
    const failed = await GET();
    expect(failed.status).toBe(503);
    expect((await failed.json()).error.code).toBe("upstream_error");
  });
});
