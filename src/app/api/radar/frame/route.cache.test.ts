import { describe, expect, it, vi } from "vitest";

import { observationFrameCache } from "@/lib/radar/frame-memory-cache";

vi.mock("next/cache", async () => {
  const { createJsonDataCache } = await import("@/test-utils/json-data-cache");
  return { unstable_cache: createJsonDataCache().unstable_cache };
});

const PNG = [137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4];

vi.mock("@/lib/radar/wms", () => ({
  isTimeInRecentRadarWindow: vi.fn(async () => true),
  fetchRadarFramePng: vi.fn(async () => ({
    body: new Uint8Array(PNG).buffer,
    contentType: "image/png",
  })),
}));

import { GET } from "./route";

describe("GET /api/radar/frame through a JSON data cache", () => {
  it("serves the same valid PNG on the first and the repeat request", async () => {
    observationFrameCache.clear();
    const url = "http://localhost/api/radar/frame?time=2026-11-19T18:50:00Z&v=2";
    for (let i = 0; i < 3; i++) {
      const response = await GET(new Request(url));
      expect(response.status).toBe(200);
      expect(response.headers.get("Content-Type")).toBe("image/png");
      const body = [...new Uint8Array(await response.arrayBuffer())];
      expect(body).toEqual(PNG);
      expect(new TextDecoder().decode(new Uint8Array(body))).not.toContain("[object Object]");
    }
  });
});
