import { describe, expect, it, vi } from "vitest";

import { forecastFrameCache } from "@/lib/radar/frame-memory-cache";

vi.mock("next/cache", async () => {
  const { createJsonDataCache } = await import("@/test-utils/json-data-cache");
  return { unstable_cache: createJsonDataCache().unstable_cache };
});

const PNG = [137, 80, 78, 71, 13, 10, 26, 10, 9, 8, 7];

vi.mock("@/lib/radar/wms", () => ({
  fetchForecastFramePng: vi.fn(async () => ({
    body: new Uint8Array(PNG).buffer,
    contentType: "image/png",
  })),
}));

import { GET } from "./route";

function gridIso(ms: number): string {
  const rounded = Math.floor(ms / (5 * 60 * 1000)) * (5 * 60 * 1000);
  return new Date(rounded).toISOString().replace(/\.\d{3}Z$/, "Z");
}

describe("GET /api/radar/forecast/frame through a JSON data cache", () => {
  it("serves the same valid PNG on the first and the repeat request", async () => {
    forecastFrameCache.clear();
    const reference = gridIso(Date.now() - 10 * 60 * 1000);
    const time = gridIso(new Date(reference).getTime() + 30 * 60 * 1000);
    const url = `http://localhost/api/radar/forecast/frame?reference=${encodeURIComponent(reference)}&time=${encodeURIComponent(time)}&v=2`;
    for (let i = 0; i < 3; i++) {
      const response = await GET(new Request(url));
      expect(response.status).toBe(200);
      expect([...new Uint8Array(await response.arrayBuffer())]).toEqual(PNG);
    }
  });
});
